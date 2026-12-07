//! `GET /v1/github/users/{login}/commits`: a user's commits of the year in public repos, read
//! with the server's scope-less `GITHUB_LOOKUP_TOKEN`, for people who do not sign in to GitHub.
//!
//! A port of `fetchCommits` in `apps/web/src/auth/commits.ts`: the same repos query, rooted at
//! `user(login:)` instead of `viewer`, the same batched history queries and the same bounds. The
//! answer carries `RepoMeta[]` and `CommitNode[][]` with that file's field names, so the web turns
//! it into the git module with the `gitFromCommits` it runs after OAuth.
//!
//! With a token that has no scopes GitHub lists public contributions only; a repo that is not
//! public is dropped here as well. Privacy and load as in [`super::lookup`]: the login is never
//! logged or stored beyond the in-memory cache, nothing is written to the database, concurrent
//! misses share one lookup, and the shared budget guard applies, with a higher floor
//! ([`COMMITS_BUDGET_FLOOR`]) to start one, because a lookup costs far more than a snapshot.
//!
//! The whole lookup has [`COMMITS_TIMEOUT`]. Once the repo list is read the answer is always a
//! 200: reaching the deadline, a GitHub failure or GitHub's limits stop the reading, and what was
//! read so far comes back with `truncated: true` (kept for [`PARTIAL_TTL`] only).

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::extract::rejection::QueryRejection;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderValue, header};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use futures_util::future::try_join_all;
use serde::{Deserialize, Serialize};
use time::{Date, Month, OffsetDateTime};
use tokio::time::{Instant, timeout_at};
use utoipa::ToSchema;

use super::lookup::{
    BUDGET_FLOOR, CACHE_TTL, Cached, DEFAULT_RETRY, GraphqlBody, LookupRuntime, Outcome, YearQuery,
    graphql, valid_login, validate,
};
use super::snapshot::iso_millis;
use crate::AppState;
use crate::config::Secret;
use crate::error::{ApiError, Problem};

/// Repos with commit contributions in the year, up to [`REPOS_PER_WINDOW`] (GitHub's cap).
/// `REPOS_QUERY` of commits.ts, with `user(login:)` for `viewer` and `login` added.
pub const REPOS_QUERY: &str = r"query UnwrappedRepos($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    id
    login
    contributionsCollection(from: $from, to: $to) {
      commitContributionsByRepository(maxRepositories: 100) {
        contributions {
          totalCount
        }
        repository {
          id
          nameWithOwner
          isPrivate
          createdAt
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
        }
      }
    }
  }
}";

/// Details of repos by node id, up to [`IDS_PER_QUERY`]: `REPO_META_QUERY` of commits.ts.
pub const REPO_META_QUERY: &str = r"query UnwrappedRepoMeta($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Repository {
      id
      nameWithOwner
      isPrivate
      createdAt
      languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
        edges {
          size
          node {
            name
          }
        }
      }
    }
  }
}";

/// Most repos read for a year, the ones with the most commits first: `MAX_REPOS` of commits.ts.
pub const MAX_REPOS: usize = 500;
/// GitHub's cap on `commitContributionsByRepository` for one time window (the
/// `maxRepositories` of the queries). A window that lists this many is read again in parts.
pub const REPOS_PER_WINDOW: usize = 100;
/// Windows per window query, and ids per repo-details query, as in commits.ts.
pub const WINDOWS_PER_QUERY: usize = 12;
pub const IDS_PER_QUERY: usize = 100;

/// Repos per history query, pages per repo and commits overall: the bounds of commits.ts.
pub const REPOS_PER_QUERY: usize = 5;
pub const MAX_PAGES_PER_REPO: u32 = 10;
pub const MAX_COMMITS: usize = 6000;
/// History queries in flight at once, as in commits.ts.
pub const CONCURRENT_QUERIES: usize = 3;
/// Longest `messageHeadline` passed on, in characters. GitHub already cuts headlines near 72;
/// the web only matches fix and revert words in them.
pub const HEADLINE_MAX_CHARS: usize = 120;
/// Per-IP limit: burst 3, one more every 20 s. One lookup is up to dozens of GitHub calls.
pub const COMMITS_BURST: u32 = 3;
pub const COMMITS_PERIOD: Duration = Duration::from_secs(20);
/// The whole lookup. Past it the answer is what was read so far (503 if not even the repo list).
pub const COMMITS_TIMEOUT: Duration = Duration::from_secs(25);
/// A lookup starts only with this many points left; snapshots start down to [`BUDGET_FLOOR`].
/// One lookup costs up to about 200 points, so this keeps a reserve for the snapshots.
pub const COMMITS_BUDGET_FLOOR: u64 = 1000;
/// How long an answer cut short (deadline, failure, GitHub's limits) is served from memory, so a
/// retry a little later can read it whole.
pub const PARTIAL_TTL: Duration = Duration::from_secs(60);
/// Cache bound in pages of 100 commits (an answer weighs one per page, plus one): 200,000
/// commits, a few dozen MB. The hourly budget reads about 400,000 at most; typical answers weigh
/// under 5, so the bound still holds hundreds of them.
pub const COMMITS_CACHE_CAPACITY: usize = 2_000;
/// Ids and cursors go into the query text (JSON-escaped): anything longer is not GitHub's.
const MAX_OPAQUE_LEN: usize = 256;

// ---------------------------------------------------------------------------------------------
// Answer. Field names follow `RepoMeta` and `CommitNode` in apps/web/src/auth/commits.ts.

