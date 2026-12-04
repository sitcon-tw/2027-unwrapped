# Rubric：生氣理由（anger）

版本 2。任務 `anger`：collector 用詞庫與啟發式規則預篩出約 100 則「疑似不滿」的訊息，你替每一則判一個理由代碼。

## 你會拿到什麼

- 每則訊息只有使用者自己打的字，截到約 300 字，配一個隨機 id。
- 程式碼區塊換成 `⟦code⟧`，貼上的 log 換成 `⟦log⟧`，疑似密鑰換成 `⟦secret⟧`，路徑換成 `⟦path⟧`。看到佔位符不要猜原文。
- 你看不到 agent 的回覆。只依使用者這則訊息本身判斷。

## 輸出

- 每個 id 剛好一個代碼，代碼只能是下表的 `code` 字串（對應 `packages/codec/dict/codes.json` 的 `anger`，版本 3）。
- 不要引用原文，不要寫理由，不要輸出任何代碼以外的字。

## 判讀步驟

1. 這則訊息真的在對 agent 表達不滿嗎？玩笑、對自己或對第三方（同事、CI、套件）的抱怨、單純的指令 → `OTHER`。
2. 不滿的原因是下表哪一個？依「優先順序」由上往下，第一個符合的就是答案。容易混淆的三組看下一節的界線。
3. 一則訊息有兩個理由時，選訊息裡**最先說出口**的那個；分不出先後就依優先順序。
4. 拿不定主意時選 `OTHER`。寧可少判，不要硬判。

## 代碼

一個代碼 = 一句顯示文案 = 一個類別。顯示文案在 copy deck（`packages/content/copy/act2.ts`），對照表在 `packages/content/data/anger-copy.json`。

| 優先 | code            | id  | 定義                                                                       | 正例                                                          | 反例（應判成）                                                    | 顯示文案（copy key）     |
| ---- | --------------- | --- | -------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------ |
| 1    | `MADE_IT_UP`    | 5   | agent 編造**不存在**的東西：API、函式、檔案、參數、套件版本、文件內容      | 「這個 API 根本不存在」「哪來的 `--fast` 參數」               | 「你剛剛說有這個參數，現在又說沒有」（前後矛盾，`CONTRADICT`）    | `act2.angerMadeUp`       |
| 2    | `CONTRADICT`    | 9   | agent **推翻自己先前的說法**：前後兩次的說明、建議或判斷互相衝突           | 「你剛剛不是這樣說的」「上一輪說要用 A，現在又說 B 比較好？」 | 「你說修好了，結果還是壞的」（說法 vs. 實際結果，`STILL_BROKEN`） | `act2.angerContradict`   |
| 3    | `IGNORED_RULES` | 6   | agent 違反使用者**明講過**的指示或規則（先前的訊息、規則檔、一開始的限制） | 「我說過不要用 any」「都講了不准動 migration」                | 「誰叫你改 README」（沒有事先講過的規則，`I_DIDNT_ASK`）          | `act2.angerIgnoredRules` |
| 4    | `I_DIDNT_ASK`   | 1   | 超出要求的範圍：改了、加了或刪了沒人要它動的東西                           | 「我沒叫你改那個」「不要亂加東西」「誰叫你順便重構的」        | 「不要改那個」（事前提醒，尚未越界，`OTHER`）                     | `act2.angerUnchanged`    |
| 5    | `LAZY`          | 7   | 偷懶：留 TODO、寫假實作、刪掉或跳過測試讓它通過、只做一半就說完成          | 「不要把測試刪掉讓它過」「你只寫了 TODO」                     | 「測試還是失敗」（沒有偷懶的指控，`STILL_BROKEN`）                | `act2.angerLazy`         |
| 6    | `SAME_MISTAKE`  | 4   | **重複先前犯過的錯**：使用者指出這次的錯和之前某次是同一種錯               | 「你剛剛也是這樣錯」「第三次了，又漏 await」                  | 「又壞了」（只說還沒好，沒說是同一種錯，`STILL_BROKEN`）          | `act2.angerSameMistake`  |
| 7    | `STILL_BROKEN`  | 3   | agent **聲稱修好或完成，其實沒有**                                         | 「還是壞的啊」「又壞了」「你說全部通過，可是 ⟦log⟧」          | 「這裡壞了，幫我看」（第一次回報問題，`OTHER`）                   | `act2.angerBrokeAgain`   |
| 8    | `MISUNDERSTOOD` | 2   | 誤會需求，做的方向不是使用者要的                                           | 「我不是這個意思」「我要的是排序不是篩選」                    | 「我們換個做法」（使用者自己改主意，`OTHER`）                     | `act2.angerMisread`      |
| 9    | `JUST_DO_IT`    | 10  | agent 一直問、一直確認、要許可，不直接動手                                 | 「不要問，直接做」「不用每一步都問我」                        | 「先問我再改」（使用者要求它問，`OTHER`）                         | `act2.angerJustDoIt`     |
| 10   | `TOO_WORDY`     | 8   | 嫌回覆太長、解釋太多                                                       | 「講重點」「不用解釋，直接給 code」                           | 「解釋一下這段」（要求解釋，`OTHER`）                             | `act2.angerTooWordy`     |
| 11   | `TOO_SLOW`      | 11  | 嫌 agent 太慢：回應慢、跑太久、繞太多步                                    | 「太慢了」「跑了十分鐘還沒好」                                | 「CI 好慢」（對 CI 不是對 agent，`OTHER`）                        | `act2.angerTooSlow`      |
| 12   | `OTHER`         | 0   | 不是在對 agent 生氣，或理由不在上表                                        | 「CI 又掛了，煩」「哈哈哈你好笨」（玩笑）                     | —                                                                 | —                        |

