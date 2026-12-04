# sparse：資料稀疏

只開 git 與 agent，11 月底才開始：12 個 commit、1 種語言、30 則訊息、4 個 session、9 個問題。沒有 shell、semantic、leaks，沒有 GitHub，`meta.agent = 0`，耗時 8 秒。測試每個門檻的邊界。

## 預期 story

| Story                                       | 結果   | 理由                                                                                          |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------- |
| prologue-computing                          | 顯示   | 「花了 8 秒」                                                                                 |
| first-answer                                | 顯示   | 11/20 15:30 第一個 commit；11/28 第一次請 agent                                               |
| year-in-answers                             | 顯示   | 第 42 個 commit 與第 42 則訊息都是 null，彩蛋不出現                                           |
| universe-composition                        | 顯示   | 1 顆行星（JavaScript 90%），沒有巴別魚                                                        |
| tech-age                                    | 跳過   | `too-little-data`：只有 1 個可計分項目（< 3）                                                 |
| relationship-status                         | 跳過   | `too-little-data`：< 30 commits                                                               |
| answer-journeys                             | 顯示   | 1 個私人 repo；最長連續 3 天（剛好達到標示門檻）                                              |
| command-playlist                            | 跳過   | `module-off`                                                                                  |
| coding-place                                | 跳過   | `weak-signal`                                                                                 |
| time-machine                                | 跳過   | `no-github`                                                                                   |
| celebrity-match                             | 跳過   | `too-little-data`：< 30 commits                                                               |
| agent-lineup                                | 顯示   | 1 個 agent，資料期間 11/28–12/01；沒有第 42 則                                                |
| anger-reasons、collab-styles、agent-verdict | 跳過   | `module-off`（semantic）                                                                      |
| mostly-harmless                             | 跳過   | `module-off`                                                                                  |
| agent-persona                               | 顯示   | transcript 訊息 30，剛好不小於門檻 30                                                         |
| universe-twin                               | 依後端 | 有 agent 資料                                                                                 |
| three-whys                                  | 顯示   | 有 agent 就顯示；9 個問題，語意關閉 → 「為什麼」用詞庫（1 / 9），反問 0 次、推翻 0 次照樣顯示 |
| bring-your-question、credits                | 顯示   |                                                                                               |
