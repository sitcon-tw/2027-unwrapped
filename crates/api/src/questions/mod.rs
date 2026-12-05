//! Question wall (B6b): submit, moderate, stream approved questions over SSE.
//!
//! Submitted text is untrusted: it is screened by [`filter`] and every question starts as
//! `pending`. Only the admin token (`ADMIN_TOKEN_HASH`) can approve or reject. Approvals, and
//! retractions of approved questions, reach the SSE subscribers of every instance through
//! Postgres `NOTIFY` (see [`wall`]).

pub mod filter;
pub mod gate;
#[cfg(test)]
mod tests;
pub mod wall;

use std::collections::{HashSet, VecDeque};
use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::rejection::QueryRejection;
use axum::extract::{FromRequestParts, Path, Query, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::{Extension, Json};
use futures_util::Stream;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::broadcast;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::core::delete_token::{
    BearerToken, DeleteToken, authorization_credentials, ct_eq, hash_presented, new_upload_id,
};
use crate::error::{ApiError, ApiJson, FieldError, Problem, ProblemKind};
use crate::middleware::{ClientKey, rate_limited};
use crate::twins::is_upload_id;

/// Approved questions sent to a new SSE subscriber.
pub const INITIAL_BATCH: i64 = 50;
/// SSE heartbeat interval.
pub const HEARTBEAT: Duration = Duration::from_secs(25);
/// Per-IP limit on submissions, sized for the venue NAT on 3/13 (hundreds of attendees behind
/// one address): burst 30, then one every 2 s.
pub const SUBMIT_BURST: u32 = 30;
pub const SUBMIT_PERIOD: Duration = Duration::from_secs(2);
/// Identical questions (after [`filter::normalize`]) within this window are refused with 409.
pub const DUPLICATE_WINDOW_MINUTES: i32 = 10;
/// Seconds a client is told to wait when the moderation queue is full.
pub const QUEUE_FULL_RETRY_AFTER: u32 = 60;
/// Seconds a client is told to wait when the stream caps are full.
pub const STREAM_FULL_RETRY_AFTER: u32 = 30;
/// Default and maximum page sizes.
const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 100;

pub use wall::{Wall, WallEvent, WallMessage};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum QuestionStatus {
    Pending,
    Approved,
    Rejected,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum QuestionSource {
    Story,
    Quiz,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct QuestionSubmit {
    /// <= 80 graphemes.
    #[schema(min_length = 1, max_length = 320)]
    pub text: String,
    #[schema(inline)]
    pub source: QuestionSource,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct QuestionCreated {
    #[schema(pattern = "^[A-Za-z0-9_-]{10,22}$")]
    pub id: String,
    #[schema(pattern = "^[A-Za-z0-9_-]{43}$")]
    pub delete_token: String,
    pub status: QuestionStatus,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::FromRow)]
pub struct ApprovedQuestion {
    #[schema(pattern = "^[A-Za-z0-9_-]{10,22}$")]
    pub id: String,
    /// Untrusted text; escape before rendering.
    pub text: String,
    #[serde(with = "time::serde::rfc3339")]
    #[schema(value_type = String, format = DateTime)]
    pub approved_at: OffsetDateTime,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ApprovedQuestionPage {
    pub items: Vec<ApprovedQuestion>,
    #[schema(required = true)]
    pub next_cursor: Option<String>,
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow)]
pub struct ModerationItem {
    #[schema(pattern = "^[A-Za-z0-9_-]{10,22}$")]
    pub id: String,
    pub text: String,
    #[schema(inline)]
    pub source: QuestionSource,
    pub status: QuestionStatus,
    #[serde(with = "time::serde::rfc3339")]
    #[schema(value_type = String, format = DateTime)]
    pub created_at: OffsetDateTime,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ModerationPage {
    /// Number of questions with the requested status ("待審 {count}").
    #[schema(minimum = 0)]
    pub total: i64,
    pub items: Vec<ModerationItem>,
    #[schema(required = true)]
    pub next_cursor: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PageQuery {
    cursor: Option<String>,
    limit: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct ModerationQuery {
    status: Option<QuestionStatus>,
    cursor: Option<String>,
    limit: Option<u32>,
}

fn feature_on(state: &AppState) -> Result<(), ApiError> {
    if state.config.features.questions {
        Ok(())
    } else {
        Err(ApiError::feature_off("questions"))
    }
}

fn query_rejected(_: QueryRejection) -> ApiError {
    ApiError::bad_request("The query string is invalid.")
}

fn page_limit(limit: Option<u32>) -> Result<i64, ApiError> {
    match limit.unwrap_or(DEFAULT_LIMIT) {
        n @ 1..=MAX_LIMIT => Ok(i64::from(n)),
        _ => Err(ApiError::bad_request("limit must be 1-100.")),
    }
}

/// Cursor: `<unix microseconds>.<id>` of the last item of the previous page.
fn encode_cursor(at: OffsetDateTime, id: &str) -> String {
    format!("{}.{id}", at.unix_timestamp_nanos() / 1000)
}

fn decode_cursor(cursor: &str) -> Result<(OffsetDateTime, String), ApiError> {
    let bad = || ApiError::bad_request("cursor is invalid.");
    if cursor.len() > 64 {
        return Err(bad());
    }
    let (micros, id) = cursor.split_once('.').ok_or_else(bad)?;
    let micros: i64 = micros.parse().map_err(|_| bad())?;
    if !is_upload_id(id) {
        return Err(bad());
    }
    let at =
        OffsetDateTime::from_unix_timestamp_nanos(i128::from(micros) * 1000).map_err(|_| bad())?;
    Ok((at, id.to_owned()))
}

/// `Authorization: Bearer <admin token>` checked against `ADMIN_TOKEN_HASH`.
/// 401 without credentials, 403 with any other credentials (or when no hash is configured).
pub struct Admin;

impl FromRequestParts<AppState> for Admin {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if !parts.headers.contains_key(header::AUTHORIZATION) {
            return Err(ApiError::unauthorized());
        }
        match authorization_credentials(parts, "Bearer") {
            Some(token) if state.config.admin_token_matches(&token) => Ok(Self),
            Some(_) => Err(ApiError::new(ProblemKind::Forbidden)),
            None => Err(ApiError::unauthorized()),
        }
    }
}

/// 429 for a full queue or a source over its cap: the same friendly detail either way.
fn queue_busy() -> ApiError {
    ApiError::new(ProblemKind::RateLimited)
        .with_detail("The question queue is busy. Please try again in a minute.")
        .with_header(
            header::RETRY_AFTER,
            header::HeaderValue::from(QUEUE_FULL_RETRY_AFTER),
        )
}

/// The anti-abuse source of a submission: HMAC(HMAC_SECRET, Taipei day, client key).
/// The daily salt means sources cannot be linked across days.
pub fn source_hash(secret: &str, client: std::net::IpAddr, now: OffsetDateTime) -> [u8; 32] {
    use hmac::{Hmac, KeyInit, Mac};
    let day = now.to_offset(time::macros::offset!(+8)).date();
    let mut mac = Hmac::<sha2::Sha256>::new_from_slice(secret.as_bytes())
        .expect("HMAC accepts any key length");
    mac.update(format!("question-source\n{day}\n{client}").as_bytes());
    mac.finalize().into_bytes().into()
}

/// Submit a question for the wall; it starts as `pending`.
///
/// Rejects secret-like strings, URLs, emails and words on the profanity list.
#[utoipa::path(
    post,
    path = "/questions",
    operation_id = "submitQuestion",
    tag = "questions",
    request_body = QuestionSubmit,
    responses(
        (status = 201, description = "Accepted for moderation. `delete_token` is returned only here.", body = QuestionCreated, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 409, description = "The same question (ignoring case, spacing and punctuation) was submitted in the last 10 minutes.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "The event is over (after PURGE_AFTER); nothing new is stored.", body = Problem, content_type = "application/problem+json"),
        (status = 422, description = "Validation failed (length, secret-like text, URL/email, profanity).", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn submit(
    State(state): State<AppState>,
    ClientKey(client): ClientKey,
    body: Result<ApiJson<QuestionSubmit>, ApiError>,
) -> Result<(StatusCode, Json<QuestionCreated>), ApiError> {
    feature_on(&state)?;
    crate::purge::ensure_before_purge(&state.config, "the question wall")?;
    let ApiJson(req) = body?;
    let text = filter::screen(&req.text).map_err(|r| {
        ApiError::new(ProblemKind::Validation)
            .with_detail("The question was not accepted.")
            .with_errors(vec![FieldError {
                pointer: "/text".to_owned(),
                detail: r.detail().to_owned(),
            }])
    })?;
    let key = filter::normalize(&text);

    let mut tx = state.db.begin().await?;
    // Two identical submissions racing each other: the second waits and then sees the first.
    sqlx::query("select pg_advisory_xact_lock(hashtextextended($1, 0))")
        .bind(&key)
        .execute(&mut *tx)
        .await?;
    // Anti-spam that does not depend on the IP (the venue shares one NAT address).
    let duplicate: bool = sqlx::query_scalar(
        "select exists (
             select 1 from questions
             where text_key = $1 and created_at > now() - make_interval(mins => $2)
         )",
    )
    .bind(&key)
    .bind(DUPLICATE_WINDOW_MINUTES)
    .fetch_one(&mut *tx)
    .await?;
    if duplicate {
        return Err(ApiError::new(ProblemKind::Conflict).with_detail(
            "Someone just asked this. Try asking it a different way, or wait a few minutes.",
        ));
    }
    // D3-2: one source cannot fill the queue for everyone. The source is the client key
    // (IP, IPv6 /64) under a daily salt; only its HMAC is stored, and only while pending.
    let source = source_hash(
        state.config.hmac_secret.expose(),
        client,
        OffsetDateTime::now_utc(),
    );
    let (pending, from_source): (i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where source_hash = $1)
         from questions where status = 'pending'",
    )
    .bind(source.as_slice())
    .fetch_one(&mut *tx)
    .await?;
    let max = state.config.questions_pending_max;
    if from_source >= state.config.questions_pending_per_source || pending >= max {
        if pending >= max {
            tracing::warn!(pending, max, "question queue full");
        }
        return Err(queue_busy());
    }
    if (pending + 1) * 5 >= max * 4 {
        tracing::warn!(pending = pending + 1, max, "question queue above 80%");
    }

    let id = new_upload_id();
    let token = DeleteToken::generate();
    sqlx::query(
        "insert into questions (id, text, text_key, source, delete_token_hash, source_hash)
         values ($1, $2, $3, $4, $5, $6)",
    )
    .bind(&id)
    .bind(&text)
    .bind(&key)
    .bind(req.source)
    .bind(token.hash().as_slice())
    .bind(source.as_slice())
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(QuestionCreated {
            id,
            delete_token: token.as_str().to_owned(),
            status: QuestionStatus::Pending,
        }),
    ))
}

/// Delete one's own question.
#[utoipa::path(
    delete,
    path = "/questions/{id}",
    operation_id = "deleteQuestion",
    tag = "questions",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("deleteToken" = [])),
    responses(
        (status = 204, description = "Deleted.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Result<BearerToken, ApiError>,
) -> Result<StatusCode, ApiError> {
    feature_on(&state)?;
    let bearer = bearer?;
    if !is_upload_id(&id) {
        return Err(ApiError::not_found());
    }
    let presented = hash_presented(&bearer.0).ok_or_else(ApiError::unauthorized)?;
    let stored: Vec<u8> =
        sqlx::query_scalar("select delete_token_hash from questions where id = $1")
            .bind(&id)
            .fetch_optional(&state.db)
            .await?
            .ok_or_else(ApiError::not_found)?;
    if !ct_eq(&presented, &stored) {
        return Err(ApiError::unauthorized());
    }
    let mut tx = state.db.begin().await?;
    let was: Option<QuestionStatus> =
        sqlx::query_scalar("delete from questions where id = $1 returning status")
            .bind(&id)
            .fetch_optional(&mut *tx)
            .await?;
    if was == Some(QuestionStatus::Approved) {
        wall::notify(&mut *tx, &WallMessage::Retract { id }).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The latest approved questions, oldest first; after `after` when it names an approved question.
async fn backlog(db: &PgPool, after: Option<&str>) -> Result<Vec<ApprovedQuestion>, sqlx::Error> {
    let mut rows: Vec<ApprovedQuestion> = sqlx::query_as(
        "with anchor as (
             select approved_at, id from questions where id = $1 and status = 'approved'
         )
         select q.id, q.text, q.approved_at from questions q
         where q.status = 'approved'
           and (not exists (select 1 from anchor)
                or (q.approved_at, q.id) > (select approved_at, id from anchor))
         order by q.approved_at desc, q.id desc
         limit $2",
    )
    .bind(after.unwrap_or(""))
    .bind(INITIAL_BATCH)
    .fetch_all(db)
    .await?;
    rows.reverse();
    Ok(rows)
}

fn question_event(q: &ApprovedQuestion) -> Event {
    Event::default()
        .event("question")
        .id(q.id.clone())
        .json_data(q)
        .unwrap_or_else(|_| Event::default().comment("skipped"))
}

/// `data:` of an `event: retract`.
#[derive(Debug, Serialize)]
struct Retracted<'a> {
    id: &'a str,
}

/// `event: retract` with `data: {"id": "<question id>"}` and no `id:` field, so the client's
/// `Last-Event-ID` keeps pointing at the last question it received.
fn retract_event(id: &str) -> Event {
    Event::default()
        .event("retract")
        .json_data(Retracted { id })
        .unwrap_or_else(|_| Event::default().comment("skipped"))
}

struct StreamState {
    /// Holds this stream's slot in the [`gate::StreamGate`] until the stream is dropped.
    _permit: gate::StreamPermit,
    /// The stream ends at this instant; EventSource reconnects with Last-Event-ID (D3-4).
    deadline: tokio::time::Instant,
    backlog: VecDeque<ApprovedQuestion>,
    /// Ids already sent from the backlog; a live copy of one of them is skipped.
    sent: HashSet<String>,
    rx: broadcast::Receiver<WallEvent>,
}

fn question_stream(state: StreamState) -> impl Stream<Item = Result<Event, Infallible>> {
    futures_util::stream::unfold(state, |mut s| async move {
        if let Some(q) = s.backlog.pop_front() {
            let event = question_event(&q);
            return Some((Ok(event), s));
        }
        loop {
            let next = tokio::select! {
                next = s.rx.recv() => next,
                () = tokio::time::sleep_until(s.deadline) => return None,
            };
            match next {
                Ok(WallEvent::Message(WallMessage::Question(q))) if s.sent.remove(&q.id) => {}
                Ok(WallEvent::Message(WallMessage::Question(q))) => {
                    let event = question_event(&q);
                    return Some((Ok(event), s));
                }
                Ok(WallEvent::Message(WallMessage::Retract { id })) => {
                    s.sent.remove(&id);
                    return Some((Ok(retract_event(&id)), s));
                }
                // Fell behind, the listener reconnected (messages may be lost) or shutting
                // down: end the stream; EventSource reconnects with Last-Event-ID and the
                // backlog fills the gap.
                Ok(WallEvent::Resync)
                | Err(
                    broadcast::error::RecvError::Lagged(_) | broadcast::error::RecvError::Closed,
                ) => {
                    return None;
                }
            }
        }
    })
}

/// Server-sent events of approved questions.
///
/// On connect sends the latest 50 approved questions, then each newly approved one.
/// `event: question` with `id:` = question id and `data:` = `ApprovedQuestion` JSON.
/// `event: retract` with `data:` = `{"id": "<question id>"}` (no `id:` line) when an approved
/// question is rejected or deleted: remove it from the wall.
/// A `: heartbeat` comment every 25 s. Supports `Last-Event-ID` to resume.
/// A stream ends after `SSE_MAX_LIFETIME_SECS` (30 min); EventSource then reconnects.
/// 503 with `Retry-After` when the instance or this network has too many streams open.
/// CORS applies the same origin allow-list (EventSource sends `Origin`).
#[utoipa::path(
    get,
    path = "/questions/stream",
    operation_id = "streamQuestions",
    tag = "questions",
    params(("Last-Event-ID" = Option<String>, Header, description = "Id of the last event received.", max_length = 64)),
    responses(
        (status = 200, description = "Event stream.", body = String, content_type = "text/event-stream", headers(
            ("Cache-Control" = String, description = "no-cache"),
            ("x-request-id" = String, description = "Request id for support; also exposed via CORS."),
        )),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
        (status = 503, description = "Too many open streams (instance-wide or from this network); retry after Retry-After.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn stream(
    State(state): State<AppState>,
    Extension(wall): Extension<Arc<Wall>>,
    Extension(gate): Extension<Arc<gate::StreamGate>>,
    ClientKey(client): ClientKey,
    headers: HeaderMap,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, ApiError> {
    feature_on(&state)?;
    let permit = gate.acquire(client).map_err(|refused| {
        let detail = match refused {
            gate::Refused::Total => "The wall has too many viewers right now. Retrying shortly.",
            gate::Refused::Source => "Too many walls are open from this network. Retrying shortly.",
        };
        ApiError::unavailable(detail).with_header(
            header::RETRY_AFTER,
            header::HeaderValue::from(STREAM_FULL_RETRY_AFTER),
        )
    })?;
    let last_event_id = headers
        .get("last-event-id")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|id| is_upload_id(id));
    // Subscribe before reading the backlog so nothing approved in between is missed.
    let rx = wall.subscribe();
    let backlog = backlog(&state.db, last_event_id).await?;
    let sent = backlog.iter().map(|q| q.id.clone()).collect();
    let events = question_stream(StreamState {
        _permit: permit,
        deadline: tokio::time::Instant::now() + state.config.sse_max_lifetime,
        backlog: backlog.into(),
        sent,
        rx,
    });
    Ok(Sse::new(events).keep_alive(KeepAlive::new().interval(wall.heartbeat).text("heartbeat")))
}

/// Paged approved questions for clients without SSE.
#[utoipa::path(
    get,
    path = "/questions/approved",
    operation_id = "listApprovedQuestions",
    tag = "questions",
    params(
        ("cursor" = Option<String>, Query, max_length = 64),
        ("limit" = Option<u32>, Query, minimum = 1, maximum = 100),
    ),
    responses(
        (status = 200, description = "A page, newest first.", body = ApprovedQuestionPage, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn approved(
    State(state): State<AppState>,
    query: Result<Query<PageQuery>, QueryRejection>,
) -> Result<Json<ApprovedQuestionPage>, ApiError> {
    feature_on(&state)?;
    let Query(q) = query.map_err(query_rejected)?;
    let limit = page_limit(q.limit)?;
    let cursor = q.cursor.as_deref().map(decode_cursor).transpose()?;
    let (at, id) = cursor.unzip();
    let mut items: Vec<ApprovedQuestion> = sqlx::query_as(
        "select id, text, approved_at from questions
         where status = 'approved'
           and ($1::timestamptz is null or (approved_at, id) < ($1, $2))
         order by approved_at desc, id desc
         limit $3",
    )
    .bind(at)
    .bind(id)
    .bind(limit + 1)
    .fetch_all(&state.db)
    .await?;
    let next_cursor = next_page(&mut items, limit, |q| encode_cursor(q.approved_at, &q.id));
    Ok(Json(ApprovedQuestionPage { items, next_cursor }))
}

/// Trims the extra row fetched to detect a next page and returns its cursor.
fn next_page<T>(items: &mut Vec<T>, limit: i64, cursor: impl Fn(&T) -> String) -> Option<String> {
    let limit = usize::try_from(limit).unwrap_or(usize::MAX);
    if items.len() > limit {
        items.truncate(limit);
        items.last().map(cursor)
    } else {
        None
    }
}

/// List questions by status.
#[utoipa::path(
    get,
    path = "/admin/questions",
    operation_id = "listQuestionsForModeration",
    tag = "admin",
    params(
        ("status" = Option<QuestionStatus>, Query),
        ("cursor" = Option<String>, Query, max_length = 64),
        ("limit" = Option<u32>, Query, minimum = 1, maximum = 100),
    ),
    security(("admin" = [])),
    responses(
        (status = 200, description = "A page, oldest first.", body = ModerationPage, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not the admin token.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn moderation_list(
    State(state): State<AppState>,
    admin: Result<Admin, ApiError>,
    query: Result<Query<ModerationQuery>, QueryRejection>,
) -> Result<Json<ModerationPage>, ApiError> {
    admin?;
    feature_on(&state)?;
    let Query(q) = query.map_err(query_rejected)?;
    let status = q.status.unwrap_or(QuestionStatus::Pending);
    let limit = page_limit(q.limit)?;
    let cursor = q.cursor.as_deref().map(decode_cursor).transpose()?;
    let (at, id) = cursor.unzip();
    let total: i64 = sqlx::query_scalar("select count(*) from questions where status = $1")
        .bind(status)
        .fetch_one(&state.db)
        .await?;
    let mut items: Vec<ModerationItem> = sqlx::query_as(
        "select id, text, source, status, created_at from questions
         where status = $1
           and ($2::timestamptz is null or (created_at, id) > ($2, $3))
         order by created_at, id
         limit $4",
    )
    .bind(status)
    .bind(at)
    .bind(id)
    .bind(limit + 1)
    .fetch_all(&state.db)
    .await?;
    let next_cursor = next_page(&mut items, limit, |q| encode_cursor(q.created_at, &q.id));
    Ok(Json(ModerationPage {
        total,
        items,
        next_cursor,
    }))
}

/// Approve; pushes the question to SSE subscribers.
#[utoipa::path(
    post,
    path = "/admin/questions/{id}/approve",
    operation_id = "approveQuestion",
    tag = "admin",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("admin" = [])),
    responses(
        (status = 204, description = "Approved.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not the admin token.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn approve(
    State(state): State<AppState>,
    admin: Result<Admin, ApiError>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    admin?;
    feature_on(&state)?;
    if !is_upload_id(&id) {
        return Err(ApiError::not_found());
    }
    // Only a transition into `approved` is pushed; approving twice is a no-op.
    let mut tx = state.db.begin().await?;
    let newly: Option<ApprovedQuestion> = sqlx::query_as(
        "update questions set status = 'approved', approved_at = now(), source_hash = null
         where id = $1 and status <> 'approved'
         returning id, text, approved_at",
    )
    .bind(&id)
    .fetch_optional(&mut *tx)
    .await?;
    match newly {
        Some(q) => wall::notify(&mut *tx, &WallMessage::Question(q)).await?,
        None => {
            let exists: Option<i32> = sqlx::query_scalar("select 1 from questions where id = $1")
                .bind(&id)
                .fetch_optional(&mut *tx)
                .await?;
            exists.ok_or_else(ApiError::not_found)?;
        }
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Reject; an approved question is also removed from the wall.
#[utoipa::path(
    post,
    path = "/admin/questions/{id}/reject",
    operation_id = "rejectQuestion",
    tag = "admin",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("admin" = [])),
    responses(
        (status = 204, description = "Rejected.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not the admin token.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn reject(
    State(state): State<AppState>,
    admin: Result<Admin, ApiError>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    admin?;
    feature_on(&state)?;
    if !is_upload_id(&id) {
        return Err(ApiError::not_found());
    }
    let mut tx = state.db.begin().await?;
    let was: Option<QuestionStatus> = sqlx::query_scalar(
        "update questions q set status = 'rejected', approved_at = null, source_hash = null
         from (select id, status from questions where id = $1 for update) old
         where q.id = old.id
         returning old.status",
    )
    .bind(&id)
    .fetch_optional(&mut *tx)
    .await?;
    match was {
        None => return Err(ApiError::not_found()),
        Some(QuestionStatus::Approved) => {
            wall::notify(&mut *tx, &WallMessage::Retract { id }).await?;
        }
        Some(_) => {}
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Serialize, ToSchema)]
pub struct SourceRejected {
    /// Pending questions rejected, including the one named in the path.
    #[schema(minimum = 0)]
    pub rejected: i64,
}

/// Reject every pending question from the same source as this one (D3-2 flood clean-up).
///
/// The source is the daily-salted client key kept on pending rows only. A question that is
/// no longer pending has no source, so nothing else is rejected (`rejected: 0`).
#[utoipa::path(
    post,
    path = "/admin/questions/{id}/reject-source",
    operation_id = "rejectQuestionSource",
    tag = "admin",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("admin" = [])),
    responses(
        (status = 200, description = "Rejected.", body = SourceRejected, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not the admin token.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn reject_source(
    State(state): State<AppState>,
    admin: Result<Admin, ApiError>,
    Path(id): Path<String>,
) -> Result<Json<SourceRejected>, ApiError> {
    admin?;
    feature_on(&state)?;
    if !is_upload_id(&id) {
        return Err(ApiError::not_found());
    }
    let mut tx = state.db.begin().await?;
    let source: Option<Option<Vec<u8>>> =
        sqlx::query_scalar("select source_hash from questions where id = $1 for update")
            .bind(&id)
            .fetch_optional(&mut *tx)
            .await?;
    let source = source.ok_or_else(ApiError::not_found)?;
    let rejected = match source {
        // Only pending rows carry a source, so none of these was on the wall: no retract.
        Some(hash) => sqlx::query(
            "update questions set status = 'rejected', approved_at = null, source_hash = null
             where status = 'pending' and source_hash = $1",
        )
        .bind(hash)
        .execute(&mut *tx)
        .await?
        .rows_affected(),
        None => 0,
    };
    tx.commit().await?;
    tracing::info!(
        rejected,
        "moderation: rejected a source's pending questions"
    );
    Ok(Json(SourceRejected {
        rejected: i64::try_from(rejected).unwrap_or(i64::MAX),
    }))
}

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    router_with(state, Wall::start(state.db.clone(), HEARTBEAT))
}

/// [`router`] with a given wall (tests use a short heartbeat or a second hub).
pub fn router_with(state: &AppState, wall: Arc<Wall>) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    // Contract x-rate-limit, one bucket per operation: burst, then one token every `period`.
    let limited = |r, burst, period| rate_limited(r, burst, period, trusted);
    limited(
        OpenApiRouter::new().routes(routes!(submit)),
        SUBMIT_BURST,
        SUBMIT_PERIOD,
    )
    .merge(limited(
        OpenApiRouter::new().routes(routes!(delete)),
        10,
        Duration::from_secs(2),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(stream)),
        10,
        Duration::from_secs(10),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(approved)),
        30,
        Duration::from_secs(1),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(moderation_list)),
        30,
        Duration::from_millis(500),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(approve)),
        60,
        Duration::from_millis(200),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(reject)),
        60,
        Duration::from_millis(200),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(reject_source)),
        60,
        Duration::from_millis(200),
    ))
    .layer(Extension(wall))
    .layer(Extension(gate::StreamGate::new(
        state.config.sse_max_streams,
        state.config.sse_max_streams_per_source,
    )))
}
