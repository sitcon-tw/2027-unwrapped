# Storyboard

> **G1 核准（2026-12-04）。** 這份 storyboard、`motion-grammar.md` 與 copy deck 已由使用者核准，是 C1–C7 的實作依據；決議內容見 [`G1-decisions.md`](./G1-decisions.md)。之後的修改都要經過 coordinator，視為 spec 變更。

這份是實作的依據：**這裡沒列的元素，畫面上不能出現**；要新增，先用 Orca `ask` 問 coordinator。每個元素都寫了「為什麼在這裡」。

- 文案一律寫 copy key（`deck.key`），文字本身在 `packages/content/copy/*.ts`。
- 動態一律寫 token 名稱，數值在 `docs/design/motion-grammar.md`。
- 資料欄位用暫定名稱（`git.commits` 這類），正式名稱以 A0 的 `docs/contracts/data-matrix.md` 為準，對照表在 `docs/design/data-needs.md`。
- 素材（插畫、徽章）的說明在 `docs/design/illustration-briefs.md`。

## 0. 共用規則

### 0.1 位置座標（以 9:16 舞台為準）

story 舞台是一個 9:16 的框：手機上寬度撐滿，高度依比例，置中；比 9:16 更高的手機，上下多出的空間只有宇宙背景。分享框匯出時是同一個 1080×1920 的框，所以畫面上的排版就是卡片的排版。

| 區 | 高度範圍 | 內容 |
| --- | --- | --- |
| `chrome` | 0–8% | 進度條、暫停、關閉；不放內容。也是 IG 頂部介面的位置 |
| `brand` | 8–12% | 只在分享框匯出時出現：`cards.brand` 與標籤膠囊 |
| `Z1 標題` | 13–24% | 一頁的提問或標籤（kicker） |
| `Z2 主角` | 24–60% | 主角元素，一頁只有一個 |
| `Z3 佐證` | 60–78% | 支撐主角的次要數字、清單 |
| `Z4 線索` | 78–86% | 小字：資料期間、42 線索、免責 |
| `foot` | 86–100% | 只在分享框匯出時出現：日期、場地、網址、hashtag。手機上是手勢區 |

13% 與 87% 就是 IG 限動的安全線（1920 上下各約 250px）。水平方向左右各留 8%（375 寬時約 30px），文字預設靠左，對齊 CONCEPT.jpg；主角是圖形時置中。

**舞台縮放**：各區是舞台高度的比例，字級與間距卻是固定的 token，所以排版以 390×844（iPhone 15）的舞台為準。舞台比它窄或矮時（320×568、375×667、橫拿的手機），story 內的字級與間距依「寬 / 390、高 / 844」取較小者等比縮小，字最小 11px；更大的舞台維持原尺寸。按鈕、連結、輸入框的觸控區不縮（仍是 44px），播放器的進度條與按鈕也不縮。只有比 568px 還矮的舞台（橫拿的手機）連 11px 下限與觸控區都一起縮，版面就是 568px 那版的等比縮小。實作是 `theme.css` 的 `story-frame` / `story-type`。

### 0.2 StoryPlayer 介面（每頁都有，不重複列在各頁）

| 元素 | 內容 | 位置 | 為什麼在這裡 |
| --- | --- | --- | --- |
| 進度條 | 每張 story 一段，依幕上色 | `chrome` 頂端，safe-area 之下 | 限動的心智模型：知道還有幾張、現在在哪一幕（顏色） |
| 暫停鈕 | 圖示，無文字 | `chrome` 右側，44px | WCAG 2.2.2；長按以外的明確暫停方式 |
| 關閉鈕 | 圖示，無文字 | `chrome` 最右，44px | 隨時能離開，不必學手勢 |
| 分享鈕 | 圖示，無文字 | `Z4` 右下，44px，只在 story 播完 70% 後淡入 | 每個 story 都能分享；太早出現會搶主角 |
| 長按存圖頁 | 分享卡圖片（alt 與 dialog 名稱 `flow.playerShareImage`）、提示 `flow.playerSaveHint`、關閉鈕（圖示，`flow.close`） | 全螢幕，portal 到 player 之外 | iOS 沒有檔案分享時，按分享鈕的唯一存圖方式是長按圖片；放在 player 外，才不會被 player 關掉 iOS 長按選單的手勢層擋住。開著時計時暫停，關閉後恢復（使用者自己的暫停不受影響） |

分享鈕只出現在「這一刻能分享」的頁：story 可以宣告某個狀態不能分享（2.6 的 A、B），也可以在畫面狀態改變時換掉分享卡（2.6 配對成功、2.8 與 M9 選定評語後）。實作見 `apps/web/src/stories/engine/README.md`。

手勢、時長、計時規則見 PLAN-impl §2.3-3。互動卡在等作答時，點擊左 1/3 仍可回上一張，但右 2/3 交給互動元素。

### 0.3 共用進退場

- 「整頁退場」= 所有前景元素同時 `duration.exit`、`ease.exit`、`offset.exitY`。各頁元素表的「退場」欄若寫「整頁」，就是這個。
- 文字元素預設 `KineticText` 逐行（`stagger.line`），進場 `duration.enter`、`ease.enter`、`offset.enterY`。
- 數字預設 `CountUp`；標籤在數字落定後 +120ms。
- 主角預設 `duration.enterHero` + `scale.heroFrom`。
- 逐字（`grapheme`）的 `KineticText` 仍然一個字一個字進場，但換行只發生在詞與詞之間（V1 D-16、X-2）：中文依詞切（「為什麼」不會拆成「為什 / 麼」），英文單字、數字與指令保持完整；收尾標點（，。？」）不會出現在行首，開頭標點（「（）不會留在行尾。

### 0.4 分享框（每個 story 共用的框）

每個 story 的分享卡都是「該頁畫面在最後一幀的樣子」加上這個框，9:16 與 4:5 各一張。4:5 版裁掉 `Z4` 以下、`brand` 改放在頂端 6%。

| 元素 | 內容 | 位置 | 為什麼 |
| --- | --- | --- | --- |
| 品牌列 | `cards.brand` | `brand` 左 | 沒聽過 SITCON 的人第一眼看到是誰做的 |
| 標籤膠囊 | 幕的顏色描邊 + 幕名（`act1.actName`／`act2.actName`／`act3.actName`；序幕不放膠囊） | `brand` 右 | 讓卡片在動態牆上看得出屬於哪一幕；不重複畫面裡已經有的 Z1 標籤 |
| 日期場地 | `cards.footerDate` + `cards.footerInvite` | `foot` 左 | Campaign 三件事：何時、何地、你也能來 |
| 網址 | `cards.url` + `cards.hashtag` | `foot` 右 | 去哪裡；hashtag 讓所有卡聚在一起 |
| 042° | `cards.coordinate` | 宇宙某條軌道旁，極小 | 42 線索（見 §E） |

分享網址只帶 `utm_content=story-<id>`，不帶個人資料。

### 0.5 宇宙場景參數詞彙

`UniverseScene` 的正式欄位由 A0 定；這裡用的意圖詞彙：

- **鏡頭**：遠景（看整個星系）、中景、近景（貼近單一星體）、俯角／平視。
- **粒子**：commit 粒子，一個 commit 一顆；「點亮比例」0–1。
- **星雲**：背景的柔光密度。
- **行星**：語言與 repo；大小依占比。
- **軌道**：agent 與 session；數量、亮度。
- **黑洞**：大小依問題數；漩渦速度。
- **調色盤**：依幕（motion-grammar §8）。
- **焦點**：哪一個星體被打亮，其餘降到 60%（全站一致；其餘星體仍帶資料，需保持可讀）。

相鄰 story 的鏡頭移動距離盡量小，換幕時才做大移動：序幕從遠處落進星系，第一幕在星系的盤面上，第二幕拉到一顆行星（你）和它的軌道，第三幕鏡頭轉向星系中心的黑洞。

### 0.6 頁面清單

| # | 畫面 | 幕 | 時長 | 跳過條件（摘要） |
| --- | --- | --- | --- | --- |
| F0–F10 | 進入流程（F0 範圍；F2 GitHub；F3–F5 coding agent；F9–F10 網頁版 AI） | — | 互動 | 沒選的範圍整段不出現 |
| P0 | 你的 Agent 們運算中 | 序幕 | 5s | 不跳過（問卷版除外） |
| X1 | 換幕卡 EXPLORE | 一 | 1.6s | 第一幕全空時跳過 |
| 1.1 | 第一個答案 | 一 | 7s | 無 git 也無 agent |
| 1.2 | 一年份的答案 | 一 | 8s | commit < 1 |
| 1.3 | 你的宇宙組成 | 一 | 8s | 語言 < 1 |
| 1.4 | 技術年齡 | 一 | 7s | 可計分的工具與語言 < 3 |
| 1.5 | 感情狀態 | 一 | 8s | commit < 30 或無類型達門檻 |
| 1.6 | 三個答案的旅程 | 一 | 9s | repo < 1 |
| 1.7 | 年度指令歌單 | 一 | 互動 + 6s | shell 關閉或指令 < 4 種 |
| 1.8 | 寫 code 地點 | 一 | 8s | 無地點達門檻 |
| 1.9 | 時光機 | 一 | 7s | 無 GitHub |
| 1.10 | 最像你的名人 | 一 | 12s | commit < 30 |
| X2 | 換幕卡 CONNECT | 二 | 1.6s | 沒有 agent 時改播 2.0 |
| 2.0 | 今年你幾乎都自己來 | 二 | 5s | 只在沒有 agent 時出現 |
| 2.1 | 你的 Agent 陣容 | 二 | 8s | 沒有 agent |
| 2.2 | 最常生氣的理由 | 二 | 9s | 語意關閉或不滿訊息 < 10 |
| 2.3 | 怎麼合作 | 二 | 8s | 語意關閉或 session < 5 |
| 2.4 | Mostly Harmless? | 二 | 8s | Leak 模組關閉 |
| 2.5 | 你的 Agent 人格 | 二 | 10s | 人類訊息 < 30 |
| 2.6 | 你的宇宙雙胞胎 | 二 | 互動或 7s | 後端未宣告、或已拒絕過 |
| 2.7 | 三個為什麼（原 3.1） | 二 | 12s | 沒有 agent |
| 2.8 | Agent 給你的評語（原 3.2） | 二 | 互動 | 沒有 agent，或語意關閉（沒有評語） |
| M1–M8 | 記憶版：網頁版 AI 憑記憶回顧你 | 二 | 依字數 8–24s | 沒貼記憶回覆，或它那一項沒寫 |
| M9 | 網頁版 AI 給你的評語 | 二 | 互動 | 記憶回覆沒寫 verdicts |
| M10 | 它覺得你還沒問的問題 | 二 | 依字數 | 沒寫 closing |
| X3 | 換幕卡 QUESTION | 三 | 3.2s | 不跳過 |
| 3.3 | 由你帶著問題來 | 三 | 互動 | 不跳過 |
| 3.4 | 片尾 | 三 | 8s | 不跳過 |
| K | 卡片頁 | — | 互動 | — |
| Q0–Q14 | 問卷 | — | 互動 | — |
| O1–O6 | /wall、/settings、/me、/privacy、/groups、/admin | — | — | — |

21 個 story = P0 + 1.1–1.10 + 2.1–2.8 + 3.3–3.4。換幕卡（X1–X3）和 2.0 不計入。記憶版 M1–M10 另計 10 個，只在貼了網頁版 AI 的記憶回覆時出現（接在 2.8 之後；只有記憶時第二幕就只有它們）。

**順序原則：每個來源自己收尾。** Agent 的回顧以 2.7 三個為什麼、2.8 它給你的評語收尾，接著才是網頁版 AI 的回顧，同樣以它自己的評語（M9）收尾，再由 M10 還沒問的問題接到 X3。第三幕只留兩個來源共用的結尾（3.3、3.4）。3.1、3.2 移到第二幕後改編為 2.7、2.8；3.3、3.4 保留原編號，方便對照既有的驗證報告。

---

### 0.7 V1 驗證報告的結案狀態（P2b）

[`docs/verification/V1-report.md`](../verification/V1-report.md) 中以下各列已由 P2b 修正，證據在 P2b 的 `evidence/P2b/`：

| V1 列 | 內容 | 修正 |
| --- | --- | --- |
| 前 10 項 #5、X-4 | 2.6 按「先不要」後空等 4.4s | 立刻前進（見 2.6 計時） |
| 前 10 項 #6、X-5 | 3.3 拿卡／略過後空等 4.4s | 立刻前進；送出時有處理中回饋（見 3.3 計時） |
| 前 10 項 #7、X-6 | 3.2 鋪陳句不到 1 秒 | 恢復 120 / 2400 / 3000 / 3200 / 4400（見 3.2 計時） |
| X-10 | 1.7 揭曉 6s、2.6 B 5s / C 7s | 每頁自訂揭曉長度（見 1.7、2.6 計時） |
| X-2 | 片尾英文句被切在單字中間 | 換行只在詞之間（§0.3） |
| D-16 | 逐字 KineticText 拆詞、標點落到行首 | 同上（§0.3） |
| 前 10 項 #1 的 2.6 部分 | 2.6 狀態 A、B 不顯示分享鈕 | `shareable` 與頁面即時更新分享卡（§0.2） |

## F. 進入流程

整段流程宇宙持續存在：鏡頭在星系外的遠景，粒子尚未點亮（還沒有資料）。頁與頁之間不硬切：舊頁前景整頁退場，新頁元素依各自時間進場，宇宙 tween `duration.scene`，鏡頭每一步往星系靠近一點，暗示「越來越接近你的宇宙」。按鈕與輸入元件是 A2 的 KV 風格 Base UI。

