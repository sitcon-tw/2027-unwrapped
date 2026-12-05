//! Runtime configuration, read from environment variables and validated at startup.
//!
//! Every problem found is collected so a misconfigured deploy reports all of them at once.
//! Secrets are wrapped in [`Secret`], whose `Debug` never prints the value.

use std::fmt;
use std::net::IpAddr;
use std::str::FromStr;

use ipnet::IpNet;
use reqwest::Url;
use sha2::{Digest, Sha256};
use time::OffsetDateTime;
use time::macros::datetime;

/// When twins, groups and questions are purged: 2027-03-13 23:59:59 Asia/Taipei.
pub const DEFAULT_PURGE_AFTER: OffsetDateTime = datetime!(2027-03-13 23:59:59 +08:00);

/// Minimum length of `HMAC_SECRET` in bytes.
pub const MIN_HMAC_SECRET_LEN: usize = 32;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppEnv {
    Dev,
    Production,
}

/// A string that never shows up in `Debug` or `Display` output.
#[derive(Clone, PartialEq, Eq)]
pub struct Secret(String);

impl Secret {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("[redacted]")
    }
}

/// Feature flags reported by `/v1/meta`. A disabled feature answers 404 `feature-off`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Features {
    pub cards: bool,
    pub twins: bool,
    pub groups: bool,
    pub questions: bool,
    pub github: bool,
}

impl Features {
    pub const ALL: Self = Self {
        cards: true,
        twins: true,
        groups: true,
        questions: true,
        github: true,
    };
    pub const NONE: Self = Self {
        cards: false,
        twins: false,
        groups: false,
        questions: false,
        github: false,
    };
}

#[derive(Debug, Clone)]
pub struct GithubConfig {
    pub client_id: String,
    pub client_secret: Secret,
}

/// Suffixes under which anyone can publish a site or register a domain. They may never be
/// listed in `CORS_PATTERN_SUFFIXES` (a typo guard on top of the allowlist; D3-9). Hard-coded
/// on purpose: no public-suffix-list dependency.
pub const MULTI_TENANT_SUFFIXES: &[&str] = &[
    "com.tw",
    "org.tw",
    "net.tw",
    "edu.tw",
    "gov.tw",
    "idv.tw",
    "co.uk",
    "org.uk",
    "ac.uk",
    "co.jp",
    "com.cn",
    "com.hk",
    "gitlab.io",
    "azurewebsites.net",
    "appspot.com",
    "surge.sh",
    "r2.dev",
    "deno.dev",
    "up.railway.app",
    "pages.dev",
    "github.io",
    "vercel.app",
    "netlify.app",
    "workers.dev",
    "herokuapp.com",
    "fly.dev",
    "onrender.com",
    "web.app",
    "firebaseapp.com",
    "azurestaticapps.net",
    "cloudfront.net",
    "amplifyapp.com",
    "glitch.me",
    "repl.co",
    "ngrok.io",
    "ngrok-free.app",
    "trycloudflare.com",
];

/// One entry of `CORS_ALLOWED_ORIGIN_PATTERNS`.
///
/// Syntax: an origin whose host may contain `*`. A `*` matches one or more of `[a-z0-9-]`
/// inside a single DNS label, never a dot, colon or slash. The match is anchored at both ends,
/// and the literal part after the last `*` must name at least a registrable domain
/// (`*.sitcon.org` is fine, `https://*` and `https://*.org` are refused).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OriginPattern {
    raw: String,
    parts: Vec<String>,
}

