# Deploying SITCON 2027 Unwrapped

Three things ship. The API deploys itself: Dokploy rebuilds it on every push to `main` that
touches the backend. The frontend deploys by hand; the collector publishes on a pushed
`collector-v*` tag.

| Piece                            | Where                                                                   | Workflow                                                                | Gate                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Frontend (`apps/web`)            | Cloudflare Pages, `https://unwrapped.sitcon.party` (`VITE_BASE_PATH=/`) | `web-deploy.yml` (manual)                                               | environment `web-production` / `web-staging`, required reviewers     |
| API (`crates/api`)               | SITCON Dokploy: Compose app (api, Postgres 17, backup) behind Traefik   | Dokploy builds and deploys on push (watch paths); `api-image.yml` is CI | push to `main`                                                       |
| Collector (`packages/collector`) | npm `@sitcon/unwrapped`                                                 | `collector-release.yml` (tag push)                                      | `next`: none; `latest`: environment `npm-latest`, required reviewers |

Other workflows: `ci.yml` (lint, types, unit tests, build, bundle budget, Rust, contract
checks), `e2e.yml` (Playwright iPhone 15 and Pixel 7, visual regression, Lighthouse),
`security.yml` (CodeQL, dependency review, gitleaks, cargo audit, pnpm audit), `purge-check.yml`
(daily check that the 2027-03-13 purge ran).

Every action is pinned to a commit SHA, every workflow starts from `permissions: contents:
read`, and deploy secrets live only in GitHub environments.

---

## 1. One-time setup checklist

Do these once, in order. Names in `code` must match exactly.

### GitHub repository

1. **Settings → Environments**, create:
   - `web-production`, `web-staging`
   - `npm-next`, `npm-latest`

   For `web-production` and `npm-latest`: tick **Required reviewers** (at
   least one person besides whoever triggers the run) and, under **Deployment branches and
   tags**, allow only `main` (web) or branch `main` and tags `collector-v*` (npm). For
   `npm-next` allow the same: branch `main` (the _Run workflow_ release runs on `main`) and
   tags `collector-v*`. Staging environments may skip reviewers.

2. **Environment secrets and variables** (per environment, never repository-wide secrets):

   | Environment | Secrets                                         | Variables                                                                                            |
   | ----------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
   | `web-*`     | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `CF_PAGES_PROJECT`, `CF_PAGES_BRANCH` (`main` for production, e.g. `staging` for staging), `WEB_URL` |
   | `npm-*`     | none (trusted publishing)                       | none                                                                                                 |

3. **Repository variables** (not secret; read by the build job and the purge check):

   | Variable                                      | Example                                      | Used by                                             |
   | --------------------------------------------- | -------------------------------------------- | --------------------------------------------------- |
   | `WEB_PRODUCTION_API_ORIGIN`                   | `https://api-unwrapped.sitcon.party`         | web build: CSP and `config.json`                    |
   | `WEB_STAGING_API_ORIGIN`                      | `https://api-unwrapped-staging.sitcon.party` | same, staging                                       |
   | `WEB_BASE_PATH`                               | `/`                                          | web build (only change for a sub-path deploy, §3.4) |
   | `GTM_ID` (or `WEB_PRODUCTION_GTM_ID`)         | `GTM-M2MGGXVH`                               | analytics (§3.3); empty keeps it off                |
   | `META_PIXEL` (or `WEB_PRODUCTION_META_PIXEL`) | `true`                                       | CSP hosts for the Pixel the container fires (§3.3)  |
   | `CFP_URL`, `TICKETS_URL`, `CONTACT_EMAIL`     | optional                                     | `config.json`                                       |
   | `API_PUBLIC_URL`                              | `https://api-unwrapped.sitcon.party`         | `purge-check.yml`                                   |

   Any build variable may be given unprefixed (applies to both targets) or with the
   `WEB_PRODUCTION_` / `WEB_STAGING_` prefix (wins for that target).

4. **Settings → Code security**: enable Dependabot alerts and security updates, secret
   scanning with push protection, and CodeQL **advanced** setup (the workflow uploads its own
   results; default setup would run twice).
