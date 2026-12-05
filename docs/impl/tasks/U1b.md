# U1b First-run clarity: friendly words, a clearer module step, a visual prompt step with agent logos

> Rules:
> - Heavy JS only via `scripts/heavy.sh`. Playwright with `--workers=1` and your own `PW_PORT`. Never `pkill -f` (it matches your own command line); kill by PID.
> - Run TARGETED tests while working. Run the whole-repo lint, typecheck and unit tests once, at the end.

## Why

These are the user's words from their first real test (read `docs/impl/feedback/2026-12-05/README.md`, sections 3 and 4).

- `/start` modules step: 「這個 UX 對於新用戶來說太 confusing 了，他們不知道這個網站會這樣運作，請用更友善一點的文字」
- `/start?step=prompt`: 「這裡我傾向被重新設計，有 Agent 的 Logo，更形象化一點」

A first-time visitor does not know the deal:
1. You choose what to look back on.
2. The site gives you a prompt.
3. You paste it into your own AI coding agent, which runs a small tool on your computer and hands you a string.
4. You paste the string back and get your 2026.

Nothing says this before we start asking questions. Fix that, and make the steps feel friendly and visual.

## Read first

- `docs/impl/README.md`
- `docs/impl/feedback/2026-12-05/README.md`
- `docs/design/storyboard.md` sections F1–F4
- `packages/content/copy/flow.ts`
- `apps/web/src/flow/*` and `apps/web/src/routes/start/route.tsx`
- `packages/collector/README.md`, for what the tool really does and needs (network for `npx`, file access in `~`)

## Paths you own

- `packages/content/copy/flow.ts`
- `apps/web/src/flow/{modules-step,prompt-step,paste-step,data-step}.tsx`, `apps/web/src/flow/{modules,prompt,paste,data-view}.ts`, and their tests
- `apps/web/src/routes/{start,auth}/**`
- `apps/web/src/assets/agents/**` (new)
- `apps/web/e2e/u1-onboarding.spec.ts` (new)
- `docs/design/storyboard.md` sections F1–F4 only
- `docs/design/copy-review-U1.md` (new)

Do NOT touch:
- `flow/ui.tsx`, `flow/scenes.ts`, `universe/**`, `ui/**`, `theme.css`: U1a owns these and is running in parallel with you.
- `routes/index/**`: P2a owns it now. I'll hand you the home part once P2a merges; see "Home" below.
- Existing e2e specs: D2 owns them. If your copy changes break one, list it in your report and I'll sequence the fix.

## Contracts with U1a (running in parallel)

- **`data-legible`**: put this attribute on every text block and control you render on the universe. U1a turns it into a quiet zone in the background. Don't fight the background with opaque cards.
- **`ActionBar`**: U1a is adding `<ActionBar aside?>{buttons}</ActionBar>` to `flow/ui.tsx` (a sticky bottom bar with a scrim; the aside slot never collides with the buttons).
  - Until I merge U1a, keep your bars inline, but make sure the aside text (21 個 story) can't overlap the buttons.
  - After the merge I'll tell you to `git merge main` and switch.

## Direction

### 1. Explain the deal once, visually, before asking anything

- At the top of the first step, add a three-step strip. Each step gets an icon and a label of ≤ 10 characters. Drafts, yours to refine:
  - ① 挑你想回顧的
  - ② 交給你的 AI agent 在你的電腦上整理
  - ③ 貼回一串代碼，看你的 2026
- Attach the privacy promise (原始資料不離開你的電腦) to step ②, where it answers the worry the moment it arises.
- Replace the bare step dots with a labelled indicator, so each step says where you are in those three.

### 2. Friendly, plain zh-TW

- Talk to the person in short sentences. No internal jargon.
- Friendlier does not mean longer. The project rule is to avoid redundant text and let the layout speak. Every line must earn its place; prefer an icon or diagram to a paragraph.

### 3. Module step

- **Title:** something like 你想回顧哪些部分？, with a one-line explainer of what happens to the choices: they go into a prompt for your agent.
- **Names:** name each module by what it gives you. Drafts:
  - GitHub 貢獻
  - 你電腦裡的 commit
  - 和 AI agent 的對話
  - 終端機指令
  - 讓 agent 讀懂你的提問 (now 語意分析)
  - 密鑰外洩收據 (now Leak Receipts)
