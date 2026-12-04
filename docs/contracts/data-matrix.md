# 資料矩陣

每個 story、每張卡與問卷需要的資料：欄位、來源、衍生方式、資料不足時的跳過規則。

- **來源**寫法：`git 10` = payload 模組 git 的 key 10（見 [`payload.cddl`](./payload.cddl)）；`meta 6`、`agent 14.2`（子 map 的 key）同理。`GH.calendar` = `GitHubSnapshot.calendar`；`quiz.votes` = `QuizResult.votes`；`sel.question` = store 的 `selections.question`。
- **衍生**由 B3 在 `buildViewModel` 實作，結果放在 `ViewModel[storyId]`（`packages/model/src/types.ts`）。
- **跳過**：`available(vm)` 只在 `vm[storyId].ok` 時為 true；不 ok 時帶 `MissingReason`。門檻數字是暫定值（provisional），B3 放在 `src/calibration.ts`，D1 校準後可調，但不改欄位。
- 時間一律用每筆資料自己的 offset 換成當地時間顯示。

## 1. 欄位總表

這張表是單一真相：每一列對應一個 payload 欄位或 GitHub／問卷／使用者輸入欄位。後面各 story 只引用列號。

### meta

| 列 | 欄位 | 來源 | 說明 |
| --- | --- | --- | --- |
| M-M1 | collector 版本 | meta 0 | 「這是你交出的全部資料」頁 |
| M-M2 | 判讀 agent | meta 1 → `agents.json` `name` | C 卡「來自 [agent] 的評價」；0 = 沒有 agent |
| M-M3 | nonce | meta 2 | 和 prompt 產生器的 nonce 比對（只提醒）；repo 雜湊的 salt |
| M-M4 | 產生時間 | meta 3 | |
| M-M5 | 時區 | meta 4 | 沒有逐筆 offset 的資料用它 |
| M-M6 | 啟用模組 | meta 5 | 決定 `module-off` |
| M-M7 | 各來源起訖日 | meta 6 | 每個來源分開：GIT、CLAUDE_TRANSCRIPTS、CLAUDE_HISTORY、CODEX、SHELL_*；B 卡「資料期間」 |
| M-M8 | 字典版本 | meta 7 | 解碼時選字典 |
| M-M9 | 年份 | meta 8 | 2026 |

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
| M-G9 | 語言熵 | git 9 |
| M-G10 | 午夜後比例（00:00–05:59） | git 10 |
| M-G11 | burstiness | git 11 |
| M-G12 | fix 次數 | git 12 |
| M-G13 | revert 次數 | git 13 |
| M-G14 | force push 次數 | git 14 |
| M-G15 | 各時區 commit 數 | git 15 |
| M-G16 | session 特徵：爆發、跨日、最長、週末比例、session 數 | git 16.0–16.4 |
| M-G17 | 每週 commit 數 | git 17 |
| M-G18 | repo 計數：active、新開、回頭救、輪流 | git 18.0–18.3 |
| M-G19 | 前三名 repo 旅程：雜湊、開始日、最熱的月、最長連續天數、commit 數 | git 19 |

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
| M-A15 | 四軸原始量：每則字數、每 session 訊息數、細節比例、情緒比例、短追問比例、中斷率、plan 比例、規格開場比例 | agent 14.0–14.7 |
| M-A16 | 「為什麼」詞庫命中 | agent 15 |
| M-A17 | 「你確定嗎」次數 | agent 16 |
| M-A18 | 推翻 agent 提議次數 | agent 17 |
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
| M-X5 | 3 句評語 | semantic 5 |
| M-X6 | agent 對 F、J 的判讀 | semantic 6 |
| M-X7 | 樣本數 | semantic 7 |
| M-X8 | canary 正確率 | semantic 8 |

### leaks

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-L1 | 類型 × 來源（貼上／agent 讀到／shell）× 月份 × 危險等級 × 次數，與總數 | leaks 0、leaks 2 |
| M-L2 | 是否貼過官方範例 key | leaks 1 |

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

### 問卷與使用者輸入

