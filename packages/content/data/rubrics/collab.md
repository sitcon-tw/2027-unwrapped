# Rubric：協作型態（collab）

版本 1。任務 `sessions`：collector 抽樣約 30 個 session，每個 session 給你一份骨架與幾則抽樣訊息，你替每個 session 判一個協作型態。

## 你會拿到什麼

每個 session 一筆，配一個隨機 id：

| 欄位           | 意思                                                                                    |
| -------------- | --------------------------------------------------------------------------------------- |
| `turns`        | 使用者訊息數（人說了幾次話）                                                            |
| `interrupts`   | 使用者中途打斷 agent 的次數                                                             |
| `planMode`     | 這個 session 有沒有用 plan mode                                                         |
| `tools`        | agent 的工具呼叫序列，依時間排序、連續相同的合併，例如 `["read×4", "edit×2", "bash×3"]` |
| `firstMessage` | 第一則使用者訊息（遮罩後、截到約 300 字）                                               |
| `samples`      | 其餘抽樣的使用者訊息，依時間排序（最多 5 則，同樣遮罩）                                 |

遮罩佔位符：`⟦code⟧` 程式碼、`⟦log⟧` 貼上的 log、`⟦secret⟧` 疑似密鑰、`⟦path⟧` 路徑。看到佔位符不要猜原文。

## 輸出

每個 id 剛好一個代碼，只能是下表的 `code`（`packages/codec/dict/codes.json` 的 `collab`）。不要引用原文、不要寫理由。

## 判讀步驟

1. 先看骨架決定候選，再用訊息確認。骨架是硬證據，訊息是語氣。
2. 依下表「優先順序」由上往下，第一個「必要條件」全部成立的型態就是答案。
3. 都不成立時選 `PAIR`（最中性的來回合作）。

## 型態

| 優先 | code          | id  | 一句話                     | 必要條件（骨架）                                                     | 訊息特徵                                         | 反例（應判成）                              | 顯示（copy key）        |
| ---- | ------------- | --- | -------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------- | ----------------------- |
| 1    | `FIREFIGHTER` | 5   | 貼錯誤、急著修好           | 第一則訊息含 `⟦log⟧`，或第一則就在描述錯誤／壞掉                     | 急、短、「救命」「快」「production 掛了」        | 第一則是需求，後來才出錯 → 依其他條件       | `act2.collabFirefight`  |
| 2    | `PLANNER`     | 6   | 先討論計畫或規格再動工     | `planMode` 為 true，或前兩則訊息都在討論方案、沒有要求動手           | 「先別寫 code」「列出步驟」「比較兩個做法」      | 一開始就給完整規格叫它做 → `OUTSOURCE`      | `act2.collabPlan`       |
| 3    | `APPRENTICE`  | 4   | 請 agent 解釋、自己學      | 抽樣訊息裡過半是問句，而且是在問原理或用法                           | 「為什麼」「這是什麼意思」「教我」「我自己來改」 | 問句都是在確認進度 → 依其他條件             | `act2.collabApprentice` |
| 4    | `RUBBER_DUCK` | 7   | 主要在說給自己聽、整理思緒 | `tools` 很少（≤ 2 次）或沒有，`turns` ≥ 3                            | 長段落、自問自答、「我想想」「好像是因為」       | 長段落是在下規格 → `OUTSOURCE` 或 `PLANNER` | `act2.collabRubberDuck` |
| 5    | `SUPERVISOR`  | 2   | 每一步都盯著、頻繁糾正     | `interrupts` ≥ 2，或抽樣訊息裡過半是糾正（「不對」「改回來」「停」） | 短、命令式、逐步指示                             | 糾正只有一次 → 依其他條件                   | `act2.collabSupervise`  |
| 6    | `OUTSOURCE`   | 1   | 丟一句需求，等成品         | `turns` ≤ 3，`tools` 長（≥ 5 次），`interrupts` = 0                  | 第一則就是完整需求，之後只有「好」「謝謝」或沒有 | 中途有討論方案 → `PAIR`                     | `act2.collabOutsource`  |
| 7    | `PAIR`        | 3   | 來回討論、一起改           | `turns` ≥ 4，使用者和 agent 輪流推進                                 | 「我改了這段，你看看」「那我們改成…」            | —                                           | `act2.collabPair`       |

