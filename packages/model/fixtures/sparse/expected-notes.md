# sparse：資料稀疏

只開 git 與 agent，11 月底才開始：12 個 commit、1 種語言、30 則訊息、4 個 session。沒有 shell、semantic、leaks，沒有 GitHub，`meta.agent = 0`。測試每個門檻的「不足」那一側。

## 預期 story

| Story                                       | 結果   | 理由                                                |
| ------------------------------------------- | ------ | --------------------------------------------------- |
| prologue-computing                          | 顯示   |                                                     |
| first-answer                                | 顯示   | 11/20 15:30 第一個 commit；11/28 第一次請 agent     |
| year-in-answers                             | 顯示   | 第 42 個 commit 與第 42 則訊息都是 null，彩蛋不出現 |
| universe-composition                        | 顯示   | 1 顆行星（JavaScript 90%），沒有巴別魚              |
| tech-age                                    | 跳過   | `too-little-data`：只有一個有誕生年的項目           |
| relationship-status                         | 跳過   | `too-little-data`：< 30 commits                     |
| answer-journeys                             | 跳過   | `too-little-data`：< 30 commits                     |
| command-playlist                            | 跳過   | `module-off`                                        |
| coding-place                                | 跳過   | `too-little-data`：< 50 個事件                      |
| time-machine                                | 跳過   | `no-github`                                         |
| celebrity-match                             | 跳過   | `too-little-data`：< 30 commits                     |
| agent-lineup                                | 顯示   | 1 個 agent，資料期間 11/28–12/01                    |
| anger-reasons、collab-styles、agent-verdict | 跳過   | `module-off`（semantic）                            |
| mostly-harmless                             | 跳過   | `module-off`                                        |
| agent-persona                               | 顯示   | transcript 訊息 30 ≥ 20                             |
| universe-twin                               | 依後端 |                                                     |
| three-whys                                  | 跳過   | `too-little-data`：問題 9 < 20                      |
| bring-your-question、credits                | 顯示   |                                                     |
