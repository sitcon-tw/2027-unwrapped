//! `GET /v1/github/users/{login}/snapshot`: a user's public GitHub year, looked up with the
//! server's scope-less `GITHUB_LOOKUP_TOKEN`; and the machinery every lookup with that token
//! shares (the public commits in [`super::public_commits`] use it too).
//!
//! Privacy: the login is never logged or stored beyond the in-memory cache (10 minutes); there
//! are no database writes. Log lines carry statuses and kinds only. The request span logs the
//! route template, not the path (see `middleware::make_span`).
//!
//! Load: answers are cached per route and (lowercased login, year), and concurrent misses for
//! one key share one upstream lookup. A global guard, shared by every route because they spend
//! one token's budget, reads GitHub's remaining budget from every answer and refuses new lookups
//! (503 + Retry-After) while it is below [`BUDGET_FLOOR`].

use std::collections::HashMap;
use std::future::Future;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::rejection::QueryRejection;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use serde::Deserialize;
use time::OffsetDateTime;
use tokio::sync::OnceCell;

use super::public_commits::Fetched;
use super::snapshot::{
    FollowUpData, GithubSnapshot, MIN_YEAR, SNAPSHOT_QUERY, SnapshotData, external_searches,
    follow_up_query, to_snapshot, years_to_query,
};
use super::{GITHUB_API_VERSION, upstream_error};
use crate::AppState;
use crate::config::Secret;
use crate::error::{ApiError, Problem};

/// `year` when the query leaves it out.
pub const DEFAULT_YEAR: i32 = 2026;
/// Per-IP limit: burst 10, one more every 2 s (30 a minute).
pub const LOOKUP_BURST: u32 = 10;
pub const LOOKUP_PERIOD: Duration = Duration::from_secs(2);
/// How long a snapshot is served from memory.
pub const CACHE_TTL: Duration = Duration::from_secs(10 * 60);
/// How long "no such user" is remembered (typing a login triggers lookups of its prefixes).
pub const NOT_FOUND_TTL: Duration = Duration::from_secs(60);
/// Cache bound; past it the least recently used entry goes.
pub const CACHE_CAPACITY: usize = 10_000;
/// Below this many points left in GitHub's hourly budget, new lookups answer 503.
pub const BUDGET_FLOOR: u64 = 200;
/// Whole lookup (both GraphQL calls).
pub const UPSTREAM_TIMEOUT: Duration = Duration::from_secs(8);
/// Retry-After when the token is missing or GitHub refuses it.
const UNCONFIGURED_RETRY: u64 = 3600;
/// Retry-After when GitHub limits us without saying for how long.
pub(super) const DEFAULT_RETRY: u64 = 60;

/// `^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$`: 1-39 ASCII letters, digits and
/// single inner hyphens.
pub fn valid_login(login: &str) -> bool {
    let b = login.as_bytes();
    (1..=39).contains(&b.len())
        && b.iter().all(|c| c.is_ascii_alphanumeric() || *c == b'-')
        && b[0] != b'-'
        && b[b.len() - 1] != b'-'
        && !login.contains("--")
}

type Key = (String, i32);
/// A lookup's answer, shared by the cache and every caller that waited for it.
pub(super) type Outcome<T> = Result<Arc<T>, ApiError>;

/// An answer a [`LookupCache`] keeps: for how long, and how much of the cache's bound it takes.
pub(super) trait Cached {
    /// The cache's bound, in units of [`Cached::weight`].
    const CAPACITY: usize;
    /// How long the answer is served from memory.
    fn ttl(&self) -> Duration {
        CACHE_TTL
    }
    /// Its share of [`Cached::CAPACITY`]; "no such user" weighs 1.
    fn weight(&self) -> usize {
        1
    }
}

impl Cached for GithubSnapshot {
    const CAPACITY: usize = CACHE_CAPACITY;
}

struct Entry<T> {
    outcome: Outcome<T>,
    expires: Instant,
    last_used: u64,
    weight: usize,
}

struct Cache<T> {
    entries: HashMap<Key, Entry<T>>,
    inflight: HashMap<Key, Arc<OnceCell<Outcome<T>>>>,
    clock: u64,
    /// Sum of the entries' weights.
    weight: usize,
}

impl<T> Default for Cache<T> {
    fn default() -> Self {
        Self {
            entries: HashMap::new(),
            inflight: HashMap::new(),
            clock: 0,
            weight: 0,
        }
    }
}

