//! Cross-cutting HTTP layers: request ids, redacting trace spans, CORS, CORP for public
//! resources, problem+json normalization, body limit and per-route rate limits.

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{ConnectInfo, Request};
use axum::http::Method;
use axum::http::header::{self, HeaderName, HeaderValue};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use ipnet::IpNet;
use tower_governor::GovernorError;
use tower_governor::GovernorLayer;
use tower_governor::governor::GovernorConfigBuilder;
use tower_governor::key_extractor::{KeyExtractor, SmartIpKeyExtractor};
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::request_id::{MakeRequestId, RequestId};
use tracing::Span;
use utoipa_axum::router::OpenApiRouter;

use crate::config::{CorsConfig, canonical_ip};
use crate::error::{ApiError, PROBLEM_JSON, Problem, ProblemBody, ProblemKind, problem_response};

pub const X_REQUEST_ID: HeaderName = HeaderName::from_static("x-request-id");

/// Request bodies are capped at 16 KB.
pub const BODY_LIMIT: usize = 16 * 1024;

/// What replaces a sensitive value in logs.
pub const REDACTED: &str = "[redacted]";

// ---------------------------------------------------------------------------------------------
// Request id

/// Generates a UUID v4 request id when the client did not send a usable one.
#[derive(Clone, Copy, Default)]
pub struct MakeRequestUuid;

impl MakeRequestId for MakeRequestUuid {
    fn make_request_id<B>(&mut self, _request: &axum::http::Request<B>) -> Option<RequestId> {
        HeaderValue::from_str(&uuid::Uuid::new_v4().to_string())
            .ok()
            .map(RequestId::new)
    }
}

/// Drops a client `x-request-id` that is too long or has unexpected characters, so the server
/// generates one instead. Echoed ids are therefore always `[A-Za-z0-9._-]{1,64}`.
pub async fn sanitize_request_id(mut req: Request, next: Next) -> Response {
    let valid = req.headers().get(&X_REQUEST_ID).is_none_or(|v| {
        let b = v.as_bytes();
        !b.is_empty()
            && b.len() <= 64
            && b.iter()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(c))
    });
    if !valid {
        req.headers_mut().remove(&X_REQUEST_ID);
    }
    next.run(req).await
}

// ---------------------------------------------------------------------------------------------
// Tracing

/// Span for one request. Logs method, path, the query with sensitive values masked, the request
/// id, and whether an `authorization` header was present (its value is always masked).
pub fn make_span(req: &axum::http::Request<Body>) -> Span {
    let request_id = req
        .headers()
        .get(&X_REQUEST_ID)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let authorization = req
        .headers()
        .contains_key(header::AUTHORIZATION)
        .then_some(REDACTED);
    let query = req.uri().query().map(redact_query);
    tracing::info_span!(
        "request",
        method = %req.method(),
        path = %req.uri().path(),
        query = query.as_deref(),
        request_id,
        authorization,
    )
}

/// True for field names whose values must never be logged: anything naming a token, code,
/// secret, verifier or password.
pub fn is_sensitive_name(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    [
        "token",
        "code",
        "secret",
        "verifier",
        "password",
        "authorization",
    ]
    .iter()
    .any(|needle| name.contains(needle))
}

/// Masks the values of sensitive query parameters: `code=abc&x=1` → `code=[redacted]&x=1`.
pub fn redact_query(query: &str) -> String {
    query
        .split('&')
        .map(|pair| match pair.split_once('=') {
            Some((k, _)) if is_sensitive_name(k) => format!("{k}={REDACTED}"),
            Some((k, v)) => format!("{k}={v}"),
            None => pair.to_owned(),
        })
        .collect::<Vec<_>>()
        .join("&")
}

// ---------------------------------------------------------------------------------------------
// CORS

/// CORS per the contract: exact or anchored-pattern origins, GET/POST/DELETE, two request
/// headers, two exposed headers, 10-minute preflight cache, never credentials.
pub fn cors_layer(cors: Arc<CorsConfig>) -> CorsLayer {
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(move |origin, _parts| {
            origin.to_str().is_ok_and(|o| cors.allows(o))
        }))
        .allow_methods([Method::GET, Method::POST, Method::DELETE])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION])
        .expose_headers([header::RETRY_AFTER, X_REQUEST_ID])
        .max_age(Duration::from_secs(600))
        .allow_credentials(false)
}

// ---------------------------------------------------------------------------------------------
// Public resources

