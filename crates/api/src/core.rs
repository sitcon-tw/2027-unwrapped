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

/// Feature flags; a disabled feature answers 404 `feature-off`. twins, groups and questions
/// turn off after `purge_after`.
#[derive(Debug, Serialize, ToSchema, PartialEq, Eq)]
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
    /// Public snapshot lookup by username (`GET /v1/github/users/{login}/snapshot`); true when
    /// `GITHUB_LOOKUP_TOKEN` is set. It can still answer 503 while GitHub's budget is low.
    #[serde(rename = "githubLookup")]
    pub github_lookup: bool,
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

/// The features `/v1/meta` reports at `now`. After `PURGE_AFTER` twins, groups and questions
/// are off: their writes answer 410 and their data is purged, so the web hides them (D3-11).
/// Cards, GitHub and the GitHub lookup stay as configured.
pub fn features_at(config: &crate::config::Config, now: OffsetDateTime) -> Features {
    let f = config.features;
    let open = now <= config.purge_after;
    Features {
        cards: f.cards,
        twins: f.twins && open,
        groups: f.groups && open,
        questions: f.questions && open,
        github: f.github,
        github_lookup: config.github_lookup_token.is_some(),
    }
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
        features: features_at(c, OffsetDateTime::now_utc()),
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

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;
    use crate::config::{Config, DEFAULT_PURGE_AFTER};

    #[test]
    fn event_features_turn_off_after_purge_after() {
        let c = Config::for_tests();
        let on = Features {
            cards: true,
            twins: true,
            groups: true,
            questions: true,
            github: false,
            github_lookup: false,
        };
        // Before and exactly at the deadline (2027-03-13 23:59:59 Taipei): as configured.
        assert_eq!(features_at(&c, datetime!(2027-03-13 10:00 +08:00)), on);
        assert_eq!(features_at(&c, DEFAULT_PURGE_AFTER), on);
        // One second later: twins, groups and questions off, cards and github unchanged.
        let after = features_at(&c, DEFAULT_PURGE_AFTER + time::Duration::seconds(1));
        assert_eq!(
            after,
            Features {
                twins: false,
                groups: false,
                questions: false,
                ..on
            }
        );
        // A feature turned off by FEATURES stays off before the deadline too.
        let mut off = Config::for_tests();
        off.features.questions = false;
        assert!(!features_at(&off, datetime!(2027-01-01 00:00 +08:00)).questions);
    }

    #[test]
    fn github_lookup_follows_the_token() {
        let mut c = Config::for_tests();
        let now = datetime!(2026-12-05 10:00 +08:00);
        assert!(!features_at(&c, now).github_lookup);
        c.github_lookup_token = Some(crate::config::Secret::new("t"));
        assert!(features_at(&c, now).github_lookup);
        assert!(features_at(&c, DEFAULT_PURGE_AFTER + time::Duration::days(1)).github_lookup);
    }
}