5. **Settings → Actions → General**: workflow permissions _Read repository contents_; allow
   GitHub Actions to create pull requests: off.
6. **Branch protection on `main`**: require `CI / Web`, `CI / Contracts`, `CI / Rust`,
   `E2E / Playwright (iPhone 15)`, `E2E / Playwright (Pixel 7)` and the `Security` jobs.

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
  `packages/codec/dict/agents.json`, and `deploy/dokploy/**`, `deploy/api/backup.sh`.
- Domain: `api-unwrapped.sitcon.party` → service `api`, port `8080`, HTTPS, certificate
  Let's Encrypt. The server accepts web traffic only through Cloudflare, so the DNS record in
  the `sitcon.party` zone is **proxied** (`A api-unwrapped` → the Dokploy server's IP) and
  Cloudflare holds the visitor-facing certificate. The Cloudflare Origin certificate already in
  Traefik covers only `*.sitcon.org`. Keep the name one level below `sitcon.party`:
  Cloudflare's universal certificate does not cover `*.*.sitcon.party`.
- Environment tab: `deploy/dokploy/env.example`, filled in (§2.3). Dokploy writes it to `.env`
  next to the compose file.
- Roll back: Dokploy → the app → Deployments → redeploy an earlier deployment, or revert the
  commit on `main`.

`api-image.yml` still builds the same Dockerfile in CI (amd64 and arm64, SBOM, provenance) as
the build check and a reference image in GHCR; production does not pull it. Verify one with
`gh attestation verify oci://ghcr.io/sitcon-tw/unwrapped-api:<tag> -R sitcon-tw/2027-unwrapped`.
Do not build the image on a laptop: a container Rust build is not limited by
a plain `cargo` build.

### 2.2 Plain VPS (alternative)

`deploy/api/` is the same stack with Caddy in front, for a VPS without Dokploy: copy
`compose.yaml`, `Caddyfile`, `backup.sh` and `env.example` (as `.env`, mode 600) to a
directory, fill in `API_DOMAIN` and `ACME_EMAIL` too, and `docker compose up -d`.
Set `API_IMAGE` in `.env` to a GHCR tag from `api-image.yml`; to update, change it and run
`docker compose pull api && docker compose up -d`.

### 2.3 Environment variables {#api-environment}

All in Dokploy's Environment tab (template: `deploy/dokploy/env.example`). `compose.yaml` sets
`APP_ENV=production`, `PORT=8080` and `DATABASE_URL` itself.

| Variable                                                                                                                                                     | Required                | Value                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `TRUSTED_PROXIES`                                                                                                                                            | yes                     | subnet of `dokploy-network`, e.g. `10.0.1.0/24` (§2.5)                                                                 |
| `POSTGRES_USER`, `POSTGRES_DB`                                                                                                                               | no                      | default `unwrapped`                                                                                                    |
| `POSTGRES_PASSWORD`                                                                                                                                          | yes                     | `openssl rand -hex 32`                                                                                                 |
| `CORS_ALLOWED_ORIGINS`                                                                                                                                       | yes                     | `https://unwrapped.sitcon.party` (exact origins, comma separated, no `*`)                                              |
| `CORS_ALLOWED_ORIGIN_PATTERNS`                                                                                                                               | no                      | e.g. `https://*.unwrapped-staging.sitcon.party`                                                                        |
| `CORS_PATTERN_SUFFIXES`                                                                                                                                      | with patterns           | `unwrapped-staging.sitcon.party`; must be a domain SITCON owns. Shared suffixes such as `pages.dev` are refused (D3-9) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                                                                                                                   | for sign-in             | this environment's OAuth App (§4); empty turns `github` off                                                            |
| `GITHUB_LOOKUP_TOKEN`                                                                                                                                        | for the username lookup | a token with no scopes (§4.1); empty turns the lookup off (`githubLookup: false`, 503)                                 |
| `ADMIN_TOKEN_HASH`                                                                                                                                           | while `questions` is on | hex SHA-256 of the moderator token                                                                                     |
| `HMAC_SECRET`                                                                                                                                                | yes                     | ≥ 32 bytes: `openssl rand -base64 48`                                                                                  |
| `PUBLIC_BASE_URL`                                                                                                                                            | yes                     | `https://api-unwrapped.sitcon.party` (https in production)                                                             |
| `FRONTEND_URL`                                                                                                                                               | yes                     | `https://unwrapped.sitcon.party`                                                                                       |
| `FEATURES`                                                                                                                                                   | no                      | subset of `cards,twins,groups,questions,github`; empty = all                                                           |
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

### 2.4 Postgres

- Postgres **17** (`postgres:17`), data in the `db-data` volume, on an internal network the
  internet cannot reach. The api runs its migrations at startup.
- Size: well under 1 GB for the event; 256 MB shared memory is set.
- No other service may share this database.

### 2.5 Reverse proxy, Cloudflare and `X-Forwarded-For`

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

### 2.6 CORS examples

```sh
# production
CORS_ALLOWED_ORIGINS=https://unwrapped.sitcon.party
CORS_ALLOWED_ORIGIN_PATTERNS=
CORS_PATTERN_SUFFIXES=

# staging, with Pages preview deployments on a custom domain SITCON owns
CORS_ALLOWED_ORIGINS=https://unwrapped-staging.sitcon.party
CORS_ALLOWED_ORIGIN_PATTERNS=https://*.unwrapped-staging.sitcon.party
CORS_PATTERN_SUFFIXES=unwrapped-staging.sitcon.party
```

`https://*.pages.dev` cannot be allowed: anyone can publish under `pages.dev`. Check with:

```sh
curl -si -X OPTIONS https://api-unwrapped.sitcon.party/v1/meta \
  -H 'Origin: https://unwrapped.sitcon.party' -H 'Access-Control-Request-Method: GET' | grep -i access-control
curl -si -X OPTIONS https://api-unwrapped.sitcon.party/v1/meta \
  -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: GET' | grep -i access-control   # nothing
```

### 2.7 Backups and the purge promise {#backups}

The `backup` service runs `backup.sh` once a day: a `pg_dump` (custom format) into
the `backups` volume, kept `BACKUP_KEEP_DAYS` days. PLAN promises that twins, groups and
questions are gone after 2027-03-13, so one day after `PURGE_AFTER` the script deletes every
dump taken before that point; only post-purge dumps remain. Copies of the dumps made anywhere
else (off-site storage) must be deleted by 2027-03-15 as well.

Restore:

```sh
# on the Dokploy server, in the app's directory (Dokploy → the app → Deployments shows it)
docker compose exec -T db pg_restore --clean --if-exists -U unwrapped -d unwrapped < unwrapped-<stamp>.dump
```

### 2.8 Purge {#purge}

The api deletes twins, groups and questions hourly once `PURGE_AFTER` has passed and reports
the last run as `purge_last_run` in `/v1/meta`. `purge-check.yml` reads it daily and opens an
issue labelled `purge-check` if, six hours after the purge date, it is missing, older than
26 hours, or `/v1/meta` is down. Close the issue once `purge_last_run` is fresh.

### 2.9 CDN in front of the API

`GET /v1/cards/{id}/og.png` is cached `max-age=86400` and `readme.svg` `max-age=300`. Deleting
a card makes the api answer 410 at once, but a CDN keeps serving the old image until it
expires. If a CDN caches the API, purge both URLs when a card is deleted (e.g. a Cloudflare
cache purge by URL for `https://<api>/v1/cards/<id>/og.png` and `.../readme.svg`), or exclude
`/v1/cards/*` from the cache. GitHub's camo proxy caches `readme.svg` on its side as well;
it honours the 300-second max-age.

---

## 3. Frontend {#frontend}

### 3.1 Cloudflare Pages

1. Cloudflare dashboard → Workers & Pages → Create → Pages → **Direct Upload** (not Git
   integration: CI uploads the build). Name it, e.g. `sitcon-unwrapped`; production branch
   `main`. Create a second project, or use branch `staging`, for staging.
2. Custom domain: `unwrapped.sitcon.party` (CNAME to `<project>.pages.dev`). Staging, e.g.
   `unwrapped-staging.sitcon.party`.
3. API token: My Profile → API Tokens → Create → Custom: permission _Account · Cloudflare
   Pages · Edit_, limited to SITCON's account → `CLOUDFLARE_API_TOKEN`. The account id (dashboard
   sidebar) → `CLOUDFLARE_ACCOUNT_ID`. Both as `web-*` environment secrets.
