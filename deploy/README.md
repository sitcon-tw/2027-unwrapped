# Deploying SITCON 2027 Unwrapped

| Piece                            | Where                                                  | How it ships                                                        |
| -------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| Frontend (`apps/web`)            | Cloudflare Pages, `https://unwrapped.sitcon.party`     | `ci.yml`: every push to `main` that passes CI deploys to production |
| API (`crates/api`)               | SITCON Dokploy: Compose app (api, Postgres 17, backup) | Dokploy rebuilds on every push to `main` that touches the backend   |
| Collector (`packages/collector`) | npm `@sitcon/unwrapped`                                | `collector-release.yml`: Actions → Collector release → Run workflow |

Workflows:

- `ci.yml`: lint, typecheck, unit tests, generated-file drift, build and bundle budget for the
  TS workspace; fmt, clippy and tests for the Rust API; then the web deploy on `main`.
- `e2e.yml`: Playwright (iPhone 15, Pixel 7) with visual regression, and Lighthouse.
- `security.yml`: CodeQL, dependency review, gitleaks, cargo audit, pnpm audit.
- `collector-release.yml`: the npm release (§5).

---

## 1. GitHub setup

- **Environment `web-production`** (deployment branches: `main` only):
  - secrets `CLOUDFLARE_API_TOKEN` (Pages: Edit) and `CLOUDFLARE_ACCOUNT_ID`;
  - variables `CF_PAGES_PROJECT` (`sitcon-2027-unwrapped`) and `WEB_URL`.
- **Repository variables**, read by the web build:

  | Variable                    | Value                                | Used for                             |
  | --------------------------- | ------------------------------------ | ------------------------------------ |
  | `WEB_PRODUCTION_API_ORIGIN` | `https://api-unwrapped.sitcon.party` | `config.json`, CSP, `VITE_API_BASE`  |
  | `WEB_PRODUCTION_GTM_ID`     | `GTM-M2MGGXVH`                       | analytics (§3.3); empty keeps it off |
  | `WEB_PRODUCTION_META_PIXEL` | `true`                               | CSP hosts for the Meta Pixel (§3.3)  |

- **Branch protection on `main`**: require `CI / Web` and `CI / Rust`.

### Known gitleaks findings

Two Stripe **documentation** test keys (public examples from Stripe's docs, used by the
collector as an allowlist) are in history at commit `5347535`, in
`packages/collector/src/leaks/rules.ts`. They are listed in `.gitleaksignore`; the collector's
deliberate fake secrets (test fixtures and canaries) are allowlisted by path in
`.gitleaks.toml`. GitHub push protection flags the same keys on the first push: choose
**"It's used in tests"** when it asks, which records the bypass. Anything else gitleaks reports
is a real finding: rotate it, do not allowlist it.

---

## 2. API on Dokploy {#api}

### 2.1 Dokploy app {#dokploy}

The API runs as a Dokploy **Compose** app on SITCON's Dokploy
(`https://sitcon-dokploy-secure.appppple.com`), project `SITCON 2027 Unwrapped`:

- Source: Git, `https://github.com/sitcon-tw/2027-unwrapped.git`, branch `main`, compose path
  `./deploy/dokploy/compose.yaml`. Dokploy builds the api image on the server from
  `crates/api/Dockerfile` (`docker compose up -d --build`), with cargo held to
  `CARGO_BUILD_JOBS=2` because the server also runs other SITCON apps. Dokploy's Traefik
  terminates TLS; the stack has no Caddy and publishes no port.
- Auto deploy: on. A GitHub repository webhook (Settings → Webhooks, push events) calls the
  app's deploy URL (Dokploy → the app → Deployments → Webhook URL). The app's **watch paths**
  limit rebuilds to pushes that touch `crates/**`, `Cargo.toml`, `Cargo.lock`,
  `rust-toolchain.toml`, the embedded `packages/content/data/*.json` and
  `packages/codec/dict/agents.json`, and `deploy/dokploy/**`.