| 列 | 欄位 | 來源 |
| --- | --- | --- |
| M-Q1 | 四軸票數 | `quiz.votes` |
| M-Q2 | 問卷類型 | `quiz.type` |
| M-Q3 | 第 13 題的問題 | `quiz.question` |
| M-U1 | 暱稱（沒有 GitHub 時） | store `payload.nickname` |
| M-U2 | 選了哪句評語 | `sel.verdictIndex` |
| M-U3 | 寫下的問題、是否上牆 | `sel.question`、`sel.questionToWall` |
| M-U4 | 自填 MBTI | `sel.selfMbti` |
| M-B1 | 後端功能旗標 | store `backend.features`（`/v1/meta`） |
| M-B2 | 雙胞胎配對結果 | `POST/GET /v1/twins` |

## 2. Stories

### 序幕

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `prologue-computing` | 無 | — | 「750 萬年」→「30 秒」是固定動畫 | 永不跳過 |

### 第一幕　答案

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `first-answer` | 第一個 commit 時間 | M-G5 | 轉當地日期時間 | git 與 agent 都沒有 → `module-off`。只缺其一時那一句省略 |
| | 第一次請 agent 的時間 | M-A9 | 同上 | |
| `year-in-answers` | commit 數、活躍天數、增刪行數 | M-G1、M-G2、M-G3 | 直接 | 沒有 git → `module-off`；commit 數 0 → `too-little-data` |
| | 第 42 個 commit 時間戳 | M-G6 | null 時彩蛋不出現 | |
| | 第 42 則訊息時間戳 | M-A10 | null 或沒有 agent 時不出現 | |
| | GitHub 貢獻數 | M-H2 | 沒有 GitHub 時 null | |
| `universe-composition` | 語言佔比 | M-G7 | 每個語言一顆行星，大小 ∝ 佔比 | 沒有 git → `module-off`；`languageCount` = 0 → `too-little-data` |
| | 巴別魚徽章 | M-G8 | `languageCount ≥ 5` | |
| `tech-age` | 技術年齡用的語言 | M-G7 + `languages.json` `born` | 以佔比加權的誕生年 | 有誕生年的項目 < 2 → `too-little-data`；git 與 shell 都沒有 → `module-off` |
| | 技術年齡用的工具 | M-S2 + A4a 工具誕生年表 | 以次數加權；和語言合併（各佔一半權重，只有一邊時用一邊） | |
| | 兩個凶手 | 上兩者 | 對結果拉低最多的兩項（誕生年最早且權重大），例如 make、vim | |
| `relationship-status` | 六型判定特徵 | M-G18（新開、回頭救、輪流）、M-G8（語言數）、M-G14 + M-G13（force push、revert）、M-G17（穩定度） | 依序判：一言難盡（(force push + revert) / commits ≥ 30‰）→ 單身（今年新開 repo ≥ 10）→ 三角戀（輪流 ≥ 500‰）→ 遠距離（語言數 ≥ 5）→ 藕斷絲連（回頭救 ≥ 3）→ 穩定交往 | commit < 30 → `too-little-data`；沒有 git → `module-off` |
| `answer-journeys` | 前三名 repo：開始日、最熱的月、最長連續天數 | M-G19 | 直接 | commit < 30 或 `topRepos` 為空 → `too-little-data` |
| | repo 名稱 | M-G19 雜湊 × M-H7 × M-M3 | 依 payload.md「Repo 雜湊」比對；比到才顯示名稱，否則「一個私人 repo」 | 沒有 GitHub 時全部顯示私人 |
| `command-playlist` | 前 10 名指令 | M-S2 | 取前 10；字典外的指令顯示原字串 | 沒有 shell → `module-off`；總數 < 100 或前幾名 < 4 → `too-little-data` |
| | 先猜：四個選項 | M-S2 | 第 1 名加前 10 名中的 3 個，依 seed 洗牌 | |
| | 打錯字的指令與次數 | M-S3 | 最多的一筆，例如 gti → git 31 次 | 沒有打錯字時那一句省略 |
| | 註記 | M-S4 | 截斷、無時間戳時加註 | |
| `coding-place` | 時段、星期 | M-G4、M-A8 | 兩者相加後的時段分布 | git 與 agent 事件合計 < 50 → `too-little-data`；最強的規則分數 < A4a 門檻 → `weak-signal` |
| | 時區變化 | M-G15 | 非主時區 commit 佔比 | |
| | 短時間爆發、跨日 | M-G16.0、M-G16.1 | 每 session 比例 | |
| | 週末比例 | M-G16.3 | | |
| | 地點 | A4a 規則 → `codes.json` `place` | 取分數最高的地點與主要特徵 | |
| `time-machine` | 第一個 repo 的年份 | M-H4 | 寫 code 第幾年 = 2026 − 年份 + 1 | 沒有 GitHub → `no-github`；`firstRepoYear` null → `too-little-data` |
| | 歷年貢獻小折線 | M-H3 | 依年份排序 | |
| `celebrity-match` | 6 個特徵原始值 | 深夜 M-G10；爆發 M-G11；產量 M-G1；反覆修改 (M-G12 + M-G13) / M-G1；跨領域 M-G9；協作 M-H6（merged external / max(1, PR 數)） | 換五級分 → z-score（`calibration.ts` 的 μ、σ）→ 與名人做 cosine；理由取 z(u)·z(c) 最大的兩個特徵 | commit < 30 → `too-little-data`；沒有 GitHub 時協作特徵為 null，用其餘 5 個 |

