# Storyboard 的資料需求

列出 `docs/design/storyboard.md` 用到的每一個資料欄位，並和 A0 的 `docs/contracts/data-matrix.md` 比對。

## 比對狀態

**待比對。** 寫這份文件時（2026-12-04），A0 還沒有合併：`main` 上沒有 `docs/contracts/`，A0 分支也還沒有 commit。所以下表的「欄位」是 A5 提議的暫定名稱，「A0 矩陣」欄一律是「待比對」。A0 合併後，由 coordinator 指派（或回給 A5）逐列填上 A0 的正式欄位名稱，並把 §3 的缺口逐條結案。

欄位命名：`meta.*`、`git.*`、`agent.*`、`shell.*`、`semantic.*`、`leaks.*` 對應 payload 的模組 0–5；`github.*` 是 `GitHubSnapshot`；`derived.*` 是 B3 在 view-model 裡算出來的值；`local.*` 是瀏覽器端的使用者輸入或 sessionStorage；`backend.*` 來自後端 API。

## 1. 欄位清單

### 1.1 meta（模組 0）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `meta.agentName` | 字典 id（判讀的 agent，例如 Claude Code、Codex） | F5 `flow.dataAgent`、3.2 `act3.verdictFrom`、C 卡 `cards.cFrom` | `meta 1`（`MetaKey.agent`）→ `agents.json` `name`；VM `meta.verdictAgent` |
| `meta.modules` | 啟用的模組集合 | F5 分組、所有跳過規則 | `meta 5`（`MetaKey.modules`）；VM `meta.has` |
| `meta.ranges.{git,agent,shell,leaks}` | 每個來源的起訖日 | F5 `flow.dataRange`、2.1 `act2.lineupRange`、B 卡 `cards.bRange` | `meta 6`（`MetaKey.ranges`，每個來源一列，`codes.json` `source`）；VM `meta.ranges`、`meta.agentRange`。leaks 沒有自己的範圍：derived: 取它掃描的來源（transcripts、shell）的範圍 |
| `meta.timezoneOffsetMin` | 分鐘 | 所有時間顯示 | `meta 4`（`MetaKey.tzOffset`）；逐筆時間另帶 offset（`Stamp`） |
| `meta.nonce` | 整數 | F4 `flow.warnNonce` | `meta 2`（`MetaKey.nonce`）；比對 `PayloadSlice.expectedNonce` → VM `meta.nonceMismatch` |
| `meta.collectSeconds` | 秒 | P0 `act1.etaDone` 的 `{seconds}`（沒有時用 30） | `meta 9`（`MetaKey.collectSeconds`）→ VM `prologue-computing.seconds`；欄位不存在時 `seconds = null`，P0 顯示不帶數字的 `act1.etaDoneFallback`（不用 30） |

