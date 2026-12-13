# 資料矩陣

每個 story、每張卡與問卷需要的資料：欄位、來源、衍生方式、資料不足時的跳過規則。跳過規則以已核准的 `docs/design/storyboard.md`（G1）為準；storyboard 的頁碼（P0、1.1…3.4）寫在 story id 旁邊。

- **來源**寫法：`git 10` = payload 模組 git 的 key 10（見 [`payload.cddl`](./payload.cddl)）；`git 16.5` = 子 map 的 key；`meta 6` 同理。`GH.calendar` = `GitHubSnapshot.calendar`；`quiz.votes` = `QuizResult.votes`；`sel.question` = store 的 `selections.question`；`svc.twin` = `StoryProps.services.twin`。
- **衍生**由 B3 在 `buildViewModel` 實作，結果放在 `ViewModel[storyId]`（`packages/model/src/types.ts`）。
- **跳過**：`available(vm)` 只在 `vm[storyId].ok` 時為 true；不 ok 時帶 `MissingReason`。門檻數字以 storyboard 為準，B3 放在 `src/calibration.ts`；地點、感情狀態等類型門檻屬於 A4a／B3。collector 只輸出特徵值，不做判定。
- 時間一律用每筆資料自己的 offset 換成當地時間顯示。

## 1. 欄位總表

單一真相：每一列對應一個 payload 欄位或 GitHub／問卷／使用者輸入／後端欄位。後面只引用列號。

### meta

| 列 | 欄位 | 來源 | 說明 |
| --- | --- | --- | --- |
| M-M1 | collector 版本 | meta 0 | F5「這是你交出的全部資料」 |
| M-M2 | 判讀 agent | meta 1 → `agents.json` `name` | C 卡與 3.2「來自 [agent] 的評價」、F5 `flow.dataAgent`；0 = 沒有 agent |
| M-M3 | nonce | meta 2 | 和 prompt 產生器的 nonce 比對（只提醒）；repo 雜湊的 salt。prompt 一律給 ≥ 8 位隨機數字 |
| M-M4 | 產生時間 | meta 3 | |
| M-M5 | 時區 | meta 4 | 沒有逐筆 offset 的資料用它 |
| M-M6 | 啟用模組 | meta 5 | 決定 `module-off` |
| M-M7 | 各來源起訖日 | meta 6 | 每個來源分開：GIT、CLAUDE_TRANSCRIPTS、CLAUDE_HISTORY、CODEX、SHELL_*、CHATGPT_EXPORT、CLAUDE_AI_EXPORT；F5、2.1、B 卡「資料期間」 |
| M-M8 | 字典版本 | meta 7 | 解碼時選字典 |
| M-M9 | 年份 | meta 8 | 2026 |
| M-M10 | collector 實際耗時（秒） | meta 9 | P0 完成句；欄位不存在時顯示不帶數字的備援句 |

### git

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-G1 | commit 數 | git 0 |
| M-G2 | 活躍天數 | git 1 |
| M-G3 | 增刪行數 | git 2、git 3 |
| M-G4 | commit 24×7 直方圖 | git 4 |
| M-G5 | 第一個 commit 時間 | git 5 |
| M-G6 | 第 42 個 commit 時間 | git 6 |
| M-G7 | 語言佔比 | git 7 |
| M-G8 | 語言數 | git 8 |
| M-G9 | 語言熵（millibit） | git 9 |
| M-G10 | 午夜後比例（00:00–05:59） | git 10 |
| M-G11 | burstiness | git 11 |
| M-G12 | fix 次數 | git 12 |
| M-G13 | revert 次數 | git 13 |
| M-G14 | （退役）force push：G1 決議 2 不計數，key 14 永不再用 | — |
| M-G15 | 各時區 commit 數 | git 15 |
| M-G16 | session 特徵：爆發、跨午夜、最長、週末比例、session 數、跨日爆發、平日白天最長 | git 16.0–16.6 |
| M-G17 | 每週 commit 數 | git 17 |
| M-G18 | repo 計數：active、新開、回頭救、輪流比例、兩 repo 切換次數 | git 18.0–18.4 |
| M-G19 | 前三名 repo 旅程：雜湊、開始日、最熱的月、最長連續天數、最長連續的開始日、commit 數 | git 19 |
| M-G20 | 時區變化次數（依時間序） | git 20 |
| M-G21 | 半小時分布（48 格） | git 21 |