- **Rows:** each row gets one line about the payoff, meaning what you'll see in your Unwrapped. Keep one clearly labelled disclosure (for example 會讀什麼？) holding the existing reads and sends lines. The same label must no longer repeat six times as the only text.
- **Inputs:** explain each one in one line.
  - The card name (卡片上的名字) is shown on your cards, and only it is needed without GitHub.
  - The commit emails (commit 用的 email) are used only on your computer to pick your own commits.
  - Make its relation to the GitHub toggle obvious.

### 4. Prompt step: redesign

**Agent picker:** logos, in a row or grid. Each is a monochrome cream mark plus its name, as a radio group with good keyboard behaviour.

- **Agents:** Claude Code, Codex, Gemini CLI, Cursor, GitHub Copilot, plus 其他 agent and 沒有 agent（用終端機）.
- **Logo source:** take the marks from Simple Icons and vendor only these SVG paths, not the npm package. Add `apps/web/src/assets/agents/README.md` with the source, the licence (CC0 icon data; the trademarks belong to their owners) and the date.
- **If a logo is missing:** check each exists. If one doesn't, use a neutral glyph and the name, and say so in your report.
- **Brand use:** use the marks only to show compatibility. Keep them monochrome and unaltered, with nothing that implies endorsement.
- **Persistence:** remember the choice for the session. It isn't sensitive.
- **Home entry:** coming from home's 我沒有 agent preselects the terminal option.

**Steps for the chosen agent:** after a pick, show three illustrated steps tailored to it. The big copy button is the hero.

- Example: 打開 Claude Code（在任一資料夾）→ 貼上 → 等它跑完（約 1–3 分鐘），它會給你一串 SC42. 開頭的字串.
- Research each agent's real permission flow in its official docs. For example, some sandboxes block network or shell commands by default, and `npx` needs network. Add at most one line of agent-specific hint where it matters.
- Keep the prompt text itself identical across agents unless there is a concrete reason. The collector contract is fixed.

**Transparency:**

- The raw prompt stays one tap away (看看指令內容), rendered as code.
- No mid-token breaks: wrap only at spaces, and let long tokens scroll horizontally. Today it breaks `coll|ect` and `final|ize`.
- Add a one-line summary of what the agent will do (runs `@sitcon/unwrapped` locally and uploads nothing).

**Buttons:** 我拿到字串了 is the primary (accent) action; 上一步 is secondary.

**Terminal path:** the same layout, with a terminal icon and the commands.

### 5. Paste and data-view steps

Check the copy against the same bar, so it's clear what to paste and what happens next. Keep the changes small if they already work.

### 6. Home

Draft a compact version of the three-step strip for home, placed under the CTA. Put the copy in `flow.ts` and the component in `flow/`, but don't edit `routes/index`. When P2a merges I'll ask you to `git merge main` and wire it in.

## Copy review for the user

Write `docs/design/copy-review-U1.md` as a table: string key, before, after, and why. Include every string you add or change. Keep the char limits (`max`) honest; raise one only with a reason in the table.

Also update storyboard F1–F4 with the element reasons for the new elements: the strip, the step indicator, the agent picker and the hints.

## Definition of done

- Unit tests:
  - The agent picker's state and its no-agent preselection.
  - The prompt generation is unchanged: its golden output is identical.
  - The command rendering never breaks inside a token.
- `apps/web/e2e/u1-onboarding.spec.ts`: from home through modules and the prompt (pick Codex, copy, view the raw prompt) to paste, on iPhone 15 and Pixel 7, with keyboard-only operation of the agent picker.
- Evidence in `evidence/U1b/`:
  - Screenshots of every step at 375×812, 393×852 and 1440×900.
  - A short recording of the prompt step switching agents.
- `@shadcn/lint`, a11y and `unwrapped/no-cjk-literal` are clean.
- Whole-repo lint, typecheck and unit tests pass once via `heavy.sh`.

Report with `worker_done`: the evidence paths, the copy-review doc, and any e2e specs your copy changes would break.
