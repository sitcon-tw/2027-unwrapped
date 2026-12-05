//! `GET /v1/github/users/{login}/snapshot` against a wiremock GitHub GraphQL endpoint, and the
//! parity of the Rust mapper with the web's `toGitHubSnapshot`.
//!
//! Parity fixture: `tests/fixtures/github-snapshot-expected.json` is the output of the web's
//! `toGitHubSnapshot` (apps/web/src/auth/snapshot.ts) for the recorded responses in
//! `apps/web/src/auth/fixtures/github-recorded.json`, with year 2026, now
//! 2026-12-04T10:00:00Z, and `emails` replaced by `[]` (the lookup never returns emails).
//! To regenerate it after the TS mapper changes, run a throwaway vitest file in
//! apps/web/src/auth/ that calls `toGitHubSnapshot({snapshot: recorded.graphqlSnapshot.data,
//! followUp: recorded.graphqlFollowUp.data, emails: recorded.restEmails}, 2026,
//! new Date('2026-12-04T10:00:00Z'))` and writes `JSON.stringify({...snap, emails: []},
//! null, 2)` to that path, through `scripts/heavy.sh pnpm --filter web exec vitest run`.

mod common;

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::body::Body;
use axum::http::{Request, Response, StatusCode};
use common::{body_json, header, send};
use serde_json::{Value, json};
use unwrapped_api::AppState;
use unwrapped_api::config::{Config, Secret};
use unwrapped_api::github::snapshot::{FollowUpData, SnapshotData, to_snapshot};
use wiremock::matchers::{body_string_contains, header as has_header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

const TOKEN: &str = "CANARY-LOOKUP-TOKEN";

fn recorded() -> Value {
    let text = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../apps/web/src/auth/fixtures/github-recorded.json"
    ))
    .expect("read the web's recorded GitHub fixture");
    serde_json::from_str(&text).unwrap()
}

fn expected() -> Value {
    let text = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/fixtures/github-snapshot-expected.json"
    ))
    .unwrap();
    serde_json::from_str(&text).unwrap()
}

/// The recorded `viewer` answers, reshaped to what `user(login:)` returns.
fn as_user(data: &Value) -> Value {
    let mut data = data.clone();
    let obj = data.as_object_mut().unwrap();
    let viewer = obj.remove("viewer").unwrap();
    obj.insert("user".into(), viewer);
    json!({ "data": data })
}

fn first_answer() -> Value {
    as_user(&recorded()["graphqlSnapshot"]["data"])
}

fn follow_up_answer() -> Value {
    as_user(&recorded()["graphqlFollowUp"]["data"])
}

fn lookup_config(mock_uri: &str) -> Config {
    let mut c = Config::for_tests();
    c.github_lookup_token = Some(Secret::new(TOKEN));
    c.github_api_base = mock_uri.parse().unwrap();
    c
}

fn get(uri: &str) -> Request<Body> {
    Request::get(uri).body(Body::empty()).unwrap()
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
}

async fn problem_slug(res: Response<Body>) -> String {
    assert_eq!(
        header(&res, "content-type"),
        Some("application/problem+json")
    );
    let p = body_json(res).await;
    p["type"]
        .as_str()
        .unwrap()
        .rsplit('/')
        .next()
        .unwrap()
        .to_owned()
}

fn retry_after(res: &Response<Body>) -> u64 {
    header(res, "retry-after")
        .expect("retry-after")
        .parse()
        .unwrap()
}

