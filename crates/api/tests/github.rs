//! github/token, github/revoke and the identity helper against a wiremock GitHub.

mod common;

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::http::StatusCode;
use common::{body_json, github_config, header, json_post, send};
use serde_json::json;
use unwrapped_api::AppState;
use unwrapped_api::github::ticket::{TICKET_TTL, TicketKey};
use unwrapped_api::github::{identity_hmac, ticket, verify_github_identity};
use wiremock::matchers::{basic_auth, body_json as body_is, header as has_header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

const VERIFIER: &str = "abcdefghijklmnopqrstuvwxyz0123456789-._~ABCDEFG";

fn token_body() -> serde_json::Value {
    json!({
        "code": "the-code",
        "code_verifier": VERIFIER,
        "redirect_uri": "http://localhost:5173/auth/github",
    })
}

async fn problem_slug(res: axum::http::Response<axum::body::Body>) -> String {
    assert_eq!(
        header(&res, "content-type"),
        Some("application/problem+json")
    );
    let p = body_json(res).await;
    p["type"]
        .as_str()
        .unwrap()
        .rsplit('/')
        .next()
        .unwrap()
        .to_owned()
}

/// `GET /user` on `gh`: user `id` for `Bearer <token>`.
async fn mount_user(gh: &MockServer, token: &str, id: u64) {
    Mock::given(method("GET"))
        .and(path("/user"))
        .and(has_header(
            "authorization",
            format!("Bearer {token}").as_str(),
        ))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(json!({"id": id, "login": "octocat"})),
        )
        .expect(1)
        .mount(gh)
        .await;
}

#[tokio::test]
async fn token_exchange_passes_githubs_response_through() {
    let gh = MockServer::start().await;
    // No `/user` mock: GitHub does not return the user, so the answer has no ticket.
    let upstream = r#"{"access_token":"gho_passthrough","token_type":"bearer","scope":"read:user,repo","extra":1}"#;
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .and(has_header("accept", "application/json"))
        .and(body_is(json!({
            "client_id": "Iv1.testclient",
            "client_secret": "CANARY-CLIENT-SECRET",
            "code": "the-code",
            "code_verifier": VERIFIER,
            "redirect_uri": "http://localhost:5173/auth/github",
        })))
        .respond_with(ResponseTemplate::new(200).set_body_raw(upstream, "application/json"))
        .expect(1)
        .mount(&gh)
        .await;

    let router = common::router(github_config(&gh.uri()));
    let res = send(&router, json_post("/v1/github/token", &token_body())).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "content-type"), Some("application/json"));
    assert_eq!(header(&res, "cache-control"), Some("no-store"));
    assert_eq!(
        body_json(res).await,
        serde_json::from_str::<serde_json::Value>(upstream).unwrap(),
        "body must be GitHub's, field for field, and no ticket without a user"
    );
}

#[tokio::test]
async fn token_exchange_adds_an_identity_ticket_for_the_user() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "access_token": "gho_ticketed", "token_type": "bearer", "scope": "",
            // A field of that name from GitHub is never passed on.
            "identity_ticket": "from-github",
        })))
        .mount(&gh)
        .await;
    mount_user(&gh, "gho_ticketed", 583231).await;

    let config = github_config(&gh.uri());
    let secret = config.hmac_secret.expose().to_owned();
    let router = common::router(config);
    let before = SystemTime::now();
    let res = send(&router, json_post("/v1/github/token", &token_body())).await;
    let after = SystemTime::now();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "cache-control"), Some("no-store"));
    let body = body_json(res).await;
    assert_eq!(body["access_token"], "gho_ticketed");
    assert_eq!(body["token_type"], "bearer");
    assert_eq!(body["scope"], "");

    let t = body["identity_ticket"].as_str().unwrap();
    assert_eq!(t.len(), ticket::TICKET_LEN);
    assert_ne!(t, "from-github");
    let who = ticket::verify(&TicketKey::derive(&secret), t, SystemTime::now()).unwrap();
    assert_eq!(
        who,
        identity_hmac(&secret, 583231),
        "the same HMAC groups store"
    );

    let expires = time::OffsetDateTime::parse(
        body["identity_ticket_expires_at"].as_str().unwrap(),
        &time::format_description::well_known::Rfc3339,
    )
    .unwrap();
    let expires_secs = u64::try_from(expires.unix_timestamp()).unwrap();
    let expires = UNIX_EPOCH + Duration::from_secs(expires_secs);
    // The ticket is minted from whole seconds, so compare in whole seconds against
    // the clock readings either side of the request: a second can tick over in between.
    let secs = |t: SystemTime| t.duration_since(UNIX_EPOCH).unwrap().as_secs();
    assert!(
        (secs(before) + TICKET_TTL.as_secs()..=secs(after) + TICKET_TTL.as_secs())
            .contains(&expires_secs),
        "expires_at {expires_secs} outside {}..={}",
        secs(before) + TICKET_TTL.as_secs(),
        secs(after) + TICKET_TTL.as_secs()
    );
    // Accepted until then, refused from then on.
    assert!(
        ticket::verify(
            &TicketKey::derive(&secret),
            t,
            expires - Duration::from_secs(1)
        )
        .is_some()
    );
    assert!(ticket::verify(&TicketKey::derive(&secret), t, expires).is_none());
}

