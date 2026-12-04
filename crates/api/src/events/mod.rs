//! First-party anonymous event counter (T1 follow-up): share clicks and card downloads.
//!
//! Replaces GTM on pages that show year data. Each event only increments a
//! `(day, name, card)` counter; nothing about the sender (IP, user agent, id) is stored.

#[cfg(test)]
mod tests;

use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::error::{ApiError, FieldError, Problem, SimpleJson};
use crate::middleware::rate_limited;
use crate::questions::Admin;

/// Calendar days are counted in Taipei time, the campaign's audience.
const TIME_ZONE: &str = "Asia/Taipei";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum EventName {
    ShareClick,
    CardDownload,
    /// Arrival on the landing page; `card` is the link's `utm_content` or `direct`.
    Landing,
    /// Click on a SITCON call to action; `card` is `cfp` or `tickets`.
    CtaClick,
}

impl EventName {
    fn as_str(self) -> &'static str {
        match self {
            Self::ShareClick => "share_click",
            Self::CardDownload => "card_download",
            Self::Landing => "landing",
            Self::CtaClick => "cta_click",
        }
    }
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct EventIn {
    #[schema(inline)]
    pub name: EventName,
    /// Card or story-frame kind, e.g. a, b, c, leak, group, readme, story-<id>.
    #[schema(nullable = false, pattern = "^[a-z0-9-]{1,40}$")]
    #[serde(default, deserialize_with = "present_string")]
    pub card: Option<String>,
}

/// Optional but not nullable: `"card": null` is a 400, as in the contract.
fn present_string<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    String::deserialize(d).map(Some)
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow, PartialEq, Eq)]
pub struct DayCount {
    #[schema(format = Date)]
    pub day: String,
    pub name: String,
    pub card: String,
    #[schema(minimum = 0)]
    pub count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Stats {
    pub days: Vec<DayCount>,
}

/// `^[a-z0-9-]{1,40}$`.
pub fn is_card(card: &str) -> bool {
    (1..=40).contains(&card.len())
        && card
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// First-party anonymous counter for share clicks and card downloads (replaces GTM on data pages).
///
/// Increments one counter. The server stores no IP, user agent or identifier: only
/// (day, name, card) -> count. GTM is not loaded on pages that show year data.
#[utoipa::path(
    post,
    path = "/events",
    operation_id = "postEvent",
    tag = "core",
    request_body(content((EventIn = "application/json"), (EventIn = "text/plain"))),
    responses(
        (status = 204, description = "Counted.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn post_event(
    State(state): State<AppState>,
    body: Result<SimpleJson<EventIn>, ApiError>,
) -> Result<StatusCode, ApiError> {
    let SimpleJson(event) = body?;
    // Absent is stored as ''; a present card (even an empty string) must match the pattern.
    if event.card.as_deref().is_some_and(|c| !is_card(c)) {
        return Err(ApiError::invalid_fields(vec![FieldError {
            pointer: "/card".to_owned(),
            detail: "must match ^[a-z0-9-]{1,40}$".to_owned(),
        }]));
    }
    let card = event.card.unwrap_or_default();
    sqlx::query(
        "insert into event_counts (day, name, card, count)
         values ((now() at time zone $1)::date, $2, $3, 1)
         on conflict (day, name, card) do update set count = event_counts.count + 1",
    )
    .bind(TIME_ZONE)
    .bind(event.name.as_str())
    .bind(&card)
    .execute(&state.db)
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Daily event counts for the campaign dashboard.
#[utoipa::path(
    get,
    path = "/admin/stats",
    operation_id = "getStats",
    tag = "admin",
    security(("admin" = [])),
    responses(
        (status = 200, description = "Counts per day, name and card.", body = Stats, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not the admin token.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn get_stats(
    State(state): State<AppState>,
    admin: Result<Admin, ApiError>,
) -> Result<Json<Stats>, ApiError> {
    admin?;
    let days: Vec<DayCount> = sqlx::query_as(
        "select to_char(day, 'YYYY-MM-DD') as day, name, card, count
         from event_counts
         order by day desc, name, card",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(Stats { days }))
}

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    // Contract x-rate-limit: postEvent burst 20, 2/s; getStats burst 10, 1/s.
    rate_limited(
        OpenApiRouter::new().routes(routes!(post_event)),
        20,
        Duration::from_millis(500),
        trusted,
    )
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(get_stats)),
        10,
        Duration::from_secs(1),
        trusted,
    ))
}