impl<T: Cached> Cache<T> {
    fn hit(&mut self, key: &Key, now: Instant) -> Option<Outcome<T>> {
        self.clock += 1;
        let clock = self.clock;
        match self.entries.get_mut(key) {
            Some(e) if e.expires > now => {
                e.last_used = clock;
                Some(e.outcome.clone())
            }
            Some(_) => {
                self.remove(key);
                None
            }
            None => None,
        }
    }

    fn remove(&mut self, key: &Key) {
        if let Some(e) = self.entries.remove(key) {
            self.weight -= e.weight;
        }
    }

    fn insert(&mut self, key: Key, outcome: Outcome<T>, ttl: Duration, now: Instant) {
        let weight = match &outcome {
            Ok(answer) => answer.weight().max(1),
            Err(_) => 1,
        };
        self.remove(&key);
        if self.weight + weight > T::CAPACITY {
            let expired: Vec<Key> = (self.entries.iter())
                .filter(|(_, e)| e.expires <= now)
                .map(|(k, _)| k.clone())
                .collect();
            for k in &expired {
                self.remove(k);
            }
            // Least recently used out first, until the new answer fits (or nothing is left).
            while self.weight + weight > T::CAPACITY {
                let Some(oldest) = (self.entries.iter())
                    .min_by_key(|(_, e)| e.last_used)
                    .map(|(k, _)| k.clone())
                else {
                    break;
                };
                self.remove(&oldest);
            }
        }
        self.clock += 1;
        self.weight += weight;
        self.entries.insert(
            key,
            Entry {
                outcome,
                expires: now + ttl,
                last_used: self.clock,
                weight,
            },
        );
    }
}

/// One route's answers per (lowercased login, year): kept for a TTL, bounded to
/// [`Cached::CAPACITY`] (least recently used out first), with single-flight misses.
pub(super) struct LookupCache<T>(Mutex<Cache<T>>);

impl<T> Default for LookupCache<T> {
    fn default() -> Self {
        Self(Mutex::new(Cache::default()))
    }
}

impl<T: Cached> LookupCache<T> {
    /// The cached outcome for `key`, or the one `fetch` produces. Concurrent callers with the
    /// same key share one `fetch`; if its caller goes away, a waiting caller takes over. An
    /// answer is kept for its [`Cached::ttl`] and "no such user" for [`NOT_FOUND_TTL`]; other
    /// errors are not kept.
    pub(super) async fn get_or_fetch<F, Fut>(&self, key: Key, fetch: F) -> Outcome<T>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Outcome<T>>,
    {
        let cell = {
            let mut cache = self.0.lock().expect("cache lock");
            if let Some(hit) = cache.hit(&key, Instant::now()) {
                return hit;
            }
            cache.inflight.entry(key.clone()).or_default().clone()
        };
        let outcome = cell.get_or_init(fetch).await.clone();
        let mut cache = self.0.lock().expect("cache lock");
        if cache
            .inflight
            .get(&key)
            .is_some_and(|c| Arc::ptr_eq(c, &cell))
        {
            cache.inflight.remove(&key);
            let ttl = match &outcome {
                Ok(answer) => Some(answer.ttl()),
                Err(e) if e.status() == StatusCode::NOT_FOUND => Some(NOT_FOUND_TTL),
                Err(_) => None,
            };
            if let Some(ttl) = ttl {
                cache.insert(key, outcome.clone(), ttl, Instant::now());
            }
        }
        outcome
    }
}

/// GitHub's remaining budget as last reported, and until when lookups are refused.
#[derive(Default)]
struct Budget {
    /// Points left and when the hour resets (Unix seconds), as the last answer reported them.
    last: Option<(u64, u64)>,
    /// Unix seconds; every lookup answers 503 before then.
    blocked_until: Option<u64>,
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn header_u64(headers: &HeaderMap, name: &str) -> Option<u64> {
    headers.get(name)?.to_str().ok()?.trim().parse().ok()
}

/// Per-app lookup state: one cache per route, and the budget guard they share (every route
/// spends the same token's budget).
#[derive(Default)]
pub struct LookupRuntime {
    snapshots: LookupCache<GithubSnapshot>,
    pub(super) commits: LookupCache<Fetched>,
    budget: Mutex<Budget>,
}

impl LookupRuntime {
    pub fn new() -> Self {
        Self::default()
    }

