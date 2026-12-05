# Copy review U1b: first-run clarity

This round answers the user's first real test (`docs/impl/feedback/2026-12-05/README.md` §3–4):

- 「這個 UX 對於新用戶來說太 confusing 了，他們不知道這個網站會這樣運作，請用更友善一點的文字」
- 「這裡我傾向被重新設計，有 Agent 的 Logo，更形象化一點」

We fixed it with three rules:

1. **Say the deal once, before asking anything.** The deal is: ① pick, ② your agent works on your computer, ③ paste the string back. It uses three short labels and three icons, not a paragraph.
2. **Name things by what they give you,** not by how they work. 語意分析 became 讓 agent 讀懂你的提問, and Leak Receipts became 密鑰外洩收據.
3. **Every new line answers a question the person has at that moment.** The new lines answer "what happens to my choices", "why does it want my email", "what do I do in Codex" and "what happens after I paste". Nothing restates what the layout or an icon already shows.

All strings are in `packages/content/copy/flow.ts`. `max` is the on-screen budget in graphemes (rules in `copy-review.md` §1). For a new string, `max` is its actual length. A raised `max` gives its reason in the "why" column. One new width applies to interpolations: in `{agent}`, the longest name is `GitHub Copilot`, which is 14.

## Three-step strip and step indicator (F1–F4)

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `stepsLabel` | (new) | 三個步驟 (4) | Accessible name of the `<ol>`. Screen readers only. |
| `step1` | (new; F2–F4 showed three unlabelled dots) | 挑你想回顧的 (10) | ① of the deal. Spec draft kept. The labels are shared by the F2 strip, the F3/F4 indicator and the home strip, so you learn them once. |
| `step2` | (new) | 交給你的 agent (10) | ②. Shortened from the draft 「交給你的 AI agent 在你的電腦上整理」 (19). "On your computer" moves into the privacy line under it and the laptop icon. |
| `step3` | (new) | 貼回字串 (10) | ③. 字串, not 代碼, because every later screen says 字串 (我拿到字串了, 貼上你拿到的字串). One word for one thing. |
| `step3Payoff` | (new) | 拆開你的 2026 (9) | Shown under ③ on F2 only. It names the payoff and echoes home's 拆開我的 2026. |
| `homePrivacy` | 原始資料不離開你的電腦 | unchanged, now also under ② (11) | The spec asks to attach the privacy promise to ②, where the worry arises. We reuse the home string rather than add a second copy. |