/// True for paths served as public, embeddable resources: `/s/{id}`, `*.svg`, `*.png`.
pub fn is_public_resource(path: &str) -> bool {
    path.starts_with("/s/") || path.ends_with(".svg") || path.ends_with(".png")
}

/// Adds `Cross-Origin-Resource-Policy: cross-origin` to public resources (see
/// [`is_public_resource`]). Applied app-wide, so card routes (B6a) get it without opting in.
pub async fn cross_origin_resource_policy(req: Request, next: Next) -> Response {
    let public = is_public_resource(req.uri().path());
    let mut response = next.run(req).await;
    if public {
        response.headers_mut().insert(
            HeaderName::from_static("cross-origin-resource-policy"),
            HeaderValue::from_static("cross-origin"),
        );
    }
    response
}

// ---------------------------------------------------------------------------------------------
// Problem details

/// Makes every error a problem+json document with `instance` and `request_id` filled in.
///
/// Errors from handlers ([`ApiError`]) are re-serialized with those two fields; bare errors from
/// layers or the router (404 unknown route, 405, 413, 429) become a generic problem for their
/// status. Error responses with another explicit content type (e.g. B6a's HTML 410 page) are
/// left alone.
pub async fn problem_details(req: Request, next: Next) -> Response {
    let instance = req.uri().path().to_owned();
    let request_id = req
        .headers()
        .get(&X_REQUEST_ID)
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned);
    let response = next.run(req).await;
    let status = response.status();
    if !(status.is_client_error() || status.is_server_error()) {
        return response;
    }

    let existing = response.extensions().get::<ProblemBody>().cloned();
    let content_type = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let generic = content_type.is_empty() || content_type.starts_with("text/plain");
    if existing.is_none() && !generic && !content_type.starts_with(PROBLEM_JSON) {
        return response;
    }

    let mut problem = match existing {
        Some(ProblemBody(p)) => p,
        None => Problem::new(ProblemKind::from_status(status)),
    };
    problem.status = status.as_u16();
    problem.instance = Some(instance);
    problem.request_id = request_id;

    let (mut parts, _) = response.into_parts();
    let rebuilt = problem_response(&problem);
    parts.headers.remove(header::CONTENT_LENGTH);
    parts
        .headers
        .insert(header::CONTENT_TYPE, HeaderValue::from_static(PROBLEM_JSON));
    parts.extensions.insert(ProblemBody(problem));
    let (_, body) = rebuilt.into_parts();
    Response::from_parts(parts, body)
}

// ---------------------------------------------------------------------------------------------
// Rate limiting

/// Rate-limit key: the client IP.
///
/// Forwarded headers are trusted only when the TCP peer is in `TRUSTED_PROXIES`; then the client
/// is the right-most `x-forwarded-for` hop that is not itself a trusted proxy, falling back to
/// [`SmartIpKeyExtractor`] (`x-real-ip`, `forwarded`) and finally the peer. Any other peer is
/// keyed by its own address, so a spoofed header changes nothing.
#[derive(Clone, Debug)]
pub struct ClientIpKeyExtractor {
    trusted: Arc<[IpNet]>,
}

impl ClientIpKeyExtractor {
    pub fn new(trusted: Arc<[IpNet]>) -> Self {
        Self { trusted }
    }

    fn is_trusted(&self, ip: IpAddr) -> bool {
        let ip = canonical_ip(ip);
        self.trusted.iter().any(|n| n.contains(&ip))
    }
}

/// The TCP peer address. Requests built in tests carry no `ConnectInfo`; they share one bucket.
pub fn peer_ip<T>(req: &axum::http::Request<T>) -> IpAddr {
    req.extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map_or(IpAddr::V4(Ipv4Addr::UNSPECIFIED), |ci| {
            canonical_ip(ci.0.ip())
        })
}

impl KeyExtractor for ClientIpKeyExtractor {
    type Key = IpAddr;

    fn extract<T>(&self, req: &axum::http::Request<T>) -> Result<Self::Key, GovernorError> {
        let peer = peer_ip(req);
        if !self.is_trusted(peer) {
            return Ok(peer);
        }
        let from_xff = req
            .headers()
            .get_all("x-forwarded-for")
            .iter()
            .filter_map(|v| v.to_str().ok())
            .flat_map(|v| v.split(','))
            .filter_map(|s| s.trim().parse::<IpAddr>().ok())
            .map(canonical_ip)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .find(|ip| !self.is_trusted(*ip));
        if let Some(ip) = from_xff {
            return Ok(ip);
        }
        if !req.headers().contains_key("x-forwarded-for")
            && let Ok(ip) = SmartIpKeyExtractor.extract(req)
        {
            return Ok(canonical_ip(ip));
        }
        Ok(peer)
    }
}