impl OriginPattern {
    pub fn parse(raw: &str) -> Result<Self, String> {
        let (scheme, rest) = raw
            .split_once("://")
            .ok_or_else(|| format!("origin pattern {raw:?} has no scheme"))?;
        if scheme != "http" && scheme != "https" {
            return Err(format!("origin pattern {raw:?} must use http or https"));
        }
        if !rest.contains('*') {
            return Err(format!(
                "origin pattern {raw:?} has no `*`; put exact origins in CORS_ALLOWED_ORIGINS"
            ));
        }
        let (host, port) = match rest.rsplit_once(':') {
            Some((h, p)) => (h, Some(p)),
            None => (rest, None),
        };
        if let Some(port) = port
            && (port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()))
        {
            return Err(format!("origin pattern {raw:?} has an invalid port"));
        }
        let host_ok = !host.is_empty()
            && host
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"-.*".contains(&b))
            && !host.contains("**")
            && !host.starts_with('.')
            && !host.ends_with('.')
            && !host.contains("..");
        if !host_ok {
            return Err(format!(
                "origin pattern {raw:?} must be scheme://host[:port] in lowercase, without a path"
            ));
        }
        let suffix = &host[host.rfind('*').map_or(0, |i| i + 1)..];
        if suffix.matches('.').count() < 2 {
            return Err(format!(
                "origin pattern {raw:?} is too broad; the part after the last `*` must be like .example.org"
            ));
        }
        Ok(Self {
            raw: raw.to_owned(),
            parts: raw.split('*').map(str::to_owned).collect(),
        })
    }

    pub fn as_str(&self) -> &str {
        &self.raw
    }

    /// The domain after the last `*.` (port dropped), e.g. `sitcon.org` for
    /// `https://pr-*.sitcon.org:8443`; `None` when the last `*` is not followed by a dot.
    pub fn suffix(&self) -> Option<&str> {
        let after = &self.raw[self.raw.rfind('*')? + 1..];
        let host = after.split(':').next().unwrap_or(after);
        host.strip_prefix('.')
    }

    pub fn matches(&self, origin: &str) -> bool {
        let Some((first, rest)) = self.parts.split_first() else {
            return false;
        };
        let Some(mut remaining) = origin.strip_prefix(first.as_str()) else {
            return false;
        };
        for (i, literal) in rest.iter().enumerate() {
            let last = i + 1 == rest.len();
            // The wildcard consumes 1+ label characters, then `literal` must follow.
            let wild_len = remaining
                .bytes()
                .take_while(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'-')
                .count();
            let found = (1..=wild_len).find(|&n| {
                let after = &remaining[n..];
                if last {
                    after == literal
                } else {
                    after.starts_with(literal.as_str())
                }
            });
            match found {
                Some(n) => remaining = &remaining[n + literal.len()..],
                None => return false,
            }
        }
        remaining.is_empty()
    }
}

/// Origin allow-list for CORS.
#[derive(Debug, Clone, Default)]
pub struct CorsConfig {
    /// Exact origins, normalized to `scheme://host[:port]` (default ports dropped).
    pub origins: Vec<String>,
    pub patterns: Vec<OriginPattern>,
    /// `*` in dev: any origin is echoed. Never true in production.
    pub allow_any: bool,
}

impl CorsConfig {
    pub fn allows(&self, origin: &str) -> bool {
        self.allow_any
            || self.origins.iter().any(|o| o == origin)
            || self.patterns.iter().any(|p| p.matches(origin))
    }
}

#[derive(Debug, Clone)]
pub struct Config {
    pub app_env: AppEnv,
    pub database_url: Secret,
    pub cors: CorsConfig,
    /// `None` when `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are unset; github is then off.
    pub github: Option<GithubConfig>,
    /// `GITHUB_LOOKUP_TOKEN`: a token with no scopes, used only to read public data for
    /// `GET /v1/github/users/{login}/snapshot`. `None` turns the lookup off (503).
    pub github_lookup_token: Option<Secret>,
    /// `https://github.com`; tests point it at a mock server.
    pub github_oauth_base: Url,
    /// `https://api.github.com`; tests point it at a mock server.
    pub github_api_base: Url,
    /// SHA-256 of the moderator token. `None` disables the admin endpoints.
    pub admin_token_hash: Option<[u8; 32]>,
    pub hmac_secret: Secret,
    pub public_base_url: Url,
    pub frontend_url: Url,
    pub trusted_proxies: Vec<IpNet>,
    pub features: Features,
    pub purge_after: OffsetDateTime,
    /// `QUESTIONS_PENDING_MAX`: submissions are refused (429) while this many questions wait
    /// for moderation, whoever sent them. The last line of defence (D3-2).
    pub questions_pending_max: i64,
    /// `QUESTIONS_PENDING_PER_SOURCE`: pending questions one source (daily-salted client
    /// key, see `questions::source`) may have before its submissions get 429 (D3-2).
    pub questions_pending_per_source: i64,
    /// `SSE_MAX_STREAMS`: concurrent `/questions/stream` connections per instance (D3-4).
    pub sse_max_streams: usize,
    /// `SSE_MAX_STREAMS_PER_SOURCE`: concurrent streams per client key (D3-4).
    pub sse_max_streams_per_source: usize,
    /// `SSE_MAX_LIFETIME_SECS`: a stream ends after this long; EventSource reconnects (D3-4).
    pub sse_max_lifetime: std::time::Duration,
    /// `EVENTS_MAX_ROWS_PER_DAY`: distinct (name, card) counters per day; beyond it new
    /// combinations are dropped with 204 (D3-7).
    pub events_max_rows_per_day: i64,
}

