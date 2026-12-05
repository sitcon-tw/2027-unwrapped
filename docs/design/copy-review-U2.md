# Copy review U2a: username first

On 2026-12-05 the user redefined the entry flow:

1. You see the first page and click.
2. We ask for your GitHub username.
3. We show the prompt to paste. Options sit behind one secondary button.

They also asked why we needed their git email at all. We only used it to tell their own commits from co-authors' in shared repos, and the collector can do that on its own machine. So the email field is gone. The collector now uses git config (global, per repo and `includeIf`) plus the GitHub noreply addresses of the login.

The same rules as U1b apply (`copy-review-U1.md`):

- Say the deal once.
- Name things by what they give you.
- Every line answers a question the person has at that moment.

All strings are in `packages/content/copy/flow.ts`, except the privacy promise, which is in `optin.ts`. `max` is the on-screen budget in characters, spaces included. For a new string, `max` is its actual length.

## Three steps (F1 strip and F2–F4 indicator)

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `step1` | 挑你想回顧的 | 你的 GitHub (10) | The first step is now telling us who you are. Choosing modules became an option inside F3. |
| `step2` | 交給你的 agent | 貼給你的 agent (10) | The user's own words. "Paste" says what you actually do. It is also F3's title, so one phrase names one thing. |
| `step3` | 貼回字串 | unchanged (10) | Still true. |
| `step2Note` | (new; the strip reused `homePrivacy`) | 在你電腦上跑 (6) | The spec puts the privacy promise on ② of the home strip. Home's privacy link right below already reads 原始資料不離開你的電腦, so the same sentence would appear twice, a few pixels apart. This line gives the step-level version of the promise (where it runs), and the link gives the full one. Six characters so it stays on one line under the icon at 375px; 只在你的電腦上跑 wrapped. |
| `step3Payoff` | 拆開你的 2026 | **removed** | Only the F2 intro strip used it, and that strip is gone: home already tells the deal, and on a phone the keyboard needs the space. |