### agent

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-A1 | 各 agent 的 session／訊息／回覆 | agent 0 |
| M-A2 | 模型族 | agent 1 |
| M-A3 | session 數 | agent 2 |
| M-A4 | 全年訊息數（含 history.jsonl） | agent 3 |
| M-A5 | 打的字數（transcript 期間） | agent 4 |
| M-A6 | 問句數 | agent 5 |
| M-A7 | 回覆數（答案數） | agent 6 |
| M-A8 | 訊息 24×7 直方圖（全年） | agent 7 |
| M-A9 | 第一次請 agent | agent 8 |
| M-A10 | 第 42 則訊息時間 | agent 9 |
| M-A11 | 中斷次數 | agent 10 |
| M-A12 | 用 plan mode 的 session 數 | agent 11 |
| M-A13 | 最長鬼打牆輪數 | agent 12 |
| M-A14 | 工具次數 | agent 13 |
| M-A15 | 四軸原始量 | agent 14.0–14.7 |
| M-A16 | 「為什麼」詞庫命中 | agent 15 |
| M-A17 | 「你確定嗎」次數（詞庫） | agent 16 |
| M-A18 | 推翻 agent 提議次數（詞庫＋位置規則） | agent 17 |
| M-A19 | transcript 期間訊息數（分母） | agent 18 |

### shell

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-S1 | 指令總數 | shell 0 |
| M-S2 | 前 20 名指令 | shell 1 |
| M-S3 | 打錯字（原字、想打的指令、次數）與總數 | shell 2、shell 3 |
| M-S4 | shell 種類、有無時間戳、是否被截斷 | shell 4、5、6 |
| M-S5 | 不同指令數 | shell 7 |

### semantic

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-X1 | 生氣理由分布 | semantic 0 |
| M-X2 | 生氣 × 時段：24 小時分布與理由 × 4 小時交叉 | semantic 1、semantic 2 |
| M-X3 | 七種協作型態分布 | semantic 3 |
| M-X4 | 問題類型分布 | semantic 4 |
| M-X5 | 0–3 句評語 | semantic 5 |
| M-X6 | agent 對 F、J 的判讀 | semantic 6 |
| M-X7 | 樣本數 | semantic 7 |
| M-X8 | canary 正確率 | semantic 8 |

### leaks

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-L1 | 類型 × 來源（貼上／agent 讀到／shell）× 月份 × 危險等級 × 次數，與總數 | leaks 0、leaks 2 |
| M-L2 | 是否看過官方範例 key | leaks 1 |

### GitHub（`GitHubSnapshot`，不經過字串）

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-H1 | login、name、avatar | `GH.login`、`GH.name`、`GH.avatarUrl` |
| M-H2 | 2026 contribution 日曆與總數 | `GH.calendar`、`GH.totalContributions` |
| M-H3 | 歷年貢獻 | `GH.contributionYears`、`GH.contributionsByYear` |
| M-H4 | 第一個 repo 的年份 | `GH.firstRepoYear` |
| M-H5 | PR 與 review 數 | `GH.pullRequests`、`GH.reviews` |
| M-H6 | 外部 PR 與被 merge 數 | `GH.externalPullRequests`、`GH.mergedExternalPullRequests` |
| M-H7 | 公開 repo 清單 | `GH.publicRepos[].nameWithOwner` |
| M-H8 | （退役）已驗證 email：登入不再要求 `user:email`，也不再讀 `/user/emails` | — |
| M-H9 | 今年的 git 模組（取代本機 git） | `GH.git`：登入後讀自己的 commit；不登入時由後端用帳號代讀公開 repo 的 commit（`GET /v1/github/users/{login}/commits`），兩條路都經 `gitFromCommits` |

### 網頁版 AI 的記憶回覆（`MemoryReport`，不經過字串）

