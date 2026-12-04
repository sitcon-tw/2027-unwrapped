//! Basic endpoints: health and meta. Shared helpers live in submodules.

pub mod delete_token;

use std::time::Duration;

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use time::OffsetDateTime;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::error::{ApiError, Problem};
use crate::middleware::rate_limited;

#[derive(Debug, Serialize, ToSchema)]
pub struct Health {
    #[schema(inline)]
    pub status: HealthStatus,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum HealthStatus {
    Ok,
}

/// Liveness and database check.
#[utoipa::path(
    get,
    path = "/health",
    operation_id = "getHealth",
    tag = "core",
    responses(
        (status = 200, description = "Healthy.", body = Health, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 503, description = "Not ready (e.g. database down).", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn health(State(state): State<AppState>) -> Result<Json<Health>, ApiError> {
    let ping = sqlx::query_scalar::<_, i32>("select 1").fetch_one(&state.db);
    match tokio::time::timeout(Duration::from_secs(2), ping).await {
        Ok(Ok(_)) => Ok(Json(Health {
            status: HealthStatus::Ok,
        })),
        Ok(Err(error)) => {
            tracing::warn!(%error, "health: database unreachable");
            Err(ApiError::unavailable("The database is unavailable."))
        }
        Err(_) => {
            tracing::warn!("health: database ping timed out");
            Err(ApiError::unavailable("The database is unavailable."))
        }
    }
}

/// Feature flags; a disabled feature answers 404 `feature-off`.
#[derive(Debug, Serialize, ToSchema)]
pub struct Features {
    /// README card, link preview, /s/{id}.
    pub cards: bool,
    /// Universe twin.
    pub twins: bool,
    /// Community cards.
    pub groups: bool,
    /// Question wall.
    pub questions: bool,
    /// OAuth token exchange and revoke.
    pub github: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Meta {
    /// Backend semver.
    pub version: String,
    pub features: Features,
    /// OAuth App client id for this environment; null when github is off.
    #[schema(required = true)]
    pub github_client_id: Option<String>,
    /// When twins, groups and questions are purged (default 2027-03-13T23:59:59+08:00).
    #[serde(with = "time::serde::rfc3339")]
    #[schema(value_type = String, format = DateTime)]
    pub purge_after: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    #[schema(value_type = Option<String>, format = DateTime, required = false)]
    pub purge_last_run: Option<OffsetDateTime>,
}

/// Version, feature flags and public config. The web calls this first.
#[utoipa::path(
    get,
    path = "/meta",
    operation_id = "getMeta",
    tag = "core",
    responses(
        (status = 200, description = "Metadata.", body = Meta, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn meta(State(state): State<AppState>) -> Json<Meta> {
    let c = &state.config;
    let f = c.features;
    Json(Meta {
        version: env!("CARGO_PKG_VERSION").to_owned(),
        features: Features {
            cards: f.cards,
            twins: f.twins,
            groups: f.groups,
            questions: f.questions,
            github: f.github,
        },
        github_client_id: c
            .github
            .as_ref()
            .filter(|_| f.github)
            .map(|g| g.client_id.clone()),
        purge_after: c.purge_after,
        // Metadata must answer quickly even when the database does not.
        purge_last_run: tokio::time::timeout(
            Duration::from_secs(1),
            crate::purge::last_run(&state.db),
        )
        .await
        .ok()
        .and_then(Result::ok)
        .flatten(),
    })
}

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    // Contract x-rate-limit: burst 30, 5 per second; each route has its own bucket.
    let every = Duration::from_millis(200);
    rate_limited(
        OpenApiRouter::new().routes(routes!(health)),
        30,
        every,
        trusted,
    )
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(meta)),
        30,
        every,
        trusted,
    ))
}