#[tokio::test]
async fn token_exchange_without_the_user_still_logs_in() {
    for template in [
        ResponseTemplate::new(401),
        ResponseTemplate::new(500),
        ResponseTemplate::new(200).set_body_string("not json"),
    ] {
        let gh = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/login/oauth/access_token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "access_token": "gho_nouser", "token_type": "bearer", "scope": "",
            })))
            .mount(&gh)
            .await;
        Mock::given(method("GET"))
            .and(path("/user"))
            .respond_with(template)
            .expect(1)
            .mount(&gh)
            .await;
        let router = common::router(github_config(&gh.uri()));
        let res = send(&router, json_post("/v1/github/token", &token_body())).await;
        assert_eq!(res.status(), StatusCode::OK);
        let body = body_json(res).await;
        assert_eq!(body["access_token"], "gho_nouser");
        assert!(body.get("identity_ticket").is_none(), "{body}");
        assert!(body.get("identity_ticket_expires_at").is_none(), "{body}");
    }
}

#[tokio::test]
async fn token_exchange_github_error_is_400_problem_without_description() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "error": "bad_verification_code",
            "error_description": "The code passed is incorrect or expired.",
        })))
        .mount(&gh)
        .await;
    let router = common::router(github_config(&gh.uri()));
    let res = send(&router, json_post("/v1/github/token", &token_body())).await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    let p = body_json(res).await;
    assert!(
        p["detail"]
            .as_str()
            .unwrap()
            .contains("bad_verification_code")
    );
    assert!(!p.to_string().contains("incorrect or expired"));
}

#[tokio::test]
async fn token_exchange_upstream_failures_are_502() {
    for template in [
        ResponseTemplate::new(500).set_body_string("boom"),
        ResponseTemplate::new(200).set_body_string("<html>not json</html>"),
        ResponseTemplate::new(200).set_body_json(json!({"unexpected": true})),
        ResponseTemplate::new(200).set_body_json(json!(["access_token"])),
        ResponseTemplate::new(200).set_body_json(json!({"access_token": 12})),
        ResponseTemplate::new(200).set_body_json(json!({"access_token": "t", "error": 1})),
    ] {
        let gh = MockServer::start().await;
        Mock::given(method("POST"))
            .respond_with(template)
            .mount(&gh)
            .await;
        let router = common::router(github_config(&gh.uri()));
        let res = send(&router, json_post("/v1/github/token", &token_body())).await;
        assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
        assert_eq!(problem_slug(res).await, "upstream");
    }
}

#[tokio::test]
async fn token_exchange_timeout_is_502() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_delay(Duration::from_secs(3)))
        .mount(&gh)
        .await;
    let mut state = AppState::new(github_config(&gh.uri()), common::unreachable_db());
    state.http = reqwest::Client::builder()
        .timeout(Duration::from_millis(300))
        .build()
        .unwrap();
    let (router, _) = unwrapped_api::app(state);
    let res = send(&router, json_post("/v1/github/token", &token_body())).await;
    assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
}