/// Mounts both GraphQL answers, each expected `times` times.
async fn mount_ok(gh: &MockServer, times: u64, delay: Duration) {
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(body_string_contains("UnwrappedSnapshot"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_json(first_answer())
                .set_delay(delay),
        )
        .expect(times)
        .mount(gh)
        .await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(body_string_contains("UnwrappedFollowUp"))
        .respond_with(ResponseTemplate::new(200).set_body_json(follow_up_answer()))
        .expect(times)
        .mount(gh)
        .await;
}

fn without_fetched_at(mut v: Value) -> Value {
    v.as_object_mut().unwrap().remove("fetchedAt");
    v
}

#[test]
fn mapper_matches_the_web_mapper() {
    let rec = recorded();
    let first: SnapshotData =
        serde_json::from_value(rec["graphqlSnapshot"]["data"].clone()).unwrap();
    let follow: FollowUpData =
        serde_json::from_value(rec["graphqlFollowUp"]["data"].clone()).unwrap();
    let now = time::macros::datetime!(2026-12-04 10:00 UTC);
    let snap = to_snapshot(first.user.as_ref().unwrap(), &follow, 2026, now);
    assert_eq!(serde_json::to_value(&snap).unwrap(), expected());
}

#[test]
fn mapper_handles_an_empty_user() {
    let first: SnapshotData = serde_json::from_value(json!({"user": {
        "login": "nobody", "name": "", "avatarUrl": "https://a.test/x",
        "contributionsCollection": {
            "contributionYears": [], "totalPullRequestContributions": 0,
            "totalPullRequestReviewContributions": 0,
            "contributionCalendar": {"totalContributions": 0, "weeks": []}
        },
        "firstRepo": {"nodes": []}, "repositories": {"nodes": null},
        "repositoriesContributedTo": {"nodes": [null]}
    }}))
    .unwrap();
    let follow: FollowUpData = serde_json::from_value(json!({
        "user": {"login": "nobody"},
        "external": {"issueCount": 0}, "externalMerged": {"issueCount": 0}
    }))
    .unwrap();
    let snap = to_snapshot(
        first.user.as_ref().unwrap(),
        &follow,
        2026,
        time::OffsetDateTime::UNIX_EPOCH,
    );
    let v = serde_json::to_value(&snap).unwrap();
    assert_eq!(v["name"], Value::Null);
    assert_eq!(
        v["calendar"],
        json!({"firstDay": "2026-01-01", "counts": []})
    );
    assert_eq!(v["firstRepoYear"], Value::Null);
    assert_eq!(v["publicRepos"], json!([]));
    assert_eq!(v["fetchedAt"], "1970-01-01T00:00:00.000Z");
}

#[test]
fn follow_up_query_is_valid_without_years() {
    let q = unwrapped_api::github::snapshot::follow_up_query(&[]);
    assert!(q.contains("user(login: $login) {\n    login"), "{q}");
    let q = unwrapped_api::github::snapshot::follow_up_query(&[2026, 2021]);
    assert!(q.contains("y2026: contributionsCollection(from: \"2026-01-01T00:00:00Z\""));
    assert!(q.contains("y2021: contributionsCollection"));
}

#[tokio::test]
async fn lookup_returns_the_snapshot() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(has_header(
            "authorization",
            format!("Bearer {TOKEN}").as_str(),
        ))
        .and(body_string_contains("UnwrappedSnapshot"))
        .and(body_string_contains(r#""login":"Octo-Cat""#))
        .and(body_string_contains(r#""from":"2026-01-01T00:00:00Z""#))
        .respond_with(ResponseTemplate::new(200).set_body_json(first_answer()))
        .expect(1)
        .mount(&gh)
        .await;
    // The follow-up uses GitHub's spelling of the login, and the year aliases.
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(has_header(
            "authorization",
            format!("Bearer {TOKEN}").as_str(),
        ))
        .and(body_string_contains("UnwrappedFollowUp"))
        .and(body_string_contains("y2021: contributionsCollection"))
        .and(body_string_contains(
            "is:pr author:octo-cat -user:octo-cat created:2026-01-01..2026-12-31 is:merged",
        ))
        .respond_with(ResponseTemplate::new(200).set_body_json(follow_up_answer()))
        .expect(1)
        .mount(&gh)
        .await;

    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/Octo-Cat/snapshot")).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "content-type"), Some("application/json"));
    assert_eq!(header(&res, "cache-control"), Some("private, max-age=300"));
    let body = body_json(res).await;
    let fetched_at = body["fetchedAt"].as_str().unwrap().to_owned();
    assert_eq!(without_fetched_at(body), without_fetched_at(expected()));
    // toISOString() shape: UTC, milliseconds.
    assert_eq!(fetched_at.len(), 24, "{fetched_at}");
    assert!(fetched_at.ends_with('Z') && fetched_at.as_bytes()[19] == b'.');
}

#[tokio::test]
async fn unknown_user_is_404_and_briefly_cached() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "data": {"user": null},
            "errors": [{"type": "NOT_FOUND", "path": ["user"],
                        "message": "Could not resolve to a User with the login of 'nope'."}]
        })))
        .expect(1)
        .mount(&gh)
        .await;
    let router = common::router(lookup_config(&gh.uri()));
    for _ in 0..2 {
        let res = send(&router, get("/v1/github/users/nope/snapshot?year=2026")).await;
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        let p = body_json(res).await;
        assert!(p["type"].as_str().unwrap().ends_with("/not-found"));
        assert!(!p.to_string().contains("Could not resolve"));
    }
}