### F1 首頁 `/`

- **意圖**：「這是 SITCON 給程式人的年度回顧，三分鐘、資料不離開電腦，我想拆開看看。」
- **主角**：`flow.homeTitle`（Unwrapped 字標）。
- **宇宙**：遠景，整個星系在畫面下半部緩慢自轉；粒子未點亮，只剩星雲與 halftone 外輪廓。上一頁：無。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 識別列 | `flow.homeKicker` | Z1 上緣，左 | 回答「這是誰、給誰」：SITCON、2026、程式人 | 0ms | 整頁 |
| 字標 | `flow.homeTitle` | Z1–Z2 交界，左，最大字級 | 主角；Wrapped 的聯想讓人一秒懂這是年度回顧 | 120ms，hero | 整頁 |
| 副標 | `flow.homeSubtitle` | 字標下方 | 開場副標；直接點出這是你這一年的回顧 | 360ms | 整頁 |
| 主按鈕 | `flow.homeStart` | Z3 下緣，滿寬，Orbit Blue | 唯一主要行動；「拆開」呼應名稱 | 600ms | `scale.press` 後整頁 |
| 時長 | `flow.homeDuration` | 主按鈕正上方，小字 | 降低開始的門檻；只寫時間不寫步驟 | 640ms | 整頁 |
| 隱私連結、音樂授權 | `flow.homePrivacy` → 隱私 sheet；`flow.homeMusicCredit` → 音樂 sheet | Z4，小字 | 要求貼 prompt 給 agent 之前，先回答最大的疑慮；背景音樂的 Uppbeat credit | 800ms | 手機 bottom sheet，桌面 dialog |
| 三步驟條（精簡） | `FlowSteps variant="home"`：①`flow.step1`（@）②`flow.step2`（筆電）③`flow.step3`（禮物盒）；② 下掛鎖頭 + `flow.step2Note` | 主按鈕下方，主按鈕寬度內 | 第一次來的人在按下去之前就知道怎麼玩：給 GitHub 帳號、貼給 agent、貼回來。用圖示和三個短標籤說明，不寫段落；隱私承諾掛在「貼給 agent」那一步，疑慮出現的地方。用和下方隱私連結不同的字，避免同一句出現兩次 | 760ms | 整頁 |

- **跳過規則**：無。
- **分享框**：無（首頁本身是導向目的地）。OG 圖由 B6a 產生。
- **無障礙**：頁面 `<h1>` 是 `flow.homeTitle`；不用 announce。

### F0 範圍 `/start`（`?step=scope`，預設）

- **意圖**：「我想拆開哪幾塊？GitHub、電腦裡的 agent、還是網頁版的 AI 聊天，選我有的就好。」
- **主角**：三張可多選的範圍卡。
- **為什麼是第一步**：使用者 2026-12-07 重排流程：先讓人選範圍，再依選擇依序走各段。原本的流程預設你有 GitHub 也有 coding agent，沒有的人第一步就卡住；網頁版 AI（ChatGPT、Claude.ai）是更大的族群，原本完全進不來。
- **措辭**：每張卡都用「你今年的 commit」「你和 ChatGPT 聊了些什麼」這種內容導向的說法，不寫「紀錄」「記錄」：同一件事，說成「紀錄」讀起來像被監控。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標題 | `flow.scopeTitle` | Z1 | 一個問題 | 80ms | 整頁 |
| 範圍卡 ×3 | `flow.scopeGithub` / `flow.scopeLocal` / `flow.scopeWeb`，各附 `*What` 一行與圖示；勾選時 Orbit 邊框與勾 | Z2，直列 | 主角。role=checkbox，整張可點 | 240ms | 整頁 |
| 開始 | `flow.scopeStart`；一個都沒選時停用（勾選卡本身已說明可以多選、可以取消，不另加說明） | `ActionBar`，accent | 唯一前進動作 | 400ms | 整頁 |
| 上一步 | `flow.back` → 首頁 | 開始左側，secondary | | 400ms | 整頁 |

- **之後的順序**：GitHub（F2）→ coding agent（F3 → F4 → F5）→ 網頁版 AI（F9 → F10）→ `/story`，沒選的段落整段不出現（`flow/sequence.ts`）。步驟指示（`FlowSteps compact`）從 F2 起出現，一個環代表一段：選範圍、再加上選了的段落（2–4 環）。
- **記憶**：選擇存在 sessionStorage（`unwrapped:scopes`，只有勾選與方式，沒有資料），GitHub 登入的整頁跳轉回來還在。取消勾選某段並重新開始時，該段已經讀進來的資料會一起丟掉，story 只播你選的。
- **直接連結**：`/start?step=paste` 這類網址指到一段沒選的範圍時，會自動勾上那一段（網頁版 AI 的步驟也會選好對應的方式），其他選擇不變。

### T 取捨 sheet（「選這條路，你會錯過什麼」）

所有「退而求其次」的選擇共用同一個 sheet（`flow/tradeoff-sheet.tsx`）：手機 bottom sheet、桌面 dialog，版型固定，`kind` 只換文字。

| `kind` | 什麼時候 | 標題 / 錯過什麼 / 建議 | 確認（ghost）/ 取消（accent，預設） |
| --- | --- | --- | --- |
| `github-public` | F2 不登入，只用帳號 | `flow.tradeoffPublic*` | 只看公開的 / 改用登入 |
| `terminal` | F3 選「沒有 agent」 | `flow.tradeoffTerminal*` | 自己跑 / 我有 agent |
| `skip-local` | F3 跳過 coding agent 段 | `flow.tradeoffSkipLocal*` | 還是跳過 / 回去跑指令 |

- 版面：標題、（選用）一句 lead、2–3 項會錯過的東西（每項前一個 Signal 小圓點，不加小標）、（選用）一句建議（Celestial），最下面兩顆按鈕。lead 和建議只在標題、清單和按鈕沒說到的時候才放：`skip-local` 兩者都不放，`terminal` 不放建議。取消是 accent：預設的是比較完整的那條路，確認才是退一步。取消會直接走那條完整的路（`github-public` 的「改用登入」直接開始 GitHub 登入）；Esc、點背景、下滑只關掉 sheet，什麼都不選。
- 為什麼統一：同一種決定用同一種長相，使用者第二次看到就知道「這是在問我要不要退一步」；每條路只需要補文字。

### F2 你的 GitHub `/start`（`?step=github`）

> 2026-12-07 改版：GitHub 變成可選的一段。上方是「用 GitHub 登入」（`flow.githubRepoScope`、`flow.githubLogin`，讀得到私人 repo），中間 `flow.githubOr`，下方是不登入的公開路徑：帳號欄的名稱改為 `flow.githubPublicLabel`。只輸入帳號按下一步時，先開 `github-public` 取捨 sheet；確認後後端用 SITCON 的唯讀 token 代讀這個帳號今年在公開 repo 的 commit（`flow.githubPublicReading`），轉成和登入路徑同一份 git 資料，第一幕照常播。讀不到（`flow.githubPublicFailed`）也能繼續。登入過的人不問。下表的「我沒有 GitHub」「暱稱欄」已移除：沒有 GitHub 的人在 F0 不勾它就好。



- **意圖**：「先說我是誰。打個帳號，它馬上認出我，我就能繼續。」
- **主角**：帳號輸入框與確認卡。
- **宇宙**：比 F1 近一步（沿用 `modulesScene`，模組全開）。
- **可讀性**：所有文字與控制項帶 `data-legible`（U1a 的安靜區）。
- **為什麼是第一步**：使用者 2026-12-05 重新定義流程：先問 GitHub 帳號，再給 prompt。帳號是公開的，不用登入就能查；它同時讓 collector 在本機認出你的 commit（GitHub noreply 地址），所以 email 欄拿掉了。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 步驟指示 | `FlowSteps variant="compact" current=1` | Z1 上緣 | 三步中的第一步；標籤和首頁的三步驟條相同 | 0ms | 整頁 |
| 標題 | `flow.githubTitle`；沒有 GitHub 時 `flow.nicknameTitle` | Z1 | 一個問句，也是輸入框的名稱 | 80ms | 整頁 |
| 帳號欄 | 前綴 `@`；`autocapitalize=none`、`autocomplete=username`、`spellcheck=false`、`enterkeyhint=next`；貼上網址或 `@` 會自動清掉 | 標題下方，滿寬 | 主角。放在上半部，手機鍵盤彈出時仍看得到確認卡 | 160ms | 整頁 |
| 說明 | `flow.githubHint`；查詢功能關閉時 `flow.githubHintLocal` | 欄位下方 | 回答「要登入嗎、會讀什麼」：只讀公開資料，不用登入 | 跟隨欄位 | — |
| 狀態列 | `flow.githubChecking`、`flow.githubInvalid`、`flow.githubNotFound` | 說明下方 | 停止輸入約 400ms 後查詢；格式不對、查無此人都在原地說，不跳對話框 | 有狀態時 | — |
| 確認卡 | 頭像（只載入 avatars.githubusercontent.com，否則用首字母）、名字、`@login`、2026 年貢獻數（count-up）+ `flow.githubYear`；`flow.githubNotYou` | 狀態列下方 | 讓人一眼確認「這是我」。一個數字當預告，不搶 story 的戲 | 查到時 `duration.ui` 上浮 | 換帳號時消失 |
| 改用登入 | 查不到（429／503／連不上）：`flow.githubUnavailable` + `flow.githubLogin`；查詢功能關閉：`flow.githubRepoScope` + `flow.githubLogin` | 確認卡的位置 | 查詢失敗不能卡住流程：可以直接繼續（帳號仍寫進指令），想要 GitHub story 的人可以改用 OAuth 登入。後端不提供登入時只留文字 | 有狀態時 | — |
| 讀／送說明 | `flow.moduleDetails`（會讀什麼？）收合 `flow.githubReads`、`flow.githubSends` | 最下方，小字 | 白話說明帳號會送到 SITCON 的伺服器、只用來向 GitHub 查公開資料、伺服器不留存。查詢功能關閉時不顯示（不會送出） | 跟隨欄位 | — |
| 暱稱欄 | `flow.nicknameHint`；名稱取自 `flow.nicknameTitle` | 沒有 GitHub 時取代帳號欄 | 卡片需要一個名字；只有這條路線需要 | 切換時 | — |
| 我沒有 GitHub | `flow.noGithub`；切換後 `flow.haveGithub` | `ActionBar`，secondary | 沒有 GitHub 的人也能玩，只是沒有 GitHub story | 400ms | 整頁 |
| 下一步 | `flow.next` | `ActionBar`，我沒有 GitHub 右側，accent | 唯一前進動作；帳號格式不對或查無此人時停用 | 400ms | 整頁 |

- **記憶**：帳號存在 sessionStorage（`unwrapped:github-login`，公開資訊）；snapshot 只在記憶體（`store.github`），取代預設路線的 OAuth。
- **無障礙**：狀態列 `role="status"`；錯誤時欄位 `aria-invalid`。Enter 等於下一步。

### F3 prompt

- **意圖**：「指令已經準備好，複製、貼給我的 agent、等它給我字串。要調整再展開。」
- **主角**：複製鈕（「貼上」那一步裡的大按鈕）。
- **宇宙**：再近一步；星系中心出現一個微弱的閃爍點（之後 collector 跑起來的位置）。
- **預設**：五個本機模組全開；指令帶 `--github <login>`（有帳號且讀 git 時），不帶 `--emails`。不需要任何選擇就能複製。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 步驟指示 | `FlowSteps variant="compact" current=2` | Z1 上緣 | 同 F2 | 0ms | 整頁 |
| 標題 | `flow.promptTitle` | Z1 | 寫讀的是什麼（這台電腦），不寫動作：F9 也是複製、貼給 AI、再貼回來，兩頁要靠「讀哪裡」分開 | 80ms | 整頁 |
| agent 選擇器 | `flow.promptPick` 只給螢幕閱讀器（標誌列本身就說明了）；7 個 radio 膠囊（標誌 + `flow.agent*`），奶油色單色標誌 | 標題下方，一列：手機上左右捲動（邊緣被切掉的膠囊表示還有），寬螢幕換行 | 使用者要求「有 Agent 的 Logo」。選填，所以只佔一列：375×812 上複製鈕不必捲動就完整可見。選了只會改寫步驟和提示，不選也能直接複製；選擇存在 sessionStorage（之前選的若在邊緣外，進頁時捲進來），網址帶 `?mode=no-agent` 進來預選終端機 | 160ms | 整頁 |
| 跳過按鈕 | `flow.promptSkip` → `skip-local` 取捨 sheet（見 T）→ 下一段（網頁版 AI）或 `/story` | 選「沒有 agent」時，步驟 2 的「貼上這行指令」與指令之間；只要選了「沒有 agent」就出現 | 首頁不再放「我沒有 agent」。發現自己沒有 agent 的那一刻，指令照樣可以跑，也能看到跳過；跳過前先說清楚會錯過 Act 2 與 agent 的卡片，建議到電腦上用 agent | 跟著選擇出現 | sheet 收起 |
| 三步驟 | ① 標誌 + `flow.promptOpen`（未選時 `{agent}` = `flow.agentYours`；終端機 `flow.promptOpenTerminal`）② 剪貼簿 + `flow.promptPaste` ③ 沙漏 + `flow.promptWait` | 選擇器下方，直列 | 一開始就出現（通用步驟），選 agent 後只有文字交叉淡入 | 240ms | 整頁 |
| 複製鈕 | `flow.promptCopy`；成功後圖示變勾、Toast `flow.promptCopied` | 步驟 ② 裡，滿寬、大 | 主角；一進頁就能按 | 隨三步驟 | — |
| agent 提示 | `flow.hint*`；未選時 `flow.hintOther` | 複製鈕下方，Celestial | 只寫會卡住的權限流程 | 隨三步驟 | — |
| 一句話摘要 | 鎖頭 + `flow.promptSummary` | 三步驟下方 | 回答「它會在我電腦上做什麼」 | 隨三步驟 | — |
| 指令內容 | `flow.promptShow` disclosure（與「調整要讀的資料」同一款 ghost 膠囊 + chevron），內含 prompt（`<code>`，token 不拆行） | 第 2 步「複製指令」正下方，預設收合；終端機路徑直接顯示那一行，不另設 | 想看清楚再貼的人一鍵可見 | 隨三步驟 | — |
| 調整要讀的資料 | `flow.optionsToggle`，ghost 按鈕（和首頁次要入口同款）+ 箭頭 | 指令內容下方 | 次要功能，收合時只有一行字，不搶複製鈕 | 320ms | 整頁 |
| 選項面板 | 五個模組列（`flow.module*` + Switch、`flow.module*Gives`，終端機路線語意分析換成 `flow.moduleSemanticNeedsAgent`、`flow.moduleDetails` 收合讀／送）；git 開啟時 `flow.emailLabel` + `flow.emailHint` + 輸入欄（不合格時 `flow.emailInvalid`）+ `flow.emailAdd` | 展開在按鈕下方 | 想少給一點、或用公司／學校信箱 commit 的人在這裡調整；指令即時更新。最後一個開著的模組不能關（collector 至少要讀一樣） | 展開時 `motion-rise` | 收合 |
| story 數 | `flow.modulesStoryCount` | `ActionBar` 的 aside（按鈕上方一行） | 一直看得到：收合時是預告，展開調整時每關一個模組都立刻看到少了幾個 story，不必捲回面板底部 | 480ms | 整頁 |
| 前進鈕 | `flow.promptDone` | `ActionBar`，accent | 使用者自己回報「拿到了」 | 480ms | 整頁 |
| 上一步 | `flow.back` | 前進鈕左側，secondary | 回 F2 改帳號 | 480ms | 整頁 |

