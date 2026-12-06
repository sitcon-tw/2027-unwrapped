//! Community cards (B6b).
//!
//! A group has a pronounceable code ("orbit-lavender-42"). Members are identified only by
//! HMAC(github id); joining again replaces the stored values. The aggregate stays hidden (404,
//! same as an unknown code) until 10 members have joined.

#[cfg(test)]
mod tests;

use std::time::Duration;

use axum::Json;
use axum::extract::{FromRequestParts, Path, State};
use axum::http::request::Parts;
use axum::http::{HeaderValue, StatusCode, header};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::core::delete_token::{DeleteToken, authorization_credentials, hash_presented};
use crate::error::{ApiError, ApiJson, FieldError, Problem, ProblemKind};
use crate::github::{GithubIdentity, IdentityCredential, IdentityHmac};
use crate::middleware::rate_limited;

/// Per-IP limit on creating and joining groups, sized for the venue NAT: burst 15, then one
/// every 4 s. (Creating is also capped at 3 per GitHub identity per day.)
pub const POST_BURST: u32 = 15;
pub const POST_PERIOD: Duration = Duration::from_secs(4);

/// A group's aggregate is shown from this many members on.
pub const MIN_MEMBERS: i64 = 10;

/// Groups one identity may create per rolling 24 hours.
pub const MAX_CREATES_PER_DAY: i64 = 3;

/// First word of a group code: things in the SITCON 2027 universe.
const FIRST: &[&str] = &[
    "orbit", "cosmic", "signal", "nebula", "comet", "lunar", "solar", "stellar", "astral",
    "quasar", "pulsar", "photon", "gravity", "zenith", "aurora", "meteor", "galaxy", "rocket",
    "nova", "vector", "binary", "kernel", "pixel", "quantum", "echo", "prism", "ion", "radar",
    "sonic", "atomic", "cyber", "delta",
];

/// Second word of a group code: colours and shapes.
const SECOND: &[&str] = &[
    "lavender", "blue", "pink", "violet", "amber", "silver", "indigo", "coral", "jade", "ivory",
    "cobalt", "crimson", "golden", "teal", "scarlet", "azure", "lime", "olive", "plum", "ruby",
    "sapphire", "topaz", "onyx", "pearl", "copper", "maple", "cedar", "lotus", "falcon", "otter",
    "panda", "tiger",
];

/// A random code like `orbit-lavender-42` (32 × 32 × 100 = 102,400 codes).
pub fn random_code() -> String {
    let mut bytes = [0u8; 3];
    rand::fill(&mut bytes);
    let a = FIRST[usize::from(bytes[0]) % FIRST.len()];
    let b = SECOND[usize::from(bytes[1]) % SECOND.len()];
    let n = bytes[2] % 100;
    format!("{a}-{b}-{n:02}")
}

/// Matches the contract's `^[a-z]+-[a-z]+-[0-9]{2}$`.
pub fn is_group_code(code: &str) -> bool {
    let mut parts = code.split('-');
    let (Some(a), Some(b), Some(n), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };
    code.len() <= 64
        && !a.is_empty()
        && a.bytes().all(|c| c.is_ascii_lowercase())
        && !b.is_empty()
        && b.bytes().all(|c| c.is_ascii_lowercase())
        && n.len() == 2
        && n.bytes().all(|c| c.is_ascii_digit())
}