### 1.2 git（模組 1）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `git.firstCommitAt` | epoch 秒 | 1.1 主角 | `git 5`（`GitKey.firstCommit`，`Stamp`）→ VM `first-answer.firstCommit` |
| `git.commit42At` | epoch 秒；commit < 42 時不存在 | 1.2 彩蛋 `act1.year42` | `git 6`（`GitKey.commit42`，commit < 42 時為 null）→ VM `year-in-answers.commit42` |
| `git.commits` | 整數 | 1.2 主角、A 卡、C 卡（沒有 agent 時的答案數）、3.2 `{count}` 的備援、多個跳過門檻 | `git 0`（`GitKey.commits`） |
| `git.activeDays` | 整數 | 1.2 | `git 1`（`GitKey.activeDays`） |
| `git.linesAdded`、`git.linesDeleted` | 整數 | 1.2 | `git 2`、`git 3` |
| `git.languages[]` | 語言 id + 改動行數千分比 | 1.3 行星、A 卡最大語言、1.5 遠距離戀愛、巴別魚門檻 | `git 7`（`[語言 id, 千分比]`，前 12）＋ `git 8` 語言數 → VM `universe-composition` |
| `git.hourWeekHistogram` | 24×7 整數陣列 | 1.8 地點、A 卡「午夜之後」、名人特徵（深夜比例） | `git 4`（`GitKey.hourWeek`，168 格）；另有 `git 21` 半小時分布（48 格）給末班捷運的 23:00–00:30 |
| `git.afterMidnightPermille` | 千分比 | A 卡 `cards.aAfterMidnight` | `git 10`（`GitKey.lateNight`，00:00–05:59 千分比）→ `CardsVM.A.lateNight` |
| `git.repos[]` | 加鹽雜湊 id、commit 數、首次 commit 日、每月 commit 數（12 格）、最長連續天數、最後一次 commit 日 | 1.6 旅程、1.5 感情狀態（集中度、輪流、回鍋）、私人 repo 判斷 | `git 19`（前三名：`[雜湊, 開始日, 最熱的月, 最長連續天數, commit 數]`）＋ `git 18`（repo 計數）。不給每月 12 格與最後 commit 日：旅程只用到最熱的月，回鍋已由 collector 算成 `git 18.2` |
| `git.newReposPerWeek` 或 `git.repos[].firstCommitAt` | 由 repos 衍生 | 1.5 單身 | `git 18.1`（`GitReposKey.created`，今年新開的 repo 數）→ `act1.relationSingleWhy` 的 `{count}` |
| `git.repoSwitches` | 兩個主要 repo 之間依時間序切換的次數 | 1.5 三角戀 `{count}` | `git 18.4`（`GitReposKey.switches`，collector 依時間序計算兩個主要 repo 間的切換） |
| `git.revivals` | 閒置 ≥ 90 天後又有 commit 的次數 | 1.5 藕斷絲連 `{count}` | `git 18.2`（`GitReposKey.revived`） |
| `git.reverts` | 整數（commit message 白名單字 revert） | 1.5 一言難盡、名人特徵（fix/revert 比例） | `git 13`（`GitKey.reverts`） |
| `git.fixes` | 整數 | 名人特徵 | `git 12`（`GitKey.fixes`） |
| `git.forcePushes` | 整數 | 1.5 一言難盡 `{force}` | removed（G1 decision 2，revert-only）。`git 14` 永久保留不用 |
| `git.burstiness` | 千分比化的 burstiness 係數 | 名人特徵、1.8 黑客松 | `git 11`（`GitKey.burstiness`，−1000..1000） |
| `git.timezoneChanges` | 一年內 commit 時區 offset 改變的次數 | 1.8 機場登機門 `{count}` | `git 20`（`GitKey.tzChanges`，依時間序的 offset 變化次數）；`act1.placeAirportWhy` 的 `{count}` = derived: `git 15` 的時區數 − 1 |
| `git.crossDayBursts` | 一天內爆發並跨過午夜的次數 | 1.8 黑客松 `{count}` | `git 16.5`（`GitSessionKey.crossDayBursts`） |
| `git.longestSittingHours` | 單次連續寫 code 最長時數 | 1.8 圖書館 `{hours}` | `git 16.6`（`GitSessionKey.longestDaytimeMinutes`，平日 08–18 點開始的最長 session，分鐘）；`{hours}` = derived: round(分鐘 / 60)。全天最長另在 `git 16.2` |
| `git.languageEntropy` | 千分比 | 名人特徵 | `git 9`（`GitKey.languageEntropy`，單位是 millibit，不是千分比） |