- **已移除**：獨立的模組頁、「卡片上的名字」（帳號就是名字；暱稱只在沒有 GitHub 的路線）、email 欄、選終端機時的 `promptNoSemantic`（選項面板裡的語意分析列會說明原因）。
- **無障礙**：選擇器是 radio group，名稱取自 `flow.promptPick`。選項按鈕是 disclosure（`aria-expanded`）。story 數 `role="status"`。

### F4 貼上字串

- **意圖**：「貼上就好，錯了它會告訴我怎麼修；貼完先讓我看裡面有什麼。」
- **主角**：貼上框。
- **宇宙**：貼上的當下，字串開頭的 `SC42` 四個字元化成粒子飛進星系中心（42 線索）；解碼成功時中心亮起。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 步驟指示 | `FlowSteps variant="compact" current=3` | Z1 上緣 | 同 F3 | 0ms | 整頁 |
| 標題 | `flow.pasteTitle` | Z1 | 一個動作，一句話；說清楚要貼的是「你拿到的字串」 | 80ms | 整頁 |
| 貼上框 | placeholder `flow.pastePlaceholder`；拖放提示 `flow.pasteDrop` | Z2 | 主角；placeholder 直接示範字串長相，拖放提示給拿到 sc42.txt 的人 | 160ms | 成功時 morph 進 F5 |
| 狀態列 | `flow.pasteChecking`；錯誤 `flow.err*`；警告 `flow.warnNonce` | 貼上框正下方 | 每一種錯誤對應一句「怎麼修」，不說技術原因 | 有狀態時 `duration.ui` | `duration.exitFast` |
| 上一步 | `flow.back` | `ActionBar`，secondary，保持自己的寬度（這頁沒有前進鈕：字串對了會自己往下走） | 還沒拿到字串、或要換 agent 的人不必靠瀏覽器返回 | 400ms | 整頁 |

- **跳過規則**：無。
- **分享框**：無。
- **無障礙**：狀態列是 `role="status"`；錯誤時 announce 對應 `flow.err*`。

### F5 這是你交出的全部資料

- **意圖**：「原來只有這些數字，我放心了。」
- **主角**：依模組分組的資料清單。
- **宇宙**：粒子依實際 commit 數一次點亮到 30%（預告），鏡頭停在星系邊緣。按 `flow.dataStart` 時以 `duration.morph` 落進星系，接到 P0。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標題 | `flow.dataTitle` | Z1 | PLAN 指定的句子；直接說明這頁的用途 | 0ms | 整頁 |
| 判讀者 | `flow.dataAgent`（meta 的 agent 名稱） | 標題下方小字 | 讓使用者知道評語是誰寫的 | 120ms | 整頁 |
| 模組分組 ×n | 組名沿用 `flow.module*`；欄位標籤 `flow.field*`；值為解碼後的數字、字典名稱；每組附 `flow.dataRange` | Z2–Z3，可捲動 | 主角；字典 id 換回名稱，人看得懂 | 200ms 起，`stagger.item` | 整頁 |
| 原始內容 | `flow.dataRaw` Collapsible，內含解碼後 JSON；第一行是 `SC42.1` 前綴，`42` 微亮 | 清單最後 | 給想逐字檢查的人；`SC42` 是 42 線索 | 跟隨清單 | — |
| 開始鈕 | `flow.dataStart` | `ActionBar`，滿寬（長清單時黏在畫面底部） | 開始 story 的唯一入口 | 400ms | morph |

- **跳過規則**：關閉的模組整組不出現。
- **分享框**：無。
- **無障礙**：每組是 `<section>`，組名為標題。

網頁版 AI 只有記憶版一條路（原本的 F7 選拆法、F8 匯出完整對話已移除：匯出要等信、太難收集）。選了網頁版 AI 就直接進 F9。

### F9 讓它從記憶裡翻（`?step=memory`）

- **意圖**：「把這段話貼給我的 AI，它會回一段 JSON。」
- **主角**：複製鈕。
- **和 F3 分開**：動作和 F3 一樣（複製、貼給 AI、貼回來），所以標題寫讀的是什麼（它對你的記憶），也選了 coding agent 時多一句說明為什麼要再做一次；宇宙也換地方。
- **宇宙**：`memoryScene`：和 F3 同樣的距離，但鏡頭轉向星系一側的 Lavender 光點（對話所在的地方），不是 F3–F5 點亮的星系中心；F10 讀到回覆時光點變亮。
- **prompt**：`webai.memoryPromptIntro` + `memoryPromptRules` + JSON 範本 `memoryPromptTemplate`（帶 `unwrapped-memory-1` 標記）+ `memoryPromptChat`。規則要求：只寫真的記得的事、不記得就填 null 不要編、不寫密鑰／密碼／email／電話／地址／別人的名字（引用時換成 ▇▇）、語氣善意、只輸出一個 JSON 區塊。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標題 | `webai.memoryTitle` | Z1 | 直接寫出要問它的那句話。不帶 AI 名字，一行放得下；下方選擇列已經寫了是哪一個 | 80ms | 整頁 |
| 說明 | `webai.memoryLead`，cream-muted 小字 | 標題下方 | 只在也選了 coding agent 時出現：剛做完一樣的複製貼上，說清楚 agent 看不到網頁上的聊天 | 隨標題 | 整頁 |
| AI 選擇 | `webai.memoryPick`（只給螢幕閱讀器）；ChatGPT / Claude / Gemini / 其他 | 標題下方 | 選了只換步驟文字和提示，也決定 story 裡的敘事者名字 | 160ms | 整頁 |
| 三步驟 | `webai.memoryOpen`、`webai.memoryPaste`（內含複製鈕 `webai.memoryCopy`，下方 `webai.memoryShow` 收合整段內容，和 F3 同一款 ghost 膠囊）、`webai.memoryWait`；提示 `webai.memoryHint*`（記憶功能要打開） | Z2 | 和 F3 同一種版型 | 240ms | 整頁 |
| 前進 | `webai.memoryDone`；`flow.back` | `ActionBar` + 隱私聲明 | | 400ms | 整頁 |
| 隱私聲明 | `flow.browserOnly` + 原始碼連結 `flow.browserOnlySource`（GitHub repo） | `ActionBar` 最下方一行，整段 F3–F5、F9–F10 都在 | 使用者要求「全程顯示」；放在黏住的 ActionBar 裡，捲到哪都看得到。GitHub 段（F2）不放：公開路徑確實經過 SITCON 的後端 | 400ms | 整頁 |

### F10 貼上它的回覆（`?step=memory-paste`）

- **意圖**：「貼上，看它寫了什麼，再決定要不要播。」
- **處理**：`parseMemoryReport` 寬鬆解析（多複製的前後文字、code fence、彎引號、結尾逗號都修），每一欄各自檢查、截到上限；看起來像金鑰的欄位直接丟掉（`looksLikeSecret`）；原封不動回傳範本的欄位視為沒填。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標題 | `webai.memoryPasteTitle` | Z1 | | 80ms | 整頁 |
| 貼上框 | placeholder `webai.memoryPastePlaceholder` | Z2 | 主角 | 160ms | 整頁 |
| 狀態 | `webai.memoryErr*`；略過的欄位 `webai.memoryDropped` | 貼上框下方，`role="status"` | 錯誤都說怎麼修 | 有狀態時 | — |
| 預覽 | `webai.memoryPreviewTitle` + 它寫的每一項（純文字）+ `webai.memoryPreviewStories` | 狀態下方 | 和 F5 同一個承諾：播之前先看到交出去的是什麼 | 解析成功時 | — |
| 下一步 | `webai.memoryNext`；`flow.back` | `ActionBar` + 隱私聲明 | | 400ms | 整頁 |

### F6 GitHub 回呼 `/auth/github`

- **意圖**：「等一下就好；失敗也有路走。」
- **主角**：狀態文字。
- **宇宙**：同 F2，不動。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 狀態 | `flow.authLoading`；失敗 `flow.authFailed` | Z2 中央 | 主角；OAuth 往返有延遲，要讓人知道正在發生什麼 | 0ms | 整頁 |
| 重試 | `flow.authRetry` | 失敗時，狀態下方 | 最常見的恢復方式 | 失敗時 | — |
| 先不登入 | `flow.authSkip` → F2 | 重試旁，文字按鈕 | 登入是查詢失敗時的備案，不能卡住流程；回到 F2 帶著帳號繼續 | 失敗時 | — |

- **無障礙**：狀態為 `role="status"`。

---

## P0 序幕：你的 Agent 們運算中

- **意圖**：750 萬年對上你的 agent 實際花的幾十秒，主題典故在第一秒就到位；接著「你的宇宙」第一次被點亮。
- **主角**：進度條。
- **時長**：5s。
- **宇宙**：接 F5 的 morph。0–2000ms 粒子全暗、星雲緩慢呼吸；2000ms 時所有 commit 粒子在 900ms 內由中心向外點亮（點亮比例 0→1），調色盤從 cream 轉 Orbit Blue 的前奏。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 進度條 | 0→3% 緩慢爬升，2000ms 時以 `spring.calm` 衝到 100% | Z2 中央，寬 70% | 主角；「看起來要算很久」的視覺笑點 | 120ms | 整頁 |
| 預估時間 | `act1.etaLong` | 進度條下方 | 典故本身 | 240ms | 2000ms 時 `duration.exit` |
| 完成句 | 有 `meta.collectSeconds` 時：< 600 秒用 `act1.etaDone`（`{seconds}`），≥ 600 秒用 `act1.etaDoneMinutes`（`{minutes}` 四捨五入）；沒有這個欄位時才用 `act1.etaDoneFallback`，不編造秒數 | 同上位置 | 反轉：真正的運算只花你的 agent 一點點時間；數字是真的才好笑 | 2120ms | 整頁 |

- **跳過規則**：不跳過。問卷版（只有問卷的人）不播 stories，所以沒有 P0。
- **分享框**：進度條停在 100% + 完成句（三種之一）；宇宙為全亮的第一幀。
- **無障礙**：announce `act1.etaLong`，2000ms 後 announce 畫面上的完成句。

## X1 換幕卡 EXPLORE

- **意圖**：「接下來是你和程式碼的一年。」
- **主角**：`act1.actKeyword`。
- **時長**：1.6s（`duration.actCard`）。
- **宇宙**：`duration.actScene`：調色盤轉 Orbit Blue／Celestial Blue；鏡頭從遠景降到盤面的中景。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 關鍵字 | `act1.actKeyword` | Z2 中央，粗體大字，Orbit Blue | VI 的三個關鍵字，讓人知道換幕了 | 0ms，hero | 1380ms |
| 幕名 | `act1.actName` | 關鍵字下方 | 對上全篇的「答案」語彙 | 120ms | 1380ms |

- **跳過規則**：第一幕所有 story 都被跳過時，X1 也跳過。
- **分享框**：無（不計入 21 個 story）。
- **無障礙**：announce `act1.actName`。

---

## 第一幕 答案（EXPLORE，Orbit Blue）

### 1.1 第一個答案

- **意圖**：「啊，我記得那個晚上。」用一個時間點把人拉回年初。
- **主角**：第一個 commit 的日期時間（大數字）。
- **時長**：7s。
- **宇宙**：接 X1。鏡頭推到近景，只有一顆粒子亮著（第一個 commit），其他粒子降到 15%；第二段時，旁邊出現第一條微弱軌道（第一次請 agent）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 1 | `act1.firstCommitLabel` | Z1 | 說明大數字是什麼 | 120ms | 整頁 |
| 日期時間 1 | `act1.dateTime` ← `git.firstCommitAt` | Z2 上半，最大字級，`tabular-nums` | 主角；時間（例如 01:13）本身就是故事 | 360ms，hero，時間的分鐘數 count-up | 整頁 |
| 標籤 2 | `act1.firstAgentLabel` | Z3 | 對照：你什麼時候開始找 agent | 3200ms | 整頁 |
| 日期 2 | `act1.dateOnly` ← `agent.firstPromptAt` | 標籤 2 下方，中字級 | 第二個時間點；比主角小一級，不搶 | 3440ms | 整頁 |