ChatGPT、Claude.ai 等憑記憶寫的 JSON，貼回來後由 `parseMemoryReport` 解析；全部是不可信文字，各欄截到 `MEMORY_LIMITS`，像金鑰的欄位丟掉。只在記憶體（store `webai.memory`）。

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-W1 | 敘事者名字 | 使用者在 F9 選的 AI，否則 `ai`，否則「AI」 |
| M-W2 | 記得多少 | `recall`（rich / some / thin） |
| M-W3 | 它眼中的你：稱號、一句話 | `portrait.title`、`portrait.line` |
| M-W4 | 最常找它做的事（≤ 3） | `topics[]` |
| M-W5 | 最常來的時段、評語 | `peak.slot`（`PEAK_SLOTS`）、`peak.comment` |
| M-W6 | 最蠢的問題、評語 | `dumbest.question`、`dumbest.comment` |
| M-W7 | 罵最兇的一次、情境、評語 | `harshest.quote`、`harshest.context`、`harshest.comment` |
| M-W8 | 口頭禪、評語 | `catchphrase.phrase`、`catchphrase.comment` |
| M-W9 | AI 群組：群名、訊息（≤ 8） | `groupChat.name`、`groupChat.messages[].from/text` |
| M-W10 | 它覺得你是的人格、理由、四軸分數（0–100，可缺） | `persona.code`（`[HL][DA][MF][IJ]`）、`persona.why` |
| M-W11 | 想對你說的話（≤ 3，每句 ≤ 40） | `verdicts[]` |
| M-W12 | 你還沒問的問題 | `unasked` |

### 問卷、使用者輸入、後端

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-Q1 | 四軸票數 | `quiz.votes` |
| M-Q2 | 問卷類型 | `quiz.type` |
| M-Q3 | 第 13 題的問題 | `quiz.question` |
| M-U1 | 暱稱（沒有 GitHub 時） | store `payload.nickname` |
| M-U2 | 選了哪句評語 | `sel.verdictIndex` |
| M-U3 | 寫下的問題、是否上牆 | `sel.question`、`sel.questionToWall` |
| M-B1 | 後端功能旗標 | store `backend.features`（`/v1/meta`）；story 透過 `svc.features` |
| M-B2 | 雙胞胎狀態與配對結果（含「已拒絕」） | store `twin.state`；story 透過 `svc.twin`、`svc.joinTwin`、`svc.declineTwin`、`svc.refreshTwin`；後端 `POST/GET /v1/twins` |

## 2. Stories

### 序幕

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `prologue-computing`（P0） | 實際耗時 | M-M10 | < 600 秒顯示秒數，≥ 600 秒四捨五入成分鐘；欄位不存在時 `seconds = null`，顯示不帶數字的備援句 | 有 payload 就不跳過；只有問卷時不播 stories |

### 第一幕　答案

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `first-answer`（1.1） | 第一個 commit、第一次請 agent | M-G5、M-A9 | 轉當地日期時間；只缺其一時那一段省略 | git 與 agent 都沒有 → `module-off` |
| `year-in-answers`（1.2） | commit 數、活躍天數、增刪行數 | M-G1、M-G2、M-G3 | 沒有 git 但有 GitHub 時，commit 數改用 M-H2，`source = 'github'`，行數為 null | commit（或貢獻數）< 1 → `too-little-data` |
| | 第 42 個 commit、第 42 則訊息 | M-G6、M-A10 | null 時彩蛋不出現 | |
| `universe-composition`（1.3） | 語言佔比、語言數、巴別魚 | M-G7、M-G8 | 行星最多 8 顆，其餘合併；巴別魚 = 語言數 ≥ 5 | 沒有可辨識的語言 → `too-little-data` |
| `tech-age`（1.4） | 語言與工具的誕生年 | M-G7 ＋ `languages.json` `born`；M-S2 ＋ A4a 工具年表 | 加權誕生年；兩個凶手 = 拉低最多的兩項 | 可對到誕生年的項目 < 3 → `too-little-data` |
| `relationship-status`（1.5） | 六型判定特徵與證據值 | 見下方〈感情狀態〉 | | commit < 30 或沒有類型達門檻 → `too-little-data` |
| `answer-journeys`（1.6） | 前三名 repo 的開始日、最熱的月、最長連續天數與位置（開始日；結束日 = 開始日 + 天數 − 1） | M-G19 | 有 `GitHubSnapshot.git` 時名稱直接來自 GitHub；否則依 payload.md「Repo 雜湊」比對 M-H7 → 名稱，比不到顯示「你的某個 repo」；最長連續 < 3 天不標 | repo < 1 → `too-little-data` |
| `command-playlist`（1.7） | 前 10 名、四個選項、打錯字 | M-S2、M-S3、M-S4 | 選項 = 第 1 名加前 10 名中的 3 個，依 seed 洗牌；打錯 < 3 次不顯示 | shell 關閉 → `module-off`；不同指令 < 4 → `too-little-data` |
| `coding-place`（1.8） | 地點特徵 | 見下方〈寫 code 地點〉 | 取分數最高的一個 | 沒有地點達 A4a 門檻 → `weak-signal` |
| `time-machine`（1.9） | 第一個 repo 年份、歷年貢獻 | M-H4、M-H3 | 第幾年 = 2026 − 年份 + 1 | 沒有 GitHub → `no-github`；年份是 2026 或 null → `too-little-data` |
| `celebrity-match`（1.10） | 6 個特徵 | 見下方〈名人配對〉 | | commit < 30 → `too-little-data` |