/// Matches `^[HL][DA][MF][IJ]$`.
pub fn is_persona(p: &str) -> bool {
    let b = p.as_bytes();
    b.len() == 4
        && b"HL".contains(&b[0])
        && b"DA".contains(&b[1])
        && b"MF".contains(&b[2])
        && b"IJ".contains(&b[3])
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct GroupCreate {
    /// Club, school or community name.
    #[schema(min_length = 1, max_length = 40)]
    pub name: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct GroupCreated {
    #[schema(pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")]
    pub code: String,
    pub name: String,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct GroupJoin {
    #[schema(pattern = "^[HL][DA][MF][IJ]$")]
    pub persona: String,
    #[schema(minimum = 0, maximum = 1000000)]
    pub commits: u32,
    /// codes.json `question` id, null without semantic data.
    #[schema(required = true, minimum = 0, maximum = 65535)]
    pub top_question_type: Option<u16>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct GroupJoined {
    #[schema(pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")]
    pub code: String,
    /// Current member count, shown to the joiner as "{count} / 10".
    #[schema(minimum = 1)]
    pub members: i64,
    /// Present on 201 (first join) only.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false, pattern = "^[A-Za-z0-9_-]{43}$")]
    pub delete_token: Option<String>,
}

#[derive(Debug, Serialize, ToSchema, PartialEq, Eq)]
pub struct PersonaCount {
    /// A persona code, or `other` for personas held by fewer than 3 members together.
    #[schema(pattern = "^([HL][DA][MF][IJ]|other)$")]
    pub persona: String,
    #[schema(minimum = 1)]
    pub count: i64,
}

#[derive(Debug, Serialize, ToSchema, PartialEq, Eq)]
pub struct QuestionTypeCount {
    /// codes.json `question` id; 0 (OTHER) also holds types shared by fewer than 3 members.
    #[schema(minimum = 0, maximum = 65535)]
    pub code: i32,
    #[schema(minimum = 1)]
    pub count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct GroupAggregate {
    #[schema(pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")]
    pub code: String,
    pub name: String,
    #[schema(minimum = 10)]
    pub members: i64,
    #[schema(inline)]
    pub personas: Vec<PersonaCount>,
    /// Total commits rounded to 2 significant figures (D3-10).
    #[schema(minimum = 0)]
    pub commits: i64,
    #[schema(inline)]
    pub question_types: Vec<QuestionTypeCount>,
}

/// A distribution bucket is shown only with at least this many members; smaller ones are
/// merged into `other` so a member cannot be singled out (D3-10).
pub const MIN_BUCKET: i64 = 3;

/// Rounds to 2 significant figures: 1234 -> 1200, 99 -> 99, 995 -> 1000.
pub fn round_2_sig(n: i64) -> i64 {
    if n.abs() < 100 {
        return n;
    }
    let digits = n.abs().ilog10();
    let unit = 10_i64.pow(digits - 1);
    let q = n / unit;
    let r = n % unit;
    (q + i64::from(r * 2 >= unit)) * unit
}

/// Keeps buckets with at least [`MIN_BUCKET`] members, sums the rest into `other`, and drops
/// `other` when nothing was merged. Order: count descending, then key; `other` last.
fn suppress_small<K: Ord + Clone>(buckets: Vec<(K, i64)>, other: K) -> Vec<(K, i64)> {
    let mut merged = 0;
    let mut kept: Vec<(K, i64)> = Vec::new();
    for (k, n) in buckets {
        if n >= MIN_BUCKET && k != other {
            kept.push((k, n));
        } else {
            merged += n;
        }
    }
    kept.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    if merged > 0 {
        kept.push((other, merged));
    }
    kept
}

fn feature_on(state: &AppState) -> Result<(), ApiError> {
    if state.config.features.groups {
        Ok(())
    } else {
        Err(ApiError::feature_off("groups"))
    }
}

fn invalid(pointer: &str, detail: &str) -> ApiError {
    ApiError::new(ProblemKind::Validation)
        .with_detail("One or more fields are invalid.")
        .with_errors(vec![FieldError {
            pointer: pointer.to_owned(),
            detail: detail.to_owned(),
        }])
}

/// Punctuation a club, school or community name may use besides letters, digits and spaces.
const NAME_PUNCTUATION: &str = "-_.,&'+#()/·・:!?、，。！？：（）「」『』～~";

/// A group name, drawn on a public card (D3-5): trimmed, 1-40 characters, letters (any
/// script), digits, single spaces and a little punctuation; no control, bidi, zero-width or
/// private-use characters; and the question-wall content checks (links, emails, secrets, bad
/// words) on the normalized text.
pub fn clean_name(name: &str) -> Result<String, ApiError> {
    let name = name.trim();
    let len = name.chars().count();
    if !(1..=40).contains(&len) || crate::questions::filter::grapheme_len(name) > 40 {
        return Err(invalid("/name", "must be 1-40 characters"));
    }
    let charset_ok = name.chars().all(|c| {
        !crate::cards::validate::is_forbidden_char(c)
            && (c.is_alphanumeric() || c == ' ' || NAME_PUNCTUATION.contains(c))
    }) && !name.contains("  ");
    if !charset_ok {
        return Err(invalid(
            "/name",
            "may use letters, digits, single spaces and simple punctuation only",
        ));
    }
    if let Err(r) = crate::questions::filter::screen_content(name) {
        return Err(invalid("/name", r.detail()));
    }
    Ok(name.to_owned())
}

/// Lock key for one identity's create quota.
fn quota_lock_key(who: &IdentityHmac) -> i64 {
    let b = who.as_bytes();
    i64::from_be_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]])
}

/// Create a community group and get a pronounceable code.
///
/// Requires a GitHub identity (identity ticket or GitHub token); at most 3 groups per identity
/// per day.
#[utoipa::path(
    post,
    path = "/groups",
    operation_id = "createGroup",
    tag = "groups",
    request_body = GroupCreate,
    security(("githubIdentity" = []), ("identityTicket" = [])),
    responses(
        (status = 201, description = "Created.", body = GroupCreated, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "The event is over (after PURGE_AFTER); nothing new is stored.", body = Problem, content_type = "application/problem+json"),
        (status = 422, description = "Validation failed.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited (also: 3 groups per identity per day).", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn create(
    State(state): State<AppState>,
    identity: Result<GithubIdentity, ApiError>,
    body: Result<ApiJson<GroupCreate>, ApiError>,
) -> Result<(StatusCode, Json<GroupCreated>), ApiError> {
    feature_on(&state)?;
    crate::purge::ensure_before_purge(&state.config, "groups")?;
    let ApiJson(req) = body?;
    let name = clean_name(&req.name)?;
    let GithubIdentity(who) = identity?;

    let mut tx = state.db.begin().await?;
    // Serializes concurrent creates by the same identity so the quota cannot be raced.
    sqlx::query("select pg_advisory_xact_lock($1)")
        .bind(quota_lock_key(&who))
        .execute(&mut *tx)
        .await?;
    let (recent, oldest_age): (i64, Option<f64>) = sqlx::query_as(
        "select count(*), extract(epoch from now() - min(created_at))::float8
         from groups
         where creator_hmac = $1 and created_at > now() - interval '1 day'",
    )
    .bind(who.as_bytes().as_slice())
    .fetch_one(&mut *tx)
    .await?;
    if recent >= MAX_CREATES_PER_DAY {
        let wait = (86_400.0 - oldest_age.unwrap_or(0.0)).ceil().max(1.0) as u64;
        return Err(ApiError::new(ProblemKind::RateLimited)
            .with_detail("At most 3 groups per day.")
            .with_header(header::RETRY_AFTER, HeaderValue::from(wait)));
    }

    // Codes are random; retry on the rare collision.
    for _ in 0..16 {
        let code = random_code();
        let inserted = sqlx::query(
            "insert into groups (code, name, creator_hmac) values ($1, $2, $3)
             on conflict (code) do nothing",
        )
        .bind(&code)
        .bind(&name)
        .bind(who.as_bytes().as_slice())
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if inserted == 1 {
            tx.commit().await?;
            return Ok((StatusCode::CREATED, Json(GroupCreated { code, name })));
        }
    }
    tracing::error!("groups: no free code after 16 tries");
    Err(ApiError::unavailable("No group code is free; try again."))
}

async fn member_count(db: impl sqlx::PgExecutor<'_>, code: &str) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar("select count(*) from group_members where group_code = $1")
        .bind(code)
        .fetch_one(db)
        .await
}

/// Join (or update membership in) a group.
///
/// Deduplicated by HMAC(github id); joining again replaces the stored values.
#[utoipa::path(
    post,
    path = "/groups/{code}/members",
    operation_id = "joinGroup",
    tag = "groups",
    params(("code" = String, Path, description = "Pronounceable group code.", pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")),
    request_body = GroupJoin,
    security(("githubIdentity" = []), ("identityTicket" = [])),
    responses(
        (status = 200, description = "Membership updated (already a member).", body = GroupJoined, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 201, description = "Joined. `delete_token` lets the user leave without GitHub.", body = GroupJoined, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown group.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "The event is over (after PURGE_AFTER); nothing new is stored.", body = Problem, content_type = "application/problem+json"),
        (status = 422, description = "Validation failed.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn join(
    State(state): State<AppState>,
    Path(code): Path<String>,
    identity: Result<GithubIdentity, ApiError>,
    body: Result<ApiJson<GroupJoin>, ApiError>,
) -> Result<(StatusCode, Json<GroupJoined>), ApiError> {
    feature_on(&state)?;
    crate::purge::ensure_before_purge(&state.config, "groups")?;
    if !is_group_code(&code) {
        return Err(ApiError::not_found());
    }
    let ApiJson(req) = body?;
    if !is_persona(&req.persona) {
        return Err(invalid("/persona", "must be a persona code like HDMI"));
    }
    if req.commits > 1_000_000 {
        return Err(invalid("/commits", "must be 0-1000000"));
    }
    let GithubIdentity(who) = identity?;

    let mut tx = state.db.begin().await?;
    let exists: Option<i32> = sqlx::query_scalar("select 1 from groups where code = $1 for share")
        .bind(&code)
        .fetch_optional(&mut *tx)
        .await?;
    if exists.is_none() {
        return Err(ApiError::not_found());
    }
    let token = DeleteToken::generate();
    // `xmax = 0` is true only for a freshly inserted row.
    let inserted: bool = sqlx::query_scalar(
        "insert into group_members
             (group_code, member_hmac, persona, commits, top_question_type, delete_token_hash)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (group_code, member_hmac) do update set
             persona = excluded.persona,
             commits = excluded.commits,
             top_question_type = excluded.top_question_type,
             updated_at = now()
         returning (xmax = 0)",
    )
    .bind(&code)
    .bind(who.as_bytes().as_slice())
    .bind(&req.persona)
    .bind(i32::try_from(req.commits).map_err(|_| ApiError::internal())?)
    .bind(req.top_question_type.map(i32::from))
    .bind(token.hash().as_slice())
    .fetch_one(&mut *tx)
    .await?;
    let members = member_count(&mut *tx, &code).await?;
    tx.commit().await?;

    let (status, delete_token) = if inserted {
        (StatusCode::CREATED, Some(token.as_str().to_owned()))
    } else {
        (StatusCode::OK, None)
    };
    Ok((
        status,
        Json(GroupJoined {
            code,
            members,
            delete_token,
        }),
    ))
}

/// Group aggregate. 404 until the group has 10 members (also for unknown codes).
#[utoipa::path(
    get,
    path = "/groups/{code}",
    operation_id = "getGroup",
    tag = "groups",
    params(("code" = String, Path, description = "Pronounceable group code.", pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")),
    responses(
        (status = 200, description = "Aggregate.", body = GroupAggregate, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 404, description = "Unknown code, or fewer than 10 members.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn get(
    State(state): State<AppState>,
    Path(code): Path<String>,
) -> Result<Json<GroupAggregate>, ApiError> {
    feature_on(&state)?;
    if !is_group_code(&code) {
        return Err(ApiError::not_found());
    }
    // One snapshot so the counts agree with each other.
    let mut tx = state.db.begin().await?;
    sqlx::query("set transaction isolation level repeatable read read only")
        .execute(&mut *tx)
        .await?;
    let row: Option<(String, i64, i64)> = sqlx::query_as(
        "select g.name, count(m.member_hmac), coalesce(sum(m.commits), 0)::int8
         from groups g left join group_members m on m.group_code = g.code
         where g.code = $1
         group by g.name",
    )
    .bind(&code)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((name, members, commits)) = row else {
        return Err(ApiError::not_found());
    };
    if members < MIN_MEMBERS {
        // Same answer as an unknown code: nobody can tell a small group exists.
        return Err(ApiError::not_found());
    }
    let personas: Vec<(String, i64)> = sqlx::query_as(
        "select persona, count(*) from group_members where group_code = $1
         group by persona order by count(*) desc, persona",
    )
    .bind(&code)
    .fetch_all(&mut *tx)
    .await?;
    let question_types: Vec<(i32, i64)> = sqlx::query_as(
        "select top_question_type, count(*) from group_members
         where group_code = $1 and top_question_type is not null
         group by top_question_type order by count(*) desc, top_question_type",
    )
    .bind(&code)
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(GroupAggregate {
        code,
        name,
        members,
        personas: suppress_small(personas, "other".to_owned())
            .into_iter()
            .map(|(persona, count)| PersonaCount { persona, count })
            .collect(),
        commits: round_2_sig(commits),
        question_types: suppress_small(question_types, 0)
            .into_iter()
            .map(|(code, count)| QuestionTypeCount { code, count })
            .collect(),
    }))
}

/// Who is leaving: a GitHub identity (`Authorization: Ticket <identity ticket>` or
/// `Authorization: GitHub <token>`) or `Authorization: Bearer <delete token>`.
pub enum Leaver {
    Github(IdentityHmac),
    Token([u8; 32]),
}

impl FromRequestParts<AppState> for Leaver {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if let Some(credential) = IdentityCredential::from_parts(parts) {
            return credential.verify(state).await.map(Self::Github);
        }
        let bearer =
            authorization_credentials(parts, "Bearer").ok_or_else(ApiError::unauthorized)?;
        hash_presented(&bearer)
            .map(Self::Token)
            .ok_or_else(ApiError::unauthorized)
    }
}

/// Leave a group (GitHub identity or the membership delete token).
#[utoipa::path(
    delete,
    path = "/groups/{code}/members/me",
    operation_id = "leaveGroup",
    tag = "groups",
    params(("code" = String, Path, description = "Pronounceable group code.", pattern = "^[a-z]+-[a-z]+-[0-9]{2}$")),
    security(("githubIdentity" = []), ("identityTicket" = []), ("deleteToken" = [])),
    responses(
        (status = 204, description = "Left.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Not a member of this group.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn leave(
    State(state): State<AppState>,
    Path(code): Path<String>,
    leaver: Result<Leaver, ApiError>,
) -> Result<StatusCode, ApiError> {
    feature_on(&state)?;
    let leaver = leaver?;
    if !is_group_code(&code) {
        return Err(ApiError::not_found());
    }
    let deleted = match leaver {
        Leaver::Github(who) => {
            sqlx::query("delete from group_members where group_code = $1 and member_hmac = $2")
                .bind(&code)
                .bind(who.as_bytes().as_slice())
                .execute(&state.db)
                .await?
        }
        Leaver::Token(hash) => {
            sqlx::query(
                "delete from group_members where group_code = $1 and delete_token_hash = $2",
            )
            .bind(&code)
            .bind(hash.as_slice())
            .execute(&state.db)
            .await?
        }
    }
    .rows_affected();
    if deleted == 0 {
        return Err(ApiError::not_found());
    }
    Ok(StatusCode::NO_CONTENT)
}

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    // Contract x-rate-limit, one bucket per operation: burst, then one token every `period`.
    let limited = |r, burst, period| rate_limited(r, burst, period, trusted);
    limited(
        OpenApiRouter::new().routes(routes!(create)),
        POST_BURST,
        POST_PERIOD,
    )
    .merge(limited(
        OpenApiRouter::new().routes(routes!(get)),
        30,
        Duration::from_millis(500),
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(join)),
        POST_BURST,
        POST_PERIOD,
    ))
    .merge(limited(
        OpenApiRouter::new().routes(routes!(leave)),
        10,
        Duration::from_secs(2),
    ))
}