- **跳過規則**：沒有 git 就以「日期 2」當主角、刪掉 1；沒有 agent 就刪掉標籤 2 與日期 2；兩者皆無則跳過整頁。
- **分享框**：兩個時間點。
- **無障礙**：announce `act1.firstCommitLabel` + 日期時間；有第二段時接著 announce `act1.firstAgentLabel` + 日期。

### 1.2 一年份的答案

- **意圖**：「原來我寫了這麼多。」數字和粒子一起長出來。
- **主角**：commit 數。
- **時長**：8s。
- **宇宙**：粒子點亮比例與 commit 數的 count-up 同步，從 15% 到 100%：一個 commit 一顆粒子，數字和畫面說同一件事。鏡頭拉回中景。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| commit 數 | `git.commits`（count-up）+ `act1.yearCommitsUnit` | Z2，最大字級，左 | 主角；全篇第一個「答案」 | 240ms，count-up 約 1500ms | 整頁 |
| 活躍天數 | `git.activeDays` + `act1.yearActiveDaysUnit` | Z3 左欄 | 補足「頻率」：同樣的數量，天天寫和一次爆發是兩種人 | 主數字落定 +120ms | 整頁 |
| 改動行數 | `git.linesAdded + git.linesDeleted` + `act1.yearLinesUnit` | Z3 右欄 | 補足「份量」 | 活躍天數 +`stagger.item` | 整頁 |
| 第 42 個 commit | `act1.year42` ← `git.commit42At` | Z4，小字，40% 不透明 | 42 線索：不解釋，讓看到的人自己發現 | 5200ms | 整頁 |

- **跳過規則**：commit < 1 跳過。commit < 42 時不顯示第 42 個。只有 GitHub 沒有本機 git 時，commit 數改用 GitHub 貢獻數，改動行數不顯示。
- **分享框**：三個數字；第 42 個 commit 保留（截圖的人會被問「42 是什麼」）。
- **無障礙**：announce 「{commits} commits、{activeDays} 天有寫 code、{lines} 行改動」，由三個 copy key 加數字組成。

### 1.3 你的宇宙組成

- **意圖**：「這就是我的星系。」
- **主角**：最大的那顆行星。
- **時長**：8s。
- **宇宙**：語言變成行星，依改動行數占比決定大小，沿盤面排開；最大的一顆被打亮（焦點），其他 60%。這一頁的主圖就是宇宙本身，DOM 只放標籤。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 行星數 | `git.languages.length` + `act1.planetsUnit` | Z1，大字 | 回答「幾種」；數字比句子快 | 120ms，count-up | 整頁 |
| 最大行星標籤 | `act1.planetLabel`（語言名 + 占比） | 貼在最大行星旁（由 renderer 回傳的螢幕座標，經 CSS 變數定位） | 主角的名字；占比讓大小有意義 | 行星長大後，約 1400ms | 整頁 |
| 其他行星名 | 語言名（字典），無占比 | 各自行星旁，小字 | 認得出是哪些語言就夠；占比已經由大小表達 | 1600ms 起，`stagger.item` | 整頁 |
| 巴別魚徽章 | 插畫 + `act1.babelFish` | Z3 右下 | 五種語言以上的獎勵，給人截圖的理由 | 3600ms，`spring.calm` | 整頁 |

- **跳過規則**：沒有任何可辨識的語言時跳過。語言 < 5 不出現徽章。行星最多畫 8 顆，其餘合併成一團不標名的小粒子。
- **分享框**：宇宙 + 標籤 + 徽章。
- **無障礙**：announce `act1.planetsAnnounce`。

### 1.4 技術年齡

- **意圖**：「我的工具年紀比我大。」帶點自嘲的身分感。
- **主角**：出生年份。
- **時長**：7s。
- **宇宙**：鏡頭微微後退，星光變暗變暖（調色盤往 Celestial Blue 的低亮度偏），暗示「來自過去的光」。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.techAgeLabel` | Z1 | 定義這個數字 | 120ms | 整頁 |
| 年份 | `derived.techBirthYear` + `act1.techAgeUnit` | Z2，最大字級 | 主角；從 2026 往回數，數字越小越好笑 | 360ms，從 2026 倒數 count-up | 整頁 |
| 凶手 | `act1.techAgeCulprits` + 兩個膠囊（工具名 + 誕生年，例如 `make 1976`） | Z3 | 給年份一個理由；誕生年讓人一看就懂為什麼 | 年份落定 +120ms，`stagger.item` | 整頁 |

- **跳過規則**：可對到誕生年的工具與語言 < 3 時跳過。
- **分享框**：年份 + 凶手。
- **無障礙**：announce「{label} {year}{unit}，{culprits}：{a}、{b}」。

### 1.5 你和程式碼的感情狀態

- **意圖**：「三角戀，太準了。」把行為模式說成關係梗。
- **主角**：感情狀態徽章（插畫 + 名稱）。
- **時長**：8s。
- **宇宙**：對應類型的行星排列：單身＝很多小行星各自分散；穩定交往＝一顆大行星；三角戀＝兩顆行星互相繞；遠距離＝行星分散在盤面兩端；藕斷絲連＝一顆暗行星重新亮起；一言難盡＝行星軌跡打結。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.relationLabel` | Z1 | 設定玩笑的框架 | 120ms | 整頁 |
| 徽章 | 六型之一的插畫 + `act1.relation*` 名稱 | Z2 中央 | 主角；徽章也出現在 A 卡，這裡先建立記憶 | 600ms，hero，`spring.calm`（不過衝：這不是慶祝型揭曉） | 整頁 |
| 證據句 | `act1.relation*Why` | Z3 | 一句話的理由，讓梗站得住 | 徽章 +400ms | 整頁 |

- **跳過規則**：commit < 30 或沒有任何類型達門檻時跳過。判定規則與門檻屬於 B3／A4a。「一言難盡」只用 revert 判定（G1 決議：force push 不計數，shell 模組維持參數一律丟掉），證據句 `act1.relationComplicatedWhy` 只引用 revert 次數。
- **分享框**：徽章 + 證據句。
- **無障礙**：announce `act1.relationLabel` + 名稱 + 證據句。

### 1.6 三個答案的旅程

- **意圖**：「這三個 repo 就是我的一年。」
- **主角**：一條 1–12 月的時間軸，上面三條軌跡。
- **時長**：9s。
- **宇宙**：三顆 repo 行星從盤面升起，排成一列，與時間軸三條軌跡左右對齊（行星在左，軌跡往右延伸）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.journeyLabel` | Z1 | PLAN 的 story 名，延續「答案」語彙 | 120ms | 整頁 |
| 月份刻度 | 1–12（數字，非 copy） | Z2 頂端 | 時間軸的座標；數字不用翻譯 | 240ms | 整頁 |
| 軌跡 ×3 | 從 `repo.startDate` 畫到年底的線，用 `pathLength` 畫出 | Z2，三列 | 主角；開始日由起點位置表達，不用寫字 | 480ms 起，每條間隔 600ms | 整頁 |
| repo 名 ×3 | 公開 repo 名，或 `act1.privateRepo` | 每條軌跡左端上方 | 認得出是哪個；私人 repo 不洩漏名稱（PLAN） | 隨軌跡 | 整頁 |
| 最熱月 | 實心點 + `act1.journeyPeak`（只在第一條標字） | 各軌跡上 | 用一個點標出高峰；字只標一次，其餘靠第一條學會（不另放圖例） | 軌跡畫完 +200ms | 整頁 |
| 最長連續 | 該段軌跡加粗 + `act1.journeyStreak` | 加粗段下方 | 堅持的證據 | 最熱月 +300ms | 整頁 |

- **跳過規則**：repo < 1 跳過；只有 1 或 2 個就畫 1 或 2 條。最長連續 < 3 天不標。
- **分享框**：時間軸全圖。
- **無障礙**：每條 announce `act1.journeyAnnounce`。

### 1.7 年度指令歌單（先猜再揭曉）

- **意圖**：「我以為是 git，結果是 cd。」先參與，再被揭曉。
- **主角**：第一階段是四個選項；第二階段是排行榜。
- **時長**：互動（等作答）+ 揭曉 6s。
- **計時（P2b，V1 X-10）**：揭曉階段 = 作答後 400ms 的停頓 + 6s 排行榜，共 6.4s（`interactive.revealMs`）；引擎預設的 4.4s 不夠排行榜播完。
- **宇宙**：第一階段星系外圈的 ASCII 點緩慢旋轉（shell 的視覺代表）；揭曉時，前 10 名指令變成 10 顆依次數排列的小星，第一名最亮。

第一階段（等作答）：

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 問題 | `act1.cmdGuessQuestion` | Z1 | 互動的指令 | 120ms | 選擇後 `duration.exit` |
| 選項 ×4 | 第一名 + 第 2–10 名中隨機 3 個；等寬字，44px 以上 | Z2，2×2 格 | 主角；誘答選項取自自己的前 10 名，才有猜的樂趣 | 360ms 起，`stagger.item` | 見下 |
| 回饋 | 無文字：正確選項以強調色描邊，其他降到 40%；選錯的那個保留 40% 不透明，看得出自己選了哪個 | 選項本身 | 對錯由描邊與明暗表達，不用再寫「答對了」；錯了不搖晃（motion-grammar §12） | 選擇後立即 | `duration.holdBeforeAdvance` 後整段退場 |

第二階段（揭曉，從作答後 400ms 起算）：

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.cmdPlaylistLabel` | Z1 | Playlist 的框架 | 0ms | 整頁 |
| 排行 ×10 | 名次（數字）+ 指令名（等寬字）+ 次數長條（`scaleX`） | Z2–Z3 | 主角；長條讓差距一眼可見，不寫「是第二名的 3 倍」 | 120ms 起，`stagger.item`，第一名最後到並放大 | 整頁 |
| 打錯字 | `act1.cmdTypo` ← `shell.topTypo` | Z4 | 每個人都有的自嘲時刻，最容易截圖 | 2400ms | 整頁 |

- **跳過規則**：shell 模組關閉或不同指令 < 4 種時跳過。打錯次數 < 3 不顯示打錯字。
- **分享框**：排行榜 + 打錯字（不含猜題結果）。
- **無障礙**：選項是 `radiogroup`；揭曉時依序 announce `act1.cmdPlaylistAnnounce`（只播前 3 名，避免太長）。
- **互動規則**：選項區內停用點擊翻頁；左 1/3 以外的點擊交給選項。8 秒沒作答，進度條呼吸，但不自動前進。

### 1.8 你的寫 code 地點

- **意圖**：「被看穿了。」用一張插畫說出你的生活。
- **主角**：地點插畫。
- **時長**：8s。
- **宇宙**：退到 30% 亮度，讓插畫的 halftone 點陣接手：插畫的點從宇宙的粒子「落下」組成畫面。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.placeLabel` | Z1 | 框架 | 120ms | 整頁 |
| 插畫 | 8 張之一（見 illustration-briefs） | Z2，滿寬 | 主角；畫面比任何形容詞都準 | 360ms，點陣依 `data-layer` 分層浮現（遠景→主體→細節），每層間隔 300ms | 整頁 |
| 地點名 | `act1.place*` | Z3 上緣，大字 | 給插畫一個名字 | 插畫完成 +200ms | 整頁 |
| 證據句 | `act1.place*Why` | 地點名下方 | 為什麼是這裡；讓推測不像算命 | 地點名 +300ms | 整頁 |

- **跳過規則**：沒有地點達到 A4a 的門檻就跳過（PLAN：關聯不夠強就不出現）。只顯示分數最高的一個。
- **分享框**：插畫 + 地點名 + 證據句。
- **無障礙**：插畫 `alt` 為地點名；announce 地點名 + 證據句。

### 1.9 時光機

- **意圖**：「原來我從那一年就開始了。」從一年拉長到一生。
- **主角**：第一個 repo 的年份。
- **時長**：7s。
- **宇宙**：鏡頭快速後退到遠景，整個星系縮小成一點，旁邊出現往年的「舊星系」暗點（每年一個），連成一條線。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.timeMachineLabel` | Z1 | 定義年份 | 120ms | 整頁 |
| 年份 | `github.firstRepoYear` | Z2，最大字級 | 主角 | 360ms，從 2026 倒數 count-up | 整頁 |
| 歷年折線 | `github.contributionsByYear` 的小折線，`pathLength` 畫出 | Z3 | 起伏本身就是故事，不寫任何解說 | 2000ms | 整頁 |

- **跳過規則**：沒有 GitHub 或第一個 repo 是 2026 年時跳過。
- **分享框**：年份 + 折線。
- **無障礙**：announce `act1.timeMachineLabel` + 年份。

### 1.10 最像你的名人