**感情狀態（1.5）**：collector 只給特徵；類型與門檻屬於 B3／A4a。

| 類型 | 特徵 | 證據句的值 |
| --- | --- | --- |
| 單身 | M-G18 新開 repo（`git 18.1`） | `relationSingleWhy {count}` = `git 18.1` |
| 穩定交往 | 第一名 repo 佔比 | `relationSteadyWhy {pct}` = derived: `git 19[0].commits / git 0` |
| 三角戀 | M-G18 輪流比例與切換次數（`git 18.3`、`git 18.4`） | `relationTriangleWhy {count}` = `git 18.4` |
| 遠距離戀愛 | M-G8 語言數 | `relationLongDistanceWhy {count}` = `git 8` |
| 藕斷絲連 | M-G18 回頭救（`git 18.2`） | `relationLingeringWhy {count}` = `git 18.2` |
| 一言難盡 | 只用 M-G13 revert（G1 決議 2：不計 force push） | `relationComplicatedWhy {revert}` = `git 13` |

**寫 code 地點（1.8）**：8 個地點依 G1 決議 5（`codes.json` `place` id 1–7、9）。特徵全由 collector 算好；門檻屬於 A4a。

| 地點 | 主要特徵 | 證據句的值 |
| --- | --- | --- |
| 凌晨三點的速食店 | 01:00–04:59 的比例 | `placeFastFoodWhy {pct}` = derived: `git 21` 第 2–9 格 / `git 0` |
| 宿舍上鋪 | 平日 22:00–01:59 | 無數字；derived: `git 4` |
| 黑客松會場地板 | 跨日爆發 | `placeHackathonWhy {count}` = `git 16.5` |
| 末班捷運 | 23:00–00:29 的比例 | `placeLastTrainWhy {pct}` = derived: `git 21` 第 46、47、0 格 / `git 0` |
| 教室最後一排 | 平日白天、session 短 | 無數字；derived: `git 4`、`git 16.4` |
| 圖書館靠窗座位 | 平日白天的長 session | `placeLibraryWhy {hours}` = derived: round(`git 16.6` / 60) |
| 機場登機門 | 時區變化 | `placeAirportWhy {count}` = derived: `git 15` 的時區數 − 1；判定另用 `git 20` |
| 週末的咖啡廳 | 週末 12:00–17:59 的比例 | `placeCafeWhy {pct}` = derived: `git 4` 週六、週日 12–17 點 / `git 0` |

有 agent 時，B3 可把 M-A8 加進時段特徵（權重由 A4a 定）。

**名人配對（1.10）**：使用者的 6 個特徵原始值都是 collector 或 GitHub 算好的：

| 特徵（`CelebrityFeature`） | 原始值 |
| --- | --- |
| `night` | `git 10` |
| `burst` | `git 11` |
| `volume` | `git 0` |
| `iterate` | (`git 12` ＋ `git 13`) / `git 0` |
| `breadth` | `git 9` |
| `collab` | `GH.mergedExternalPullRequests` / max(1, `GH.pullRequests`)；沒有 GitHub 時 null |

分數是 1–5 的整數或 null（G2：找不到出處就設 null；使用者這邊只有 `collab` 可能是 null）。配對採 **mean-impute**（coordinator 的 G2 決議）：null 一律當成 z = 0，使用者向量永遠用滿 6 維，cosine 在 6 維上計算。排名同分時依名人 id 由小到大。理由只從「名人這邊有值、且 z(u,j)·z(c,j) > 0」的特徵裡取貢獻最大的兩個；符合的不到兩個就少顯示幾個，所以 null 的特徵永遠不會成為 A 卡或 1.10 的理由（`CelebrityReason`）。模擬結果：null-aware cosine 會讓資料稀疏的名人相似度灌水（前 10 名佔 56%），mean-impute 最高只佔 4.4%。

