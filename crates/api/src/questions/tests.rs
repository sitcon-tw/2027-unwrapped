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
        // D3-6: full-width and invisible-character bypasses (were 201).
        ("看 ｅｖｉｌ．ｃｏｍ 這網站", "must not contain links"),
        (
            "what the f\u{200C}uck",
            "contains a word that is not allowed",
        ),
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

    /// The next event, skipping comments, as `(event, id, data)`.
    async fn next_event(&mut self, wait: Duration) -> Option<(String, Option<String>, Value)> {
        loop {
            let block = self.next_block(wait).await?;
            if block.starts_with(':') {
                continue;
            }
            let (mut event, mut id, mut data) = (None, None, None);
            for line in block.lines() {
                if let Some(v) = line.strip_prefix("id:") {
                    id = Some(v.trim().to_owned());
                } else if let Some(v) = line.strip_prefix("data:") {
                    data = Some(serde_json::from_str::<Value>(v.trim()).unwrap());
                } else if let Some(v) = line.strip_prefix("event:") {
                    event = Some(v.trim().to_owned());
                }
            }
            return Some((event.expect("event name"), id, data.expect("data")));
        }
    }

    /// The next `event: question`, as `(id, data)`.
    async fn next_question(&mut self, wait: Duration) -> Option<(String, Value)> {
        let (event, id, data) = self.next_event(wait).await?;
        assert_eq!(event, "question");
        Some((id.expect("question events carry an id"), data))
    }
}

/// The question routes on their own, fed by a started hub whose listener is already up.
async fn wall_app(pool: &PgPool) -> (Router, Arc<Wall>) {
    let wall = Wall::start(pool.clone(), HEARTBEAT);
    wait_connections(&wall, 1).await;
    (app_with(pool, wall.clone()), wall)
}

fn app_with(pool: &PgPool, wall: Arc<Wall>) -> Router {
    let state = AppState::new(config(None), pool.clone());
    let (app, _) = OpenApiRouter::new()
        .nest("/v1", router_with(&state, wall))
        .split_for_parts();
    app.with_state(state)
}

/// Waits until the hub's listener has connected `n` times.
async fn wait_connections(wall: &Wall, n: u64) {
    let mut rx = wall.connections();
    tokio::time::timeout(WAIT, rx.wait_for(|c| *c >= n))
        .await
        .expect("listener connected in time")
        .unwrap();
}