/// Applies a per-client-IP rate limit to every route currently in `router`: `burst` requests,
/// one refilled every `period` (the contract's `x-rate-limit` with `period = 1 / per_second`).
/// Over the limit: 429 problem with `Retry-After` in whole seconds (at least 1).
///
/// Give each operation its own bucket by calling this on a router holding only that route.
pub fn rate_limited<S: Clone + Send + Sync + 'static>(
    router: OpenApiRouter<S>,
    burst: u32,
    period: Duration,
    trusted: &[IpNet],
) -> OpenApiRouter<S> {
    let config = GovernorConfigBuilder::default()
        .key_extractor(ClientIpKeyExtractor::new(Arc::from(trusted)))
        .period(period)
        .burst_size(burst)
        .finish()
        .expect("burst and period are non-zero");
    let limiter = config.limiter().clone();
    if let Ok(handle) = tokio::runtime::Handle::try_current() {
        // Forget idle keys so the map does not grow with every IP ever seen.
        handle.spawn(async move {
            let mut tick = tokio::time::interval(Duration::from_secs(60));
            loop {
                tick.tick().await;
                limiter.retain_recent();
                limiter.shrink_to_fit();
            }
        });
    }
    router.route_layer(GovernorLayer::new(config).error_handler(rate_limit_response))
}

fn rate_limit_response(error: GovernorError) -> Response {
    match error {
        GovernorError::TooManyRequests { wait_time, .. } => {
            let retry_after = wait_time.max(1);
            ApiError::new(ProblemKind::RateLimited)
                .with_detail(format!("Retry in {retry_after} s."))
                .with_header(header::RETRY_AFTER, HeaderValue::from(retry_after))
                .into_response()
        }
        GovernorError::UnableToExtractKey | GovernorError::Other { .. } => {
            ApiError::internal().into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_redaction_masks_sensitive_names() {
        assert_eq!(
            redact_query("code=abc&state=s&access_token=t&x=1&client_secret=z&flag"),
            "code=[redacted]&state=s&access_token=[redacted]&x=1&client_secret=[redacted]&flag"
        );
        assert!(is_sensitive_name("Code_Verifier"));
        assert!(is_sensitive_name("token"));
        assert!(!is_sensitive_name("persona"));
    }

    #[test]
    fn public_resources() {
        assert!(is_public_resource("/s/abcdefghij"));
        assert!(is_public_resource("/v1/cards/abc/readme.svg"));
        assert!(is_public_resource("/v1/cards/abc/og.png"));
        assert!(!is_public_resource("/v1/meta"));
        assert!(!is_public_resource("/session"));
    }

    fn req(peer: &str, xff: Option<&str>) -> axum::http::Request<()> {
        let mut r = axum::http::Request::new(());
        r.extensions_mut()
            .insert(ConnectInfo(SocketAddr::new(peer.parse().unwrap(), 1234)));
        if let Some(xff) = xff {
            r.headers_mut()
                .insert("x-forwarded-for", xff.parse().unwrap());
        }
        r
    }

    #[test]
    fn forwarded_headers_only_trusted_from_proxies() {
        let k = ClientIpKeyExtractor::new(Arc::from(vec!["10.0.0.0/8".parse::<IpNet>().unwrap()]));
        let ip = |s: &str| s.parse::<IpAddr>().unwrap();
        // Untrusted peer: header ignored.
        assert_eq!(
            k.extract(&req("203.0.113.9", Some("1.2.3.4"))).unwrap(),
            ip("203.0.113.9")
        );
        // Trusted proxy: right-most untrusted hop wins, spoofed left entries ignored.
        assert_eq!(
            k.extract(&req("10.0.0.2", Some("6.6.6.6, 198.51.100.7, 10.0.0.5")))
                .unwrap(),
            ip("198.51.100.7")
        );
        // Trusted proxy without header: the proxy itself.
        assert_eq!(k.extract(&req("10.0.0.2", None)).unwrap(), ip("10.0.0.2"));
        // IPv4-mapped peer counts as trusted.
        assert_eq!(
            k.extract(&req("::ffff:10.0.0.2", Some("198.51.100.7")))
                .unwrap(),
            ip("198.51.100.7")
        );
    }
}