## F2 modules

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `modulesTitle` | 要讓 agent 讀哪些？ (13) | 你想回顧哪些部分？ (10) | Asks about the person's year, not about what a tool reads. `max` goes down. |
| `modulesIntro` | (new) | 勾好的項目會寫進給 agent 的指令 (19) | The one-line explainer of what happens to the choices. Without it, the switches look like settings for this website. |
| `moduleDetails` | 讀什麼、送什麼 (7) | 會讀什麼？ (5) | Before, this label was the only text under each of six rows. Now it is a small disclosure under a payoff line. The question form invites checking. |
| `moduleGithub` | GitHub (6) | GitHub 貢獻 (9) | Says what of GitHub. `max` raised to fit. |
| `moduleGithubGives` | (new) | 時光機：回到你的第一個 repo (16) | Payoff line. GitHub feeds story 1.9 only. |
| `moduleGit` | 本機 git (6) | 你電腦裡的 commit (12) | 本機 git is jargon. Every developer knows "commit". The name also says where it is read. `max` raised to fit. |
| `moduleGitGives` | (new) | 寫 code 的時段、語言、最像你的名人 (20) | Payoff: three of the eight stories git unlocks (1.2, 1.3, 1.10), picked to be the most concrete. |
| `moduleAgent` | Agent 對話 (8) | 和 AI agent 的對話 (14) | The spec's name. "AI" disambiguates for non-native readers. `max` raised to fit. |
| `moduleAgentGives` | (new) | 你的 agent 陣容和 agent 人格 (21) | Payoff (2.1, 2.5). |
| `moduleShell` | Shell 指令 (8) | 終端機指令 (5) | Plain word. `max` goes down. |
| `moduleShellGives` | (new) | 你的年度指令歌單 (8) | Payoff (1.7). |
| `moduleSemantic` | 語意分析 (4) | 讓 agent 讀懂你的提問 (14) | Says what the module does in the person's words. `max` raised: this was the most confusing name in the test. |
| `moduleSemanticGives` | (new) | 你最常為什麼生氣，和 agent 給你的評語 (22) | Payoff (2.2, 3.2). The verdict card is the main card, so it is worth naming. |
| `moduleSemanticNeedsAgent` | (new) | 要有 agent 才能判讀 (13) | Replaces the payoff line when the switch is disabled (no-agent entry). A disabled switch with no reason reads as a bug. |
| `moduleLeaks` | Leak Receipts (13) | 密鑰外洩收據 (6) | The spec's name. The English pun did not land as a label. |
| `moduleLeaksGives` | (new) | 你今年貼出過幾次疑似密鑰 (12) | Payoff (2.4). 疑似 keeps it honest: these are pattern matches. |
| `nicknameHint` | (new) | 印在你的卡片上；登入 GitHub 就不用填 (22) | The test found an empty input with no explanation. This says where the name goes and that it is only needed without GitHub, which shows its relation to the toggle. |
| `emailHint` | 只在你的電腦上篩 commit (15) | 只在你的電腦上用來挑出你的 commit (20) | 篩 was terse. The new line says what the email is for and where it is used. `max` raised to fit. |
| `emailFromGithub` | (new) | 已從 GitHub 帶入 (12) | Heads the GitHub addresses that were already listed unlabelled. It makes the link to the GitHub login visible. |
| `emailEmpty` | (new) | 留空就用 git 設定裡的 email (19) | Shown when there is no GitHub address. The collector falls back to `git config user.email` (`packages/collector/src/cli.ts`), so the field is optional. Saying so removes the "do I have to?" stop. |