/// Default `QUESTIONS_PENDING_MAX`.
pub const DEFAULT_QUESTIONS_PENDING_MAX: i64 = 2000;
/// Default `QUESTIONS_PENDING_PER_SOURCE`.
pub const DEFAULT_QUESTIONS_PENDING_PER_SOURCE: i64 = 40;
/// Default `SSE_MAX_STREAMS`.
pub const DEFAULT_SSE_MAX_STREAMS: usize = 1000;
/// Default `SSE_MAX_STREAMS_PER_SOURCE` (one venue NAT address can hold several walls).
pub const DEFAULT_SSE_MAX_STREAMS_PER_SOURCE: usize = 20;
/// Default `SSE_MAX_LIFETIME_SECS`: 30 minutes.
pub const DEFAULT_SSE_MAX_LIFETIME: std::time::Duration = std::time::Duration::from_secs(30 * 60);
/// Default `EVENTS_MAX_ROWS_PER_DAY`.
pub const DEFAULT_EVENTS_MAX_ROWS_PER_DAY: i64 = 2000;

/// Reads an optional integer variable in `range`, recording an error otherwise.
fn int_var(
    value: Option<String>,
    name: &str,
    default: i64,
    range: std::ops::RangeInclusive<i64>,
    errors: &mut Vec<String>,
) -> i64 {
    match value {
        None => default,
        Some(v) => match v.parse::<i64>() {
            Ok(n) if range.contains(&n) => n,
            _ => {
                errors.push(format!(
                    "{name} must be an integer from {} to {}",
                    range.start(),
                    range.end()
                ));
                default
            }
        },
    }
}

/// Every problem found while reading the environment.
#[derive(Debug, thiserror::Error)]
#[error("invalid configuration:\n  - {}", .0.join("\n  - "))]
pub struct ConfigError(pub Vec<String>);

