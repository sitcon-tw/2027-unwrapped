# U2a Username-first entry flow (web and collector)

> Rules (memory is tight on this machine):
> - EVERY eslint, typecheck, vitest, Playwright, vite build and node script that loads the app goes through `scripts/heavy.sh`, even on one file.
> - Playwright `--workers=1` with your own `PW_PORT`. No servers left running. Never `pkill -f`; kill by PID.
> - Targeted checks while working; whole-repo lint, typecheck and unit tests once at the end.

## Why

The user redefined the entry flow (2026-12-05). In their words:

1. User sees first page, click.
2. We ask for his GitHub username.
3. Shows the prompt they can paste. Provide a button to expand options for the user to select off specific things, but that button is secondary (just like the secondary buttons on the first page), not first class.

They also asked why we need the user's git email at all. Answer: only to tell the user's own commits from co-authors' in shared repos, and the collector can work that out locally. So the email field goes away.

Your worktree starts from U1b's branch: its strip, friendly copy, agent picker and token-safe prompt are your base. Build on them; don't redo them.

## Read first

- `docs/impl/README.md`
- `docs/impl/feedback/2026-12-05/README.md`
- `docs/design/copy-review-U1.md` and `evidence/U1b/REPORT.md` if present (U1b's decisions)
- `docs/design/storyboard.md` F1–F4
- `apps/web/src/flow/**`, `apps/web/src/routes/start/route.tsx`
- `apps/web/src/auth/snapshot.ts` (today's OAuth GitHub snapshot)
- `packages/collector/src/cli.ts`, and the collector's git author filtering

## Paths you own

- `apps/web/src/flow/**`, except `flow/ui.tsx` and `flow/scenes.ts`, which U1a owns and is still changing
- `apps/web/src/routes/{start,auth,privacy}/**`
- `apps/web/src/routes/index/route.tsx`: the strip under the CTA only (U1a may add `data-legible` attributes there)
- `apps/web/src/auth/**`, `apps/web/src/data/**`, `apps/web/src/api/**` (consume the new lookup endpoint)
- `packages/content/copy/{flow,privacy}.ts` (whichever files hold that copy)
- `packages/collector/src/**` and its tests, limited to identity and flags: `--github`, email auto-detection and the prompt contract
- `docs/design/storyboard.md` F1–F4; `docs/design/copy-review-U2.md` (new)
- `apps/web/e2e/u2-flow.spec.ts` (new). Existing specs belong to D2; list any you break.

## The new flow

### F1 Home

- Unchanged: one primary CTA and the two secondary doors.
- Update the compact strip to the new steps: ① 你的 GitHub ② 貼給你的 agent ③ 貼回字串, with the privacy promise on ②.

### F2 GitHub username (new first step)

**The input:**
- A single field for the GitHub username, with an `@` prefix.
- Attributes: `autocapitalize=none`, `autocomplete=username`, `spellcheck=false`, `enterkeyhint=next`.
- Validate against GitHub's login rule: `^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$`.

**The confirm card:**
- On a valid login (debounce about 400 ms), call `GET /v1/github/users/{login}/snapshot?year=2026` (contract below).
- Show the avatar, display name and login, plus one teaser number: the 2026 contribution total. This shows the user it's really them.
- Add a small 不是你？ link to edit.
- Keep the snapshot in memory for the stories. That replaces the OAuth sign-in in the default path.

**Actions:**
- Primary: 下一步.
- Secondary: 我沒有 GitHub. It switches to a nickname field for the cards; the GitHub stories are then unavailable, as today.

**Lookup failure modes:**
- 404: inline "找不到這個帳號".
- 429 or 503: let them continue. Offer the existing OAuth sign-in as a secondary fallback, or continue without GitHub stories.
- Lookup feature off (`meta` says so): show the OAuth button as the way to bring GitHub data, and keep "continue without".

**Remember:** keep the login for the session. It's public, so sessionStorage is fine.

### F3 Prompt

The prompt is visible immediately, with defaults. No choice gates it.

- **Defaults:** every local module is on (git, agent, shell, semantic, leaks). The command carries `--github <login>` when there is one, and no `--emails`.
- **Agent picker:** keep U1b's logo row. Choosing an agent only tailors the steps and the hint. Without a choice, show generic steps. The copy button works right away.
- **Options button:** one secondary button, styled like home's secondary buttons, labelled for example 調整要讀的資料.
  - It expands inline: the module toggles, each with its payoff line and one 會讀什麼？ disclosure (U1b's rows).
  - Below the toggles, an optional "其他 commit email" list, for people who commit with a work or school address.
  - The prompt updates live as options change.
  - Collapsed is the default and must stay visually quiet.
- **Primary:** 我拿到字串了, which leads to the paste step.

**Removed from the flow:** the standalone modules step, the 卡片上的名字 field (the login is the name; the nickname only exists in the no-GitHub path) and the email field.

**Step indicator:** three steps (GitHub, agent, paste).

### F4 Paste, then the data view

Unchanged, apart from copy consistency.

## Collector identity (local, never in the payload)

**Flags:**
- New flag `--github <login>`, validated with the same regex. Reject anything else and exit non-zero.
- Keep `--emails` as optional extras.

**Automatic author emails:** take the union of:
- `git config --global user.email`;
- each discovered repo's effective `user.email` (`git -C <repo> config --get user.email`, which resolves `includeIf`);
- when `--github` is given, the GitHub noreply addresses `<login>@users.noreply.github.com` and `<digits>+<login>@users.noreply.github.com`, matched case-insensitively;
- the `--emails` extras.

**Checks:**
- Canary test: the login and the emails never appear in the payload or in `sc42.txt`.
- Update the prompt generator and its golden test.
- The web must never put an unvalidated value into the command.

## Lookup API contract (U2b implements it in parallel)

```
GET /v1/github/users/{login}/snapshot?year=2026
200 application/json   GitHubSnapshot (packages/model), emails always []
400 problem+json       invalid login
404 problem+json       no such user
429 problem+json       Retry-After
503 problem+json       Retry-After; lookup unavailable (no server token or budget exhausted)
GET /v1/meta           features.githubLookup: boolean
```

- Until U2b merges, code against this contract with mocks. After it merges, I'll tell you to `git merge main` and regenerate the client from `docs/contracts/openapi.yaml`.
- The privacy page and the GitHub disclosure must say plainly that the username is sent to SITCON's server, only to ask GitHub for public data, and that the server doesn't keep it.

## Legibility

- Put `data-legible` on every text block and control.
- U1a's `ActionBar` arrives when U1a merges. I'll tell you; then switch your bars to it.

## Definition of done

- Unit tests:
  - Login validation.
  - Lookup states (ok, 404, 429, 503, feature off).
  - Prompt defaults and the live update from options.
  - The collector's identity detection, using fixture repos with per-repo emails, `includeIf` and noreply.
  - The canary test.
- `u2-flow.spec.ts` on iPhone 15 and Pixel 7 covers:
  - home → username (mocked lookup) → confirm → prompt → copy → options expand and a toggle → paste;
  - the no-GitHub path;
  - the lookup-unavailable path.
- Evidence: screenshots of each step at 375×812, 393×852 and 1440×900, with options collapsed and expanded, in `evidence/U2a/`.
- `docs/design/copy-review-U2.md` lists every changed string as before, after and why.
- Whole-repo lint, typecheck and unit tests pass once via `heavy.sh`.

Report with `worker_done`, including the D2 specs you broke.
