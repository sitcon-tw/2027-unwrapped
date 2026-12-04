//! RFC 9457 `application/problem+json` errors.
//!
//! Handlers return [`ApiError`]. Responses that leave the router as a bare 4xx/5xx (unknown
//! route, wrong method, body too large, rate limited) are rewritten into a [`Problem`] by
//! [`crate::middleware::problem_details`], which also fills `instance` and `request_id`.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRequest, Request};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

pub const PROBLEM_JSON: &str = "application/problem+json";
const TYPE_BASE: &str = "https://unwrapped.sitcon.org/problems/";

/// One field error of a validation problem.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, PartialEq, Eq)]
pub struct FieldError {
    /// JSON Pointer into the request body.
    pub pointer: String,
    pub detail: String,
}

/// RFC 9457 problem details.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, PartialEq, Eq)]
pub struct Problem {
    /// Stable problem type, e.g. https://unwrapped.sitcon.org/problems/validation.
    #[serde(rename = "type")]
    #[schema(format = "uri")]
    pub type_: String,
    pub title: String,
    #[schema(minimum = 400, maximum = 599)]
    pub status: u16,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub detail: Option<String>,
    /// Request path.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub instance: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub request_id: Option<String>,
    /// Field errors for validation problems.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub errors: Option<Vec<FieldError>>,
}

/// Problem kinds; the slug is the stable part of `type` that clients branch on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProblemKind {
    BadRequest,
    Unauthorized,
    Forbidden,
    NotFound,
    MethodNotAllowed,
    Conflict,
    FeatureOff,
    Gone,
    TooLarge,
    UnsupportedMediaType,
    Validation,
    RateLimited,
    Upstream,
    Unavailable,
    Internal,
}

impl ProblemKind {
    pub fn slug(self) -> &'static str {
        match self {
            Self::BadRequest => "bad-request",
            Self::Unauthorized => "unauthorized",
            Self::Forbidden => "forbidden",
            Self::NotFound => "not-found",
            Self::MethodNotAllowed => "method-not-allowed",
            Self::Conflict => "conflict",
            Self::FeatureOff => "feature-off",
            Self::Gone => "gone",
            Self::TooLarge => "too-large",
            Self::UnsupportedMediaType => "unsupported-media-type",
            Self::Validation => "validation",
            Self::RateLimited => "rate-limited",
            Self::Upstream => "upstream",
            Self::Unavailable => "unavailable",
            Self::Internal => "internal",
        }
    }

    pub fn status(self) -> StatusCode {
        match self {
            Self::BadRequest => StatusCode::BAD_REQUEST,
            Self::Unauthorized => StatusCode::UNAUTHORIZED,
            Self::Forbidden => StatusCode::FORBIDDEN,
            Self::NotFound | Self::FeatureOff => StatusCode::NOT_FOUND,
            Self::MethodNotAllowed => StatusCode::METHOD_NOT_ALLOWED,
            Self::Conflict => StatusCode::CONFLICT,
            Self::Gone => StatusCode::GONE,
            Self::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            Self::UnsupportedMediaType => StatusCode::UNSUPPORTED_MEDIA_TYPE,
            Self::Validation => StatusCode::UNPROCESSABLE_ENTITY,
            Self::RateLimited => StatusCode::TOO_MANY_REQUESTS,
            Self::Upstream => StatusCode::BAD_GATEWAY,
            Self::Unavailable => StatusCode::SERVICE_UNAVAILABLE,
            Self::Internal => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            Self::BadRequest => "Malformed request",
            Self::Unauthorized => "Missing or invalid credentials",
            Self::Forbidden => "Not allowed for this resource",
            Self::NotFound => "Not found",
            Self::MethodNotAllowed => "Method not allowed",
            Self::Conflict => "Conflicts with an existing resource",
            Self::FeatureOff => "Feature disabled on this backend",
            Self::Gone => "Deleted",
            Self::TooLarge => "Request body too large",
            Self::UnsupportedMediaType => "Unsupported media type",
            Self::Validation => "Validation failed",
            Self::RateLimited => "Too many requests",
            Self::Upstream => "Upstream service failed",
            Self::Unavailable => "Service unavailable",
            Self::Internal => "Internal error",
        }
    }

    /// The generic kind for a bare status code produced outside a handler.
    pub fn from_status(status: StatusCode) -> Self {
        match status {
            StatusCode::BAD_REQUEST => Self::BadRequest,
            StatusCode::UNAUTHORIZED => Self::Unauthorized,
            StatusCode::FORBIDDEN => Self::Forbidden,
            StatusCode::NOT_FOUND => Self::NotFound,
            StatusCode::METHOD_NOT_ALLOWED => Self::MethodNotAllowed,
            StatusCode::CONFLICT => Self::Conflict,
            StatusCode::GONE => Self::Gone,
            StatusCode::PAYLOAD_TOO_LARGE => Self::TooLarge,
            StatusCode::UNSUPPORTED_MEDIA_TYPE => Self::UnsupportedMediaType,
            StatusCode::UNPROCESSABLE_ENTITY => Self::Validation,
            StatusCode::TOO_MANY_REQUESTS => Self::RateLimited,
            StatusCode::BAD_GATEWAY | StatusCode::GATEWAY_TIMEOUT => Self::Upstream,
            StatusCode::SERVICE_UNAVAILABLE => Self::Unavailable,
            s if s.is_client_error() => Self::BadRequest,
            _ => Self::Internal,
        }
    }
}