impl Config {
    /// Reads the process environment.
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(|key| std::env::var(key).ok())
    }

    /// Reads configuration through `lookup` (the environment, or a map in tests).
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let mut errors = Vec::new();
        let get = |key: &str| {
            lookup(key)
                .map(|v| v.trim().to_owned())
                .filter(|v| !v.is_empty())
        };

        let app_env = match get("APP_ENV").as_deref() {
            Some("dev") => AppEnv::Dev,
            Some("production") => AppEnv::Production,
            None => {
                errors.push("APP_ENV is required (dev or production)".to_owned());
                AppEnv::Production
            }
            Some(other) => {
                errors.push(format!("APP_ENV must be dev or production, got {other:?}"));
                AppEnv::Production
            }
        };
        let production = app_env == AppEnv::Production;

        let database_url = match get("DATABASE_URL") {
            Some(url) if url.starts_with("postgres://") || url.starts_with("postgresql://") => {
                Secret::new(url)
            }
            Some(_) => {
                errors.push("DATABASE_URL must be a postgres:// URL".to_owned());
                Secret::new("")
            }
            None => {
                errors.push("DATABASE_URL is required".to_owned());
                Secret::new("")
            }
        };

        let cors = parse_cors(
            get("CORS_ALLOWED_ORIGINS").as_deref(),
            get("CORS_ALLOWED_ORIGIN_PATTERNS").as_deref(),
            get("CORS_PATTERN_SUFFIXES").as_deref(),
            production,
            &mut errors,
        );

        let github = match (get("GITHUB_CLIENT_ID"), get("GITHUB_CLIENT_SECRET")) {
            (Some(client_id), Some(secret)) => Some(GithubConfig {
                client_id,
                client_secret: Secret::new(secret),
            }),
            (None, None) => None,
            _ => {
                errors.push(
                    "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set together".to_owned(),
                );
                None
            }
        };

        let github_lookup_token = get("GITHUB_LOOKUP_TOKEN").and_then(|t| {
            if t.len() <= 255 && t.bytes().all(|b| b.is_ascii_graphic()) {
                Some(Secret::new(t))
            } else {
                errors.push(
                    "GITHUB_LOOKUP_TOKEN must be a GitHub token (at most 255 printable ASCII \
                     characters, no spaces)"
                        .to_owned(),
                );
                None
            }
        });

        let admin_token_hash = match get("ADMIN_TOKEN_HASH") {
            Some(hex) => match decode_hex32(&hex) {
                Some(hash) => Some(hash),
                None => {
                    errors.push(
                        "ADMIN_TOKEN_HASH must be the hex SHA-256 of the admin token (64 hex chars)"
                            .to_owned(),
                    );
                    None
                }
            },
            None => None,
        };

        let hmac_secret = match get("HMAC_SECRET") {
            Some(s) if s.len() >= MIN_HMAC_SECRET_LEN => Secret::new(s),
            Some(_) => {
                errors.push(format!(
                    "HMAC_SECRET must be at least {MIN_HMAC_SECRET_LEN} bytes"
                ));
                Secret::new("")
            }
            None => {
                errors.push("HMAC_SECRET is required".to_owned());
                Secret::new("")
            }
        };

        let public_base_url = parse_base_url(
            "PUBLIC_BASE_URL",
            get("PUBLIC_BASE_URL"),
            production,
            &mut errors,
        );
        let frontend_url =
            parse_base_url("FRONTEND_URL", get("FRONTEND_URL"), production, &mut errors);

        // Production must say which proxies it sits behind, or `none` for direct exposure:
        // forgetting it behind a proxy would put every client in one rate-limit bucket.
        let trusted_raw = get("TRUSTED_PROXIES");
        let mut trusted_proxies = Vec::new();
        match trusted_raw.as_deref() {
            None if production => errors.push(
                "TRUSTED_PROXIES is required in production: the reverse proxy's IPs or CIDRs, \
                 or `none` when clients connect directly"
                    .to_owned(),
            ),
            Some(v)
                if v.split(',').any(|e| e.trim().eq_ignore_ascii_case("none"))
                    && !v.trim().eq_ignore_ascii_case("none") =>
            {
                errors.push(
                    "TRUSTED_PROXIES is either `none` or a list of IPs/CIDRs, not both".to_owned(),
                );
            }
            _ => {}
        }
        for entry in trusted_raw
            .iter()
            .filter(|v| !v.trim().eq_ignore_ascii_case("none"))
            .flat_map(|s| s.split(','))
        {
            let entry = entry.trim();
            if entry.is_empty() || entry.eq_ignore_ascii_case("none") {
                continue;
            }
            let parsed =
                IpNet::from_str(entry).or_else(|_| IpAddr::from_str(entry).map(IpNet::from));
            match parsed {
                Ok(net) => trusted_proxies.push(net),
                Err(_) => errors.push(format!(
                    "TRUSTED_PROXIES entry {entry:?} is not an IP address or CIDR range"
                )),
            }
        }

        let mut features = match get("FEATURES") {
            None => Features::ALL,
            Some(list) => {
                let mut f = Features::NONE;
                for name in list.split(',').map(str::trim).filter(|s| !s.is_empty()) {
                    match name {
                        "cards" => f.cards = true,
                        "twins" => f.twins = true,
                        "groups" => f.groups = true,
                        "questions" => f.questions = true,
                        "github" => f.github = true,
                        other => errors.push(format!(
                            "FEATURES has unknown feature {other:?} (cards, twins, groups, questions, github)"
                        )),
                    }
                }
                f
            }
        };
        if github.is_none() {
            if production && features.github && get("FEATURES").is_some() {
                errors.push(
                    "FEATURES lists github but GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are unset"
                        .to_owned(),
                );
            }
            features.github = false;
        }
        if production && features.questions && admin_token_hash.is_none() {
            errors.push(
                "ADMIN_TOKEN_HASH is required in production while questions is on".to_owned(),
            );
        }

        let questions_pending_max = int_var(
            get("QUESTIONS_PENDING_MAX"),
            "QUESTIONS_PENDING_MAX",
            DEFAULT_QUESTIONS_PENDING_MAX,
            1..=1_000_000,
            &mut errors,
        );
        let questions_pending_per_source = int_var(
            get("QUESTIONS_PENDING_PER_SOURCE"),
            "QUESTIONS_PENDING_PER_SOURCE",
            DEFAULT_QUESTIONS_PENDING_PER_SOURCE,
            1..=1_000_000,
            &mut errors,
        );
        let as_usize = |n: i64| usize::try_from(n).unwrap_or(1);
        let sse_max_streams = as_usize(int_var(
            get("SSE_MAX_STREAMS"),
            "SSE_MAX_STREAMS",
            DEFAULT_SSE_MAX_STREAMS as i64,
            1..=1_000_000,
            &mut errors,
        ));
        let sse_max_streams_per_source = as_usize(int_var(
            get("SSE_MAX_STREAMS_PER_SOURCE"),
            "SSE_MAX_STREAMS_PER_SOURCE",
            DEFAULT_SSE_MAX_STREAMS_PER_SOURCE as i64,
            1..=1_000_000,
            &mut errors,
        ));
        let sse_max_lifetime = std::time::Duration::from_secs(
            u64::try_from(int_var(
                get("SSE_MAX_LIFETIME_SECS"),
                "SSE_MAX_LIFETIME_SECS",
                DEFAULT_SSE_MAX_LIFETIME.as_secs() as i64,
                30..=86_400,
                &mut errors,
            ))
            .unwrap_or(1800),
        );
        let events_max_rows_per_day = int_var(
            get("EVENTS_MAX_ROWS_PER_DAY"),
            "EVENTS_MAX_ROWS_PER_DAY",
            DEFAULT_EVENTS_MAX_ROWS_PER_DAY,
            1..=1_000_000,
            &mut errors,
        );

        let (Some(public_base_url), Some(frontend_url)) = (public_base_url, frontend_url) else {
            return Err(ConfigError(errors));
        };
        if !errors.is_empty() {
            return Err(ConfigError(errors));
        }
        Ok(Self {
            app_env,
            database_url,
            cors,
            github,
            github_lookup_token,
            github_oauth_base: default_github_oauth_base(),
            github_api_base: default_github_api_base(),
            admin_token_hash,
            hmac_secret,
            public_base_url,
            frontend_url,
            trusted_proxies,
            features,
            purge_after: DEFAULT_PURGE_AFTER,
            questions_pending_max,
            questions_pending_per_source,
            sse_max_streams,
            sse_max_streams_per_source,
            sse_max_lifetime,
            events_max_rows_per_day,
        })
    }

    /// A valid dev configuration for tests: no GitHub, no database, localhost origins.
    pub fn for_tests() -> Self {
        Self {
            app_env: AppEnv::Dev,
            database_url: Secret::new("postgres://unused:unused@localhost:1/unused"),
            cors: CorsConfig {
                origins: vec!["http://localhost:5173".to_owned()],
                patterns: Vec::new(),
                allow_any: false,
            },
            github: None,
            github_lookup_token: None,
            github_oauth_base: default_github_oauth_base(),
            github_api_base: default_github_api_base(),
            admin_token_hash: None,
            hmac_secret: Secret::new("test-only-hmac-secret-0123456789abcdef"),
            public_base_url: Url::parse("http://localhost:8080").expect("static url"),
            frontend_url: Url::parse("http://localhost:5173").expect("static url"),
            trusted_proxies: Vec::new(),
            features: Features {
                github: false,
                ..Features::ALL
            },
            purge_after: DEFAULT_PURGE_AFTER,
            questions_pending_max: DEFAULT_QUESTIONS_PENDING_MAX,
            questions_pending_per_source: DEFAULT_QUESTIONS_PENDING_PER_SOURCE,
            sse_max_streams: DEFAULT_SSE_MAX_STREAMS,
            sse_max_streams_per_source: DEFAULT_SSE_MAX_STREAMS_PER_SOURCE,
            sse_max_lifetime: DEFAULT_SSE_MAX_LIFETIME,
            events_max_rows_per_day: DEFAULT_EVENTS_MAX_ROWS_PER_DAY,
        }
    }

    /// Constant-time check of a presented admin token against `ADMIN_TOKEN_HASH`.
    pub fn admin_token_matches(&self, presented: &str) -> bool {
        let Some(expected) = &self.admin_token_hash else {
            return false;
        };
        let actual: [u8; 32] = Sha256::digest(presented.as_bytes()).into();
        crate::core::delete_token::ct_eq(&actual, expected)
    }

    pub fn is_trusted_proxy(&self, ip: IpAddr) -> bool {
        let ip = canonical_ip(ip);
        self.trusted_proxies.iter().any(|net| net.contains(&ip))
    }
}