### 1.3 agent（模組 2）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `agent.firstPromptAt` | epoch 秒（全年，來自 `history.jsonl` 的 timestamp） | 1.1 第二段 | `agent 8`（`AgentKey.firstRequest`，含 history.jsonl） |
| `agent.message42At` | epoch 秒；人類訊息 < 42 時不存在 | 2.1 彩蛋 `act2.lineup42` | `agent 9`（`AgentKey.message42`，< 42 時為 null） |
| `agent.agents[]` | agent id + session 數 | 2.1 軌道與名稱 | `agent 0`（`[agent id, session, 訊息, 回覆]`） |
| `agent.sessions` | 整數 | 2.1 主角、2.3 門檻 | `agent 2`（`AgentKey.sessions`） |
| `agent.models[]` | 模型 id + 使用比例 | 2.1 模型膠囊 | `agent 1`（`[模型 id, 回覆數]`）；比例 = derived: 回覆數 / `agent 6` |
| `agent.wordsTyped` | 整數（你打的字數） | 2.1 | `agent 4`（`AgentKey.chars`，grapheme 數，transcript 期間） |
| `agent.humanMessages` | 整數 | 2.5 門檻、第 42 則門檻 | 全年 `agent 3`（第 42 則門檻）；2.5 門檻用 transcript 期間的 `agent 18`（四軸的分母） |
| `agent.replies` | 整數（agent 的回覆數） | 3.2 `act3.verdictAnswers` 的 `{count}`、C 卡「答案」 | `agent 6`（`AgentKey.replies`）→ VM `meta.answers` |
| `agent.questions` | 整數（問句數） | 3.1 分母、C 卡主數字 | `agent 5`（`AgentKey.questions`） |
| `agent.whyPermille` | 千分比（「為什麼」類問句，詞庫） | 3.1 第一段、C 卡（語意關閉時的備援） | derived: 有 semantic 時 = `semantic 4` 的 WHY / `semantic 7.2`；沒有時 = `agent 15`（`whyLex`）/ `agent 5` → VM `three-whys.why`（附 `source`） |
| `agent.areYouSure` | 整數（反問「你確定嗎」，詞庫） | 3.1 第二段、C 卡 | `agent 16`（`confirmLex`，只用詞庫；語意開關不影響） |
| `agent.overrides` | 整數（推翻 agent 提議，詞庫＋中斷） | 3.1 第三段、C 卡 | `agent 17`（`overrideLex`，詞庫＋位置規則；語意開關不影響） |
| `agent.interrupts`、`agent.planModeSessions` | 整數 | 2.5 四軸（I／J） | `agent 10`、`agent 11` |
| `agent.axisRaw` | 四軸原始量（每則字數、每 session 訊息數、細節比例、情緒詞頻、短追問比例…） | 2.5、B 卡 | `agent 14.0–14.7`（`AgentAxesKey`） |
| `agent.hourHistogram` | 24 格 | 1.8 地點的輔助特徵 | `agent 7`（24×7，全年）；24 格 = derived: 依小時加總 |

### 1.4 shell（模組 3）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `shell.topCommands[]` | 前 20 名：指令（字典 id 或字串）+ 次數 | 1.7 選項與排行（用前 10）、1.4 技術年齡 | `shell 1`（`[字典 id 或字串, 次數]`，前 20） |
| `shell.topTypo` | 打錯的字串（例如 `gti`，限長）+ 次數 | 1.7 `act1.cmdTypo` | `shell 2` 第一筆（`[原字, 想打的指令 id, 次數]`） |
| `shell.typos` | 整數（總打錯次數） | F5 | `shell 3`（`ShellKey.typoTotal`） |

### 1.5 semantic（模組 4）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `semantic.anger.reasons[]` | 理由代碼 + 次數 | 2.2 主角、B 卡 | `semantic 0`（`[理由 id, 次數]`） |
| `semantic.anger.byHour` | 24 格（理由 × 時段交叉的時段邊際） | 2.2 24 小時環、高峰倍數 | `semantic 1`（24 格）；理由 × 4 小時交叉在 `semantic 2` |
| `semantic.anger.flagged` | 整數（疑似不滿訊息數） | 2.2 門檻 | `semantic 7.0`（生氣任務樣本數）；門檻用 derived: `semantic 0` 非 OTHER 的總和 |
| `semantic.longestLoop` | 整數（連續鬼打牆輪數） | 2.2 `act2.angerLoop` | `agent 12`（`AgentKey.longestLoop`）：collector 確定性計算，放在 agent 模組，不需要語意 |
| `semantic.collab[]` | 7 型分布（千分比）+ 判讀 session 數 | 2.3、B 卡 | `semantic 3`（`[型態 id, session 數]`）＋ `semantic 7.1` 樣本數；千分比 = derived |
| `semantic.questionTypes[]` | 問題類型分布 | 3.1 語意版的三個數字、社群卡「最常問」 | `semantic 4`（`[類型 id, 次數]`）＋ `semantic 7.2` |
| `semantic.verdicts[3]` | 字串，每句 ≤ 40 字 | 3.2、C 卡、README 卡（可選） | `semantic 5`（0–3 句，finalize 會剔除不合格的） |
| `semantic.axisAdjust` | 四軸的語意判讀修正 | 2.5 | `semantic 6`（`[F 千分比, J 千分比]`）：只修正 M/F 與 I/J 兩軸 |

### 1.6 leaks（模組 5）

