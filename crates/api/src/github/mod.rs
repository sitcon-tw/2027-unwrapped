//! GitHub OAuth token exchange and revoke, the GitHub identity helpers (including the signed
//! identity [`ticket`]), and the lookups by username with the server's token: the public
//! snapshot ([`lookup`]) and the year's commits in public repos ([`public_commits`]).
//!
//! Tokens and tickets pass through memory only: they are never stored, logged, or echoed in
//! errors. Request types redact themselves in `Debug`, and upstream bodies never reach a log line.

pub mod lookup;
pub mod public_commits;
pub mod snapshot;
pub mod ticket;

use std::fmt;
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use axum::body::Bytes;
use axum::extract::{FromRequestParts, State};
use axum::http::request::Parts;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use hmac::{Hmac, KeyInit, Mac};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use sha2::Sha256;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::AppState;
use crate::config::GithubConfig;
use crate::core::delete_token::authorization_credentials;
use crate::error::{ApiError, ApiJson, FieldError, Problem, SimpleJson};
use crate::middleware::rate_limited;

const USER_AGENT: &str = concat!("sitcon-unwrapped-api/", env!("CARGO_PKG_VERSION"));
const GITHUB_API_VERSION: &str = "2022-11-28";

/// The outbound HTTP client: short timeouts, no redirects (credentials never follow one).
pub fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("static client configuration")
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct GithubTokenRequest {
    #[schema(max_length = 256)]
    pub code: String,
    #[schema(min_length = 43, max_length = 128, pattern = "^[A-Za-z0-9._~-]+$")]
    pub code_verifier: String,
    #[schema(format = "uri", max_length = 512)]
    pub redirect_uri: String,
}

impl fmt::Debug for GithubTokenRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("GithubTokenRequest")
            .field("code", &crate::middleware::REDACTED)
            .field("code_verifier", &crate::middleware::REDACTED)
            .field("redirect_uri", &self.redirect_uri)
            .finish()
    }
}

/// GitHub's response, passed through, plus an identity ticket when GitHub returned the user.
#[derive(Serialize, ToSchema)]
pub struct GithubTokenResponse {
    #[schema(required = false, nullable = false)]
    pub access_token: Option<String>,
    #[schema(required = false, nullable = false)]
    pub token_type: Option<String>,
    #[schema(required = false, nullable = false)]
    pub scope: Option<String>,
    /// Signed proof of the GitHub identity for `Authorization: Ticket <ticket>`, valid for 2
    /// hours. Absent when GitHub did not return the user.
    #[schema(required = false, nullable = false)]
    pub identity_ticket: Option<String>,
    /// When `identity_ticket` stops being accepted.
    #[schema(required = false, nullable = false, format = DateTime)]
    pub identity_ticket_expires_at: Option<String>,
}

/// How long the token exchange waits for GitHub's `/user` before answering without a ticket.
const TICKET_LOOKUP_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct GithubRevokeRequest {
    #[schema(max_length = 256)]
    pub token: String,
}

impl fmt::Debug for GithubRevokeRequest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("GithubRevokeRequest")
            .field("token", &crate::middleware::REDACTED)
            .finish()
    }
}

fn github_config(state: &AppState) -> Result<&GithubConfig, ApiError> {
    match &state.config.github {
        Some(gh) if state.config.features.github => Ok(gh),
        _ => Err(ApiError::feature_off("github")),
    }
}

fn field(pointer: &str, detail: &str) -> FieldError {
    FieldError {
        pointer: pointer.to_owned(),
        detail: detail.to_owned(),
    }
}

fn no_control_chars(s: &str) -> bool {
    !s.chars().any(char::is_control)
}

/// The only accepted OAuth `redirect_uri`: `FRONTEND_URL` (with its base path) + `auth/github`.
///
/// GitHub matches an OAuth App's callback by path prefix, so without this pin a code could be
/// sent to any page under the registered prefix, including pages that load GTM (T1 F-API-7).
pub fn oauth_redirect_uri(frontend_url: &Url) -> String {
    let base = frontend_url.as_str();
    if base.ends_with('/') {
        format!("{base}auth/github")
    } else {
        format!("{base}/auth/github")
    }
}

