//! Share cards (B6a): `POST /v1/cards`, `DELETE /v1/cards/{id}`, the README SVG, the OG PNG
//! and the `/s/{id}` landing page.
//!
//! Only the fields drawn on the card are stored (PLAN 伺服器只存這些). Celebrity and agent
//! names are looked up by id from the embedded content; the client never sends a name that is
//! rendered. Deleting wipes the row's content and keeps a tombstone so every URL answers 410.

pub mod cache;
pub mod content;
pub mod render;
pub mod validate;

#[cfg(test)]
mod tests;

use std::sync::Arc;
use std::time::Duration;

use askama::Template;
use axum::Json;
use axum::extract::{Extension, FromRequestParts, Path, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use reqwest::Url;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tokio::sync::Semaphore;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::core::delete_token::ct_eq;
use crate::core::delete_token::{
    DeleteToken, authorization_credentials, hash_presented, new_upload_id,
};
use crate::error::{ApiError, ApiJson, Problem, ProblemKind};
use crate::github::{IdentityCredential, IdentityHmac};
use crate::middleware::rate_limited;

use self::cache::{Format, ImageCache};
use self::render::CardData;

/// `POST /v1/cards` per IP: the venue NAT puts hundreds of people on one address, so the same
/// budget as questions (burst 30, one every 2 s). See crates/api/README.md.
pub const CREATE_BURST: u32 = 30;
pub const CREATE_PERIOD: Duration = Duration::from_secs(2);
/// Rendered images kept in memory per instance.
pub const CACHE_BYTES: usize = 64 * 1024 * 1024;
/// Renders running at once per instance (CPU and memory bound).
pub const RENDER_PERMITS: usize = 2;

pub const README_CACHE_CONTROL: &str = "public, max-age=300";
pub const OG_CACHE_CONTROL: &str = "public, max-age=86400";
pub const SVG_CSP: &str = "default-src 'none'; style-src 'unsafe-inline'";

/// Per-instance rendering state, shared by the card routes.
pub struct CardsRuntime {
    pub cache: ImageCache,
    renders: Semaphore,
}

impl CardsRuntime {
    pub fn new() -> Self {
        Self {
            cache: ImageCache::new(CACHE_BYTES),
            renders: Semaphore::new(RENDER_PERMITS),
        }
    }
}

impl Default for CardsRuntime {
    fn default() -> Self {
        Self::new()
    }
}

type Runtime = Extension<Arc<CardsRuntime>>;

// ---------------------------------------------------------------------------------------------
// Request and response

/// Which server-rendered card the fields are for; both images are always available.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum CardKind {
    Readme,
    Og,
}

impl CardKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Readme => "readme",
            Self::Og => "og",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum PersonaBasis {
    #[default]
    Data,
    Quiz,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
pub enum UtmContent {
    #[serde(rename = "card-a")]
    #[schema(rename = "card-a")]
    CardA,
    #[serde(rename = "card-b")]
    #[schema(rename = "card-b")]
    CardB,
    #[serde(rename = "card-c")]
    #[schema(rename = "card-c")]
    CardC,
    #[serde(rename = "card-readme")]
    #[schema(rename = "card-readme")]
    CardReadme,
}

impl UtmContent {
    fn as_str(self) -> &'static str {
        match self {
            Self::CardA => "card-a",
            Self::CardB => "card-b",
            Self::CardC => "card-c",
            Self::CardReadme => "card-readme",
        }
    }
}

/// Only the fields drawn on the card.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CardCreate {
    pub card_kind: CardKind,
    #[serde(default)]
    #[schema(max_length = 39)]
    pub display_name: Option<String>,
    #[schema(pattern = "^[HL][DA][MF][IJ]$")]
    pub persona: String,
    #[serde(default)]
    #[schema(inline)]
    pub persona_basis: PersonaBasis,
    #[serde(default)]
    #[schema(max_length = 64, pattern = "^[a-z0-9-]+$")]
    pub celebrity_id: Option<String>,
    /// Optional; <= 40 graphemes, the user can leave it off.
    #[serde(default)]
    #[schema(max_length = 200)]
    pub verdict: Option<String>,
    /// agents.json id.
    #[serde(default)]
    #[schema(minimum = 0)]
    pub verdict_agent: Option<i64>,
    #[serde(default)]
    #[schema(inline, nullable = false)]
    pub utm_content: Option<UtmContent>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CardCreated {
    #[schema(pattern = "^[A-Za-z0-9_-]{10,22}$")]
    pub id: String,
    #[schema(pattern = "^[A-Za-z0-9_-]{43}$")]
    pub delete_token: String,
    #[schema(format = "uri")]
    pub readme_url: String,
    #[schema(format = "uri")]
    pub og_url: String,
    #[schema(format = "uri")]
    pub share_url: String,
}

