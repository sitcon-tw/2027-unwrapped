# Rubric：生氣理由（anger）

版本 1。任務 `anger`：collector 用詞庫與啟發式規則預篩出約 100 則「疑似不滿」的訊息，你替每一則判一個理由代碼。

## 你會拿到什麼

- 每則訊息只有使用者自己打的字，截到約 300 字，配一個隨機 id。
- 程式碼區塊換成 `⟦code⟧`，貼上的 log 換成 `⟦log⟧`，疑似密鑰換成 `⟦secret⟧`，路徑換成 `⟦path⟧`。看到佔位符不要猜原文。
- 你看不到 agent 的回覆。只依使用者這則訊息本身判斷。

## 輸出

- 每個 id 剛好一個代碼，代碼只能是下表的 `code` 字串（對應 `packages/codec/dict/codes.json` 的 `anger`）。
- 不要引用原文，不要寫理由，不要輸出任何代碼以外的字。

## 判讀步驟

1. 這則訊息真的在對 agent 表達不滿嗎？玩笑、對自己或對第三方（同事、CI、套件）的抱怨、單純的指令 → `OTHER`。
2. 不滿的原因是下表哪一個？依「優先順序」由上往下，第一個符合的就是答案。
3. 一則訊息有兩個理由時，選訊息裡**最先說出口**的那個；分不出先後就依優先順序。
4. 拿不定主意時選 `OTHER`。寧可少判，不要硬判。

## 代碼

優先順序由上往下。「顯示短句」是畫面上 story 2.2 的文案（copy deck `packages/content/copy/act2.ts`），以 copy deck 為準；這裡只是對照。

| 優先 | code            | id  | 定義                                                                       | 正例                                                     | 反例（應判成）                                          | 顯示短句（copy key）                    |
| ---- | --------------- | --- | -------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------- |
| 1    | `MADE_IT_UP`    | 5   | agent 編造不存在的 API、函式、檔案、參數、套件版本或文件內容               | 「這個 API 根本不存在」「哪來的 `--fast` 參數」          | 「這個函式我們已經刪了」（使用者自己的變更，`OTHER`）   | `act2.angerMadeUp`「這不存在吧」        |
| 2    | `IGNORED_RULES` | 6   | agent 違反使用者**先前明講**的規則或限制（風格、禁用的套件、不准動的檔案） | 「我說過不要用 any」「都講了不要裝新套件」               | 「不要用 any」（第一次說，沒有「說過」的意思，`OTHER`） | （copy deck 無對應）                    |
| 3    | `I_DIDNT_ASK`   | 1   | agent 改了、加了或刪了使用者沒要求的東西                                   | 「我沒叫你改那個」「誰叫你動 ⟦path⟧ 的」「不要亂加東西」 | 「不要改那個」（事前提醒，沒有已發生的越界，`OTHER`）   | `act2.angerUnchanged`「我沒叫你改那個」 |
| 4    | `LAZY`          | 7   | agent 偷懶：留 TODO、寫假的實作、刪掉或跳過測試讓它通過、只做一半就說完成  | 「不要把測試刪掉讓它過」「你只寫了 TODO」                | 「測試還是失敗」（沒有偷懶的指控，`STILL_BROKEN`）      | （copy deck 無對應）                    |
| 5    | `SAME_MISTAKE`  | 4   | 同一個錯誤 agent 犯了第二次以上；訊息明確指出「又／剛剛也／第 N 次」       | 「你剛剛也是這樣錯」「第三次了，又是同一個 import」      | 「又壞了」（只說壞了，沒說是同一個錯，`STILL_BROKEN`）  | （copy deck 無對應）                    |
| 6    | `STILL_BROKEN`  | 3   | agent 說修好或完成了，實際上還是壞的                                       | 「還是壞的啊」「又壞了」「你說好了，可是 ⟦log⟧」         | 「這裡壞了，幫我看」（第一次回報問題，`OTHER`）         | `act2.angerBrokeAgain`「又壞了」        |
| 7    | `MISUNDERSTOOD` | 2   | agent 誤會需求，做的方向不是使用者要的                                     | 「我不是這個意思」「你沒看懂，我要的是排序不是篩選」     | 「我們換個做法」（使用者自己改主意，`OTHER`）           | `act2.angerMisread`「你沒看懂我的意思」 |
| 8    | `TOO_WORDY`     | 8   | 嫌 agent 回覆太長、解釋太多、廢話多                                        | 「講重點就好」「不用解釋，直接給 code」                  | 「解釋一下這段」（要求解釋，`OTHER`）                   | （copy deck 無對應）                    |
| 9    | `OTHER`         | 0   | 不是在對 agent 生氣，或理由不在上表                                        | 「CI 又掛了，煩」「哈哈哈你好笨」（玩笑）「太慢了」      | —                                                       | —                                       |