fn validate_token_request(
    req: &GithubTokenRequest,
    expected_redirect: &str,
) -> Result<(), ApiError> {
    let mut errors = Vec::new();
    if req.code.is_empty() || req.code.len() > 256 || !no_control_chars(&req.code) {
        errors.push(field("/code", "must be 1-256 characters"));
    }
    let v = &req.code_verifier;
    if !(43..=128).contains(&v.len())
        || !v
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._~-".contains(&b))
    {
        errors.push(field(
            "/code_verifier",
            "must be a 43-128 character PKCE verifier",
        ));
    }
    let uri_ok = req.redirect_uri.len() <= 512
        && Url::parse(&req.redirect_uri)
            .is_ok_and(|u| matches!(u.scheme(), "http" | "https") && u.host_str().is_some());
    if !uri_ok {
        errors.push(field("/redirect_uri", "must be an absolute http(s) URL"));
    } else if req.redirect_uri != expected_redirect {
        errors.push(field(
            "/redirect_uri",
            "must be this frontend's auth/github callback",
        ));
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(ApiError::invalid_fields(errors))
    }
}

/// Exchange an OAuth code (PKCE) for a GitHub token.
///
/// The server adds `client_secret`, calls GitHub, and returns GitHub's token response with
/// `identity_ticket` and `identity_ticket_expires_at` added. The token is never stored or
/// logged. Disabled unless `features.github`.
#[utoipa::path(
    post,
    path = "/github/token",
    operation_id = "exchangeGithubToken",
    tag = "core",
    request_body = GithubTokenRequest,
    responses(
        (status = 200, description = "GitHub's token response, with an identity ticket.", body = GithubTokenResponse, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request, or GitHub rejected the code.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
        (status = 502, description = "GitHub failed or timed out.", body = Problem, content_type = "application/problem+json"),
    )
)]
async fn exchange_token(
    State(state): State<AppState>,
    body: Result<ApiJson<GithubTokenRequest>, ApiError>,
) -> Result<Response, ApiError> {
    // Feature check first: a disabled backend answers 404 whatever the body.
    let gh = github_config(&state)?;
    let ApiJson(req) = body?;
    validate_token_request(&req, &oauth_redirect_uri(&state.config.frontend_url))?;

    let url = state
        .config
        .github_oauth_base
        .join("login/oauth/access_token")
        .map_err(|_| ApiError::internal())?;
    let body = serde_json::json!({
        "client_id": gh.client_id,
        "client_secret": gh.client_secret.expose(),
        "code": req.code,
        "code_verifier": req.code_verifier,
        "redirect_uri": req.redirect_uri,
    });
    let upstream = state
        .http
        .post(url)
        .header(header::ACCEPT, "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| upstream_error("token exchange", &e))?;

    let status = upstream.status();
    let bytes: Bytes = upstream
        .bytes()
        .await
        .map_err(|e| upstream_error("token exchange", &e))?;
    if !status.is_success() {
        tracing::warn!(%status, "github token exchange returned an error status");
        return Err(ApiError::upstream(
            "GitHub did not complete the token exchange.",
        ));
    }

    let unexpected = || ApiError::upstream("GitHub returned an unexpected response.");
    let mut fields: Map<String, Value> = serde_json::from_slice(&bytes).map_err(|_| {
        tracing::warn!("github token exchange returned a non-JSON body");
        unexpected()
    })?;
    match fields.get("error") {
        None | Some(Value::Null) => {}
        Some(Value::String(error)) => {
            // OAuth error codes are short snake_case words (bad_verification_code, ...). Only a
            // code of that shape is passed on; GitHub's description is not.
            let code = Some(error.as_str())
                .filter(|e| e.len() <= 64 && e.bytes().all(|b| b.is_ascii_lowercase() || b == b'_'))
                .unwrap_or("unknown");
            tracing::info!(github_error = %code, "github rejected the oauth code");
            return Err(ApiError::bad_request(format!(
                "GitHub rejected the code: {code}."
            )));
        }
        Some(_) => {
            tracing::warn!("github token exchange returned a malformed error");
            return Err(unexpected());
        }
    }
    let ticket = match fields.get("access_token") {
        Some(Value::String(token)) => identity_ticket_for(&state, token).await,
        _ => {
            tracing::warn!("github token exchange returned no access_token");
            return Err(unexpected());
        }
    };

    // GitHub's fields as they came, plus the ticket (never one GitHub's body put there).
    fields.remove("identity_ticket");
    fields.remove("identity_ticket_expires_at");
    if let Some(t) = ticket {
        let expires_at = i64::try_from(t.expires_at)
            .ok()
            .and_then(|s| OffsetDateTime::from_unix_timestamp(s).ok())
            .and_then(|d| d.format(&Rfc3339).ok())
            .ok_or_else(ApiError::internal)?;
        fields.insert("identity_ticket".to_owned(), Value::String(t.ticket));
        fields.insert(
            "identity_ticket_expires_at".to_owned(),
            Value::String(expires_at),
        );
    }
    let body = serde_json::to_vec(&fields).map_err(|_| ApiError::internal())?;

    let mut response = (StatusCode::OK, body).into_response();
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    Ok(response)
}

/// Reads the user behind a fresh token and mints a ticket for that identity. `None` when GitHub
/// does not return the user in time: the login still succeeds, only without a ticket.
async fn identity_ticket_for(state: &AppState, token: &str) -> Option<ticket::IdentityTicket> {
    match tokio::time::timeout(TICKET_LOOKUP_TIMEOUT, verify_github_identity(state, token)).await {
        Ok(Ok(who)) => Some(ticket::mint(
            &ticket::TicketKey::derive(state.config.hmac_secret.expose()),
            &who,
            SystemTime::now(),
        )),
        Ok(Err(_)) => {
            tracing::info!("no identity ticket: github did not return the user");
            None
        }
        Err(_) => {
            tracing::warn!("no identity ticket: github user lookup timed out");
            None
        }
    }
}

/// Revoke the grant behind a token right after the snapshot was taken.
#[utoipa::path(
    post,
    path = "/github/revoke",
    operation_id = "revokeGithubToken",
    tag = "core",
    request_body(content((GithubRevokeRequest = "application/json"), (GithubRevokeRequest = "text/plain"))),
    responses(
        (status = 204, description = "Revoked (or already invalid).", headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."))),
        (status = 400, description = "Malformed request.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "The feature is disabled on this backend.", body = Problem, content_type = "application/problem+json"),
        (status = 403, description = "The Origin header names a site outside the CORS allowlist.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
        (status = 502, description = "GitHub failed or timed out.", body = Problem, content_type = "application/problem+json"),
    )
)]
async fn revoke_token(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    body: Result<SimpleJson<GithubRevokeRequest>, ApiError>,
) -> Result<StatusCode, ApiError> {
    let gh = github_config(&state)?;
    // A simple request: any site could make a visitor's browser send it (D3-7).
    crate::middleware::require_allowed_origin(&headers, &state.config.cors)?;
    let SimpleJson(req) = body?;
    if req.token.is_empty() || req.token.len() > 256 || !no_control_chars(&req.token) {
        return Err(ApiError::invalid_fields(vec![field(
            "/token",
            "must be 1-256 characters",
        )]));
    }

    let mut url = state.config.github_api_base.clone();
    url.path_segments_mut()
        .map_err(|()| ApiError::internal())?
        .pop_if_empty()
        .extend(["applications", gh.client_id.as_str(), "grant"]);
    let upstream = state
        .http
        .delete(url)
        .basic_auth(&gh.client_id, Some(gh.client_secret.expose()))
        .header(header::ACCEPT, "application/vnd.github+json")
        .header("x-github-api-version", GITHUB_API_VERSION)
        .json(&serde_json::json!({ "access_token": req.token }))
        .send()
        .await
        .map_err(|e| upstream_error("revoke", &e))?;

    match upstream.status() {
        StatusCode::NO_CONTENT => Ok(StatusCode::NO_CONTENT),
        // The token is already invalid or revoked: the goal is reached.
        StatusCode::NOT_FOUND | StatusCode::UNPROCESSABLE_ENTITY => {
            tracing::info!(status = %upstream.status(), "github grant already gone");
            Ok(StatusCode::NO_CONTENT)
        }
        status => {
            tracing::warn!(%status, "github revoke failed");
            Err(ApiError::upstream("GitHub did not revoke the grant."))
        }
    }
}

/// Logs a transport error without its URL (which is fine) or anything else from the request.
fn upstream_error(what: &str, error: &reqwest::Error) -> ApiError {
    let kind = if error.is_timeout() {
        "timeout"
    } else if error.is_connect() {
        "connect"
    } else {
        "other"
    };
    tracing::warn!(kind, "github {what} request failed");
    ApiError::upstream("GitHub did not answer.")
}

// ---------------------------------------------------------------------------------------------
// Identity

/// HMAC-SHA256(HMAC_SECRET, decimal GitHub user id). What cards and deletion store instead of
/// the GitHub id.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub struct IdentityHmac(pub [u8; 32]);

impl IdentityHmac {
    pub fn as_bytes(&self) -> &[u8; 32] {
        &self.0
    }
}

impl fmt::Debug for IdentityHmac {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "IdentityHmac({:02x}{:02x}..)", self.0[0], self.0[1])
    }
}

