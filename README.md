# SITCON 2027 Unwrapped

A year-in-review for developers: a local collector produces an `SC42.1.…` string, the website decodes it into stories and share cards, and an optional Rust backend handles only the features a user opts into. Design: [`PLAN.md`](PLAN.md). Implementation plan: [`docs/impl/PLAN-impl.md`](docs/impl/PLAN-impl.md).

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
scripts/cargo.sh run -p unwrapped-api       # http://localhost:8080/v1/health
```

If WebKit's system libraries are missing locally, `PW_IPHONE_ENGINE=chromium pnpm --filter web e2e` runs the iPhone 15 profile on Chromium. CI runs it on WebKit.

## Rules

- Styles use only the `@theme` tokens in `apps/web/src/styles/theme.css`; `@shadcn/lint` enforces this.
- UI text lives in `packages/content/copy/*.ts`; `apps/web/src` may not contain CJK literals.
- The SPA's base path comes from `VITE_BASE_PATH`; backends are set in `apps/web/public/config.json` at deploy time.