## F3 prompt: agent picker and steps

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `promptTitle` | 貼給你的 agent (10) | 你用哪個 agent？ (11) | The page now opens with the picker. The title is its question and the group's accessible name. `max` raised by one for the full-width question mark. |
| `promptTitleNoAgent` | 貼進你的終端機 (7) | unchanged, **retired** (7) | The terminal is now a picker option under the same question. The key stays only because D2's `e2e/c1-flow.spec.ts` still reads it. Drop it with that spec's update. |
| `agentClaudeCode`, `agentCodex`, `agentGemini`, `agentCursor`, `agentCopilot` | (new) | Claude Code (11), Codex (5), Gemini CLI (10), Cursor (6), GitHub Copilot (14) | Tile names under the marks. These are the product names as their vendors write them. |
| `agentOther` | (new) | 其他 agent (8) | Anyone whose tool is not listed. |
| `agentTerminal` | (new) | 沒有 agent (8) | The natural answer to 你用哪個 agent？, and the same words as home's 我沒有 agent. The terminal icon and the steps (打開終端機) carry the 「用終端機」 half of the spec draft. The full draft does not fit a 4-column tile. |
| `agentYours` | (new) | 你的 agent (8) | Fills `{agent}` in `promptOpen` for 其他 agent. 「打開其他 agent」 would read wrong. |
| `promptStepsLabel` | (new) | 接下來 (3) | Accessible name of the three-step list. |
| `promptOpen` | (new) | 打開 {agent}，在哪個資料夾都行 (26) | Step 1. The collector works from any folder. Saying so removes "where do I run this?". |
| `promptOpenTerminal` | (new) | 打開終端機 (5) | Step 1, terminal path. |
| `promptPaste` | (new) | 貼上這段指令 (6) | Step 2. The copy button sits right under it. |
| `promptPasteTerminal` | (new) | 貼上這行指令，按 Enter (14) | Step 2, terminal. People new to terminals miss the Enter. |
| `promptWait` | (new) | 等它跑完（約 1–3 分鐘），它會給你一串 SC42. 開頭的字串 (33) | Step 3. Sets the wait, and says what the result looks like, so the person recognises it. |
| `promptWaitTerminal` | (new) | 跑完後，最後一行就是 SC42. 開頭的字串 (22) | Step 3, terminal. `finalize` prints the string as its last line (`cli.ts`). |
| `hintClaudeCode` | (new) | 它問能不能執行指令時，選 Yes (16) | Claude Code asks before each shell command, and before files outside the working folder. The run stops there if the person declines. |
| `hintCodex` | (new) | 沙盒不能連網：它要在沙盒外跑 npx 時，選允許 (24) | Codex's default sandbox (`workspace-write`, on-request approvals) has no network, and `npx` must download the package. It also writes under `~`, outside the workspace. Codex asks to rerun outside the sandbox, and the person must allow it. Source: developers.openai.com/codex (sandboxing, approvals). |
| `hintGemini` | (new) | 執行指令、讀 ~/.sitcon-unwrapped 時，選允許 (31) | Gemini CLI confirms each shell command. Its file tools are scoped to the workspace, so it has to ask (or use the shell) to read the task files under `~`. Source: geminicli.com docs (tools, file system). |
| `hintCursor` | (new) | 用 Agent 模式；沙盒擋下 npx 時，選在沙盒外執行 (29) | Only Agent mode runs commands. Cursor's terminal sandbox blocks network by default and asks to run outside it. Source: cursor.com/docs (terminal, run modes). |
| `hintCopilot` | (new) | 在 Chat 切到 Agent 模式；要執行指令時按 Allow (32) | Copilot in VS Code runs commands only in Agent mode, and asks per command. Source: code.visualstudio.com/docs/agents (approvals). The 32 is the longest hint. It fits on one line at 375 px because half of it is narrow Latin text. |
| `hintOther` | (new) | 它要能在你的電腦上執行終端機指令 (16) | The one requirement the prompt has of any agent. |
| `hintTerminal` | (new) | 需要 Node.js 20 以上 (16) | `npx` needs Node, and the collector's `engines` is `>=20`. |
| `promptNoSemantic` | (new) | 語意分析要靠 agent，這條路線會略過 (20) | Picking 沒有 agent after switching semantic analysis on drops it from the command. We say so instead of doing it silently. |
| `promptSummary` | (new) | 在你的電腦上跑 {tool}，什麼都不上傳 (32) | The spec's one-line summary of what the agent will do. `{tool}` is `@sitcon/unwrapped` (17). True for the collector: it only reads and writes local files, and the person pastes the string themselves. |
| `promptShow` | (new) | 看看指令內容 (6) | The raw prompt is one tap away. It is also the code block's accessible name. |
| `promptCopy` | 複製 (2) | 複製指令 (4) | The copy button is now the hero, a full-width button inside step 2. A bare 複製 next to nothing needs its object. |

## F4 paste

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `pasteTitle` | 把字串貼回來 (6) | 貼上你拿到的字串 (8) | Says which string: the one the agent gave you. It is also the textarea's accessible name. |
| `pasteNext` | (new) | 貼上後，先給你看它包含的全部資料 (16) | What happens next: F5 shows everything before any story plays. That earns the trust needed to paste. |

The error, warning and F5 strings were checked against the same bar. Each already tells you how to fix the problem or what you are looking at, so they are unchanged. `back` (上一步) is reused for the new back button on F4.

## Not changed on purpose

- The prompt text itself (`promptIntro`, `promptRun`, `promptLabel`, `promptReport`) is the collector contract, guarded word for word by `PROMPT.md` and now also by a golden test. It is identical for every agent.
- `module*Reads` and `module*Sends` keep their 讀： and 送： form. They are the verification layer for people who open 會讀什麼？.
