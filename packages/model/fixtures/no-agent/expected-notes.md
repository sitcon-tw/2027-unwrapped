# no-agent：沒有 agent

在終端機自己跑 npx：模組只有 git、shell、leaks（leaks 只掃到 shell history），`meta.agent = 0`，耗時 12 秒。GitHub 已登入。

## 預期 story

| Story                                                                                               | 結果        | 理由                                                                                                     |
| --------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| prologue-computing                                                                                  | 顯示        | 「花了 12 秒」                                                                                           |
| first-answer                                                                                        | 顯示        | 只有第一個 commit；第一次請 agent 那段省略                                                               |
| year-in-answers                                                                                     | 顯示        | 388 commits；第 42 個 commit 在 1/29；沒有第 42 則訊息                                                   |
| universe-composition                                                                                | 顯示        | 5 種語言 → 巴別魚                                                                                        |
| tech-age                                                                                            | 顯示        | 5 種語言加 gcc、make、vim，可計分項目 ≥ 3                                                                |
| relationship-status                                                                                 | 顯示        | 預期「單身」：今年新開 11 個 repo（`git 18.1`）                                                          |
| answer-journeys                                                                                     | 顯示        | `mei-lin/leetcode-2026` 比對成功；另外兩個是私人                                                         |
| command-playlist                                                                                    | 顯示        | gti 3 次（剛好達到顯示門檻 3）；`truncated = true` 要加註                                                |
| coding-place                                                                                        | 依 A4a 門檻 | 週末比例偏高，可能是週末的咖啡廳，也可能 `weak-signal`                                                   |
| time-machine                                                                                        | 顯示        | 第一個 repo 2025 → 第 2 年                                                                               |
| celebrity-match                                                                                     | 顯示        | ≥ 30 commits                                                                                             |
| （2.0）                                                                                             | 顯示        | `soloInterlude = true`：「今年你幾乎都自己來」，接著直接進 X3                                            |
| agent-lineup、anger-reasons、collab-styles、agent-persona、universe-twin、three-whys、agent-verdict | 跳過        | `module-off`（沒有 agent）                                                                               |
| mostly-harmless                                                                                     | 跳過        | 第二幕在 2.0 後直接結束（storyboard X2）；leaks 資料只用在 Leak 小卡。B3 仍會產生 `mostly-harmless` 區塊 |
| bring-your-question、credits                                                                        | 顯示        | 永遠顯示                                                                                                 |

C 卡：沒有評語，改放 3.3 寫下的問題；黑洞中央的數字改成 commit 數（答案數備援）。B 卡跳過，除非之後玩問卷。Leak 小卡：貼上數 0（只有 shell 來源）→ 不產生。