### 第二幕　你與你的 Agent 們

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| （2.0，不計入 21 個） | — | M-M6 | `vm.meta.soloInterlude` = 有 payload 但沒有 agent 模組 | 有 agent 就不出現 |
| `agent-lineup`（2.1） | agent、模型、session、訊息、字數、資料期間 | M-A1–M-A5、M-M7 | 模型比例 = 回覆數 / M-A7；第 42 則（M-A10）只在 ≥ 42 時顯示 | 沒有 agent → `module-off`（改播 2.0） |
| `anger-reasons`（2.2） | 生氣理由與比例 | M-X1、M-X7 | 比例 = 次數 / 樣本數 | semantic 關閉 → `module-off`；非 OTHER 的生氣 < 10 → `too-little-data` |
| | 高峰與倍數 | M-X2、M-A8 | 每小時生氣率 = `semantic 1` / 該小時的訊息數（M-A8 依小時加總）。**白天由 B3 定義為當地 10:00–17:59**；倍數 = 最高的連續 2 小時 / 白天平均 | 倍數 < 1.5 時環與高峰句不顯示 |
| | 最長鬼打牆 | M-A13 | | < 4 輪不顯示 |
| `collab-styles`（2.3） | 七種型態分布 | M-X3、M-X7 | 比例 = 次數 / session 樣本數 | semantic 關閉 → `module-off`；樣本 < 5 → `too-little-data` |
| `mostly-harmless`（2.4） | 類型、數量、來源、時間、等級 | M-L1 | 依來源加總；最高等級 | leaks 關閉或沒有 agent（第二幕整段換成 2.0）→ `module-off` |
| | 只有範例 key | M-L2 | `leaks 1` 為 true 且 `leaks 2` = 0 → 「安全，但我們看見了你的努力」 | |
| `agent-persona`（2.5） | 四軸 | M-A15、M-A11、M-A12、M-X6 | 位置 `AxisPosition`：資料 = `kind: 'data'` 千分比；問卷 = `kind: 'quiz'` 四段（高字母票數 0–3） | 沒有 agent → `module-off`；transcript 訊息（M-A19）< 30 → `too-little-data` |
| | 問卷對照 | M-Q1、M-Q2 | 不同的字母清單 | 沒做問卷時省略 |
| `universe-twin`（2.6） | 上傳向量 | M-G4、M-G7、M-A15、M-S2 等，B3 定義成 32 維 i16 | | 沒有 agent → `module-off`；`svc.features.twins` 為 false 或離線 → `backend-unavailable`；`svc.twin.status` 是 `declined` → 跳過（player 在播放時判斷） |
| | 互動 opt-in 與狀態 | M-B1、M-B2 | 狀態一 `not-joined`（邀請、18+ 勾選、城市）→ `svc.joinTwin`；狀態二 `matched`（城市、禮物指令）；狀態三 `waiting` | |
| `three-whys`（2.7，原 3.1） | 問題數、三個數字 | 見下方〈三個為什麼〉 | 某個數字為 0 也照樣顯示 | 沒有 agent → 不播（`AGENT_ACT`） |
| `agent-verdict`（2.8，原 3.2） | 評語、產生評語的 agent、答案數 | M-X5、M-M2、M-A7 | 有幾句顯示幾句；選擇存 `selections.verdictIndex` | 沒有 agent、semantic 關閉或 0 句 → 不播；不再用 M-W11 補位 |

### 第二幕　記憶版（網頁版 AI 憑記憶，M1–M10）

