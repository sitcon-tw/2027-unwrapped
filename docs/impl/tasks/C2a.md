# C2a 序幕與第一幕（1–5）

- **Deps**：B1、B2、B3、B7、**G1**
- **先讀**：
  - `docs/impl/README.md`
  - `docs/design/storyboard.md`：本任務各頁，加上換幕卡
  - `docs/design/motion-grammar.md`
  - `packages/content/copy/act1.ts`
  - `PLAN.md`〈Stories〉序幕、第一幕
  - `apps/web/src/stories/engine/README.md`：B2 寫的使用說明

## 你擁有的路徑

- `apps/web/src/stories/act1/{00-prologue,01-first-answer,02-year-of-answers,03-universe,04-stack-age}/**`
- 在 `apps/web/src/stories/act1/index.ts` 中屬於本任務的匯出段落。C2b 也會改這個檔案，所以兩邊都只用 append 的方式加入自己的條目，並各自用註解標出區段。

## 範圍

1. **序幕：你的 Agent 們運算中**
   - 進度條寫著「預計完成：750 萬年」，2 秒後跳到 100%。
   - 宇宙在這一頁從無到有成形。
2. **第一個答案**：今年第一個 commit 與第一次請 agent 的時間。
3. **一年份的答案**：commit 數、活躍天數、改動行數，加上第 42 個 commit 的彩蛋。
4. **你的宇宙組成**：語言畫成行星，大小依占比；寫五種以上語言的人拿到巴別魚徽章。宇宙場景要真的長出這幾顆行星。
5. **技術年齡**：年份做 count-up，揭曉「凶手」。
6. **第一幕的換幕卡（EXPLORE）**。

## 要求

- **`/story` 整合由本任務負責**：B2 的 `routes/story/story-page.tsx`（StoryPage）目前是空殼。請接上：
  - 從 B8 store 讀出 payload、github、quiz，交給 B3 的 `buildViewModel` 算出 VM；
  - 服務用 B8 的 `useStoryServices()`；
  - 宇宙用 B1 的 renderer，做成全頁的持續背景；
  - 故事清單來自 `stories/registry.ts`。
  - 沒有 payload 時導回首頁。
  - 這個整合可以修改 `apps/web/src/routes/story/**`。

- 每一頁都實作完整的 `StoryDefinition`：`available`、`scene`、`prepare`、`Component`、`shareFrame`、`announce`，全部照 storyboard 的元素表與時間軸。
- 頁面內的所有動畫都綁在 `progress` 上；退場要比進場快；往回翻時方向反轉。
- 數字用 `CountUp`，文字用 `KineticText`。
- 資料不足時依 storyboard 的跳過規則處理。

- story 元件只能在 `props.active === true` 時啟動副作用（網路、analytics、自動 focus、progress 以外的計時器）。下一張 story 會先在背景 mount，那時 `active` 是 false。

## DoD 證據

- 每一頁用 iPhone 15 profile 錄影，`full` fixture 與 `sparse` fixture 各一份。
- 每一頁在 `progress` 為 0.1、0.5、0.9 時各截一張圖，並和 storyboard 的時間軸對照。
- 5 個 fixture 下的 `available` 測試。
- 每一頁的 `shareFrame` 匯出的 PNG。
- reduced-motion 錄影一份。