#[tokio::test]
async fn token_exchange_validates_before_calling_github() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&gh)
        .await;
    let router = common::router(github_config(&gh.uri()));
    let cases = [
        (
            json!({"code": "", "code_verifier": VERIFIER, "redirect_uri": "http://localhost:5173/auth/github"}),
            "/code",
        ),
        (
            json!({"code": "c", "code_verifier": "short", "redirect_uri": "http://localhost:5173/auth/github"}),
            "/code_verifier",
        ),
        (
            json!({"code": "c", "code_verifier": format!("{VERIFIER}!"), "redirect_uri": "http://localhost:5173/auth/github"}),
            "/code_verifier",
        ),
        (
            json!({"code": "c", "code_verifier": VERIFIER, "redirect_uri": "javascript:alert(1)"}),
            "/redirect_uri",
        ),
        (
            json!({"code": "c", "code_verifier": VERIFIER, "redirect_uri": "/relative"}),
            "/redirect_uri",
        ),
    ];
    for (i, (body, pointer)) in cases.into_iter().enumerate() {
        let req = common::from_peer(
            json_post("/v1/github/token", &body),
            &format!("192.0.2.{i}"),
        );
        let res = send(&router, req).await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST, "{body}");
        let p = body_json(res).await;
        assert_eq!(p["errors"][0]["pointer"], pointer, "{body}");
    }
    let req = common::from_peer(
        json_post("/v1/github/token", &json!({"code": "c"})),
        "192.0.2.99",
    );
    let res = send(&router, req).await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn github_endpoints_are_404_when_feature_off() {
    let router = common::router(unwrapped_api::config::Config::for_tests());
    for (uri, body) in [
        ("/v1/github/token", token_body()),
        ("/v1/github/revoke", json!({"token": "t"})),
    ] {
        let res = send(&router, json_post(uri, &body)).await;
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        assert_eq!(problem_slug(res).await, "feature-off");
    }
}

fn revoke_mock(status: u16) -> Mock {
    Mock::given(method("DELETE"))
        .and(path("/applications/Iv1.testclient/grant"))
        .and(basic_auth("Iv1.testclient", "CANARY-CLIENT-SECRET"))
        .and(has_header("accept", "application/vnd.github+json"))
        .and(has_header("x-github-api-version", "2022-11-28"))
        .and(body_is(json!({"access_token": "gho_revoke_me"})))
        .respond_with(ResponseTemplate::new(status))
}

#[tokio::test]
async fn revoke_calls_delete_grant() {
    for (upstream, expected) in [
        (204, StatusCode::NO_CONTENT),
        // Already revoked / invalid token: the goal is reached.
        (404, StatusCode::NO_CONTENT),
        (422, StatusCode::NO_CONTENT),
        (401, StatusCode::BAD_GATEWAY),
        (500, StatusCode::BAD_GATEWAY),
    ] {
        let gh = MockServer::start().await;
        revoke_mock(upstream).expect(1).mount(&gh).await;
        let router = common::router(github_config(&gh.uri()));
        let res = send(
            &router,
            json_post("/v1/github/revoke", &json!({"token": "gho_revoke_me"})),
        )
        .await;
        assert_eq!(res.status(), expected, "upstream {upstream}");
        if expected == StatusCode::BAD_GATEWAY {
            assert_eq!(problem_slug(res).await, "upstream");
        }
    }
}

#[tokio::test]
async fn revoke_validates_token() {
    let gh = MockServer::start().await;
    revoke_mock(204).expect(0).mount(&gh).await;
    let router = common::router(github_config(&gh.uri()));
    for token in [String::new(), "x".repeat(257), "a\nb".to_owned()] {
        let res = send(
            &router,
            json_post("/v1/github/revoke", &json!({ "token": token })),
        )
        .await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    }
}

