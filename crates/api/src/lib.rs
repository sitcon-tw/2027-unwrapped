//! Unwrapped backend: only the features a user explicitly opts into.
//!
//! Each feature is its own module exposing an `OpenApiRouter`; this crate root
//! only composes them and wraps them in the shared layers ([`middleware`]).
//! Migrations are named per feature (see `migrations/README.md`).

pub mod cards;
pub mod config;
pub mod core;
pub mod error;
pub mod events;
pub mod github;
pub mod groups;
pub mod middleware;
pub mod purge;
pub mod questions;
pub mod twins;

use std::sync::Arc;

use axum::Router;
use axum::http::header::{AUTHORIZATION, COOKIE};
use sqlx::PgPool;
use sqlx::migrate::Migrator;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::request_id::{PropagateRequestIdLayer, SetRequestIdLayer};
use tower_http::sensitive_headers::SetSensitiveRequestHeadersLayer;
use tower_http::trace::{DefaultOnResponse, TraceLayer};
use tracing::Level;
use utoipa::openapi::{InfoBuilder, LicenseBuilder, OpenApi};
use utoipa_axum::router::OpenApiRouter;

use crate::config::Config;
use crate::middleware::{MakeRequestUuid, X_REQUEST_ID};

/// Every migration in `migrations/`, embedded at compile time.
pub static MIGRATOR: Migrator = sqlx::migrate!();

/// Shared state handed to every feature router.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub http: reqwest::Client,
    pub config: Arc<Config>,
}

impl AppState {
    pub fn new(config: Config, db: PgPool) -> Self {
        Self {
            db,
            http: github::http_client(),
            config: Arc::new(config),
        }
    }
}

/// Composes every feature router under `/v1`, wraps it in the shared layers, and returns the
/// app with its OpenAPI document.
pub fn app(state: AppState) -> (Router, OpenApi) {
    let cards_runtime = Arc::new(cards::CardsRuntime::new());
    let v1 = OpenApiRouter::new()
        .merge(core::router(&state))
        .merge(github::router(&state))
        .merge(cards::router(&state, &cards_runtime))
        .merge(twins::router(&state))
        .merge(groups::router(&state))
        .merge(questions::router(&state))
        .merge(events::router(&state));

    // `/s/{id}` lives at the root: its URL is printed on cards.
    let (router, mut api) = OpenApiRouter::new()
        .nest("/v1", v1)
        .merge(cards::share_router(&state, &cards_runtime))
        .split_for_parts();
    api.info = InfoBuilder::new()
        .title("Unwrapped API")
        .version(env!("CARGO_PKG_VERSION"))
        .description(Some(
            "Optional backend for SITCON 2027 Unwrapped. Contract: docs/contracts/openapi.yaml.",
        ))
        .license(Some(
            LicenseBuilder::new()
                .name("MIT")
                .identifier(Some("MIT"))
                .build(),
        ))
        .build();

    let cors = Arc::new(state.config.cors.clone());
    // `layer` wraps everything added before it, so the last one is outermost.
    let router = router
        .with_state(state)
        .layer(RequestBodyLimitLayer::new(middleware::BODY_LIMIT))
        .layer(axum::middleware::from_fn(middleware::problem_details))
        .layer(axum::middleware::from_fn(
            middleware::cross_origin_resource_policy,
        ))
        .layer(middleware::cors_layer(cors))
        .layer(PropagateRequestIdLayer::new(X_REQUEST_ID))
        .layer(
            TraceLayer::new_for_http()
                .make_span_with(middleware::make_span)
                .on_response(DefaultOnResponse::new().level(Level::INFO)),
        )
        .layer(SetSensitiveRequestHeadersLayer::new([
            AUTHORIZATION,
            COOKIE,
        ]))
        .layer(SetRequestIdLayer::new(X_REQUEST_ID, MakeRequestUuid))
        .layer(axum::middleware::from_fn(middleware::sanitize_request_id));
    (router, api)
}
