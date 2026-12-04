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
        json!({ "name": "share_click", "card": "story-12" }),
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
            { "day": today, "name": "share_click", "card": "story-12", "count": 1 },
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
