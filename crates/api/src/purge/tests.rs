use axum::http::StatusCode;
use serde_json::{Value, json};
use time::macros::datetime;

use super::*;
use crate::config::DEFAULT_PURGE_AFTER;
use crate::twins::test_support::{call, config, github, github_users, router};

async fn count(db: &PgPool, table: &str) -> i64 {
    sqlx::query_scalar(sqlx::AssertSqlSafe(format!("select count(*) from {table}")))
        .fetch_one(db)
        .await
        .unwrap()
}

/// One row in every purged table through the API, plus a card that must survive.
async fn fill(pool: &PgPool) {
    let gh = github_users([1]).await;
    let app = router(pool, config(Some(&gh)));
    let v: Vec<i16> = vec![1; 32];
    let r = call(
        &app,
        "POST",
        "/v1/twins",
        None,
        Some(&json!({ "vector": v, "age_confirmed": true, "city": "TPE", "gift_command": 1 })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    let r = call(
        &app,
        "POST",
        "/v1/groups",
        Some(&github(1)),
        Some(&json!({ "name": "SITCON" })),
    )
    .await;
    let code = r.json["code"].as_str().unwrap().to_owned();
    let r = call(
        &app,
        "POST",
        &format!("/v1/groups/{code}/members"),
        Some(&github(1)),
        Some(&json!({ "persona": "HDMI", "commits": 1, "top_question_type": null })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    for text in ["一？", "二？"] {
        let r = call(
            &app,
            "POST",
            "/v1/questions",
            None,
            Some(&json!({ "text": text, "source": "story" })),
        )
        .await;
        assert_eq!(r.status, StatusCode::CREATED);
    }
    let token = crate::core::delete_token::DeleteToken::generate();
    sqlx::query(
        "insert into cards (id, card_kind, persona, delete_token_hash) values ('cardcard01', 'readme', 'HDMI', $1)",
    )
    .bind(token.hash().as_slice())
    .execute(pool)
    .await
    .unwrap();
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn nothing_happens_before_the_deadline(pool: PgPool) {
    fill(&pool).await;
    let before = datetime!(2027-03-13 23:59:59 +08:00);
    assert_eq!(before, DEFAULT_PURGE_AFTER);
    for now in [datetime!(2026-12-28 00:00 +08:00), before] {
        assert_eq!(
            run_at(&pool, DEFAULT_PURGE_AFTER, now).await.unwrap(),
            PurgeOutcome::NotYet
        );
    }
    for table in ["twins", "groups", "group_members", "cards"] {
        assert_eq!(count(&pool, table).await, 1, "{table}");
    }
    assert_eq!(count(&pool, "questions").await, 2);
    assert_eq!(last_run(&pool).await.unwrap(), None);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn purges_event_data_after_the_deadline_and_keeps_cards(pool: PgPool) {
    fill(&pool).await;
    // One second after 2027-03-13 23:59:59 Taipei time, expressed in UTC.
    let now = datetime!(2027-03-13 16:00:00 UTC);
    let outcome = run_at(&pool, DEFAULT_PURGE_AFTER, now).await.unwrap();
    assert_eq!(
        outcome,
        PurgeOutcome::Purged(PurgeCounts {
            twins: 1,
            groups: 1,
            group_members: 1,
            questions: 2,
        })
    );
    for table in ["twins", "groups", "group_members", "questions"] {
        assert_eq!(count(&pool, table).await, 0, "{table}");
    }
    assert_eq!(
        count(&pool, "cards").await,
        1,
        "cards stay until their owner deletes them"
    );

    let finished = last_run(&pool).await.unwrap().expect("run recorded");
    // `/v1/meta` reports it.
    let app = router(&pool, config(None));
    let r = call(&app, "GET", "/v1/meta", None, None).await;
    assert_eq!(r.status, StatusCode::OK);
    let reported = r.json["purge_last_run"].as_str().unwrap();
    let reported =
        OffsetDateTime::parse(reported, &time::format_description::well_known::Rfc3339).unwrap();
    assert_eq!(reported, finished);

    // Later passes keep running (and find nothing).
    let again = run_at(&pool, DEFAULT_PURGE_AFTER, now + time::Duration::hours(1))
        .await
        .unwrap();
    assert_eq!(again, PurgeOutcome::Purged(PurgeCounts::default()));
    assert_eq!(count(&pool, "purge_runs").await, 2);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn meta_has_no_last_run_before_any_purge(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = call(&app, "GET", "/v1/meta", None, None).await;
    assert_eq!(r.status, StatusCode::OK);
    assert!(matches!(
        r.json.get("purge_last_run"),
        None | Some(Value::Null)
    ));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_11_after_the_deadline_nothing_new_is_stored(pool: PgPool) {
    // D3-11: between PURGE_AFTER and the next hourly pass, the POSTs used to store new rows.
    let gh = github_users([1]).await;
    let mut c = config(Some(&gh));
    c.purge_after = OffsetDateTime::now_utc() - time::Duration::minutes(1);
    let app = router(&pool, c);
    // A group from before the deadline, so joining it is a real write attempt.
    sqlx::query("insert into groups (code, name, creator_hmac) values ('orbit-blue-01', 'G', $1)")
        .bind(vec![0u8; 32])
        .execute(&pool)
        .await
        .unwrap();
    let v: Vec<i16> = vec![1; 32];
    for (uri, auth, body) in [
        (
            "/v1/twins",
            None,
            json!({ "vector": v, "age_confirmed": true, "city": "TPE", "gift_command": 1 }),
        ),
        ("/v1/groups", Some(github(1)), json!({ "name": "SITCON" })),
        (
            "/v1/groups/orbit-blue-01/members",
            Some(github(1)),
            json!({ "persona": "HDMI", "commits": 1, "top_question_type": null }),
        ),
        (
            "/v1/questions",
            None,
            json!({ "text": "還能問嗎？", "source": "story" }),
        ),
    ] {
        let r = call(&app, "POST", uri, auth.as_deref(), Some(&body)).await;
        assert_eq!(r.status, StatusCode::GONE, "{uri}");
        assert_eq!(r.json["type"], "https://unwrapped.sitcon.org/problems/gone");
    }
    for table in ["twins", "group_members", "questions"] {
        assert_eq!(count(&pool, table).await, 0, "{table}");
    }
    assert_eq!(
        count(&pool, "groups").await,
        1,
        "only the pre-deadline group"
    );

    // Before the deadline the same requests are stored as usual.
    let app = router(&pool, config(Some(&gh)));
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": "還能問嗎？", "source": "story" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn meta_turns_event_features_off_after_the_deadline(pool: PgPool) {
    let before = router(&pool, config(None));
    let r = call(&before, "GET", "/v1/meta", None, None).await;
    assert_eq!(r.json["features"]["questions"], true);

    let mut c = config(None);
    c.purge_after = OffsetDateTime::now_utc() - time::Duration::minutes(1);
    let after = router(&pool, c);
    let r = call(&after, "GET", "/v1/meta", None, None).await;
    assert_eq!(r.status, StatusCode::OK);
    let f = &r.json["features"];
    assert_eq!(
        (&f["twins"], &f["groups"], &f["questions"]),
        (&json!(false), &json!(false), &json!(false))
    );
    assert_eq!(
        f["cards"], true,
        "cards stay until their owner deletes them"
    );
}
