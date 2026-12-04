//! Tests that need Postgres. They run when `TEST_DATABASE_URL` is set (for example
//! `postgres://unwrapped:unwrapped@localhost:5432/unwrapped` after `docker compose up -d db`)
//! and are skipped with a message otherwise.
//!
//! Each run works in a fresh schema that is dropped afterwards, so it never touches app data.

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::postgres::PgPoolOptions;
use sqlx::{AssertSqlSafe, Executor, PgPool};
use unwrapped_api::config::Config;
use unwrapped_api::core::delete_token::{DeleteToken, new_upload_id, verify};
use unwrapped_api::{AppState, MIGRATOR, app};

async fn scratch_pool() -> Option<(PgPool, String)> {
    let Ok(url) = std::env::var("TEST_DATABASE_URL") else {
        eprintln!("SKIP: TEST_DATABASE_URL is not set");
        return None;
    };
    let schema = format!("a3_test_{}", uuid::Uuid::new_v4().simple());
    let admin = PgPoolOptions::new()
        .max_connections(1)
        .connect(&url)
        .await
        .expect("connect");
    admin
        .execute(sqlx::raw_sql(AssertSqlSafe(format!(
            "create schema {schema}"
        ))))
        .await
        .unwrap();
    let search_path = schema.clone();
    let pool = PgPoolOptions::new()
        .max_connections(2)
        .after_connect(move |conn, _| {
            let sql = format!("set search_path to {search_path}");
            Box::pin(async move {
                conn.execute(sqlx::raw_sql(AssertSqlSafe(sql))).await?;
                Ok(())
            })
        })
        .connect(&url)
        .await
        .unwrap();
    Some((pool, schema))
}

async fn drop_schema(schema: &str) {
    let url = std::env::var("TEST_DATABASE_URL").unwrap();
    let admin = PgPoolOptions::new()
        .max_connections(1)
        .connect(&url)
        .await
        .unwrap();
    admin
        .execute(sqlx::raw_sql(AssertSqlSafe(format!(
            "drop schema {schema} cascade"
        ))))
        .await
        .unwrap();
}

#[tokio::test]
async fn migrations_apply_and_health_is_200() {
    let Some((pool, schema)) = scratch_pool().await else {
        return;
    };

    MIGRATOR.run(&pool).await.expect("migrations apply");
    // Idempotent: a second run is a no-op.
    MIGRATOR.run(&pool).await.expect("migrations re-run");

    let tables: Vec<String> = sqlx::query_scalar(
        "select table_name::text from information_schema.tables where table_schema = $1 order by 1",
    )
    .bind(&schema)
    .fetch_all(&pool)
    .await
    .unwrap();
    for t in [
        "cards",
        "group_members",
        "groups",
        "purge_runs",
        "questions",
        "twins",
    ] {
        assert!(tables.iter().any(|x| x == t), "{t} missing from {tables:?}");
    }

    let (router, _) = app(AppState::new(Config::for_tests(), pool.clone()));
    let res = router.clone().oneshot_get("/v1/health").await;
    assert_eq!(res.status(), StatusCode::OK);

    // Delete tokens: only the SHA-256 is stored, and it verifies.
    let token = DeleteToken::generate();
    let id = new_upload_id();
    sqlx::query(
        "insert into questions (id, text, source, delete_token_hash) values ($1, $2, 'story', $3)",
    )
    .bind(&id)
    .bind("What is the meaning?")
    .bind(token.hash().as_slice())
    .execute(&pool)
    .await
    .unwrap();
    let stored: Vec<u8> =
        sqlx::query_scalar("select delete_token_hash from questions where id = $1")
            .bind(&id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(verify(token.as_str(), &stored));
    assert_ne!(stored, token.as_str().as_bytes());

    // Constraints reject malformed rows.
    for (sql, why) in [
        (
            "insert into questions (id, text, source, delete_token_hash) values ('abcdefghij', 'q', 'story', '\\x00')",
            "short hash",
        ),
        (
            "insert into questions (id, text, source, status, delete_token_hash) values ('abcdefghik', 'q', 'story', 'approved', decode(repeat('00', 32), 'hex'))",
            "approved without approved_at",
        ),
        (
            "insert into twins (id, vector, city, gift_command, delete_token_hash) values ('abcdefghij', '{1,2}', 'TPE', 1, decode(repeat('00', 32), 'hex'))",
            "vector length",
        ),
        (
            "insert into groups (code, name, creator_hmac) values ('Bad Code', 'n', decode(repeat('00', 32), 'hex'))",
            "group code",
        ),
        (
            "insert into cards (id, card_kind, persona, delete_token_hash) values ('abcdefghij', 'readme', 'XXXX', decode(repeat('00', 32), 'hex'))",
            "persona",
        ),
    ] {
        assert!(
            sqlx::query(sql).execute(&pool).await.is_err(),
            "accepted: {why}"
        );
    }

    pool.close().await;
    drop_schema(&schema).await;
}

trait OneshotGet {
    async fn oneshot_get(self, uri: &str) -> axum::http::Response<Body>;
}

impl OneshotGet for axum::Router {
    async fn oneshot_get(self, uri: &str) -> axum::http::Response<Body> {
        use tower::ServiceExt;
        self.oneshot(Request::get(uri).body(Body::empty()).unwrap())
            .await
            .unwrap()
    }
}
