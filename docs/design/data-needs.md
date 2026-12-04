# Storyboard 的資料需求

列出 `docs/design/storyboard.md` 用到的每一個資料欄位，並和 A0 的 `docs/contracts/data-matrix.md` 比對。

## 比對狀態

**待比對。** 寫這份文件時（2026-12-04），A0 還沒有合併：`main` 上沒有 `docs/contracts/`，A0 分支也還沒有 commit。所以下表的「欄位」是 A5 提議的暫定名稱，「A0 矩陣」欄一律是「待比對」。A0 合併後，由 coordinator 指派（或回給 A5）逐列填上 A0 的正式欄位名稱，並把 §3 的缺口逐條結案。

欄位命名：`meta.*`、`git.*`、`agent.*`、`shell.*`、`semantic.*`、`leaks.*` 對應 payload 的模組 0–5；`github.*` 是 `GitHubSnapshot`；`derived.*` 是 B3 在 view-model 裡算出來的值；`local.*` 是瀏覽器端的使用者輸入或 sessionStorage；`backend.*` 來自後端 API。

## 1. 欄位清單

### 1.1 meta（模組 0）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `meta.agentName` | 字典 id（判讀的 agent，例如 Claude Code、Codex） | F5 `flow.dataAgent`、3.2 `act3.verdictFrom`、C 卡 `cards.cFrom` | 待比對 |
| `meta.modules` | 啟用的模組集合 | F5 分組、所有跳過規則 | 待比對 |
| `meta.ranges.{git,agent,shell,leaks}` | 每個來源的起訖日 | F5 `flow.dataRange`、2.1 `act2.lineupRange`、B 卡 `cards.bRange` | 待比對 |
| `meta.timezoneOffsetMin` | 分鐘 | 所有時間顯示 | 待比對 |
| `meta.nonce` | 整數 | F4 `flow.warnNonce` | 待比對 |
| `meta.collectSeconds` | 秒 | P0 `act1.etaDone` 的 `{seconds}`（沒有時用 30） | 待比對（**缺口 G-1**） |

### 1.2 git（模組 1）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `git.firstCommitAt` | epoch 秒 | 1.1 主角 | 待比對 |
| `git.commit42At` | epoch 秒；commit < 42 時不存在 | 1.2 彩蛋 `act1.year42` | 待比對 |
| `git.commits` | 整數 | 1.2 主角、A 卡、C 卡（沒有 agent 時的答案數）、3.2 `{count}` 的備援、多個跳過門檻 | 待比對 |
| `git.activeDays` | 整數 | 1.2 | 待比對 |
| `git.linesAdded`、`git.linesDeleted` | 整數 | 1.2 | 待比對 |
| `git.languages[]` | 語言 id + 改動行數千分比 | 1.3 行星、A 卡最大語言、1.5 遠距離戀愛、巴別魚門檻 | 待比對 |
| `git.hourWeekHistogram` | 24×7 整數陣列 | 1.8 地點、A 卡「午夜之後」、名人特徵（深夜比例） | 待比對 |
| `git.afterMidnightPermille` | 千分比 | A 卡 `cards.aAfterMidnight` | 待比對（可由直方圖衍生） |
| `git.repos[]` | 加鹽雜湊 id、commit 數、首次 commit 日、每月 commit 數（12 格）、最長連續天數、最後一次 commit 日 | 1.6 旅程、1.5 感情狀態（集中度、輪流、回鍋）、私人 repo 判斷 | 待比對 |
| `git.newReposPerWeek` 或 `git.repos[].firstCommitAt` | 由 repos 衍生 | 1.5 單身 | 待比對 |
| `git.repoSwitches` | 兩個主要 repo 之間依時間序切換的次數 | 1.5 三角戀 `{count}` | 待比對（**缺口 G-2**） |
| `git.revivals` | 閒置 ≥ 90 天後又有 commit 的次數 | 1.5 藕斷絲連 `{count}` | 待比對 |
| `git.reverts` | 整數（commit message 白名單字 revert） | 1.5 一言難盡、名人特徵（fix/revert 比例） | 待比對 |
| `git.fixes` | 整數 | 名人特徵 | 待比對 |
| `git.forcePushes` | 整數 | 1.5 一言難盡 `{force}` | 待比對（**缺口 G-3**） |
| `git.burstiness` | 千分比化的 burstiness 係數 | 名人特徵、1.8 黑客松 | 待比對 |
| `git.timezoneChanges` | 一年內 commit 時區 offset 改變的次數 | 1.8 機場登機門 `{count}` | 待比對 |
| `git.crossDayBursts` | 一天內爆發並跨過午夜的次數 | 1.8 黑客松 `{count}` | 待比對 |
| `git.longestSittingHours` | 單次連續寫 code 最長時數 | 1.8 圖書館 `{hours}` | 待比對 |
| `git.languageEntropy` | 千分比 | 名人特徵 | 待比對 |

