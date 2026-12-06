//! The public GitHub snapshot: the GraphQL queries and the mapping to `GitHubSnapshot`.
//!
//! A port of `apps/web/src/auth/snapshot.ts`. The only differences are that the root field is
//! `user(login: $login)` instead of `viewer`, that `databaseId` is not asked for, and that
//! `emails` is always empty: the server sees public data only, and the noreply address it would
//! build is not needed by the web in the username flow. Field names follow `GitHubSnapshot` in
//! `packages/model/src/types.ts`; they are the contract.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use utoipa::ToSchema;

/// The first year GitHub has data for.
pub const MIN_YEAR: i32 = 2008;
/// `contributionsCollection` spans at most one year, so each past year is one alias.
const MAX_YEARS: usize = 25;

/// Everything that does not depend on the list of years.
pub const SNAPSHOT_QUERY: &str = r"query UnwrappedSnapshot($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    name
    avatarUrl
    contributionsCollection(from: $from, to: $to) {
      contributionYears
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    firstRepo: repositories(
      first: 1
      ownerAffiliations: [OWNER]
      orderBy: { field: CREATED_AT, direction: ASC }
    ) {
      nodes {
        createdAt
      }
    }
    repositories(
      first: 100
      privacy: PUBLIC
      ownerAffiliations: [OWNER]
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        nameWithOwner
        isPrivate
        isFork
        stargazerCount
        pushedAt
      }
    }
    repositoriesContributedTo(
      first: 100
      privacy: PUBLIC
      includeUserRepositories: false
      contributionTypes: [COMMIT, PULL_REQUEST, REPOSITORY]
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        nameWithOwner
      }
    }
  }
}";

/// Per-year totals and the external-PR counts, which need the list of years.
///
/// `login` is always selected so the selection set is never empty (a user without
/// contribution years would otherwise make the query invalid).
pub fn follow_up_query(years: &[i32]) -> String {
    let aliases = years
        .iter()
        .map(|y| {
            format!(
                "y{y}: contributionsCollection(from: \"{y}-01-01T00:00:00Z\", to: \"{y}-12-31T23:59:59Z\") {{ contributionCalendar {{ totalContributions }} }}"
            )
        })
        .collect::<Vec<_>>()
        .join("\n    ");
    format!(
        "query UnwrappedFollowUp($login: String!, $external: String!, $externalMerged: String!) {{
  user(login: $login) {{
    login
    {aliases}
  }}
  external: search(type: ISSUE, query: $external, first: 10) {{
    issueCount
    nodes {{
      ... on PullRequest {{
        repository {{
          nameWithOwner
          isPrivate
          stargazerCount
        }}
      }}
    }}
  }}
  externalMerged: search(type: ISSUE, query: $externalMerged, first: 20) {{
    issueCount
    nodes {{
      ... on PullRequest {{
        repository {{
          nameWithOwner
          isPrivate
          stargazerCount
        }}
      }}
    }}
  }}
}}"
    )
}

/// The `search` query strings for PRs opened in `year` to repos `login` does not own.
pub fn external_searches(login: &str, year: i32) -> (String, String) {
    let external = format!("is:pr author:{login} -user:{login} created:{year}-01-01..{year}-12-31");
    let merged = format!("{external} is:merged");
    (external, merged)
}

// ---------------------------------------------------------------------------------------------
// Response shapes (only the fields asked for). `viewer` is accepted as an alias so the web's
// recorded OAuth fixture parses too.