- **意圖**：「我最像莫札特？！」第一幕的高潮，接到分享卡 A。
- **主角**：第一名名人卡。
- **時長**：12s。
- **宇宙**：三顆星依序亮起並連成星座（星座＝名人的工作風格），第一名那顆最亮；卡片翻面時對應的星閃一下。
- **參考**：Spotify 的 Top Artist 卡、Trading Cards：卡片背面朝上進場，依序翻面。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act1.celebLabel` | Z1 | 框架 | 120ms | 整頁 |
| 卡背 ×3 | 星圖紋路，無字 | Z2，扇形疊放 | 製造期待；收藏卡的心智模型 | 360ms，`stagger.item` | 翻面 |
| 第 3 名卡 | 名字、領域與年代（資料）、相似度 % | 扇形左 | 先揭小的，留住懸念 | 1500ms 翻面 `duration.flip` | 第一名翻面時退到後排 60% |
| 第 2 名卡 | 同上 | 扇形右 | 同上 | 1500 + `stagger.card` | 同上 |
| 第 1 名卡 | 名字（最大字級）、領域與年代、相似度 + `act1.celebSimilarity`、兩個理由（`act1.reason*`）、一句軼事（名人資料） | 居中放大 | 主角；理由讓配對可信，也才好分享（PLAN） | 3900ms 翻面，`spring.celebrate` 放大到 1 | 整頁 |
| 免責 | `act1.celebDisclaimer` | Z4，小字 | PLAN 要求註明只比風格、不代表本人 | 6000ms | 整頁 |

- **跳過規則**：commit < 30 時跳過（六個特徵不可靠）。名人資料要過 G2 才上線；G2 前用占位名單。
- **分享框**：只放第一名卡（與 A 卡不同：A 卡再加你的數字與感情狀態）。
- **無障礙**：announce「{celebLabel}：{name}，{celebSimilarity} {pct}%，{reason1}、{reason2}」；第 2、3 名不 announce。

---

## X2 換幕卡 CONNECT

- **意圖**：「接下來是你和 agent。」
- **主角**：`act2.actKeyword`。
- **時長**：1.6s。
- **宇宙**：`duration.actScene`：調色盤轉 Lavender；鏡頭從盤面飛向一顆行星（你），軌道開始出現。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 關鍵字 | `act2.actKeyword` | Z2 中央，Lavender | 同 X1 | 0ms，hero | 1380ms |
| 幕名 | `act2.actName` | 關鍵字下方 | 同 X1 | 120ms | 1380ms |

- **跳過規則**：沒有 agent 資料時，X2 仍播，後面接 2.0，然後直接進 X3。
- **無障礙**：announce `act2.actName`。

### 2.0 今年你幾乎都自己來（只在沒有 agent 時）

- **意圖**：「沒有 agent，也是一種答案。」不讓任何人拿到空白的回顧。
- **主角**：一句話。
- **時長**：5s。
- **宇宙**：一顆行星，沒有任何軌道，自己發著光。畫面本身就說明了「沒有軌道」。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 句子 | `act2.soloTitle` | Z3 上緣，大字 | 主角；把缺資料說成一種選擇 | 600ms（先讓人看見沒有軌道的行星） | 整頁 |

- **跳過規則**：有 agent 資料就不出現。
- **分享框**：行星 + 句子。
- **無障礙**：announce `act2.soloTitle`。

### 2.1 你的 Agent 陣容

- **意圖**：「我一直在跟這麼多 agent 說話。」
- **主角**：session 數。
- **時長**：8s。
- **宇宙**：你的行星居中，每個 agent 一條軌道，軌道上的亮點＝session（數量多時改用密度）；模型用軌道的線型區分（實線、虛線）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.lineupLabel` | Z1 | 框架 | 120ms | 整頁 |
| session 數 | `agent.sessions` + `act2.lineupSessionsUnit` | Z2 左上，大字 | 主角；最直觀的「用量」 | 360ms，count-up | 整頁 |
| agent 名 | 每條軌道旁的 agent 名（字典） | 貼在軌道外緣 | 誰；位置綁軌道，不另做清單 | 軌道畫出時，`stagger.item` | 整頁 |
| 模型膠囊 | 前 3 個模型名（字典） | Z3 左 | 進階玩家會比較模型 | 主數字 +400ms | 整頁 |
| 打字數 | `agent.wordsTyped` + `act2.lineupWordsUnit` | Z3 右 | 「你」的投入，和 session 數互補 | 模型 +`stagger.item` | 整頁 |
| 資料期間 | `act2.lineupRange` | Z4 | 誠實：Claude Code 只保留 30 天，不能假裝是全年（PLAN） | 2400ms | 整頁 |
| 第 42 則訊息 | `act2.lineup42` | Z4，資料期間下方，40% 不透明 | 42 線索 | 5200ms | 整頁 |

- **跳過規則**：沒有 agent 資料跳過（改播 2.0）。人類訊息 < 42 時不顯示第 42 則。
- **分享框**：軌道圖 + 數字 + 資料期間。
- **無障礙**：announce `act2.lineupAnnounce`。
- **V1 追認（D-7）**：模型膠囊與打字數放在 Z2 主數字下方，不在 Z3 左右；Z3 讓給軌道與 agent 名。見 [`docs/verification/V1-report.md`](../verification/V1-report.md)。

### 2.2 你最常對 Agent 生氣的理由

- **意圖**：「對，我就是一直在說這句。」好笑而不羞辱。
- **主角**：最常說的不滿（引號大字）+ 百分比。
- **時長**：9s。
- **宇宙**：軌道染上一層粉紅雜訊（訊號），但調色盤仍是 Lavender；第二段時鏡頭俯角看整個行星，畫出 24 小時的鐘面環。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.angerLabel` | Z1 | 框架 | 120ms | 整頁 |
| 不滿引言 | `act2.angerQuote` 包 `act2.anger*`（理由代碼的代表句） | Z2 上半，大字 | 主角；用使用者自己會說的話，而不是分類名稱 | 360ms，逐字（`stagger.grapheme`） | 整頁 |
| 百分比 | `semantic.anger.top.pct` + `%` | 引言下方右側 | 量化主角 | 引言完成 +120ms，count-up | 整頁 |
| 24 小時環 | 各時段生氣次數，環上的點陣密度 | Z3，置中，直徑 60% 寬 | 讓人看到「深夜特別暴躁」，不需要文字解釋分布 | 3200ms，`pathLength` 繞一圈 | 整頁 |
| 高峰句 | `act2.angerPeak` | 環的正下方 | 唯一要點破的數字：倍數 | 環畫完 +200ms | 整頁 |
| 鬼打牆 | `act2.angerLoop` | Z4 | 最長一次的荒謬感 | 6000ms | 整頁 |

- **跳過規則**：語意分析關閉或不滿訊息 < 10 跳過。高峰倍數 < 1.5 時不顯示環與高峰句。鬼打牆 < 4 輪不顯示。
- **分享框**：引言 + 百分比 + 高峰句（環也保留）。
- **無障礙**：announce `act2.angerLabel` + 理由 + 百分比；接著 announce 高峰句。
- **V1 追認（D-5）**：24 小時環加上 0/6/12/18 刻度數字，讓人不必猜環從哪裡開始；只有數字，不加文案。見 [`docs/verification/V1-report.md`](../verification/V1-report.md)。

### 2.3 你和 Agent 們怎麼合作

- **意圖**：「原來我是監工型。」
- **主角**：最常見型態的百分比 + 名稱。
- **時長**：8s。
- **宇宙**：軌道分成 7 段弧，弧長＝各型態占比；最大的一段被打亮（焦點）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.collabLabel` | Z1 | 框架 | 120ms | 整頁 |
| 百分比 | `semantic.collab.top.pct` + `%` | Z2，最大字級 | 主角 | 360ms，count-up | 整頁 |
| 型態名 | `act2.collabTypeSuffix` 包 `act2.collab*` | 百分比右側 | 主角的名字 | 落定 +120ms | 整頁 |
| 一句話 | `act2.collab*Line` | 型態名下方 | 讓沒聽過這個分類的人秒懂 | 型態名 +200ms | 整頁 |
| 圖例 | 其餘 6 型的名稱（不寫百分比），貼在各自的弧旁 | 宇宙弧上 | 分布已經由弧長表達；標名就夠 | 2400ms，`stagger.item` | 整頁 |

- **跳過規則**：語意分析關閉或判讀的 session < 5 跳過。
- **分享框**：弧 + 主角百分比 + 型態名 + 一句話。
- **無障礙**：announce `act2.collabAnnounce` + 一句話。
- **V1 追認（D-8）**：型態名放在百分比下方，不在右側；手機寬度下右側放不下最大字級的百分比加型態名。見 [`docs/verification/V1-report.md`](../verification/V1-report.md)。

### 2.4 Mostly Harmless?

- **意圖**：「欸，我真的把 key 貼給它了。」笑著被提醒，最後給一個行動。
- **主角**：一張逐行印出的收據。
- **時長**：8s。
- **宇宙**：暗到 30%；收據從星系中心「印」出來。Signal Pink 只用在警示等級的印章（PLAN 允許 Leak 警示用粉紅）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標題 | `act2.leakLabel` | 收據抬頭（Z1） | 典故 + 問號：是不是真的無害？ | 120ms | 整頁 |
| 總數 | `leaks.total` + `act2.leakTotalUnit` | 收據上段，大字 | 主角的數字 | 360ms，count-up | 整頁 |
| 來源兩行 | `act2.leakPasted` / `act2.leakRead` + 數字 | 收據中段，左右對齊（收據格式） | 責任分配：你貼的 vs. 它翻到的，這是最有反省價值的區分 | 主數字 +120ms，逐行 `stagger.line` | 整頁 |
| 類型明細 | 每種密鑰類型（字典名）+ 數量 | 收據中段，逐行 | 收據的細項；具體才會想去輪換 | 來源 +`stagger.line` 逐行，最多 5 行 | 整頁 |
| 危險等級章 | `act2.leakLevel*` | 收據右下，蓋章 | 一眼看懂嚴重程度 | 3200ms，`scale.heroFrom`（不過衝） | 整頁 |
| 輪換連結 | `act2.leakRotateLink` | 收據最後一格（Z4） | PLAN：最後一格是輪換金鑰的連結，提醒要能行動 | 4000ms | 整頁 |

- **變體**：總數 0 時，總數換成 `act2.leakZero`，等級章固定 `act2.leakLevelHarmless`，不顯示來源與明細。只出現官方範例 key 時，加上 `act2.leakExampleOnly`，等級章為 Harmless。
- **跳過規則**：Leak 模組關閉時跳過。
- **分享框**：收據只保留總數、類型明細、等級章（**不含**來源兩行，避免公開「我親手貼了 key」）；選擇分享時另外提供 Leak 小卡（§K）。
- **無障礙**：announce `act2.leakAnnounce` + 等級。

### 2.5 你的 Agent 人格

- **意圖**：「我是 HDMI！」第二幕的高潮，身分型卡片（Duolingo 式），接到分享卡 B。
- **主角**：四字母類型代碼。
- **時長**：10s。
- **宇宙**：四條軌道依四軸的位置傾斜；類型揭曉時所有軌道的粒子同時亮一下。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.personaLabel` | Z1 | 和 B 卡同一句，story 與卡片互相認得 | 120ms | 整頁 |
| 類型代碼 | 四字母（資料） | Z2 上半，最大字級，Lavender | 主角；慶祝型揭曉 | 480ms，逐字母 `stagger.item`，每個字母 `scale.celebrateFrom` + `spring.celebrate` | 整頁 |
| 暱稱 | `act2.type{CODE}Name` | 代碼下方，大字 | 讓四個字母有意義、好記 | 代碼落定 +200ms | 整頁 |
| 一句話 | `act2.type{CODE}Line` | 暱稱下方 | 為什麼是這個暱稱 | 暱稱 +200ms | 整頁 |
| 四軸 ×4 | 左右兩端標 `act2.axis*`，中間的點表示位置；首字母以 Lavender 強調 | Z3 | 揭露組成，讓人看見自己離另一邊多近 | 2800ms 起，`stagger.item`，點從中央滑到位置 | 整頁 |
| 問卷對照（條件） | 只有 `selections.quizResult` 有值時才渲染：類型不同時 `act2.personaVsQuiz`，不同的字母用 Signal Pink 底線；完全相同時改用 `act2.personaSame` | Z4 | PLAN：最容易被截圖的反差，呼應「又為什麼相信？」；錯幾個字母由底線表達，不另外寫 | 5600ms | 整頁 |

- **跳過規則**：人類訊息 < 30 時跳過整頁。
- **條件元素**：2.5 播放時只讀 store 的 `selections` slice：`selections.quizResult` 有值才渲染「問卷對照」。沒有值時這個元素**不存在**：不渲染空殼、不保留空位、不顯示占位文字，Z4 就是空的。（真人 MBTI 自填已移除，全站沒有 MBTI 輸入處。）
- **分享框**：代碼、暱稱、一句話、四軸；條件元素有渲染時一併保留。
- **無障礙**：announce「{personaLabel}：{code}，{name}，{line}」；條件元素有渲染時，接著 announce 它們的文字。

### 2.6 你的宇宙雙胞胎

- **意圖**：「宇宙裡有個人跟我很像，還送了我一個指令。」
- **主角**：兩顆星之間的連線。
- **時長**：依狀態，見下表。
- **宇宙**：你的行星旁邊遠處出現另一顆星，兩者以 `pathLength` 連成星座線（VI：星座與連線代表社群）。

2.6 有四個狀態，由後端 `meta` 的功能旗標與 `selections` 裡的雙胞胎狀態決定：

| 狀態 | 條件 | 時長 | 畫面 |
| --- | --- | --- | --- |
| A 未加入 | 後端宣告此功能，且使用者還沒加入、也沒拒絕過 | 互動，等「加入」或「略過」 | 表 A：互動式 opt-in，含 18+ 勾選 |
| B 等待中 | 已加入，後端還沒配到人 | 5s | 表 B |
| C 已配對 | 已加入，後端回傳了配對 | 7s | 表 C |
| D 功能關閉 | 後端 `meta` 沒有宣告此功能（或後端連不上） | — | **整頁跳過**，不留空頁 |

另外，使用者在狀態 A 按過「略過」（記在 sessionStorage）、或沒有 agent 資料時，也整頁跳過。

計時（P2b，V1 X-4、X-10）：揭曉長度固定是 C 的 7s（`interactive.revealMs`）；B 在揭曉第 5s 自己結束（`advanceNow`，綁在 progress 上，暫停時一起停）。按「略過」立刻前進，不播揭曉；加入失敗（沒有 B 或 C 可顯示）也立刻前進。

表 A：未加入（互動式 opt-in）

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.twinLabel` | Z1 | 框架 | 120ms | 整頁 |
| 邀請句 | `optin.twinInvite` | Z2 | 說清楚這是什麼 | 360ms | 整頁 |
| 年齡勾選 | `optin.twinAdult` | Z3 | PLAN：只限 18 歲以上 | 600ms | 整頁 |
| 城市 | `optin.twinCityLabel`（Select） | Z3 | 配對只顯示城市 | 600ms | 整頁 |
| 加入／略過 | `optin.twinJoin`（未勾 18 歲或未選城市時停用）／`optin.decline` | Z4 | 兩個明確的出口 | 760ms | 整頁 |

