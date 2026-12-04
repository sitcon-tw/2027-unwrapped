# C6a 卡片模板

- **Deps**：B7、B3、**G1**。A 卡的名人資料另外依賴 **G2**。
- **先讀**：
  - `docs/impl/README.md`
  - `CONCEPT.jpg`（**這是主要依據**）
  - `PLAN.md`〈分享卡〉〈版面規則〉
  - `docs/design/storyboard.md`（卡片頁）
  - `packages/content/copy/cards.ts`
  - `apps/web/src/cards/compositor/README.md`

## 你擁有的路徑

- `apps/web/src/cards/templates/**`
- `apps/web/src/routes/cards/**`（卡片頁）

## 要求

### 主卡

依 `CONCEPT.jpg` 實作三張主卡，每張都要有 9:16 和 4:5 兩種尺寸。

- **A 程式人格卡**（Orbit Blue，宇宙主體是星球地平線）
  - 最像你的名人、相似度、兩個理由（名人只顯示名字、`discipline`、`era`；不顯示 `country`、`region`，也不提生歿）
  - 你的 commit 數、最大的語言、午夜之後的比例
  - 感情狀態徽章
- **B Agent 人格卡**（Lavender，宇宙主體是軌道）
  - 四字母類型、暱稱、一句話描述
  - 四條軸的位置
  - 最常生氣的理由、最常見的合作型態
  - 選填：真人 MBTI
  - 資料期間
- **C Agent 評語卡**（Signal Pink，宇宙主體是黑洞漩渦）
  - 黑洞中央放「問了幾個問題」
  - 「三個為什麼」的三個數字
  - 標題「來自 [agent] 的評價：」，接一句評語
  - 「那麼，就由你帶著問題來吧。」
  - 日期與場地
  - 短網址與 QR code（網址帶 UTM：`utm_content=card-c`）

### 共用

- 每張卡都要有：SITCON 2027 · UNWRAPPED 標頭、類型 pill、3 月 13 日、中研院、`sitcon.org/2027`、#SITCON2027。
- 每張卡都藏一個 `042°`。
- 9:16 版的上下 IG 安全區內不放任何關鍵資訊。

### 其他卡

- **Leak 小卡**：只放類型和數量。
- **社群卡**：版面設計好；資料由 C7 接上。
- **問卷版**：B 卡與 C 卡各一版，C 卡的評語位置改放使用者寫的問題。
- **story 分享框的共用模板**：各 story 透過 `shareFrame` 傳入資料。

### 卡片頁

- 三張卡可以左右翻看。翻的手感參考 Spotify 的卡片收藏。
- 每張卡有下載與分享兩個動作，PNG 要預先產生好。
- 支援 View Transitions 的瀏覽器上，從 stories 進到卡片頁時，用 morph 轉場。

## DoD 證據

- 三張主卡在 `full` fixture 下的 PNG（9:16 和 4:5 各一張），和 `CONCEPT.jpg` 並排比較。
- 5 個 fixture 下，每張卡的 PNG 視覺回歸基準圖。
- 用超長暱稱、超長評語、超大數字測試版面，證明不會爆版。
- 卡片頁在 iPhone 15 上的錄影。
