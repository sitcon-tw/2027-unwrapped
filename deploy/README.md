# Deploying SITCON 2027 Unwrapped

Three things ship, each from its own workflow. Nothing deploys or publishes on its own except
the collector, on a pushed `collector-v*` tag.

| Piece                            | Where                                                                 | Workflow                                                     | Gate                                                                 |
| -------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| Frontend (`apps/web`)            | Cloudflare Pages, `https://unwrapped.sitcon.org` (`VITE_BASE_PATH=/`) | `web-deploy.yml` (manual)                                    | environment `web-production` / `web-staging`, required reviewers     |
| API (`crates/api`)               | SITCON VPS: Docker compose with Caddy, api, Postgres 17               | `api-image.yml` (build, GHCR) then `api-deploy.yml` (manual) | environment `api-production` / `api-staging`, required reviewers     |
| Collector (`packages/collector`) | npm `@sitcon/unwrapped`                                               | `collector-release.yml` (tag push)                           | `next`: none; `latest`: environment `npm-latest`, required reviewers |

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
   - `api-production`, `api-staging`
   - `npm-next`, `npm-latest`

   For `web-production`, `api-production` and `npm-latest`: tick **Required reviewers** (at
   least one person besides whoever triggers the run) and, under **Deployment branches and
   tags**, allow only `main` (web, api) or tags `collector-v*` (npm). For `npm-next` allow tags
   `collector-v*` only. Staging environments may skip reviewers.

2. **Environment secrets and variables** (per environment, never repository-wide secrets):

   | Environment | Secrets                                                  | Variables                                                                                            |
   | ----------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
   | `web-*`     | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`          | `CF_PAGES_PROJECT`, `CF_PAGES_BRANCH` (`main` for production, e.g. `staging` for staging), `WEB_URL` |
   | `api-*`     | `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` | `VPS_PORT` (default 22), `DEPLOY_DIR` (default `/srv/unwrapped`), `API_PUBLIC_URL`                   |
   | `npm-*`     | none (trusted publishing)                                | none                                                                                                 |

3. **Repository variables** (not secret; read by the build job and the purge check):

   | Variable                                  | Example                                    | Used by                                             |
   | ----------------------------------------- | ------------------------------------------ | --------------------------------------------------- |
   | `WEB_PRODUCTION_API_ORIGIN`               | `https://api.unwrapped.sitcon.org`         | web build: CSP and `config.json`                    |
   | `WEB_STAGING_API_ORIGIN`                  | `https://api-staging.unwrapped.sitcon.org` | same, staging                                       |
   | `WEB_BASE_PATH`                           | `/`                                        | web build (only change for a sub-path deploy, §3.4) |
   | `GTM_ID` (or `WEB_PRODUCTION_GTM_ID`)     | empty                                      | only if SITCON wants analytics (§3.3)               |
   | `CFP_URL`, `TICKETS_URL`, `CONTACT_EMAIL` | optional                                   | `config.json`                                       |
   | `API_PUBLIC_URL`                          | `https://api.unwrapped.sitcon.org`         | `purge-check.yml`                                   |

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

## 2. API on the VPS {#api}

### 2.1 Host

- Linux with Docker Engine and the compose plugin, ports 80 and 443 open (443/udp for HTTP/3).
- DNS: `A`/`AAAA` for `api.unwrapped.sitcon.org` pointing at the VPS (DNS only, not proxied by
  a CDN, unless you also do §2.5).
- A deploy-only user in the `docker` group:

  ```sh
  sudo useradd -m -s /bin/bash -G docker deploy
  sudo install -d -o deploy -g deploy -m 750 /srv/unwrapped
  # On your machine: a key used for nothing else
  ssh-keygen -t ed25519 -N '' -C unwrapped-deploy -f unwrapped-deploy
  # Put unwrapped-deploy.pub in /home/deploy/.ssh/authorized_keys on the VPS
  ssh-keyscan -t ed25519 api.unwrapped.sitcon.org   # -> VPS_KNOWN_HOSTS
  ```

  Secrets: `VPS_HOST` (hostname or IP), `VPS_USER=deploy`, `VPS_SSH_KEY` (contents of
  `unwrapped-deploy`), `VPS_KNOWN_HOSTS` (the keyscan line). Then delete the local key file.

- The VPS must be able to pull `ghcr.io/sitcon-tw/unwrapped-api`. Make the package public
  (GitHub → Packages → unwrapped-api → Package settings → Change visibility), or on the VPS run
  `docker login ghcr.io` once as `deploy` with a fine-grained PAT that has only
  `read:packages`.

### 2.2 Files

