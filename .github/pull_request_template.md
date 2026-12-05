## What and why

<!-- One or two sentences. Link the task spec (docs/impl/tasks/<ID>.md) or issue. -->

## How it was verified

<!-- Commands run and their last lines; evidence paths for UI work (evidence/<ID>/, not committed). -->

## Checklist

- [ ] Only touches paths this change owns; shared types, other packages or new dependencies were agreed first
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (via `scripts/heavy.sh` locally)
- [ ] Rust: `scripts/cargo.sh fmt --check`, `clippy --all-targets -- -D warnings`, `test`
- [ ] UI: every element is in `docs/design/storyboard.md`; copy lives in `packages/content/copy/*` within its limit; tokens only
- [ ] Mobile checked at 375×812 and 390×844 (iPhone 15 / Pixel 7 projects); reduced motion works
- [ ] Contract changes update `docs/contracts/openapi.yaml`, `apps/web/src/api/schema.gen.ts` and the codec golden vectors on purpose
- [ ] Privacy: no raw text, paths, repo names or secrets in payloads, logs or analytics; user text escaped and length-capped
- [ ] Commits follow Conventional Commits
