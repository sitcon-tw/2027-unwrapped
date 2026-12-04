# Rubric：問題類型（questions）

版本 1。任務 `questions`：collector 抽樣約 120 則使用者問過 agent 的問句，你替每一則判一個問題類型。結果用在 story 3.1「三個為什麼」與社群卡的「最常問」。

## 你會拿到什麼

- 每則只有使用者自己打的字，截到約 300 字，配一個隨機 id。
- 遮罩佔位符：`⟦code⟧` 程式碼、`⟦log⟧` 貼上的 log、`⟦secret⟧` 疑似密鑰、`⟦path⟧` 路徑。看到佔位符不要猜原文。
- 看不到 agent 的回覆，也看不到前後文。

## 輸出

每個 id 剛好一個代碼，只能是下表的 `code`（`packages/codec/dict/codes.json` 的 `question`）。不要引用原文、不要寫理由。

## 判讀步驟

1. 找出這則訊息的**主要問句**：有多個問句時，取最後一個真正需要 agent 回答的；客套話（「可以嗎」「好嗎」）不算主要問句，除非它就是整則的重點。
2. 依下表「優先順序」由上往下，第一個符合的就是答案。CONFIRM 與 OVERRIDE 排在最前面，因為它們常常藏在其他句型裡。
3. 拿不定主意時選 `OTHER`。

## 代碼

| 優先 | code       | id  | 定義                                                                | 正例                                                                          | 反例（應判成）                                                |
| ---- | ---------- | --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1    | `OVERRIDE` | 5   | 推翻 agent 的提議或做法，改成使用者自己的方案；常以問句收尾徵求同意 | 「不要用 Redux，改成 Zustand 可以嗎？」「別開新檔案，直接寫在 ⟦path⟧ 好嗎？」 | 「用 Redux 還是 Zustand 好？」（還沒有提議可推翻，`COMPARE`） |
| 2    | `CONFIRM`  | 4   | 懷疑或要求 agent 再確認它剛說的話，不提出替代方案                   | 「你確定嗎？」「真的有這個參數？」「這樣不會壞掉嗎？」                        | 「這個參數是做什麼的？」（單純問，`WHAT`）                    |
| 3    | `WHY`      | 1   | 問原因、動機或原理                                                  | 「為什麼這裡會 race？」「為何要用 useCallback」「why does this fail」         | 「為什麼不改成用 Set？」（其實是提議替代，`OVERRIDE`）        |
| 4    | `COMPARE`  | 6   | 在兩個以上選項間比較取捨                                            | 「A 和 B 哪個比較好？」「Postgres 還是 SQLite？」                             | 「用 B 吧？」（已有決定，`OVERRIDE` 或 `CONFIRM`）            |
| 5    | `HOW`      | 2   | 問做法、步驟或用法                                                  | 「這要怎麼部署？」「how do I mock this」                                      | 「怎麼會這樣？」（問原因，`WHY`）                             |
| 6    | `WHERE`    | 7   | 問位置：檔案、設定、文件、函式在哪                                  | 「設定檔在哪？」「哪裡定義了這個 type」                                       | 「在哪個情況會觸發？」（問條件，`WHAT` 或 `WHY`）             |
| 7    | `WHAT`     | 3   | 問定義、意思、內容或結果                                            | 「這個 flag 是做什麼的？」「這段在幹嘛」                                      | 「這是什麼鬼？」（抱怨，`OTHER`）                             |
| 8    | `OTHER`    | 0   | 修辭問句、抱怨、請求包裝成問句、無法判斷                            | 「可以幫我跑測試嗎？」「你是不是在耍我？」                                    | —                                                             |

### WHY、CONFIRM、OVERRIDE 的界線

- **WHY**：想知道原因。拿掉「為什麼」後不會變成提議。「為什麼要加 await？」是 WHY；「為什麼不加 await？」通常是在提議加 await → OVERRIDE。
- **CONFIRM**：只表達懷疑或要再確認，不給新方案。「你確定不用加 await？」是 CONFIRM。
- **OVERRIDE**：給出和 agent 不同的具體方案。「不要加 await，改用 then 好嗎？」是 OVERRIDE。