Copy `deploy/api/` to `DEPLOY_DIR`:

```sh
scp deploy/api/{compose.yaml,Caddyfile,backup.sh,env.example} deploy@<host>:/srv/unwrapped/
ssh deploy@<host>
cd /srv/unwrapped && cp env.example .env && chmod 600 .env && mkdir -p backups
$EDITOR .env           # §2.3
docker compose up -d   # first start; later runs come from api-deploy.yml
docker compose ps      # api and db healthy, caddy up
curl https://api.unwrapped.sitcon.org/v1/meta
```

`api-deploy.yml` (inputs: environment, image tag from `api-image.yml`, e.g. `sha-1a2b3c4`)
rewrites `API_IMAGE` in `.env`, runs `docker compose pull api && docker compose up -d`, waits
for the container health check, then checks `/v1/health` from outside.

**The image is built only in CI** (`api-image.yml`, amd64 and arm64, with SBOM and
provenance). Do not build it on the VPS or on a laptop: a container Rust build is not limited
by `scripts/cargo.sh` and can take the machine down. Verify an image with
`gh attestation verify oci://ghcr.io/sitcon-tw/unwrapped-api:<tag> -R sitcon-tw/2027-unwrapped`.

### 2.3 Environment variables {#api-environment}

All in `.env` (template: `deploy/api/env.example`). `compose.yaml` sets `APP_ENV=production`,
`PORT=8080`, `DATABASE_URL` and `TRUSTED_PROXIES` itself.

| Variable                                                                                                                                                     | Required                | Value                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `API_IMAGE`                                                                                                                                                  | yes                     | `ghcr.io/sitcon-tw/unwrapped-api:<tag>`; managed by `api-deploy.yml`                                                 |
| `API_DOMAIN`                                                                                                                                                 | yes                     | `api.unwrapped.sitcon.org` (Caddy gets its certificate for it)                                                       |
| `ACME_EMAIL`                                                                                                                                                 | yes                     | Let's Encrypt contact                                                                                                |
| `POSTGRES_USER`, `POSTGRES_DB`                                                                                                                               | no                      | default `unwrapped`                                                                                                  |
| `POSTGRES_PASSWORD`                                                                                                                                          | yes                     | `openssl rand -hex 32`                                                                                               |
| `CORS_ALLOWED_ORIGINS`                                                                                                                                       | yes                     | `https://unwrapped.sitcon.org` (exact origins, comma separated, no `*`)                                              |
| `CORS_ALLOWED_ORIGIN_PATTERNS`                                                                                                                               | no                      | e.g. `https://*.unwrapped-staging.sitcon.org`                                                                        |
| `CORS_PATTERN_SUFFIXES`                                                                                                                                      | with patterns           | `unwrapped-staging.sitcon.org`; must be a domain SITCON owns. Shared suffixes such as `pages.dev` are refused (D3-9) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                                                                                                                   | for sign-in             | this environment's OAuth App (§4); empty turns `github` off                                                          |
| `GITHUB_LOOKUP_TOKEN`                                                                                                                                        | for the username lookup | a token with no scopes (§4.1); empty turns the lookup off (`githubLookup: false`, 503)                               |
| `ADMIN_TOKEN_HASH`                                                                                                                                           | while `questions` is on | hex SHA-256 of the moderator token                                                                                   |
| `HMAC_SECRET`                                                                                                                                                | yes                     | ≥ 32 bytes: `openssl rand -base64 48`                                                                                |
| `PUBLIC_BASE_URL`                                                                                                                                            | yes                     | `https://api.unwrapped.sitcon.org` (https in production)                                                             |
| `FRONTEND_URL`                                                                                                                                               | yes                     | `https://unwrapped.sitcon.org`                                                                                       |
| `FEATURES`                                                                                                                                                   | no                      | subset of `cards,twins,groups,questions,github`; empty = all                                                         |
| `RUST_LOG`                                                                                                                                                   | no                      | `info`                                                                                                               |
| `QUESTIONS_PENDING_MAX`, `QUESTIONS_PENDING_PER_SOURCE`, `SSE_MAX_STREAMS`, `SSE_MAX_STREAMS_PER_SOURCE`, `SSE_MAX_LIFETIME_SECS`, `EVENTS_MAX_ROWS_PER_DAY` | no                      | defaults in `crates/api/README.md`                                                                                   |
| `BACKUP_KEEP_DAYS`                                                                                                                                           | no                      | 7                                                                                                                    |
| `PURGE_AFTER`                                                                                                                                                | no                      | `2027-03-13T23:59:59+08:00`; used by `backup.sh` only (the api has it built in)                                      |