4. Variables `CF_PAGES_PROJECT`, `CF_PAGES_BRANCH`, `WEB_URL` on each `web-*` environment.
5. Run **Actions → Web deploy → Run workflow** with the environment. The build job runs at
   once; the deploy job waits for approval. Tick _dry run_ to build and package only.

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
- `DEPLOY.md`: deep-link fallback notes for other hosts.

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

`apiBase: null` runs the site without a backend (cards, twins, groups, wall and sign-in turn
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

### 3.4 Alternative: sitcon.org sub-path

To serve under `https://sitcon.org/2027/unwrapped/` instead of the subdomain, set
`WEB_BASE_PATH=/2027/unwrapped/` and rebuild. Then:

- Every request under `/2027/unwrapped/` that is not a file must return
  `/2027/unwrapped/index.html` with status 200; `/2027/unwrapped/auth/github` above all.
- `config.json` lives at `/2027/unwrapped/config.json`.
- The OAuth callback becomes `https://sitcon.org/2027/unwrapped/auth/github`.
- `CORS_ALLOWED_ORIGINS=https://sitcon.org`.
- sitcon.org's own CSP and headers apply; they must allow what `_headers` lists, and no
  other page on sitcon.org may read this app's storage (the delete token is kept out of
  localStorage for this reason).

