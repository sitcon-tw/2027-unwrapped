# Unwrapped 實作守則（每個 worker 開工前必讀）

這個專案由一位 coordinator 和多位 Orca worker 平行實作。每個任務都有一份 spec：`docs/impl/tasks/<ID>.md`。

開工前依序閱讀：

1. 本檔。
2. 你的任務 spec。
3. spec 指定的 `docs/impl/PLAN-impl.md` 章節（實作計劃）與 `PLAN.md` 章節（產品設計，功能定義以它為準）。

視覺依據依序是：`CONCEPT.jpg`、`docs/brand/vi-spec.md`、`docs/brand/theme-copy.md`。原始 KV 檔如果已經放進 `assets/kv/` 也可以參考，但它們不一定存在。

## 1. 工作範圍與 git

- **只改 spec「你擁有的路徑」裡的檔案。** 如果需要改別的地方，例如共用型別、其他套件，或新增依賴，先用 Orca 的 `ask` 問 coordinator，等回覆再繼續。
- **在自己的分支上 commit。** 使用 Conventional Commits，例如 `feat(codec): …`、`test(model): …`。小步提交。
- **不 push，不 merge main，不改 git 設定。** 合併由 coordinator 負責。
- **commit、PR 或任何文件都不能出現 Claude、Claude Code 或 Anthropic 的署名。** 這包括 `Co-Authored-By`、「Generated with」、🤖 等標記。作者用 repo 既有的 git 身分。
- **Lockfile 衝突**：`pnpm-lock.yaml`、`Cargo.lock`、產生出來的 `openapi.json` 一律以 main 為準，再重新產生。
- **不要碰**：別人擁有的路徑、`docs/impl/**`（coordinator 擁有）、`PLAN.md`、`CONCEPT.jpg`。

## 2. 指令

| 用途 | 指令 |
| --- | --- |
| 安裝 | `pnpm install` |
| 前端與 TS 套件 | `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` |
| 單一套件 | `pnpm --filter <name> <script>` |
| E2E | `pnpm --filter web e2e`（Playwright，iPhone 15 與 Pixel 7 profile） |
| Rust | `scripts/cargo.sh fmt --check && scripts/cargo.sh clippy --all-targets -- -D warnings && scripts/cargo.sh test` |
| 資料庫 | `docker compose up -d db`；Postgres 17，`DATABASE_URL` 見 `.env.example` |

S0 完成之前，這些指令可能還不存在。如果你就是 S0，負責把它們建立起來。

**Rust 一律透過 `scripts/cargo.sh` 執行，絕對不要直接呼叫 `cargo`。** 這台機器的記憶體很少，又有好幾個 agent 同時在跑，不加限制的 Rust 編譯可能讓整台機器當掉。這個 wrapper 會做四件事：

- 用一把全機共用的鎖，讓 cargo 一次只跑一個。
- 讓所有 worktree 共用同一個 target 目錄，依賴只需要編一次。
- 用 systemd scope 限制資源：記憶體上限 2G，CPU 上限 200%。
- 把 nice 與 ionice 調到最低優先。

等鎖時會停在那裡，這是正常的，不要繞過。

**Vitest 的 worker 上限是 3**（各個 `test` script 都已加上 `--maxWorkers=3`）。不要拿掉這個參數，也不要直接用 `npx vitest`，以免一次 fork 12 個 worker。

**重型 JS 指令一律透過 `scripts/heavy.sh` 執行。** 例如 `scripts/heavy.sh pnpm lint`、`scripts/heavy.sh pnpm test`、`scripts/heavy.sh pnpm --filter web e2e`。整個 repo 的 type-aware ESLint 會用到 1GB 以上的記憶體，heavy.sh 會讓這類指令全機一次只跑一個，並限制記憶體在 2.5G。開發過程中只 lint、測試自己的路徑（例如 `pnpm exec eslint <你的路徑>`、`pnpm --filter <pkg> test`），全 repo 的指令留到最後透過 heavy.sh 跑一次。

其他可能吃大量資源的指令也要自我節制，例如一次開很多個瀏覽器的 Playwright，或大量的 property test：Playwright 的 `workers` 設為 1 或 2，必要時前面加 `nice -n 19`。

## 3. 設計紀律

1. **元素都要有理由。** 畫面上的每個元素都必須出現在 `docs/design/storyboard.md`，並附上「為什麼在這裡」。storyboard 沒列的元素不能加；需要新增時，先 `ask`。
2. **文案只放在 copy deck。** 文案一律寫在 `packages/content/copy/*.ts`，每條都有字數上限。元件裡不准有 CJK 字面字串，lint 規則 `unwrapped/no-cjk-literal` 會擋下來。能靠版面、圖形或數字表達的就不要寫字，標籤要短，不重複畫面已經表達的資訊。
3. **樣式只用 token。** 只用 Tailwind `@theme` 的 token，也就是 VI 的六色、字型與動態 token。`@shadcn/lint` 的規則全部是 error：不准用 raw 顏色、arbitrary 值、inline style，也不准動態組 class。只有 `@theme` 檔案（`apps/web/src/styles/theme.css`）由 A2 擁有。

   `style` 只能用來綁定 Motion 的 MotionValue，而且只限這些屬性：`opacity`、`transform`、`transform-origin`、`x`、`y`、`scale`、`scaleX`、`scaleY`、`rotate`、`pathLength`。由資料決定的尺寸、位置，一律透過 CSS custom property（`--*`）傳入，再由 class 使用。lint 會擋下其他屬性。
4. **動態文法**（細節見 PLAN-impl §2.3）：
   - 只動 transform 與 opacity。
   - 進場慢、退場快。
   - 數字用 `tabular-nums` 做 count-up。
   - 慶祝型揭曉才允許 overshoot。
   - story 內的時間軸要綁在 engine 的 progress MotionValue 上。
   - 支援 reduced-motion。
   - 計時絕不依賴 CSS 動畫的結束事件。
5. **手機優先。** 以 375×812 與 390×844 為基準，再確認桌面不會壞。觸控目標至少 44px，並處理好 safe-area。
6. **42 只是線索。** 不要做成大字報。

## 4. 隱私與安全紀律

- collector 永遠不能把原文、路徑、repo 名稱或密鑰放進 payload。測試必須用 canary 證明這一點。
- 前端不能把任何年度回顧的資料送進 GTM 或 Pixel，只能透過 `analytics.track` 送白名單事件。
- 刪除用的 token 不能存在 localStorage，因為 sitcon.org 的所有頁面共用同一個 origin。
- 後端不能存 GitHub token，也不能把它寫進 log。CORS 只允許白名單 origin，而且不帶 credentials。
- 使用者提供的文字（評語、問題）一律當成不可信資料：渲染前先跳脫，並限制長度。

## 5. 驗證證據與回報

- 證據（截圖、錄影、trace、報告）放在 worktree 的 `evidence/<ID>/`。這個資料夾已在 `.gitignore`，不要 commit。
- 行動版截圖或錄影用 Playwright 產生，profile 至少涵蓋 iPhone 15。
- 完成時依 Orca worker 協議回報（`worker_done`），內容包含：
  1. 一段摘要。
  2. 改了哪些檔案。
  3. 實際跑過的指令與結果（貼最後幾行）。
  4. spec 裡 DoD 逐項打勾，附上證據的絕對路徑。
  5. 已知問題，以及做了哪些決定，需要 coordinator 確認。
- 做不到的項目要明說，不能省略。