### 第二幕　你與你的 Agent 們

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `agent-lineup` | agent、模型、session、訊息、字數 | M-A1、M-A2、M-A3、M-A4、M-A5 | 名稱查字典 | 有 payload 但沒有 agent → 改成 solo 單頁「今年你幾乎都自己來」，之後第二幕其他 story 全跳過；沒有 payload → `module-off` |
| | 資料期間 | M-M7（agent 類來源） | 各來源分開標，例如 transcripts 11/05–12/05 | |
| `anger-reasons` | 生氣理由與比例 | M-X1、M-X7 | 比例 = 次數 / 樣本數 | 沒有 semantic → `module-off`；非 OTHER 的生氣 < 10 → `too-little-data` |
| | 生氣 × 時段 | M-X2、M-A8 | 每小時生氣數 / 該小時訊息數，找最高的連續 2 小時，和白天（10–18 點）的比值 | 比值 < 1.5 時那一句省略 |
| | 最長鬼打牆 | M-A13 | 直接 | < 3 時那一句省略 |
| `collab-styles` | 七種協作型態分布 | M-X3、M-X7 | 比例 = 次數 / session 樣本數 | 沒有 semantic → `module-off`；樣本 < 5 → `too-little-data` |
| `mostly-harmless` | 類型、數量、來源、時間、危險等級 | M-L1 | 依來源加總（貼上、agent 讀到、shell）；最高等級 | 沒有 leaks → `module-off`；總數 0 且沒看過範例 key → `too-little-data` |
| | 官方範例 key | M-L2 | 只有範例 key → 「安全，但我們看見了你的努力」 | |
| `agent-persona` | 四軸原始量 | M-A15、M-A11、M-A12 | 依 `mbti.json` 的暫定門檻換成字母與 0–1000 位置 | 沒有 agent 也沒有問卷 → `module-off`；agent 有但 transcript 訊息 < 20 且沒有問卷 → `too-little-data` |
| | agent 的 F／J 判讀 | M-X6 | 有 semantic 時和詞庫量平均 | |
| | 問卷結果 | M-Q1、M-Q2 | 兩者都有時列出不同的字母 | |
| | 自填 MBTI | M-U4 | 「真人是 INFP，對 agent 卻是 HDMI」 | |
| `universe-twin` | 特徵向量 | M-G4、M-G7、M-A15、M-S2 等彙總成 i16 向量（B3 定義順序） | | 後端沒有 `twins` 或離線 → `backend-unavailable`；git 與 agent 都沒有 → `module-off` |
| | 配對結果 | M-B2 | 城市、送你的指令（字典 id）、相似度 | 還沒加入時顯示加入按鈕（未滿 18 不可加入） |

