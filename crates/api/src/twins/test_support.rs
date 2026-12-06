//! Helpers shared by the B6b `sqlx::test` suites (twins, groups, questions, purge).

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU32, Ordering};

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::{HeaderMap, Request, StatusCode};
use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tower::ServiceExt;
use wiremock::matchers::{header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

use crate::config::Config;
use crate::{AppState, app};

pub const ADMIN_TOKEN: &str = "test-admin-token";

/// Test config: every feature on, the admin token set, GitHub identity pointed at `github`.
pub fn config(github: Option<&MockServer>) -> Config {
    let mut c = Config::for_tests();
    c.admin_token_hash = Some(Sha256::digest(ADMIN_TOKEN.as_bytes()).into());
    if let Some(gh) = github {
        c.github_api_base = gh.uri().parse().unwrap();
    }
    c
}

pub fn router(pool: &PgPool, config: Config) -> Router {
    app(AppState::new(config, pool.clone())).0
}

/// Each request comes from its own peer address, so per-IP rate limits never interfere.
fn next_peer() -> SocketAddr {
    static N: AtomicU32 = AtomicU32::new(1);
    let n = N.fetch_add(1, Ordering::Relaxed);
    SocketAddr::new(IpAddr::V4(Ipv4Addr::from(0x0a00_0000 | n)), 40000)
}

pub fn request(method: &str, uri: &str, auth: Option<&str>, body: Option<&Value>) -> Request<Body> {
    let mut b = Request::builder().method(method).uri(uri);
    if let Some(auth) = auth {
        b = b.header("authorization", auth);
    }
    let body = match body {
        Some(v) => {
            b = b.header("content-type", "application/json");
            Body::from(serde_json::to_vec(v).unwrap())
        }
        None => Body::empty(),
    };
    let mut req = b.body(body).unwrap();
    req.extensions_mut().insert(ConnectInfo(next_peer()));
    req
}

pub struct Reply {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub json: Value,
}

impl Reply {
    /// The problem `type` slug, e.g. `validation`.
    pub fn slug(&self) -> &str {
        self.json["type"]
            .as_str()
            .and_then(|t| t.rsplit('/').next())
            .unwrap_or("")
    }
}

pub async fn send(router: &Router, req: Request<Body>) -> Reply {
    let res = router.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = to_bytes(res.into_body(), 1 << 22).await.unwrap();
    let json = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    Reply {
        status,
        headers,
        json,
    }
}

pub async fn call(
    router: &Router,
    method: &str,
    uri: &str,
    auth: Option<&str>,
    body: Option<&Value>,
) -> Reply {
    send(router, request(method, uri, auth, body)).await
}

/// A GitHub mock where `Authorization: Bearer gh-<n>` is user `n`; anything else is 401.
pub async fn github_users(ids: impl IntoIterator<Item = u64>) -> MockServer {
    let server = MockServer::start().await;
    for id in ids {
        Mock::given(method("GET"))
            .and(path("/user"))
            .and(header("authorization", format!("Bearer gh-{id}").as_str()))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({ "id": id })))
            .mount(&server)
            .await;
    }
    Mock::given(method("GET"))
        .and(path("/user"))
        .respond_with(ResponseTemplate::new(401))
        .with_priority(10)
        .mount(&server)
        .await;
    server
}

/// `Authorization` value for GitHub user `n` of [`github_users`].
pub fn github(n: u64) -> String {
    format!("GitHub gh-{n}")
}

/// `Authorization` value with an identity ticket for GitHub user `n`, minted at `now` with the
/// test config's `HMAC_SECRET` (as `POST /v1/github/token` would).
pub fn ticket_at(n: u64, now: std::time::SystemTime) -> String {
    let secret = Config::for_tests().hmac_secret;
    let key = crate::github::ticket::TicketKey::derive(secret.expose());
    let who = crate::github::identity_hmac(secret.expose(), n);
    format!(
        "Ticket {}",
        crate::github::ticket::mint(&key, &who, now).ticket
    )
}

/// [`ticket_at`] now.
pub fn ticket(n: u64) -> String {
    ticket_at(n, std::time::SystemTime::now())
}

pub fn bearer(token: &str) -> String {
    format!("Bearer {token}")
}
