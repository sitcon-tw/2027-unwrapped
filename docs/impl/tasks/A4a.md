# A4a 資料表

- **Deps**：A0
- **先讀**：
  - `docs/impl/README.md`
  - `PLAN.md` 的〈技術年齡〉〈你和程式碼的感情狀態〉〈你的寫 code 地點〉〈資料來源與模組〉〈語意分析〉
  - `docs/contracts/data-matrix.md`
  - `packages/codec/dict/*`

## 你擁有的路徑

`packages/content/data/**`，但 `celebrities*` 不歸你。

## 交付（每個檔案都附 JSON Schema 與測試）

### `tech-birth-years.json`

- 範圍：字典裡的每個指令與語言。
- 每一筆記錄誕生年與出處 URL。例如 make 是 1976、vim 是 1991。
- 另寫一段加權規則說明，給「技術年齡」用：依使用頻率加權平均，並找出把年齡拉最老的兩個「凶手」。

### `commit-words.json`

- commit message 的白名單常見字。
- 包含 fix、wip、typo、revert、refactor、feat 等，中英文都要有，總數約 150。
- 每個字標註分類：修正、新功能、雜務、情緒。

### `rubrics/` 語意判讀 rubric

agent 判讀時會讀這些 rubric，內容要讓不同模型判讀一致。

| rubric | 內容 |
| --- | --- |
| `anger.md` | 每個分類代碼的定義、正例與反例。代碼以 `packages/codec/dict/codes.json` 為準；每個代碼的顯示短句必須和 `packages/content/copy/act2.ts` 的生氣理由文案一致，若有出入，在報告列出並以 copy deck 為準 |
| `collab.md` | 7 種協作型態，判斷依據是 session 骨架 |
| `questions.md` | 問題類型，包括 why、confirm、override 怎麼判定 |
| `verdict.md` | 評語的寫作規則：3 句，每句 ≤40 字；可以調侃，但不能人身攻擊；不能出現 repo、專案或人名；要能接上「那麼，就由你帶著問題來吧」的語氣 |

每份 rubric 都附 canary 範例：答案已知的訊息，用來檢查 agent 有沒有照規則判讀。

### `places.json`

- 8 個寫 code 地點，每個地點的判定規則是特徵門檻的組合。
- 例如「凌晨 3 點的 24 小時速食店」：02–05 時的比例偏高，加上週末，加上短時間爆發。
- 規則要寫明「關聯不夠強時不出現」的門檻。

### `relationship.json`

感情狀態六型的判定規則：

- 單身
- 穩定交往
- 三角戀
- 遠距離戀愛
- 藕斷絲連
- 一言難盡

### `mbti.json`

- 16 型的暱稱與一句話。PLAN.md 已有初稿，照抄後校對。
- 四軸的量測定義。
- 暫定門檻，標記為 `provisional`。

## DoD 證據

- 全部的 schema 測試都通過。
- 每個數值都有出處或推導說明。
- rubric 的 canary 範例每類至少 3 則。
