# no-agent：沒有 agent

在終端機自己跑 npx：模組只有 git、shell、leaks（leaks 只掃到 shell history），`meta.agent = 0`。GitHub 已登入。

## 預期 story

| Story                                                                  | 結果         | 理由                                                   |
| ---------------------------------------------------------------------- | ------------ | ------------------------------------------------------ |
| prologue-computing                                                     | 顯示         | 永遠顯示                                               |
| first-answer                                                           | 顯示         | 只有第一個 commit；第一次請 agent 那句省略             |
| year-in-answers                                                        | 顯示         | 388 commits；第 42 個 commit 在 1/29；沒有第 42 則訊息 |
| universe-composition                                                   | 顯示         | 5 種語言 → 巴別魚                                      |
| tech-age                                                               | 顯示         | 語言＋指令（gcc、make、vim）                           |
| relationship-status                                                    | 顯示         | 預期「單身」：14 個 active repo 裡 11 個是今年新開     |
| answer-journeys                                                        | 顯示         | `mei-lin/leetcode-2026` 比對成功；另外兩個是私人       |
| command-playlist                                                       | 顯示         | gti 3 次；`truncated = true` 要加註                    |
| coding-place                                                           | 依 A4a 門檻  | 週末下午偏多，訊號可能不夠強 → 允許 `weak-signal`      |
| time-machine                                                           | 顯示         | 第一個 repo 2025 → 第 2 年                             |
| celebrity-match                                                        | 顯示         | ≥ 30 commits                                           |
| agent-lineup                                                           | 顯示（solo） | 「今年你幾乎都自己來」單頁                             |
| anger-reasons、collab-styles、agent-persona、three-whys、agent-verdict | 跳過         | `module-off`                                           |
| mostly-harmless                                                        | 顯示         | 1 把 GitHub token，來源 shell                          |
| universe-twin                                                          | 依後端       | git 向量即可                                           |
| bring-your-question、credits                                           | 顯示         | 永遠顯示                                               |

C 卡：沒有評語，改放 bring-your-question 寫下的問題；黑洞中央的數字改成 commit 數（答案數 fallback）。B 卡跳過，除非之後玩問卷。