每頁一件它記得的事，不做統計。全部讀 `vm['memory-*']`（`MemoryVM`：內容加上 M-W1）；沒有記憶回覆時全部 `module-off`，它那一項沒寫時 `too-little-data`。和 2.1–2.8 不同，**不需要 agent 資料**：只有記憶時第二幕就只有這一組。接在 2.8 之後，以它自己的評語（M9）收尾。

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `memory-portrait`（M1） | 稱號、一句話、標籤、記得多少 | M-W3、M-W2 | | 沒寫 portrait |
| `memory-topics`（M2） | 1–3 件事 | M-W4 | | topics 為空 |
| `memory-ritual`（M3） | 時段、場景、開場白 | 記憶回覆 `ritual` | | 沒寫 |
| `memory-moments`（M4） | 最蠢的問題、最兇的一次 | 記憶回覆 `moments` | | 兩件都沒寫 |
| `memory-blindspot`（M5） | 表面、底下、分析、沒說出口的一句 | 記憶回覆 `blindspot` | | 沒寫 |
| `memory-arc`（M6） | 年初、年底、轉折、掌聲 | 記憶回覆 `arc` | | 沒寫 |
| `memory-group-chat`（M7） | 群名、訊息 | M-W9 | 敘事者（M-W1）的訊息靠右 | 少於兩則有效訊息 |
| `memory-persona`（M8） | 代碼、理由、四軸 | M-W10 | 暱稱與一句話沿用 `act2.type{CODE}*` | 代碼不合法或沒理由 |
| `memory-verdict`（M9） | 評語、敘事者 | M-W11、M-W1 | 同 2.8 的頁面；選擇存 `selections.memoryVerdictIndex` | 沒寫或清理後 0 句 |
| `memory-unasked`（M10） | 給你的話、問題 | 記憶回覆 `closing`（M-W12） | | 沒寫 |

### 第三幕　問題

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `bring-your-question`（3.3） | 問題、上牆、行動呼籲 | M-U3（預填 M-Q3） | 2027-01-15 23:59（台北）前 `cfp`，之後 `tickets` | 不跳過 |
| `credits`（3.4） | 答案數 | M-A7 或 M-G1 | | 不跳過 |

**三個為什麼（2.7、C 卡）**：data-needs G-4。

| 數字 | 有 semantic | semantic 關閉時的備援 | 結論 |
| --- | --- | --- | --- |
| 「為什麼」比例 | `semantic 4` 的 WHY 次數 / `semantic 7.2` 樣本數 | `agent 15`（whyLex）/ `agent 5` | **兩者皆有**：semantic 優先，詞庫備援；`ThreeWhysVM.why.source` 標明 |
| 起司的洞數 | min(round(比例 × `agent 5`), 42) | 同左 | derived |
| 「你確定嗎」次數 | `agent 16`（confirmLex） | 同左 | **只用詞庫**：語意樣本只有約 120 則，給不出全期的絕對次數 |
| 推翻提議次數 | `agent 17`（overrideLex） | 同左 | **只用詞庫**；`semantic 4` 的 CONFIRM、OVERRIDE 只進問題類型分布 |

## 3. 卡片

| 卡 | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| A 程式人格 | 名人、相似度、0–2 個理由 | `celebrity-match.matches[0]` | 理由是 `CelebrityReason`：名人有值且 z(u)·z(c) > 0，取前兩個 | `celebrity-match` 不可用時不產生 |
| | commit 數、最大的語言、午夜之後 | M-G1、M-G7 第一筆、M-G10 | `aAfterMidnight` 顯示 `git 10` 的百分比 | |
| | 感情狀態徽章 | `relationship-status` | 不可用時省略徽章 | |
| B Agent 人格 | 類型、暱稱、一句話、四軸位置 | `agent-persona`；沒有時 `memory-persona`（`basis: 'memory'`，署名 M-W1） | 問卷版的位置用四段；記憶版的位置 = 分數 × 10（`kind: 'memory'`），沒給分數時省略四軸 | 兩者都不可用時不產生；只有問卷時標「問卷版」 |
| | 最常生氣、最常合作 | M-X1、M-X3 第一筆 | `bAnger {reason}{pct}`、`bCollab {type}{pct}` | 沒有 semantic 或問卷版時省略該行 |
| | 資料期間 | M-M7 | `bRange {from}{to}` | 問卷版不顯示期間 |
| C Agent 評語 | 問題數、三個為什麼 | `three-whys` | | 問卷版沒有數字 |
| | agent、評語 | M-M2、M-X5[M-U2] | `cFrom {agent}` | 沒有 agent 評語、也沒有 Chat 卡時改放 M-U3，再沒有用 M-Q3；都沒有時不產生 |
| | 行動呼籲、日期、場地、短網址、QR | 固定 + 日期 | `utm_content=card-c` | |
| CHAT 聊天真心話 | AI 名字、評語 | M-W1、M-W11[`selections.memoryVerdictIndex`] | C 卡版型，不放數字；`cChatNote {ai}`；`utm_content=card-chat` | 沒有記憶回覆或沒寫 verdicts → 不產生 |
| README | 類型代碼、名人、評語（可關） | B（只收 `basis: 'data'`）、A、C 卡；C 沒有評語時用 CHAT 的（`verdict_agent` 為 null） | 上傳 `CardCreate` | 後端沒有 `cards` → 不提供 |
| Leak 小卡 | 類型與數量 | M-L1（只取貼上來源，依類型加總） | `leakCardItem {count}{type}` | 貼上數 0 → 不產生 |
| story 分享框 | 各 story 的主數字 | 各 story 的 VM | `utm_content=story-<id>` | 跟著 story |

