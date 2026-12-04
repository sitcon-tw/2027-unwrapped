# no-github：沒有登入 GitHub

payload 和 full 幾乎一樣，但判讀 agent 是 Codex（C 卡「來自 Codex 的評價」），nonce 不同（repo 雜湊也跟著不同），沒有 `github.json`，名字用自填暱稱。

## 預期 story

和 full 相同，除了：

| Story           | 結果                              | 理由                                               |
| --------------- | --------------------------------- | -------------------------------------------------- |
| time-machine    | 跳過                              | `no-github`                                        |
| answer-journeys | 顯示，但三個都是「一個私人 repo」 | 沒有公開 repo 清單可比對                           |
| year-in-answers | GitHub contributions 欄位為 null  | 只用 git                                           |
| celebrity-match | 顯示                              | 協作特徵（外部 PR 比例）為 null，只用其餘 5 個特徵 |
| agent-lineup    | Codex 排第一                      | usage 依訊息數排序                                 |