impl Problem {
    pub fn new(kind: ProblemKind) -> Self {
        Self {
            type_: format!("{TYPE_BASE}{}", kind.slug()),
            title: kind.title().to_owned(),
            status: kind.status().as_u16(),
            detail: None,
            instance: None,
            request_id: None,
            errors: None,
        }
    }
}

/// The error type handlers return. Converts into a problem+json response.
#[derive(Debug, Clone)]
pub struct ApiError {
    /// Boxed so `Result<T, ApiError>` stays small.
    pub problem: Box<Problem>,
    /// Extra response headers, e.g. `retry-after`.
    pub headers: Vec<(header::HeaderName, HeaderValue)>,
}

impl ApiError {
    pub fn new(kind: ProblemKind) -> Self {
        Self {
            problem: Box::new(Problem::new(kind)),
            headers: Vec::new(),
        }
    }

    /// `detail` is sent to the client: never put secrets or upstream bodies here.
    pub fn with_detail(mut self, detail: impl Into<String>) -> Self {
        self.problem.detail = Some(detail.into());
        self
    }

    pub fn with_errors(mut self, errors: Vec<FieldError>) -> Self {
        self.problem.errors = Some(errors);
        self
    }

    pub fn with_header(mut self, name: header::HeaderName, value: HeaderValue) -> Self {
        self.headers.push((name, value));
        self
    }

    pub fn bad_request(detail: impl Into<String>) -> Self {
        Self::new(ProblemKind::BadRequest).with_detail(detail)
    }

    /// 400 with one field error per invalid field.
    pub fn invalid_fields(errors: Vec<FieldError>) -> Self {
        Self::new(ProblemKind::BadRequest)
            .with_detail("One or more fields are invalid.")
            .with_errors(errors)
    }

    pub fn unauthorized() -> Self {
        Self::new(ProblemKind::Unauthorized)
    }

    pub fn not_found() -> Self {
        Self::new(ProblemKind::NotFound)
    }

    pub fn feature_off(feature: &str) -> Self {
        Self::new(ProblemKind::FeatureOff).with_detail(format!("The {feature} feature is off."))
    }

    pub fn upstream(detail: impl Into<String>) -> Self {
        Self::new(ProblemKind::Upstream).with_detail(detail)
    }

    pub fn unavailable(detail: impl Into<String>) -> Self {
        Self::new(ProblemKind::Unavailable).with_detail(detail)
    }

    pub fn internal() -> Self {
        Self::new(ProblemKind::Internal)
    }

    pub fn status(&self) -> StatusCode {
        StatusCode::from_u16(self.problem.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR)
    }
}

impl From<ProblemKind> for ApiError {
    fn from(kind: ProblemKind) -> Self {
        Self::new(kind)
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        tracing::error!(%error, "database error");
        match error {
            sqlx::Error::PoolTimedOut | sqlx::Error::Io(_) | sqlx::Error::PoolClosed => {
                Self::unavailable("The database is unavailable.")
            }
            _ => Self::internal(),
        }
    }
}

/// Marker extension: the response body is already a problem document.
#[derive(Debug, Clone)]
pub struct ProblemBody(pub Problem);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let mut response = problem_response(&self.problem);
        for (name, value) in self.headers {
            response.headers_mut().insert(name, value);
        }
        response
    }
}

