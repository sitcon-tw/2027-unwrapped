# A4b 名人研究：42 人的工作習慣側寫

- **Deps**：S0
- **完成後**：交給人工關卡 G2，由使用者審閱。
- **先讀**：
  - `docs/impl/README.md`
  - `PLAN.md`〈程式人格：最像你的名人〉

## 目標

依 PLAN.md 的規則，研究並提名 42 位國際知名人物，替每人寫一份「工作習慣側寫」，用來和使用者的 git 行為做 cosine 配對。

## 你擁有的路徑

- `packages/content/data/celebrities.json`
- `packages/content/data/celebrities.schema.json`
- `docs/content/celebrities-review.md`

## 規則（照 PLAN.md）

- **涵蓋面**：程式、科學、音樂、文學、藝術都要有。在世與已故都可以。年代、性別、地區要分散，要有台灣或亞洲的人物，女性至少 14 位。
- **在世者**：只用公開資料。
- **排除**：政治人物與爭議人物。
- **6 個特徵**，每項給 1–5 分：
  - `night`：深夜工作的比例
  - `burst`：穩定產出（1）到爆發衝刺（5）
  - `volume`：產量
  - `iterate`：一次到位（1）到反覆修改（5）
  - `breadth`：專精（1）到跨領域（5）
  - `collab`：獨行（1）到協作（5）
- **出處**：每個分數都附 `sources`（URL 加上一句引文摘要）。找不到可靠出處的分數就標 `confidence: low`，並說明推論依據。軼事常有誤傳，要特別小心。
- **軼事**：每人一句有出處的「工作習慣軼事」（zh-TW，≤30 字），用在卡片理由的後半句。
- **欄位**：`id`、`name_zh`、`name_en`、`field`（領域）、`era`（年代，例如「18 世紀」）、`living`（boolean）、`scores`、`sources`、`anecdote`、`anecdote_source`。
- **不放**：照片、肖像描述、評價才華的字眼。只描述工作風格。

## 交付

- `celebrities.json` 與它的 JSON Schema。
- `docs/content/celebrities-review.md`，給使用者審閱用，包含：
  - 名單總表：領域、年代、性別、地區、在世與否的分布統計。
  - 每人一節：6 個分數加出處連結、軼事加出處、`confidence: low` 的項目。
  - 一段「分布風險」分析：若使用者特徵是標準常態，哪些名人會成為熱門配對（例如莫札特）。請寫小腳本模擬 10,000 個隨機使用者，用 z-score 加 cosine 配對，列出前 10 名的配對比例。

## DoD 證據

- JSON 通過 schema 驗證（附測試）。
- 42 人，每個分數都有 `sources` 或 low-confidence 說明。
- 模擬腳本可以重跑，附上輸出。