### 第三幕　問題

| Story | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| `three-whys` | 問題數 | M-A6 | 直接（C 卡黑洞中央） | 沒有 agent → `module-off`；問題 < 20 → `too-little-data` |
| | 「為什麼」比例 | M-X4（WHY / 樣本數），沒有 semantic 時用 M-A16 / M-A6 | 千分比 | |
| | 反問「你確定嗎」次數 | M-A17 | 直接 | |
| | 推翻 agent 提議次數 | M-A18 | 直接 | |
| `agent-verdict` | 3 句評語 | M-X5 | 依序列出，跳脫後顯示 | 沒有 semantic → `module-off`（C 卡改放 M-U3 或 M-Q3） |
| | 答案數 | M-A7，沒有 agent 時 M-G1 | 「答案，你今年拿了 4,213 個」 | |
| | 產生評語的 agent | M-M2 | | |
| `bring-your-question` | 寫下的問題、是否上牆 | M-U3（預填 M-Q3） | ≤ 80 grapheme | 永不跳過 |
| | 行動呼籲 | 現在時間 | 2027-01-15 23:59（台北）前 CFP，之後索票 | |
| `credits` | 答案數（片尾數字） | M-A7 或 M-G1 | | 永不跳過 |

## 3. 卡片

| 卡 | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| A 程式人格 | 最像的名人、相似度、兩個理由 | `celebrity-match` | 第 1 名 | `celebrity-match` 不可用時不產生 |
| | commit 數 | M-G1 | | |
| | 最大的語言與佔比 | M-G7 第一筆 | 「TS 48%」 | |
| | 午夜之後 | M-G10 | 「58%」 | |
| | 感情狀態徽章 | `relationship-status` | 不可用時省略徽章 | |
| B Agent 人格 | 類型、暱稱、一句話 | `agent-persona` | 暱稱與一句話在 copy deck | `agent-persona` 不可用時不產生；只有問卷時標「問卷版」 |
| | 四軸位置 | `agent-persona` axes | | |
| | 最常生氣的理由與比例 | M-X1 第一筆（非 OTHER） | 沒有 semantic 時省略該行 | |
| | 最常的合作型態與比例 | M-X3 第一筆 | 同上 | |
| | 資料期間 | M-M7 agent 類來源 | 合併成一段 | 問卷版不顯示 |
| | 真人 MBTI | M-U4 | 選填 | |
| C Agent 評語 | 黑洞中央問題數 | M-A6 | 「1,208 個問題」 | 問卷版沒有數字，黑洞中央放問題 |
| | 三個為什麼 | `three-whys` | 6%、23 次、58 次 | 不可用時整列省略 |
| | 評語標題的 agent | M-M2 | 「來自 Claude Code 的評價」 | |
| | 評語 | M-X5[M-U2] | 使用者選的那句 | 沒有評語時改放 M-U3，再沒有就用 M-Q3；都沒有時 C 卡不產生 |
| | 行動呼籲、日期、場地、短網址、QR | 固定 + 日期 | `utm_content=card-c` | 永遠產生（只要有評語或問題） |
| README | 類型代碼、名人、評語（可關） | B 卡、A 卡、C 卡 | 上傳前使用者確認欄位 | 後端沒有 `cards` → 不提供 |
| 社群卡 | 群組的類型分布、總 commit、最常問的問題類型 | 成員上傳：B 卡類型、M-G1、M-X4 第一筆 | 後端彙總 | 不到 10 人 → 後端回 404，不顯示 |
| Leak 小卡 | 類型與數量 | M-L1（只取貼上來源，依類型加總） | 「1 把 AWS key、3 把 OpenAI key」 | `mostly-harmless` 不可用或貼上數 0 → 不產生 |
| story 分享框 | 各 story 的主數字 | 各 story 的 VM | `utm_content=story-<id>` | 跟著 story |

## 4. 問卷