fn default_github_oauth_base() -> Url {
    Url::parse("https://github.com").expect("static url")
}

fn default_github_api_base() -> Url {
    Url::parse("https://api.github.com").expect("static url")
}

/// Maps IPv4-mapped IPv6 addresses (`::ffff:10.0.0.1`) to plain IPv4.
pub fn canonical_ip(ip: IpAddr) -> IpAddr {
    match ip {
        IpAddr::V6(v6) => v6.to_ipv4_mapped().map_or(ip, IpAddr::V4),
        v4 => v4,
    }
}

/// Validates `CORS_PATTERN_SUFFIXES`: lowercase domains of at least two labels that are not
/// a shared hosting or registry suffix.
fn parse_pattern_suffixes(raw: Option<&str>, errors: &mut Vec<String>) -> Vec<String> {
    let mut out = Vec::new();
    for entry in raw
        .iter()
        .flat_map(|s| s.split(','))
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let entry = entry.trim_start_matches("*.").trim_start_matches('.');
        let labels_ok = entry.split('.').count() >= 2
            && entry.split('.').all(|l| {
                !l.is_empty()
                    && l.bytes()
                        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
            });
        if !labels_ok {
            errors.push(format!(
                "CORS_PATTERN_SUFFIXES entry {entry:?} must be a lowercase domain like sitcon.org"
            ));
        } else if MULTI_TENANT_SUFFIXES.contains(&entry) {
            errors.push(format!(
                "CORS_PATTERN_SUFFIXES entry {entry:?} is a shared suffix anyone can publish \
                 under; list your own domain instead"
            ));
        } else {
            out.push(entry.to_owned());
        }
    }
    out
}