#[tokio::test]
async fn identity_returns_only_the_hmac_of_the_user_id() {
    let gh = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/user"))
        .and(has_header("authorization", "Bearer gho_identity"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(json!({"id": 583231, "login": "octocat"})),
        )
        .mount(&gh)
        .await;
    Mock::given(method("GET"))
        .and(path("/user"))
        .and(has_header("authorization", "Bearer gho_bad"))
        .respond_with(ResponseTemplate::new(401))
        .mount(&gh)
        .await;
    let state = AppState::new(github_config(&gh.uri()), common::unreachable_db());
    let id = verify_github_identity(&state, "gho_identity")
        .await
        .unwrap();
    assert_eq!(id, identity_hmac(state.config.hmac_secret.expose(), 583231));
    let err = verify_github_identity(&state, "gho_bad").await.unwrap_err();
    assert_eq!(err.status(), StatusCode::UNAUTHORIZED);
}

/// A revoke body sent the way `fetch(..., {keepalive: true})` sends a string: `text/plain`.
fn text_post(uri: &str, content_type: &str, body: &str) -> axum::http::Request<axum::body::Body> {
    axum::http::Request::post(uri)
        .header("content-type", content_type)
        .body(axum::body::Body::from(body.to_owned()))
        .unwrap()
}

#[tokio::test]
async fn revoke_accepts_text_plain_json_without_preflight() {
    let gh = MockServer::start().await;
    // json + three text/plain spellings, each revokes once.
    revoke_mock(204).expect(4).mount(&gh).await;
    let router = common::router(github_config(&gh.uri()));
    let res = send(
        &router,
        json_post("/v1/github/revoke", &json!({"token": "gho_revoke_me"})),
    )
    .await;
    assert_eq!(
        res.status(),
        StatusCode::NO_CONTENT,
        "application/json still works"
    );
    for ct in [
        "text/plain;charset=UTF-8",
        "text/plain",
        "Text/Plain; charset=\"utf-8\"",
    ] {
        let res = send(
            &router,
            text_post("/v1/github/revoke", ct, r#"{"token":"gho_revoke_me"}"#),
        )
        .await;
        assert_eq!(res.status(), StatusCode::NO_CONTENT, "{ct}");
    }
}

#[tokio::test]
async fn revoke_text_plain_gets_the_same_validation() {
    let gh = MockServer::start().await;
    revoke_mock(204).expect(0).mount(&gh).await;
    let router = common::router(github_config(&gh.uri()));
    for body in [
        "not json",
        r#"{"token":"#,
        r#"{"token":""}"#,
        r#"{"token":"x","extra":1}"#,
        r#"{"token":12}"#,
        "",
    ] {
        let res = send(
            &router,
            text_post("/v1/github/revoke", "text/plain;charset=UTF-8", body),
        )
        .await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST, "{body:?}");
        assert_eq!(problem_slug(res).await, "bad-request", "{body:?}");
    }
    // Another charset is refused rather than misread; other content types as before.
    let res = send(
        &router,
        text_post(
            "/v1/github/revoke",
            "text/plain;charset=ISO-8859-1",
            r#"{"token":"t"}"#,
        ),
    )
    .await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    let res = send(
        &router,
        text_post(
            "/v1/github/revoke",
            "application/x-www-form-urlencoded",
            "token=t",
        ),
    )
    .await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    // github/token stays JSON only.
    let res = send(
        &router,
        text_post("/v1/github/token", "text/plain", r#"{"code":"c"}"#),
    )
    .await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn d3_7_revoke_refuses_foreign_origins() {
    let gh = MockServer::start().await;
    // Only the two allowed requests reach GitHub.
    revoke_mock(204).expect(2).mount(&gh).await;
    let router = common::router(github_config(&gh.uri()));
    let with_origin = |origin: Option<&str>| {
        let mut req = text_post(
            "/v1/github/revoke",
            "text/plain;charset=UTF-8",
            r#"{"token":"gho_revoke_me"}"#,
        );
        if let Some(o) = origin {
            req.headers_mut().insert("origin", o.parse().unwrap());
        }
        req
    };
    let res = send(&router, with_origin(Some("https://evil.example"))).await;
    assert_eq!(res.status(), StatusCode::FORBIDDEN);
    assert_eq!(problem_slug(res).await, "forbidden");
    assert_eq!(
        send(&router, with_origin(Some("http://localhost:5173")))
            .await
            .status(),
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        send(&router, with_origin(None)).await.status(),
        StatusCode::NO_CONTENT
    );
}
