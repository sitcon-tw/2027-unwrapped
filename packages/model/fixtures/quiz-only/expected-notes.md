# quiz-only：只做問卷

沒有 payload（`payload.json` 是 `null`），沒有 GitHub。只有 `quiz.json`：LAFJ「許願池」，第 13 題寫了問題。

## 預期 story

| Story               | 結果           | 理由                                                                                        |
| ------------------- | -------------- | ------------------------------------------------------------------------------------------- |
| prologue-computing  | 顯示           | 永遠顯示                                                                                    |
| agent-persona       | 顯示（問卷版） | `basis = 'quiz'`                                                                            |
| bring-your-question | 顯示           | 預填第 13 題的問題                                                                          |
| credits             | 顯示           | 永遠顯示                                                                                    |
| 其他 17 個          | 跳過           | `module-off`（沒有 payload）或 `no-github`；`agent-lineup` 也跳過，因為 solo 頁需要 payload |

卡片：B 卡（問卷版）與 C 卡（問卷版，放第 13 題的問題，沒有黑洞數字與三個為什麼）。A 卡、Leak 小卡跳過。