#[tokio::test]
async fn invalid_login_or_year_is_400_without_calling_github() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&gh)
        .await;
    let current = time::OffsetDateTime::now_utc().year();
    let too_late = format!("/v1/github/users/octo/snapshot?year={}", current + 1);
    let too_long = format!("/v1/github/users/{}/snapshot", "a".repeat(40));
    let cases = [
        "/v1/github/users/-octo/snapshot",
        "/v1/github/users/octo-/snapshot",
        "/v1/github/users/oc--to/snapshot",
        "/v1/github/users/oc_to/snapshot",
        "/v1/github/users/oc%2Eto/snapshot",
        "/v1/github/users/%C3%BC/snapshot",
        too_long.as_str(),
        "/v1/github/users/octo/snapshot?year=2007",
        "/v1/github/users/octo/snapshot?year=abc",
        "/v1/github/users/octo/snapshot?year=",
        too_late.as_str(),
    ];
    // Ten fit the burst; the router is rebuilt so the limiter never interferes.
    for uri in cases {
        let router = common::router(lookup_config(&gh.uri()));
        let res = send(&router, get(uri)).await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST, "{uri}");
        assert_eq!(problem_slug(res).await, "bad-request", "{uri}");
    }
}

#[tokio::test]
async fn second_request_is_served_from_cache() {
    let gh = MockServer::start().await;
    mount_ok(&gh, 1, Duration::ZERO).await;
    let router = common::router(lookup_config(&gh.uri()));
    let a = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
    assert_eq!(a.status(), StatusCode::OK);
    let a = body_json(a).await;
    // Another spelling of the same login and the explicit default year: same key.
    let b = send(&router, get("/v1/github/users/OCTO-CAT/snapshot?year=2026")).await;
    assert_eq!(b.status(), StatusCode::OK);
    assert_eq!(header(&b, "cache-control"), Some("private, max-age=300"));
    let b = body_json(b).await;
    assert_eq!(
        a, b,
        "a cache hit returns the same snapshot, fetchedAt included"
    );
    // wiremock verifies `expect(1)` on drop.
}

#[tokio::test]
async fn concurrent_requests_share_one_lookup() {
    let gh = MockServer::start().await;
    mount_ok(&gh, 1, Duration::from_millis(300)).await;
    let router = common::router(lookup_config(&gh.uri()));
    let mut tasks = tokio::task::JoinSet::new();
    for i in 0..6 {
        let router = router.clone();
        let login = if i % 2 == 0 { "octo-cat" } else { "Octo-Cat" };
        tasks.spawn(async move {
            send(&router, get(&format!("/v1/github/users/{login}/snapshot")))
                .await
                .status()
        });
    }
    let statuses = tasks.join_all().await;
    assert_eq!(statuses, vec![StatusCode::OK; 6]);
}

#[tokio::test]
async fn different_years_are_different_keys() {
    let gh = MockServer::start().await;
    mount_ok(&gh, 2, Duration::ZERO).await;
    let router = common::router(lookup_config(&gh.uri()));
    for year in [2026, 2025] {
        let res = send(
            &router,
            get(&format!("/v1/github/users/octo-cat/snapshot?year={year}")),
        )
        .await;
        assert_eq!(res.status(), StatusCode::OK);
        assert_eq!(body_json(res).await["year"], year);
    }
}

#[tokio::test]
async fn upstream_failures_are_502_and_not_cached() {
    for template in [
        ResponseTemplate::new(500).set_body_string("CANARY boom"),
        ResponseTemplate::new(502),
        ResponseTemplate::new(200).set_body_string("<html>not json</html>"),
        ResponseTemplate::new(200)
            .set_body_json(json!({"errors": [{"type": "SOMETHING", "message": "x"}]})),
    ] {
        let gh = MockServer::start().await;
        Mock::given(method("POST"))
            .respond_with(template)
            .expect(2)
            .mount(&gh)
            .await;
        let router = common::router(lookup_config(&gh.uri()));
        for _ in 0..2 {
            let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
            assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
            let p = body_json(res).await;
            assert!(p["type"].as_str().unwrap().ends_with("/upstream"));
            assert!(!p.to_string().contains("CANARY"));
        }
    }
}

#[tokio::test]
async fn upstream_timeout_is_502() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_delay(Duration::from_secs(3)))
        .mount(&gh)
        .await;
    let mut state = AppState::new(lookup_config(&gh.uri()), common::unreachable_db());
    state.http = reqwest::Client::builder()
        .timeout(Duration::from_millis(300))
        .build()
        .unwrap();
    let (router, _) = unwrapped_api::app(state);
    let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
    assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(problem_slug(res).await, "upstream");
}

#[tokio::test]
async fn no_token_is_503_and_meta_says_off() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&gh)
        .await;
    let mut c = lookup_config(&gh.uri());
    c.github_lookup_token = None;
    let router = common::router(c);
    let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!(retry_after(&res) >= 1);
    assert_eq!(problem_slug(res).await, "unavailable");
    let meta = body_json(send(&router, get("/v1/meta")).await).await;
    assert_eq!(meta["features"]["githubLookup"], false);

    let router = common::router(lookup_config(&gh.uri()));
    let meta = body_json(send(&router, get("/v1/meta")).await).await;
    assert_eq!(meta["features"]["githubLookup"], true);
    assert!(!meta.to_string().contains("CANARY"));
}