- Domain: `api-unwrapped.sitcon.party` → service `api`, port `8080`, HTTPS, certificate
  Let's Encrypt. The server accepts web traffic only through Cloudflare, so the DNS record in
  the `sitcon.party` zone is **proxied** (`A api-unwrapped` → the Dokploy server's IP) and
  Cloudflare holds the visitor-facing certificate. The Cloudflare Origin certificate already in
  Traefik covers only `*.sitcon.org`. Keep the name one level below `sitcon.party`:
  Cloudflare's universal certificate does not cover `*.*.sitcon.party`.
- Environment tab: `deploy/dokploy/env.example`, filled in (§2.2). Dokploy writes it to `.env`
  next to the compose file.
- Roll back: Dokploy → the app → Deployments → redeploy an earlier deployment, or revert the
  commit on `main`.

Dokploy deploys whether or not CI is green: keep `main` green.

### 2.2 Environment variables {#api-environment}

All in Dokploy's Environment tab (template: `deploy/dokploy/env.example`). `compose.yaml` sets
`APP_ENV=production`, `PORT=8080` and `DATABASE_URL` itself.

| Variable                                                                                                                                                     | Required                | Value                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `TRUSTED_PROXIES`                                                                                                                                            | yes                     | subnet of `dokploy-network`, e.g. `10.0.1.0/24` (§2.4)                                                                 |
| `POSTGRES_USER`, `POSTGRES_DB`                                                                                                                               | no                      | default `unwrapped`                                                                                                    |
| `POSTGRES_PASSWORD`                                                                                                                                          | yes                     | `openssl rand -hex 32`                                                                                                 |
| `CORS_ALLOWED_ORIGINS`                                                                                                                                       | yes                     | `https://unwrapped.sitcon.party` (exact origins, comma separated, no `*`)                                              |
| `CORS_ALLOWED_ORIGIN_PATTERNS`                                                                                                                               | no                      | e.g. `https://*.unwrapped-staging.sitcon.party`                                                                        |
| `CORS_PATTERN_SUFFIXES`                                                                                                                                      | with patterns           | `unwrapped-staging.sitcon.party`; must be a domain SITCON owns. Shared suffixes such as `pages.dev` are refused (D3-9) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                                                                                                                   | for sign-in             | this environment's OAuth App (§4); empty turns `github` off                                                            |
| `GITHUB_LOOKUP_TOKEN`                                                                                                                                        | for the username lookup | a token with no scopes (§4.1); empty turns both lookups off (`githubLookup: false`, 503)                               |
| `ADMIN_TOKEN_HASH`                                                                                                                                           | while `questions` is on | hex SHA-256 of the moderator token                                                                                     |
| `HMAC_SECRET`                                                                                                                                                | yes                     | ≥ 32 bytes: `openssl rand -base64 48`                                                                                  |
| `PUBLIC_BASE_URL`                                                                                                                                            | yes                     | `https://api-unwrapped.sitcon.party` (https in production)                                                             |
| `FRONTEND_URL`                                                                                                                                               | yes                     | `https://unwrapped.sitcon.party`                                                                                       |
| `FEATURES`                                                                                                                                                   | no                      | subset of `cards,twins,questions,github`; empty = all                                                           |
| `RUST_LOG`                                                                                                                                                   | no                      | `info`                                                                                                                 |
| `QUESTIONS_PENDING_MAX`, `QUESTIONS_PENDING_PER_SOURCE`, `SSE_MAX_STREAMS`, `SSE_MAX_STREAMS_PER_SOURCE`, `SSE_MAX_LIFETIME_SECS`, `EVENTS_MAX_ROWS_PER_DAY` | no                      | defaults in `crates/api/README.md`                                                                                     |
| `BACKUP_KEEP_DAYS`                                                                                                                                           | no                      | 7                                                                                                                      |
| `PURGE_AFTER`                                                                                                                                                | no                      | `2027-03-13T23:59:59+08:00`; used by `backup.sh` only (the api has it built in)                                        |

The api refuses to start in production with a wildcard origin, a plain-http URL, a missing
`TRUSTED_PROXIES` or a missing `ADMIN_TOKEN_HASH` while questions are on; read
the api's logs in Dokploy if it restarts.

Moderator token:

```sh
TOKEN=$(openssl rand -base64 32); echo "$TOKEN"      # give to moderators, store in the team vault
printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1     # -> ADMIN_TOKEN_HASH
```

### 2.3 Postgres

- Postgres **17** (`postgres:17`), data in the `db-data` volume, on an internal network the
  internet cannot reach. The api runs its migrations at startup.
- Size: well under 1 GB for the event; 256 MB shared memory is set.
- No other service may share this database.

### 2.4 Reverse proxy, Cloudflare and `X-Forwarded-For`

The chain is visitor → Cloudflare → Dokploy's Traefik → `api:8080` over `dokploy-network`. The
api reads `X-Forwarded-For` only from peers in `TRUSTED_PROXIES` (`dokploy-network`'s subnet,
`docker network inspect dokploy-network`), and takes the right-most hop that is not trusted.
Rate limits are per client IP (IPv6 per /64).

Dokploy's Traefik trusts no upstream: it replaces any `X-Forwarded-For` with its own peer,
which behind Cloudflare is a Cloudflare edge. So today the api keys rate limits on the
**Cloudflare edge address**, and visitors that share an edge (at the venue, most of them)
share a bucket. Do not add Cloudflare's ranges to `TRUSTED_PROXIES` while Traefik is like
this: the api would then fall back to Traefik's address and every visitor would share one
bucket.

To get per-visitor limits, add Cloudflare's ranges (https://www.cloudflare.com/ips/) to
`forwardedHeaders.trustedIPs` on Traefik's `web` and `websecure` entry points (Dokploy →
Traefik File System → `traefik.yml`; it is shared with the other apps on this server, so agree
it with their owners), then append the same ranges to the api's `TRUSTED_PROXIES`. Traefik
then keeps Cloudflare's header and appends the edge, and the api picks the visitor.