/// Pure HMAC of a GitHub user id.
pub fn identity_hmac(secret: &str, github_user_id: u64) -> IdentityHmac {
    let mut mac =
        Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("HMAC accepts any key length");
    mac.update(github_user_id.to_string().as_bytes());
    IdentityHmac(mac.finalize().into_bytes().into())
}

/// Calls GitHub once with `token` to read the numeric user id and returns only its HMAC.
/// 401 when GitHub does not accept the token; 502 when GitHub fails.
pub async fn verify_github_identity(
    state: &AppState,
    token: &str,
) -> Result<IdentityHmac, ApiError> {
    if token.is_empty() || token.len() > 256 || !no_control_chars(token) {
        return Err(ApiError::unauthorized());
    }
    let url = state
        .config
        .github_api_base
        .join("user")
        .map_err(|_| ApiError::internal())?;
    let upstream = state
        .http
        .get(url)
        .bearer_auth(token)
        .header(header::ACCEPT, "application/vnd.github+json")
        .header("x-github-api-version", GITHUB_API_VERSION)
        .send()
        .await
        .map_err(|e| upstream_error("identity", &e))?;
    match upstream.status() {
        StatusCode::OK => {}
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            return Err(ApiError::unauthorized().with_detail("GitHub did not accept the token."));
        }
        status => {
            tracing::warn!(%status, "github identity lookup failed");
            return Err(ApiError::upstream("GitHub did not return the user."));
        }
    }
    #[derive(Deserialize)]
    struct User {
        id: u64,
    }
    let user: User = upstream
        .json()
        .await
        .map_err(|_| ApiError::upstream("GitHub returned an unexpected response."))?;
    Ok(identity_hmac(state.config.hmac_secret.expose(), user.id))
}