The api refuses to start in production with a wildcard origin, a plain-http URL, a missing
`TRUSTED_PROXIES` or a missing `ADMIN_TOKEN_HASH` while questions are on; read
`docker compose logs api` if it restarts.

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

### 2.5 Reverse proxy and `X-Forwarded-For`

Caddy terminates TLS (automatic certificates), proxies to `api:8080`, does not buffer the
question wall's server-sent events, and strips query strings and auth headers from its access
log. It sits at the fixed address `172.30.42.10`, which is the api's only `TRUSTED_PROXIES`
entry: the api reads `X-Forwarded-For` only from Caddy, and Caddy, trusting no upstream,
writes the real peer address there. Rate limits are per client IP (IPv6 per /64), so this
chain must be right or the whole venue shares one bucket.

If you put a CDN or Cloudflare's proxy in front of the API, add its published IP ranges to
Caddy's `trusted_proxies` (commented in the `Caddyfile`) so Caddy keeps the client address the
CDN reports. Do not add them to the api's `TRUSTED_PROXIES`.

Any other proxy works if it (1) overwrites, not appends to, `X-Forwarded-For` when the
request comes from the internet, (2) does not buffer `text/event-stream`, and (3) is the only
address in `TRUSTED_PROXIES`.

### 2.6 CORS examples

```sh
# production
CORS_ALLOWED_ORIGINS=https://unwrapped.sitcon.org
CORS_ALLOWED_ORIGIN_PATTERNS=
CORS_PATTERN_SUFFIXES=

# staging, with Pages preview deployments on a custom domain SITCON owns
CORS_ALLOWED_ORIGINS=https://staging.unwrapped.sitcon.org
CORS_ALLOWED_ORIGIN_PATTERNS=https://*.unwrapped-staging.sitcon.org
CORS_PATTERN_SUFFIXES=unwrapped-staging.sitcon.org
```

`https://*.pages.dev` cannot be allowed: anyone can publish under `pages.dev`. Check with:

```sh
curl -si -X OPTIONS https://api.unwrapped.sitcon.org/v1/meta \
  -H 'Origin: https://unwrapped.sitcon.org' -H 'Access-Control-Request-Method: GET' | grep -i access-control
curl -si -X OPTIONS https://api.unwrapped.sitcon.org/v1/meta \
  -H 'Origin: https://evil.example' -H 'Access-Control-Request-Method: GET' | grep -i access-control   # nothing
```

### 2.7 Backups and the purge promise {#backups}

The `backup` service runs `backup.sh` once a day: a `pg_dump` (custom format) into
`DEPLOY_DIR/backups`, kept `BACKUP_KEEP_DAYS` days. PLAN promises that twins, groups and
questions are gone after 2027-03-13, so one day after `PURGE_AFTER` the script deletes every
dump taken before that point; only post-purge dumps remain. Copies of the dumps made anywhere
else (off-site storage) must be deleted by 2027-03-15 as well.

Restore:

```sh
docker compose exec -T db pg_restore --clean --if-exists -U unwrapped -d unwrapped < backups/unwrapped-<stamp>.dump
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
2. Custom domain: `unwrapped.sitcon.org` (CNAME to `<project>.pages.dev`). Staging, e.g.
   `staging.unwrapped.sitcon.org`.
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
  "apiBase": "https://api.unwrapped.sitcon.org",
  "allowedBackends": ["https://api.unwrapped.sitcon.org"],
  "gtmId": null,
  "cfpUrl": "https://sitcon.org/2027/cfp/",
  "ticketsUrl": "https://sitcon.org/2027/",
  "contactEmail": "contact@sitcon.org"
}
```

`apiBase: null` runs the site without a backend (cards, twins, groups, wall and sign-in turn
off). Changing the API origin also needs a new `_headers` (CSP): rebuild.

### 3.3 GTM and Meta Pixel

Analytics is off unless `gtmId` is set. With it, the app loads GTM only on `/` and `/privacy`,
turns navigation away from them into full page loads (GTM cannot be unloaded), and sends only
whitelisted events (`analytics.track`); no year-in-review data ever reaches the data layer.
For the SITCON web team, in the GTM container used here:

- **Meta Pixel: turn `autoConfig` off** (`fbq('set', 'autoConfig', false, '<pixel id>')`
  before `init`). With it on, Pixel scrapes buttons and page metadata on its own.
- No automatic click, form or scroll triggers, no history-change triggers on other routes.
- Custom HTML tags inject inline script, which the CSP blocks (it hashes only the scripts of
  `index.html`). Use built-in tag templates; if inline tags are unavoidable, add their hashes
  to `script-src` in `prepare.mjs`.
