# SITCON 2027 Unwrapped

A year-in-review for developers: a local collector produces an `SC42.1.…` string, the website decodes it into stories and share cards, and an optional Rust backend handles only the features a user opts into. Design: [`PLAN.md`](PLAN.md). Implementation plan: [`docs/impl/PLAN-impl.md`](docs/impl/PLAN-impl.md).

## Try it locally

You need Node 24 and pnpm (`corepack enable`). Backend features also need Docker and stable Rust.

### 1. The site, with no backend

```sh
pnpm install
pnpm dev                         # http://localhost:5173
```

The core experience runs entirely in the browser. In dev builds, these shortcuts are available (they are compiled out of production):

| URL                                                   | What                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/story?fixture=full`                                 | Every story with demo data. Other fixtures: `no-agent`, `no-github`, `sparse`. |
| `/story?fixture=full&story=coding-place`              | Jump to one story. Add `&freeze=0.5` to hold a frame.                          |
| `/quiz`                                               | The 13-question quiz, which needs no data                                      |
| `/lab`, `/lab/stories`, `/lab/universe`, `/lab/cards` | Design system, story player, universe renderer, card compositor                |

### 2. With your own data

The prompt on `/start` refers to `npx @sitcon/unwrapped`, which isn't published yet. Use the local build instead:

```sh
pnpm build:collector
pnpm unwrapped collect --modules git,agent,shell,leaks --emails you@example.com --nonce <number from the /start prompt>
pnpm unwrapped finalize          # prints the SC42 string and saves ~/.sitcon-unwrapped/sc42.txt
```

Paste the string on `/start`, or drop `sc42.txt` onto the paste box. A nonce mismatch only shows a warning.

- **Agent verdicts, anger reasons and collaboration types:** add `semantic` to `--modules`, then ask your agent (Claude Code or Codex) to label the task files in `~/.sitcon-unwrapped/tasks/` using the rubric linked in each file, and write the results to `labels/`. Then run `finalize`.
- **Clean up:** `pnpm unwrapped clean` deletes the temporary files. Add `--all` to also delete `sc42.txt`.

### 3. With the backend

The backend powers the Cosmic Twin, groups, the question wall, the README card and share links.

```sh
pnpm dev:api                     # loads .env (or .env.example), starts Postgres, serves http://localhost:8080
DB_PORT=55432 pnpm dev:api       # if port 5432 is taken
```

- The site uses `http://localhost:8080` (`apps/web/public/config.json`).
- Question wall: `/wall` is the projector view. `/admin/questions` is moderation; the dev token is `dev-admin-token`.
- GitHub login (GitHub data, `/groups`):
  1. Create a GitHub OAuth App with the callback `http://localhost:5173/auth/github`.
  2. Copy `.env.example` to `.env`.
  3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env`.

### 4. On your phone (same Wi-Fi)

```sh
pnpm --filter web dev --host     # open http://<laptop-ip>:5173 on the phone
```

For backend features from the phone, two local-only changes are needed (don't commit them):

1. In `apps/web/public/config.json`, point `apiBase` and `allowedBackends` to `http://<laptop-ip>:8080`.
2. In `.env`, add `http://<laptop-ip>:5173` to `CORS_ALLOWED_ORIGINS`.

### 5. Production-like build

```sh
pnpm --filter web build && pnpm --filter web preview      # http://localhost:4173; add VITE_LAB=1 to the build to keep the shortcuts
```

## Layout

| Path                            | What                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `apps/web`                      | React SPA (Vite, TanStack Router, Tailwind, Base UI, Motion)                 |
| `packages/codec`                | `@unwrapped/codec`: SC42 string format, shared by web and collector          |
| `packages/model`                | `@unwrapped/model`: type contracts and pure view-model functions             |
| `packages/content`              | `@unwrapped/content`: data tables and the copy deck (`copy/*.ts`)            |
| `packages/collector`            | `@sitcon/unwrapped`: the `npx` CLI (Node ≥ 20, single file, no runtime deps) |
| `tools/eslint-plugin-unwrapped` | Custom lint rules (`unwrapped/no-cjk-literal`)                               |
| `crates/api`                    | Rust backend (axum, utoipa, sqlx/Postgres)                                   |

## Commands

Requires Node 24 (`.nvmrc`), pnpm (version in `package.json`), stable Rust and Docker.

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter web dev            # http://localhost:5173
pnpm --filter web e2e            # Playwright: iPhone 15 (WebKit) and Pixel 7 (Chromium)
pnpm exec playwright install chromium webkit   # once, for browser tests

cp .env.example .env
docker compose up -d db          # Postgres 17; set DB_PORT if 5432 is taken
scripts/cargo.sh fmt --check && scripts/cargo.sh clippy --all-targets -- -D warnings && scripts/cargo.sh test   # resource-limited; never call cargo directly
pnpm dev:api                     # http://localhost:8080/v1/health (see Try it locally)
```

If WebKit's system libraries are missing locally, `PW_IPHONE_ENGINE=chromium pnpm --filter web e2e` runs the iPhone 15 profile on Chromium. CI runs it on WebKit.

## Rules

- Styles use only the `@theme` tokens in `apps/web/src/styles/theme.css`; `@shadcn/lint` enforces this.
- UI text lives in `packages/content/copy/*.ts`; `apps/web/src` may not contain CJK literals.
- The SPA's base path comes from `VITE_BASE_PATH`; backends are set in `apps/web/public/config.json` at deploy time.