#[tokio::test]
async fn low_budget_is_503_with_retry_after_until_reset() {
    let gh = MockServer::start().await;
    let reset = unix_now() + 120;
    let low = |body: Value| {
        ResponseTemplate::new(200)
            .set_body_json(body)
            .insert_header("x-ratelimit-remaining", "150")
            .insert_header("x-ratelimit-reset", reset.to_string().as_str())
    };
    Mock::given(method("POST"))
        .and(body_string_contains("UnwrappedSnapshot"))
        .respond_with(low(first_answer()))
        .expect(1)
        .mount(&gh)
        .await;
    Mock::given(method("POST"))
        .and(body_string_contains("UnwrappedFollowUp"))
        .respond_with(low(follow_up_answer()))
        .expect(1)
        .mount(&gh)
        .await;
    let router = common::router(lookup_config(&gh.uri()));
    // The lookup that reports the low budget still completes.
    let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
    assert_eq!(res.status(), StatusCode::OK);
    // A new login is refused without calling GitHub.
    let res = send(&router, get("/v1/github/users/someone-else/snapshot")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    let wait = retry_after(&res);
    assert!((100..=120).contains(&wait), "retry-after {wait}");
    assert_eq!(problem_slug(res).await, "unavailable");
    // Cached answers are still served.
    let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn github_rate_limits_become_503() {
    for template in [
        ResponseTemplate::new(403).insert_header("retry-after", "42"),
        ResponseTemplate::new(429).insert_header("retry-after", "42"),
        ResponseTemplate::new(200).set_body_json(json!({
            "data": null, "errors": [{"type": "RATE_LIMITED", "message": "API rate limit exceeded"}]
        })),
    ] {
        let gh = MockServer::start().await;
        Mock::given(method("POST"))
            .respond_with(template)
            .expect(1)
            .mount(&gh)
            .await;
        let router = common::router(lookup_config(&gh.uri()));
        let res = send(&router, get("/v1/github/users/octo-cat/snapshot")).await;
        assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert!(retry_after(&res) >= 1);
        // Further lookups wait without calling GitHub again (expect(1)).
        let res = send(&router, get("/v1/github/users/octo-dog/snapshot")).await;
        assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    }
}

#[tokio::test]
async fn per_ip_limit_is_429_after_the_burst() {
    let gh = MockServer::start().await;
    let router = common::router(lookup_config(&gh.uri()));
    // Invalid logins never reach GitHub but still count against the bucket.
    for _ in 0..10 {
        let res = send(&router, get("/v1/github/users/-/snapshot")).await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    }
    let res = send(&router, get("/v1/github/users/-/snapshot")).await;
    assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(retry_after(&res) >= 1);
    // Another client has its own bucket.
    let res = send(
        &router,
        common::from_peer(get("/v1/github/users/-/snapshot"), "198.51.100.7"),
    )
    .await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn cors_preflight_and_response_for_the_lookup() {
    let gh = MockServer::start().await;
    mount_ok(&gh, 1, Duration::ZERO).await;
    let router = common::router(lookup_config(&gh.uri()));
    let preflight = Request::options("/v1/github/users/octo-cat/snapshot")
        .header("origin", "http://localhost:5173")
        .header("access-control-request-method", "GET")
        .body(Body::empty())
        .unwrap();
    let res = send(&router, preflight).await;
    assert!(res.status().is_success(), "{}", res.status());
    assert_eq!(
        header(&res, "access-control-allow-origin"),
        Some("http://localhost:5173")
    );
    assert!(
        header(&res, "access-control-allow-methods")
            .unwrap()
            .contains("GET")
    );
    assert_eq!(header(&res, "access-control-allow-credentials"), None);

    let denied = Request::options("/v1/github/users/octo-cat/snapshot")
        .header("origin", "https://evil.example")
        .header("access-control-request-method", "GET")
        .body(Body::empty())
        .unwrap();
    let res = send(&router, denied).await;
    assert_eq!(header(&res, "access-control-allow-origin"), None);

    let actual = Request::get("/v1/github/users/octo-cat/snapshot")
        .header("origin", "http://localhost:5173")
        .body(Body::empty())
        .unwrap();
    let res = send(&router, actual).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        header(&res, "access-control-allow-origin"),
        Some("http://localhost:5173")
    );
    assert_eq!(header(&res, "access-control-allow-credentials"), None);
}
