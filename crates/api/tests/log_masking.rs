//! Canary test: secrets sent to or received from the API never appear in log output,
//! even at TRACE level for every crate.

mod common;

use std::io::Write;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use common::{body_json, github_config, json_post, send};
use serde_json::json;
use tracing_subscriber::fmt::MakeWriter;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[derive(Clone, Default)]
struct Capture(Arc<Mutex<Vec<u8>>>);

impl Write for Capture {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Capture {
    type Writer = Capture;
    fn make_writer(&'a self) -> Self::Writer {
        self.clone()
    }
}

const VERIFIER: &str = "CANARYVERIFIER0123456789abcdefghijklmnopqrstuvwxyz";

#[tokio::test(flavor = "current_thread")]
async fn tokens_and_codes_never_reach_the_logs() {
    let capture = Capture::default();
    let subscriber = tracing_subscriber::fmt()
        .with_writer(capture.clone())
        .with_max_level(tracing::Level::TRACE)
        .with_ansi(false)
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);

    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "access_token": "CANARYACCESSTOKEN", "token_type": "bearer", "scope": ""
        })))
        .up_to_n_times(1)
        .mount(&gh)
        .await;
    Mock::given(method("POST"))
        .and(path("/login/oauth/access_token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "error": "bad_verification_code", "error_description": "CANARYDESCRIPTION"
        })))
        .mount(&gh)
        .await;
    Mock::given(method("DELETE"))
        .respond_with(ResponseTemplate::new(500).set_body_string("CANARYUPSTREAMBODY"))
        .mount(&gh)
        .await;
    Mock::given(method("GET"))
        .and(path("/user"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(json!({"id": 1, "login": "CANARYLOGIN"})),
        )
        .mount(&gh)
        .await;

    let state = unwrapped_api::AppState::new(github_config(&gh.uri()), common::unreachable_db());
    let (router, _) = unwrapped_api::app(state.clone());

    let token_req = json!({
        "code": "CANARYCODE",
        "code_verifier": VERIFIER,
        "redirect_uri": "http://localhost:5173/auth/github",
    });
    // Success, then GitHub error, both with sensitive query parameters and an Authorization header.
    let mut minted_ticket = None;
    for _ in 0..2 {
        let mut req = json_post(
            // T1 F-API-5: percent-encoded names (`co%64e`, `access%5Ftoken`) are masked too.
            "/v1/github/token?code=CANARYQUERYCODE&access_token=CANARYQUERYTOKEN&co%64e=CANARYENCODED1&access%5Ftoken=CANARYENCODED2&state=ok",
            &token_req,
        );
        req.headers_mut()
            .insert("authorization", "Bearer CANARYAUTHHEADER".parse().unwrap());
        let res = send(&router, req).await;
        if res.status() == axum::http::StatusCode::OK {
            minted_ticket = body_json(res).await["identity_ticket"]
                .as_str()
                .map(str::to_owned);
        }
    }
    let minted_ticket = minted_ticket.expect("the successful exchange minted a ticket");
    // An identity ticket presented (and refused) on a cards call.
    let mut req = json_post(
        "/v1/cards",
        &json!({"card_kind": "readme", "persona": "HDMI"}),
    );
    req.headers_mut().insert(
        "authorization",
        "Ticket CANARYTICKETHEADER".parse().unwrap(),
    );
    send(&router, req).await;
    // Revoke failing upstream (logs a warning).
    send(
        &router,
        json_post("/v1/github/revoke", &json!({"token": "CANARYREVOKETOKEN"})),
    )
    .await;
    // Validation failure echoes nothing.
    send(
        &router,
        json_post(
            "/v1/github/token",
            &json!({"code": "CANARYBADCODE", "code_verifier": "x", "redirect_uri": "y"}),
        ),
    )
    .await;
    // Malformed body.
    let req = Request::post("/v1/github/revoke")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"token": 12, "CANARYFIELD": "CANARYVALUE"}"#))
        .unwrap();
    send(&router, req).await;
    // Identity helper.
    unwrapped_api::github::verify_github_identity(&state, "CANARYIDENTITYTOKEN")
        .await
        .unwrap();

    drop(_guard);
    let logs = String::from_utf8(capture.0.lock().unwrap().clone()).unwrap();
    // Kept for inspection (and as verification evidence).
    let _ = std::fs::write(
        std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join("log_masking.log"),
        &logs,
    );
    // The capture must have seen the requests, otherwise this test proves nothing.
    assert!(
        logs.contains("/v1/github/token"),
        "no request spans captured:\n{logs}"
    );
    assert!(
        logs.contains("authorization=\"[redacted]\"") || logs.contains("authorization=[redacted]"),
        "{logs}"
    );
    assert!(logs.contains("code=[redacted]"), "{logs}");
    assert!(logs.contains("github rejected the oauth code"), "{logs}");
    let leaked: Vec<&str> = logs
        .lines()
        .filter(|l| l.contains("CANARY") || l.contains(&minted_ticket))
        .collect();
    assert!(leaked.is_empty(), "secrets in logs:\n{}", leaked.join("\n"));
}

/// The lookup never logs the login or the server token, whatever GitHub answers.
#[tokio::test(flavor = "current_thread")]
async fn lookup_logins_and_token_never_reach_the_logs() {
    let capture = Capture::default();
    let subscriber = tracing_subscriber::fmt()
        .with_writer(capture.clone())
        .with_max_level(tracing::Level::TRACE)
        .with_ansi(false)
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);

    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(wiremock::matchers::body_string_contains("CANARYMISSING"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "data": {"user": null},
            "errors": [{"type": "NOT_FOUND", "message": "no CANARYMISSING"}]
        })))
        .mount(&gh)
        .await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .respond_with(ResponseTemplate::new(500).set_body_string("CANARYUPSTREAMBODY"))
        .mount(&gh)
        .await;

    let mut config = unwrapped_api::config::Config::for_tests();
    config.github_lookup_token = Some(unwrapped_api::config::Secret::new("CANARYLOOKUPTOKEN"));
    config.github_api_base = gh.uri().parse().unwrap();
    let router = common::router(config);
    for uri in [
        "/v1/github/users/CANARYMISSING/snapshot",
        "/v1/github/users/CANARYFAILING/snapshot?year=2026",
        "/v1/github/users/CANARY--BAD/snapshot",
        "/v1/github/users/CANARYMISSING/commits",
        "/v1/github/users/CANARYFAILING/commits?year=2026",
        "/v1/github/users/CANARY--BAD/commits",
    ] {
        send(&router, Request::get(uri).body(Body::empty()).unwrap()).await;
    }

    drop(_guard);
    let logs = String::from_utf8(capture.0.lock().unwrap().clone()).unwrap();
    let _ = std::fs::write(
        std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join("log_masking_lookup.log"),
        &logs,
    );
    assert!(
        logs.contains("path=/v1/github/users/{login}/snapshot")
            && logs.contains("path=/v1/github/users/{login}/commits"),
        "no request spans captured:\n{logs}"
    );
    assert!(logs.contains("github lookup failed"), "{logs}");
    let leaked: Vec<&str> = logs.lines().filter(|l| l.contains("CANARY")).collect();
    assert!(
        leaked.is_empty(),
        "login or token in logs:\n{}",
        leaked.join("\n")
    );
}
