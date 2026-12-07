//! `GET /v1/github/users/{login}/commits` against a wiremock GitHub GraphQL endpoint.
//!
//! Parity: the repos and history answers are the web's recorded fixture
//! (`apps/web/src/auth/fixtures/github-commits.json`, what `fetchCommits` in
//! apps/web/src/auth/commits.ts reads after OAuth), reshaped to `user(login:)`. For a public repo
//! the server must return exactly the `RepoMeta` and `CommitNode`s that `fetchCommits` returns,
//! so the web can pass them to `gitFromCommits` unchanged.

mod common;

use std::collections::{HashMap, HashSet};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::body::Body;
use axum::http::{Request, Response, StatusCode};
use common::{body_json, from_peer, header, send};
use serde_json::{Value, json};
use unwrapped_api::AppState;
use unwrapped_api::config::{Config, Secret};
use unwrapped_api::github::public_commits::{
    COMMITS_BURST, MAX_COMMITS, MAX_PAGES_PER_REPO, REPOS_PER_QUERY,
};
use wiremock::matchers::{body_string_contains, header as has_header, method, path};
use wiremock::{Mock, MockServer, Respond, ResponseTemplate};

const TOKEN: &str = "CANARY-LOOKUP-TOKEN";

fn recorded() -> Value {
    let text = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../apps/web/src/auth/fixtures/github-commits.json"
    ))
    .expect("read the web's recorded commits fixture");
    serde_json::from_str(&text).unwrap()
}

/// The recorded repos answer as `user(login:)` returns it: `viewer` renamed, `login` added.
fn repos_answer() -> Value {
    let mut viewer = recorded()["graphqlRepos"]["data"]["viewer"].clone();
    viewer["login"] = json!("octo-cat");
    json!({ "data": { "user": viewer } })
}

/// The recorded repo list, by name.
fn recorded_repo(name: &str) -> Value {
    recorded()["graphqlRepos"]["data"]["viewer"]["contributionsCollection"]
        ["commitContributionsByRepository"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["repository"].clone())
        .find(|r| r["nameWithOwner"] == name)
        .unwrap()
}

/// The recorded history of the public repo (alias `r1` in the recording), as alias `r0`: the
/// server never asks for the private one.
fn demo_history_answer() -> Value {
    json!({ "data": { "r0": recorded()["graphqlCommits"]["data"]["r1"].clone() } })
}

