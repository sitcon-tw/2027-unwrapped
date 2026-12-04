//! Shared helpers for the integration tests.
#![allow(dead_code)]

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::http::{Request, Response};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;
use unwrapped_api::config::{Config, GithubConfig, Secret};
use unwrapped_api::{AppState, app};

/// A lazy pool on a closed port: never connects unless a handler touches the database.
pub fn unreachable_db() -> sqlx::PgPool {
    PgPoolOptions::new()
        .acquire_timeout(std::time::Duration::from_millis(500))
        .connect_lazy("postgres://unused:unused@localhost:1/unused")
        .expect("valid url")
}

pub fn router(config: Config) -> Router {
    app(AppState::new(config, unreachable_db())).0
}

/// Test config with GitHub enabled and both GitHub hosts pointed at `mock_uri`.
pub fn github_config(mock_uri: &str) -> Config {
    let mut c = Config::for_tests();
    c.github = Some(GithubConfig {
        client_id: "Iv1.testclient".to_owned(),
        client_secret: Secret::new("CANARY-CLIENT-SECRET"),
    });
    c.features.github = true;
    c.github_oauth_base = mock_uri.parse().unwrap();
    c.github_api_base = mock_uri.parse().unwrap();
    c
}

pub async fn send(router: &Router, req: Request<Body>) -> Response<Body> {
    router.clone().oneshot(req).await.unwrap()
}

pub async fn body_json(res: Response<Body>) -> serde_json::Value {
    let bytes = to_bytes(res.into_body(), 1 << 20).await.unwrap();
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| panic!("not JSON: {}", String::from_utf8_lossy(&bytes)))
}

pub fn header<'a>(res: &'a Response<Body>, name: &str) -> Option<&'a str> {
    res.headers().get(name).and_then(|v| v.to_str().ok())
}

pub fn json_post(uri: &str, body: &serde_json::Value) -> Request<Body> {
    Request::post(uri)
        .header("content-type", "application/json")
        .body(Body::from(serde_json::to_vec(body).unwrap()))
        .unwrap()
}

/// Marks `req` as coming from TCP peer `ip`, so it gets its own rate-limit bucket.
pub fn from_peer(mut req: Request<Body>, ip: &str) -> Request<Body> {
    req.extensions_mut()
        .insert(axum::extract::ConnectInfo(std::net::SocketAddr::new(
            ip.parse().unwrap(),
            40000,
        )));
    req
}