| 項目 | 欄位 | 來源 | 衍生 | 跳過 |
| --- | --- | --- | --- | --- |
| 1–12 題 | 每題選到的字母 | store `quiz.answers` | 每軸 3 題多數決 → M-Q1、M-Q2 | 不跳過 |
| 第 13 題 | 問題 | M-Q3 | ≤ 80 grapheme；可勾選上牆 | 可留空 |
| 和資料比較 | 問卷類型 vs 資料類型 | M-Q2、`agent-persona` | 不同的字母清單 | 沒有資料時只顯示問卷結果 |

## 5. 必列欄位對照

任務 spec 點名、容易漏的欄位，各自在哪一列：

| 欄位 | 列 |
| --- | --- |
| 第一個 commit 與第一次請 agent 的時間 | M-G5、M-A9 |
| 第 42 個 commit 與第 42 則訊息的時間戳 | M-G6、M-A10 |
| 打錯字的指令（gti）與次數 | M-S3 |
| 「為什麼」比例、「你確定嗎」次數、推翻 agent 次數 | M-X4／M-A16、M-A17、M-A18 |
| 是否貼過官方範例 key | M-L2 |
| 寫 code 地點的特徵：時段、星期、時區變化、短時間爆發、跨日 | M-G4／M-A8、M-G4、M-G15、M-G16.0、M-G16.1 |
| 產生判讀的 agent 名稱 | M-M2 |
| 3 句評語 | M-X5 |
| 資料起訖日（每個來源分開） | M-M7 |
| 語言佔比與巴別魚 | M-G7、M-G8 |
| 技術年齡的工具與語言 | M-S2、M-G7 |
| 感情狀態六型的判定特徵 | M-G18、M-G8、M-G13、M-G14、M-G17 |
| 前三名 repo 的開始日、最熱的月、最長連續天數 | M-G19 |
| 私人 repo 的加鹽雜湊與公開 repo 比對 | M-G19、M-M3、M-H7 |
| 名人配對的 6 個特徵原始值 | M-G10、M-G11、M-G1、M-G12＋M-G13、M-G9、M-H6 |
| Agent 人格四軸原始量 | M-A15（加 M-A11、M-A12、M-X6） |
| 中斷、plan mode、最長鬼打牆 | M-A11、M-A12、M-A13 |
| 生氣理由 × 時段 | M-X2 |
| 七種協作型態分布 | M-X3 |
| 問題類型分布 | M-X4 |
| Leak：類型、數量、來源、時間、危險等級 | M-L1 |

## 6. 自我檢查：每一列都對得到契約

| 列 | 對應 | 檢查 |
| --- | --- | --- |
| M-M1 … M-M9 | `meta` key 0–8（CDDL `meta`、TS `MetaKey`） | ✓ |
| M-G1 … M-G19 | `git` key 0–19（CDDL `git`、TS `GitKey`）；M-G3 = key 2、3；M-G16 = key 16 的子 map；M-G18 = key 18 的子 map | ✓ 19 列涵蓋 20 個 key |
| M-A1 … M-A19 | `agent` key 0–18（CDDL `agent`、TS `AgentKey`） | ✓ 一列一 key |
| M-S1 … M-S5 | `shell` key 0–7；M-S3 = key 2、3；M-S4 = key 4、5、6 | ✓ |
| M-X1 … M-X8 | `semantic` key 0–8；M-X2 = key 1、2 | ✓ |
| M-L1、M-L2 | `leaks` key 0、2 與 key 1 | ✓ |
| M-H1 … M-H7 | `GitHubSnapshot` 全部欄位（`year`、`fetchedAt` 是中繼資料） | ✓ |
| M-Q1 … M-Q3 | `QuizResult.votes`、`type`、`question`（`seed` 只給洗牌） | ✓ |
| M-U1 … M-U4 | `PayloadSlice.nickname`、`SelectionsSlice` | ✓ |
| M-B1、M-B2 | `BackendSlice.features`、OpenAPI `/v1/twins` | ✓ |

反向檢查（每個 payload key 都有用處）：CDDL 每個欄位的註解都寫了它對應的列號；沒有任何 key 沒有列。21 個 story、6 種卡片（A、B、C、README、社群、Leak，外加 story 分享框）與問卷都在上面的表裡。
