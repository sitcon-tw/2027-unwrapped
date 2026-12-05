//! Universe twins (B6b): 18+ only, a feature vector, a city and one gift command.
//!
//! Matching is a brute-force cosine search over every other participant, done in Postgres
//! (fine up to ~100k rows). The match reveals only the other person's city, gift command and
//! similarity: nothing that identifies or reaches them.

#[cfg(test)]
pub(crate) mod test_support;
#[cfg(test)]
mod tests;

use std::collections::HashSet;
use std::sync::LazyLock;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::core::delete_token::{BearerToken, DeleteToken, ct_eq, hash_presented, new_upload_id};
use crate::error::{ApiError, ApiJson, FieldError, Problem, ProblemKind};
use crate::middleware::rate_limited;

/// Feature vector length (B3's fixed order).
pub const VECTOR_LEN: usize = 32;

/// Per-IP limit on joining, sized for the venue NAT: burst 15, then one every 4 s.
pub const JOIN_BURST: u32 = 15;
pub const JOIN_PERIOD: Duration = Duration::from_secs(4);

/// Below this many participants nobody is matched yet ("還在等你的雙胞胎").
pub const MIN_POPULATION: i64 = 20;

/// The shared city list, also used by the web picker.
const CITIES_JSON: &str = include_str!("../../../../packages/content/data/cities.json");

#[derive(Deserialize)]
struct CityFile {
    cities: Vec<City>,
}

#[derive(Deserialize)]
struct City {
    code: String,
}

/// Every accepted city code.
pub static CITY_CODES: LazyLock<HashSet<String>> = LazyLock::new(|| {
    let file: CityFile =
        serde_json::from_str(CITIES_JSON).expect("packages/content/data/cities.json parses");
    file.cities.into_iter().map(|c| c.code).collect()
});

