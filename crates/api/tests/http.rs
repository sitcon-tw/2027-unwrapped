//! Request ids, problem+json, body limit, rate limits, CORP and meta.

mod common;

use std::net::SocketAddr;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use common::{body_json, header, json_post, router, send};
use unwrapped_api::config::Config;
use unwrapped_api::github::REVOKE_BURST;

fn app() -> axum::Router {
    router(Config::for_tests())
}

async fn assert_problem(
    res: axum::http::Response<Body>,
    status: StatusCode,
    slug: &str,
) -> serde_json::Value {
    assert_eq!(res.status(), status);
    assert_eq!(
        header(&res, "content-type"),
        Some("application/problem+json")
    );
    let request_id = header(&res, "x-request-id")
        .expect("x-request-id")
        .to_owned();
    let p = body_json(res).await;
    assert_eq!(
        p["type"],
        format!("https://unwrapped.sitcon.org/problems/{slug}")
    );
    assert_eq!(p["status"], status.as_u16());
    assert!(p["title"].is_string());
    assert_eq!(p["request_id"], request_id);
    p
}

#[tokio::test]
async fn meta_reports_features_and_public_config() {
    let res = send(
        &app(),
        Request::get("/v1/meta").body(Body::empty()).unwrap(),
    )
    .await;
    assert_eq!(res.status(), StatusCode::OK);
    let m = body_json(res).await;
    assert_eq!(m["version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(
        m["features"],
        serde_json::json!({"cards": true, "twins": true, "groups": true, "questions": true, "github": false, "githubLookup": false})
    );
    assert!(m["github_client_id"].is_null());
    assert_eq!(m["purge_after"], "2027-03-13T23:59:59+08:00");
    assert!(m["purge_last_run"].is_null());
}

#[tokio::test]
async fn meta_exposes_client_id_when_github_is_on() {
    let router = router(common::github_config("http://127.0.0.1:1"));
    let m = body_json(
        send(
            &router,
            Request::get("/v1/meta").body(Body::empty()).unwrap(),
        )
        .await,
    )
    .await;
    assert_eq!(m["features"]["github"], true);
    assert_eq!(m["github_client_id"], "Iv1.testclient");
    assert!(
        !m.to_string().contains("CANARY"),
        "client secret leaked into meta"
    );
}

#[tokio::test]
async fn request_id_is_generated_echoed_or_replaced() {
    let res = send(
        &app(),
        Request::get("/v1/meta").body(Body::empty()).unwrap(),
    )
    .await;
    let id = header(&res, "x-request-id").unwrap();
    assert!(uuid::Uuid::parse_str(id).is_ok(), "{id}");

    let req = Request::get("/v1/meta")
        .header("x-request-id", "client-id_1.2")
        .body(Body::empty())
        .unwrap();
    assert_eq!(
        header(&send(&app(), req).await, "x-request-id"),
        Some("client-id_1.2")
    );

    for bad in [
        "x".repeat(65),
        "has space".to_owned(),
        "<script>".to_owned(),
    ] {
        let req = Request::get("/v1/meta")
            .header("x-request-id", bad.as_str())
            .body(Body::empty())
            .unwrap();
        let res = send(&app(), req).await;
        let id = header(&res, "x-request-id").unwrap();
        assert_ne!(id, bad);
        assert!(uuid::Uuid::parse_str(id).is_ok());
    }
}

#[tokio::test]
async fn unknown_route_and_wrong_method_are_problems() {
    let res = send(
        &app(),
        Request::get("/v1/nope").body(Body::empty()).unwrap(),
    )
    .await;
    let p = assert_problem(res, StatusCode::NOT_FOUND, "not-found").await;
    assert_eq!(p["instance"], "/v1/nope");

    let res = send(
        &app(),
        Request::delete("/v1/meta").body(Body::empty()).unwrap(),
    )
    .await;
    assert_problem(res, StatusCode::METHOD_NOT_ALLOWED, "method-not-allowed").await;
}

#[tokio::test]
async fn health_is_503_problem_without_database() {
    let res = send(
        &app(),
        Request::get("/v1/health").body(Body::empty()).unwrap(),
    )
    .await;
    assert_problem(res, StatusCode::SERVICE_UNAVAILABLE, "unavailable").await;
}

#[tokio::test]
async fn bodies_over_16_kb_are_rejected() {
    let router = router(common::github_config("http://127.0.0.1:1"));
    let big = format!(r#"{{"token":"{}"}}"#, "a".repeat(17 * 1024));

    // With Content-Length: rejected before the handler.
    let req = Request::post("/v1/github/revoke")
        .header("content-type", "application/json")
        .header("content-length", big.len().to_string())
        .body(Body::from(big.clone()))
        .unwrap();
    assert_problem(
        send(&router, req).await,
        StatusCode::PAYLOAD_TOO_LARGE,
        "too-large",
    )
    .await;

    // Without Content-Length: rejected while the body is read.
    let req = Request::post("/v1/github/token")
        .header("content-type", "application/json")
        .body(Body::from(big))
        .unwrap();
    assert_problem(
        send(&router, req).await,
        StatusCode::PAYLOAD_TOO_LARGE,
        "too-large",
    )
    .await;
}

#[tokio::test]
async fn malformed_json_is_a_problem() {
    let router = router(common::github_config("http://127.0.0.1:1"));
    let req = Request::post("/v1/github/revoke")
        .header("content-type", "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    assert_problem(
        send(&router, req).await,
        StatusCode::BAD_REQUEST,
        "bad-request",
    )
    .await;

    // Wrong content type. (revoke and events accept text/plain on purpose; token does not.)
    let req = Request::post("/v1/github/token")
        .header("content-type", "text/plain")
        .body(Body::from(r#"{"code":"x"}"#))
        .unwrap();
    assert_problem(
        send(&router, req).await,
        StatusCode::BAD_REQUEST,
        "bad-request",
    )
    .await;

    let req = json_post(
        "/v1/github/revoke",
        &serde_json::json!({"token": "x", "extra": 1}),
    );
    assert_problem(
        send(&router, req).await,
        StatusCode::BAD_REQUEST,
        "bad-request",
    )
    .await;
}

fn from(peer: &str, xff: Option<&str>) -> Request<Body> {
    let mut req = json_post("/v1/github/revoke", &serde_json::json!({"token": "t"}));
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(peer.parse().unwrap(), 4000)));
    if let Some(xff) = xff {
        req.headers_mut()
            .insert("x-forwarded-for", xff.parse().unwrap());
    }
    req
}

#[tokio::test]
async fn rate_limit_is_per_client_ip_with_retry_after() {
    // github is off: each call is a cheap 404, but still counts (burst REVOKE_BURST).
    let router = app();
    for _ in 0..REVOKE_BURST {
        let res = send(&router, from("203.0.113.1", None)).await;
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
    }
    let res = send(&router, from("203.0.113.1", None)).await;
    let retry: u64 = header(&res, "retry-after")
        .expect("retry-after")
        .parse()
        .unwrap();
    assert!(retry >= 1);
    assert_problem(res, StatusCode::TOO_MANY_REQUESTS, "rate-limited").await;

    // A spoofed X-Forwarded-For from an untrusted peer does not get a fresh bucket.
    let res = send(&router, from("203.0.113.1", Some("198.51.100.99"))).await;
    assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);

    // Another client is unaffected.
    let res = send(&router, from("203.0.113.2", None)).await;
    assert_eq!(res.status(), StatusCode::NOT_FOUND);

    // Other operations have their own bucket.
    let res = send(
        &router,
        Request::get("/v1/meta").body(Body::empty()).unwrap(),
    )
    .await;
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn trusted_proxy_forwarded_client_is_the_key() {
    let mut c = Config::for_tests();
    c.trusted_proxies = vec!["10.0.0.0/8".parse().unwrap()];
    let router = router(c);
    for _ in 0..REVOKE_BURST {
        send(&router, from("10.0.0.1", Some("198.51.100.1"))).await;
    }
    let res = send(&router, from("10.0.0.1", Some("198.51.100.1"))).await;
    assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
    // Same proxy, different real client: own bucket.
    let res = send(&router, from("10.0.0.1", Some("198.51.100.2"))).await;
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn public_resources_get_corp() {
    for path in [
        "/s/abcdefghij",
        "/v1/cards/abcdefghij/readme.svg",
        "/v1/cards/abcdefghij/og.png",
    ] {
        let res = send(&app(), Request::get(path).body(Body::empty()).unwrap()).await;
        assert_eq!(
            header(&res, "cross-origin-resource-policy"),
            Some("cross-origin"),
            "{path}"
        );
    }
    let res = send(
        &app(),
        Request::get("/v1/meta").body(Body::empty()).unwrap(),
    )
    .await;
    assert_eq!(header(&res, "cross-origin-resource-policy"), None);
}