copy deck 的七種型態名稱與一句話（`act2.collab*`、`act2.collab*Line`）和 codes.json 的七個代碼一一對應，沒有差異。

## Canary

答案已知的 session，混進任務檔。每個型態至少 3 個。

```json canaries
[
  {
    "id": "collab-c01",
    "code": "OUTSOURCE",
    "skeleton": {
      "turns": 1,
      "interrupts": 0,
      "planMode": false,
      "tools": ["read×6", "edit×4", "bash×3"]
    },
    "firstMessage": "幫我把設定頁做成三個分頁：帳號、通知、隱私，欄位照 ⟦path⟧ 的 schema，做完跑測試",
    "samples": []
  },
  {
    "id": "collab-c02",
    "code": "OUTSOURCE",
    "skeleton": {
      "turns": 2,
      "interrupts": 0,
      "planMode": false,
      "tools": ["glob×2", "read×5", "write×3", "bash×2"]
    },
    "firstMessage": "寫一個 CLI，把 CSV 轉成 JSON，支援 --pretty",
    "samples": ["好，謝謝"]
  },
  {
    "id": "collab-c03",
    "code": "OUTSOURCE",
    "skeleton": {
      "turns": 3,
      "interrupts": 0,
      "planMode": false,
      "tools": ["read×8", "edit×6", "bash×4"]
    },
    "firstMessage": "把所有 class component 改成 function component，保持行為不變",
    "samples": ["繼續", "OK"]
  },
  {
    "id": "collab-c04",
    "code": "SUPERVISOR",
    "skeleton": {
      "turns": 9,
      "interrupts": 3,
      "planMode": false,
      "tools": ["edit×1", "edit×1", "edit×2", "bash×1"]
    },
    "firstMessage": "改 ⟦path⟧ 的標題",
    "samples": ["不對，只改第一行", "停，不要動 import", "改回來", "好，下一個"]
  },
  {
    "id": "collab-c05",
    "code": "SUPERVISOR",
    "skeleton": {
      "turns": 7,
      "interrupts": 2,
      "planMode": false,
      "tools": ["read×2", "edit×3", "edit×1"]
    },
    "firstMessage": "把變數改名成 userId",
    "samples": ["不是那個，是參數", "等一下，先別跑測試", "對，就這樣，下一個檔案"]
  },
  {
    "id": "collab-c06",
    "code": "SUPERVISOR",
    "skeleton": {
      "turns": 6,
      "interrupts": 0,
      "planMode": false,
      "tools": ["edit×1", "edit×1", "edit×1"]
    },
    "firstMessage": "第一步：先把型別加上",
    "samples": ["不對，用 interface", "改回 type", "不對，欄位要選填", "好"]
  },
  {
    "id": "collab-c07",
    "code": "PAIR",
    "skeleton": {
      "turns": 8,
      "interrupts": 0,
      "planMode": false,
      "tools": ["read×3", "edit×2", "bash×2", "edit×1"]
    },
    "firstMessage": "我們來重寫分頁邏輯，我先改 hook，你看看",
    "samples": ["我改好了，你看 ⟦code⟧", "那 cursor 用你說的方式", "好，換我寫測試"]
  },
  {
    "id": "collab-c08",
    "code": "PAIR",
    "skeleton": {
      "turns": 6,
      "interrupts": 0,
      "planMode": false,
      "tools": ["read×2", "edit×2", "bash×1"]
    },
    "firstMessage": "這個快取我想加 TTL，你覺得放哪裡好",
    "samples": ["那就放 store 裡", "我來改 reducer，你補測試", "這樣跑起來對了"]
  },
  {
    "id": "collab-c09",
    "code": "PAIR",
    "skeleton": {
      "turns": 5,
      "interrupts": 1,
      "planMode": false,
      "tools": ["read×2", "edit×2", "bash×2"]
    },
    "firstMessage": "一起看一下這個 race condition",
    "samples": ["我加了 log ⟦log⟧", "對，應該是這裡", "那改成用 mutex"]
  },
  {
    "id": "collab-c10",
    "code": "APPRENTICE",
    "skeleton": { "turns": 6, "interrupts": 0, "planMode": false, "tools": ["read×2"] },
    "firstMessage": "這段 ⟦code⟧ 為什麼要用 useCallback？",
    "samples": ["那什麼時候不需要？", "dependency array 是什麼意思", "懂了，我自己改改看"]
  },
  {
    "id": "collab-c11",
    "code": "APPRENTICE",
    "skeleton": { "turns": 5, "interrupts": 0, "planMode": false, "tools": ["read×1", "bash×1"] },
    "firstMessage": "教我 git rebase 跟 merge 的差別",
    "samples": ["為什麼 rebase 會改 hash", "那 force push 是什麼時候需要", "我自己試一次"]
  },
  {
    "id": "collab-c12",
    "code": "APPRENTICE",
    "skeleton": { "turns": 4, "interrupts": 0, "planMode": false, "tools": [] },
    "firstMessage": "Rust 的 lifetime 是在解決什麼問題",
    "samples": ["'a 這個寫法是什麼意思", "為什麼這裡編譯器推不出來"]
  },
  {
    "id": "collab-c13",
    "code": "FIREFIGHTER",
    "skeleton": {
      "turns": 4,
      "interrupts": 1,
      "planMode": false,
      "tools": ["read×3", "bash×4", "edit×1"]
    },
    "firstMessage": "production 掛了 ⟦log⟧ 快",
    "samples": ["還是 500", "好了！先這樣"]
  },
  {
    "id": "collab-c14",
    "code": "FIREFIGHTER",
    "skeleton": { "turns": 3, "interrupts": 0, "planMode": false, "tools": ["bash×3", "edit×2"] },
    "firstMessage": "⟦log⟧",
    "samples": ["又出現 ⟦log⟧"]
  },
  {
    "id": "collab-c15",
    "code": "FIREFIGHTER",
    "skeleton": {
      "turns": 5,
      "interrupts": 0,
      "planMode": true,
      "tools": ["read×2", "bash×2", "edit×1"]
    },
    "firstMessage": "救命，CI 全紅，build 壞掉了 ⟦log⟧",
    "samples": ["是 lockfile 的問題嗎", "好，過了"]
  },
  {
    "id": "collab-c16",
    "code": "PLANNER",
    "skeleton": { "turns": 5, "interrupts": 0, "planMode": true, "tools": ["read×6", "edit×4"] },
    "firstMessage": "先別寫 code，列出把 auth 換成 OAuth 的步驟",
    "samples": ["第三步可以拆開嗎", "好，照計畫做"]
  },
  {
    "id": "collab-c17",
    "code": "PLANNER",
    "skeleton": { "turns": 4, "interrupts": 0, "planMode": false, "tools": ["read×3"] },
    "firstMessage": "我想比較兩種資料表設計，先討論再動手",
    "samples": ["那正規化的版本缺點是什麼", "OK，寫成規格給我看"]
  },
  {
    "id": "collab-c18",
    "code": "PLANNER",
    "skeleton": { "turns": 3, "interrupts": 0, "planMode": true, "tools": ["read×4", "write×1"] },
    "firstMessage": "幫我規劃這個 migration，不要直接改",
    "samples": ["計畫可以，開始吧"]
  },
  {
    "id": "collab-c19",
    "code": "RUBBER_DUCK",
    "skeleton": { "turns": 5, "interrupts": 0, "planMode": false, "tools": [] },
    "firstMessage": "我想想……這個 bug 只有在第二次登入才出現，好像是因為 session 沒清掉",
    "samples": [
      "不對，清了，那是 cookie？",
      "喔我知道了，是 middleware 的順序",
      "好我自己去改，謝啦"
    ]
  },
  {
    "id": "collab-c20",
    "code": "RUBBER_DUCK",
    "skeleton": { "turns": 4, "interrupts": 0, "planMode": false, "tools": ["read×1"] },
    "firstMessage": "先講一下我現在的想法：快取放 edge 好像比較快，但失效很難處理",
    "samples": ["如果改成 stale-while-revalidate……", "嗯，這樣其實就解決了"]
  },
  {
    "id": "collab-c21",
    "code": "RUBBER_DUCK",
    "skeleton": { "turns": 3, "interrupts": 0, "planMode": false, "tools": ["read×2"] },
    "firstMessage": "我在整理這週要做的事，你聽我說就好",
    "samples": ["第一件是重構 parser，第二件……", "好，寫出來就清楚了"]
  }
]
```