/// Checks an identity ticket from `POST /v1/github/token` (signature and expiry, no GitHub call).
/// 401 when it is malformed, forged or expired.
pub fn verify_identity_ticket(state: &AppState, ticket: &str) -> Result<IdentityHmac, ApiError> {
    let key = ticket::TicketKey::derive(state.config.hmac_secret.expose());
    ticket::verify(&key, ticket, SystemTime::now()).ok_or_else(|| {
        ApiError::unauthorized().with_detail("The identity ticket is invalid or has expired.")
    })
}

/// A GitHub identity credential from `Authorization`, not checked yet:
/// `Ticket <identity ticket>` or `GitHub <oauth token>`. `Debug` hides the credential.
pub enum IdentityCredential {
    Ticket(String),
    GitHub(String),
}

impl IdentityCredential {
    /// `None` when the header is absent or uses another scheme.
    pub fn from_parts(parts: &Parts) -> Option<Self> {
        if let Some(t) = authorization_credentials(parts, ticket::SCHEME) {
            return Some(Self::Ticket(t));
        }
        authorization_credentials(parts, "GitHub").map(Self::GitHub)
    }

    /// The identity HMAC: a ticket is checked locally, a token with one call to GitHub.
    pub async fn verify(&self, state: &AppState) -> Result<IdentityHmac, ApiError> {
        match self {
            Self::Ticket(t) => verify_identity_ticket(state, t),
            Self::GitHub(token) => verify_github_identity(state, token).await,
        }
    }
}

impl fmt::Debug for IdentityCredential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Ticket(_) => f.write_str("IdentityCredential::Ticket([redacted])"),
            Self::GitHub(_) => f.write_str("IdentityCredential::GitHub([redacted])"),
        }
    }
}

