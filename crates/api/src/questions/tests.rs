use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::Request;
use futures_util::StreamExt;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::*;
use crate::twins::test_support::{
    ADMIN_TOKEN, bearer, call, config, github, github_users, request, router,
};

fn admin() -> String {
    bearer(ADMIN_TOKEN)
}

async fn submit(app: &Router, text: &str) -> (String, String) {
    let r = call(
        app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": text, "source": "story" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED, "{text}: {:?}", r.json);
    (
        r.json["id"].as_str().unwrap().to_owned(),
        r.json["delete_token"].as_str().unwrap().to_owned(),
    )
}

async fn approve_id(app: &Router, id: &str) {
    let r = call(
        app,
        "POST",
        &format!("/v1/admin/questions/{id}/approve"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
}

/// Inserts `n` approved questions one millisecond apart; returns their ids, oldest first.
async fn seed_approved(pool: &PgPool, n: usize) -> Vec<String> {
    let mut ids = Vec::new();
    for i in 0..n {
        let id = new_upload_id();
        let token = DeleteToken::generate();
        sqlx::query(
            "insert into questions (id, text, source, status, delete_token_hash, approved_at)
             values ($1, $2, 'quiz', 'approved', $3,
                     timestamptz '2027-01-01 00:00:00+00' + $4 * interval '1 millisecond')",
        )
        .bind(&id)
        .bind(format!("q{i}"))
        .bind(token.hash().as_slice())
        .bind(i32::try_from(i).unwrap())
        .execute(pool)
        .await
        .unwrap();
        ids.push(id);
    }
    ids
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn submissions_are_screened_and_start_pending(pool: PgPool) {
    let app = router(&pool, config(None));
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": " 為什麼這裡會 race？ ", "source": "quiz" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(r.json["status"], "pending");
    let stored: (String, String, String) =
        sqlx::query_as("select text, source, status from questions")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(
        stored,
        (
            "為什麼這裡會 race？".into(),
            "quiz".into(),
            "pending".into()
        )
    );

    for (text, why) in [
        (
            "token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 漏了",
            "looks like it contains a key or token",
        ),
        ("看 https://evil.example", "must not contain links"),
        ("寫信 a@b.co", "must not contain email addresses"),
        ("靠北 bug", "contains a word that is not allowed"),
        (&"問".repeat(81), "must be at most 80 characters"),
        ("a\nb", "must be a single line without control characters"),
    ] {
        let r = call(
            &app,
            "POST",
            "/v1/questions",
            None,
            Some(&json!({ "text": text, "source": "story" })),
        )
        .await;
        assert_eq!(r.status, StatusCode::UNPROCESSABLE_ENTITY, "{text}");
        assert_eq!(r.json["errors"][0]["pointer"], "/text");
        assert_eq!(r.json["errors"][0]["detail"], why);
        assert!(
            !r.json.to_string().contains("ghp_"),
            "rejection must not echo the text"
        );
    }
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": "hi", "source": "card" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::BAD_REQUEST);

    let count: i64 = sqlx::query_scalar("select count(*) from questions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 1);
    // Pending questions are not on the wall.
    let r = call(&app, "GET", "/v1/questions/approved", None, None).await;
    assert_eq!(r.json["items"], json!([]));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn only_the_admin_token_moderates(pool: PgPool) {
    let gh = github_users([1]).await;
    let app = router(&pool, config(Some(&gh)));
    let (id, token) = submit(&app, "我該不該讀研究所？").await;
    let approve = format!("/v1/admin/questions/{id}/approve");
    let reject = format!("/v1/admin/questions/{id}/reject");

    for uri in ["/v1/admin/questions"] {
        assert_eq!(
            call(&app, "GET", uri, None, None).await.status,
            StatusCode::UNAUTHORIZED
        );
    }
    for (method, uri) in [
        ("POST", approve.as_str()),
        ("POST", reject.as_str()),
        ("GET", "/v1/admin/questions"),
    ] {
        assert_eq!(
            call(&app, method, uri, None, None).await.status,
            StatusCode::UNAUTHORIZED,
            "{uri}"
        );
        assert_eq!(
            call(&app, method, uri, Some("Basic YWRtaW4="), None)
                .await
                .status,
            StatusCode::UNAUTHORIZED,
            "{uri}"
        );
        assert_eq!(
            call(&app, method, uri, Some(&github(1)), None).await.status,
            StatusCode::UNAUTHORIZED,
            "{uri}: GitHub identity"
        );
        assert_eq!(
            call(&app, method, uri, Some(&bearer(&token)), None)
                .await
                .status,
            StatusCode::FORBIDDEN,
            "{uri}: delete token"
        );
        assert_eq!(
            call(&app, method, uri, Some(&bearer("test-admin-tokeN")), None)
                .await
                .status,
            StatusCode::FORBIDDEN,
            "{uri}"
        );
    }
    let status: String = sqlx::query_scalar("select status from questions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(status, "pending", "nothing changed");

    // No ADMIN_TOKEN_HASH configured: nobody moderates.
    let mut c = config(None);
    c.admin_token_hash = None;
    let closed = router(&pool, c);
    assert_eq!(
        call(&closed, "POST", &approve, Some(&admin()), None)
            .await
            .status,
        StatusCode::FORBIDDEN
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn moderation_flow(pool: PgPool) {
    let app = router(&pool, config(None));
    let (a, _) = submit(&app, "A？").await;
    let (b, _) = submit(&app, "B？").await;
    let (c, _) = submit(&app, "C？").await;

    let r = call(
        &app,
        "GET",
        "/v1/admin/questions?status=pending&limit=2",
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(r.json["total"], 3);
    let ids: Vec<&str> = r.json["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, [a.as_str(), b.as_str()], "oldest first");
    assert_eq!(r.json["items"][0]["source"], "story");
    assert_eq!(r.json["items"][0]["status"], "pending");
    let cursor = r.json["next_cursor"].as_str().unwrap().to_owned();
    let r = call(
        &app,
        "GET",
        &format!("/v1/admin/questions?cursor={cursor}"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.json["items"][0]["id"], c.as_str());
    assert_eq!(r.json["next_cursor"], Value::Null);

    approve_id(&app, &a).await;
    approve_id(&app, &a).await; // idempotent
    approve_id(&app, &b).await;
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{c}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let r = call(
        &app,
        "POST",
        "/v1/admin/questions/AAAAAAAAAAAAAAAAAAAAAA/approve",
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);

    let r = call(&app, "GET", "/v1/admin/questions", Some(&admin()), None).await;
    assert_eq!(r.json["total"], 0, "default status is pending");
    let r = call(
        &app,
        "GET",
        "/v1/admin/questions?status=rejected",
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.json["total"], 1);
    let r = call(
        &app,
        "GET",
        "/v1/admin/questions?status=nope",
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::BAD_REQUEST);

    let r = call(&app, "GET", "/v1/questions/approved", None, None).await;
    let texts: Vec<&str> = r.json["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["text"].as_str().unwrap())
        .collect();
    assert_eq!(texts, ["B？", "A？"], "newest first");
    assert!(
        r.json["items"][0]["approved_at"]
            .as_str()
            .unwrap()
            .contains('T')
    );

    // Rejecting an approved question takes it off the wall.
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{a}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let r = call(&app, "GET", "/v1/questions/approved", None, None).await;
    assert_eq!(r.json["items"].as_array().unwrap().len(), 1);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn approved_pages(pool: PgPool) {
    let app = router(&pool, config(None));
    let ids = seed_approved(&pool, 5).await;
    let r = call(&app, "GET", "/v1/questions/approved?limit=2", None, None).await;
    let page: Vec<&str> = r.json["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_str().unwrap())
        .collect();
    assert_eq!(page, [ids[4].as_str(), ids[3].as_str()]);
    let mut cursor = r.json["next_cursor"].as_str().unwrap().to_owned();
    let mut seen = 2;
    loop {
        let r = call(
            &app,
            "GET",
            &format!("/v1/questions/approved?limit=2&cursor={cursor}"),
            None,
            None,
        )
        .await;
        seen += r.json["items"].as_array().unwrap().len();
        match r.json["next_cursor"].as_str() {
            Some(c) => cursor = c.to_owned(),
            None => break,
        }
    }
    assert_eq!(seen, 5);
    for bad in ["limit=0", "limit=101", "cursor=garbage", "cursor=1.%21"] {
        let r = call(
            &app,
            "GET",
            &format!("/v1/questions/approved?{bad}"),
            None,
            None,
        )
        .await;
        assert_eq!(r.status, StatusCode::BAD_REQUEST, "{bad}");
    }
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn delete_own_question(pool: PgPool) {
    let app = router(&pool, config(None));
    let (id, token) = submit(&app, "刪掉我？").await;
    let (_, other) = submit(&app, "別刪我？").await;
    let uri = format!("/v1/questions/{id}");
    assert_eq!(
        call(&app, "DELETE", &uri, None, None).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&bearer(&other)), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&bearer(&token)), None)
            .await
            .status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        call(&app, "DELETE", &uri, Some(&bearer(&token)), None)
            .await
            .status,
        StatusCode::NOT_FOUND
    );
    let left: i64 = sqlx::query_scalar("select count(*) from questions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(left, 1);
}

// ---------------------------------------------------------------------------------------------
// SSE

/// An open event stream, read incrementally.
struct EventReader {
    body: axum::body::BodyDataStream,
    buf: String,
}

impl EventReader {
    async fn open(app: &Router, req: Request<Body>) -> (axum::http::response::Parts, Self) {
        let res = tower::ServiceExt::oneshot(app.clone(), req).await.unwrap();
        let (parts, body) = res.into_parts();
        (
            parts,
            Self {
                body: body.into_data_stream(),
                buf: String::new(),
            },
        )
    }

    /// The next complete SSE block (up to a blank line), or `None` after `wait`.
    async fn next_block(&mut self, wait: Duration) -> Option<String> {
        loop {
            if let Some(end) = self.buf.find("\n\n") {
                let block = self.buf[..end].to_owned();
                self.buf.drain(..end + 2);
                return Some(block);
            }
            match tokio::time::timeout(wait, self.body.next()).await {
                Ok(Some(Ok(bytes))) => self.buf.push_str(std::str::from_utf8(&bytes).unwrap()),
                _ => return None,
            }
        }
    }

    /// The next `event: question`, skipping comments, as `(id, data)`.
    async fn next_question(&mut self, wait: Duration) -> Option<(String, Value)> {
        loop {
            let block = self.next_block(wait).await?;
            if block.starts_with(':') {
                continue;
            }
            let mut id = None;
            let mut data = None;
            let mut event = None;
            for line in block.lines() {
                if let Some(v) = line.strip_prefix("id:") {
                    id = Some(v.trim().to_owned());
                } else if let Some(v) = line.strip_prefix("data:") {
                    data = Some(serde_json::from_str::<Value>(v.trim()).unwrap());
                } else if let Some(v) = line.strip_prefix("event:") {
                    event = Some(v.trim().to_owned());
                }
            }
            assert_eq!(event.as_deref(), Some("question"), "{block}");
            return Some((id.unwrap(), data.unwrap()));
        }
    }
}

const WAIT: Duration = Duration::from_secs(5);

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stream_sends_latest_fifty_then_live(pool: PgPool) {
    let app = router(&pool, config(None));
    let ids = seed_approved(&pool, 55).await;
    let (parts, mut events) =
        EventReader::open(&app, request("GET", "/v1/questions/stream", None, None)).await;
    assert_eq!(parts.status, StatusCode::OK);
    assert_eq!(parts.headers["content-type"], "text/event-stream");
    assert_eq!(parts.headers["cache-control"], "no-cache");

    // Initial batch: the latest 50, oldest first.
    let mut got = Vec::new();
    for _ in 0..50 {
        let (id, data) = events.next_question(WAIT).await.expect("initial batch");
        assert_eq!(data["id"], id.as_str());
        got.push(id);
    }
    assert_eq!(got, ids[5..]);
    assert!(
        events
            .next_question(Duration::from_millis(300))
            .await
            .is_none(),
        "nothing beyond the batch"
    );

    // Live push: a newly approved question arrives without reconnecting.
    let (id, _) = submit(&app, "即時嗎？").await;
    approve_id(&app, &id).await;
    let (live_id, data) = events.next_question(WAIT).await.expect("live event");
    assert_eq!(live_id, id);
    assert_eq!(data["text"], "即時嗎？");
    assert!(data["approved_at"].is_string());
    // Rejected and pending questions are never pushed.
    let (other, _) = submit(&app, "不要推？").await;
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{other}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    approve_id(&app, &id).await; // already approved: not pushed again
    assert!(
        events
            .next_question(Duration::from_millis(300))
            .await
            .is_none()
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stream_resumes_after_last_event_id(pool: PgPool) {
    let app = router(&pool, config(None));
    let ids = seed_approved(&pool, 6).await;

    let mut req = request("GET", "/v1/questions/stream", None, None);
    req.headers_mut()
        .insert("last-event-id", ids[3].parse().unwrap());
    let (_, mut events) = EventReader::open(&app, req).await;
    let (first, _) = events.next_question(WAIT).await.unwrap();
    let (second, _) = events.next_question(WAIT).await.unwrap();
    assert_eq!([first, second], [ids[4].clone(), ids[5].clone()]);
    assert!(
        events
            .next_question(Duration::from_millis(300))
            .await
            .is_none()
    );

    // An id that is not on the wall (unknown, purged or rejected) falls back to the latest batch.
    let mut req = request("GET", "/v1/questions/stream", None, None);
    req.headers_mut()
        .insert("last-event-id", "AAAAAAAAAAAAAAAAAAAAAA".parse().unwrap());
    let (_, mut events) = EventReader::open(&app, req).await;
    let (first, _) = events.next_question(WAIT).await.unwrap();
    assert_eq!(first, ids[0]);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stream_sends_heartbeats(pool: PgPool) {
    // Same routes with a 100 ms heartbeat instead of 25 s.
    let state = AppState::new(config(None), pool.clone());
    let (app, _) = OpenApiRouter::new()
        .nest(
            "/v1",
            router_with(&state, Wall::new(Duration::from_millis(100))),
        )
        .split_for_parts();
    let app = app.with_state(state);
    let (_, mut events) =
        EventReader::open(&app, request("GET", "/v1/questions/stream", None, None)).await;
    let block = events.next_block(WAIT).await.unwrap();
    assert_eq!(block, ": heartbeat");
    let block = events.next_block(WAIT).await.unwrap();
    assert_eq!(block, ": heartbeat");
    assert_eq!(HEARTBEAT, Duration::from_secs(25));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stream_applies_the_cors_allow_list(pool: PgPool) {
    let app = router(&pool, config(None));
    let mut req = request("GET", "/v1/questions/stream", None, None);
    req.headers_mut()
        .insert("origin", "http://localhost:5173".parse().unwrap());
    let (parts, _) = EventReader::open(&app, req).await;
    assert_eq!(parts.status, StatusCode::OK);
    assert_eq!(
        parts.headers["access-control-allow-origin"],
        "http://localhost:5173"
    );
    assert!(
        parts
            .headers
            .get("access-control-allow-credentials")
            .is_none()
    );

    let mut req = request("GET", "/v1/questions/stream", None, None);
    req.headers_mut()
        .insert("origin", "https://evil.example".parse().unwrap());
    let (parts, _) = EventReader::open(&app, req).await;
    assert!(parts.headers.get("access-control-allow-origin").is_none());
}