按「加入」後上傳，依後端回應切到狀態 B 或 C（不重播整頁：標籤保留，其他元素整頁退場後換成 B 或 C 的元素）。按「略過」直接前進到下一張。

表 B：等待中

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.twinLabel` | Z1 | 框架 | 120ms | 整頁 |
| 孤星 | 宇宙中另一顆星的位置只有一個閃爍的空心圈，沒有連線 | Z2 | 主角；用圖表達「還沒找到」 | 360ms | 整頁 |
| 等待句 | `optin.twinWaiting` | Z3 | 告訴使用者之後回來看 | 600ms | 整頁 |

表 C：已配對

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.twinLabel` | Z1 | 框架 | 120ms | 整頁 |
| 連線 | 宇宙中的星座線 | Z2 | 主角；用圖表達「配對」 | 360ms，`pathLength` 900ms | 整頁 |
| 城市 | `act2.twinFrom` | 另一顆星旁 | 唯一能透露的身分資訊 | 連線完成 +120ms | 整頁 |
| 禮物 | `act2.twinGift` + 指令名（等寬字，字典內） | Z3 | 「他送你一個他愛用的指令」：讓配對有內容 | 城市 +400ms | 整頁 |

- **跳過規則**：狀態 D、使用者略過過、或沒有 agent 資料時整頁跳過。
- **分享框**：只有狀態 C：連線 + 城市 + 禮物指令。狀態 A、B 不顯示分享鈕（`shareable` 為 false）；在這一頁配對成功時，頁面把 C 的分享卡交給 player，分享鈕才出現。
- **無障礙**：狀態 A 的勾選與 Select 有可見 label；狀態 B announce `optin.twinWaiting`；狀態 C announce「{twinLabel}，{twinFrom}，{twinGift}：{command}」。

---

### 2.7 三個為什麼（原 3.1，第二幕）

- **意圖**：「我還在追問嗎？」溫和地照鏡子。
- **主角**：起司（洞＝你問過的「為什麼」）。
- **時長**：12s，分三段（`stagger.beat` 約 3.6s）。
- **宇宙**：第二幕的星空，調暗（亮度 40%），鏡頭上移讓你的星球落到起司下方；起司插畫浮在前景。黑洞留到 X3。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 起司 | 插畫（見 illustration-briefs）；洞的數量 = min(為什麼問句數, 42) | Z2，置中 | 主角；主題文案「起司越多，洞也越多」，洞越多越好 | 120ms 起司出現；第一段開始後洞一個一個打開（每個 40ms） | 整頁 |
| 問題總數 | `agent.questions` + `act3.whyQuestionsUnit` | Z1，中字級 | 三個數字的分母；也是 C 卡的主數字，先在這裡出現 | 240ms，count-up | 整頁 |
| 第一段 | `act3.whyKnow` / 百分比 + `act3.whyAskLabel` | Z3 | 主題文案第一問配第一個數字 | 1200ms | 4800ms `duration.exit` |
| 第二段 | `act3.whyTrust` / 次數 + `act3.timesUnit` + `act3.whyDoubtLabel` | Z3 同位置 | 第二問；你懷疑過 agent 幾次 | 4800ms | 8400ms `duration.exit` |
| 第三段 | `act3.whyChoose` / 次數 + `act3.timesUnit` + `act3.whyOverrideLabel` | Z3 同位置 | 第三問；你做過幾次自己的決定 | 8400ms | 整頁 |
| 三數並列 | 三個數字與標籤縮小並排（C 卡的排法） | Z4 | 最後一幀就是 C 卡的中段，讓分享框完整 | 10800ms | 整頁 |

- **跳過規則**：沒有 agent 資料跳過（和 2.1–2.6 一起，見 `AGENT_ACT`）。語意關閉時，三個數字改用詞庫統計（B3）；某一個數字為 0 也照樣顯示（0 本身就是答案）。
- **分享框**：最後一幀：起司 + 問題總數 + 三數並列。
- **無障礙**：announce `act3.whyAnnounce`（一次播完，不分段）。

### 2.8 Agent 給你的評語（原 3.2，第二幕）

- **意圖**：「換它評我了。」一整年都是你在評它的答案。
- **主角**：三句評語卡（三選一）。
- **時長**：互動（等選擇），選完揭曉 4s。
- **宇宙**：第二幕的星空全亮，軌道帶 Signal Pink（換它評你了）；沒有黑洞，黑洞留到 X3。M9 同一頁，星空稍暗。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 答案數 | `act3.verdictAnswers`（`{count}` = agent 回覆數，沒有時用 commit 數；M9 用 `memory.verdictLead`） | 畫面正中（Z2 中心），獨佔 | PLAN 的鋪陳：你拿了這麼多答案 | 120ms | 2400ms `duration.exit` |
| 鋪陳 | `act3.verdictListen`（「換它來評價一下你了。」；不再說「最後」，後面還有網頁版 AI） | 先在畫面正中同位置；3600ms 起 640ms `ease.move` 上移到 Z1（底緣貼 Z1 底緣） | 換它說話的轉場句；讓出空間給評語 | 2400ms | 選擇後 |
| 來源 | `act3.verdictFrom`（meta 的 agent 名） | Z2 上緣，Signal Pink 小字 | 說清楚是誰評的；也是 C 卡的標題 | 4100ms | 整頁 |
| 評語 ×3 | `act3.verdictQuote` 包 `semantic.verdicts[i]`（跳脫後顯示） | Z2–Z3，三張可點的卡，垂直排列 | 主角；三選一，選擇權在使用者（PLAN） | 4300ms 起，`stagger.line`，卡片上浮進場、字逐字 | 未選的 `duration.exit`；選中的移到中央 |
| 指示 | `act3.verdictPick` | Z4 | 唯一的互動提示 | 5500ms | 選擇後 |

- **選擇後**：選中的評語以 `spring.calm` 移到 Z2 中央放大（不過衝；評語不是慶祝），400ms 後開始 4s 揭曉，進度條恢復。
- **計時（P2b，V1 X-6）**：主階段長 5980ms（`interactive.introMs` = 指示的 5500ms + `duration.enter`，讓指示完整進場），表上的 120 / 2400 / 3600（上移）/ 4100 / 4300 / 5500 照原樣播；答案數在畫面正中約 2.3s，鋪陳句獨佔正中約 1.2s 再上移，卡片在上移結束後才進場。減少動態時不移動：兩句都直接在 Z1 淡入淡出。揭曉維持引擎預設 4.4s。選定後分享卡換成選中的那句。
- **跳過規則**：沒有 agent 資料、或語意關閉（沒有評語）時跳過。網頁版 AI 的評語不再補位到這頁，改在 M9 自己播。三句裡若有被 finalize 拒收的，剩幾句就顯示幾句；0 句則跳過。兩邊都沒有評語時，C 卡改放 3.3 寫下的問題。
- **分享框**：來源 + 選中的評語；這就是 C 卡的下半部。
- **無障礙**：評語是 `radiogroup`；announce `act3.verdictFrom`，然後逐句 announce 評語。
- **V1 追認（D-9）**：三張評語卡改成水平 snap 捲動、左右翻看（依 C4 spec），不是垂直排列。見 [`docs/verification/V1-report.md`](../verification/V1-report.md)。

### M 記憶版（網頁版 AI 憑記憶回顧你）

- **意圖**：「ChatGPT 記得我問過最蠢的問題！」不是統計，是它記得的故事。
- **為什麼另外一組**：AI 憑記憶回答，數字（聊了幾次、幾點最常來）不可靠，做成統計圖會假裝精確。這一組每頁只放一件它記得的事，用它自己的話。
- **共用版型**：Z1 kicker（帶 AI 名字）；Z2 主角（引號裡的原話，或大字）；Z3 它的評語，以 `memory.aiSays`（「{ai}：…」）呈現。所有內容是 AI 寫的不可信文字：截到上限、去掉控制與 bidi 字元，只以文字節點渲染。
- **宇宙**：沿用第二幕（你的星球在中央）；沒有 git 也沒有 agent 資料時給一片安靜的粒子（420 顆），不讓星球孤零零。
- **順序**：接在 2.8（Agent 的評語）之後；只有記憶資料時第二幕只有這一組（X2 換幕卡照常）。以它自己的評語（M9）收尾，M10 接第三幕。
- **時長**：依它寫的字數，8s 起（各頁上限見 `07-memory/model.ts`）。

| # | 頁面 | kicker | 跳過 |
| --- | --- | --- | --- |
| M1 | 它記憶裡的你 | `memory.portraitKicker` | 沒寫 portrait |
| M2 | 你最常拿來煩它的事 | `memory.topicsKicker` | topics 為空 |
| M3 | 出沒時段與開場白 | `memory.ritualKicker`（只有開場白時 `memory.ritualCatchphraseOnlyKicker`） | 沒寫 ritual |
| M4 | 它印象最深的兩次 | `memory.momentsKicker` | 兩件都沒寫 |
| M5 | 它看到的另一面 | `memory.blindspotKicker` | 沒寫 blindspot |
| M6 | 這一年你變了哪裡 | `memory.arcKicker` | 沒寫 arc |
| M7 | 如果 AI 們有一個關於你的群組 | `memory.chatKicker` | 少於兩則訊息 |
| M8 | 它覺得你是 | `memory.personaKicker` | 沒寫或代碼不合法 |
| M9 | 它給你的評語 | `act3.verdictFrom`（AI 名字） | 沒寫 verdicts，或清理後 0 句 |
| M10 | 最後它想對你說／還沒問出口的問題 | `memory.closingKicker`（只有問題時 `memory.closingUnaskedOnlyKicker`） | 沒寫 closing |

- **M8 用詞**：四軸是我們定義的，不是現成的標準，所以不說它「猜」你是哪一型，只說「{ai} 覺得你是」。
- **M9 評語**：和 2.8 同一個頁面（`06b-verdict`），只換來源：鋪陳第一句改為 `memory.verdictLead`（記憶沒有可信的次數，不報答案數），其餘沿用 `act3.verdict*`。選中的那句存在 `selections.memoryVerdictIndex`，印在 Chat 真心話卡，和 2.8 的選擇各自獨立。評語上限 40 字（和 agent 評語、README 卡相同；prompt 也要求 40 字內）。
- **分享框**：kicker、主角、Z3；M7 只放前四則訊息；M9 為來源 + 選中的評語。
- **無障礙**：每頁 announce 對應 `memory.*Announce`；M7 依序讀出每則訊息（`memory.chatLine`）；M9 同 2.8。

## X3 換幕卡 QUESTION

- **意圖**：從「答案」轉向「問題」。這是主題文案的論點，所以這張比另外兩張多一句。
- **主角**：`act3.actKeyword`。
- **時長**：3.2s（`duration.actCardLong`，G1 核准）。時間軸見 motion-grammar §8。
- **宇宙**：`duration.actScene`：調色盤轉 Signal Pink；鏡頭從行星轉向星系中心，黑洞第一次出現。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 關鍵字 | `act3.actKeyword` | Z2 上半，Signal Pink | 同 X1 | 0ms，hero | 2980ms，`duration.exit` |
| 幕名 | `act3.actName` | 關鍵字下方 | 全篇唯一一次說「問題」 | 120ms | 2980ms |
| 轉折句 | `act3.actTurnA` + `act3.actTurnB`，中間以「……」連接 | Z3 | PLAN 指定的第三幕轉折；不加任何自己的話 | 900ms，逐行（`stagger.line`）；1400–2980ms 停留給人讀完 | 2980ms |

- **跳過規則**：不跳過。
- **黑洞**：2.7、2.8、M9 都留在第二幕的星空（沒有黑洞），黑洞仍在這張換幕卡第一次出現。
- **無障礙**：announce `act3.actName` + 轉折句。

## 第三幕 問題（QUESTION，Signal Pink）

第三幕只有 3.3、3.4。原本的 3.1、3.2 移到第二幕 agent 部分的結尾，改編為 2.7、2.8（見第二幕；時間軸常數仍叫 T31、T32）。

### 3.3 那麼，就由你帶著問題來吧

