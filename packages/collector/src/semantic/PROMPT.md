# Prompt 第 2 步（語意判讀）定稿

C1 產生 prompt 時，只有勾選「語意分析」（`--modules` 含 `semantic`）才放這一步；關掉時整步拿掉，後面的步驟往前遞補。

## 定稿文字

```text
2. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔，先讀檔案裡 rubric 指向的判讀規則，再照任務檔的 output 格式把結果寫進 ~/.sitcon-unwrapped/labels/<任務>.json。只輸出規定的代碼與 3 句評語，不要引用原文，也不要寫進任何密鑰、路徑、repo 名稱或個資。
```

## 這一步背後的約定（給 C1 與審稿用，不進 prompt）

| 項目            | 內容                                                                                                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 任務檔          | `anger.json`、`sessions.json`、`questions.json`、`verdict.json`，由 `collect` 產生。只有使用者自己打的字，已遮罩成 `⟦code⟧`、`⟦log⟧`、`⟦secret⟧`、`⟦path⟧`，每則截到約 300 字並配隨機 id。                                                   |
| rubric          | 任務檔的 `rubric`（`verdict.json` 另有 `axesRubric`）是套件內 `rubrics/*.md` 的絕對路徑：`anger.md`、`collab.md`、`questions.md`、`verdict.md`、`persona-axes.md`。prompt 不寫 rubric 內容。                                                 |
| 輸出            | `labels/<任務>.json`。前三個任務是 `{ "<id>": "<CODE>" }`；`verdict.json` 是 `{ verdicts: [3 句], axes: { feeling, judging }, sentences: { id: PASS/REJECT }, profiles: { id: 代碼 } }`。每個任務檔的 `output.schema` 是完整的 JSON Schema。 |
| canary          | 每個任務都混了答案已知的項目。整體判對率 < 80% 時 `finalize` 拒絕並提示「判讀品質不足，請重跑」。                                                                                                                                            |
| finalize 會拒絕 | 缺 id、代碼不在 `codes.json`、評語不是剛好 3 句、任何一句超過 40 個 grapheme、含疑似密鑰、含 URL／路徑／email／@、含使用者 repo 或專案名稱。拒絕時列出原因，agent 修正 labels 後重跑 `finalize` 即可，不必重跑 `collect`。                   |
| agent 身分      | `finalize` 從環境變數判斷是哪個 agent（寫進 meta 1，C 卡顯示「來自 {agent} 的評價」）。使用者在終端機自己跑 `finalize` 時，`labels/verdict.json` 可以加 `"agent": "claude-code"`（`agents.json` 的 key）。                                   |
| 清理            | `finalize` 成功後刪除 `tasks/`、`labels/` 與 `semantic-key.json`。                                                                                                                                                                           |

## 為什麼這樣寫

- 「先讀 rubric」放在句首：定義全在鎖定版本的套件裡，prompt 只負責指路，社群可以稽核同一份 rubric。
- 「只輸出規定的代碼與 3 句評語」同時涵蓋三個分類任務、兩條人格軸與評語，不必逐一列舉。
- 「不要寫進任何密鑰、路徑、repo 名稱或個資」對應敏感資料三道關的第一道；第三道由 `finalize` 實際檢查。