fn parse_cors(
    origins: Option<&str>,
    patterns: Option<&str>,
    pattern_suffixes: Option<&str>,
    production: bool,
    errors: &mut Vec<String>,
) -> CorsConfig {
    let suffixes = parse_pattern_suffixes(pattern_suffixes, errors);
    let mut cors = CorsConfig::default();
    let Some(origins) = origins else {
        errors.push("CORS_ALLOWED_ORIGINS is required".to_owned());
        return cors;
    };
    for raw in origins.split(',').map(str::trim).filter(|s| !s.is_empty()) {
        if raw == "*" {
            if production {
                errors.push("CORS_ALLOWED_ORIGINS must not contain `*` in production".to_owned());
            } else {
                cors.allow_any = true;
            }
            continue;
        }
        match normalize_origin(raw) {
            Ok(origin) => cors.origins.push(origin),
            Err(e) => errors.push(e),
        }
    }
    for raw in patterns
        .iter()
        .flat_map(|s| s.split(','))
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if raw == "*" {
            errors.push("CORS_ALLOWED_ORIGIN_PATTERNS must not be `*`".to_owned());
            continue;
        }
        // D3-9: a wildcard is accepted only right under a domain the operator listed.
        match OriginPattern::parse(raw) {
            Ok(p) if p.suffix().is_some_and(|s| suffixes.iter().any(|x| x == s)) => {
                cors.patterns.push(p);
            }
            Ok(_) if suffixes.is_empty() => errors.push(format!(
                "origin pattern {raw:?} needs CORS_PATTERN_SUFFIXES: list the domain right after \
                 its `*.` (for example sitcon.org) to allow wildcards under it"
            )),
            Ok(p) => errors.push(format!(
                "origin pattern {raw:?} is not allowed: {:?} after `*.` is not in \
                 CORS_PATTERN_SUFFIXES",
                p.suffix().unwrap_or("")
            )),
            Err(e) => errors.push(e),
        }
    }
    if cors.origins.is_empty() && cors.patterns.is_empty() && !cors.allow_any {
        errors.push("CORS_ALLOWED_ORIGINS lists no origin".to_owned());
    }
    cors
}

/// Validates an exact origin and returns it in the form browsers send in `Origin`.
pub fn normalize_origin(raw: &str) -> Result<String, String> {
    let bad = || format!("CORS origin {raw:?} must be exactly scheme://host[:port]");
    if raw.contains('*') || raw.ends_with('/') {
        return Err(bad());
    }
    let url = Url::parse(raw).map_err(|_| bad())?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(bad());
    }
    let origin = url.origin().ascii_serialization();
    if origin != raw {
        return Err(format!(
            "CORS origin {raw:?} is not in canonical form; use {origin:?}"
        ));
    }
    Ok(origin)
}

fn parse_base_url(
    name: &str,
    value: Option<String>,
    production: bool,
    errors: &mut Vec<String>,
) -> Option<Url> {
    let Some(value) = value else {
        errors.push(format!("{name} is required"));
        return None;
    };
    match Url::parse(&value) {
        Ok(url) if url.scheme() == "https" || (!production && url.scheme() == "http") => {
            if url.host_str().is_none() || url.query().is_some() || url.fragment().is_some() {
                errors.push(format!(
                    "{name} must be an absolute URL without query or fragment"
                ));
                return None;
            }
            Some(url)
        }
        Ok(_) if production => {
            errors.push(format!("{name} must use https in production"));
            None
        }
        _ => {
            errors.push(format!("{name} must be an absolute http(s) URL"));
            None
        }
    }
}