- **意圖**：「我要帶什麼問題去？」從線上回顧接到實體年會。
- **主角**：主題句 `act3.bringQuestion`。
- **時長**：互動（送出或略過）。
- **宇宙**：黑洞居中，問題輸入時每打一個字，就有一顆粒子被吸進黑洞（你的問題進入宇宙）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 主題句 | `act3.bringQuestion` | Z1，大字，Signal Pink | 主角；PLAN 指定的結尾行動呼籲 | 120ms，逐字 | 整頁 |
| 輸入框 | placeholder `act3.questionPlaceholder`；上限 80 字 | Z2 | 讓「帶著問題來」從口號變成動作 | 900ms | 整頁 |
| 開頭提示 ×3 | `act3.starterWhy`、`act3.starterWhatIf`、`act3.starterShould`（點了插入輸入框） | 輸入框下方，膠囊 | 降低寫第一個字的門檻（PLAN 第 13 題的做法） | 1100ms，`stagger.item` | 開始輸入後 `duration.exitFast` |
| 上牆勾選 | `act3.wallOptIn`；勾選時展開 `optin.wallReviewed` | 輸入框正下方 | 問題牆把線上接回實體；勾選前先說明上傳什麼 | 有輸入時 `duration.ui`，接手開頭提示的位置 | — |
| 送出問題 | `optin.wallSend`，旁邊是 `optin.wallReviewed`；送出後換成 `optin.wallQueued`，失敗時換成伺服器的說明或 `optin.wallFailed` | 上牆勾選下方，靠右 | 勾了上牆就看得到怎麼送出，不必猜「拿卡」會一起送 | 勾選時 | 送出後消失 |
| 日期場地 | `cards.footerDateFull` + `cards.footerVenue` | Z3 | 答案已經給完，現在告訴他在哪裡見 | 1400ms | 整頁 |
| 主行動 | 1/15 23:59（台北）前：`act3.ctaSubmit` + `act3.ctaSubmitDeadline`；之後：`act3.ctaTicket`。Signal Pink 實心 | Z4，滿寬 | 唯一導向 SITCON 的主要按鈕；依日期自動切換（PLAN） | 1600ms | 整頁 |
| 拿卡 | `act3.ctaCards` | 主行動下方，描邊按鈕 | 播完後去卡片頁的入口；勾了上牆但還沒按送出時，同時送出問題 | 1700ms | morph 到卡片頁 |
| 送出回饋 | `optin.wallSent`（Toast，只在勾了上牆並送出後；app 層，前進到片尾後仍在） | 底部 | 確認問題已送出，並把「3/13 現場見」再說一次 | 送出時 `duration.ui` | 2s 後 `duration.exitFast` |
| 略過 | `act3.questionSkip` | 輸入框右上，文字按鈕 | 不想寫也能走 | 1100ms | 整頁 |

- **跳過規則**：不跳過。
- **計時（P2b，V1 X-5）**：按「拿卡」或「略過」後沒有揭曉可看，直接前進到片尾（`advanceNow`）。按「送出問題」會送出並留在本頁。勾了上牆但還沒送出就按「拿卡」時先送出：送出中兩個按鈕都停用，按下的那個以 `progressBar` 的呼吸節奏明暗閃動（reduced motion 固定 75%），表示正在處理；送出成功才前進。送出回饋改用 app 層的 Toast，前進後仍在片尾上停留 `timing.toast`；送出失敗則停在本頁顯示錯誤，讓使用者重試或取消勾選。
- **分享框**：主題句 + 使用者的問題（有寫時）+ 日期場地；沒寫問題時只有主題句與日期場地。
- **無障礙**：announce `act3.bringQuestion`；輸入框有可見 label（placeholder 不當 label，label 是 `act3.questionPlaceholder` 的視覺隱藏版）。

### 3.4 片尾

- **意圖**：「So long…」收尾的微笑，給仔細的人一個彩蛋。
- **主角**：`act3.credits`。
- **時長**：8s；觸發彩蛋時暫停計時，彩蛋播完 3s 後繼續。
- **宇宙**：鏡頭慢慢拉遠回到 F1 的遠景，整個星系現在是全亮的（對照首頁的暗）。某條軌道上浮著小小的「42」。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 片尾句 | `act3.credits` | Z2 中央 | 主角；《銀河便車指南》的告別，換成 commits | 360ms，逐詞（換行只在詞與詞之間，V1 X-2） | 整頁 |
| 42 | `act3.creditsClue`，小字，50% 不透明，44px 觸控區 | 宇宙中某條軌道上（Z3 右側） | 線索；PLAN 的「連點 42 十三下」 | 1200ms | 整頁 |
| 連點回饋 | 每點一下，42 周圍一顆粒子亮起；不顯示次數 | 42 周圍 | 讓人知道有反應，但不洩漏要點幾下 | 點擊時 `duration.press` | — |
| 彩蛋 1 | `act3.eggMultiply` + `act3.eggMultiplyNote` | Z2，取代片尾句 | 初版文案的算式（PLAN） | 第 13 下後 0ms | 2400ms |
| 彩蛋 2 | `act3.eggAdd` | 同位置 | 6 + 7 = 13 | 2400ms | 4200ms |
| 彩蛋 3 | `act3.eggDate` | 同位置，Signal Pink | 定格在 3 月 13 日 | 4200ms | 整頁 |

- **跳過規則**：不跳過。
- **分享框**：片尾句（彩蛋觸發過則改為彩蛋 3 + 算式）。
- **無障礙**：announce `act3.credits`；彩蛋觸發時依序 announce 三行。42 的按鈕有 `aria-label` = `act3.creditsClue`。

---

## K. 卡片頁

- **意圖**：「這三張就是我，我要貼出去。」
- **主角**：C 卡（主卡，campaign 主角）。
- **宇宙**：從 3.4 以 `duration.morph` 收成卡片的背景：同一個宇宙變成三張卡各自的主體（A 地平線、B 軌道、C 黑洞）。這是 View Transitions 唯一使用的地方（PLAN-impl §2.3）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 卡片輪播 | C、Chat、B、A（依序，有哪張放哪張；問卷版只有 B、C），可左右滑；4:5 時同樣 | 畫面中央，卡片佔 80% 寬 | 主角；收藏卡的心智模型；C 放第一張因為它導向 SITCON；Chat 緊接在後，因為兩張都是評語 | morph | — |
| 頁碼點 | 3 個點 | 輪播下方 | 知道還有幾張，不寫字 | 跟隨 | — |
| 分享 | `cards.share` | 底部左，主要按鈕 | 在 click handler 裡同步呼叫 `navigator.share({files})` | 600ms | — |
| 下載 | `cards.download`；iOS 是 `cards.saveToPhotos`，開啟分享選單（「儲存影像」），不支援時顯示圖片供長按 | 底部右 | 不支援 share 時的主要出口；iOS 的下載只會進「檔案」，進不了相簿 | 600ms | — |
| 存圖提示 | `cards.savedHint` | 只在兩者都不支援時，按鈕位置 | iOS 舊版的最後手段 | — | — |
| 比例切換 | `cards.formatStory` / `cards.formatPost` | 輪播上方，segmented | IG 限動與貼文兩種格式 | 400ms | — |
| README 勾選 | `optin.readmeToggle`；展開後 `optin.uploads` 包 `optin.readmeFields`、`optin.readmeVerdict`、`optin.keepUntilDelete`；確認鈕 `optin.agree`／`optin.decline`；完成後 `optin.readmeCopy`、`optin.readmeShortLink`、`optin.deleteLinkLabel` + `optin.deleteLinkHint` | 卡片下方，Collapsible，預設收合 | 長期曝光（PLAN）；預設收合，不打擾只想分享的人 | 800ms | — |
| Leak 小卡入口 | 第四張卡片（有 Leak 資料且總數 > 0 時） | 輪播最後 | 可選的小卡，不放進三張主卡 | 同輪播 | — |
| 社群入口 | `cards.toGroups` → `/groups` | 頁尾文字連結 | 跨社群擴散的槓桿；放最後不搶主卡 | 1000ms | — |
| 重看 | `cards.replay` | 頁尾 | 回到 P0 | 1000ms | — |

- **無障礙**：每張卡的 `alt` 用 `cards.cardAAlt`／`cards.cardBAlt`／`cards.cardCAlt`；輪播可用鍵盤 ←→。

### K-A 程式人格卡（Orbit Blue；依 CONCEPT.jpg A）

| 元素 | 內容 | 位置（1080×1920） | 為什麼 |
| --- | --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagA` | `brand` | 共用框 |
| kicker | `cards.aKicker` | Z1 | 定義主角 |
| 名人名 | 名人資料 | Z1–Z2，最大字級 | 主角：「我最像莫札特」比任何數字都好轉發 |
| 領域與年代 | 名人資料 | 名字下方 | 讓不認識的人知道他是誰 |
| 相似度 | 百分比 + `cards.aSimilarity`，Celestial Blue | Z2 | 可比較的數字 |
| 理由 ×2 | `act1.reason*` | Z2 下半，項目符號 | 有理由才可信 |
| 三數字 | commits（`cards.aCommits`）、最大語言 %（`cards.aTopLanguage`）、午夜後比例（`cards.aAfterMidnight`） | Z3 | 你的數據，讓卡片不只是名人 |
| 感情狀態 | `cards.aRelation` + `act1.relation*`，描邊膠囊 | Z3 下緣 | 第二個梗，多一個留言話題 |
| 免責 | `cards.aDisclaimer` | Z4，極小 | PLAN：註明非本人觀點、非背書 |
| 底框 | `cards.footerDate`、`cards.footerInvite`、`cards.url`、`cards.hashtag` | `foot` | 共用框 |
| 主體 | 星球地平線（宇宙離屏渲染） | 下 1/3 | VI 指定 A 卡主體 |

### K-B Agent 人格卡（Lavender；依 CONCEPT.jpg B）

沒有 agent 資料、但網頁版 AI 寫了人格（M8）時，B 卡改用它的看法：標籤 `cards.tagBMemory`、kicker `cards.bKickerMemory`（「{ai} 覺得我是」，不用「猜」）、四軸用它給的 0–100 分數（沒給就整段省略），主力／生氣／合作三行省略，底部 `cards.bMemoryNote` 取代資料期間。README 卡只收 agent 資料算出的人格，不收這個版本。

| 元素 | 內容 | 位置 | 為什麼 |
| --- | --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagB`（問卷版加 `cards.quizEdition`） | `brand` | 共用框；問卷版要誠實標示 |
| kicker | `cards.bKicker` | Z1 | 定義 |
| 類型代碼 | 四字母，最大字級 | Z2 上 | 主角，Duolingo 式身分 |
| 暱稱 + 一句話 | `act2.type{CODE}Name`、`act2.type{CODE}Line` | 代碼下方 | 意義 |
| 四軸 | `act2.axis*` + 點 | Z3 上 | 組成 |
| 最常生氣 | `cards.bAnger` | Z3 | 最好笑的一行；問卷版沒有，整行省略 |
| 最常合作 | `cards.bCollab` | Z3 | 同上 |
| 資料期間 | `cards.bRange` | Z4 | 誠實標出資料期間 |
| 底框 | 同 A | `foot` | 共用框 |
| 主體 | 環繞星球的軌道 | 右側 | VI 指定 B 卡主體 |

### K-C Agent 評語卡（Signal Pink，主卡；依 CONCEPT.jpg C）

| 元素 | 內容 | 位置 | 為什麼 |
| --- | --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagC`（沒有評語時 `cards.tagQuestion`） | `brand` | 共用框 |
| kicker | `cards.cKicker`；沒有 agent 時 `cards.cAnswersKicker` | Z1 | 定義主數字 |
| 主數字 | 問題數（黑洞中央）+ `cards.cQuestionsUnit`；沒有 agent 時 commit 數 + `cards.cAnswersUnit` | Z2，黑洞內 | 主角；黑洞＝尚未解答的問題（VI） |
| 三個為什麼 | 三數字 + `act3.whyAskLabel`、`act3.whyDoubtLabel`、`act3.whyOverrideLabel`；第一個數字 Signal Pink | Z3 上 | 主題文案的三問；沒有 agent 時省略整列 |
| 評語標題 | `cards.cFrom`；沒有評語時 `cards.cOwnQuestion` | Z3 | 說清楚是誰說的 |
| 評語 | 選中的評語（或使用者的問題），粗體大字 | Z3 | 最好回的內容（PLAN） |
| 行動呼籲 | `cards.cInvite`，Signal Pink | Z3 下緣 | PLAN 指定 |
| 日期場地 | `cards.footerDateFull`、`cards.footerVenue` | `foot` 左 | C 卡要放完整場地，因為它導向投稿／索票 |
| 網址、hashtag、QR | `cards.url`、`cards.hashtag`、QR（帶 `utm_content=card-c`） | `foot` 右 | 每張卡都有 QR，各帶自己的 `utm_content` |
| 主體 | 黑洞漩渦 | Z2 | VI 指定 C 卡主體 |

- **只有網頁版 AI 記憶時**：沒有 agent 評語，C 卡以範例鎖住（同其他需要 agent 的卡）；不再另外出「我想帶來的問題」C 卡，因為 Chat 卡已經是這個人的評語卡。

### K-C Chat 真心話卡（Signal Pink；與 C 同版型）

| 元素 | 內容 | 位置 | 為什麼 |
| --- | --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagChat` | `brand` | 共用框 |
| 評語標題 | `cards.cFrom`（署名網頁版 AI 的名字） | Z3 | 說清楚是誰說的 |
| 評語 | M9 選中的那句（`selections.memoryVerdictIndex`，沒選時第一句），粗體大字 | Z3 | 同 C |
| 來源註記 | `cards.cChatNote`（「憑 {ai} 的聊天記憶，不是統計」），取代 C 的數字列 | Z3 下緣 | 記憶裡沒有可信的數字，不放統計，也不放三個為什麼 |
| 底框 | 同 C；QR 帶 `utm_content=card-chat` | `foot` | 共用框 |

### K-L Leak 小卡（可選）

