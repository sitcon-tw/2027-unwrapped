# quiz-only：只做問卷

沒有 payload（`payload.json` 是 `null`），沒有 GitHub。只有 `quiz.json`：LAFJ「許願池」，第 13 題寫了問題。

## 預期

- **不播 stories**（storyboard P0：問卷版不播 stories）。21 個 section 全部是 `module-off`，`soloInterlude = false`。
- 流程：Q0–Q14 → 卡片頁。
- Q14 與 B 卡的四軸用 `AxisPosition { kind: 'quiz', highVotes }`：energy 0、detail 1、tone 2、process 2。
- 卡片：B 卡（問卷版）與 C 卡（問卷版，放第 13 題的問題，沒有黑洞數字與三個為什麼）。A 卡、Leak 小卡不產生。