    /// 503 while GitHub limits us or fewer than `floor` points are left (never less than
    /// [`BUDGET_FLOOR`]). A route that spends more asks for a higher floor, which keeps a reserve
    /// for the cheaper ones.
    pub(super) fn check_budget(&self, floor: u64) -> Result<(), ApiError> {
        let now = unix_now();
        let budget = self.budget.lock().expect("budget lock");
        if let Some(until) = budget.blocked_until.filter(|u| *u > now) {
            return Err(busy(until - now));
        }
        match budget.last {
            Some((remaining, reset)) if remaining < floor.max(BUDGET_FLOOR) && reset > now => {
                Err(busy(reset - now))
            }
            _ => Ok(()),
        }
    }

    /// Reads `x-ratelimit-remaining` and `x-ratelimit-reset` from a GitHub answer.
    fn observe(&self, headers: &HeaderMap) {
        let Some(remaining) = header_u64(headers, "x-ratelimit-remaining") else {
            return;
        };
        let now = unix_now();
        let reset = header_u64(headers, "x-ratelimit-reset")
            .filter(|r| *r > now)
            .unwrap_or(now + DEFAULT_RETRY);
        let mut budget = self.budget.lock().expect("budget lock");
        budget.last = Some((remaining, reset));
        if remaining < BUDGET_FLOOR {
            if budget.blocked_until.is_none_or(|u| u < reset) {
                tracing::warn!(remaining, "github lookup budget below the floor");
            }
            budget.blocked_until = Some(reset);
        } else {
            budget.blocked_until = None;
        }
    }

