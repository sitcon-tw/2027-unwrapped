# C2b 第一幕（6–10）

- **Deps**：B1、B2、B3、B7、E1、**G1**。名人頁另外要等 **G2**，在那之前先接 A4b 的草稿資料，並在畫面上標成 draft。
- **先讀**：同 C2a，另外加上 `docs/design/illustration-briefs.md` 與 `apps/web/src/assets/illustrations/`。

## 你擁有的路徑

- `apps/web/src/stories/act1/{05-relationship,06-journey,07-command-playlist,08-place,09-time-machine,10-celebrity}/**`
- `apps/web/src/stories/act1/index.ts` 中屬於本任務的區段（只能 append）

## 範圍

1. **感情狀態**：從六型中選一型，搭配徽章。
2. **三個答案的旅程**：前三名 repo 的時間軸。私人 repo 一律顯示「一個私人 repo」。
3. **年度指令歌單**
   - 先用 `GuessThenReveal` 讓使用者猜自己最常打的指令。這是 interactive 頁，作答前要暫停計時。
   - 揭曉前 10 名，再加上打錯字的統計（例如 gti 31 次）。
4. **你的寫 code 地點**
   - 用 E1 做的插畫。
   - 關聯性不夠強時，`available` 回傳 false。
5. **時光機**：第一個 repo 的年份，加上歷年貢獻的小折線。
6. **最像你的名人**
   - 三張名人卡，附相似度和兩個理由。
   - 卡片的揭曉可以用 overshoot。
   - 文案寫「工作風格相似」，並註明這份配對不代表名人本人的觀點，也不是背書。
   - 名人卡只顯示：名字、`discipline`（例如「作曲家」）、`era`，全部直接取自 VM（C6a 已把它們放進 ViewModel）。絕不顯示 `country`、`region`，也不提生歿。
   - 理由只取 B3 給的（名人分數已知、且貢獻為正的特徵），再接上該名人的 `anecdote`。

## DoD 證據

與 C2a 相同。另外加上：

- 指令猜謎的互動測試：猜對、猜錯、不作答時的行為。
- 名人頁在 G2 定稿前後的兩種狀態截圖。