### 3.5 Backup host: GitHub Pages

If Cloudflare Pages is unavailable: download the `web-dist-web-production` artifact, copy
`index.html` to `404.html`, push the contents to a `gh-pages` branch (or deploy with
`actions/deploy-pages`), set the custom domain to `unwrapped.sitcon.party`. GitHub Pages ignores
`_headers`, so the CSP and security headers are lost; acceptable only as a stopgap.

---

## 4. GitHub OAuth Apps {#oauth}

One OAuth App **per environment**; never share a client secret between them.

1. github.com/organizations/sitcon-tw/settings/applications → **New OAuth App**.
2. Production: name `SITCON 2027 Unwrapped`, homepage `https://unwrapped.sitcon.party`,
   **Authorization callback URL `https://unwrapped.sitcon.party/auth/github`**.
   Staging: name `SITCON 2027 Unwrapped (staging)`, callback
   `https://unwrapped-staging.sitcon.party/auth/github`.
   Local development, if needed: a third app with `http://localhost:5173/auth/github`.
3. Leave _Enable Device Flow_ off. Generate a client secret.
4. Put `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` into the app's environment in Dokploy. The frontend learns the client id from `/v1/meta`; the secret never leaves the API.
5. After 2027-03-13, revoke all user tokens (OAuth App → _Revoke all user tokens_) and delete
   the apps.

### 4.1 Lookup token {#lookup-token}

The default flow asks for a GitHub username instead of a sign-in. The API then reads that
user's public contribution calendar, PR and review counts and public repos through GitHub's
GraphQL API (`GET /v1/github/users/{login}/snapshot`). GraphQL needs a token, so the API holds
one: `GITHUB_LOOKUP_TOKEN`.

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
5. Give staging its own token, ideally from a second account: tokens of one account share its
   budget, so staging traffic would otherwise spend production's. After 2027-03-13, delete
   the tokens.