/// A public repo with the user's commits in the year: `RepoMeta` in apps/web/src/auth/commits.ts.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RepoMeta {
    /// GitHub's node id of the repo.
    pub id: String,
    pub name_with_owner: String,
    /// Always false: only public repos are listed.
    pub is_private: bool,
    #[schema(format = DateTime)]
    pub created_at: String,
    pub languages: RepoLanguages,
}

/// The repo's languages by size, largest first (at most 10).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct RepoLanguages {
    pub edges: Vec<LanguageEdge>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct LanguageEdge {
    /// Bytes of the language in the repo.
    pub size: u64,
    pub node: LanguageNode,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
pub struct LanguageNode {
    /// Linguist's name, e.g. "TypeScript".
    pub name: String,
}

/// One commit on a repo's default branch: `CommitNode` in apps/web/src/auth/commits.ts.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CommitNode {
    pub oid: String,
    pub author: CommitAuthor,
    pub additions: u32,
    pub deletions: u32,
    /// The subject, cut to 120 characters.
    #[schema(max_length = 120)]
    pub message_headline: String,
    pub parents: CommitParents,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct CommitAuthor {
    /// Author time with the author's offset, e.g. "2026-03-01T23:10:00+08:00".
    #[schema(format = DateTime)]
    pub date: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CommitParents {
    /// More than 1 is a merge.
    pub total_count: u32,
}

/// A user's commits of the year in public repos: what the web passes to `gitFromCommits`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PublicCommits {
    /// Canonical login as GitHub spells it.
    pub login: String,
    pub year: i32,
    /// Public repos with the user's commit contributions in `year`, the most commits first, at
    /// most 500.
    pub repos: Vec<RepoMeta>,
    /// `commits[i]` is the user's commits on the default branch of `repos[i]`, newest first,
    /// from Dec 30 of the year before to Jan 2 of the year after (the web keeps those of the
    /// year by each commit's own offset). Merges included.
    pub commits: Vec<Vec<CommitNode>>,
    /// True when commits were left unread: the year had more than 500 repos, a repo had more than
    /// 1,000 commits, the year passed 6,000, or the lookup was cut short by the 25 s deadline, a
    /// GitHub failure or GitHub's limits.
    pub truncated: bool,
    /// When GitHub was queried (a cached answer keeps its time).
    #[schema(format = DateTime)]
    pub fetched_at: String,
}

/// A lookup's answer as cached: the body, and whether it was cut short (shorter TTL).
pub struct Fetched {
    body: PublicCommits,
    cut_short: bool,
}

impl Cached for Fetched {
    const CAPACITY: usize = COMMITS_CACHE_CAPACITY;

    fn ttl(&self) -> Duration {
        if self.cut_short {
            PARTIAL_TTL
        } else {
            CACHE_TTL
        }
    }

    /// One per 100 commits (a GitHub page), plus one.
    fn weight(&self) -> usize {
        1 + self.body.commits.iter().map(Vec::len).sum::<usize>() / 100
    }
}

// ---------------------------------------------------------------------------------------------
// GitHub's answers (only the fields asked for; every one may be null).

#[derive(Deserialize)]
struct ReposData {
    user: Option<ReposUser>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReposUser {
    id: String,
    login: String,
    contributions_collection: ReposCollection,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReposCollection {
    commit_contributions_by_repository: Option<Vec<Option<RepoContribution>>>,
}

#[derive(Deserialize)]
struct RepoContribution {
    contributions: Option<Contributions>,
    repository: Option<RawRepo>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Contributions {
    total_count: Option<u64>,
}

/// `data` of a window query: `w<i>` aliases under `user`.
#[derive(Deserialize)]
struct WindowData {
    user: Option<HashMap<String, Option<ReposCollection>>>,
}

/// `data` of [`REPO_META_QUERY`].
#[derive(Deserialize)]
struct MetaData {
    nodes: Option<Vec<Option<RawRepo>>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawRepo {
    id: Option<String>,
    name_with_owner: Option<String>,
    is_private: Option<bool>,
    created_at: Option<String>,
    languages: Option<RawLanguages>,
}

#[derive(Deserialize)]
struct RawLanguages {
    edges: Option<Vec<Option<RawEdge>>>,
}

#[derive(Deserialize)]
struct RawEdge {
    size: Option<u64>,
    node: Option<LanguageNode>,
}

/// `data` of a history query: `r<i>` aliases.
type HistoryData = HashMap<String, Option<HistoryRepo>>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryRepo {
    default_branch_ref: Option<BranchRef>,
}

#[derive(Deserialize)]
struct BranchRef {
    target: Option<Target>,
}

/// `{}` when the branch points at something other than a commit.
#[derive(Deserialize)]
struct Target {
    history: Option<HistoryPage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryPage {
    page_info: Option<PageInfo>,
    nodes: Option<Vec<Option<RawCommit>>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PageInfo {
    has_next_page: bool,
    end_cursor: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawCommit {
    oid: Option<String>,
    author: Option<RawAuthor>,
    additions: Option<u32>,
    deletions: Option<u32>,
    message_headline: Option<String>,
    parents: Option<RawParents>,
}

#[derive(Deserialize)]
struct RawAuthor {
    date: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawParents {
    total_count: Option<u32>,
}

fn opaque_ok(s: &str) -> bool {
    !s.is_empty() && s.len() <= MAX_OPAQUE_LEN
}

/// commits.ts keeps a repo with an id and a name; this also needs it to say it is public.
fn repo_meta(raw: RawRepo) -> Option<RepoMeta> {
    if raw.is_private != Some(false) {
        return None;
    }
    let id = raw.id.filter(|id| opaque_ok(id))?;
    let name_with_owner = raw
        .name_with_owner
        .filter(|n| !n.is_empty() && n.len() <= 200)?;
    let created_at = raw.created_at.filter(|c| !c.is_empty() && c.len() <= 64)?;
    let edges = raw
        .languages
        .and_then(|l| l.edges)
        .unwrap_or_default()
        .into_iter()
        .flatten()
        .filter_map(|e| {
            let node = e
                .node
                .filter(|n| !n.name.is_empty() && n.name.len() <= 100)?;
            Some(LanguageEdge {
                size: e.size.unwrap_or(0),
                node,
            })
        })
        .take(10)
        .collect();
    Some(RepoMeta {
        id,
        name_with_owner,
        is_private: false,
        created_at,
        languages: RepoLanguages { edges },
    })
}

/// A commit the web can use: an object id and an author date (`gitFromCommits` skips the rest).
/// The id is only a key for counting a commit once; GitHub's are 40 hex digits.
fn commit_node(raw: RawCommit) -> Option<CommitNode> {
    let oid = raw
        .oid
        .filter(|o| (1..=64).contains(&o.len()) && o.bytes().all(|b| b.is_ascii_alphanumeric()))?;
    let date = raw
        .author
        .and_then(|a| a.date)
        .filter(|d| !d.is_empty() && d.len() <= 64)?;
    let mut message_headline = raw.message_headline.unwrap_or_default();
    if let Some((cut, _)) = message_headline.char_indices().nth(HEADLINE_MAX_CHARS) {
        message_headline.truncate(cut);
    }
    Some(CommitNode {
        oid,
        author: CommitAuthor { date },
        additions: raw.additions.unwrap_or(0),
        deletions: raw.deletions.unwrap_or(0),
        message_headline,
        parents: CommitParents {
            total_count: raw.parents.and_then(|p| p.total_count).unwrap_or(0),
        },
    })
}

// ---------------------------------------------------------------------------------------------
// The repo list past GitHub's cap: `listRepos` of commits.ts

/// A time window of whole UTC days, both ends included.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Window {
    from: Date,
    to: Date,
}

fn day(d: Date) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), u8::from(d.month()), d.day())
}

impl Window {
    fn year(year: i32) -> Option<Self> {
        Some(Self {
            from: Date::from_calendar_date(year, Month::January, 1).ok()?,
            to: Date::from_calendar_date(year, Month::December, 31).ok()?,
        })
    }

    /// Longer than a month: its months; up to a month: its days; a day: none (`splitWindow`).
    fn split(self) -> Vec<Self> {
        let days = (self.to - self.from).whole_days() + 1;
        let mut parts = Vec::new();
        let mut t = Some(self.from);
        while let Some(from) = t.filter(|f| *f <= self.to) {
            let end = if days > 31 {
                let (y, m) = (from.year(), from.month());
                Date::from_calendar_date(y, m, m.length(y)).unwrap_or(from)
            } else {
                from
            };
            let end = end.min(self.to);
            parts.push(Self { from, to: end });
            t = end.next_day();
        }
        if days > 1 { parts } else { Vec::new() }
    }
}

/// One window query: each window's repos (ids and commit counts only), as in commits.ts.
fn window_query(windows: &[Window]) -> String {
    let aliases = windows
        .iter()
        .enumerate()
        .map(|(i, w)| {
            format!(
                "w{i}: contributionsCollection(from: \"{}T00:00:00Z\", to: \"{}T23:59:59Z\") {{ commitContributionsByRepository(maxRepositories: {REPOS_PER_WINDOW}) {{ contributions {{ totalCount }} repository {{ id }} }} }}",
                day(w.from),
                day(w.to),
            )
        })
        .collect::<Vec<_>>()
        .join("\n      ");
    format!(
        "\n  query UnwrappedRepoWindows($login: String!) {{\n    user(login: $login) {{\n      {aliases}\n    }}\n  }}\n"
    )
}

/// A query of the repo listing, after the budget check; an error answer is an upstream error.
async fn list_query<T: serde::de::DeserializeOwned>(
    state: &AppState,
    runtime: &LookupRuntime,
    token: &Secret,
    query: &str,
    variables: serde_json::Value,
) -> Result<T, ApiError> {
    runtime.check_budget(BUDGET_FLOOR)?;
    let body: GraphqlBody<T> = graphql(state, runtime, token, query, variables).await?;
    match body.data {
        Some(data) if body.errors.is_empty() => Ok(data),
        _ => {
            tracing::warn!(
                errors = body.errors.len(),
                "github repo listing returned errors"
            );
            Err(unexpected())
        }
    }
}

/// The year's repos when the first list reached GitHub's cap: the year by month, a month at the
/// cap by day, counts added up, the most commits first. `known` holds the repos already read;
/// the rest are read by id. Returns the repos and whether more than [`MAX_REPOS`] were found.
async fn list_by_window(
    state: &AppState,
    runtime: &LookupRuntime,
    token: &Secret,
    login: &str,
    year: i32,
    mut known: HashMap<String, RepoMeta>,
) -> Result<(Vec<RepoMeta>, bool), ApiError> {
    let mut counts: HashMap<String, u64> = HashMap::new();
    // First-seen order breaks ties, as the stable sort in commits.ts does.
    let mut order: Vec<String> = Vec::new();
    let mut pending = Window::year(year).map(Window::split).unwrap_or_default();
    let variables = serde_json::json!({ "login": login });
    while !pending.is_empty() {
        let batches: Vec<&[Window]> = pending.chunks(WINDOWS_PER_QUERY).collect();
        let queries: Vec<String> = batches.iter().map(|b| window_query(b)).collect();
        let answers = try_join_all(
            queries
                .iter()
                .map(|q| list_query::<WindowData>(state, runtime, token, q, variables.clone())),
        )
        .await?;
        let mut next = Vec::new();
        for (batch, answer) in batches.iter().zip(answers) {
            let mut aliases = answer.user.unwrap_or_default();
            for (i, w) in batch.iter().enumerate() {
                let list: Vec<RepoContribution> = aliases
                    .remove(&format!("w{i}"))
                    .flatten()
                    .and_then(|c| c.commit_contributions_by_repository)
                    .unwrap_or_default()
                    .into_iter()
                    .flatten()
                    .collect();
                // A window at the cap is read again in parts; only uncut windows are counted.
                let parts = if list.len() >= REPOS_PER_WINDOW {
                    w.split()
                } else {
                    Vec::new()
                };
                if !parts.is_empty() {
                    next.extend(parts);
                    continue;
                }
                for c in list {
                    let Some(id) = c.repository.and_then(|r| r.id).filter(|id| opaque_ok(id))
                    else {
                        continue;
                    };
                    let n = c.contributions.and_then(|c| c.total_count).unwrap_or(0);
                    *counts.entry(id.clone()).or_insert_with(|| {
                        order.push(id);
                        0
                    }) += n;
                }
            }
        }
        pending = next;
    }
    let more = order.len() > MAX_REPOS;
    order.sort_by_key(|id| std::cmp::Reverse(counts[id]));
    order.truncate(MAX_REPOS);
    let missing: Vec<&String> = order.iter().filter(|id| !known.contains_key(*id)).collect();
    let found = try_join_all(missing.chunks(IDS_PER_QUERY).map(|ids| {
        list_query::<MetaData>(
            state,
            runtime,
            token,
            REPO_META_QUERY,
            serde_json::json!({ "ids": ids }),
        )
    }))
    .await?;
    for raw in found
        .into_iter()
        .flat_map(|m| m.nodes.unwrap_or_default())
        .flatten()
    {
        if let Some(meta) = repo_meta(raw) {
            known.insert(meta.id.clone(), meta);
        }
    }
    let repos = order.iter().filter_map(|id| known.remove(id)).collect();
    Ok((repos, more))
}

// ---------------------------------------------------------------------------------------------
// The history queries

/// Where a repo's next page starts.
#[derive(Debug, Clone)]
struct Cursor {
    /// Index into the repo list.
    index: usize,
    id: String,
    after: Option<String>,
    /// Pages read so far.
    pages: u32,
}

/// A JSON string literal, which is also a valid GraphQL one (`JSON.stringify` in commits.ts).
fn literal(s: &str) -> String {
    serde_json::Value::String(s.to_owned()).to_string()
}

/// One history query: up to [`REPOS_PER_QUERY`] repos, each from its own cursor.
fn history_query(batch: &[Cursor]) -> String {
    let aliases = batch
        .iter()
        .enumerate()
        .map(|(i, r)| {
            let after = r
                .after
                .as_deref()
                .map(|a| format!(", after: {}", literal(a)))
                .unwrap_or_default();
            format!(
                "r{i}: node(id: {id}) {{ ... on Repository {{ defaultBranchRef {{ target {{ ... on Commit {{ history(first: 100{after}, author: {{ id: $author }}, since: $since, until: $until) {{ pageInfo {{ hasNextPage endCursor }} nodes {{ oid author {{ date }} additions deletions messageHeadline parents(first: 2) {{ totalCount }} }} }} }} }} }} }} }}",
                id = literal(&r.id),
            )
        })
        .collect::<Vec<_>>()
        .join("\n    ");
    format!(
        "\n  query UnwrappedCommits($author: ID!, $since: GitTimestamp!, $until: GitTimestamp!) {{\n    {aliases}\n  }}\n"
    )
}

struct Progress {
    queue: VecDeque<Cursor>,
    commits: Vec<Vec<CommitNode>>,
    total: usize,
    /// A repo still had pages past MAX_PAGES_PER_REPO.
    capped: bool,
}

/// The history phase: what the workers share.
struct History<'a> {
    state: &'a AppState,
    runtime: &'a LookupRuntime,
    token: &'a Secret,
    variables: serde_json::Value,
    progress: Mutex<Progress>,
}

impl History<'_> {
    /// One of the CONCURRENT_QUERIES workers of `fetchCommits`: takes up to REPOS_PER_QUERY
    /// cursors, reads a page of each and queues the next ones, until the queue is empty (another
    /// worker may refill it) or MAX_COMMITS were read.
    async fn worker(&self) -> Result<(), ApiError> {
        loop {
            let batch: Vec<Cursor> = {
                let mut p = self.progress.lock().expect("progress lock");
                if p.queue.is_empty() || p.total >= MAX_COMMITS {
                    return Ok(());
                }
                let n = p.queue.len().min(REPOS_PER_QUERY);
                p.queue.drain(..n).collect()
            };
            // Another lookup may have spent the budget meanwhile.
            self.runtime.check_budget(BUDGET_FLOOR)?;
            let body: GraphqlBody<HistoryData> = graphql(
                self.state,
                self.runtime,
                self.token,
                &history_query(&batch),
                self.variables.clone(),
            )
            .await?;
            match body.data {
                Some(data) if body.errors.is_empty() => self.record(batch, data),
                _ => {
                    tracing::warn!(
                        errors = body.errors.len(),
                        "github history lookup returned errors"
                    );
                    return Err(ApiError::upstream(
                        "GitHub returned an unexpected response.",
                    ));
                }
            }
        }
    }

    /// Keeps a query's commits and queues each repo's next page.
    fn record(&self, batch: Vec<Cursor>, mut data: HistoryData) {
        let mut p = self.progress.lock().expect("progress lock");
        for (j, cursor) in batch.into_iter().enumerate() {
            let page = data
                .remove(&format!("r{j}"))
                .flatten()
                .and_then(|r| r.default_branch_ref)
                .and_then(|b| b.target)
                .and_then(|t| t.history);
            let (nodes, page_info) = page.map_or((None, None), |p| (p.nodes, p.page_info));
            let nodes: Vec<CommitNode> = nodes
                .unwrap_or_default()
                .into_iter()
                .flatten()
                .filter_map(commit_node)
                .collect();
            p.total += nodes.len();
            p.commits[cursor.index].extend(nodes);
            let pages = cursor.pages + 1;
            if let Some(PageInfo {
                has_next_page: true,
                end_cursor: Some(end),
            }) = page_info
                && opaque_ok(&end)
            {
                if pages < MAX_PAGES_PER_REPO {
                    p.queue.push_back(Cursor {
                        after: Some(end),
                        pages,
                        ..cursor
                    });
                } else {
                    p.capped = true;
                }
            }
        }
    }
}

fn no_answer() -> ApiError {
    ApiError::unavailable("GitHub did not answer in time; try again later.")
        .with_header(header::RETRY_AFTER, HeaderValue::from(DEFAULT_RETRY))
}

fn unexpected() -> ApiError {
    ApiError::upstream("GitHub returned an unexpected response.")
}

/// The repo list, then the history of each repo, as `fetchCommits` does.
/// `timeout` is [`COMMITS_TIMEOUT`] outside tests.
async fn fetch_commits(
    state: &AppState,
    runtime: &LookupRuntime,
    token: &Secret,
    login: &str,
    year: i32,
    timeout: Duration,
) -> Outcome<Fetched> {
    let deadline = Instant::now() + timeout;
    runtime.check_budget(COMMITS_BUDGET_FLOOR)?;
    let variables = serde_json::json!({
        "login": login,
        "from": format!("{year}-01-01T00:00:00Z"),
        "to": format!("{year}-12-31T23:59:59Z"),
    });
    let first: GraphqlBody<ReposData> = match timeout_at(
        deadline,
        graphql(state, runtime, token, REPOS_QUERY, variables),
    )
    .await
    {
        Ok(Ok(body)) => body,
        Ok(Err(failure)) if !failure.timed_out => return Err(failure.error),
        _ => {
            tracing::warn!(kind = "timeout", "github commits lookup read no repo list");
            return Err(no_answer());
        }
    };
    let user = match first.data {
        Some(ReposData { user: Some(user) }) if first.errors.is_empty() => user,
        Some(ReposData { user: None }) => {
            return Err(ApiError::not_found().with_detail("GitHub has no such user."));
        }
        _ => {
            tracing::warn!(
                errors = first.errors.len(),
                "github commits lookup returned errors"
            );
            return Err(unexpected());
        }
    };
    if !valid_login(&user.login) || !opaque_ok(&user.id) {
        tracing::warn!("github commits lookup returned an unexpected user");
        return Err(unexpected());
    }
    let first: Vec<RepoContribution> = user
        .contributions_collection
        .commit_contributions_by_repository
        .into_iter()
        .flatten()
        .flatten()
        .collect();
    let at_cap = first.len() >= REPOS_PER_WINDOW;
    let mut repos: Vec<RepoMeta> = Vec::new();
    for meta in first
        .into_iter()
        .filter_map(|c| c.repository)
        .filter_map(repo_meta)
    {
        if !repos.iter().any(|r| r.id == meta.id) {
            repos.push(meta);
        }
    }
    // Past GitHub's cap, the year is read again by window. If that fails or runs out of time,
    // GitHub's first list stays and the answer says it is incomplete.
    let mut repos_cut = false;
    if at_cap {
        let known = repos.iter().map(|r| (r.id.clone(), r.clone())).collect();
        match timeout_at(
            deadline,
            list_by_window(state, runtime, token, &user.login, year, known),
        )
        .await
        {
            Ok(Ok((all, more))) => {
                repos = all;
                repos_cut = more;
            }
            Ok(Err(e)) => {
                tracing::warn!(status = %e.status(), "github repo listing stopped early");
                repos_cut = true;
            }
            Err(_) => {
                tracing::warn!(kind = "timeout", "github repo listing reached the deadline");
                repos_cut = true;
            }
        }
    }

    // The window is padded by two days: the web filters each commit by its own offset.
    let history = History {
        state,
        runtime,
        token,
        variables: serde_json::json!({
            "author": user.id,
            "since": format!("{}-12-30T00:00:00Z", year - 1),
            "until": format!("{}-01-02T00:00:00Z", year + 1),
        }),
        progress: Mutex::new(Progress {
            queue: repos
                .iter()
                .enumerate()
                .map(|(index, r)| Cursor {
                    index,
                    id: r.id.clone(),
                    after: None,
                    pages: 0,
                })
                .collect(),
            commits: vec![Vec::new(); repos.len()],
            total: 0,
            capped: false,
        }),
    };
    let workers = try_join_all((0..CONCURRENT_QUERIES).map(|_| history.worker()));
    let cut_short = match timeout_at(deadline, workers).await {
        Ok(Ok(_)) => false,
        Ok(Err(e)) => {
            tracing::warn!(status = %e.status(), "github commits lookup stopped early");
            true
        }
        Err(_) => {
            tracing::warn!(
                kind = "timeout",
                "github commits lookup reached the deadline"
            );
            true
        }
    };
    let progress = history.progress.into_inner().expect("progress lock");
    let truncated = cut_short || repos_cut || progress.capped || !progress.queue.is_empty();
    Ok(Arc::new(Fetched {
        body: PublicCommits {
            login: user.login,
            year,
            repos,
            commits: progress.commits,
            truncated,
            fetched_at: iso_millis(OffsetDateTime::now_utc()),
        },
        cut_short: cut_short || repos_cut,
    }))
}

/// A user's commits of the year in public repos, read with the server's token.
///
/// For people who do not sign in to GitHub: the same repos and commits the web reads after OAuth
/// (`RepoMeta[]`, `CommitNode[][]`), public repos only. Cached for 10 minutes per (login, year);
/// the login is never logged or stored.
#[utoipa::path(
    get,
    path = "/github/users/{login}/commits",
    operation_id = "getGithubPublicCommits",
    tag = "core",
    params(
        ("login" = String, Path, description = "GitHub login, case-insensitive.", min_length = 1, max_length = 39, pattern = r"^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$"),
        ("year" = Option<i32>, Query, description = "Year of the commits; 2008 to the current year. Default 2026.", minimum = 2008),
    ),
    responses(
        (status = 200, description = "The year's commits in public repos; `truncated` when some were left unread.", body = PublicCommits, headers(("x-request-id" = String, description = "Request id for support; also exposed via CORS."), ("cache-control" = String, description = "private, max-age=300; max-age=60 when the lookup was cut short"))),
        (status = 400, description = "Invalid login or year.", body = Problem, content_type = "application/problem+json"),
        (status = 404, description = "GitHub has no such user.", body = Problem, content_type = "application/problem+json"),
        (status = 429, description = "Rate limited.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
        (status = 502, description = "GitHub failed before the repo list was read.", body = Problem, content_type = "application/problem+json"),
        (status = 503, description = "Lookup unavailable: no server token, GitHub's budget is low, or GitHub did not return the repo list in time.", body = Problem, content_type = "application/problem+json", headers(("Retry-After" = u32, description = "Seconds to wait before retrying."))),
    )
)]
pub(super) async fn get_public_commits(
    State(state): State<AppState>,
    Extension(runtime): Extension<Arc<LookupRuntime>>,
    Path(login): Path<String>,
    query: Result<Query<YearQuery>, QueryRejection>,
) -> Result<Response, ApiError> {
    let (year, token) = validate(&state, &login, query)?;
    let key = (login.to_ascii_lowercase(), year);
    let rt = Arc::clone(&runtime);
    let fetch =
        || async move { fetch_commits(&state, &rt, &token, &login, year, COMMITS_TIMEOUT).await };
    let fetched = runtime.commits.get_or_fetch(key, fetch).await?;

    let mut response = Json(&fetched.body).into_response();
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static(if fetched.cut_short {
            "private, max-age=60"
        } else {
            "private, max-age=300"
        }),
    );
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cursor(id: &str, after: Option<&str>) -> Cursor {
        Cursor {
            index: 0,
            id: id.to_owned(),
            after: after.map(str::to_owned),
            pages: 0,
        }
    }

    #[test]
    fn history_query_matches_the_web() {
        let q = history_query(&[cursor("R_1", None), cursor("R_\"2", Some("Y3Vy c29y"))]);
        assert!(q.contains(
            "query UnwrappedCommits($author: ID!, $since: GitTimestamp!, $until: GitTimestamp!) {"
        ));
        assert!(q.contains(r#"r0: node(id: "R_1") { ... on Repository { defaultBranchRef { target { ... on Commit { history(first: 100, author: { id: $author }, since: $since, until: $until) { pageInfo { hasNextPage endCursor } nodes { oid author { date } additions deletions messageHeadline parents(first: 2) { totalCount } } } } } } } }"#), "{q}");
        // Ids and cursors are escaped string literals.
        assert!(
            q.contains(r#"r1: node(id: "R_\"2") {"#)
                && q.contains(r#"history(first: 100, after: "Y3Vy c29y", author"#),
            "{q}"
        );
        assert_eq!(q.matches('{').count(), q.matches('}').count());
    }

    #[test]
    fn windows_split_into_months_then_days() {
        let year = Window::year(2028).unwrap();
        let months = year.split();
        assert_eq!(months.len(), 12);
        assert_eq!(
            (day(months[1].from), day(months[1].to)),
            ("2028-02-01".into(), "2028-02-29".into())
        );
        assert_eq!(day(months[11].to), "2028-12-31");
        let days = months[1].split();
        assert_eq!(days.len(), 29);
        assert!(days.iter().all(|d| d.from == d.to));
        assert!(days[0].split().is_empty());
        let q = window_query(&months[..2]);
        assert!(
            q.contains("query UnwrappedRepoWindows($login: String!)"),
            "{q}"
        );
        assert!(q.contains(r#"w1: contributionsCollection(from: "2028-02-01T00:00:00Z", to: "2028-02-29T23:59:59Z") { commitContributionsByRepository(maxRepositories: 100) { contributions { totalCount } repository { id } } }"#), "{q}");
        assert_eq!(q.matches('{').count(), q.matches('}').count());
        assert!(REPOS_QUERY.contains(&format!("maxRepositories: {REPOS_PER_WINDOW}")));
    }

    #[test]
    fn repos_that_are_not_public_are_dropped() {
        let raw = |private: Option<bool>| RawRepo {
            id: Some("R_1".into()),
            name_with_owner: Some("o/r".into()),
            is_private: private,
            created_at: Some("2025-01-01T00:00:00Z".into()),
            languages: None,
        };
        assert!(repo_meta(raw(Some(false))).is_some());
        assert!(repo_meta(raw(Some(true))).is_none());
        assert!(repo_meta(raw(None)).is_none());
        let mut no_id = raw(Some(false));
        no_id.id = Some(String::new());
        assert!(repo_meta(no_id).is_none());
    }

    #[test]
    fn commits_keep_what_the_web_reads() {
        let c = commit_node(RawCommit {
            oid: Some("a".repeat(40)),
            author: Some(RawAuthor {
                date: Some("2026-03-01T23:10:00+08:00".into()),
            }),
            additions: Some(3),
            deletions: None,
            message_headline: Some("修".repeat(300)),
            parents: Some(RawParents {
                total_count: Some(2),
            }),
        })
        .unwrap();
        assert_eq!(c.message_headline.chars().count(), HEADLINE_MAX_CHARS);
        assert_eq!((c.additions, c.deletions, c.parents.total_count), (3, 0, 2));
        let no_date = RawCommit {
            oid: Some("b".repeat(40)),
            author: Some(RawAuthor { date: None }),
            additions: None,
            deletions: None,
            message_headline: None,
            parents: None,
        };
        assert!(commit_node(no_date).is_none());
        let bad_oid = RawCommit {
            oid: Some("not-hex".into()),
            author: Some(RawAuthor {
                date: Some("2026-01-01T00:00:00Z".into()),
            }),
            additions: None,
            deletions: None,
            message_headline: None,
            parents: None,
        };
        assert!(commit_node(bad_oid).is_none());
    }

    // The deadline, shortened: the routes use COMMITS_TIMEOUT (25 s).

    use serde_json::json;
    use wiremock::matchers::body_string_contains;
    use wiremock::{Mock, MockServer, ResponseTemplate};

    fn state(gh: &MockServer) -> AppState {
        let mut config = crate::config::Config::for_tests();
        config.github_api_base = gh.uri().parse().unwrap();
        let db = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://unused:unused@localhost:1/unused")
            .unwrap();
        AppState::new(config, db)
    }

    fn page(oid: &str, next: Option<&str>) -> serde_json::Value {
        json!({ "data": { "r0": { "defaultBranchRef": { "target": { "history": {
            "pageInfo": { "hasNextPage": next.is_some(), "endCursor": next },
            "nodes": [{ "oid": oid, "author": { "date": "2026-04-01T09:00:00+08:00" },
                        "additions": 1, "deletions": 1, "messageHeadline": "x",
                        "parents": { "totalCount": 1 } }]
        }}}}}})
    }

    async fn mount_repos(gh: &MockServer, delay: Duration) {
        Mock::given(body_string_contains("UnwrappedRepos"))
            .respond_with(ResponseTemplate::new(200).set_delay(delay).set_body_json(
                json!({ "data": { "user": {
                    "id": "U_1", "login": "octo",
                    "contributionsCollection": { "commitContributionsByRepository": [
                        { "repository": { "id": "R_a", "nameWithOwner": "octo/a",
                          "isPrivate": false, "createdAt": "2025-01-01T00:00:00Z",
                          "languages": { "edges": [] } } }
                    ]}
                }}}),
            ))
            .mount(gh)
            .await;
    }

    #[tokio::test]
    async fn the_deadline_returns_what_was_read() {
        let gh = MockServer::start().await;
        mount_repos(&gh, Duration::ZERO).await;
        Mock::given(body_string_contains("after: "))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_delay(Duration::from_secs(5))
                    .set_body_json(page("b2", None)),
            )
            .with_priority(1)
            .mount(&gh)
            .await;
        Mock::given(body_string_contains("UnwrappedCommits"))
            .respond_with(ResponseTemplate::new(200).set_body_json(page("b1", Some("c1"))))
            .mount(&gh)
            .await;
        let (state, runtime) = (state(&gh), LookupRuntime::new());
        let started = std::time::Instant::now();
        let fetched = fetch_commits(
            &state,
            &runtime,
            &Secret::new("t"),
            "octo",
            2026,
            Duration::from_millis(800),
        )
        .await
        .unwrap();
        assert!(started.elapsed() < Duration::from_secs(3));
        assert!(fetched.cut_short && fetched.body.truncated);
        assert_eq!(fetched.ttl(), PARTIAL_TTL);
        let oids: Vec<&str> = fetched.body.commits[0]
            .iter()
            .map(|c| c.oid.as_str())
            .collect();
        assert_eq!(oids, ["b1"]);
    }

    #[tokio::test]
    async fn no_repo_list_by_the_deadline_is_503() {
        let gh = MockServer::start().await;
        mount_repos(&gh, Duration::from_secs(5)).await;
        let (state, runtime) = (state(&gh), LookupRuntime::new());
        let e = fetch_commits(
            &state,
            &runtime,
            &Secret::new("t"),
            "octo",
            2026,
            Duration::from_millis(300),
        )
        .await
        .err()
        .unwrap();
        assert_eq!(e.status(), axum::http::StatusCode::SERVICE_UNAVAILABLE);
        assert!(e.headers.iter().any(|(n, _)| n == header::RETRY_AFTER));
    }

    #[tokio::test]
    async fn a_whole_answer_is_kept_for_the_full_ttl() {
        let gh = MockServer::start().await;
        mount_repos(&gh, Duration::ZERO).await;
        Mock::given(body_string_contains("UnwrappedCommits"))
            .respond_with(ResponseTemplate::new(200).set_body_json(page("b1", None)))
            .mount(&gh)
            .await;
        let (state, runtime) = (state(&gh), LookupRuntime::new());
        let fetched = fetch_commits(
            &state,
            &runtime,
            &Secret::new("t"),
            "octo",
            2026,
            COMMITS_TIMEOUT,
        )
        .await
        .unwrap();
        assert!(!fetched.cut_short && !fetched.body.truncated);
        assert_eq!(fetched.ttl(), CACHE_TTL);
        // The cache bound counts pages of 100 commits.
        assert_eq!(fetched.weight(), 1);
        let mut body = fetched.body.clone();
        let one = body.commits[0][0].clone();
        body.commits = vec![vec![one.clone(); 150], vec![one; 99]];
        let fetched = Fetched {
            body,
            cut_short: false,
        };
        assert_eq!(fetched.weight(), 3);
    }

    /// 130 public repos with commits in January, repo `i` on day `i % 26 + 1` with `i + 1`
    /// commits; every window lists its repos, the most commits first, up to GitHub's cap.
    struct Windowed;

    impl Windowed {
        fn between(from: &str, to: &str) -> Vec<(String, u64)> {
            let mut list: Vec<(String, u64, String)> = (0..130u64)
                .map(|i| {
                    (
                        format!("R_{i}"),
                        i + 1,
                        format!("2026-01-{:02}", i % 26 + 1),
                    )
                })
                .filter(|(_, _, d)| d.as_str() >= &from[..10] && d.as_str() <= &to[..10])
                .collect();
            list.sort_by_key(|(_, n, _)| std::cmp::Reverse(*n));
            list.truncate(REPOS_PER_WINDOW);
            list.into_iter().map(|(id, n, _)| (id, n)).collect()
        }

        fn meta(id: &str) -> serde_json::Value {
            json!({ "id": id, "nameWithOwner": format!("octo/{id}"), "isPrivate": false,
                    "createdAt": "2025-01-01T00:00:00Z", "languages": { "edges": [] } })
        }
    }

    impl wiremock::Respond for Windowed {
        fn respond(&self, request: &wiremock::Request) -> ResponseTemplate {
            let body: serde_json::Value = serde_json::from_slice(&request.body).unwrap();
            let query = body["query"].as_str().unwrap();
            let answer = if query.contains("UnwrappedRepos(") {
                let list: Vec<_> = Self::between("2026-01-01", "2026-12-31")
                    .into_iter()
                    .map(|(id, n)| json!({ "contributions": { "totalCount": n }, "repository": Self::meta(&id) }))
                    .collect();
                json!({ "data": { "user": { "id": "U_1", "login": "octo",
                    "contributionsCollection": { "commitContributionsByRepository": list } } } })
            } else if query.contains("UnwrappedRepoWindows") {
                let mut user = serde_json::Map::new();
                for line in query.lines() {
                    let Some((alias, rest)) =
                        line.trim().split_once(": contributionsCollection(from: \"")
                    else {
                        continue;
                    };
                    let from = &rest[..10];
                    let to = &rest.split_once("to: \"").unwrap().1[..10];
                    let list: Vec<_> = Self::between(from, to)
                        .into_iter()
                        .map(|(id, n)| json!({ "contributions": { "totalCount": n }, "repository": { "id": id } }))
                        .collect();
                    user.insert(
                        alias.to_owned(),
                        json!({ "commitContributionsByRepository": list }),
                    );
                }
                json!({ "data": { "user": user } })
            } else if query.contains("UnwrappedRepoMeta") {
                let nodes: Vec<_> = body["variables"]["ids"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|id| Self::meta(id.as_str().unwrap()))
                    .collect();
                json!({ "data": { "nodes": nodes } })
            } else {
                json!({ "data": {} })
            };
            ResponseTemplate::new(200).set_body_json(answer)
        }
    }

    #[tokio::test]
    async fn a_year_past_the_cap_is_read_by_window() {
        let gh = MockServer::start().await;
        Mock::given(wiremock::matchers::any())
            .respond_with(Windowed)
            .mount(&gh)
            .await;
        let (state, runtime) = (state(&gh), LookupRuntime::new());
        let fetched = fetch_commits(
            &state,
            &runtime,
            &Secret::new("t"),
            "octo",
            2026,
            COMMITS_TIMEOUT,
        )
        .await
        .unwrap();
        let ids: Vec<&str> = fetched.body.repos.iter().map(|r| r.id.as_str()).collect();
        assert_eq!(ids.len(), 130);
        assert_eq!(ids[..3], ["R_129", "R_128", "R_127"]);
        assert!(!fetched.body.truncated);
        let bodies: Vec<String> = gh
            .received_requests()
            .await
            .unwrap()
            .iter()
            .map(|r| String::from_utf8_lossy(&r.body).into_owned())
            .collect();
        // Year, months (one query), January's days (three), the 30 repos not in the first list.
        assert_eq!(
            bodies
                .iter()
                .filter(|b| b.contains("UnwrappedRepoWindows"))
                .count(),
            4
        );
        assert_eq!(
            bodies
                .iter()
                .filter(|b| b.contains("UnwrappedRepoMeta"))
                .count(),
            1
        );
    }
}