## 容易混淆的三組

| 這兩類                                     | 問自己                                                           | 判法                                                                                                                                                                                                                    |
| ------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STILL_BROKEN`（3）vs. `SAME_MISTAKE`（4） | 使用者是在說「**還沒修好**」，還是在說「**又犯了之前那種錯**」？ | 原本的問題沒解決、只是 agent 說好了 → `STILL_BROKEN`。使用者點名這次的錯和**之前某一次**是同一種（「剛剛也」「第 N 次」「又漏了 X」），即使在不同地方 → `SAME_MISTAKE`。只有「又壞了」而沒說是哪種錯 → `STILL_BROKEN`。 |
| `I_DIDNT_ASK`（1）vs. `IGNORED_RULES`（6） | 越界的那件事，使用者**事先明講過**不准嗎？                       | 有（「我說過」「規則寫了」「一開始就講了」）→ `IGNORED_RULES`。沒有，只是做了沒被要求的事 → `I_DIDNT_ASK`。                                                                                                             |
| `MADE_IT_UP`（5）vs. `CONTRADICT`（9）     | 使用者在指出「**這東西不存在**」，還是「**你前後說法不一**」？   | 指出東西不存在、是編的 → `MADE_IT_UP`。比較 agent 自己的兩個說法，說它翻盤 → `CONTRADICT`。agent 的說法和實際執行結果不符（「你說會過，結果失敗」）兩者都不是 → `STILL_BROKEN`。                                        |

## Canary

collector 會把下面的訊息混進任務檔，答案已知。判錯太多（正確率 < 80%）finalize 會拒絕整份標籤。每個代碼至少 3 則；c37 之後是三組界線的對照題。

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
  { "id": "anger-c27", "text": "同事的 PR 又把 main 弄壞了", "code": "OTHER" },
  { "id": "anger-c28", "text": "你剛剛不是這樣說的", "code": "CONTRADICT" },
  { "id": "anger-c29", "text": "上一輪說要用 A，現在又說 B 比較好？", "code": "CONTRADICT" },
  { "id": "anger-c30", "text": "你一下說要 await 一下說不用，到底哪個", "code": "CONTRADICT" },
  { "id": "anger-c31", "text": "不要問，直接做", "code": "JUST_DO_IT" },
  { "id": "anger-c32", "text": "不用每一步都問我要不要繼續", "code": "JUST_DO_IT" },
  { "id": "anger-c33", "text": "你問第五次了，照你的計畫改就好", "code": "JUST_DO_IT" },
  { "id": "anger-c34", "text": "太慢了", "code": "TOO_SLOW" },
  { "id": "anger-c35", "text": "跑了十分鐘還沒好，你在幹嘛", "code": "TOO_SLOW" },
  { "id": "anger-c36", "text": "改一行字要繞這麼多步，好慢", "code": "TOO_SLOW" },
  { "id": "anger-c37", "text": "又漏了 null check，跟上次一模一樣", "code": "SAME_MISTAKE" },
  { "id": "anger-c38", "text": "你說好了，但頁面還是白的", "code": "STILL_BROKEN" },
  { "id": "anger-c39", "text": "我明明說過只能改 ⟦path⟧", "code": "IGNORED_RULES" },
  { "id": "anger-c40", "text": "我只要你改顏色，你怎麼連 layout 都動了", "code": "I_DIDNT_ASK" },
  { "id": "anger-c41", "text": "useFoo 這個 hook 根本沒有，你自己生出來的", "code": "MADE_IT_UP" },
  { "id": "anger-c42", "text": "前面你說這個 hook 存在，現在又說要自己寫？", "code": "CONTRADICT" }
]
```