- Setting `GTM_ID` adds `https://www.googletagmanager.com` and Google Analytics' hosts to the
  CSP. A Pixel served through GTM also needs `https://connect.facebook.net` (script) and
  `https://www.facebook.com` (img, connect): add them in `prepare.mjs` if used.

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
`actions/deploy-pages`), set the custom domain to `unwrapped.sitcon.org`. GitHub Pages ignores
`_headers`, so the CSP and security headers are lost; acceptable only as a stopgap.

---

## 4. GitHub OAuth Apps {#oauth}

One OAuth App **per environment**; never share a client secret between them.

1. github.com/organizations/sitcon-tw/settings/applications → **New OAuth App**.
2. Production: name `SITCON 2027 Unwrapped`, homepage `https://unwrapped.sitcon.org`,
   **Authorization callback URL `https://unwrapped.sitcon.org/auth/github`**.
   Staging: name `SITCON 2027 Unwrapped (staging)`, callback
   `https://staging.unwrapped.sitcon.org/auth/github`.
   Local development, if needed: a third app with `http://localhost:5173/auth/github`.
3. Leave _Enable Device Flow_ off. Generate a client secret.
4. Put `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` into that environment's `.env` on the
   VPS. The frontend learns the client id from `/v1/meta`; the secret never leaves the API.
5. After 2027-03-13, revoke all user tokens (OAuth App → _Revoke all user tokens_) and delete
   the apps.

### 4.1 Lookup token {#lookup-token}

The default flow asks for a GitHub username instead of a sign-in. The API then reads that
user's public contribution calendar, PR and review counts and public repos through GitHub's
GraphQL API (`GET /v1/github/users/{login}/snapshot`). GraphQL needs a token, so the API holds
one: `GITHUB_LOOKUP_TOKEN`.

The token reads **public data only**. Give it no scopes and no permissions: it then sees exactly
what an anonymous visitor to github.com sees, and nothing of the account that owns it. It is
never logged, sent to the browser or stored anywhere but the VPS `.env`.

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
3. Put it into that environment's `.env` on the VPS as `GITHUB_LOOKUP_TOKEN=...` and restart:
   `docker compose up -d api`. `/v1/meta` then reports `"githubLookup": true`.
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
3. Same page: **Publishing access → Require two-factor authentication and disallow tokens**,
   so only the trusted publisher can publish.
4. Revoke any old automation tokens for the package.

### 5.2 Releasing

1. Bump `version` in `packages/collector/package.json` on `main` (e.g. `1.0.0-beta.1`).
2. `git tag collector-v1.0.0-beta.1 && git push origin collector-v1.0.0-beta.1`.
3. The workflow fails unless the tag equals the package version. It typechecks, runs the
   collector's and its bundled packages' full tests, builds, smoke-tests `--version`, checks
   the `npm pack --dry-run` file list (`package.json`, `dist/cli.js`, `dist/rubrics/*`, README,
   LICENSE only), packs with pnpm and `npm publish --dry-run`s, then publishes:
   - a version with `-` (prerelease) goes to dist-tag **`next`** right away (`npm-next`);
   - a plain version goes to **`latest`** after a reviewer approves the `npm-latest` run.
4. Check: `npm view @sitcon/unwrapped dist-tags`, and the provenance badge on npmjs.com.

Release a stable version through `next` first: tag `1.0.0-rc.1`, try it with
`npx @sitcon/unwrapped@next`, then bump to `1.0.0` and tag that for `latest`. _Run workflow_
on the Actions page does the whole check and a dry-run publish, without publishing.

---

## 6. Secrets and accounts summary

| Where              | What                                                                                                       | Who creates it           |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------ |
| GitHub env `web-*` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`                                                            | Cloudflare account admin |
| GitHub env `api-*` | `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`                                                   | VPS admin                |
| VPS `.env`         | `POSTGRES_PASSWORD`, `HMAC_SECRET`, `ADMIN_TOKEN_HASH`, `GITHUB_CLIENT_SECRET`, `GITHUB_LOOKUP_TOKEN`, ... | VPS admin                |
| npmjs.com          | trusted publisher for `collector-release.yml`                                                              | `@sitcon` npm org owner  |
| GitHub org         | OAuth Apps (production, staging)                                                                           | sitcon-tw org owner      |
| Bot GitHub account | lookup tokens with no scopes (§4.1)                                                                        | sitcon-tw org owner      |
| GitHub repo        | environments with required reviewers, variables, branch protection                                         | repo admin               |

`GITHUB_TOKEN` is the only token the workflows use besides these (GHCR push, issues for the
purge check), each with the narrowest `permissions` block.