## 4. 問卷

| 項目 | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| Q1–Q12 | 每題選到的字母 | store `quiz.answers` | 每軸 3 題多數決 → M-Q1、M-Q2；`progress {index}/{total}` 是本地狀態 | 不跳過 |
| Q13 | 問題 | M-Q3 | ≤ 80 grapheme；可勾選上牆 | 可留空 |
| Q14 結果 | 類型、四軸 | M-Q1、M-Q2 | `AxisPosition` `kind: 'quiz'` | 不跳過 |
| 和資料比較 | 問卷 vs 資料 | M-Q2、`agent-persona` | `personaVsQuiz`、`personaDiff {count}` = 不同字母數 | 沒有資料時只顯示問卷結果 |

只有問卷的人不播 stories：走 Q0–Q14 後直接到卡片頁（B、C 問卷版）。

## 5. Copy 插值對照

每個帶插值的 copy key 都對到契約欄位（`packages/content/copy/*.ts`）。

| Copy key | 插值 | 來源 |
| --- | --- | --- |
| `act1.etaDone`、`act1.etaDoneMinutes` | `{seconds}`、`{minutes}` | M-M10；不存在時 `etaDoneFallback` |
| `act1.dateTime`、`act1.dateOnly` | `{month}{day}{time}` | M-G5、M-A9 |
| `act1.year42` | `{month}{day}{time}` | M-G6 |
| `act1.planetLabel`、`act1.planetsAnnounce` | `{language}{pct}{count}` | M-G7、M-G8 |
| `act1.relation*Why` | `{count}{pct}{revert}` | 見〈感情狀態〉 |
| `act1.journeyStreak`、`act1.journeyAnnounce` | `{days}{repo}{start}{peak}` | M-G19 ＋ M-H7 |
| `act1.cmdTypo`、`act1.cmdPlaylistAnnounce` | `{typo}{count}{rank}{command}` | M-S3、M-S2 |
| `act1.place*Why` | `{pct}{count}{hours}` | 見〈寫 code 地點〉 |
| `act1.timeMachineYears` | `{years}` | M-H4 |
| `act2.lineupRange`、`act2.lineup42`、`act2.lineupAnnounce` | `{from}{to}{month}{day}{time}{agents}{sessions}` | M-M7、M-A10、M-A1、M-A3 |
| `act2.angerQuote`、`act2.angerPeak`、`act2.angerLoop` | `{reason}{from}{to}{ratio}{rounds}` | M-X1、M-X2 ＋ M-A8、M-A13 |
| `act2.collabTypeSuffix`、`act2.collabAnnounce` | `{type}{pct}` | M-X3 |
| `act2.leakAnnounce` | `{total}{pasted}{read}` | M-L1 |
| `act2.personaVsQuiz`、`act2.personaDiff` | `{quizCode}{code}{count}` | M-Q2、`agent-persona` |
| `act2.twinFrom` | `{city}` | M-B2 |
| `act3.*`（三個為什麼） | `{questions}{pct}{doubt}{override}` | 見〈三個為什麼〉 |
| `act3.verdictAnswers`、`act3.verdictFrom`、`act3.verdictQuote` | `{count}{agent}{verdict}` | M-A7／M-G1、M-M2、M-X5 |
| `cards.bAnger`、`cards.bCollab`、`cards.bMbti`、`cards.bRange` | | 見〈卡片〉B |
| `cards.cFrom`、`cards.cardCAlt` | `{agent}{questions}{verdict}` | M-M2、M-A6、M-X5 |
| `cards.cardAAlt`、`cards.cardBAlt` | `{name}{pct}{code}{nickname}` | `celebrity-match`、`agent-persona` |
| `cards.leakCardLine`、`cards.leakCardItem` | `{list}{count}{type}` | M-L1 |
| `flow.githubLoggedIn` | `{login}` | M-H1 |
| `flow.dataRange`、`flow.dataAgent` | `{from}{to}{agent}` | M-M7、M-M2 |
| `flow.modulesStoryCount` | `{count}` | derived: 依勾選的模組套用本檔的跳過規則（不看門檻）數出可播的 story |
| `optin.adminPending` | `{count}` | `GET /v1/admin/questions` 的 `total` |
| 不屬於契約 | `flow.promptRun {step}{command}`、`flow.settingsConfirmBody {host}`、`quiz.progress`、`optin.uploads {fields}`、`optin.pContactBody {email}` | 本地狀態、prompt 產生器、後端設定或固定字串 |