#[derive(Debug, Deserialize)]
pub struct Nodes<T> {
    pub nodes: Option<Vec<Option<T>>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatedAt {
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NameWithOwner {
    pub name_with_owner: String,
    #[serde(default)]
    pub is_private: bool,
    #[serde(default)]
    pub is_fork: bool,
    #[serde(default)]
    pub stargazer_count: u32,
    #[serde(default)]
    pub pushed_at: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContributionDay {
    pub date: String,
    pub contribution_count: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Week {
    pub contribution_days: Vec<ContributionDay>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContributionCalendar {
    pub weeks: Vec<Week>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContributionsCollection {
    pub contribution_years: Vec<i32>,
    pub total_pull_request_contributions: u32,
    pub total_pull_request_review_contributions: u32,
    #[serde(default)]
    pub total_issue_contributions: u32,
    pub contribution_calendar: ContributionCalendar,
}

/// `data.user` of [`SNAPSHOT_QUERY`].
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserData {
    pub login: String,
    pub name: Option<String>,
    pub avatar_url: String,
    pub contributions_collection: ContributionsCollection,
    pub first_repo: Nodes<CreatedAt>,
    pub repositories: Nodes<NameWithOwner>,
    pub repositories_contributed_to: Nodes<NameWithOwner>,
}

/// `data` of [`SNAPSHOT_QUERY`]; `user` is null when GitHub has no such user.
#[derive(Debug, Deserialize)]
pub struct SnapshotData {
    #[serde(alias = "viewer")]
    pub user: Option<UserData>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchPrRepo {
    pub name_with_owner: String,
    #[serde(default)]
    pub is_private: bool,
    #[serde(default)]
    pub stargazer_count: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchPrNode {
    pub repository: Option<SearchPrRepo>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IssueCount {
    pub issue_count: u32,
    #[serde(default)]
    pub nodes: Option<Vec<Option<SearchPrNode>>>,
}

/// `data` of [`follow_up_query`]. `user` maps `y<year>` aliases to their collection.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FollowUpData {
    #[serde(alias = "viewer")]
    pub user: Option<HashMap<String, serde_json::Value>>,
    pub external: IssueCount,
    pub external_merged: IssueCount,
}

// ---------------------------------------------------------------------------------------------
// GitHubSnapshot

/// Contribution calendar of `year`: one count per day starting at `firstDay`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotCalendar {
    #[schema(format = Date)]
    pub first_day: String,
    pub counts: Vec<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
pub struct YearTotal {
    pub year: i32,
    pub total: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PublicRepo {
    pub name_with_owner: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ExternalRepo {
    pub name_with_owner: String,
    pub stars: u32,
    pub prs: u32,
}

/// A user's public GitHub year, as `GitHubSnapshot` in packages/model.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GithubSnapshot {
    /// Canonical login as GitHub spells it.
    pub login: String,
    /// Display name; null when unset.
    #[schema(required = true)]
    pub name: Option<String>,
    pub avatar_url: String,
    /// Always empty: the lookup sees public data only.
    #[schema(max_items = 0)]
    pub emails: Vec<String>,
    pub year: i32,
    pub calendar: SnapshotCalendar,
    /// Sum of `calendar.counts`.
    pub total_contributions: u32,
    /// Descending.
    pub contribution_years: Vec<i32>,
    /// Ascending by year.
    pub contributions_by_year: Vec<YearTotal>,
    /// Year of the user's oldest owned repo; null if none is visible.
    #[schema(required = true)]
    pub first_repo_year: Option<i32>,
    pub pull_requests: u32,
    pub reviews: u32,
    pub issues: u32,
    pub external_pull_requests: u32,
    pub merged_external_pull_requests: u32,
    /// Public external repos where the user had PRs merged in `year`, sorted by stars desc.
    pub external_merged_repos: Vec<ExternalRepo>,
    /// Public external repos where the user opened PRs in `year`, sorted by stars desc.
    pub external_opened_repos: Vec<ExternalRepo>,
    /// Non-fork public repos owned by the user pushed in `year`.
    pub own_public_repos: u32,
    /// Total stars across those non-fork public repos.
    pub own_public_stars: u32,
    pub public_repos: Vec<PublicRepo>,
    /// When GitHub was queried (a cached answer keeps its time).
    #[schema(format = DateTime)]
    pub fetched_at: String,
}

/// The years to ask totals for: distinct, `MIN_YEAR..=year`, newest first, at most 25.
pub fn years_to_query(years: &[i32], year: i32) -> Vec<i32> {
    let mut out: Vec<i32> = years
        .iter()
        .copied()
        .filter(|y| (MIN_YEAR..=year).contains(y))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    out.sort_unstable_by(|a, b| b.cmp(a));
    out.truncate(MAX_YEARS);
    out
}

/// `Date.prototype.toISOString()`: UTC with milliseconds.
pub fn iso_millis(t: OffsetDateTime) -> String {
    let t = t.to_offset(time::UtcOffset::UTC);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        t.year(),
        u8::from(t.month()),
        t.day(),
        t.hour(),
        t.minute(),
        t.second(),
        t.millisecond()
    )
}

fn aggregate_external_repos(search: &IssueCount) -> Vec<ExternalRepo> {
    let mut by_name: HashMap<String, (u32, u32)> = HashMap::new();
    for node in search.nodes.iter().flatten().flatten() {
        let Some(repo) = node.repository.as_ref() else {
            continue;
        };
        if repo.is_private || repo.name_with_owner.is_empty() {
            continue;
        }
        let entry = by_name
            .entry(repo.name_with_owner.clone())
            .or_insert((repo.stargazer_count, 0));
        entry.0 = entry.0.max(repo.stargazer_count);
        entry.1 += 1;
    }
    let mut out: Vec<ExternalRepo> = by_name
        .into_iter()
        .map(|(name_with_owner, (stars, prs))| ExternalRepo {
            name_with_owner,
            stars,
            prs,
        })
        .collect();
    out.sort_by(|a, b| {
        b.stars
            .cmp(&a.stars)
            .then_with(|| b.prs.cmp(&a.prs))
            .then_with(|| a.name_with_owner.cmp(&b.name_with_owner))
    });
    out.truncate(10);
    out
}

/// Builds the snapshot from the two GraphQL answers, as `toGitHubSnapshot` does.
pub fn to_snapshot(
    user: &UserData,
    follow_up: &FollowUpData,
    year: i32,
    now: OffsetDateTime,
) -> GithubSnapshot {
    let cc = &user.contributions_collection;
    let prefix = format!("{year}-");
    let mut days: Vec<&ContributionDay> = cc
        .contribution_calendar
        .weeks
        .iter()
        .flat_map(|w| &w.contribution_days)
        .filter(|d| d.date.starts_with(&prefix))
        .collect();
    days.sort_by(|a, b| a.date.cmp(&b.date));
    let counts: Vec<u32> = days.iter().map(|d| d.contribution_count).collect();
    let total_contributions = counts.iter().sum();

    let mut contribution_years = cc.contribution_years.clone();
    contribution_years.sort_unstable_by(|a, b| b.cmp(a));

    let totals = follow_up.user.as_ref();
    let mut contributions_by_year: Vec<YearTotal> = years_to_query(&contribution_years, year)
        .into_iter()
        .filter_map(|y| {
            let total = totals?
                .get(&format!("y{y}"))?
                .pointer("/contributionCalendar/totalContributions")?
                .as_u64()?;
            Some(YearTotal {
                year: y,
                total: u32::try_from(total).ok()?,
            })
        })
        .collect();
    contributions_by_year.sort_by_key(|e| e.year);

    let first_repo_year = user
        .first_repo
        .nodes
        .as_ref()
        .and_then(|n| n.first())
        .and_then(Option::as_ref)
        .and_then(|n| OffsetDateTime::parse(&n.created_at, &Rfc3339).ok())
        .map(|t| t.to_offset(time::UtcOffset::UTC).year());

    let mut seen = HashSet::new();
    let public_repos = [&user.repositories, &user.repositories_contributed_to]
        .into_iter()
        .flat_map(|n| n.nodes.iter().flatten().flatten())
        .filter(|n| seen.insert(n.name_with_owner.as_str()))
        .map(|n| PublicRepo {
            name_with_owner: n.name_with_owner.clone(),
        })
        .collect();

    let mut own_public_repos = 0u32;
    let mut own_public_stars = 0u32;
    let year_prefix = format!("{year}-");
    for repo in user.repositories.nodes.iter().flatten().flatten() {
        if repo.is_private || repo.is_fork {
            continue;
        }
        let active_this_year = repo
            .pushed_at
            .as_deref()
            .is_some_and(|p| p.starts_with(&year_prefix));
        if active_this_year {
            own_public_repos += 1;
            own_public_stars = own_public_stars.saturating_add(repo.stargazer_count);
        }
    }

    GithubSnapshot {
        login: user.login.clone(),
        name: user.name.clone().filter(|n| !n.is_empty()),
        avatar_url: user.avatar_url.clone(),
        emails: Vec::new(),
        year,
        calendar: SnapshotCalendar {
            first_day: days
                .first()
                .map_or_else(|| format!("{year}-01-01"), |d| d.date.clone()),
            counts,
        },
        total_contributions,
        contribution_years,
        contributions_by_year,
        first_repo_year,
        pull_requests: cc.total_pull_request_contributions,
        reviews: cc.total_pull_request_review_contributions,
        issues: cc.total_issue_contributions,
        external_pull_requests: follow_up.external.issue_count,
        merged_external_pull_requests: follow_up.external_merged.issue_count,
        external_merged_repos: aggregate_external_repos(&follow_up.external_merged),
        external_opened_repos: aggregate_external_repos(&follow_up.external),
        own_public_repos,
        own_public_stars,
        public_repos,
        fetched_at: iso_millis(now),
    }
}