fn demo_commits() -> Value {
    recorded()["graphqlCommits"]["data"]["r1"]["defaultBranchRef"]["target"]["history"]["nodes"]
        .clone()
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

async fn history_requests(gh: &MockServer) -> Vec<String> {
    gh.received_requests()
        .await
        .unwrap()
        .iter()
        .map(|r| String::from_utf8_lossy(&r.body).into_owned())
        .filter(|b| b.contains("UnwrappedCommits"))
        .collect()
}

/// Mounts the recorded repos and the public repo's history, each expected `times` times.
async fn mount_recorded(gh: &MockServer, times: u64, delay: Duration) {
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(body_string_contains("UnwrappedRepos"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_json(repos_answer())
                .set_delay(delay),
        )
        .expect(times)
        .mount(gh)
        .await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(body_string_contains("UnwrappedCommits"))
        .respond_with(ResponseTemplate::new(200).set_body_json(demo_history_answer()))
        .expect(times)
        .mount(gh)
        .await;
}

// ---------------------------------------------------------------------------------------------
// A fake GitHub for paging: repos with a number of commits each, served 100 a page.

/// `repos`: (node id, commits). Answers the repos query with them (all public) and each history
/// alias with the page its cursor names. Every answer reports `remaining` points left.
struct FakeGithub {
    repos: Vec<(&'static str, usize)>,
    remaining: u64,
}

impl FakeGithub {
    fn new(repos: &[(&'static str, usize)]) -> Self {
        Self {
            repos: repos.to_vec(),
            remaining: 4999,
        }
    }

    fn repos_answer(&self) -> Value {
        let list: Vec<Value> = self
            .repos
            .iter()
            .map(|(id, _)| {
                json!({ "repository": {
                    "id": id, "nameWithOwner": format!("octo-cat/{id}"), "isPrivate": false,
                    "createdAt": "2025-01-01T00:00:00Z",
                    "languages": { "edges": [{ "size": 10, "node": { "name": "Rust" } }] }
                }})
            })
            .collect();
        json!({ "data": { "user": {
            "id": "U_octo", "login": "octo-cat",
            "contributionsCollection": { "commitContributionsByRepository": list }
        }}})
    }

    fn history_answer(&self, query: &str) -> Value {
        let commits: HashMap<&str, usize> = self.repos.iter().copied().collect();
        let mut data = serde_json::Map::new();
        for line in query.lines() {
            let Some((alias, rest)) = line.trim().split_once(": node(id: \"") else {
                continue;
            };
            let id = rest.split('"').next().unwrap();
            let page: usize = rest.split_once("after: \"").map_or(0, |(_, a)| {
                a.split('"').next().unwrap()[id.len() + 1..]
                    .parse()
                    .unwrap()
            });
            let total = commits[id];
            let start = (page * 100).min(total);
            let end = (start + 100).min(total);
            let has_next = end < total;
            let tag = id.replace('_', "");
            let nodes: Vec<Value> = (start..end)
                .map(|i| {
                    json!({
                        "oid": format!("{tag}n{i}"),
                        "author": { "date": "2026-06-01T12:00:00+08:00" },
                        "additions": 1, "deletions": 0,
                        "messageHeadline": "wip", "parents": { "totalCount": 1 }
                    })
                })
                .collect();
            data.insert(
                alias.to_owned(),
                json!({ "defaultBranchRef": { "target": { "history": {
                    "pageInfo": {
                        "hasNextPage": has_next,
                        "endCursor": has_next.then(|| format!("{id}:{}", page + 1)),
                    },
                    "nodes": nodes,
                }}}}),
            );
        }
        json!({ "data": data })
    }
}

impl Respond for FakeGithub {
    fn respond(&self, request: &wiremock::Request) -> ResponseTemplate {
        let body: Value = serde_json::from_slice(&request.body).unwrap();
        let query = body["query"].as_str().unwrap();
        let answer = if query.contains("UnwrappedRepos") {
            self.repos_answer()
        } else {
            self.history_answer(query)
        };
        ResponseTemplate::new(200)
            .set_body_json(answer)
            .insert_header("x-ratelimit-remaining", self.remaining.to_string().as_str())
            .insert_header("x-ratelimit-reset", (unix_now() + 600).to_string().as_str())
    }
}

async fn mount_fake(gh: &MockServer, fake: FakeGithub) {
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .respond_with(fake)
        .mount(gh)
        .await;
}

fn oids(body: &Value, repo: usize) -> Vec<String> {
    body["commits"][repo]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["oid"].as_str().unwrap().to_owned())
        .collect()
}

// ---------------------------------------------------------------------------------------------

#[tokio::test]
async fn lookup_returns_public_repos_and_their_commits() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(has_header(
            "authorization",
            format!("Bearer {TOKEN}").as_str(),
        ))
        .and(body_string_contains("UnwrappedRepos"))
        .and(body_string_contains("user(login: $login)"))
        .and(body_string_contains(r#""login":"Octo-Cat""#))
        .and(body_string_contains(r#""from":"2026-01-01T00:00:00Z""#))
        .and(body_string_contains(r#""to":"2026-12-31T23:59:59Z""#))
        .respond_with(ResponseTemplate::new(200).set_body_json(repos_answer()))
        .expect(1)
        .mount(&gh)
        .await;
    // The history is asked for the public repo only, by the user's id, over the padded window.
    Mock::given(method("POST"))
        .and(body_string_contains("R_secret"))
        .respond_with(ResponseTemplate::new(500))
        .with_priority(1)
        .expect(0)
        .mount(&gh)
        .await;
    Mock::given(method("POST"))
        .and(path("/graphql"))
        .and(has_header(
            "authorization",
            format!("Bearer {TOKEN}").as_str(),
        ))
        .and(body_string_contains("UnwrappedCommits"))
        .and(body_string_contains(r#"r0: node(id: \"R_demo\")"#))
        .and(body_string_contains(r#""author":"U_octo""#))
        .and(body_string_contains(r#""since":"2025-12-30T00:00:00Z""#))
        .and(body_string_contains(r#""until":"2027-01-02T00:00:00Z""#))
        .respond_with(ResponseTemplate::new(200).set_body_json(demo_history_answer()))
        .expect(1)
        .mount(&gh)
        .await;

    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/Octo-Cat/commits?year=2026")).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "content-type"), Some("application/json"));
    assert_eq!(header(&res, "cache-control"), Some("private, max-age=300"));
    let body = body_json(res).await;
    assert_eq!(body["login"], "octo-cat");
    assert_eq!(body["year"], 2026);
    assert_eq!(body["truncated"], false);
    // Exactly what fetchCommits returns for the public repo; the private one is gone.
    assert_eq!(
        body["repos"],
        json!([recorded_repo("octo-cat/unwrapped-demo")])
    );
    assert_eq!(body["commits"], json!([demo_commits()]));
    assert!(!body.to_string().contains("secret"));
    let fetched_at = body["fetchedAt"].as_str().unwrap();
    assert_eq!(fetched_at.len(), 24, "{fetched_at}");
    assert!(fetched_at.ends_with('Z') && fetched_at.as_bytes()[19] == b'.');
}

#[tokio::test]
async fn headlines_are_cut_and_unusable_commits_dropped() {
    let gh = MockServer::start().await;
    let mut repos = repos_answer();
    repos["data"]["user"]["contributionsCollection"]["commitContributionsByRepository"]
        .as_array_mut()
        .unwrap()
        .push(json!({ "repository": null }));
    Mock::given(body_string_contains("UnwrappedRepos"))
        .respond_with(ResponseTemplate::new(200).set_body_json(repos))
        .mount(&gh)
        .await;
    let long = "x".repeat(500);
    Mock::given(body_string_contains("UnwrappedCommits"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(json!({ "data": { "r0": {
                "defaultBranchRef": { "target": { "history": {
                    "pageInfo": { "hasNextPage": false, "endCursor": null },
                    "nodes": [
                        { "oid": "a1", "author": { "date": "2026-02-02T10:00:00+09:00" },
                          "additions": 1, "deletions": 2, "messageHeadline": long,
                          "parents": { "totalCount": 1 } },
                        null,
                        { "oid": "a2", "author": null, "additions": 1, "deletions": 0,
                          "messageHeadline": "no author", "parents": { "totalCount": 1 } },
                        { "oid": "a3", "author": { "date": null }, "additions": 1, "deletions": 0,
                          "messageHeadline": "no date", "parents": { "totalCount": 1 } }
                    ]
                }}}
            }}})),
        )
        .mount(&gh)
        .await;
    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    let body = body_json(res).await;
    assert_eq!(body["repos"].as_array().unwrap().len(), 1);
    assert_eq!(oids(&body, 0), ["a1"]);
    assert_eq!(
        body["commits"][0][0]["messageHeadline"]
            .as_str()
            .unwrap()
            .len(),
        120
    );
}

#[tokio::test]
async fn pages_follow_their_own_cursor_up_to_the_page_cap() {
    let gh = MockServer::start().await;
    // R_big has more than MAX_PAGES_PER_REPO pages; R_two two and a bit; R_one one.
    mount_fake(
        &gh,
        FakeGithub::new(&[("R_big", 1234), ("R_two", 205), ("R_one", 7)]),
    )
    .await;
    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    let body = body_json(res).await;
    let cap = MAX_PAGES_PER_REPO as usize * 100;
    let big = oids(&body, 0);
    assert_eq!(big.len(), cap);
    assert_eq!(
        big.iter().collect::<HashSet<_>>().len(),
        cap,
        "a page twice"
    );
    assert_eq!(oids(&body, 1).len(), 205);
    assert_eq!(oids(&body, 2).len(), 7);
    // R_big still had pages: the answer says so, and is kept as long as a whole one.
    assert_eq!(body["truncated"], true);
    // First query: all three repos; then R_big pages 2..10 and R_two pages 2 and 3, sharing
    // queries while both have pages left.
    let queries = history_requests(&gh).await;
    assert!(queries[0].contains("r2: node"), "{}", queries[0]);
    assert!(
        queries
            .iter()
            .all(|q| q.matches(": node(id:").count() <= REPOS_PER_QUERY)
    );
    assert_eq!(queries.len(), 1 + (MAX_PAGES_PER_REPO as usize - 1));
}

#[tokio::test]
async fn reading_stops_after_max_commits() {
    let gh = MockServer::start().await;
    let repos: Vec<(&'static str, usize)> = ["R_a", "R_b", "R_c", "R_d", "R_e", "R_f", "R_g"]
        .into_iter()
        .map(|id| (id, 1000))
        .collect();
    mount_fake(&gh, FakeGithub::new(&repos)).await;
    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    let body = body_json(res).await;
    let total: usize = (0..repos.len()).map(|i| oids(&body, i).len()).sum();
    // Queries in flight when the count passes MAX_COMMITS still land, as in commits.ts.
    assert!(
        (MAX_COMMITS..repos.len() * 1000).contains(&total),
        "{total}"
    );
    assert_eq!(body["truncated"], true);
}

#[tokio::test]
async fn a_failure_after_the_repo_list_returns_what_was_read() {
    let gh = MockServer::start().await;
    // Second pages fail; first pages come from the fake.
    Mock::given(body_string_contains("after: "))
        .respond_with(ResponseTemplate::new(502).set_body_string("CANARY boom"))
        .with_priority(1)
        .expect(1)
        .mount(&gh)
        .await;
    mount_fake(&gh, FakeGithub::new(&[("R_a", 250), ("R_b", 3)])).await;
    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "cache-control"), Some("private, max-age=60"));
    let body = body_json(res).await;
    assert_eq!(body["truncated"], true);
    assert_eq!(oids(&body, 0).len(), 100);
    assert_eq!(oids(&body, 1).len(), 3);
    assert!(!body.to_string().contains("CANARY"));
    // Kept for a short while: a retry right away does not call GitHub again.
    let before = gh.received_requests().await.unwrap().len();
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(header(&res, "cache-control"), Some("private, max-age=60"));
    assert_eq!(gh.received_requests().await.unwrap().len(), before);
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
        let res = send(&router, get("/v1/github/users/nope/commits?year=2026")).await;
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
    let too_late = format!("/v1/github/users/octo/commits?year={}", current + 1);
    let too_long = format!("/v1/github/users/{}/commits", "a".repeat(40));
    let cases = [
        "/v1/github/users/-octo/commits",
        "/v1/github/users/octo-/commits",
        "/v1/github/users/oc--to/commits",
        "/v1/github/users/oc_to/commits",
        "/v1/github/users/oc%2Eto/commits",
        "/v1/github/users/%C3%BC/commits",
        too_long.as_str(),
        "/v1/github/users/octo/commits?year=2007",
        "/v1/github/users/octo/commits?year=abc",
        "/v1/github/users/octo/commits?year=",
        too_late.as_str(),
    ];
    for (i, uri) in cases.into_iter().enumerate() {
        // Each from its own address, so the per-IP limit never interferes.
        let req = from_peer(get(uri), &format!("198.51.100.{}", i + 1));
        let router = common::router(lookup_config(&gh.uri()));
        let res = send(&router, req).await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST, "{uri}");
        assert_eq!(problem_slug(res).await, "bad-request", "{uri}");
    }
}

#[tokio::test]
async fn second_request_is_served_from_cache() {
    let gh = MockServer::start().await;
    mount_recorded(&gh, 1, Duration::ZERO).await;
    let router = common::router(lookup_config(&gh.uri()));
    let a = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(a.status(), StatusCode::OK);
    let a = body_json(a).await;
    // Another spelling of the same login and the explicit default year: same key.
    let b = send(&router, get("/v1/github/users/OCTO-CAT/commits?year=2026")).await;
    assert_eq!(b.status(), StatusCode::OK);
    assert_eq!(header(&b, "cache-control"), Some("private, max-age=300"));
    assert_eq!(a, body_json(b).await, "fetchedAt included");
    // wiremock verifies `expect(1)` on drop.
}

#[tokio::test]
async fn concurrent_requests_share_one_lookup() {
    let gh = MockServer::start().await;
    mount_recorded(&gh, 1, Duration::from_millis(300)).await;
    let router = common::router(lookup_config(&gh.uri()));
    let mut tasks = tokio::task::JoinSet::new();
    for i in 0..6 {
        let router = router.clone();
        let login = if i % 2 == 0 { "octo-cat" } else { "Octo-Cat" };
        let req = from_peer(
            get(&format!("/v1/github/users/{login}/commits")),
            &format!("203.0.113.{}", i + 1),
        );
        tasks.spawn(async move { send(&router, req).await.status() });
    }
    let statuses = tasks.join_all().await;
    assert_eq!(statuses, vec![StatusCode::OK; 6]);
}

#[tokio::test]
async fn a_failed_repo_list_is_502_and_not_cached() {
    for template in [
        ResponseTemplate::new(500).set_body_string("CANARY boom"),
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
            let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
            assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
            let p = body_json(res).await;
            assert!(p["type"].as_str().unwrap().ends_with("/upstream"));
            assert!(!p.to_string().contains("CANARY"));
        }
    }
}

#[tokio::test]
async fn no_repo_list_in_time_is_503() {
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
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!(retry_after(&res) >= 1);
    assert_eq!(problem_slug(res).await, "unavailable");
}

#[tokio::test]
async fn a_slow_history_page_returns_what_was_read() {
    let gh = MockServer::start().await;
    Mock::given(body_string_contains("after: "))
        .respond_with(ResponseTemplate::new(200).set_delay(Duration::from_secs(3)))
        .with_priority(1)
        .mount(&gh)
        .await;
    mount_fake(&gh, FakeGithub::new(&[("R_a", 150)])).await;
    let mut state = AppState::new(lookup_config(&gh.uri()), common::unreachable_db());
    state.http = reqwest::Client::builder()
        .timeout(Duration::from_millis(500))
        .build()
        .unwrap();
    let (router, _) = unwrapped_api::app(state);
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    let body = body_json(res).await;
    assert_eq!(body["truncated"], true);
    assert_eq!(oids(&body, 0).len(), 100);
}

#[tokio::test]
async fn no_token_is_503() {
    let gh = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&gh)
        .await;
    let mut c = lookup_config(&gh.uri());
    c.github_lookup_token = None;
    let router = common::router(c);
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!(retry_after(&res) >= 1);
    assert_eq!(problem_slug(res).await, "unavailable");
}

#[tokio::test]
async fn a_low_budget_stops_commits_first_and_keeps_snapshots_going() {
    let gh = MockServer::start().await;
    let mut fake = FakeGithub::new(&[("R_a", 5)]);
    // Between the snapshot floor (200) and the commits floor (1,000).
    fake.remaining = 900;
    mount_fake(&gh, fake).await;
    Mock::given(body_string_contains("UnwrappedSnapshot"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "data": {"user": null}
        })))
        .with_priority(1)
        .expect(1)
        .mount(&gh)
        .await;
    let router = common::router(lookup_config(&gh.uri()));
    // The lookup that reports the budget completes.
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(body_json(res).await["truncated"], false);
    // A new commits lookup is refused without calling GitHub, until the reset.
    let before = gh.received_requests().await.unwrap().len();
    let res = send(&router, get("/v1/github/users/someone-else/commits")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    // Until the reset GitHub reported (600 s ahead).
    let wait = retry_after(&res);
    assert!((500..=601).contains(&wait), "{wait}");
    assert_eq!(gh.received_requests().await.unwrap().len(), before);
    // The cheaper snapshot lookups still go on (this one finds no such user).
    let res = send(&router, get("/v1/github/users/someone-else/snapshot")).await;
    assert_eq!(res.status(), StatusCode::NOT_FOUND);
    // Cached commits are still served.
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn github_limits_stop_the_reading_and_every_lookup() {
    let gh = MockServer::start().await;
    Mock::given(body_string_contains("after: "))
        .respond_with(ResponseTemplate::new(403).insert_header("retry-after", "42"))
        .with_priority(1)
        .expect(1)
        .mount(&gh)
        .await;
    mount_fake(&gh, FakeGithub::new(&[("R_a", 150)])).await;
    let router = common::router(lookup_config(&gh.uri()));
    let res = send(&router, get("/v1/github/users/octo-cat/commits")).await;
    assert_eq!(res.status(), StatusCode::OK);
    let body = body_json(res).await;
    assert_eq!(
        (body["truncated"].clone(), oids(&body, 0).len()),
        (json!(true), 100)
    );
    // The guard is shared: a snapshot now waits too, without calling GitHub.
    let before = gh.received_requests().await.unwrap().len();
    let res = send(&router, get("/v1/github/users/octo-dog/snapshot")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!((1..=42).contains(&retry_after(&res)));
    let res = send(&router, get("/v1/github/users/octo-dog/commits")).await;
    assert_eq!(res.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(gh.received_requests().await.unwrap().len(), before);
}

#[tokio::test]
async fn per_ip_limit_is_429_after_the_burst() {
    let gh = MockServer::start().await;
    let router = common::router(lookup_config(&gh.uri()));
    // Invalid logins never reach GitHub but still count against the bucket.
    for _ in 0..COMMITS_BURST {
        let res = send(&router, get("/v1/github/users/-/commits")).await;
        assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    }
    let res = send(&router, get("/v1/github/users/-/commits")).await;
    assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(retry_after(&res) >= 1);
    // The snapshot route has its own bucket, and another client its own.
    let res = send(&router, get("/v1/github/users/-/snapshot")).await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    let res = send(
        &router,
        from_peer(get("/v1/github/users/-/commits"), "198.51.100.7"),
    )
    .await;
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn cors_preflight_for_the_commits_lookup() {
    let gh = MockServer::start().await;
    let router = common::router(lookup_config(&gh.uri()));
    let preflight = Request::options("/v1/github/users/octo-cat/commits")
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
    assert_eq!(header(&res, "access-control-allow-credentials"), None);
}