const WAIT: Duration = Duration::from_secs(5);

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stream_sends_latest_fifty_then_live(pool: PgPool) {
    let (app, _wall) = wall_app(&pool).await;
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
            router_with(&state, Wall::local(Duration::from_millis(100))),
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

// ---------------------------------------------------------------------------------------------
// Cross-instance fan-out (LISTEN/NOTIFY) and retract

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn two_hubs_on_one_database_see_each_others_events(pool: PgPool) {
    let (a, _wall_a) = wall_app(&pool).await;
    let (b, _wall_b) = wall_app(&pool).await;
    let open = |app: &Router| {
        let app = app.clone();
        async move {
            EventReader::open(&app, request("GET", "/v1/questions/stream", None, None))
                .await
                .1
        }
    };
    let mut on_a = open(&a).await;
    let mut on_b = open(&b).await;

    // Approved on instance A: both walls get it, exactly once.
    let (id, _) = submit(&a, "跨機器？").await;
    approve_id(&a, &id).await;
    assert_eq!(on_a.next_question(WAIT).await.unwrap().0, id);
    assert_eq!(on_b.next_question(WAIT).await.unwrap().0, id);

    // Rejected on instance B: both walls drop it.
    let r = call(
        &b,
        "POST",
        &format!("/v1/admin/questions/{id}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    for events in [&mut on_a, &mut on_b] {
        let (event, sse_id, data) = events.next_event(WAIT).await.unwrap();
        assert_eq!(event, "retract");
        assert_eq!(
            sse_id, None,
            "retract keeps Last-Event-ID on the last question"
        );
        assert_eq!(data, json!({ "id": id }));
        assert!(
            events
                .next_event(Duration::from_millis(300))
                .await
                .is_none(),
            "no duplicates"
        );
    }
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn retract_on_reject_or_delete_of_approved_only(pool: PgPool) {
    let (app, _wall) = wall_app(&pool).await;
    let (_, mut events) =
        EventReader::open(&app, request("GET", "/v1/questions/stream", None, None)).await;

    // Rejecting or deleting a question that was never approved sends nothing.
    let (pending, pending_token) = submit(&app, "還沒審？").await;
    let (pending2, _) = submit(&app, "也還沒？").await;
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{pending2}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let r = call(
        &app,
        "DELETE",
        &format!("/v1/questions/{pending}"),
        Some(&bearer(&pending_token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    assert!(
        events
            .next_event(Duration::from_millis(300))
            .await
            .is_none()
    );

    // The author deletes an approved question: the wall drops it.
    let (id, token) = submit(&app, "我要撤回？").await;
    approve_id(&app, &id).await;
    assert_eq!(events.next_question(WAIT).await.unwrap().0, id);
    let r = call(
        &app,
        "DELETE",
        &format!("/v1/questions/{id}"),
        Some(&bearer(&token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let (event, _, data) = events.next_event(WAIT).await.unwrap();
    assert_eq!((event.as_str(), data), ("retract", json!({ "id": id })));

    // A moderator rejects an approved question.
    let (id, _) = submit(&app, "審過又撤？").await;
    approve_id(&app, &id).await;
    assert_eq!(events.next_question(WAIT).await.unwrap().0, id);
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{id}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let (event, _, data) = events.next_event(WAIT).await.unwrap();
    assert_eq!((event.as_str(), data), ("retract", json!({ "id": id })));
    // Rejecting it again is not a second retract.
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{id}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    assert!(
        events
            .next_event(Duration::from_millis(300))
            .await
            .is_none()
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn listener_reconnects_and_resyncs_streams(pool: PgPool) {
    let (app, wall) = wall_app(&pool).await;
    let (_, mut before) =
        EventReader::open(&app, request("GET", "/v1/questions/stream", None, None)).await;

    // Kill the listener's backend, as a database restart or a proxy idle timeout would.
    let killed: Vec<bool> = sqlx::query_scalar(
        "select pg_terminate_backend(pid) from pg_stat_activity
         where datname = current_database() and query ilike 'listen%'",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(killed, [true], "exactly one listener connection");

    // It comes back by itself, and open streams end so clients resume with Last-Event-ID.
    wait_connections(&wall, 2).await;
    assert!(
        before.next_event(WAIT).await.is_none(),
        "stream ended after the resync"
    );

    let (_, mut after) =
        EventReader::open(&app, request("GET", "/v1/questions/stream", None, None)).await;
    let (id, _) = submit(&app, "重連了嗎？").await;
    approve_id(&app, &id).await;
    assert_eq!(after.next_question(WAIT).await.unwrap().0, id);
}

#[test]
fn wall_messages_round_trip_as_tagged_json() {
    let q = ApprovedQuestion {
        id: "AAAAAAAAAAAAAAAAAAAAAA".into(),
        text: "為什麼？".into(),
        approved_at: time::macros::datetime!(2027-03-13 10:00 UTC),
    };
    let msg = WallMessage::Question(q);
    let json = serde_json::to_value(&msg).unwrap();
    assert_eq!(json["type"], "question");
    assert_eq!(json["text"], "為什麼？");
    assert_eq!(serde_json::from_value::<WallMessage>(json).unwrap(), msg);
    let r = WallMessage::Retract {
        id: "AAAAAAAAAAAAAAAAAAAAAA".into(),
    };
    assert_eq!(
        serde_json::to_string(&r).unwrap(),
        r#"{"type":"retract","id":"AAAAAAAAAAAAAAAAAAAAAA"}"#
    );
    // Garbage on the channel is ignored, not a panic.
    Wall::local(HEARTBEAT).dispatch("not json");
}

// ---------------------------------------------------------------------------------------------
// 3/13 venue NAT: per-IP limits sized for hundreds of attendees, plus IP-independent anti-spam

/// `req` sent from one fixed address, like every attendee behind the venue NAT.
fn from_venue(mut req: Request<Body>) -> Request<Body> {
    req.extensions_mut()
        .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
            [192, 0, 2, 13],
            443,
        ))));
    req
}

async fn statuses_from_venue(
    app: &Router,
    n: u32,
    make: impl Fn(u32) -> Request<Body>,
) -> Vec<StatusCode> {
    let mut out = Vec::new();
    for i in 0..n {
        out.push(
            crate::twins::test_support::send(app, from_venue(make(i)))
                .await
                .status,
        );
    }
    out
}

fn limited_after(s: &[StatusCode], burst: u32) {
    let burst = usize::try_from(burst).unwrap();
    assert!(
        s[..burst]
            .iter()
            .all(|c| *c != StatusCode::TOO_MANY_REQUESTS),
        "{s:?}"
    );
    assert!(
        s[burst..]
            .iter()
            .all(|c| *c == StatusCode::TOO_MANY_REQUESTS),
        "{s:?}"
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn venue_nat_gets_room_for_many_attendees(pool: PgPool) {
    let app = router(&pool, config(None));
    // Questions: 30 different attendees behind one address get through.
    let s = statuses_from_venue(&app, SUBMIT_BURST + 2, |i| {
        request(
            "POST",
            "/v1/questions",
            None,
            Some(&json!({ "text": format!("第 {i} 個問題？"), "source": "story" })),
        )
    })
    .await;
    limited_after(&s, SUBMIT_BURST);
    assert!(s[..30].iter().all(|c| *c == StatusCode::CREATED));
    // Twins and groups: 15 each (unauthenticated group calls are cheap 401s but still count).
    let v: Vec<i16> = vec![1; 32];
    let s = statuses_from_venue(&app, crate::twins::JOIN_BURST + 2, |_| {
        request(
            "POST",
            "/v1/twins",
            None,
            Some(&json!({ "vector": v, "age_confirmed": true, "city": "TPE", "gift_command": 1 })),
        )
    })
    .await;
    limited_after(&s, crate::twins::JOIN_BURST);
    for uri in ["/v1/groups", "/v1/groups/orbit-blue-01/members"] {
        let s = statuses_from_venue(&app, crate::groups::POST_BURST + 2, |_| {
            request("POST", uri, None, Some(&json!({ "name": "x" })))
        })
        .await;
        limited_after(&s, crate::groups::POST_BURST);
    }
    assert_eq!(
        (
            SUBMIT_BURST,
            SUBMIT_PERIOD,
            crate::twins::JOIN_BURST,
            crate::groups::POST_BURST
        ),
        (30, Duration::from_secs(2), 15, 15)
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn duplicate_questions_within_ten_minutes_are_409(pool: PgPool) {
    let app = router(&pool, config(None));
    let (first, first_token) = submit(&app, "為什麼這裡會 race？").await;
    // Case, spacing, punctuation and emoji do not make it new.
    for again in [
        "為什麼這裡會 race？",
        "  為什麼 這裡會 RACE ?!",
        "為什麼這裡會race🤔",
    ] {
        let r = call(
            &app,
            "POST",
            "/v1/questions",
            None,
            Some(&json!({ "text": again, "source": "quiz" })),
        )
        .await;
        assert_eq!(r.status, StatusCode::CONFLICT, "{again}");
        assert_eq!(r.slug(), "conflict");
        assert_eq!(r.headers["content-type"], "application/problem+json");
        assert_eq!(
            r.json["detail"],
            "Someone just asked this. Try asking it a different way, or wait a few minutes."
        );
        assert!(
            !r.json.to_string().contains("race"),
            "the text is not echoed"
        );
    }
    submit(&app, "為什麼那裡會 race？").await; // a different question is fine

    // Still a duplicate after a moderator rejects the first copy.
    let r = call(
        &app,
        "POST",
        &format!("/v1/admin/questions/{first}/reject"),
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": "為什麼這裡會 race？", "source": "story" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::CONFLICT);

    // Ten minutes later it may be asked again.
    sqlx::query("update questions set created_at = now() - interval '11 minutes' where id = $1")
        .bind(&first)
        .execute(&pool)
        .await
        .unwrap();
    let (second, _) = submit(&app, "為什麼這裡會 race？").await;

    // Only the owner's token deletes; the stored key is the normalized text.
    let r = call(
        &app,
        "DELETE",
        &format!("/v1/questions/{second}"),
        Some(&bearer(&first_token)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::UNAUTHORIZED, "someone else's token");
    let stored: Vec<Option<String>> =
        sqlx::query_scalar("select text_key from questions order by created_at")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert!(stored.iter().all(|k| {
        k.as_deref()
            .is_some_and(|k| !k.contains(' ') && k == k.to_lowercase())
    }));
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn racing_duplicates_store_one_question(pool: PgPool) {
    let app = router(&pool, config(None));
    let body = json!({ "text": "同時送出？", "source": "story" });
    let mut tasks = Vec::new();
    for _ in 0..8 {
        let app = app.clone();
        let body = body.clone();
        tasks.push(tokio::spawn(async move {
            call(&app, "POST", "/v1/questions", None, Some(&body))
                .await
                .status
        }));
    }
    let mut created = 0;
    for t in tasks {
        match t.await.unwrap() {
            StatusCode::CREATED => created += 1,
            StatusCode::CONFLICT => {}
            other => panic!("{other}"),
        }
    }
    assert_eq!(created, 1);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn a_full_moderation_queue_answers_429_with_a_friendly_detail(pool: PgPool) {
    let mut c = config(None);
    c.questions_pending_max = 3;
    let app = router(&pool, c);
    let mut ids = Vec::new();
    for i in 0..3 {
        ids.push(submit(&app, &format!("排隊 {i}？")).await.0);
    }
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": "排不進去？", "source": "story" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(r.slug(), "rate-limited");
    assert_eq!(r.headers["retry-after"], "60");
    assert_eq!(
        r.json["detail"],
        "The question queue is busy. Please try again in a minute."
    );

    // Moderating one frees a slot; approved and rejected questions do not count.
    approve_id(&app, &ids[0]).await;
    submit(&app, "排得進去了？").await;
    let r = call(
        &app,
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": "又滿了？", "source": "story" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(crate::config::DEFAULT_QUESTIONS_PENDING_MAX, 2000);
}

// ---------------------------------------------------------------------------------------------
// D3-2: queue flood

fn submit_from(ip: [u8; 4], text: &str) -> Request<Body> {
    let mut req = request(
        "POST",
        "/v1/questions",
        None,
        Some(&json!({ "text": text, "source": "story" })),
    );
    req.extensions_mut()
        .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
            ip, 1,
        ))));
    req
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_2_ten_ips_of_junk_no_longer_lock_everyone_out(pool: PgPool) {
    // D3's repro: 10 client IPs send 30 different junk questions each (300 in a few seconds).
    let app = router(&pool, config(None));
    for ip in 1..=10u8 {
        for i in 0..30 {
            let r = crate::twins::test_support::send(
                &app,
                submit_from([203, 0, 113, ip], &format!("junk {ip} {i} zz")),
            )
            .await;
            assert_eq!(r.status, StatusCode::CREATED, "ip {ip} #{i}");
        }
    }
    // A legitimate attendee from a fresh IP still gets in (the queue now holds 2000).
    let r =
        crate::twins::test_support::send(&app, submit_from([198, 51, 100, 7], "我真的有問題？"))
            .await;
    assert_eq!(r.status, StatusCode::CREATED);
    assert_eq!(crate::config::DEFAULT_QUESTIONS_PENDING_MAX, 2000);
    assert_eq!(crate::config::DEFAULT_QUESTIONS_PENDING_PER_SOURCE, 40);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_2_one_source_is_capped_and_others_are_not(pool: PgPool) {
    let mut c = config(None);
    c.questions_pending_per_source = 5;
    let app = router(&pool, c);
    let flood = [203, 0, 113, 66];
    for i in 0..5 {
        let r = crate::twins::test_support::send(&app, submit_from(flood, &format!("spam {i} zz")))
            .await;
        assert_eq!(r.status, StatusCode::CREATED);
    }
    let r = crate::twins::test_support::send(&app, submit_from(flood, "spam 5 zz")).await;
    assert_eq!(r.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        r.json["detail"],
        "The question queue is busy. Please try again in a minute."
    );
    assert_eq!(r.headers["retry-after"], "60");
    // Everyone else is unaffected.
    let r = crate::twins::test_support::send(&app, submit_from([198, 51, 100, 7], "正常的問題？"))
        .await;
    assert_eq!(r.status, StatusCode::CREATED);
    let legit = r.json["id"].as_str().unwrap().to_owned();

    // Only an HMAC is stored, only on pending rows, and moderation drops it.
    let hashes: Vec<Option<Vec<u8>>> = sqlx::query_scalar("select source_hash from questions")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert!(
        hashes
            .iter()
            .all(|h| h.as_ref().is_some_and(|h| h.len() == 32))
    );
    let row: String = sqlx::query_scalar("select row_to_json(q)::text from questions q limit 1")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(!row.contains("203.0.113"), "no IP stored: {row}");
    approve_id(&app, &legit).await;
    let cleared: Option<Vec<u8>> =
        sqlx::query_scalar("select source_hash from questions where id = $1")
            .bind(&legit)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(cleared, None);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_2_reject_source_clears_a_flood_in_one_action(pool: PgPool) {
    let app = router(&pool, config(None));
    let mut flood_ids = Vec::new();
    for i in 0..6 {
        let r = crate::twins::test_support::send(
            &app,
            submit_from([203, 0, 113, 66], &format!("spam {i} zz")),
        )
        .await;
        flood_ids.push(r.json["id"].as_str().unwrap().to_owned());
    }
    let r = crate::twins::test_support::send(&app, submit_from([198, 51, 100, 7], "正常的問題？"))
        .await;
    let legit = r.json["id"].as_str().unwrap().to_owned();

    let uri = format!("/v1/admin/questions/{}/reject-source", flood_ids[2]);
    assert_eq!(
        call(&app, "POST", &uri, None, None).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "POST", &uri, Some(&bearer("nope")), None)
            .await
            .status,
        StatusCode::FORBIDDEN
    );
    let r = call(&app, "POST", &uri, Some(&admin()), None).await;
    assert_eq!(r.status, StatusCode::OK);
    assert_eq!(r.json, json!({ "rejected": 6 }));

    let pending: Vec<String> =
        sqlx::query_scalar("select id from questions where status = 'pending'")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert_eq!(pending, [legit]);
    let left: i64 = sqlx::query_scalar(
        "select count(*) from questions where source_hash is not null and status <> 'pending'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(left, 0);
    // Again on a moderated question: nothing else to reject.
    let r = call(&app, "POST", &uri, Some(&admin()), None).await;
    assert_eq!(r.json, json!({ "rejected": 0 }));
    let r = call(
        &app,
        "POST",
        "/v1/admin/questions/AAAAAAAAAAAAAAAAAAAAAA/reject-source",
        Some(&admin()),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
}

#[test]
fn d3_2_source_hash_is_daily_salted_and_per_slash_64() {
    use time::macros::datetime;
    let ip = |s: &str| crate::middleware::rate_limit_key(s.parse().unwrap());
    let day1 = datetime!(2027-03-13 10:00 +08:00);
    let same_day = datetime!(2027-03-13 23:59 +08:00);
    let next_day = datetime!(2027-03-14 00:00 +08:00);
    let h = |addr: &str, at| source_hash("secret-0123456789abcdef0123456789", ip(addr), at);
    assert_eq!(h("203.0.113.1", day1), h("203.0.113.1", same_day));
    assert_ne!(
        h("203.0.113.1", day1),
        h("203.0.113.1", next_day),
        "a new Taipei day, a new salt"
    );
    assert_ne!(h("203.0.113.1", day1), h("203.0.113.2", day1));
    assert_eq!(
        h("2001:db8:1:2::1", day1),
        h("2001:db8:1:2::ffff", day1),
        "same /64"
    );
    assert_ne!(h("2001:db8:1:2::1", day1), h("2001:db8:1:3::1", day1));
}

// ---------------------------------------------------------------------------------------------
// D3-4: SSE limits

fn stream_from(ip: [u8; 4]) -> Request<Body> {
    let mut req = request("GET", "/v1/questions/stream", None, None);
    req.extensions_mut()
        .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
            ip, 1,
        ))));
    req
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_4_streams_are_capped_globally_and_per_source(pool: PgPool) {
    // D3's repro held 100 streams from 10 IPs; here the caps are 3 per source, 8 in total.
    let mut c = config(None);
    c.sse_max_streams = 8;
    c.sse_max_streams_per_source = 3;
    let app = router(&pool, c);
    let mut held = Vec::new();
    for _ in 0..3 {
        let (parts, events) = EventReader::open(&app, stream_from([203, 0, 113, 1])).await;
        assert_eq!(parts.status, StatusCode::OK);
        held.push(events);
    }
    let (parts, mut refused) = EventReader::open(&app, stream_from([203, 0, 113, 1])).await;
    assert_eq!(
        parts.status,
        StatusCode::SERVICE_UNAVAILABLE,
        "4th stream from one network"
    );
    assert_eq!(parts.headers["retry-after"], "30");
    assert_eq!(parts.headers["content-type"], "application/problem+json");
    let body = refused.next_block(Duration::from_millis(500)).await;
    assert!(body.is_none() || !body.unwrap().contains("event:"));

    for ip in 2..=6u8 {
        let (parts, events) = EventReader::open(&app, stream_from([203, 0, 113, ip])).await;
        assert_eq!(parts.status, StatusCode::OK, "ip {ip}");
        held.push(events);
    }
    let (parts, _) = EventReader::open(&app, stream_from([203, 0, 113, 9])).await;
    assert_eq!(
        parts.status,
        StatusCode::SERVICE_UNAVAILABLE,
        "9th stream on the instance"
    );

    // A client that goes away frees its slot.
    drop(held.pop());
    let (parts, _keep) = EventReader::open(&app, stream_from([203, 0, 113, 9])).await;
    assert_eq!(parts.status, StatusCode::OK);
    assert_eq!(
        (
            crate::config::DEFAULT_SSE_MAX_STREAMS,
            crate::config::DEFAULT_SSE_MAX_STREAMS_PER_SOURCE
        ),
        (1000, 20)
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_4_streams_end_after_their_lifetime_despite_heartbeats(pool: PgPool) {
    let state = AppState::new(
        {
            let mut c = config(None);
            c.sse_max_lifetime = Duration::from_millis(600);
            c
        },
        pool.clone(),
    );
    // Heartbeats every 100 ms would keep it alive forever without the lifetime cap.
    let (app, _) = OpenApiRouter::new()
        .nest(
            "/v1",
            router_with(&state, Wall::local(Duration::from_millis(100))),
        )
        .split_for_parts();
    let app = app.with_state(state);
    let started = tokio::time::Instant::now();
    let (_, mut events) = EventReader::open(&app, stream_from([203, 0, 113, 1])).await;
    let mut heartbeats = 0;
    while let Some(block) = events.next_block(WAIT).await {
        assert_eq!(block, ": heartbeat");
        heartbeats += 1;
    }
    let lived = started.elapsed();
    assert!(heartbeats >= 2, "{heartbeats}");
    assert!(
        lived >= Duration::from_millis(600) && lived < Duration::from_secs(3),
        "{lived:?}"
    );
    assert_eq!(
        crate::config::DEFAULT_SSE_MAX_LIFETIME,
        Duration::from_secs(1800)
    );
}