Traefik does not buffer `text/event-stream`, so the question wall's stream needs no setting.
Dokploy's Traefik access log records request paths with query strings; the api keeps OAuth
codes and tokens out of query strings, so nothing secret lands there.

### 2.5 CORS examples

```sh
CORS_ALLOWED_ORIGINS=https://unwrapped.sitcon.party
CORS_ALLOWED_ORIGIN_PATTERNS=
CORS_PATTERN_SUFFIXES=
```

`https://*.pages.dev` cannot be allowed: anyone can publish under `pages.dev`. Check with:

```sh
curl -si -X OPTIONS https://api-unwrapped.sitcon.party/v1/meta \
  -H 'Origin: https://unwrapped.sitcon.party' -H 'Access-Control-Request-Method: GET' | grep -i access-control
curl -si -X OPTIONS https://api-unwrapped.sitcon.party/v1/meta \
  -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: GET' | grep -i access-control   # nothing
```

### 2.6 Backups and the purge promise {#backups}

The `backup` service runs `backup.sh` once a day: a `pg_dump` (custom format) into
the `backups` volume, kept `BACKUP_KEEP_DAYS` days. PLAN promises that twins and
questions are gone after 2027-03-13, so one day after `PURGE_AFTER` the script deletes every
dump taken before that point; only post-purge dumps remain. Copies of the dumps made anywhere
else (off-site storage) must be deleted by 2027-03-15 as well.

Restore:

```sh
# on the Dokploy server, in the app's directory (Dokploy → the app → Deployments shows it)
docker compose exec -T db pg_restore --clean --if-exists -U unwrapped -d unwrapped < unwrapped-<stamp>.dump
```

### 2.7 Purge {#purge}

The api deletes twins and questions hourly once `PURGE_AFTER` has passed and reports
the last run as `purge_last_run` in `/v1/meta`. After 2027-03-13, check that it is fresh:
`curl -s https://api-unwrapped.sitcon.party/v1/meta | jq .purge_last_run`.

### 2.8 CDN in front of the API

`GET /v1/cards/{id}/og.png` is cached `max-age=86400` and `readme.svg` `max-age=300`. Deleting
a card makes the api answer 410 at once, but a CDN keeps serving the old image until it
expires. If a CDN caches the API, purge both URLs when a card is deleted (e.g. a Cloudflare
cache purge by URL for `https://<api>/v1/cards/<id>/og.png` and `.../readme.svg`), or exclude
`/v1/cards/*` from the cache. GitHub's camo proxy caches `readme.svg` on its side as well;
it honours the 300-second max-age.