/// Serializes `problem` with the problem+json content type.
pub fn problem_response(problem: &Problem) -> Response {
    let status = StatusCode::from_u16(problem.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let body = serde_json::to_vec(problem).unwrap_or_default();
    let mut response = (status, body).into_response();
    response
        .headers_mut()
        .insert(header::CONTENT_TYPE, HeaderValue::from_static(PROBLEM_JSON));
    response
        .extensions_mut()
        .insert(ProblemBody(problem.clone()));
    response
}

/// `Json<T>` whose rejections are problem+json instead of axum's plain text.
///
/// Rejection details never echo the body: serde messages can quote input values.
#[derive(Debug, Clone, Copy, Default)]
pub struct ApiJson<T>(pub T);

impl<T, S> FromRequest<S> for ApiJson<T>
where
    Json<T>: FromRequest<S, Rejection = JsonRejection>,
    S: Send + Sync,
{
    type Rejection = ApiError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        match Json::<T>::from_request(req, state).await {
            Ok(Json(value)) => Ok(Self(value)),
            Err(rejection) => Err(json_rejection(&rejection)),
        }
    }
}

/// [`ApiJson`] that also accepts `Content-Type: text/plain` (charset UTF-8 or none), parsed as
/// the same JSON with the same validation.
///
/// `text/plain` is a CORS-safelisted content type, so a browser sends such a request without a
/// preflight. That matters for `fetch(..., {keepalive: true})` on `pagehide`, where a preflight
/// is unreliable. Used only by `github/revoke` and `events`, which carry no credentials.
#[derive(Debug, Clone, Copy, Default)]
pub struct SimpleJson<T>(pub T);

impl<T, S> FromRequest<S> for SimpleJson<T>
where
    Json<T>: FromRequest<S, Rejection = JsonRejection>,
    S: Send + Sync,
{
    type Rejection = ApiError;

    async fn from_request(mut req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let content_type = req
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        if let Some(utf8) = text_plain_is_utf8(content_type) {
            if !utf8 {
                return Err(ApiError::bad_request(
                    "Send text/plain bodies as UTF-8 JSON.",
                ));
            }
            req.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/json"),
            );
        }
        ApiJson::<T>::from_request(req, state)
            .await
            .map(|ApiJson(v)| Self(v))
    }
}

/// `None` when `content_type` is not `text/plain`; otherwise whether its charset is UTF-8
/// (absent counts as UTF-8, the only encoding browsers use for a string body).
fn text_plain_is_utf8(content_type: &str) -> Option<bool> {
    let mut parts = content_type.split(';').map(str::trim);
    if !parts.next()?.eq_ignore_ascii_case("text/plain") {
        return None;
    }
    let charset_ok = parts
        .filter_map(|p| p.split_once('='))
        .filter(|(k, _)| k.trim().eq_ignore_ascii_case("charset"))
        .all(|(_, v)| {
            let v = v.trim().trim_matches('"');
            v.eq_ignore_ascii_case("utf-8") || v.eq_ignore_ascii_case("utf8")
        });
    Some(charset_ok)
}

fn json_rejection(rejection: &JsonRejection) -> ApiError {
    match rejection {
        JsonRejection::MissingJsonContentType(_) => {
            ApiError::bad_request("Send the body as application/json.")
        }
        JsonRejection::JsonSyntaxError(_) => ApiError::bad_request("The body is not valid JSON."),
        JsonRejection::JsonDataError(e) => {
            // serde_path_to_error style: "<path>: <message>". Keep only the path, the message
            // may contain the offending value.
            let text = e.body_text();
            let path = text
                .split_once(": ")
                .and_then(|(_, rest)| rest.split_once(": "))
                .map(|(path, _)| path)
                .filter(|p| p.len() <= 64 && !p.contains(' '));
            let mut err = ApiError::bad_request("The body does not match the schema.");
            // Checked on the whole text: a crafted name containing ": " must not dodge it.
            if text.contains("unknown field") {
                // The name is whatever the client sent: never echo it, not even part of it
                // (T1 F-API-6). The generic pointer is the document root.
                return err.with_errors(vec![FieldError {
                    pointer: String::new(),
                    detail: "unknown field".to_owned(),
                }]);
            }
            let pointer = path.map_or_else(String::new, |p| format!("/{}", p.replace('.', "/")));
            if !pointer.is_empty() && pointer != "/." {
                err = err.with_errors(vec![FieldError {
                    pointer,
                    detail: "invalid value".to_owned(),
                }]);
            }
            err
        }
        JsonRejection::BytesRejection(e) if e.status() == StatusCode::PAYLOAD_TOO_LARGE => {
            ApiError::new(ProblemKind::TooLarge).with_detail("Request bodies are capped at 16 KB.")
        }
        _ => ApiError::bad_request("The body could not be read."),
    }
}
