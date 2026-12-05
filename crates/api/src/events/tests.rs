use serde_json::json;
use sqlx::PgPool;

use super::*;
use crate::twins::test_support::{ADMIN_TOKEN, bearer, call, config, router};

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn events_increment_one_anonymous_counter(pool: PgPool) {
    let app = router(&pool, config(None));
    for body in [
        json!({ "name": "share_click", "card": "c" }),
        json!({ "name": "share_click", "card": "c" }),
        json!({ "name": "share_click", "card": "story-three-whys" }),
        json!({ "name": "card_download", "card": "c" }),
        json!({ "name": "card_download" }),
    ] {
        let r = call(&app, "POST", "/v1/events", None, Some(&body)).await;
        assert_eq!(r.status, StatusCode::NO_CONTENT, "{body}");
    }
    for bad in [
        json!({ "name": "page_view", "card": "c" }),
        json!({ "name": "share_click", "card": "C" }),
        json!({ "name": "share_click", "card": "" }),
        json!({ "name": "share_click", "card": "x".repeat(41) }),
        json!({ "name": "share_click", "card": "<script>" }),
        json!({ "name": "share_click", "card": null }),
        json!({ "name": "share_click", "card": "c", "ip": "1.2.3.4" }),
        json!({ "card": "c" }),
    ] {
        let r = call(&app, "POST", "/v1/events", None, Some(&bad)).await;
        assert_eq!(r.status, StatusCode::BAD_REQUEST, "{bad}");
    }

    // The table holds only (day, name, card, count): nothing that identifies a sender.
    let columns: Vec<String> = sqlx::query_scalar(
        "select column_name::text from information_schema.columns
         where table_name = 'event_counts' order by ordinal_position",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(columns, ["day", "name", "card", "count"]);

    let r = call(
        &app,
        "GET",
        "/v1/admin/stats",
        Some(&bearer(ADMIN_TOKEN)),
        None,
    )
    .await;
    assert_eq!(r.status, StatusCode::OK);
    let today: String = sqlx::query_scalar(
        "select to_char((now() at time zone 'Asia/Taipei')::date, 'YYYY-MM-DD')",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        r.json,
        json!({ "days": [
            { "day": today, "name": "card_download", "card": "", "count": 1 },
            { "day": today, "name": "card_download", "card": "c", "count": 1 },
            { "day": today, "name": "share_click", "card": "c", "count": 2 },
            { "day": today, "name": "share_click", "card": "story-three-whys", "count": 1 },
        ]})
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stats_are_ordered_newest_day_first(pool: PgPool) {
    sqlx::query(
        "insert into event_counts (day, name, card, count) values
         ('2026-12-28', 'share_click', 'a', 5), ('2026-12-29', 'share_click', 'a', 7)",
    )
    .execute(&pool)
    .await
    .unwrap();
    let app = router(&pool, config(None));
    let r = call(
        &app,
        "GET",
        "/v1/admin/stats",
        Some(&bearer(ADMIN_TOKEN)),
        None,
    )
    .await;
    let days: Vec<&str> = r.json["days"]
        .as_array()
        .unwrap()
        .iter()
        .map(|d| d["day"].as_str().unwrap())
        .collect();
    assert_eq!(days, ["2026-12-29", "2026-12-28"]);
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn stats_need_the_admin_token(pool: PgPool) {
    let app = router(&pool, config(None));
    assert_eq!(
        call(&app, "GET", "/v1/admin/stats", None, None)
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "GET", "/v1/admin/stats", Some("GitHub x"), None)
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        call(&app, "GET", "/v1/admin/stats", Some(&bearer("wrong")), None)
            .await
            .status,
        StatusCode::FORBIDDEN
    );
    let mut c = config(None);
    c.admin_token_hash = None;
    let closed = router(&pool, c);
    assert_eq!(
        call(
            &closed,
            "GET",
            "/v1/admin/stats",
            Some(&bearer(ADMIN_TOKEN)),
            None
        )
        .await
        .status,
        StatusCode::FORBIDDEN
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn events_are_rate_limited(pool: PgPool) {
    use axum::extract::ConnectInfo;
    let app = router(&pool, config(None));
    let mut statuses = Vec::new();
    for _ in 0..22 {
        let mut req = crate::twins::test_support::request(
            "POST",
            "/v1/events",
            None,
            Some(&json!({ "name": "share_click", "card": "a" })),
        );
        // One sender for every request.
        req.extensions_mut()
            .insert(ConnectInfo(std::net::SocketAddr::from(([192, 0, 2, 1], 1))));
        statuses.push(crate::twins::test_support::send(&app, req).await.status);
    }
    assert!(
        statuses[..20].iter().all(|s| *s == StatusCode::NO_CONTENT),
        "{statuses:?}"
    );
    assert!(
        statuses[20..]
            .iter()
            .all(|s| *s == StatusCode::TOO_MANY_REQUESTS),
        "{statuses:?}"
    );
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn events_accept_text_plain_json(pool: PgPool) {
    use axum::body::Body;
    let app = router(&pool, config(None));
    let text = |ct: &str, body: &str| {
        let mut req = axum::http::Request::post("/v1/events")
            .header("content-type", ct)
            .body(Body::from(body.to_owned()))
            .unwrap();
        req.extensions_mut()
            .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
                [198, 51, 100, 9],
                1,
            ))));
        req
    };
    let send = |req| crate::twins::test_support::send(&app, req);
    // Both content types count into the same row.
    let r = call(
        &app,
        "POST",
        "/v1/events",
        None,
        Some(&json!({ "name": "share_click", "card": "c" })),
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let r = send(text(
        "text/plain;charset=UTF-8",
        r#"{"name":"share_click","card":"c"}"#,
    ))
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    let count: i64 = sqlx::query_scalar(
        "select count from event_counts where name = 'share_click' and card = 'c'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 2);
    // Same validation; malformed text is 400.
    for body in [
        "{",
        "share_click",
        r#"{"name":"page_view"}"#,
        r#"{"name":"share_click","card":"C"}"#,
    ] {
        let r = send(text("text/plain;charset=UTF-8", body)).await;
        assert_eq!(r.status, StatusCode::BAD_REQUEST, "{body}");
        assert_eq!(r.slug(), "bad-request");
    }
}

/// D3-1: every event name in the contract is accepted by the database too.
#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn every_contract_event_name_is_stored(pool: PgPool) {
    let app = router(&pool, config(None));
    for body in [
        json!({ "name": "share_click", "card": "a" }),
        json!({ "name": "card_download", "card": "b" }),
        json!({ "name": "landing", "card": "card-c" }),
        json!({ "name": "landing", "card": "direct" }),
        json!({ "name": "cta_click", "card": "cfp" }),
        json!({ "name": "cta_click", "card": "tickets" }),
    ] {
        let r = call(&app, "POST", "/v1/events", None, Some(&body)).await;
        assert_eq!(r.status, StatusCode::NO_CONTENT, "{body}");
    }
    let rows: i64 = sqlx::query_scalar("select count(*) from event_counts")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(rows, 6);
}

// ---------------------------------------------------------------------------------------------
// D3-7: event abuse

#[test]
fn d3_7_story_ids_match_the_model_package() {
    let ts = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../packages/model/src/types.ts"
    ))
    .unwrap();
    let start = ts
        .find("export const STORY_IDS = [")
        .expect("STORY_IDS in types.ts");
    let block = &ts[start..start + ts[start..].find("] as const").unwrap()];
    let ids: Vec<&str> = block
        .lines()
        .map(str::trim)
        .filter(|l| l.starts_with('\''))
        .map(|l| l.trim_end_matches(',').trim_matches('\''))
        .collect();
    assert_eq!(ids, STORY_IDS);
}

#[test]
fn d3_7_only_known_cards() {
    for ok in [
        "a",
        "b",
        "c",
        "leak",
        "group",
        "readme",
        "direct",
        "cfp",
        "tickets",
        "card-a",
        "card-readme",
        "card-group",
        "story-credits",
        "story-year-in-answers",
    ] {
        assert!(is_card(ok), "{ok}");
    }
    for bad in [
        "victim-1-5155",
        "story-12",
        "story-",
        "card-",
        "card-x",
        "d",
        "other",
        "README",
        "",
    ] {
        assert!(!is_card(bad), "{bad}");
    }
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_7_per_recipient_cards_and_foreign_origins_are_refused(pool: PgPool) {
    use axum::body::Body;
    let app = router(&pool, config(None));
    let post = |origin: Option<&str>, body: &str| {
        let mut b = axum::http::Request::post("/v1/events")
            .header("content-type", "text/plain;charset=UTF-8");
        if let Some(o) = origin {
            b = b.header("origin", o);
        }
        let mut req = b.body(Body::from(body.to_owned())).unwrap();
        req.extensions_mut()
            .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
                [198, 51, 100, 20],
                1,
            ))));
        crate::twins::test_support::send(&app, req)
    };
    // E2: a cross-site simple request from an arbitrary origin.
    let r = post(
        Some("https://evil.example"),
        r#"{"name":"share_click","card":"c"}"#,
    )
    .await;
    assert_eq!(r.status, StatusCode::FORBIDDEN);
    assert_eq!(r.slug(), "forbidden");
    let r = post(Some("null"), r#"{"name":"share_click","card":"c"}"#).await;
    assert_eq!(r.status, StatusCode::FORBIDDEN, "opaque origin");
    let r = post(
        Some("http://localhost:5173"),
        r#"{"name":"share_click","card":"c"}"#,
    )
    .await;
    assert_eq!(r.status, StatusCode::NO_CONTENT, "the app's own origin");
    let r = post(None, r#"{"name":"share_click","card":"c"}"#).await;
    assert_eq!(r.status, StatusCode::NO_CONTENT, "no Origin header");
    // E3: per-recipient card ids.
    for i in 1..=5 {
        let r = post(
            None,
            &format!(r#"{{"name":"landing","card":"victim-{i}-5155"}}"#),
        )
        .await;
        assert_eq!(r.status, StatusCode::BAD_REQUEST);
        assert_eq!(r.json["errors"][0]["pointer"], "/card");
    }
    let cards: Vec<String> = sqlx::query_scalar("select card from event_counts")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(cards, ["c"], "only the allowed events were counted");
}

#[sqlx::test(migrator = "crate::MIGRATOR")]
async fn d3_7_distinct_rows_per_day_are_capped(pool: PgPool) {
    let mut c = config(None);
    c.events_max_rows_per_day = 3;
    let app = router(&pool, c);
    for card in ["a", "b", "c", "leak", "group"] {
        let r = call(
            &app,
            "POST",
            "/v1/events",
            None,
            Some(&json!({ "name": "share_click", "card": card })),
        )
        .await;
        assert_eq!(
            r.status,
            StatusCode::NO_CONTENT,
            "dropped events still answer 204"
        );
    }
    // Existing rows keep counting.
    call(
        &app,
        "POST",
        "/v1/events",
        None,
        Some(&json!({ "name": "share_click", "card": "a" })),
    )
    .await;
    let rows: Vec<(String, i64)> =
        sqlx::query_as("select card, count from event_counts order by card")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert_eq!(rows, [("a".into(), 2), ("b".into(), 1), ("c".into(), 1)]);
    assert_eq!(crate::config::DEFAULT_EVENTS_MAX_ROWS_PER_DAY, 2000);
}
