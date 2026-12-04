# full：資料全開

五個模組全開，GitHub 已登入，也先玩過問卷（`quiz.json`）。判讀 agent 是 Claude Code。數字對齊 PLAN.md 與 CONCEPT.jpg。

| 項目             | 值                                                                                                          | 來源                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | -------------------- |
| commits          | 1,337                                                                                                       | git 0                |
| 最大的行星       | TypeScript 480‰（48%），共 7 種語言 → 巴別魚                                                                | git 7、8             |
| 午夜之後         | 580‰（58%）                                                                                                 | git 10               |
| 第一個 commit    | 2026-01-02 01:13 +08:00                                                                                     | git 5                |
| 第 42 個 commit  | 2026-02-03 01:42 +08:00                                                                                     | git 6                |
| 第一次請 agent   | 2026-01-05 10:24                                                                                            | agent 8              |
| 問題數           | 1,208                                                                                                       | agent 5              |
| 答案數           | 4,213（3,500 Claude Code + 713 Codex）                                                                      | agent 6              |
| 為什麼           | 7/120 ≈ 6%                                                                                                  | semantic 4           |
| 你確定嗎         | 23 次                                                                                                       | agent 16             |
| 推翻提議         | 58 次                                                                                                       | agent 17             |
| 最常生氣         | I_DIDNT_ASK 34/100 = 34%                                                                                    | semantic 0           |
| 凌晨 1–3 點      | 生氣率約為白天的 3 倍（依 agent 時段直方圖正規化）                                                          | semantic 1、agent 7  |
| 鬼打牆           | 11 輪                                                                                                       | agent 12             |
| 合作型態         | SUPERVISOR 13/32 ≈ 41%                                                                                      | semantic 3           |
| Agent 人格       | 預期 HDMI（字數 96、細節 640‰、情緒 90‰、短追問 310‰ 與中斷偏高、plan 137‰ 偏低）；門檻由 B3 的暫定常數決定 | agent 14、semantic 6 |
| 問卷結果         | LDMJ → 和 HDMI 差兩個字母（H/L、I/J）                                                                       | quiz.json            |
| Leak             | 23 把：7 把親手貼、16 把 agent 讀到；貼過 1 把 AWS、3 把 OpenAI；看過官方範例 key                           | leaks                |
| gti              | 31 次                                                                                                       | shell 2              |
| 技術年齡凶手     | make、vim 在前 10 名指令內                                                                                  | shell 1              |
| 感情狀態         | 三角戀（alternation 640‰）                                                                                  | git 18               |
| 旅程             | #1 `nat1an/unwrapped-demo`（公開，比對成功顯示名稱）；#2、#3 顯示「一個私人 repo」                          | git 19 + github      |
| 時光機           | 第一個 repo 2019 → 第 8 年                                                                                  | github               |
| 資料期間（B 卡） | Claude transcripts 11/05–12/05                                                                              | meta 6               |
| 名人相似度 87%   | 由 B3 的名人表與 μ/σ 決定，fixture 無法固定；snapshot 只檢查 6 個原始特徵                                   | —                    |

## 預期 story

21 個全部可用，不播 2.0。`coding-place` 取決於 A4a 門檻。`universe-twin` 取決於後端 `features.twins` 與使用者是否拒絕過；後端離線時跳過（`backend-unavailable`）。
