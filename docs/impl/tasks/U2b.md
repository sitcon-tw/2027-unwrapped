# U2b GitHub public-snapshot lookup endpoint (API)

> Rules:
> - Rust only through `scripts/cargo.sh`, never bare `cargo`; it caps memory and serialises builds machine-wide.
> - Use the test DB the way the existing API tests do.
> - Any JS tooling you need goes through `scripts/heavy.sh`.

## Why

The user changed the entry flow: we ask for a GitHub username instead of making people sign in with OAuth. The browser cannot get the contribution calendar, PR, review and yearly totals from a username alone, because GitHub's GraphQL API needs a token and the REST limits (60 per hour per IP) would collapse behind a venue NAT. So the API looks the user up with a server-held token that has no scopes and returns the same `GitHubSnapshot` the web builds today from OAuth.

U2a (web and collector) is building against the contract below in parallel.

## Read first

- `docs/impl/README.md`
- `crates/api/src/github.rs` (the existing token exchange and revoke, and the HTTP client)
- `crates/api/src/config.rs`, the `core` meta features, and the CORS and rate-limit setup
- `apps/web/src/auth/snapshot.ts`: the GraphQL query and the mapping to `GitHubSnapshot`. Port both faithfully.
- `apps/web/src/auth/fixtures/github-recorded.json`: a recorded response, for a parity test
- `packages/model/src/types.ts` `GitHubSnapshot` (the field names are the contract)
- `docs/contracts/openapi.yaml`

## Paths you own

- `crates/api/src/github.rs`, or split it into `crates/api/src/github/`
- `crates/api/src/config.rs`: the new env vars only
- `crates/api/src/core*`: the meta flag only
- `docs/contracts/openapi.yaml`: this endpoint and the meta flag only
- `.env.example`, `deploy/api/env.example`, and `deploy/README.md` (the secret's setup notes)
- `crates/api` tests

## Contract

```
GET /v1/github/users/{login}/snapshot?year=2026
200 application/json   GitHubSnapshot (camelCase as in packages/model), emails: []
400 problem+json       login fails ^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$, or year outside 2008..current
404 problem+json       GitHub has no such user
429 problem+json       Retry-After (our per-IP limit)
503 problem+json       Retry-After; no token configured, or GitHub's remaining budget is below the floor
GET /v1/meta           features.githubLookup: true only when a token is configured
```

`year` defaults to 2026.

## Requirements

**Token**
- Env var `GITHUB_LOOKUP_TOKEN`: a fine-grained PAT or a GitHub App installation token with no scopes, used only for public data.
- Missing token: the feature is off, `meta` reports it off and the endpoint answers 503.
- Never log the token.

**Query**
- Port the GraphQL query and the mapping from `snapshot.ts` exactly. That means one query with year aliases for `contributionsByYear`, plus `firstRepoYear`, PRs, reviews, external and merged-external PRs, and `publicRepos`.
- Parity test: feed the recorded fixture through the Rust mapper and assert JSON equal to what the TS mapper produces (commit the expected JSON next to the fixture).

**Cache and coalescing**
- In-memory cache keyed by (lowercased login, year), with a 10-minute TTL and a bound of about 10k entries (LRU).
- Single-flight: concurrent requests for the same key make one upstream call.
- Set `Cache-Control: private, max-age=300` on 200 responses.

**Limits**
- Per-IP limit through the existing governor setup, venue-NAT friendly: about 30 per minute with a burst of 10, in line with the other limits.
- Global guard: read `X-RateLimit-Remaining` and `Reset` (or GraphQL `rateLimit`). Below a floor of about 200, answer 503 with Retry-After until the reset.
- 8 s upstream timeout. A GitHub 5xx or timeout becomes 502 problem+json.

**Privacy**
- Never log the login or store it anywhere. No DB writes.
- Tracing fields: status and latency only.
- CORS uses the existing exact allowlist, with no credentials.

**Tests**, with a mocked GitHub (reuse how the token exchange tests mock it):
- 200 mapping; the user-null case gives 404; an invalid login gives 400.
- A cache hit means one upstream call; concurrent requests coalesce.
- Upstream 5xx gives 502; no token gives 503 and `meta` false; a low budget gives 503 with Retry-After.
- CORS preflight for the new route.
- `openapi.yaml` matches the generated OpenAPI (the existing contract check).

**Deploy docs**
- How to create the token (no scopes) and where to put it.
- That the token only reads public data.

## Definition of done

- `scripts/cargo.sh fmt --check`, `clippy --all-targets -- -D warnings` and `test` all pass.
- The contract check passes.

Report with `worker_done`: the final OpenAPI diff, and anything U2a must know (for example error `type` URIs).