### 1.3 agent（模組 2）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `agent.firstPromptAt` | epoch 秒（全年，來自 `history.jsonl` 的 timestamp） | 1.1 第二段 | 待比對 |
| `agent.message42At` | epoch 秒；人類訊息 < 42 時不存在 | 2.1 彩蛋 `act2.lineup42` | 待比對 |
| `agent.agents[]` | agent id + session 數 | 2.1 軌道與名稱 | 待比對 |
| `agent.sessions` | 整數 | 2.1 主角、2.3 門檻 | 待比對 |
| `agent.models[]` | 模型 id + 使用比例 | 2.1 模型膠囊 | 待比對 |
| `agent.wordsTyped` | 整數（你打的字數） | 2.1 | 待比對 |
| `agent.humanMessages` | 整數 | 2.5 門檻、第 42 則門檻 | 待比對 |
| `agent.replies` | 整數（agent 的回覆數） | 3.2 `act3.verdictAnswers` 的 `{count}`、C 卡「答案」 | 待比對 |
| `agent.questions` | 整數（問句數） | 3.1 分母、C 卡主數字 | 待比對 |
| `agent.whyPermille` | 千分比（「為什麼」類問句，詞庫） | 3.1 第一段、C 卡（語意關閉時的備援） | 待比對 |
| `agent.areYouSure` | 整數（反問「你確定嗎」，詞庫） | 3.1 第二段、C 卡 | 待比對 |
| `agent.overrides` | 整數（推翻 agent 提議，詞庫＋中斷） | 3.1 第三段、C 卡 | 待比對 |
| `agent.interrupts`、`agent.planModeSessions` | 整數 | 2.5 四軸（I／J） | 待比對 |
| `agent.axisRaw` | 四軸原始量（每則字數、每 session 訊息數、細節比例、情緒詞頻、短追問比例…） | 2.5、B 卡 | 待比對 |
| `agent.hourHistogram` | 24 格 | 1.8 地點的輔助特徵 | 待比對 |

### 1.4 shell（模組 3）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `shell.topCommands[]` | 前 20 名：指令（字典 id 或字串）+ 次數 | 1.7 選項與排行（用前 10）、1.4 技術年齡 | 待比對 |
| `shell.topTypo` | 打錯的字串（例如 `gti`，限長）+ 次數 | 1.7 `act1.cmdTypo` | 待比對 |
| `shell.typos` | 整數（總打錯次數） | F5 | 待比對 |

### 1.5 semantic（模組 4）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `semantic.anger.reasons[]` | 理由代碼 + 次數 | 2.2 主角、B 卡 | 待比對 |
| `semantic.anger.byHour` | 24 格（理由 × 時段交叉的時段邊際） | 2.2 24 小時環、高峰倍數 | 待比對 |
| `semantic.anger.flagged` | 整數（疑似不滿訊息數） | 2.2 門檻 | 待比對 |
| `semantic.longestLoop` | 整數（連續鬼打牆輪數） | 2.2 `act2.angerLoop` | 待比對 |
| `semantic.collab[]` | 7 型分布（千分比）+ 判讀 session 數 | 2.3、B 卡 | 待比對 |
| `semantic.questionTypes[]` | 問題類型分布 | 3.1 語意版的三個數字、社群卡「最常問」 | 待比對 |
| `semantic.verdicts[3]` | 字串，每句 ≤ 40 字 | 3.2、C 卡、README 卡（可選） | 待比對 |
| `semantic.axisAdjust` | 四軸的語意判讀修正 | 2.5 | 待比對 |

### 1.6 leaks（模組 5）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `leaks.items[]` | 類型 id、數量、來源（貼上／agent 讀到）、月份 | 2.4 收據、Leak 小卡 | 待比對 |
| `leaks.total`、`leaks.pasted`、`leaks.read` | 整數 | 2.4 | 待比對（可衍生） |
| `leaks.level` | 1–4 | 2.4 等級章、Leak 小卡 | 待比對 |
| `leaks.exampleKeyOnly` | 布林（只出現官方範例 key） | 2.4 `act2.leakExampleOnly` | 待比對 |

### 1.7 GitHubSnapshot