/// Extractor for `Authorization: Ticket <identity ticket>` or `Authorization: GitHub <oauth
/// token>`: verifies the credential and yields only the identity HMAC.
#[derive(Debug, Clone, Copy)]
pub struct GithubIdentity(pub IdentityHmac);

impl FromRequestParts<AppState> for GithubIdentity {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        IdentityCredential::from_parts(parts)
            .ok_or_else(ApiError::unauthorized)?
            .verify(state)
            .await
            .map(Self)
    }
}

/// `github/token` per-IP limit (contract `x-rate-limit: {burst: 30, per_second: 1}`).
pub const TOKEN_BURST: u32 = 30;
pub const TOKEN_PERIOD: Duration = Duration::from_secs(1);
/// `github/revoke` per-IP limit (contract `x-rate-limit: {burst: 60, per_second: 2}`).
pub const REVOKE_BURST: u32 = 60;
pub const REVOKE_PERIOD: Duration = Duration::from_millis(500);

pub fn router(state: &AppState) -> OpenApiRouter<AppState> {
    let trusted = &state.config.trusted_proxies;
    let lookups = Arc::new(lookup::LookupRuntime::new());
    // Sized for conference Wi-Fi, where hundreds of people share one NAT address (T1 F-WEB-4).
    // Each route has its own bucket, so a burst of logins never blocks the revokes after them.
    // token: burst 30, 1 per second. Abuse is bounded by PKCE: no verifier, no token.
    // revoke: burst 60, 2 per second. Revoking only invalidates a token, so it is the more
    // lenient of the two; a 429 here would leave a grant on the user's account.
    rate_limited(
        OpenApiRouter::new().routes(routes!(exchange_token)),
        TOKEN_BURST,
        TOKEN_PERIOD,
        trusted,
    )
    .merge(rate_limited(
        OpenApiRouter::new().routes(routes!(revoke_token)),
        REVOKE_BURST,
        REVOKE_PERIOD,
        trusted,
    ))
    // The lookups share one runtime: their caches, and the budget guard of the one token they
    // spend. Each has its own bucket. snapshot: burst 10, one every 2 s. commits: burst 3, one
    // every 20 s, since one lookup is up to dozens of GitHub calls. Both are served even without
    // a token (they then answer 503), so the routes and their contract do not depend on
    // configuration.
    .merge(
        rate_limited(
            OpenApiRouter::new().routes(routes!(lookup::get_snapshot)),
            lookup::LOOKUP_BURST,
            lookup::LOOKUP_PERIOD,
            trusted,
        )
        .layer(axum::Extension(Arc::clone(&lookups))),
    )
    .merge(
        rate_limited(
            OpenApiRouter::new().routes(routes!(public_commits::get_public_commits)),
            public_commits::COMMITS_BURST,
            public_commits::COMMITS_PERIOD,
            trusted,
        )
        .layer(axum::Extension(lookups)),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identity_hmac_is_stable_and_keyed() {
        let a = identity_hmac("secret-a-0123456789abcdef0123456789", 42);
        assert_eq!(a, identity_hmac("secret-a-0123456789abcdef0123456789", 42));
        assert_ne!(a, identity_hmac("secret-b-0123456789abcdef0123456789", 42));
        assert_ne!(a, identity_hmac("secret-a-0123456789abcdef0123456789", 43));
        // RFC 4231-style known answer: HMAC-SHA256(key="key", "42").
        let k = identity_hmac("key", 42);
        let mut mac = Hmac::<Sha256>::new_from_slice(b"key").unwrap();
        mac.update(b"42");
        assert_eq!(k.0.as_slice(), mac.finalize().into_bytes().as_slice());
    }

    #[test]
    fn debug_redacts_request_secrets() {
        let r = GithubTokenRequest {
            code: "CANARYCODE".into(),
            code_verifier: "CANARYVERIFIER".into(),
            redirect_uri: "https://x.test/auth/github".into(),
        };
        let s = format!("{r:?}");
        assert!(!s.contains("CANARY"));
        let r = GithubRevokeRequest {
            token: "CANARYTOKEN".into(),
        };
        assert!(!format!("{r:?}").contains("CANARY"));
        for c in [
            IdentityCredential::Ticket("CANARYTICKET".into()),
            IdentityCredential::GitHub("CANARYTOKEN".into()),
        ] {
            assert!(!format!("{c:?}").contains("CANARY"));
        }
    }
}