## F2 your GitHub (new)

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `githubTitle` | (new) | 你的 GitHub 帳號是？ (14) | One question, which is also the field's accessible name. |
| `githubHint` | (new) | 只讀公開資料，不用登入 (11) | Answers the two worries a username field raises: what do you read, and do I have to sign in? |
| `githubHintLocal` | (new) | 只在你的電腦上用來認出你的 commit (20) | Replaces the hint when the backend has no lookup. Nothing is read from GitHub then, so the first hint would be untrue. This says what the login still does. |
| `githubReads` | (was `moduleGithubReads`: 讀：貢獻日曆、PR、review、歷年貢獻) | 讀：公開的貢獻日曆、PR、review、repo (24) | Under 會讀什麼？. 公開的 is the point now that there is no sign-in. `repo` covers the public repo names the time machine uses. |
| `githubSends` | (was `moduleGithubSends`: 送：不經過字串，網站直接向 GitHub 讀) | 送：帳號會傳到 SITCON 的伺服器，只用來向 GitHub 查公開資料，伺服器不留存 (44) | The spec asks for a plain statement: the username goes to SITCON's server, only to ask GitHub for public data, and the server keeps nothing. The old line said the site talks to GitHub directly, which is no longer true. |
| `githubChecking` | (new) | 查詢中 (3) | Status while waiting, so a slow answer doesn't look broken. |
| `githubInvalid` | (new) | GitHub 帳號只有英數字和 - (17) | Says how to fix it, not that it is wrong. It covers spaces, underscores and pasted emails. |
| `githubNotFound` | (new) | 找不到這個帳號 (7) | The spec's wording for a 404. |
| `githubYear` | (new) | 2026 年的貢獻 (9) | Label under the teaser number on the confirm card. The number is the hero, so the label stays short. |
| `githubNotYou` | (new) | 不是你？ (4) | The spec's edit link. It empties the field and puts the cursor back. |
| `githubUnavailable` | (new) | 現在查不到 GitHub 資料，可以先繼續 (21) | For a 429, a 503 or no network. It says what happened and that you are not stuck. |
| `githubLoginWhy` | (new) | 登入 GitHub，故事裡才有你的貢獻 (19) | Shown above the sign-in button when the lookup is off. It gives the reason to sign in (the GitHub stories), so the button doesn't read as required. |
| `githubLogin` | 用 GitHub 登入 | unchanged (11) | Now the secondary fallback only. |
| `noGithub` | (new) | 我沒有 GitHub (10) | The spec's secondary action. Same form as home's 我沒有 agent. |
| `haveGithub` | (new) | 我有 GitHub (9) | The way back from the nickname path. |
| `nicknameTitle` | (new; was `nicknameLabel` 卡片上的名字 inside F2's GitHub row) | 卡片上要印什麼名字？ (10) | Only the no-GitHub path asks for a name now, so it gets the page's question. It also says where the name goes. |
| `nicknameHint` | 印在你的卡片上；登入 GitHub 就不用填 (22) | 沒有 GitHub 也能玩，可以留空 (18) | The title already says "card". The worry on this path is "am I missing out, and must I fill this in?". |

## F3 prompt and its options

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `promptTitle` | 你用哪個 agent？ | 貼給你的 agent (10) | The prompt no longer waits for a pick, so the page title names the action, not the question. It is the same words as ②. |
| `promptPick` | (new; the old `promptTitle` text) | 你用哪個 agent？ (11) | A small label over the logo row and the radio group's name. As a label it reads as optional, not as a gate. |
| `optionsToggle` | (new) | 調整要讀的資料 (7) | The spec's example label. It says what you adjust: the data read, not "settings". It is a ghost button, like home's side doors. |
| `modulesIntro` | 勾好的項目會寫進給 agent 的指令 (19) | 指令會跟著你的選擇即時更新 (13) | The first line of the options panel. The prompt sits right above, so the useful fact is that it follows live. |
| `emailLabel` | commit 用的 email (15) | 其他 commit email (15) | The collector finds your addresses from git config and GitHub. This field is only for the extra ones. 其他 says so. |
| `emailHint` | 只在你的電腦上用來挑出你的 commit (20) | 用公司或學校信箱 commit 的話，加在這裡 (23) | Says who needs it. Everyone else can skip it without wondering. |
| `emailInvalid` | (new) | 這不像 email，不會寫進指令 (16) | The prompt is pasted into a shell, so an address with anything shell-active is dropped. This says so, instead of failing quietly. |
| `modulesTitle` | 你想回顧哪些部分？ | **retired** | The modules step is gone. Kept, in the marked block, only for D2's `u1-onboarding.spec.ts`. |
| `moduleGithub`, `moduleGithubGives`, `moduleGithubReads`, `moduleGithubSends` | GitHub 貢獻 and lines | **removed** | GitHub is decided on F2, not by a switch. Its 讀／送 moved to `githubReads` and `githubSends`. |
| `promptNoSemantic` | 語意分析要靠 agent，這條路線會略過 | **removed** | Semantic analysis is now on by default rather than chosen, so the terminal path doesn't drop a choice the person made. The options row says why it is off (`moduleSemanticNeedsAgent`). |
| `emailFromGithub`, `emailEmpty` | 已從 GitHub 帶入, 留空就用 git 設定裡的 email | **removed** | Belonged to the removed F2 email row. |
| `nicknameLabel`, `githubLoggedIn`, `promptTitleNoAgent` | 卡片上的名字, 已登入 {login}, 貼進你的終端機 | **retired** | Belonged to removed rows. They stay in the deck, in a marked block, only because D2's `c1-flow.spec.ts` reads them. Drop them when that spec is updated. |

## F6 GitHub callback

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `authSkip` | 不登入，填暱稱 (7) | 先不登入 (4) | Sign-in is now a fallback from F2, and skipping it returns there with the login still in place. Nobody has to switch to a nickname. |

## Privacy page (`optin.ts`)

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `pGithubTitle` | GitHub 只讀必要的資料 (14) | GitHub 只讀公開資料 (13) | The default path reads public data only. |
| `pGithubBody` | 登入只要求 read:user 與 user:email；email 只用來在你的電腦上篩 commit。我們不保存你的 GitHub 存取權杖。 (73) | 你填的 GitHub 帳號會傳到 SITCON 的伺服器，只用來向 GitHub 查公開資料，伺服器不留存。改用登入時，我們不保存你的存取權杖。 (72) | The spec's plain statement about the username. The web no longer uses the email from GitHub, so that half of the old sentence was no longer true. |

## Not changed on purpose

- The prompt text (`promptIntro`, `promptRun`, `promptLabel`, `promptReport`) is unchanged. Only the command inside it changed: `--github <login>` replaces `--emails`, guarded by the golden test.
- `step3`, `promptOpen`, `promptPaste`, `promptWait`, the `hint*` lines and every F4 and F5 string are unchanged.

## F3 generic first step

| Key | Before | After (`max`) | Why |
| --- | --- | --- | --- |
| `promptOpenYours` | (new; `promptOpen` filled with 你的 agent) | 打開你的 agent，在哪個資料夾都行 (19) | With no pick, or 其他 agent, `promptOpen`'s space before `{agent}` (right for names like Codex) gave 打開 你的 agent. A string of its own reads naturally. |

## After U1a merged: placement only, no string changes

| Key | Before | After | Why |
| --- | --- | --- | --- |
| `modulesStoryCount` | Last line of the open options panel | The prompt step's `ActionBar` aside, always shown | The count is what a switch costs you. Above the buttons it stays in sight while you flip switches, instead of sitting below the list where you have to scroll to see it. |
| `promptPick`, `agent*` | Over a 4-column grid of 80 px tiles (two rows) | Over one row of 44 px chips, logo and name | The picker is optional. Two rows of big tiles pushed 複製指令 toward the fold at 375×812, and the copy button is the step's main action. |