## 6. 必列欄位對照

| 欄位 | 列 |
| --- | --- |
| 第一個 commit 與第一次請 agent 的時間 | M-G5、M-A9 |
| 第 42 個 commit 與第 42 則訊息的時間戳 | M-G6、M-A10 |
| 打錯字的指令（gti）與次數 | M-S3 |
| 「為什麼」比例、「你確定嗎」次數、推翻 agent 次數 | 〈三個為什麼〉：M-X4／M-A16、M-A17、M-A18 |
| 是否貼過官方範例 key | M-L2 |
| 寫 code 地點的特徵：時段、星期、時區變化、短時間爆發、跨日 | M-G4、M-G21、M-G15、M-G20、M-G16 |
| 產生判讀的 agent 名稱 | M-M2 |
| 3 句評語 | M-X5 |
| 資料起訖日（每個來源分開） | M-M7 |
| collector 實際耗時 | M-M10 |
| 語言佔比與巴別魚 | M-G7、M-G8 |
| 技術年齡的工具與語言 | M-S2、M-G7 |
| 感情狀態六型的判定特徵 | M-G18、M-G8、M-G13、M-G19 |
| 前三名 repo 的開始日、最熱的月、最長連續天數與位置 | M-G19 |
| 私人 repo 的加鹽雜湊與公開 repo 比對 | M-G19、M-M3、M-H7 |
| 名人配對的 6 個特徵原始值 | 〈名人配對〉 |
| Agent 人格四軸原始量 | M-A15（加 M-A11、M-A12、M-X6） |
| 中斷、plan mode、最長鬼打牆 | M-A11、M-A12、M-A13 |
| 生氣理由 × 時段 | M-X2 |
| 七種協作型態分布 | M-X3 |
| 問題類型分布 | M-X4 |
| Leak：類型、數量、來源、時間、危險等級 | M-L1 |

## 7. 自我檢查：每一列都對得到契約

| 列 | 對應 | 檢查 |
| --- | --- | --- |
| M-M1 … M-M10 | `meta` key 0–9（CDDL `meta`、TS `MetaKey`） | ✓ |
| M-G1 … M-G21 | `git` key 0–21，key 14 退役（CDDL `git`、TS `GitKey`）；M-G16、M-G18 是子 map | ✓ |
| M-A1 … M-A19 | `agent` key 0–18（TS `AgentKey`） | ✓ |
| M-S1 … M-S5 | `shell` key 0–7 | ✓ |
| M-X1 … M-X8 | `semantic` key 0–8 | ✓ |
| M-L1、M-L2 | `leaks` key 0–2 | ✓ |
| M-H1 … M-H7 | `GitHubSnapshot` 全部欄位（M-H8 退役） | ✓ |
| M-Q1 … M-Q3 | `QuizResult` | ✓ |
| M-U1 … M-U3 | `PayloadSlice.nickname`、`SelectionsSlice` | ✓ |
| M-B1 … M-B2 | `BackendSlice.features`、`TwinSlice`／`StoryServices`、OpenAPI `/v1/twins` | ✓ |

`packages/model/fixtures/cddl-sync.test.ts` 會檢查 CDDL 的 key 和 TS 常數一致。`docs/design/data-needs.md` 的「A0 矩陣」欄逐列對到本檔與契約路徑。