    /// Refuses lookups for `secs` (GitHub limited us).
    fn block_for(&self, secs: u64) {
        let until = unix_now() + secs.max(1);
        let mut budget = self.budget.lock().expect("budget lock");
        if budget.blocked_until.is_none_or(|u| u < until) {
            budget.blocked_until = Some(until);
        }
    }
}

pub(super) fn busy(retry_after: u64) -> ApiError {
    let retry_after = retry_after.max(1);
    ApiError::unavailable("GitHub lookups are paused for now; try again later.")
        .with_header(header::RETRY_AFTER, HeaderValue::from(retry_after))
}

pub(super) fn unconfigured() -> ApiError {
    ApiError::unavailable("GitHub lookup is not configured on this backend.")
        .with_header(header::RETRY_AFTER, HeaderValue::from(UNCONFIGURED_RETRY))
}

#[derive(Deserialize)]
pub(super) struct GraphqlError {
    #[serde(rename = "type")]
    kind: Option<String>,
}

#[derive(Deserialize)]
pub(super) struct GraphqlBody<T> {
    pub data: Option<T>,
    #[serde(default)]
    pub errors: Vec<GraphqlError>,
}

/// A failed GraphQL call: the problem to answer with, and whether GitHub simply did not answer
/// in time (the HTTP client's timeout), which a caller may treat apart from a failure.
pub(super) struct Failure {
    pub error: ApiError,
    pub timed_out: bool,
}

impl From<ApiError> for Failure {
    fn from(error: ApiError) -> Self {
        Self {
            error,
            timed_out: false,
        }
    }
}

impl From<Failure> for ApiError {
    fn from(failure: Failure) -> Self {
        failure.error
    }
}

fn transport_failure(error: &reqwest::Error) -> Failure {
    Failure {
        error: upstream_error("lookup", error),
        timed_out: error.is_timeout(),
    }
}

/// One GraphQL call. Maps GitHub's limits to 503 and its failures to 502.
pub(super) async fn graphql<T: serde::de::DeserializeOwned>(
    state: &AppState,
    runtime: &LookupRuntime,
    token: &Secret,
    query: &str,
    variables: serde_json::Value,
) -> Result<GraphqlBody<T>, Failure> {
    let url = state
        .config
        .github_api_base
        .join("graphql")
        .map_err(|_| ApiError::internal())?;
    let upstream = state
        .http
        .post(url)
        .bearer_auth(token.expose())
        .header(header::ACCEPT, "application/vnd.github+json")
        .header("x-github-api-version", GITHUB_API_VERSION)
        .json(&serde_json::json!({ "query": query, "variables": variables }))
        .send()
        .await
        .map_err(|e| transport_failure(&e))?;
    runtime.observe(upstream.headers());
    let status = upstream.status();
    match status {
        StatusCode::OK => {}
        StatusCode::UNAUTHORIZED => {
            tracing::error!(%status, "github refused GITHUB_LOOKUP_TOKEN");
            runtime.block_for(DEFAULT_RETRY);
            return Err(unconfigured().into());
        }
        StatusCode::FORBIDDEN | StatusCode::TOO_MANY_REQUESTS => {
            let retry = header_u64(upstream.headers(), "retry-after")
                .or_else(|| {
                    header_u64(upstream.headers(), "x-ratelimit-reset")
                        .map(|r| r.saturating_sub(unix_now()))
                })
                .filter(|s| *s > 0)
                .unwrap_or(DEFAULT_RETRY);
            tracing::warn!(%status, retry, "github limited the lookup");
            runtime.block_for(retry);
            return Err(busy(retry).into());
        }
        _ => {
            tracing::warn!(%status, "github lookup failed");
            return Err(ApiError::upstream("GitHub did not answer the lookup.").into());
        }
    }
    let body: GraphqlBody<T> = upstream.json().await.map_err(|e| {
        if e.is_timeout() {
            transport_failure(&e)
        } else {
            tracing::warn!("github lookup returned an unexpected body");
            ApiError::upstream("GitHub returned an unexpected response.").into()
        }
    })?;
    if body
        .errors
        .iter()
        .any(|e| e.kind.as_deref() == Some("RATE_LIMITED"))
    {
        tracing::warn!("github graphql rate limited the lookup");
        runtime.block_for(DEFAULT_RETRY);
        return Err(busy(DEFAULT_RETRY).into());
    }
    Ok(body)
}

/// Both GraphQL calls and the mapping.
async fn fetch_snapshot(
    state: &AppState,
    runtime: &LookupRuntime,
    token: &Secret,
    login: &str,
    year: i32,
) -> Outcome<GithubSnapshot> {
    runtime.check_budget(BUDGET_FLOOR)?;
    let first: GraphqlBody<SnapshotData> = graphql(
        state,
        runtime,
        token,
        SNAPSHOT_QUERY,
        serde_json::json!({
            "login": login,
            "from": format!("{year}-01-01T00:00:00Z"),
            "to": format!("{year}-12-31T23:59:59Z"),
        }),
    )
    .await?;
    let user = match first.data {
        Some(SnapshotData { user: Some(user) }) if first.errors.is_empty() => user,
        Some(SnapshotData { user: None }) => {
            return Err(ApiError::not_found().with_detail("GitHub has no such user."));
        }
        _ => {
            tracing::warn!(errors = first.errors.len(), "github lookup returned errors");
            return Err(ApiError::upstream(
                "GitHub returned an unexpected response.",
            ));
        }
    };
    // The canonical login goes into a search string: it must be a login.
    if !valid_login(&user.login) {
        tracing::warn!("github lookup returned an unexpected login");
        return Err(ApiError::upstream(
            "GitHub returned an unexpected response.",
        ));
    }
    let years = years_to_query(&user.contributions_collection.contribution_years, year);
    let (external, external_merged) = external_searches(&user.login, year);
    let second: GraphqlBody<FollowUpData> = graphql(
        state,
        runtime,
        token,
        &follow_up_query(&years),
        serde_json::json!({
            "login": user.login,
            "external": external,
            "externalMerged": external_merged,
        }),
    )
    .await?;
    let follow_up = match second.data {
        Some(data) if second.errors.is_empty() => data,
        _ => {
            tracing::warn!(
                errors = second.errors.len(),
                "github follow-up lookup returned errors"
            );
            return Err(ApiError::upstream(
                "GitHub returned an unexpected response.",
            ));
        }
    };
    Ok(Arc::new(to_snapshot(
        &user,
        &follow_up,
        year,
        OffsetDateTime::now_utc(),
    )))
}

/// `?year=`, read as text so that a malformed value is our 400.
#[derive(Deserialize)]
pub struct YearQuery {
    year: Option<String>,
}

fn parse_year(raw: Option<&str>) -> Result<i32, ApiError> {
    let current = OffsetDateTime::now_utc().year();
    let Some(raw) = raw else {
        return Ok(DEFAULT_YEAR);
    };
    raw.parse::<i32>()
        .ok()
        .filter(|y| raw.bytes().all(|b| b.is_ascii_digit()) && (MIN_YEAR..=current).contains(y))
        .ok_or_else(|| ApiError::bad_request(format!("year must be {MIN_YEAR} to {current}.")))
}

/// What every lookup route checks before anything else: the login (400), the year (400) and
/// the server token (503). Returns the year and the token.
pub(super) fn validate(
    state: &AppState,
    login: &str,
    query: Result<Query<YearQuery>, QueryRejection>,
) -> Result<(i32, Secret), ApiError> {
    if !valid_login(login) {
        return Err(ApiError::bad_request("That is not a GitHub login."));
    }
    let Query(query) = query.map_err(|_| ApiError::bad_request("Malformed query."))?;
    let year = parse_year(query.year.as_deref())?;
    let Some(token) = state.config.github_lookup_token.clone() else {
        return Err(unconfigured());
    };
    Ok((year, token))
}

/// A user's public GitHub year, looked up with the server's token.
///
/// Returns the same `GitHubSnapshot` the web builds after OAuth. Answers are cached for 10
/// minutes per (login, year); the login is never logged or stored.
#[utoipa::path(
    get,
    path = "/github/users/{login}/snapshot",
    operation_id = "getGithubSnapshot",
    tag = "core",
    params(
        ("login" = String, Path, description = "GitHub login, case-insensitive.", min_length = 1, max_length = 39, pattern = r"^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$"),
        ("year" = Option<i32>, Query, description = "Year of the calendar; 2008 to the current year. Default 2026.", minimum = 2008),
    ),
    responses(
        (status = 200, description = "The snapshot.", body = GithubSnapshot, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."), ("cache-control" = String, description = "private, max-age=300"))),
        (status = 400, description = "Invalid login or year.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "GitHub has no such user.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
        (status = 502, description = "GitHub failed or timed out.", body = Problem, content_type = "application/problem+json"),
        (status = 503, description = "Lookup unavailable: no server token, or GitHub's budget is nearly spent.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
pub(super) async fn get_snapshot(
    State(state): State<AppState>,
    Extension(runtime): Extension<Arc<LookupRuntime>>,
    Path(login): Path<String>,
    query: Result<Query<YearQuery>, QueryRejection>,
) -> Result<Response, ApiError> {
    let (year, token) = validate(&state, &login, query)?;
    let key = (login.to_ascii_lowercase(), year);
    let rt = Arc::clone(&runtime);
    let fetch = || async move {
        match tokio::time::timeout(
            UPSTREAM_TIMEOUT,
            fetch_snapshot(&state, &rt, &token, &login, year),
        )
        .await
        {
            Ok(outcome) => outcome,
            Err(_) => {
                tracing::warn!(kind = "timeout", "github lookup request failed");
                Err(ApiError::upstream("GitHub did not answer."))
            }
        }
    };
    let snapshot = runtime.snapshots.get_or_fetch(key, fetch).await?;

    let mut response = Json(&*snapshot).into_response();
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, max-age=300"),
    );
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn login_pattern() {
        for ok in ["a", "octo-cat", "A1-b2-C3", &"x".repeat(39)] {
            assert!(valid_login(ok), "{ok}");
        }
        for bad in [
            "",
            "-a",
            "a-",
            "a--b",
            "a_b",
            "a.b",
            "a b",
            "ü",
            &"x".repeat(40),
            "../x",
        ] {
            assert!(!valid_login(bad), "{bad}");
        }
    }

    #[test]
    fn year_bounds() {
        let current = OffsetDateTime::now_utc().year();
        assert_eq!(parse_year(None).unwrap(), DEFAULT_YEAR);
        assert_eq!(parse_year(Some("2008")).unwrap(), 2008);
        assert_eq!(parse_year(Some(&current.to_string())).unwrap(), current);
        for bad in [
            "2007",
            "+2026",
            "-1",
            "20x6",
            "",
            &(current + 1).to_string(),
        ] {
            assert!(parse_year(Some(bad)).is_err(), "{bad}");
        }
    }

    #[test]
    fn cache_evicts_least_recently_used() {
        let mut c = Cache::<GithubSnapshot>::default();
        let now = Instant::now();
        let err = || Err(ApiError::not_found());
        for i in 0..CACHE_CAPACITY {
            c.insert((i.to_string(), 2026), err(), CACHE_TTL, now);
        }
        // Touch the first entry, so the second is the oldest.
        assert!(c.hit(&("0".into(), 2026), now).is_some());
        c.insert(("new".into(), 2026), err(), CACHE_TTL, now);
        assert_eq!(c.entries.len(), CACHE_CAPACITY);
        assert!(c.entries.contains_key(&("0".into(), 2026)));
        assert!(!c.entries.contains_key(&("1".into(), 2026)));
        // Expired entries are dropped on read.
        assert!(c.hit(&("0".into(), 2026), now + CACHE_TTL).is_none());
    }

    struct Heavy(usize);
    impl Cached for Heavy {
        const CAPACITY: usize = 10;
        fn weight(&self) -> usize {
            self.0
        }
    }

    #[test]
    fn cache_bound_counts_weight() {
        let mut c = Cache::<Heavy>::default();
        let now = Instant::now();
        let key = |k: &str| (k.to_owned(), 2026);
        c.insert(key("a"), Ok(Arc::new(Heavy(4))), CACHE_TTL, now);
        c.insert(key("b"), Ok(Arc::new(Heavy(4))), CACHE_TTL, now);
        c.insert(key("gone"), Err(ApiError::not_found()), CACHE_TTL, now);
        assert_eq!(c.weight, 9);
        // Replacing an entry frees its old weight first.
        c.insert(key("b"), Ok(Arc::new(Heavy(5))), CACHE_TTL, now);
        assert_eq!((c.entries.len(), c.weight), (3, 10));
        // Another 5 evicts the least recently used until it fits: "a", then "gone".
        assert!(c.hit(&key("b"), now).is_some());
        c.insert(key("c"), Ok(Arc::new(Heavy(5))), CACHE_TTL, now);
        assert_eq!((c.entries.len(), c.weight), (2, 10));
        assert!(c.entries.contains_key(&key("b")) && c.entries.contains_key(&key("c")));
        // An answer heavier than the bound still goes in, alone.
        c.insert(key("d"), Ok(Arc::new(Heavy(50))), CACHE_TTL, now);
        assert_eq!((c.entries.len(), c.weight), (1, 50));
        // Expired entries leave first, and take their weight with them.
        assert!(c.hit(&key("d"), now + CACHE_TTL).is_none());
        assert_eq!((c.entries.len(), c.weight), (0, 0));
    }

    #[test]
    fn budget_floor_blocks_until_reset() {
        let rt = LookupRuntime::new();
        let mut h = HeaderMap::new();
        h.insert("x-ratelimit-remaining", HeaderValue::from(4999));
        rt.observe(&h);
        assert!(rt.check_budget(BUDGET_FLOOR).is_ok());
        h.insert("x-ratelimit-remaining", HeaderValue::from(BUDGET_FLOOR - 1));
        h.insert("x-ratelimit-reset", HeaderValue::from(unix_now() + 120));
        rt.observe(&h);
        let e = rt.check_budget(BUDGET_FLOOR).unwrap_err();
        assert_eq!(e.status(), StatusCode::SERVICE_UNAVAILABLE);
        let retry: u64 = e
            .headers
            .iter()
            .find(|(n, _)| n == header::RETRY_AFTER)
            .and_then(|(_, v)| v.to_str().ok()?.parse().ok())
            .unwrap();
        assert!((110..=120).contains(&retry), "{retry}");
        // A fresh hour lifts it.
        h.insert("x-ratelimit-remaining", HeaderValue::from(5000));
        rt.observe(&h);
        assert!(rt.check_budget(BUDGET_FLOOR).is_ok());
    }

    #[test]
    fn a_higher_floor_keeps_a_reserve() {
        let rt = LookupRuntime::new();
        // Nothing reported yet: any floor passes.
        assert!(rt.check_budget(1000).is_ok());
        let mut h = HeaderMap::new();
        h.insert("x-ratelimit-remaining", HeaderValue::from(999));
        h.insert("x-ratelimit-reset", HeaderValue::from(unix_now() + 300));
        rt.observe(&h);
        assert!(rt.check_budget(BUDGET_FLOOR).is_ok());
        let e = rt.check_budget(1000).unwrap_err();
        assert_eq!(e.status(), StatusCode::SERVICE_UNAVAILABLE);
        // A floor below BUDGET_FLOOR still means BUDGET_FLOOR.
        h.insert("x-ratelimit-remaining", HeaderValue::from(BUDGET_FLOOR - 1));
        rt.observe(&h);
        assert!(rt.check_budget(0).is_err());
        // A fresh hour lifts both.
        h.insert("x-ratelimit-remaining", HeaderValue::from(5000));
        rt.observe(&h);
        assert!(rt.check_budget(1000).is_ok());
    }
}