// ---------------------------------------------------------------------------------------------
// Helpers

fn feature_on(state: &AppState) -> Result<(), ApiError> {
    if state.config.features.cards {
        Ok(())
    } else {
        Err(ApiError::feature_off("cards"))
    }
}

/// Upload ids are random base64url, 10-22 chars; anything else cannot exist.
fn is_upload_id(id: &str) -> bool {
    crate::twins::is_upload_id(id)
}

/// `{PUBLIC_BASE_URL}/{path}` without doubling the slash.
fn public_url(state: &AppState, path: &str) -> String {
    format!(
        "{}/{}",
        state.config.public_base_url.as_str().trim_end_matches('/'),
        path
    )
}

/// The frontend URL the landing page sends people to, with the card's UTM.
pub fn landing_target(frontend: &Url, utm_content: &str) -> String {
    let mut url = frontend.clone();
    url.query_pairs_mut()
        .append_pair("utm_source", "unwrapped")
        .append_pair("utm_medium", "link")
        .append_pair("utm_content", utm_content);
    url.into()
}

/// Optional GitHub identity on create: `Authorization: Ticket <identity ticket>` or
/// `Authorization: GitHub <token>`. Any other credential is refused so a misdirected delete
/// token never reaches GitHub.
pub struct OptionalGithubIdentity(Option<IdentityHmac>);

impl FromRequestParts<AppState> for OptionalGithubIdentity {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if !parts.headers.contains_key(header::AUTHORIZATION) {
            return Ok(Self(None));
        }
        IdentityCredential::from_parts(parts)
            .ok_or_else(ApiError::unauthorized)?
            .verify(state)
            .await
            .map(|who| Self(Some(who)))
    }
}

/// `Authorization: Bearer <delete token>`, or a GitHub identity (`Ticket <identity ticket>` or
/// `GitHub <token>`).
pub enum DeleteAuth {
    Token(String),
    Identity(IdentityCredential),
}

impl<S: Send + Sync> FromRequestParts<S> for DeleteAuth {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        if let Some(token) = authorization_credentials(parts, "Bearer") {
            return Ok(Self::Token(token));
        }
        IdentityCredential::from_parts(parts)
            .map(Self::Identity)
            .ok_or_else(ApiError::unauthorized)
    }
}

/// One stored card.
#[derive(sqlx::FromRow)]
struct Row {
    card_kind: String,
    persona: Option<String>,
    persona_basis: String,
    celebrity_id: Option<String>,
    verdict: Option<String>,
    verdict_agent: Option<i32>,
    utm_content: Option<String>,
    deleted: bool,
}

enum Lookup {
    Live(Box<CardData>, String),
    Gone,
}

