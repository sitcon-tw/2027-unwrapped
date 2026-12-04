//! Unwrapped backend: only the features a user explicitly opts into.
//!
//! Each feature is its own module exposing an `OpenApiRouter`; this crate root
//! only composes them. Migrations are named per feature (see `migrations/README.md`).

pub mod cards;
pub mod core;
pub mod github;
pub mod groups;
pub mod purge;
pub mod questions;
pub mod twins;

use axum::Router;
use sqlx::PgPool;
use utoipa::openapi::OpenApi;
use utoipa_axum::router::OpenApiRouter;

/// Shared state handed to every feature router.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub http: reqwest::Client,
}

/// Composes every feature router under `/v1` and returns the app with its OpenAPI document.
pub fn app(state: AppState) -> (Router, OpenApi) {
    let v1 = OpenApiRouter::new()
        .merge(core::router())
        .merge(github::router())
        .merge(cards::router())
        .merge(twins::router())
        .merge(groups::router())
        .merge(questions::router());

    let (router, api) = OpenApiRouter::new().nest("/v1", v1).split_for_parts();
    (router.with_state(state), api)
}