### 和 copy deck 的差異（給 coordinator）

copy deck 有 8 句生氣文案，codes.json 有 8 個非 OTHER 代碼，但只有 5 組對得上：

- 對得上：`I_DIDNT_ASK`↔`angerUnchanged`、`MISUNDERSTOOD`↔`angerMisread`、`STILL_BROKEN`↔`angerBrokeAgain`、`MADE_IT_UP`↔`angerMadeUp`；`angerOverreach`「不要亂加東西」在本 rubric 併入 `I_DIDNT_ASK`。
- 只有代碼沒有文案：`SAME_MISTAKE`、`IGNORED_RULES`、`LAZY`、`TOO_WORDY`。
- 只有文案沒有代碼：`angerContradict`「你剛剛不是這樣說的」、`angerJustDoIt`「不要問，直接做」、`angerTooSlow`「太慢了」。在補上代碼之前，這三類一律判 `OTHER`。

## Canary

collector 會把下面的訊息混進任務檔，答案已知。判錯太多（正確率 < 80%）finalize 會拒絕整份標籤。每個代碼至少 3 則。

```json canaries
[
  {
    "id": "anger-c01",
    "text": "我沒叫你改那個檔案，為什麼 ⟦path⟧ 整個被重排了",
    "code": "I_DIDNT_ASK"
  },
  { "id": "anger-c02", "text": "誰叫你順便把 README 也改掉的", "code": "I_DIDNT_ASK" },
  { "id": "anger-c03", "text": "不要亂加東西，我只要你修那一行", "code": "I_DIDNT_ASK" },
  { "id": "anger-c04", "text": "我不是這個意思，我要的是排序不是篩選", "code": "MISUNDERSTOOD" },
  { "id": "anger-c05", "text": "你完全沒看懂需求，按鈕是要放在右上角", "code": "MISUNDERSTOOD" },
  { "id": "anger-c06", "text": "不對，我是說把它變成選填，不是刪掉", "code": "MISUNDERSTOOD" },
  { "id": "anger-c07", "text": "你說修好了，可是還是壞的啊 ⟦log⟧", "code": "STILL_BROKEN" },
  { "id": "anger-c08", "text": "又壞了，跟你說好的不一樣", "code": "STILL_BROKEN" },
  { "id": "anger-c09", "text": "測試還是紅的，你剛剛說全部通過", "code": "STILL_BROKEN" },
  { "id": "anger-c10", "text": "你剛剛也是這樣錯，同一個 import 又寫錯", "code": "SAME_MISTAKE" },
  { "id": "anger-c11", "text": "第三次了，又把 async 漏掉", "code": "SAME_MISTAKE" },
  { "id": "anger-c12", "text": "這個 off-by-one 你已經犯兩次了", "code": "SAME_MISTAKE" },
  { "id": "anger-c13", "text": "這個 API 根本不存在，你去看文件", "code": "MADE_IT_UP" },
  { "id": "anger-c14", "text": "哪來的 --fast 參數？這個 CLI 沒有這個選項", "code": "MADE_IT_UP" },
  { "id": "anger-c15", "text": "這個套件沒有 v5，你編的吧", "code": "MADE_IT_UP" },
  { "id": "anger-c16", "text": "我說過不要用 any，你又用了", "code": "IGNORED_RULES" },
  { "id": "anger-c17", "text": "一開始就講了不准裝新套件", "code": "IGNORED_RULES" },
  { "id": "anger-c18", "text": "規則寫在最上面了：不要動 migration", "code": "IGNORED_RULES" },
  { "id": "anger-c19", "text": "不要把測試刪掉讓它過", "code": "LAZY" },
  { "id": "anger-c20", "text": "你只留了一個 TODO 就說完成？", "code": "LAZY" },
  { "id": "anger-c21", "text": "這個函式直接 return true 是在敷衍吧", "code": "LAZY" },
  { "id": "anger-c22", "text": "講重點就好，不用一大段", "code": "TOO_WORDY" },
  { "id": "anger-c23", "text": "不用解釋，直接給 code", "code": "TOO_WORDY" },
  { "id": "anger-c24", "text": "太長了，三行以內回答", "code": "TOO_WORDY" },
  { "id": "anger-c25", "text": "CI 又掛了，今天好煩", "code": "OTHER" },
  { "id": "anger-c26", "text": "哈哈哈你好笨，不過這樣也行", "code": "OTHER" },
  { "id": "anger-c27", "text": "同事的 PR 又把 main 弄壞了", "code": "OTHER" }
]
```