/// 404 for an id that never existed, [`Lookup::Gone`] for a deleted card.
async fn lookup(db: &PgPool, id: &str) -> Result<Lookup, ApiError> {
    if !is_upload_id(id) {
        return Err(ApiError::not_found());
    }
    let row: Option<Row> = sqlx::query_as(
        "select card_kind, persona, persona_basis, celebrity_id, verdict, verdict_agent,
                utm_content, deleted_at is not null as deleted
         from cards where id = $1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?;
    let row = row.ok_or_else(ApiError::not_found)?;
    if row.deleted {
        return Ok(Lookup::Gone);
    }
    let persona = row.persona.ok_or_else(ApiError::internal)?;
    let utm = row
        .utm_content
        .clone()
        .unwrap_or_else(|| format!("card-{}", row.card_kind));
    Ok(Lookup::Live(
        Box::new(CardData {
            id: id.to_owned(),
            persona,
            quiz: row.persona_basis == "quiz",
            celebrity_id: row.celebrity_id,
            verdict: row.verdict,
            verdict_agent: row.verdict_agent.and_then(|a| u32::try_from(a).ok()),
            utm_content: row.utm_content,
        }),
        utm,
    ))
}

fn gone(id: &str, rt: &CardsRuntime) -> ApiError {
    rt.cache.evict(id);
    ApiError::new(ProblemKind::Gone).with_detail("This card was deleted.")
}

/// Renders (or reuses) one image of a live card.
async fn image(
    rt: &Arc<CardsRuntime>,
    card: CardData,
    format: Format,
) -> Result<Arc<[u8]>, ApiError> {
    if let Some(bytes) = rt.cache.get(&card.id, format) {
        return Ok(bytes);
    }
    let _permit = rt
        .renders
        .acquire()
        .await
        .map_err(|_| ApiError::internal())?;
    if let Some(bytes) = rt.cache.get(&card.id, format) {
        return Ok(bytes);
    }
    let id = card.id.clone();
    let bytes: Arc<[u8]> = tokio::task::spawn_blocking(move || match format {
        Format::ReadmeSvg => render::readme_svg(&card).map(String::into_bytes),
        Format::OgPng => render::og_png(&card),
    })
    .await
    .map_err(|_| ApiError::internal())?
    .map_err(|error| {
        tracing::error!(%error, "card render failed");
        ApiError::internal()
    })?
    .into();
    rt.cache.insert(&id, format, bytes.clone());
    Ok(bytes)
}

fn header_value(v: &str) -> HeaderValue {
    HeaderValue::from_str(v).expect("static header value")
}

// ---------------------------------------------------------------------------------------------
// Handlers

/// Upload the fields shown on a README card / link preview.
#[utoipa::path(
    post,
    path = "/cards",
    operation_id = "createCard",
    tag = "cards",
    request_body = CardCreate,
    security((), ("githubIdentity" = []), ("identityTicket" = [])),
    responses(
        (status = 201, description = "Created. `delete_token` is returned only here.", body = CardCreated, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 413, description = "Request body too large.", body = Problem, content_type = "application/problem+json"),
        (status = 422, description = "Validation failed (length, characters, secret-like text, unknown ids).", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn create(
    State(state): State<AppState>,
    identity: Result<OptionalGithubIdentity, ApiError>,
    body: Result<ApiJson<CardCreate>, ApiError>,
) -> Result<(StatusCode, Json<CardCreated>), ApiError> {
    feature_on(&state)?;
    let ApiJson(req) = body?;
    let card = validate::validate(&req)?;
    let OptionalGithubIdentity(owner) = identity?;

    let id = new_upload_id();
    let token = DeleteToken::generate();
    sqlx::query(
        "insert into cards (id, card_kind, display_name, persona, persona_basis, celebrity_id,
                            verdict, verdict_agent, utm_content, delete_token_hash, owner_hmac)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
    )
    .bind(&id)
    .bind(req.card_kind.as_str())
    .bind(&card.display_name)
    .bind(&card.persona)
    .bind(match req.persona_basis {
        PersonaBasis::Data => "data",
        PersonaBasis::Quiz => "quiz",
    })
    .bind(&card.celebrity_id)
    .bind(&card.verdict)
    .bind(
        card.verdict_agent
            .map(|a| i32::try_from(a).unwrap_or(i32::MAX)),
    )
    .bind(req.utm_content.map(UtmContent::as_str))
    .bind(token.hash().as_slice())
    .bind(owner.as_ref().map(|o| o.as_bytes().as_slice()))
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(CardCreated {
            readme_url: public_url(&state, &format!("v1/cards/{id}/readme.svg")),
            og_url: public_url(&state, &format!("v1/cards/{id}/og.png")),
            share_url: public_url(&state, &format!("s/{id}")),
            delete_token: token.as_str().to_owned(),
            id,
        }),
    ))
}

