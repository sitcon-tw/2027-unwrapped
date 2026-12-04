//! CORS matrix: allowed / disallowed / missing Origin, method and header mismatch, preflight cache.

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use common::{header, router, send};
use unwrapped_api::config::{Config, OriginPattern};

const ALLOWED: &str = "http://localhost:5173";
const DENIED: &str = "https://evil.example";

fn app() -> axum::Router {
    let mut c = Config::for_tests();
    c.cors.patterns = vec![OriginPattern::parse("https://*.unwrapped.pages.dev").unwrap()];
    router(c)
}

fn get(origin: Option<&str>) -> Request<Body> {
    let mut b = Request::get("/v1/meta");
    if let Some(o) = origin {
        b = b.header("origin", o);
    }
    b.body(Body::empty()).unwrap()
}

fn preflight(origin: &str, method: &str, headers: Option<&str>) -> Request<Body> {
    let mut b = Request::options("/v1/github/token")
        .header("origin", origin)
        .header("access-control-request-method", method);
    if let Some(h) = headers {
        b = b.header("access-control-request-headers", h);
    }
    b.body(Body::empty()).unwrap()
}

fn list(value: Option<&str>) -> Vec<String> {
    value
        .unwrap_or("")
        .split(',')
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .collect()
}

#[tokio::test]
async fn allowed_origin_is_echoed_without_credentials() {
    let res = send(&app(), get(Some(ALLOWED))).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "access-control-allow-origin"), Some(ALLOWED));
    assert_eq!(header(&res, "access-control-allow-credentials"), None);
    let exposed = list(header(&res, "access-control-expose-headers"));
    assert_eq!(exposed, ["retry-after", "x-request-id"]);
    assert!(list(header(&res, "vary")).contains(&"origin".to_owned()));
}

#[tokio::test]
async fn pattern_origin_is_echoed() {
    let origin = "https://pr-3.unwrapped.pages.dev";
    let res = send(&app(), get(Some(origin))).await;
    assert_eq!(header(&res, "access-control-allow-origin"), Some(origin));
    let res = send(&app(), get(Some("https://a.b.unwrapped.pages.dev"))).await;
    assert_eq!(header(&res, "access-control-allow-origin"), None);
}

#[tokio::test]
async fn disallowed_origin_gets_no_cors_headers() {
    for origin in [
        DENIED,
        "http://localhost:5174",
        "https://localhost:5173",
        "null",
    ] {
        let res = send(&app(), get(Some(origin))).await;
        assert_eq!(res.status(), StatusCode::OK, "{origin}");
        assert_eq!(
            header(&res, "access-control-allow-origin"),
            None,
            "{origin}"
        );
        assert_eq!(header(&res, "access-control-allow-credentials"), None);
        assert!(list(header(&res, "vary")).contains(&"origin".to_owned()));
    }
}

#[tokio::test]
async fn missing_origin_gets_no_allow_origin() {
    let res = send(&app(), get(None)).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "access-control-allow-origin"), None);
    assert!(list(header(&res, "vary")).contains(&"origin".to_owned()));
}

#[tokio::test]
async fn preflight_allowed() {
    let res = send(
        &app(),
        preflight(ALLOWED, "POST", Some("content-type,authorization")),
    )
    .await;
    assert!(res.status().is_success(), "{}", res.status());
    assert_eq!(header(&res, "access-control-allow-origin"), Some(ALLOWED));
    assert_eq!(
        list(header(&res, "access-control-allow-methods")),
        ["get", "post", "delete"]
    );
    assert_eq!(
        list(header(&res, "access-control-allow-headers")),
        ["content-type", "authorization"]
    );
    assert_eq!(header(&res, "access-control-max-age"), Some("600"));
    assert_eq!(header(&res, "access-control-allow-credentials"), None);
}

#[tokio::test]
async fn preflight_method_mismatch_is_not_allowed() {
    for method in ["PUT", "PATCH"] {
        let res = send(&app(), preflight(ALLOWED, method, None)).await;
        let allowed = list(header(&res, "access-control-allow-methods"));
        assert!(
            !allowed.contains(&method.to_ascii_lowercase()),
            "{method} in {allowed:?}"
        );
    }
}

#[tokio::test]
async fn preflight_header_mismatch_is_not_allowed() {
    let res = send(&app(), preflight(ALLOWED, "POST", Some("x-custom,cookie"))).await;
    let allowed = list(header(&res, "access-control-allow-headers"));
    assert!(!allowed.contains(&"x-custom".to_owned()), "{allowed:?}");
    assert!(!allowed.contains(&"cookie".to_owned()), "{allowed:?}");
}

#[tokio::test]
async fn preflight_from_disallowed_origin_is_not_allowed() {
    let res = send(&app(), preflight(DENIED, "POST", Some("content-type"))).await;
    assert_eq!(header(&res, "access-control-allow-origin"), None);
}

#[tokio::test]
async fn error_responses_carry_cors_headers() {
    // Feature off -> 404 problem; the browser must still be able to read it.
    let req = Request::post("/v1/github/token")
        .header("origin", ALLOWED)
        .header("content-type", "application/json")
        .body(Body::from("{}"))
        .unwrap();
    let res = send(&app(), req).await;
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
    assert_eq!(header(&res, "access-control-allow-origin"), Some(ALLOWED));
}