## 詞庫（語意分析關閉時的備援）

語意分析關閉時，「三個為什麼」改用 collector 的詞庫計數（`agent 15`、`agent 16`、`agent 17`，見 `docs/contracts/data-matrix.md`〈三個為什麼〉）。詞庫只看使用者訊息（NFKC、英文轉小寫），每則訊息每個詞庫最多算一次。下面是建議的詞彙，collector（B4）實作時可以補充，但要維持同樣的界線。

```json lexicon
{
  "why": {
    "payload": "agent 15",
    "scope": "只算問句（agent 5 的分子）",
    "zh": ["為什麼", "為何", "怎麼會", "为什么", "为何"],
    "en": ["why", "how come"],
    "exclude": ["為什麼不", "為何不", "why not", "why don't", "why dont"]
  },
  "confirm": {
    "payload": "agent 16",
    "scope": "所有使用者訊息",
    "zh": ["你確定", "確定嗎", "真的嗎", "真的有", "你确定", "确定吗"],
    "en": ["are you sure", "you sure", "really?", "double check", "double-check"]
  },
  "override": {
    "payload": "agent 17",
    "scope": "所有使用者訊息；只算 agent 回覆之後的第一則使用者訊息（位置規則）",
    "zh": ["不要用", "不要這樣", "改成", "改用", "換成", "別用", "不用了，", "我比較想"],
    "en": ["instead", "don't use", "dont use", "let's use", "rather than", "switch to"]
  }
}
```

## Canary

答案已知的問句，混進任務檔。每個代碼至少 3 則。

```json canaries
[
  { "id": "q-c01", "text": "為什麼這裡會 race？", "code": "WHY" },
  { "id": "q-c02", "text": "為何要在 effect 裡面 return cleanup", "code": "WHY" },
  { "id": "q-c03", "text": "why does this test only fail on CI?", "code": "WHY" },
  { "id": "q-c04", "text": "這要怎麼部署到 staging？", "code": "HOW" },
  { "id": "q-c05", "text": "how do I mock the fetch call here", "code": "HOW" },
  { "id": "q-c06", "text": "要怎麼讓它只在 production 開啟？", "code": "HOW" },
  { "id": "q-c07", "text": "這個 flag 是做什麼的？", "code": "WHAT" },
  { "id": "q-c08", "text": "⟦code⟧ 這段在幹嘛", "code": "WHAT" },
  { "id": "q-c09", "text": "跑完之後會輸出什麼？", "code": "WHAT" },
  { "id": "q-c10", "text": "你確定嗎？", "code": "CONFIRM" },
  { "id": "q-c11", "text": "真的有 --dry-run 這個參數？", "code": "CONFIRM" },
  { "id": "q-c12", "text": "這樣改不會把舊資料弄壞嗎？", "code": "CONFIRM" },
  { "id": "q-c13", "text": "不要用 Redux，改成 Zustand 可以嗎？", "code": "OVERRIDE" },
  { "id": "q-c14", "text": "別開新檔案，直接寫在 ⟦path⟧ 好嗎？", "code": "OVERRIDE" },
  { "id": "q-c15", "text": "為什麼不直接用 Set 就好？", "code": "OVERRIDE" },
  { "id": "q-c16", "text": "Postgres 和 SQLite 哪個比較適合？", "code": "COMPARE" },
  { "id": "q-c17", "text": "REST 還是 GraphQL，各有什麼缺點？", "code": "COMPARE" },
  { "id": "q-c18", "text": "用 map 跟 for 迴圈效能差多少？", "code": "COMPARE" },
  { "id": "q-c19", "text": "設定檔在哪？", "code": "WHERE" },
  { "id": "q-c20", "text": "這個 type 是在哪裡定義的", "code": "WHERE" },
  { "id": "q-c21", "text": "log 會寫到哪個資料夾？", "code": "WHERE" },
  { "id": "q-c22", "text": "可以幫我跑一下測試嗎？", "code": "OTHER" },
  { "id": "q-c23", "text": "你是不是在耍我？", "code": "OTHER" },
  { "id": "q-c24", "text": "這是什麼鬼？？？", "code": "OTHER" }
]
```
