//! Regression tests for the API findings of the T1 threat review (docs/security/T1-report.md).
//! Each test replays the report's reproduction through the router.

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use common::{body_json, from_peer, github_config, json_post, send};
use serde_json::json;
use unwrapped_api::config::{Config, MULTI_TENANT_SUFFIXES};
use unwrapped_api::github::{REVOKE_BURST, TOKEN_BURST};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

const VERIFIER: &str = "abcdefghijklmnopqrstuvwxyz0123456789-._~ABCDEFG";

/// A router with GitHub on and `TRUSTED_PROXIES=127.0.0.1`.
async fn behind_proxy() -> (axum::Router, MockServer) {
    let gh = MockServer::start().await;
    let mut c = github_config(&gh.uri());
    c.trusted_proxies = vec!["127.0.0.1/32".parse().unwrap()];
    (common::router(c), gh)
}

/// `POST /v1/github/revoke` with `{"token":""}` (400 before GitHub; 429 once limited).
fn revoke(peer: &str, headers: &[(&'static str, String)]) -> Request<Body> {
    let mut req = json_post("/v1/github/revoke", &json!({ "token": "" }));
    for (k, v) in headers {
        req.headers_mut().insert(*k, v.parse().unwrap());
    }
    from_peer(req, peer)
}

/// Statuses of `n` requests built by `make(i)`.
async fn statuses(
    router: &axum::Router,
    n: u32,
    make: impl Fn(u32) -> Request<Body>,
) -> Vec<StatusCode> {
    let mut out = Vec::new();
    for i in 0..n {
        out.push(send(router, make(i)).await.status());
    }
    out
}

fn limited_after(statuses: &[StatusCode], burst: u32) {
    let burst = usize::try_from(burst).unwrap();
    assert!(
        statuses[..burst]
            .iter()
            .all(|s| *s != StatusCode::TOO_MANY_REQUESTS),
        "limited within the burst: {statuses:?}"
    );
    assert!(
        statuses[burst..]
            .iter()
            .all(|s| *s == StatusCode::TOO_MANY_REQUESTS),
        "not limited after the burst: {statuses:?}"
    );
}

#[tokio::test]
async fn f_api_1_trusted_proxy_without_xff_ignores_x_real_ip_and_forwarded() {
    let (router, _gh) = behind_proxy().await;
    // Report section C: X-Real-IP rotating per request from the trusted proxy.
    let s = statuses(&router, REVOKE_BURST + 3, |i| {
        revoke(
            "127.0.0.1",
            &[("x-real-ip", format!("198.51.100.{}", i % 250))],
        )
    })
    .await;
    limited_after(&s, REVOKE_BURST);

    // Same with `Forwarded`, on a fresh router.
    let (router, _gh) = behind_proxy().await;
    let s = statuses(&router, REVOKE_BURST + 3, |i| {
        revoke(
            "127.0.0.1",
            &[("forwarded", format!("for=198.51.100.{}", i % 250))],
        )
    })
    .await;
    limited_after(&s, REVOKE_BURST);
}

#[tokio::test]
async fn f_api_1_control_xff_from_the_proxy_is_still_honoured() {
    let (router, _gh) = behind_proxy().await;
    // Report section B: a spoofed left-most hop rotates, the proxy appends the real client.
    let s = statuses(&router, REVOKE_BURST + 3, |i| {
        revoke(
            "127.0.0.1",
            &[("x-forwarded-for", format!("6.6.6.{}, 203.0.113.5", i % 250))],
        )
    })
    .await;
    limited_after(&s, REVOKE_BURST);
    // A different real client behind the same proxy has its own bucket.
    let other = send(
        &router,
        revoke("127.0.0.1", &[("x-forwarded-for", "203.0.113.6".into())]),
    )
    .await;
    assert_ne!(other.status(), StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn f_api_2_one_ipv6_slash_64_is_one_bucket() {
    let (router, _gh) = behind_proxy().await;
    // Report section D: rotating the interface id inside one /64.
    let s = statuses(&router, REVOKE_BURST + 3, |i| {
        revoke(
            "127.0.0.1",
            &[("x-forwarded-for", format!("2001:db8:1:2::{:x}", i + 1))],
        )
    })
    .await;
    limited_after(&s, REVOKE_BURST);
    // The next /64 is someone else.
    let other = send(
        &router,
        revoke(
            "127.0.0.1",
            &[("x-forwarded-for", "2001:db8:1:3::1".into())],
        ),
    )
    .await;
    assert_ne!(other.status(), StatusCode::TOO_MANY_REQUESTS);
}

#[test]
fn f_api_3_production_requires_trusted_proxies() {
    let base = [
        ("APP_ENV", "production"),
        ("DATABASE_URL", "postgres://u:p@db:5432/unwrapped"),
        ("CORS_ALLOWED_ORIGINS", "https://sitcon.org"),
        (
            "ADMIN_TOKEN_HASH",
            "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
        ),
        ("HMAC_SECRET", "0123456789abcdef0123456789abcdef"),
        ("PUBLIC_BASE_URL", "https://unwrapped-api.sitcon.org"),
        ("FRONTEND_URL", "https://sitcon.org/2027/unwrapped/"),
    ];
    let load = |extra: Option<&str>| {
        Config::from_lookup(|k| {
            if k == "TRUSTED_PROXIES" {
                return extra.map(str::to_owned);
            }
            base.iter()
                .find(|(n, _)| *n == k)
                .map(|(_, v)| (*v).to_owned())
        })
    };
    // The report's setup: production with TRUSTED_PROXIES unset now refuses to start.
    let err = load(None).unwrap_err();
    assert!(
        err.0
            .iter()
            .any(|m| m.contains("TRUSTED_PROXIES is required")),
        "{err}"
    );
    assert!(load(Some("")).is_err(), "empty counts as unset");
    // `none` states direct exposure explicitly.
    let c = load(Some("none")).unwrap();
    assert!(c.trusted_proxies.is_empty());
    assert!(load(Some("NONE")).is_ok());
    assert!(
        load(Some("none,10.0.0.0/8")).is_err(),
        "none mixed with ranges"
    );
    let c = load(Some("10.0.0.0/8")).unwrap();
    assert_eq!(c.trusted_proxies.len(), 1);
}

#[tokio::test]
async fn f_web_4_revoke_has_its_own_lenient_bucket_sized_for_nat() {
    let (router, _gh) = behind_proxy().await;
    let token = |_| {
        from_peer(
            json_post(
                "/v1/github/token",
                &json!({ "code": "", "code_verifier": VERIFIER, "redirect_uri": "http://localhost:5173/auth/github" }),
            ),
            "192.0.2.7",
        )
    };
    // 30 logins from one conference NAT address pass; then the token bucket is empty...
    let s = statuses(&router, TOKEN_BURST + 1, token).await;
    limited_after(&s, TOKEN_BURST);
    // ...and revokes from the same address are unaffected, with twice the room.
    let s = statuses(&router, REVOKE_BURST + 1, |_| revoke("192.0.2.7", &[])).await;
    limited_after(&s, REVOKE_BURST);
    assert_eq!((TOKEN_BURST, REVOKE_BURST), (30, 60));
}

#[test]
fn f_api_4_and_d3_9_wildcards_need_an_allowlisted_suffix() {
    let load = |pattern: &str, suffixes: Option<&str>| {
        let pattern = pattern.to_owned();
        let suffixes = suffixes.map(str::to_owned);
        Config::from_lookup(move |k| match k {
            "APP_ENV" => Some("production".into()),
            "DATABASE_URL" => Some("postgres://u:p@db/u".into()),
            "CORS_ALLOWED_ORIGINS" => Some("https://sitcon.org".into()),
            "CORS_ALLOWED_ORIGIN_PATTERNS" => Some(pattern.clone()),
            "CORS_PATTERN_SUFFIXES" => suffixes.clone(),
            "ADMIN_TOKEN_HASH" => {
                Some("9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08".into())
            }
            "HMAC_SECRET" => Some("0123456789abcdef0123456789abcdef".into()),
            "PUBLIC_BASE_URL" => Some("https://api.sitcon.org".into()),
            "FRONTEND_URL" => Some("https://sitcon.org/2027/unwrapped/".into()),
            "TRUSTED_PROXIES" => Some("none".into()),
            _ => None,
        })
    };
    // D3-9 repro (evidence/D3/config-recheck.txt): all of these started in production before.
    // T1's three (pages.dev, github.io, vercel.app) too.
    for pattern in [
        "https://*.com.tw",
        "https://*.org.tw",
        "https://*.co.uk",
        "https://*.gitlab.io",
        "https://*.azurewebsites.net",
        "https://*.appspot.com",
        "https://*.surge.sh",
        "https://*.r2.dev",
        "https://*.deno.dev",
        "https://*.up.railway.app",
        "https://*.pages.dev",
        "https://*.github.io",
        "https://*.vercel.app",
    ] {
        let err = load(pattern, None).unwrap_err();
        assert!(
            err.0
                .iter()
                .any(|m| m.contains("needs CORS_PATTERN_SUFFIXES")),
            "{pattern}: {err}"
        );
        let err = load(pattern, Some("sitcon.org")).unwrap_err();
        assert!(
            err.0
                .iter()
                .any(|m| m.contains("not in CORS_PATTERN_SUFFIXES")),
            "{pattern}: {err}"
        );
    }
    // The allowlist itself refuses shared suffixes, so a typo cannot reopen them.
    for shared in MULTI_TENANT_SUFFIXES {
        let err = load(&format!("https://*.{shared}"), Some(shared)).unwrap_err();
        assert!(
            err.0.iter().any(|m| m.contains("shared suffix")),
            "{shared}: {err}"
        );
    }
    // Wildcards right under a listed domain load.
    for (pattern, suffixes) in [
        ("https://*.sitcon.org", "sitcon.org"),
        ("https://pr-*.preview.sitcon.org", "preview.sitcon.org"),
        ("https://*.unwrapped.pages.dev", "unwrapped.pages.dev"),
        (
            "https://*.sitcon.org,https://*.unwrapped.pages.dev",
            "sitcon.org, unwrapped.pages.dev",
        ),
    ] {
        load(pattern, Some(suffixes)).unwrap_or_else(|e| panic!("{pattern}: {e}"));
    }
    // Exactly the listed domain: a deeper wildcard needs its own entry.
    assert!(load("https://*.preview.sitcon.org", Some("sitcon.org")).is_err());
}

#[tokio::test]
async fn f_api_6_unknown_field_names_are_not_echoed() {
    let (router, _gh) = behind_proxy().await;
    let req = Request::post("/v1/github/revoke")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"token":"x","CANARY_FIELD":"CANARY_VALUE"}"#))
        .unwrap();
    let res = send(&router, req).await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    let p = body_json(res).await;
    assert!(!p.to_string().contains("CANARY"), "{p}");
    assert_eq!(
        p["errors"],
        json!([{ "pointer": "", "detail": "unknown field" }])
    );
    // A name built to look like a path is not echoed either.
    let req = Request::post("/v1/github/revoke")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"token":"x","CANARY.a: b":1}"#))
        .unwrap();
    let p = body_json(send(&router, req).await).await;
    assert!(!p.to_string().contains("CANARY"), "{p}");
    // Known fields with a wrong type still get their pointer.
    let p = body_json(
        send(
            &router,
            json_post("/v1/github/revoke", &json!({ "token": 12 })),
        )
        .await,
    )
    .await;
    assert_eq!(p["errors"][0]["pointer"], "/token");
}

#[tokio::test]
async fn f_api_7_redirect_uri_is_pinned_to_the_frontend_callback() {
    let gh = MockServer::start().await;
    // GitHub must never be called for a wrong redirect_uri.
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&gh)
        .await;
    let mut c = github_config(&gh.uri());
    c.frontend_url = "https://sitcon.org/2027/unwrapped/".parse().unwrap();
    let router = common::router(c);
    for bad in [
        "https://sitcon.org/",
        "https://sitcon.org/2027/",
        "https://sitcon.org/2027/unwrapped/",
        "https://sitcon.org/2027/unwrapped/auth/github/",
        "https://sitcon.org/2027/unwrapped/auth/github?x=1",
        "https://sitcon.org/2027/unwrapped/auth/github#x",
        "https://sitcon.org/2027/unwrapped/auth/githubx",
        "https://sitcon.org/2027/other/auth/github",
        "http://sitcon.org/2027/unwrapped/auth/github",
        "https://evil.example/2027/unwrapped/auth/github",
    ] {
        let res = send(
            &router,
            json_post(
                "/v1/github/token",
                &json!({ "code": "c", "code_verifier": VERIFIER, "redirect_uri": bad }),
            ),
        )
        .await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST, "{bad}");
        let p = body_json(res).await;
        assert_eq!(p["errors"][0]["pointer"], "/redirect_uri", "{bad}");
    }
    assert_eq!(
        unwrapped_api::github::oauth_redirect_uri(
            &"https://sitcon.org/2027/unwrapped".parse().unwrap()
        ),
        "https://sitcon.org/2027/unwrapped/auth/github",
        "FRONTEND_URL without a trailing slash"
    );
}