Answers are cached in memory for 10 minutes per (login, year) and concurrent requests for the
same user share one GitHub lookup, so a venue full of people costs far less than one lookup each.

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
   - Environment: leave empty (the workflow uses `npm-next` and `npm-latest`; GitHub's
     environment protection is the gate).
   - Allowed actions: tick **Allow npm publish** (only `npm stage publish` is allowed by
     default, and the workflow publishes directly: without it npm answers `E403 OIDC
permission denied`). Tick **Allow npm dist-tag** too: while `latest` is still the `0.0.0-*` name placeholder, the workflow points it at each prerelease so a plain `npx @sitcon/unwrapped` works; the first stable release then takes `latest` as usual.
3. Same page: **Publishing access → Require two-factor authentication and disallow tokens**,
   so only the trusted publisher can publish.
4. Revoke any old automation tokens for the package.

### 5.2 Releasing

GitHub → **Actions → Collector release → Run workflow**, on `main`:

- **bump**: `prerelease` (`1.0.0-beta.1` → `1.0.0-beta.2`), `patch` (from a prerelease:
  `1.0.0-beta.2` → `1.0.0`; otherwise `1.0.0` → `1.0.1`), `minor`, `major`, or `prepatch`,
  `preminor`, `premajor` (a new `-<preid>.0`).
- **preid**: the id for the `pre*` bumps (`beta`, `rc`, ...).
- **version**: an exact version instead of the bump, e.g. `1.0.0-rc.1`.
- **dist tag**: `auto` (prerelease → `next`, stable → `latest`), or force `latest` / `next`.
  Pick `latest` for a beta that plain `npx @sitcon/unwrapped` should install.
- **dry run**: check everything and `npm publish --dry-run`; push and publish nothing.

The run works out the version and fails if `collector-v<version>` or that npm version
already exists. It then typechecks, runs the collector's and its bundled packages' full
tests, builds, smoke-tests `--version`, checks the `npm pack --dry-run` file list
(`package.json`, `dist/cli.js`, `dist/rubrics/*`, README, LICENSE only), packs with pnpm and
`npm publish --dry-run`s. Only when all of that passes does it commit
`chore(collector): release <version>` to `main`, tag `collector-v<version>`, push both
atomically (if `main` moved during the run, nothing is pushed: run it again), and publish:

- with dist tag `auto`, a version with `-` (prerelease) goes to dist-tag **`next`** (`npm-next`);
- a plain version goes to **`latest`** (`npm-latest`; waits for approval if that environment
  has required reviewers).

`package.json` must keep `repository.url` pointing at this repository, or npm rejects the
provenance (`E422`). After the publish, npm runs an automated review: the version shows as
_Validating_ on npmjs.com and is not installable until it finishes. Check with
`npm view @sitcon/unwrapped dist-tags`, and the provenance badge on npmjs.com.

Pushing a tag by hand still works: bump `version` in `packages/collector/package.json` on
`main`, then `git tag -a collector-v<version> -m '@sitcon/unwrapped <version>'` and push the
tag. The run fails unless the tag equals the package version.

Release a stable version through `next` first: release `1.0.0-rc.1` (version field), try it
with `npx @sitcon/unwrapped@next`, then run again with bump `patch` for `1.0.0`.

---

## 6. Secrets and accounts summary

| Where              | What                                                                                                       | Who creates it           |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------ |
| GitHub env `web-*` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`                                                            | Cloudflare account admin |
| Dokploy env        | `POSTGRES_PASSWORD`, `HMAC_SECRET`, `ADMIN_TOKEN_HASH`, `GITHUB_CLIENT_SECRET`, `GITHUB_LOOKUP_TOKEN`, ... | Dokploy admin            |
| npmjs.com          | trusted publisher for `collector-release.yml`                                                              | `@sitcon` npm org owner  |
| GitHub org         | OAuth Apps (production, staging)                                                                           | sitcon-tw org owner      |
| Bot GitHub account | lookup tokens with no scopes (§4.1)                                                                        | sitcon-tw org owner      |
| GitHub repo        | environments with required reviewers, variables, branch protection                                         | repo admin               |

`GITHUB_TOKEN` is the only token the workflows use besides these (GHCR push, issues for the
purge check), each with the narrowest `permissions` block.