| 元素 | 內容 | 為什麼 |
| --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagLeak` | 共用框 |
| 句子 | `cards.leakCardLine`，`{list}` 由 `cards.leakCardItem` 以頓號串起，最多 3 種 | PLAN 的範例句；只有類型與數量 |
| 等級章 | `act2.leakLevel*` | 一眼看懂 |
| 底框 | 同 A | 共用框 |

### K-G 社群卡（`/groups` 產生；滿 10 人）

| 元素 | 內容 | 為什麼 |
| --- | --- | --- |
| 品牌列、標籤 | `cards.brand`、`cards.tagGroup` | 共用框 |
| 群組名 | `cards.groupKicker` | 主角：每個群組都想貼自己那張 |
| 人數 | `cards.groupMembers` | 規模 |
| 類型分布 | 16 型中出現過的類型，星點大小＝人數 | 「我們社團都是 HDMI」 |
| 總 commit | 數字 + `cards.groupCommits` | 集體的答案 |
| 最常問 | `cards.groupTopQuestion` | 集體的問題 |
| 底框 | 同 A | 共用框 |

### K-R README 卡（495×195 SVG，伺服器產生）

類型代碼、名人名、（勾選時）評語、`cards.readmeEvent`。版面由 B6a 依此清單做，不加其他元素。

---

## Q. 心理測驗（`/quiz`）

宇宙：鏡頭在星系外（使用者沒有資料，所以粒子不點亮）；每答一題，四條軌道中對應的一條往選擇的方向傾斜一點，結果揭曉時成形。調色盤 Lavender。

### Q0 開場

- **意圖**：「42 題？……好吧。」用一個玩笑開場。
- **主角**：`quiz.introCount`。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 題數 | `quiz.introCount` | Z2，大字 | 主角；PLAN 的「謊稱 42 題」 | 120ms | 整頁 |
| 標題 | `quiz.introTitle` | Z1 | 說明這是什麼測驗 | 0ms | 整頁 |
| 開始 | `quiz.introStart` | Z4 | 唯一行動 | 400ms | 整頁 |

### Q1–Q12 題目頁（共用版型）

- **意圖**：「這題就是我。」每題都是一個熟悉的情境。
- **主角**：四個選項。
- **時長**：互動；選完 400ms 自動下一題。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 進度 | `quiz.progress`：Q1 顯示 `1 / 42`；Q2 起改成 `{index} / 13` | Z1 上緣 | 玩笑的載體 | 0ms | — |
| 玩笑註 | `quiz.jokeNote` | 進度旁，小字 | PLAN：答完第一題後揭穿 | 只在 Q2 出現，Q3 起消失 | `duration.exit` |
| 情境 | `quiz.q{NN}`（`quiz.q01`–`quiz.q12`） | Z1–Z2 | 題目 | 120ms | `duration.exit`，往左 |
| 選項 ×4 | `quiz.q{NN}{x}`（`quiz.q01a`–`quiz.q12d`），順序每次隨機 | Z2–Z3，垂直清單，每個 ≥ 44px | 主角 | 240ms 起，`stagger.item` | 選中的 `scale.press` 後整頁 |
| 上一題 | 圖示按鈕 | Z4 左 | 允許改答案 | 400ms | — |

選項字母對應（B3 計分用）：每題 a、b 屬於前一個字母，c、d 屬於後一個字母。Q1–3：H／L；Q4–6：D／A；Q7–9：M／F；Q10–12：J／I。

### Q13 最後一題

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 進度 | `quiz.progress`（13 / 13） | Z1 上緣 | — | 0ms | — |
| 題目 | `quiz.q13` | Z1–Z2 | 不計分；把測驗接回主題 | 120ms | 整頁 |
| 輸入框 | placeholder `act3.questionPlaceholder` | Z2 | 寫下問題 | 360ms | 整頁 |
| 開頭提示 ×3 | `act3.starter*` | 輸入框下方 | 同 3.3 | 480ms | 開始輸入後收起 |
| 上牆勾選 | `act3.wallOptIn` 與其說明（同 3.3） | 輸入框下方 | PLAN：問卷版的問題也能上牆 | 有輸入時 | — |
| 送出 | `quiz.submit` | Z4 | 進結果頁 | 480ms | 整頁 |
| 跳過 | `quiz.q13Skip` | Z4 左，文字按鈕 | 不想寫也能看結果 | 480ms | 整頁 |

### Q14 結果頁

- **意圖**：「我是 LAFJ 許願池，哈。」
- **主角**：類型代碼（慶祝型揭曉）。
- **宇宙**：四條軌道成形並亮起。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 標籤 | `act2.personaLabel` + `cards.quizEdition` | Z1 | 和 2.5 同一句；誠實標示問卷版 | 120ms | — |
| 類型代碼 | 四字母 | Z2 | 主角 | 480ms，同 2.5 | — |
| 暱稱 + 一句話 | `act2.type{CODE}Name`、`act2.type{CODE}Line` | 代碼下方 | 同 2.5 | +200ms | — |
| 四軸 | 同 2.5（問卷版每軸只有 4 個位置：3:0、2:1、1:2、0:3） | Z3 | 同 2.5 | 2000ms | — |
| 拿卡 | `quiz.resultToCards` | Z4，主要按鈕 | 問卷版的 B 卡與 C 卡（C 卡放第 13 題的問題） | 2800ms | — |
| 對照入口 | `quiz.resultHasData` → `/start` | 拿卡下方 | PLAN：先測驗再貼字串，2.5 會出現對照 | 2900ms | — |
| 重測 | `quiz.resultRetake` | 頁尾文字按鈕 | — | 2900ms | — |

- **無障礙**：announce「{code}，{name}，{line}」。

---

## O. 其他頁面

### O1 問題牆投影 `/wall`（1920×1080）

- **意圖**：會場上的每個人都看見：大家帶來了什麼問題。
- **主角**：最新一則問題。
- **規則**：畫面上只有問題本身和 SITCON 標誌，不放其他文字（C7 規格）。

| 元素 | 內容 | 位置 | 為什麼在這裡 | 進場 | 退場 |
| --- | --- | --- | --- | --- | --- |
| 宇宙 | 第三幕調色盤，黑洞居中，全螢幕 | 背景 | 和線上的第三幕同一個畫面，接回體驗 | — | — |
| 最新問題 | 使用者文字（跳脫、80 字上限），粗體大字 | 中央，寬 60% | 主角 | 粒子從黑洞飛出聚合成字（1600ms，`ease.move`），聚合完成後文字 crossfade 取代粒子 | 10s 後縮小並漂往邊緣 |
| 舊問題 | 最近 12 則，小字 | 漂浮在黑洞周圍的軌道上 | 讓牆有密度 | 由最新問題縮小而來 | 超過 12 則時最舊的淡出（`duration.exit`） |
| SITCON 標誌 | LOGO SVG | 右下角 | 唯一的品牌元素 | — | — |

- 防燒屏：整個畫面每 60s 以 `ease.move` 位移 ±8px。
- 斷線時不顯示任何錯誤文字，保持最後畫面，自動重連。
- 無障礙：投影頁不需要 announce。

### O2 `/settings`

- **意圖**：「我知道現在連的是哪個後端，也能安全地換。」
- **主角**：目前的後端與狀態。
- 入口只在隱私頁頁尾（C1）。

| 元素 | 內容 | 位置 | 為什麼在這裡 |
| --- | --- | --- | --- |
| 標題 | `flow.settingsTitle` | 頂部 | 頁面目的 |
| 目前後端 | `flow.settingsCurrent` + host | 標題下 | 主角 |
| 狀態 | `flow.settingsOnline`／`flow.settingsOffline`（打 `/v1/meta`） | host 旁 | 連不上時明說核心體驗照常 |
| 自訂欄 | `flow.settingsCustom` + 輸入框 + `flow.settingsApply` | 中段 | 自架後端的人 |
| 還原 | `flow.settingsReset` | 自訂欄下方 | 回到預設的出口 |
| 確認 Dialog | `flow.settingsConfirmTitle`、`flow.settingsConfirmBody`、`flow.settingsConfirm`、`flow.cancel` | Dialog | 不在白名單的後端要確認 host，並說明不能登入 GitHub |

- 動態：Dialog 進場 `duration.ui` + `spring.calm`，退場 `duration.exitFast`。
- 無障礙：狀態為 `role="status"`。

### O3 `/me` 我的上傳

- **意圖**：「我上傳過什麼，都能一鍵刪掉。」
- **主角**：上傳清單。

| 元素 | 內容 | 位置 | 為什麼在這裡 |
| --- | --- | --- | --- |
| 標題 | `optin.meTitle` | 頂部 | 頁面目的 |
| 清單 | 每列：`optin.kind*` + 保存期限（`optin.keepUntilEvent` 或 `optin.keepUntilDelete`）+ `optin.meDelete` | 主體 | 主角；每一項都能刪（PLAN） |
| 空狀態 | `optin.meEmpty` | 主體 | 沒上傳時明說 |
| 刪除確認 | `optin.meDeleteConfirm` + `optin.meDelete` / `flow.cancel`（AlertDialog） | Dialog | 不可逆的動作要確認 |
| 結果 | `optin.meDeleted`／`optin.meDeleteFailed`（Toast） | 底部 | 明確的回饋（C6b） |
| 其他裝置 | `optin.meOtherDevice` + `optin.meGithubDelete` | 頁尾 | sessionStorage 只記得這次的上傳；換裝置時用 GitHub 證明身分 |

- 打開 `#del=` 連結時，直接進入該項的刪除確認。

### O4 隱私 sheet（首頁上，不是 route）

- **意圖**：「看完就懂，不像法律文件。」
- **主角**：十條承諾。

| 元素 | 內容 | 位置 | 為什麼在這裡 |
| --- | --- | --- | --- |
| 標題 | `optin.privacyTitle` | 頂部 | 用一句問句的語氣代替「隱私權政策」 |
| 引言 | `optin.privacyIntro` | 標題下 | 交代誰、為什麼、可檢查 |
| 承諾 ×10 | `optin.p*Title`（粗體）+ `optin.p*Body` | 主體，單欄 | 主角；PLAN 的草稿逐條 |
| 頁尾 | `optin.privacyMyUploads` → `/me`、`optin.privacySettings` → `/settings` | 頁尾 | /settings 的唯一入口（C1）；刪除入口 |

- 宇宙：靜止的遠景，亮度 30%，不干擾閱讀。
- 不載入 GTM 的頁面：`/auth`、`/settings`、`/me`（PLAN-impl §2.5）。

### O5 `/groups` 社群卡

- **意圖**：「揪我們社團一起。」

| 元素 | 內容 | 位置 | 為什麼在這裡 |
| --- | --- | --- | --- |
| 標題 | `optin.groupsTitle` | 頂部 | 頁面目的 |
| 說明 | `optin.groupsWhy` | 標題下 | 唯一的規則：10 人門檻 |
| 加入 | `optin.groupCodeLabel` 輸入 + `optin.groupJoin`；錯誤 `optin.groupNotFound` | 主體上段 | 拿到代碼的人最常見的動作 |
| 建立 | `optin.groupCreate`，展開 `optin.groupNameLabel` | 主體下段 | 發起人 |
| 登入要求 | `optin.groupNeedLogin` | 建立與加入按鈕上方 | 說明為什麼要登入（去重） |
| 上傳說明 | `optin.uploads` 包 `optin.groupFields`、`optin.keepUntilEvent` | 按鈕上方 | 勾選前先知道 |
| 進度 | `optin.groupProgress`，10 格星點逐一點亮 | 已加入時，主體 | 用星點表達還差幾人 |
| 分享代碼 | `optin.groupShareCode` | 進度下方 | 擴散 |
| 社群卡 | K-G | 滿 10 人時取代進度 | 成果 |

- **V1 追認（D-14）**：還沒有年度回顧資料（或社群卡功能關閉）時，加入與建立之上多一個「拆開我的 2026」連結回首頁，給還沒拆過的人一個入口。見 [`docs/verification/V1-report.md`](../verification/V1-report.md)。

### O6 `/admin/questions`（工作人員）

| 元素 | 內容 | 為什麼 |
| --- | --- | --- |
| token 欄 | `optin.adminTokenLabel` + `optin.adminEnter` | token 只存在記憶體 |
| 待審數 | `optin.adminPending` | 工作量 |
| 問題卡 | 一次一則，使用者文字（跳脫） | 快速審核 |
| 按鈕 | `optin.adminApprove`、`optin.adminReject` | 鍵盤 A／R |
| 空狀態 | `optin.adminEmpty` | — |

---

## E. 42 彩蛋位置清單

42 是線索不是主角：沒有一處把 42 印成大字，也沒有一處解釋 42。

| # | 彩蛋 | 位置 | 呈現 |
| --- | --- | --- | --- |
| 1 | 第 42 個 commit | 1.2 的 Z4 | `act1.year42`，40% 不透明小字 |
| 2 | 第 42 則訊息 | 2.1 的 Z4 | `act2.lineup42`，40% 不透明小字 |
| 3 | SC42 字串開頭 | F4 貼上時、F5 原始內容的第一行 | 貼上時 `SC42` 化成粒子；原始內容裡 `42` 微亮 |
| 4 | 042° 座標 | 每頁宇宙某條軌道旁、每張分享卡角落 | `cards.coordinate`，renderer 依種子決定是哪條軌道 |
| 5 | 連點 42 十三下 | 3.4 片尾 | 6 × 7 = 42 → 6 + 7 = 13 → 3 月 13 日 |
| 6 | 謊稱 42 題 | Q0、Q1 | `quiz.introCount`，Q2 揭穿 |
| 7 | 起司最多 42 個洞 | 2.7 | 洞數上限是 42，不說明 |
| 8 | 42 位名人 | 1.10 的名單規模 | 不在畫面上說明（G2 的名單規模） |
| 9 | ASCII 星系 | collector 終端機輸出 | B4 實作 |