/// Delete a card (delete token or the GitHub identity it was bound to).
#[utoipa::path(
    delete,
    path = "/cards/{id}",
    operation_id = "deleteCard",
    tag = "cards",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    security(("deleteToken" = []), ("githubIdentity" = []), ("identityTicket" = [])),
    responses(
        (status = 204, description = "Deleted; cached images are invalidated.", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 401, description = "Missing or invalid credentials.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "Not allowed for this resource.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn delete(
    State(state): State<AppState>,
    Extension(rt): Runtime,
    Path(id): Path<String>,
    auth: Result<DeleteAuth, ApiError>,
) -> Result<StatusCode, ApiError> {
    feature_on(&state)?;
    let auth = auth?;
    if !is_upload_id(&id) {
        return Err(ApiError::not_found());
    }
    let stored: Option<(Vec<u8>, Option<Vec<u8>>)> =
        sqlx::query_as("select delete_token_hash, owner_hmac from cards where id = $1")
            .bind(&id)
            .fetch_optional(&state.db)
            .await?;
    let (token_hash, owner) = stored.ok_or_else(ApiError::not_found)?;
    match auth {
        DeleteAuth::Token(token) => {
            let presented = hash_presented(&token).ok_or_else(ApiError::unauthorized)?;
            if !ct_eq(&presented, &token_hash) {
                return Err(ApiError::unauthorized());
            }
        }
        DeleteAuth::Identity(credential) => {
            // Check the binding before calling GitHub: an unbound card cannot be deleted this
            // way, and a tombstone has no owner left.
            let owner = owner.ok_or_else(|| {
                ApiError::new(ProblemKind::Forbidden)
                    .with_detail("This card is not bound to a GitHub account.")
            })?;
            let who = credential.verify(&state).await?;
            if !ct_eq(who.as_bytes(), &owner) {
                return Err(ApiError::new(ProblemKind::Forbidden)
                    .with_detail("This card belongs to another GitHub account."));
            }
        }
    }
    // Wipe the content, keep a tombstone so the public URLs answer 410. Idempotent.
    sqlx::query(
        "update cards set deleted_at = coalesce(deleted_at, now()), display_name = null,
                persona = null, celebrity_id = null, verdict = null, verdict_agent = null,
                owner_hmac = null
         where id = $1",
    )
    .bind(&id)
    .execute(&state.db)
    .await?;
    rt.cache.evict(&id);
    Ok(StatusCode::NO_CONTENT)
}

/// 495x195 README card; text converted to paths, no external references.
#[utoipa::path(
    get,
    path = "/cards/{id}/readme.svg",
    operation_id = "getCardReadmeSvg",
    tag = "cards",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    responses(
        (status = 200, description = "SVG.", body = String, content_type = "image/svg+xml", headers(
            ("Cache-Control" = String, description = "public, max-age=300"),
            ("Cross-Origin-Resource-Policy" = String, description = "cross-origin"),
            ("Content-Security-Policy" = String, description = "default-src 'none'; style-src 'unsafe-inline'"),
            ("x-request-id" = String, description = "Request id for support; also exposed via CORS."),
        )),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "Deleted.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn readme_svg(
    State(state): State<AppState>,
    Extension(rt): Runtime,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    feature_on(&state)?;
    let card = match lookup(&state.db, &id).await? {
        Lookup::Live(card, _) => card,
        Lookup::Gone => return Err(gone(&id, &rt)),
    };
    let bytes = image(&rt, *card, Format::ReadmeSvg).await?;
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, header_value("image/svg+xml"));
    headers.insert(header::CACHE_CONTROL, header_value(README_CACHE_CONTROL));
    headers.insert(header::CONTENT_SECURITY_POLICY, header_value(SVG_CSP));
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, header_value("nosniff"));
    Ok((headers, bytes.to_vec()).into_response())
}

/// 1200x630 link preview image.
#[utoipa::path(
    get,
    path = "/cards/{id}/og.png",
    operation_id = "getCardOgPng",
    tag = "cards",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    responses(
        (status = 200, description = "PNG.", body = String, content_type = "image/png", headers(
            ("Cache-Control" = String, description = "public, max-age=86400"),
            ("Cross-Origin-Resource-Policy" = String, description = "cross-origin"),
            ("x-request-id" = String, description = "Request id for support; also exposed via CORS."),
        )),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "Deleted.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn og_png(
    State(state): State<AppState>,
    Extension(rt): Runtime,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    feature_on(&state)?;
    let card = match lookup(&state.db, &id).await? {
        Lookup::Live(card, _) => card,
        Lookup::Gone => return Err(gone(&id, &rt)),
    };
    let bytes = image(&rt, *card, Format::OgPng).await?;
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, header_value("image/png"));
    headers.insert(header::CACHE_CONTROL, header_value(OG_CACHE_CONTROL));
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, header_value("nosniff"));
    Ok((headers, bytes.to_vec()).into_response())
}

pub struct LandingMeta {
    pub site_name: String,
    pub description: String,
    pub share_url: String,
    pub image: String,
}

#[derive(Template)]
#[template(path = "landing.html", config = "assets/askama.toml", escape = "html")]
pub struct Landing {
    pub title: String,
    pub meta: Option<LandingMeta>,
    pub target: String,
    /// Inline redirect script; built by [`redirect_script`], never from user text.
    pub script: String,
}

/// `location.replace("<target>")` with the URL as a JSON string, `<`, `>` and `&` escaped so it
/// cannot close the script element.
pub fn redirect_script(target: &str) -> String {
    let json = serde_json::to_string(target)
        .expect("string serializes")
        .replace('<', "\\u003c")
        .replace('>', "\\u003e")
        .replace('&', "\\u0026")
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029");
    format!("location.replace({json})")
}