fn decode_hex32(hex: &str) -> Option<[u8; 32]> {
    if hex.len() != 64 {
        return None;
    }
    let mut out = [0u8; 32];
    for (i, chunk) in hex.as_bytes().chunks(2).enumerate() {
        let s = std::str::from_utf8(chunk).ok()?;
        out[i] = u8::from_str_radix(s, 16).ok()?;
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn env(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
            .collect();
        move |k| map.get(k).cloned()
    }

    const PROD: &[(&str, &str)] = &[
        ("APP_ENV", "production"),
        ("DATABASE_URL", "postgres://u:p@db:5432/unwrapped"),
        (
            "CORS_ALLOWED_ORIGINS",
            "https://sitcon.org,https://unwrapped.sitcon.org",
        ),
        ("GITHUB_CLIENT_ID", "Iv1.abc"),
        ("GITHUB_CLIENT_SECRET", "shh"),
        (
            "ADMIN_TOKEN_HASH",
            "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
        ),
        ("HMAC_SECRET", "0123456789abcdef0123456789abcdef"),
        ("PUBLIC_BASE_URL", "https://unwrapped-api.sitcon.org"),
        ("FRONTEND_URL", "https://sitcon.org/2027/unwrapped/"),
        ("TRUSTED_PROXIES", "10.0.0.0/8, 192.168.1.1"),
    ];

    fn with(overrides: &[(&'static str, &'static str)]) -> Vec<(&'static str, &'static str)> {
        let mut v: Vec<_> = PROD
            .iter()
            .filter(|(k, _)| !overrides.iter().any(|(ok, _)| ok == k))
            .copied()
            .collect();
        v.extend(overrides.iter().filter(|(_, val)| !val.is_empty()));
        v
    }

    fn errors(pairs: &[(&str, &str)]) -> Vec<String> {
        Config::from_lookup(env(pairs))
            .expect_err("should be rejected")
            .0
    }

    #[test]
    fn valid_production_config_loads() {
        let c = Config::from_lookup(env(PROD)).unwrap();
        assert_eq!(c.app_env, AppEnv::Production);
        assert!(c.cors.allows("https://sitcon.org"));
        assert!(!c.cors.allows("https://evil.example"));
        assert!(c.features.github);
        assert_eq!(c.trusted_proxies.len(), 2);
        assert!(c.is_trusted_proxy("10.1.2.3".parse().unwrap()));
        assert!(c.is_trusted_proxy("::ffff:192.168.1.1".parse().unwrap()));
        assert!(!c.is_trusted_proxy("192.168.1.2".parse().unwrap()));
        assert!(c.admin_token_matches("test"));
        assert!(!c.admin_token_matches("Test"));
        assert_eq!(c.purge_after, DEFAULT_PURGE_AFTER);
    }

    #[test]
    fn secrets_do_not_leak_through_debug() {
        let c = Config::from_lookup(env(PROD)).unwrap();
        let dbg = format!("{c:?}");
        assert!(!dbg.contains("shh"));
        assert!(!dbg.contains("0123456789abcdef0123456789abcdef"));
        assert!(!dbg.contains("u:p@db"));
    }

    #[test]
    fn production_refuses_wildcard_origin() {
        let e = errors(&with(&[("CORS_ALLOWED_ORIGINS", "*")]));
        assert!(e.iter().any(|m| m.contains("`*`")), "{e:?}");
        let e = errors(&with(&[("CORS_ALLOWED_ORIGINS", "https://sitcon.org,*")]));
        assert!(e.iter().any(|m| m.contains("`*`")), "{e:?}");
    }

    #[test]
    fn dev_accepts_wildcard_origin() {
        let c = Config::from_lookup(env(&with(&[
            ("APP_ENV", "dev"),
            ("CORS_ALLOWED_ORIGINS", "*"),
        ])))
        .unwrap();
        assert!(c.cors.allow_any);
        assert!(c.cors.allows("http://anything.test:3000"));
    }

    #[test]
    fn malformed_origins_are_refused_in_any_env() {
        for bad in [
            "sitcon.org",
            "https://sitcon.org/",
            "https://sitcon.org/path",
            "https://*.sitcon.org",
            "ftp://sitcon.org",
            "https://user@sitcon.org",
            "https://SITCON.org",
            "https://sitcon.org:443",
            "https://sitcon.org?x=1",
        ] {
            for app_env in ["production", "dev"] {
                let e = errors(&with(&[
                    ("APP_ENV", app_env),
                    ("CORS_ALLOWED_ORIGINS", bad),
                ]));
                assert!(
                    e.iter().any(|m| m.contains("CORS origin")),
                    "{bad} in {app_env}: {e:?}"
                );
            }
        }
    }

    #[test]
    fn origin_with_explicit_port_is_kept() {
        let c = Config::from_lookup(env(&with(&[
            ("APP_ENV", "dev"),
            ("CORS_ALLOWED_ORIGINS", "http://localhost:5173"),
            ("PUBLIC_BASE_URL", "http://localhost:8080"),
        ])))
        .unwrap();
        assert!(c.cors.allows("http://localhost:5173"));
        assert!(!c.cors.allows("http://localhost:5174"));
        assert!(!c.cors.allows("https://localhost:5173"));
    }

    #[test]
    fn origin_patterns_are_anchored() {
        let p = OriginPattern::parse("https://*.unwrapped.pages.dev").unwrap();
        assert!(p.matches("https://pr-12.unwrapped.pages.dev"));
        assert!(!p.matches("https://a.b.unwrapped.pages.dev"));
        assert!(!p.matches("https://.unwrapped.pages.dev"));
        assert!(!p.matches("https://x.unwrapped.pages.dev.evil.com"));
        assert!(!p.matches("https://evil.com/.unwrapped.pages.dev"));
        assert!(!p.matches("http://x.unwrapped.pages.dev"));
        assert!(!p.matches("https://x.unwrapped.pages.dev:8443"));

        let p = OriginPattern::parse("https://pr-*.preview.sitcon.org").unwrap();
        assert!(p.matches("https://pr-7.preview.sitcon.org"));
        assert!(!p.matches("https://xpr-7.preview.sitcon.org"));

        for bad in [
            "https://*",
            "https://*.org",
            "*",
            "https://*.sitcon.org/",
            "https://sitcon.org",
            "https://**.sitcon.org",
        ] {
            assert!(OriginPattern::parse(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn patterns_load_from_env() {
        let c = Config::from_lookup(env(&with(&[
            (
                "CORS_ALLOWED_ORIGIN_PATTERNS",
                "https://*.unwrapped.pages.dev",
            ),
            ("CORS_PATTERN_SUFFIXES", "unwrapped.pages.dev"),
        ])))
        .unwrap();
        assert!(c.cors.allows("https://abc.unwrapped.pages.dev"));
        let e = errors(&with(&[("CORS_ALLOWED_ORIGIN_PATTERNS", "https://*")]));
        assert!(e.iter().any(|m| m.contains("too broad")), "{e:?}");
    }

    #[test]
    fn required_variables_are_reported_together() {
        let e = errors(&[]);
        for name in [
            "APP_ENV",
            "DATABASE_URL",
            "CORS_ALLOWED_ORIGINS",
            "HMAC_SECRET",
            "PUBLIC_BASE_URL",
            "FRONTEND_URL",
        ] {
            assert!(
                e.iter().any(|m| m.contains(name)),
                "{name} missing from {e:?}"
            );
        }
    }

    #[test]
    fn other_values_are_validated() {
        let cases: &[(&str, &str, &str)] = &[
            ("APP_ENV", "staging", "APP_ENV"),
            ("DATABASE_URL", "mysql://x", "DATABASE_URL"),
            ("HMAC_SECRET", "short", "HMAC_SECRET"),
            ("ADMIN_TOKEN_HASH", "nothex", "ADMIN_TOKEN_HASH"),
            ("PUBLIC_BASE_URL", "http://api.sitcon.org", "https"),
            ("FRONTEND_URL", "not a url", "FRONTEND_URL"),
            ("TRUSTED_PROXIES", "10.0.0.0/33", "TRUSTED_PROXIES"),
            ("FEATURES", "cards,nope", "nope"),
            ("QUESTIONS_PENDING_MAX", "0", "QUESTIONS_PENDING_MAX"),
            ("QUESTIONS_PENDING_MAX", "many", "QUESTIONS_PENDING_MAX"),
        ];
        for (key, value, needle) in cases {
            let e = errors(&with(&[(key, value)]));
            assert!(e.iter().any(|m| m.contains(needle)), "{key}={value}: {e:?}");
        }
    }

    #[test]
    fn github_credentials_must_come_in_pairs() {
        let e = errors(&with(&[("GITHUB_CLIENT_SECRET", "")]));
        assert!(e.iter().any(|m| m.contains("together")), "{e:?}");
    }

    #[test]
    fn github_feature_requires_credentials() {
        let c = Config::from_lookup(env(&with(&[
            ("GITHUB_CLIENT_ID", ""),
            ("GITHUB_CLIENT_SECRET", ""),
        ])))
        .unwrap();
        assert!(!c.features.github);
        assert!(c.github.is_none());
        let e = errors(&with(&[
            ("GITHUB_CLIENT_ID", ""),
            ("GITHUB_CLIENT_SECRET", ""),
            ("FEATURES", "cards,github"),
        ]));
        assert!(
            e.iter().any(|m| m.contains("FEATURES lists github")),
            "{e:?}"
        );
    }

    #[test]
    fn github_lookup_token_is_optional_secret_and_validated() {
        let c = Config::from_lookup(env(PROD)).unwrap();
        assert!(c.github_lookup_token.is_none());
        let c = Config::from_lookup(env(&with(&[(
            "GITHUB_LOOKUP_TOKEN",
            "github_pat_CANARYLOOKUP",
        )])))
        .unwrap();
        assert_eq!(
            c.github_lookup_token.as_ref().map(Secret::expose),
            Some("github_pat_CANARYLOOKUP")
        );
        assert!(!format!("{c:?}").contains("CANARYLOOKUP"));
        let long: &'static str = Box::leak("x".repeat(256).into_boxed_str());
        for bad in ["has space", "tab\there", long] {
            let e = errors(&with(&[("GITHUB_LOOKUP_TOKEN", bad)]));
            assert!(e.iter().any(|m| m.contains("GITHUB_LOOKUP_TOKEN")), "{e:?}");
            assert!(!e.iter().any(|m| m.contains(bad)), "token echoed: {e:?}");
        }
    }

    #[test]
    fn feature_list_limits_features() {
        let c = Config::from_lookup(env(&with(&[("FEATURES", "cards,github")]))).unwrap();
        assert_eq!(
            c.features,
            Features {
                cards: true,
                github: true,
                ..Features::NONE
            }
        );
    }

    #[test]
    fn production_questions_need_admin_hash() {
        let e = errors(&with(&[("ADMIN_TOKEN_HASH", "")]));
        assert!(
            e.iter().any(|m| m.contains("ADMIN_TOKEN_HASH is required")),
            "{e:?}"
        );
        Config::from_lookup(env(&with(&[
            ("ADMIN_TOKEN_HASH", ""),
            ("FEATURES", "cards"),
        ])))
        .unwrap();
    }
}