---

## 3. Frontend {#frontend}

### 3.1 Cloudflare Pages

1. Cloudflare dashboard → Workers & Pages → Create → Pages → **Direct Upload** (CI uploads
   the build), production branch `main`.
2. Custom domain: `unwrapped.sitcon.party`.
3. API token with _Account · Cloudflare Pages · Edit_ on SITCON's account, plus the account
   id, as the `web-production` secrets (§1).

Every green push to `main` deploys. To redeploy without a change: **Actions → CI → Run
workflow** on `main`. To roll back: revert the commit, or promote an earlier deployment in the
Pages dashboard.

The build output gets, from `deploy/web/prepare.mjs`:

- `config.json`: `apiBase` and `allowedBackends` (the API origin), `gtmId` (or null), CTA links.
  Editable on the host later.
- `_headers`: CSP (`default-src 'self'`; scripts only from self, plus the inline scripts of the
  built `index.html` (the home shell's two) by `'sha256-…'` hash, computed from the file as
  served, never `'unsafe-inline'`; a script that cannot be hashed fails the build;
  `connect-src` self, the API and `https://api.github.com`; `img-src` self, `data:`, `blob:`,
  GitHub avatars and the API; `frame-ancestors 'none'`), `Referrer-Policy: no-referrer` (the
  app relaxes it per page; `/auth/github` must never leak `?code=`), `Permissions-Policy`,
  `X-Content-Type-Options: nosniff`, `X-Frame-Options`, HSTS; immutable caching for `assets/`,
  `no-cache` for `config.json` and `index.html`.
- No `_redirects`: Cloudflare Pages falls back to `index.html` on its own when there is no
  top-level `404.html`, and a catch-all rewrite there would also catch the real assets.

### 3.2 `config.json`

```json
{
  "apiBase": "https://api-unwrapped.sitcon.party",
  "allowedBackends": ["https://api-unwrapped.sitcon.party"],
  "gtmId": null,
  "cfpUrl": "https://sitcon.org/2027/cfp/",
  "ticketsUrl": "https://sitcon.org/2027/",
  "contactEmail": "contact@sitcon.org"
}
```

`apiBase: null` runs the site without a backend (cards, twins, wall and sign-in turn
off). Changing the API origin also needs a new `_headers` (CSP): rebuild.

### 3.3 GTM and Meta Pixel

Analytics is off unless `gtmId` is set. With it, the app loads GTM only on `/` (the
privacy statement is a sheet there, not a route), turns navigation away from it into full page loads (GTM cannot be unloaded), and pushes one
event, `page_view`, only while the page holds no personal data; no year-in-review data ever
reaches the data layer.

Production uses the container **`GTM-M2MGGXVH`** (`unwrapped.sitcon.party`, SITCON's GTM
account):

| Tag                                       | Type                                              | Fires on                             |
| ----------------------------------------- | ------------------------------------------------- | ------------------------------------ |
| GA4 - Google tag (no automatic page_view) | Google tag `G-GVRT4CHSQJ`, `send_page_view=false` | Initialization - All Pages           |
| GA4 - page_view                           | GA4 event `page_view`                             | App event - page_view (custom event) |
| Meta Pixel - PageView (autoConfig off)    | Meta Pixel template by meta                       | App event - page_view (custom event) |

Rules for whoever edits it:

- `G-GVRT4CHSQJ` is sitcon.org's stream in the "SITCON - GA4" property, and its enhanced
  measurement (scrolls, outbound clicks, history page views, ...) applies here too. Better: a
  dedicated web stream for `https://unwrapped.sitcon.party` with enhanced measurement off
  (needs GA4 Editor), then swap the ID in both GA4 tags.
- **Meta Pixel: automatic configuration and history tracking off**, no advanced matching, and
  the "Meta-enabled Conversions API integration" opt-in **unticked** (the template ticks it by
  default; it loads a script from jsDelivr/unpkg, which the CSP blocks anyway).
- No automatic click, form or scroll triggers, no history-change triggers.
- Custom HTML tags inject inline script, which the CSP blocks (it hashes only the scripts of
  `index.html`). Use built-in or gallery tag templates; if inline tags are unavoidable, add
  their hashes to `script-src` in `prepare.mjs`.
- `GTM_ID` adds `https://www.googletagmanager.com` and Google Analytics' hosts to the CSP;
  `META_PIXEL=true` adds `https://connect.facebook.net` (script) and `https://www.facebook.com`
  (img, connect). Any other vendor needs its hosts added in `prepare.mjs`.
- The privacy sheet on `/` must say that GA4 and the Meta Pixel run on `/`.

---

## 4. GitHub OAuth Apps {#oauth}

One OAuth App for production (and a separate one for local development, if needed).

1. github.com/organizations/sitcon-tw/settings/applications → **New OAuth App**.
2. Production: name `SITCON 2027 Unwrapped`, homepage `https://unwrapped.sitcon.party`,
   **Authorization callback URL `https://unwrapped.sitcon.party/auth/github`**.
   Local development: a second app with `http://localhost:5173/auth/github`.
3. Leave _Enable Device Flow_ off. Generate a client secret.
4. Put `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` into the app's environment in Dokploy. The frontend learns the client id from `/v1/meta`; the secret never leaves the API.
5. After 2027-03-13, revoke all user tokens (OAuth App → _Revoke all user tokens_) and delete
   the apps.

### 4.1 Lookup token {#lookup-token}

The default flow asks for a GitHub username instead of a sign-in. The API then reads that
user's public contribution calendar, PR and review counts and public repos through GitHub's
GraphQL API (`GET /v1/github/users/{login}/snapshot`). People who choose "我不想登入 GitHub，只取
公開紀錄" also get the year's commits in their public repos, which the stories of Act I need
(`GET /v1/github/users/{login}/commits`). GraphQL needs a token, so the API holds one:
`GITHUB_LOOKUP_TOKEN`.

The token reads **public data only**. Give it no scopes and no permissions: it then sees exactly
what an anonymous visitor to github.com sees, and nothing of the account that owns it. It is
never logged, sent to the browser or stored anywhere but the Dokploy environment.

1. Use a dedicated account (for example a SITCON bot account), not a person's: GitHub's GraphQL
   budget (5,000 points an hour) is shared by every token of the account, and the API stops
   looking users up (503) when fewer than 200 points remain.
2. Signed in as that account: Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens → Generate new token**. Name `unwrapped-lookup-<environment>`,
   expiration after the event (2027-03-31), resource owner the account itself,
   **Repository access: Public repositories (read-only)**, and add **no permissions**.
   If GitHub refuses GraphQL calls with that token (the API logs
   `github refused GITHUB_LOOKUP_TOKEN` and answers 503), use **Tokens (classic)** instead with
   **every scope box left unchecked**; a classic token without scopes reads public data only.
3. Put it into the app's environment in Dokploy as `GITHUB_LOOKUP_TOKEN=...` and redeploy. `/v1/meta` then reports `"githubLookup": true`.
4. Check the budget at any time:
   `curl -s -H "Authorization: bearer $TOKEN" -d '{"query":"{ rateLimit { limit remaining resetAt } }"}' https://api.github.com/graphql`
5. After 2027-03-13, delete the token.

Answers are cached in memory for 10 minutes per (login, year) (a commits answer cut short, 1
minute; an unknown login, 1 minute) and concurrent requests for the same user share one GitHub
lookup, so a venue full of people costs far less than one lookup each.

**Budget.** Both lookups spend the token account's 5,000 GraphQL points an hour. GitHub prices a
query by the nodes it may have to read, about one point per 100:

| Lookup                      | GraphQL queries                                                                                                  | Points                                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| snapshot (`/snapshot`)      | 2                                                                                                                | about 2                                                                                                                        |
| public commits (`/commits`) | 1 for the repo list, then history queries of up to 5 repos each, one per page of 100 commits (≤ 10 pages a repo) | about 1 + one per repo page: ~15 for a typical year (10 repos, a few hundred commits), at most ~180 (100 repos, 6,000 commits) |

A history query costs about one point per repo in it (it may read 100 commits with
`parents(first: 2)` each, i.e. ~100 nodes a repo), so a full batch of 5 repos is about 5 points.
A commits lookup starts only while at least 1,000 points are left, and stops reading (answering
with what it has, `truncated: true`) below 200; snapshots go on down to 200. So a busy hour
turns the commits off first, and the username step keeps working. With the 1,000-point reserve,
one token serves roughly **250 typical commits lookups an hour** (4,000 / 15), or about 20 an
hour of the heaviest accounts; if one person in ten is a heavy account, plan for about 130 an
hour. Repeats within 10 minutes are free. Each commits lookup takes up to 25 s and three GraphQL
calls at a time, and each client IP may start one every 20 s (burst 3). The API logs
`github lookup budget below the floor` when fewer than 200 points are left; step 4 above shows the
budget at any time.

---

## 5. npm: `@sitcon/unwrapped` {#npm}

### 5.1 Trusted publisher (once)

npm trusted publishing lets the workflow publish through GitHub's OIDC token: no npm token
exists anywhere, and each version gets a provenance statement.

1. The package must exist on npm before a trusted publisher can be added. If it does not:
   an owner of the `@sitcon` npm org publishes a placeholder once by hand
   (`npm publish --access public` of version `0.0.0-placeholder`, tag `placeholder`), or
   reserves the name per npm's current instructions.
2. npmjs.com → `@sitcon/unwrapped` → **Settings → Trusted publishing → GitHub Actions**:
   - Organization or user: `sitcon-tw`
   - Repository: `2027-unwrapped`
   - Workflow filename: `collector-release.yml`
   - Environment: leave empty.
   - Allowed actions: tick **Allow npm publish** (without it npm answers `E403 OIDC
permission denied`).
3. Same page: **Publishing access → Require two-factor authentication and disallow tokens**,
   so only the trusted publisher can publish.
4. Revoke any old automation tokens for the package.

### 5.2 Releasing

GitHub → **Actions → Collector release → Run workflow** on `main`, pick a bump:

- `patch`, `minor`, `major`: `1.0.1` → `1.0.2`, `1.1.0`, `2.0.0`; published as `latest`.
- `prerelease`: `1.0.1` → `1.0.2-beta.0` → `1.0.2-beta.1`; published as `next`
  (`npx @sitcon/unwrapped@next`). A `patch` after it releases `1.0.2`.

The run bumps `packages/collector/package.json`, typechecks, tests and builds the collector
and the packages it bundles, checks the packed file list (`.github/scripts/check-pack.mjs`),
then commits `chore(collector): release <version>` and tags `collector-v<version>` on `main`
(atomically: if `main` moved during the run, nothing is pushed; run it again) and publishes.

`package.json` must keep `repository.url` pointing at this repository, or npm rejects the
provenance (`E422`). After a publish, npm shows the version as _Validating_ for a few minutes
before it can be installed. Check with `npm view @sitcon/unwrapped dist-tags`.

---

## 6. Secrets and accounts summary

| Where                       | What                                                                                                       | Who creates it           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------ |
| GitHub env `web-production` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`                                                            | Cloudflare account admin |
| Dokploy env                 | `POSTGRES_PASSWORD`, `HMAC_SECRET`, `ADMIN_TOKEN_HASH`, `GITHUB_CLIENT_SECRET`, `GITHUB_LOOKUP_TOKEN`, ... | Dokploy admin            |
| npmjs.com                   | trusted publisher for `collector-release.yml`                                                              | `@sitcon` npm org owner  |
| GitHub org                  | OAuth App                                                                                                  | sitcon-tw org owner      |
| Bot GitHub account          | lookup token with no scopes (§4.1)                                                                         | sitcon-tw org owner      |
| GitHub repo                 | `web-production` environment, variables, branch protection                                                 | repo admin               |

Besides these, workflows use only `GITHUB_TOKEN` (the release commit and tag).