/// HTML response with a CSP that allows only this page's own inline script.
fn html(status: StatusCode, page: &Landing) -> Result<Response, ApiError> {
    let body = page.render().map_err(|error| {
        tracing::error!(%error, "landing template failed");
        ApiError::internal()
    })?;
    let hash = STANDARD.encode(Sha256::digest(page.script.as_bytes()));
    let csp = format!(
        "default-src 'none'; script-src 'sha256-{hash}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    );
    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        header_value("text/html; charset=utf-8"),
    );
    headers.insert(header::CONTENT_SECURITY_POLICY, header_value(&csp));
    headers.insert(header::CACHE_CONTROL, header_value("public, max-age=300"));
    headers.insert(
        HeaderName::from_static("referrer-policy"),
        header_value("strict-origin-when-cross-origin"),
    );
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, header_value("nosniff"));
    Ok((status, headers, body).into_response())
}

/// Minimal HTML with OG meta that redirects to the frontend with UTM.
#[utoipa::path(
    get,
    path = "/s/{id}",
    operation_id = "getShareLanding",
    tag = "cards",
    params(("id" = String, Path, description = "Random base64url id.", pattern = "^[A-Za-z0-9_-]{10,22}$")),
    responses(
        (status = 200, description = "Landing page.", body = String, content_type = "text/html", headers(
            ("Cross-Origin-Resource-Policy" = String, description = "cross-origin"),
            ("x-request-id" = String, description = "Request id for support; also exposed via CORS."),
        )),
        (status = 404, description = "Unknown id.", body = Problem, content_type = "application/problem+json"),
        (status = 410, description = "Card deleted; the page redirects to the frontend home.", body = String, content_type = "text/html"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
async fn share_landing(
    State(state): State<AppState>,
    Extension(rt): Runtime,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    feature_on(&state)?;
    let copy = &content::COPY.cards;
    let (card, utm) = match lookup(&state.db, &id).await? {
        Lookup::Live(card, utm) => (card, utm),
        Lookup::Gone => {
            rt.cache.evict(&id);
            let target: String = state.config.frontend_url.clone().into();
            let page = Landing {
                title: copy.brand.clone(),
                meta: None,
                script: redirect_script(&target),
                target,
            };
            return html(StatusCode::GONE, &page);
        }
    };
    let persona = content::persona(&card.persona).ok_or_else(ApiError::internal)?;
    let target = landing_target(&state.config.frontend_url, &utm);
    let mut description = vec![persona.line.clone()];
    if let Some(name) = card
        .celebrity_id
        .as_deref()
        .and_then(content::celebrity_name)
    {
        description.push(format!("{} {name}", copy.a_kicker));
    }
    description.push(format!("{} {}", copy.footer_date_full, copy.footer_venue));
    description.push(copy.hashtag.clone());
    let page = Landing {
        title: format!("{} {} · {}", card.persona, persona.name, copy.brand),
        meta: Some(LandingMeta {
            site_name: copy.brand.clone(),
            description: description.join(" · "),
            share_url: public_url(&state, &format!("s/{id}")),
            image: public_url(&state, &format!("v1/cards/{id}/og.png")),
        }),
        script: redirect_script(&target),
        target,
    };
    html(StatusCode::OK, &page)
}

// ---------------------------------------------------------------------------------------------
// Routers

/// The `/v1` routes. Image and landing GETs: burst 60, 10 per second (contract).
pub fn router(state: &AppState, rt: &Arc<CardsRuntime>) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    rate_limited(
        OpenApiRouter::new().routes(routes!(create)),
        CREATE_BURST,
        CREATE_PERIOD,
        trusted,
    )
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(delete)),
        10,
        Duration::from_secs(2),
        trusted,
    ))
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(readme_svg)),
        60,
        Duration::from_millis(100),
        trusted,
    ))
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(og_png)),
        60,
        Duration::from_millis(100),
        trusted,
    ))
    .layer(Extension(rt.clone()))
}

/// `/s/{id}`, mounted at the root: the URL is printed on cards.
pub fn share_router(state: &AppState, rt: &Arc<CardsRuntime>) -> OpenApiRouter<AppState> {
    rate_limited(
        OpenApiRouter::new().routes(routes!(share_landing)),
        60,
        Duration::from_millis(100),
        &state.config.trusted_proxies,
    )
    .layer(Extension(rt.clone()))
}