pub fn is_known_city(code: &str) -> bool {
    CITY_CODES.contains(code)
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct TwinJoin {
    /// Feature vector built by B3 (fixed order, i16). No raw data.
    #[schema(schema_with = vector_schema)]
    pub vector: Vec<i16>,
    /// Must be true (18+); anything else is 422.
    #[schema(schema_with = const_true)]
    pub age_confirmed: bool,
    /// Code from the fixed city list.
    #[schema(pattern = "^[A-Z]{3}$")]
    pub city: String,
    #[schema(minimum = 0, maximum = 65535)]
    pub gift_command: u16,
}

/// 32 i16 items.
fn vector_schema() -> utoipa::openapi::schema::Array {
    use utoipa::openapi::schema::{ArrayBuilder, ObjectBuilder, Type};
    ArrayBuilder::new()
        .items(
            ObjectBuilder::new()
                .schema_type(Type::Integer)
                .minimum(Some(f64::from(i16::MIN)))
                .maximum(Some(f64::from(i16::MAX))),
        )
        .min_items(Some(VECTOR_LEN))
        .max_items(Some(VECTOR_LEN))
        .description(Some(
            "Feature vector built by B3 (fixed order, i16). No raw data.",
        ))
        .build()
}

/// `{type: boolean, const: true}`. utoipa has no `const` keyword, so it goes in through the
/// schema's extension map, which is serialized flat into the schema object.
fn const_true() -> utoipa::openapi::Object {
    let mut ext = utoipa::openapi::extensions::Extensions::default();
    ext.insert("const".to_owned(), serde_json::Value::Bool(true));
    utoipa::openapi::ObjectBuilder::new()
        .schema_type(utoipa::openapi::schema::Type::Boolean)
        .description(Some("Must be true (18+); anything else is 422."))
        .extensions(Some(ext))
        .build()
}

/// waiting = fewer than 20 participants.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum TwinStatus {
    Waiting,
    Matched,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct TwinPartner {
    pub city: String,
    #[schema(minimum = 0, maximum = 65535)]
    pub gift_command: u16,
    /// Permille.
    #[schema(minimum = 0, maximum = 1000)]
    pub similarity: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct TwinMatch {
    pub status: TwinStatus,
    #[serde(rename = "match")]
    #[schema(inline)]
    pub partner: Option<TwinPartner>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TwinJoined {
    #[serde(flatten)]
    pub result: TwinMatch,
    #[schema(pattern = "^[A-Za-z0-9_-]{10,22}$")]
    pub id: String,
    #[schema(pattern = "^[A-Za-z0-9_-]{43}$")]
    pub delete_token: String,
}

fn feature_on(state: &AppState) -> Result<(), ApiError> {
    if state.config.features.twins {
        Ok(())
    } else {
        Err(ApiError::feature_off("twins"))
    }
}

fn field(pointer: &str, detail: &str) -> FieldError {
    FieldError {
        pointer: pointer.to_owned(),
        detail: detail.to_owned(),
    }
}

fn validate(req: &TwinJoin) -> Result<(), ApiError> {
    let mut errors = Vec::new();
    if !req.age_confirmed {
        errors.push(field("/age_confirmed", "must be true (18+ only)"));
    }
    if req.vector.len() != VECTOR_LEN {
        errors.push(field("/vector", "must have exactly 32 items"));
    }
    if !is_known_city(&req.city) {
        errors.push(field("/city", "must be a code from the city list"));
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(ApiError::new(ProblemKind::Validation)
            .with_detail("One or more fields are invalid.")
            .with_errors(errors))
    }
}

/// Upload ids are random base64url, 10-22 chars; anything else cannot exist.
pub fn is_upload_id(id: &str) -> bool {
    (10..=22).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Cosine similarity of two vectors as permille, negatives clamped to 0. Zero vectors score 0.
pub fn similarity_permille(a: &[i16], b: &[i16]) -> u16 {
    let (mut dot, mut na, mut nb) = (0f64, 0f64, 0f64);
    for (&x, &y) in a.iter().zip(b) {
        let (x, y) = (f64::from(x), f64::from(y));
        dot += x * y;
        na += x * x;
        nb += y * y;
    }
    if na == 0.0 || nb == 0.0 {
        return 0;
    }
    let cos = (dot / (na.sqrt() * nb.sqrt())).clamp(0.0, 1.0);
    // In 0..=1000 after the clamp.
    (cos * 1000.0).round() as u16
}

/// The closest other participant to `id`, or `waiting` while fewer than 20 have joined.
pub async fn find_match(db: &PgPool, id: &str) -> Result<TwinMatch, ApiError> {
    let population: i64 = sqlx::query_scalar("select count(*) from twins")
        .fetch_one(db)
        .await?;
    if population < MIN_POPULATION {
        return Ok(TwinMatch {
            status: TwinStatus::Waiting,
            partner: None,
        });
    }
    // Brute force in the database: dot product and norms per row, highest cosine first.
    // The similarity itself is recomputed in Rust from the two vectors so rounding is ours.
    let best: Option<(Vec<i16>, Vec<i16>, String, i32)> = sqlx::query_as(
        "with me as (select vector from twins where id = $1)
         select me.vector, t.vector, t.city, t.gift_command
         from twins t, me
         where t.id <> $1
         order by (
             select coalesce(sum(a::float8 * b::float8), 0)
             from unnest(t.vector, me.vector) as u(a, b)
         ) / nullif(
             sqrt((select sum(a::float8 * a::float8) from unnest(t.vector) as u(a)))
             * sqrt((select sum(b::float8 * b::float8) from unnest(me.vector) as u(b))),
             0
         ) desc nulls last, t.created_at, t.id
         limit 1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?;
    let Some((mine, theirs, city, gift_command)) = best else {
        return Ok(TwinMatch {
            status: TwinStatus::Waiting,
            partner: None,
        });
    };
    Ok(TwinMatch {
        status: TwinStatus::Matched,
        partner: Some(TwinPartner {
            city,
            gift_command: u16::try_from(gift_command).map_err(|_| ApiError::internal())?,
            similarity: similarity_permille(&mine, &theirs),
        }),
    })
}

/// Join universe-twin matching (18+), get the closest match if any.
#[utoipa::path(
    post,
    path = "/twins",
    operation_id = "joinTwins",
    tag = "twins",
    request_body = TwinJoin,
    responses(
        (status = 201, description = "Joined. `delete_token` is returned only here.", body = TwinJoined, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "The event is over (after PURGE_AFTER); nothing new is stored.", body = Problem, content_type = "application/problem+json"),
        (status = 422, description = "Validation failed (age gate, vector length, city).", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn join(
    State(state): State<AppState>,
    body: Result<ApiJson<TwinJoin>, ApiError>,
) -> Result<(StatusCode, Json<TwinJoined>), ApiError> {
    feature_on(&state)?;
    crate::purge::ensure_before_purge(&state.config, "twins")?;
    let ApiJson(req) = body?;
    validate(&req)?;

    let id = new_upload_id();
    let token = DeleteToken::generate();
    sqlx::query(
        "insert into twins (id, vector, city, gift_command, delete_token_hash)
         values ($1, $2, $3, $4, $5)",
    )
    .bind(&id)
    .bind(&req.vector)
    .bind(&req.city)
    .bind(i32::from(req.gift_command))
    .bind(token.hash().as_slice())
    .execute(&state.db)
    .await?;

    let result = find_match(&state.db, &id).await?;
    Ok((
        StatusCode::CREATED,
        Json(TwinJoined {
            result,
            id,
            delete_token: token.as_str().to_owned(),
        }),
    ))
}

/// Checks the delete token of twin `id`: 404 for an unknown id, 401 for a wrong token.
async fn authorize(db: &PgPool, id: &str, bearer: &BearerToken) -> Result<(), ApiError> {
    if !is_upload_id(id) {
        return Err(ApiError::not_found());
    }
    let presented = hash_presented(&bearer.0).ok_or_else(ApiError::unauthorized)?;
    let stored: Option<Vec<u8>> =
        sqlx::query_scalar("select delete_token_hash from twins where id = $1")
            .bind(id)
            .fetch_optional(db)
            .await?;
    let stored = stored.ok_or_else(ApiError::not_found)?;
    if ct_eq(&presented, &stored) {
        Ok(())
    } else {
        Err(ApiError::unauthorized())
    }
}

/// Re-check the match (e.g. after "還在等你的雙胞胎").
#[utoipa::path(
    get,
    path = "/twins/{id}",
    operation_id = "getTwinMatch",
    tag = "twins",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("deleteToken" = [])),
    responses(
        (status = 200, description = "Current match state.", body = TwinMatch, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn get_match(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Result<BearerToken, ApiError>,
) -> Result<Json<TwinMatch>, ApiError> {
    feature_on(&state)?;
    authorize(&state.db, &id, &bearer?).await?;
    Ok(Json(find_match(&state.db, &id).await?))
}

/// Leave matching and delete the vector.
#[utoipa::path(
    delete,
    path = "/twins/{id}",
    operation_id = "deleteTwin",
    tag = "twins",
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
    authorize(&state.db, &id, &bearer?).await?;
    sqlx::query("delete from twins where id = $1")
        .bind(&id)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    // Contract x-rate-limit, one bucket per operation (GET and DELETE on /twins/{id} are
    // merged into one method router but keep their own layers).
    rate_limited(
        OpenApiRouter::new().routes(routes!(join)),
        JOIN_BURST,
        JOIN_PERIOD,
        trusted,
    )
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(get_match)),
        10,
        Duration::from_secs(5),
        trusted,
    ))
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(delete)),
        10,
        Duration::from_secs(2),
        trusted,
    ))
}