| 欄位 | 用在 | A0 矩陣 |
| --- | --- | --- |
| `github.login` | F2 `flow.githubLoggedIn`、宇宙種子 | 待比對 |
| `github.contributions2026` | 1.2 的備援（沒有本機 git 時） | 待比對 |
| `github.firstRepoYear` | 1.9 主角 | 待比對 |
| `github.contributionsByYear[]` | 1.9 折線 | 待比對 |
| `github.publicRepoHashes` | 1.6 公開 repo 比對（同鹽雜湊）後顯示名稱 | 待比對 |
| `github.externalMergedPrs` | 名人特徵（協作）、1.10 理由 | 待比對 |
| `github.email` | F2 email 預填 | 待比對 |

### 1.8 derived（B3）

| 欄位 | 用在 | A0 矩陣 |
| --- | --- | --- |
| `derived.techBirthYear` + 兩個凶手（工具名 + 誕生年） | 1.4 | 待比對 |
| `derived.relationType` + 證據值 | 1.5、A 卡 | 待比對 |
| `derived.place` + 證據值 | 1.8 | 待比對 |
| `derived.celebrities[3]`：id、相似度、兩個理由特徵（代碼 + 方向 high/low） | 1.10、A 卡 | 待比對 |
| `derived.persona`：四字母 + 四軸位置 | 2.5、B 卡、問卷結果 | 待比對 |
| `derived.answersCount`（agent 回覆數，沒有時 commit 數） | 3.2、C 卡 | 待比對 |
| `derived.availableStories` | 0.6 頁面清單、F2 `flow.modulesStoryCount` | 待比對 |
| `derived.angerPeak`：時段起訖 + 倍數 | 2.2 | 待比對 |
| `derived.ctaMode`：`submit` 或 `ticket`（1/15 23:59 台北時間） | 3.3 | 待比對 |

### 1.9 local 與 backend

| 欄位 | 用在 |
| --- | --- |
| `local.nickname` | 沒有 GitHub 時卡片上的名字、宇宙種子 |
| `local.mbti` | 2.5、B 卡 |
| `local.quizResult` | 2.5 對照、問卷版卡片 |
| `local.question` | 3.3、C 卡（沒有評語時）、問題牆 |
| `local.verdictIndex` | 3.2 → C 卡 |
| `local.twinDeclined` | 2.6 跳過 |
| `backend.meta.features` | 2.6、問題牆、README、社群卡的顯示與否 |
| `backend.twin`：城市、禮物指令 id | 2.6 |
| `backend.group`：人數、分布、總 commit、最常問 | /groups、社群卡 |

## 2. 不需要的資料（刻意不用）

- commit message 原文、對話原文、repo 名稱（私人）、檔案路徑：任何畫面都不顯示。
- 名人的照片：PLAN 規定不用。
- Leak 的「最危險一則」原句：只在終端機印，不進字串。

## 3. 缺口（要 A0 補上或決定）

| # | 缺口 | 影響的畫面 | 建議 |
| --- | --- | --- | --- |
| G-1 | collector 的實際耗時沒有在 PLAN 的 meta 清單裡 | P0 完成句 | **已決議（G1 #6）**：meta 新增 `collectSeconds`（整數秒）。P0 顯示實際秒數（≥ 600 秒改用分鐘）；只有欄位不存在時才用 `act1.etaDoneFallback`，不編造秒數 |
| G-2 | 「兩個 repo 輪流」需要依時間序的 repo 切換次數，PLAN 沒有列 | 1.5 三角戀 | 加 `git.repoSwitches`，或由 B3 從每週 repo 分布估算（若 A0 只給每月數字，證據句改成不帶數字） |
| G-3 | force push 從 `git log` 看不到；shell 模組又規定丟掉參數 | 1.5 一言難盡 | **已決議（G1 #2），採方案 (b)**：force push 不計數，shell 模組維持參數一律丟掉。「一言難盡」只用 `git.reverts` 判定，證據句 `act1.relationComplicatedWhy` 只引用 revert 次數；copy 與 storyboard 已移除 `{force}`。`git.forcePushes` 不再需要 |
| G-4 | 「為什麼」「你確定嗎」「推翻提議」在語意關閉時要靠詞庫，詞庫屬於 A4a | 3.1、C 卡 | A0 矩陣註明兩種來源（semantic 與 lexicon）各自的欄位 |
| G-5 | 1.8 的地點規則需要的特徵（長時段、跨日爆發、時區變化）要在 collector 端算好 | 1.8 | A0 矩陣列出這些特徵；門檻屬於 A4a |
| G-6 | 2.2 的高峰倍數需要「白天」的定義 | 2.2 | B3 定義（建議 10–18 點為白天基準） |
| G-7 | 問卷版的四軸位置只有 4 個值 | Q14、B 卡 | `derived.persona` 的位置型別要能表達問卷版 |