| 欄位 | 型別與單位 | 用在 | A0 矩陣 |
| --- | --- | --- | --- |
| `leaks.items[]` | 類型 id、數量、來源（貼上／agent 讀到）、月份 | 2.4 收據、Leak 小卡 | `leaks 0`（`[類型, 來源, 月份, 等級, 次數]`） |
| `leaks.total`、`leaks.pasted`、`leaks.read` | 整數 | 2.4 | `leaks 2`；pasted、read = derived: 依 `leaks 0` 的來源加總 → VM `mostly-harmless.bySource` |
| `leaks.level` | 1–4 | 2.4 等級章、Leak 小卡 | derived: `leaks 0` 的最高等級 → VM `mostly-harmless.maxLevel` |
| `leaks.exampleKeyOnly` | 布林（只出現官方範例 key） | 2.4 `act2.leakExampleOnly` | derived: `leaks 1` 為 true 且 `leaks 2` = 0 → VM `mostly-harmless.onlyExampleKeys` |

### 1.7 GitHubSnapshot

| 欄位 | 用在 | A0 矩陣 |
| --- | --- | --- |
| `github.login` | F2 `flow.githubLoggedIn`、宇宙種子 | `GitHubSnapshot.login` |
| `github.contributions2026` | 1.2 的備援（沒有本機 git 時） | `GitHubSnapshot.totalContributions`（日曆在 `.calendar`） |
| `github.firstRepoYear` | 1.9 主角 | `GitHubSnapshot.firstRepoYear` |
| `github.contributionsByYear[]` | 1.9 折線 | `GitHubSnapshot.contributionsByYear` |
| `github.publicRepoHashes` | 1.6 公開 repo 比對（同鹽雜湊）後顯示名稱 | derived: 用 `meta 2` 的 nonce 對 `GitHubSnapshot.publicRepos[].nameWithOwner` 算雜湊（payload.md「Repo 雜湊」） |
| `github.externalMergedPrs` | 名人特徵（協作）、1.10 理由 | `GitHubSnapshot.mergedExternalPullRequests`（分母 `.externalPullRequests`、`.pullRequests`） |
| `github.email` | F2 email 預填 | `GitHubSnapshot.emails`（只在記憶體，含 noreply） |

### 1.8 derived（B3）

| 欄位 | 用在 | A0 矩陣 |
| --- | --- | --- |
| `derived.techBirthYear` + 兩個凶手（工具名 + 誕生年） | 1.4 | VM `tech-age`（`TechAgeVM`）：`git 7` ＋ `languages.json` `born`，`shell 1` ＋ A4a 工具年表 |
| `derived.relationType` + 證據值 | 1.5、A 卡 | VM `relationship-status`（`RelationshipVM.evidence` 依類型：`git 18.1`、前一名 repo 佔比、`git 18.4`、`git 8`、`git 18.2`、`git 13`）；A 卡 `CardsVM.A.relationship` |
| `derived.place` + 證據值 | 1.8 | VM `coding-place`（`CodingPlaceVM`）：`git 4`、`git 21`、`git 15`、`git 20`、`git 16.*`、`agent 7` |
| `derived.celebrities[3]`：id、相似度、兩個理由特徵（代碼 + 方向 high/low） | 1.10、A 卡 | VM `celebrity-match.matches`（`CelebrityMatch`：`similarity`、`reasons: CelebrityReason[]` 0–2 個，含 `feature`、`direction`）；mean-impute：null 當 z = 0，6 維 cosine；null 特徵不當理由 |
| `derived.persona`：四字母 + 四軸位置 | 2.5、B 卡、問卷結果 | VM `agent-persona`（`AxisVM.position: AxisPosition`，`kind: data` 千分比或 `kind: quiz` 四段） |
| `derived.answersCount`（agent 回覆數，沒有時 commit 數） | 3.2、C 卡 | VM `meta.answers`（`agent 6`，否則 `git 0`） |
| `derived.availableStories` | 0.6 頁面清單、F2 `flow.modulesStoryCount` | derived: `STORY_IDS.filter(id => vm[id].ok)`；F2 的數字依勾選的模組套用 data-matrix 的跳過規則（不看門檻） |
| `derived.angerPeak`：時段起訖 + 倍數 | 2.2 | VM `anger-reasons.peak`：`semantic 1` / `agent 7` 每小時，對比 10:00–17:59 白天（B3 定義） |
| `derived.ctaMode`：`submit` 或 `ticket`（1/15 23:59 台北時間） | 3.3 | VM `bring-your-question.cta`（`cfp` = submit、`tickets` = ticket） |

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
