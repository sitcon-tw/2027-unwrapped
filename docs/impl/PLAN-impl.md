# Unwrapped：SITCON 2027 程式人年度回顧 實作計劃

## Context

`2027-unwrapped/` 目前只有 `PLAN.md`（設計提案）與 `CONCEPT.jpg`（A、B、C 三張分享卡示意稿），沒有任何 commit。這份計劃要把 PLAN.md 描述的整個系統做出來，分成三塊：

- **本機 collector**：用 `npx` 執行，產生 `SC42.1.…` 字串。
- **瀏覽器網站**：解碼字串，播 21 個 stories，產生分享卡。
- **Rust 後端**：只處理使用者勾選後才上傳的功能。

### 使用者的要求

- 全站要有絲滑的動畫與合理的 transition。
- stories 針對手機最佳化，像真的限動一樣，並參考現有 Wrapped 的動法。
- 每個元素都要能回答「為什麼在這裡」。
- 避免多餘文字，讓版面說話。
- 技術棧：React、Base UI（以 KV 風格化）、Tailwind CSS、`@shadcn/lint`。
- 後端用 Rust，獨立部署。前端可以選擇後端 base URL，CORS 要嚴謹處理。
- 用 `/orchestration`（Orca workers）分階段平行執行，並確保每個工作都被完整驗證。

### 已定決策

- 不設上線日期，依品質與相依順序推進。
- 資料庫用 PostgreSQL。
- 前端放在獨立子網域（2026-12-05 改；原本是 sitcon.org 子路徑），base path 仍可設定。
- 介面只做 zh-TW。

---

## 1. 架構與技術選型

```
2027-unwrapped/
├─ apps/web/            React SPA：流程、stories、分享卡
├─ packages/codec/      SC42 格式：CBOR、deflate-raw、base64url、CRC-32（web 與 collector 共用）
├─ packages/model/      型別契約與純函式：payload + GitHubSnapshot → ViewModel
├─ packages/content/    資料表、名人、字典、rubric；copy/{flow,act1,act2,act3,cards,quiz,optin}.ts
├─ packages/collector/  @sitcon/unwrapped CLI（Node ≥20，單檔 bundle、零 runtime 依賴）
├─ crates/api/          Rust 後端
├─ tools/calibrate/     試玩校準腳本
├─ assets/kv/           從 Drive 匯入的主視覺、LOGO、VI 規範
└─ docs/{contracts,design,impl/tasks}/
```

以下版本是 2026-12-04 查證的結果：

| 層 | 選型 |
| --- | --- |
| 前端 | React 19.3、Vite 8.4、TypeScript、TanStack Router 1.170（code-based routes，`basepath` 讀 `VITE_BASE_PATH`） |
| UI | `@base-ui/react` 1.9：先用 `pnpm dlx shadcn@latest init -t vite` 產生（Base UI 已是預設），再全部改成 KV 風格 |
| 樣式 | Tailwind 4.3：VI 六色、字型、動態 token 都寫在 `@theme` |
| Lint | ESLint 9 flat config，加上 `@shadcn/lint` 的 6 條規則，全部設為 error。另外加 jsx-a11y（shadcn lint 沒有 a11y 規則）、typescript-eslint、react-hooks、Prettier，以及自訂的「元件內禁止 CJK 字面字串」規則 |
| 動畫 | `motion` 先釘 `^14`（15.0 今天才發布），用 `LazyMotion` 加 `m` 元件 |
| 字型 | UI 用 `@fontsource-variable/noto-sans-tc`，按需載入 unicode-range 切片。分享卡匯出另外準備 700 與 900 的靜態字重作為 fallback |
| 背景 | 自寫 WebGL2 halftone shader，不引入 three.js |
| 測試 | Vitest（含 browser mode）、Playwright（iPhone 15 與 Pixel 7 profile） |
| 後端 | axum 0.8、utoipa-axum `OpenApiRouter`、tower-http `CorsLayer`、sqlx（Postgres，搭配 `sqlx::test`）、resvg/usvg（文字轉路徑）、askama、tower_governor（`SmartIpKeyExtractor` 搭配受信任的 proxy）、reqwest、tracing（敏感欄位遮罩） |

## 2. 關鍵設計

### 2.1 契約先行（A0）

平行開工之前，先把以下介面凍結。worker 只照著契約和 fixture 開發，不必等彼此。

- **story 資料矩陣**：21 個 story、5 種卡片、問卷各自需要哪些 payload 欄位與 GitHub 欄位。需要特別列出的欄位：
  - 第 42 則訊息的時間
  - `gti` 這類打錯字的次數
  - 「為什麼」與「你確定嗎」的次數
  - 是否貼過官方範例 key
  - 判斷寫 code 地點用的特徵
  - 產生結果的 agent 名稱
  - 私人 repo 用加鹽雜湊表示，web 只有在比對到公開 repo 時才顯示名稱
- **`payload.cddl` 與字典**：指令、副檔名、模型、工具、分類代碼都換成 id。字典放在 codec 裡，和 schema 一起標版本。
- **`packages/model/src/types.ts`**：
  - `GitHubSnapshot`
  - `ViewModel`
  - `StoryDefinition {id, act, duration|'interactive', available, scene, prepare, Component, shareFrame, announce}`
  - `UniverseScene` 與 `renderOffscreen`
  - `CardTemplate` 與 `composeCard(template, data, size) → Blob`
  - 全域 store 的各個 slice
  - `analytics.track` 的白名單事件
- **五個 fixture 角色**：資料全開、沒有 agent、沒有 GitHub、只做問卷、資料稀疏。
- **`docs/contracts/openapi.yaml`**：列出所有端點。前端的 client 型別由它產生；後端在 CI 裡把自己產生的 OpenAPI 和它比對。

### 2.2 Collector

指令是 `collect --modules … --emails … --nonce …`，之後跑 `finalize`。各資料來源的讀法依本機實測的格式：

- **git**
  - 找 repo：`find ~ -maxdepth 4`，略過 `node_modules`、`.cache`、`.cargo` 等目錄，用 `-name .git`（不加 `-type d`）。再補上 agent transcript 裡出現過的 `cwd`。使用者可以用 `--root` / `--exclude` 覆寫。
  - 每個 repo 執行 `git log --all --no-merges --use-mailmap --author=… --since --until --numstat --no-renames --format='%x1e%H%x1f%aI%x1f%ct%x1f%aE'`。
  - 依 `%H` 跨 repo 去重；略過 lock 檔與 vendored 檔。
  - prompt 產生的 email 清單一律包含 `…@users.noreply.github.com`。
- **Claude Code**
  - 讀 `~/.claude/projects/*/*.jsonl` 與 `subagents/`。紀錄依 `uuid` 去重，token 依 `message.id` 去重。
  - 判斷「人打的訊息」：優先看 `promptSource∈{typed,queued}`、`origin.kind=='human'`、`turnOrigin=='human'`。舊版紀錄沒有這些欄位時，改看三件事：content 是字串、沒有 `isMeta` 或 `isCompactSummary`、開頭不是系統注入的標籤。
  - 中斷：`interruptedMessageId`。plan mode：`permissionMode=='plan'`。
  - transcript 只保留約 30 天，所以全年的提問數與時段改用 `~/.claude/history.jsonl`，而且只讀 timestamp。
- **Codex**
  - 讀 `sessions/YYYY/MM/DD/rollout-*.jsonl` 與 `archived_sessions/`。
  - 只算 `thread_source∈{user,null}` 的對話；人的回合數用 `task_started` 計算，依 `turn_id` 去重。
  - 模型從 `turn_context` 讀；plan mode 是 `collaboration_mode.mode=='plan'`；中斷是 `turn_aborted`。
- **Shell**
  - 支援 fish（`- cmd:` 與 `when:`）、zsh 的 extended 格式、bash（只有出現 `#epoch` 行時才有時間）。
  - 只保留指令名稱。打錯字的判斷，用它和常用指令的編輯距離。
- **Leak Receipts**
  - vendor 上游的 `gitleaks.toml`（MIT），在 build 時轉成 JS RegExp：開頭的 `(?i)` 改成 flag，轉不了的規則列成報告。
  - 先用 `keywords` 篩選，再算 entropy。
  - 來源分成兩種：使用者自己貼的，和 agent 在 tool_result 讀到的。

**絕不讀的欄位**：`toolUseResult`、`lastPrompt`、`aiTitle`、`api-request*`、`attachment.attachment`、`pr-link`、`file-history-*`。訊息原文只有一個例外：語意任務的抽樣，而且要先遮罩。

**語意任務**：

- 任務檔裡的程式碼與 log 換成佔位符，密鑰先遮罩，每則截到約 300 字，配上隨機 id，並混入 canary 訊息。
- finalize 檢查每個 id 都有標籤、代碼都在範圍內、canary 判對；評語必須 ≤40 字，且不含密鑰。檢查完就刪掉任務檔。

**產出**：

- `sc42.txt`：寫檔，並複製到剪貼簿（pbcopy、wl-copy、xclip 或 clip.exe）。
- ASCII 星系：藏著 42。

**測試**：

- fixture 家目錄裡埋 canary（假密鑰、假路徑、假 repo 名），斷言它們絕不出現在 payload 裡。

### 2.3 動態系統：stories 的絲滑從哪裡來

1. **一個從頭到尾存在的宇宙**
   - 全螢幕 WebGL2 canvas 永不 remount。換 story 時只 tween 場景參數，約 900ms：鏡頭、密度場、行星、軌道、黑洞、調色盤。背景永遠不會硬切。
   - halftone 在 fragment shader 的格點上計算：暗處畫空心圈，亮處畫實心點或葉形。commit 用 instanced points，一個 commit 一顆。
   - 種子是 `hash(GitHub login 或暱稱 + 2026)`，某條軌道座標藏著 042°。
   - 效能：
     - 內部以 0.5–0.75 倍解析度渲染，DPR 上限 2。
     - 量前 60 幀，平均超過 20ms 就降低品質。
     - 處理 context lost。
     - 分頁隱藏或 reduced-motion 時停止渲染。
     - 不支援 WebGL2 時，改用靜態圖。
2. **前景的動態文法**（A2 寫成 token，storyboard 必須遵守）
   - **進場**：逐行或逐字（CJK 用 `Intl.Segmenter`）上浮並淡入，y 從 24 到 0，stagger 40–60ms。
   - **退場**：200–250ms，比進場快。往回翻時方向反轉。
   - **數字**：count-up 0.8–1.5s，ease-out，`tabular-nums`。主數字先落定，標籤後到。
   - **彈簧**：一般用不過衝的彈簧。只有慶祝型揭曉（類型代碼、名人）才允許 overshoot。
   - **換幕**：進度條和宇宙調色盤一起換色（Orbit Blue → Lavender → Signal Pink），並出現 1.6s 的幕卡（EXPLORE、CONNECT、QUESTION）。
   - **時間軸**：story 內的所有動畫都綁在 engine 的 progress MotionValue 上。長按暫停時一起凍結，Playwright 也能精準重現同一幀。
   - **效能守則**：只動 transform 與 opacity。`will-change` 只給目前和下一張。`prepare()` 先 `document.fonts.load` 該 story 的文字，並 `img.decode()` 圖片，避免動畫中途閃字。
   - **Reduced motion**：只用 crossfade，數字直接顯示最終值，宇宙定格。計時仍由 JS 時鐘控制。
3. **StoryPlayer**（數值參考 zuck.js、react-insta-stories 的原始碼與 Spotify 的 bug 經驗）
   - **畫面**：`fixed inset-0`、`100dvh`、`viewport-fit=cover` 加 safe-area、`overscroll-behavior:none`。
   - **進度條**：依幕分組上色，用 `scaleX` 繪製。
   - **點擊**：左 1/3 回上一張，其他位置下一張。250ms 內放開才算點擊。
   - **長按**：≥200ms 暫停，≥600ms 隱藏介面。
   - **滑動**：
     - 下滑超過 120px 或快速甩動，關閉 stories。
     - 水平滑動切換幕；從螢幕邊緣起手的水平滑動忽略，留給 iOS 的返回手勢。
     - 上下 80px 是介面區，不觸發點擊。
   - **事件處理**：
     - 一律用 Pointer Events，搭配 `touch-action:none`。
     - 需要 `preventDefault` 時，自己註冊 `{passive:false}` 的 listener。
     - 關閉長按選單與文字選取（`-webkit-touch-callout`、`user-select`、`contextmenu`）。
     - 輸入框聚焦時停用所有手勢。
   - **iOS 返回手勢**：開啟 stories 時 push 一筆 history，邊緣返回手勢就只會關掉 stories。
   - **計時**：
     - 用 rAF 的 timestamp 差計時，每幀最多算 100ms；`visibilitychange` 時暫停。
     - 絕不靠 CSS 動畫結束來推進。Spotify 2021 年就曾因此在 Android 關閉系統動畫時狂跳頁。
   - **鍵盤與無障礙**：←、→、空白鍵、Esc 都能操作；要有暫停鈕（WCAG 2.2.2）；換頁時用 `aria-live` 播報。
   - **每張的時長**：數據卡 6–8s，揭曉卡 8–12s；互動卡等作答完才前進。
   - **換頁**：用 `AnimatePresence`，`custom` 傳方向，搭配 `mode="popLayout"`。View Transitions 只用在「stories 收成分享卡」這一次性的 morph，並先做 feature check。
4. **元素紀律**
   - `docs/design/storyboard.md` 對每個畫面列出：
     - 一句話意圖
     - 主角元素
     - 每個元素的理由
     - 時間軸（ms）
     - 跳過規則
     - 分享框
   - storyboard 沒列的元素，實作時不能加。
   - 文案只寫在 copy deck 裡，每條都有字數上限，並靠自訂 lint 規則強制。

### 2.4 分享卡

- **繪製**：只用 Canvas 2D。DOM 截圖庫會把 104 個字型切片全部內嵌，在 iOS 上也不穩定；satori 則太重。
- **流程**：
  1. 宇宙在離屏 canvas 畫成 1080×1920 或 1080×1350。
  2. 疊上排版：先 `document.fonts.load` 該段文字，斷行用 `Intl.Segmenter` 加禁則。
  3. 如果 iOS 不支援 `ctx.letterSpacing`，改成手動調整字距；variable font 若有問題，退回靜態字重。
- **所見即所得**：畫面上顯示的就是那張 canvas。
- **時機**：
  - PNG 在最後一張 story 播完後的 idle 時段預先產生。
  - 按下分享時，在 click handler 裡同步呼叫 `navigator.share({files})`。不支援就改成下載，或讓使用者長按存圖。
- **卡片種類**：A、B、C 三張主卡依 CONCEPT.jpg 製作，另外還有 Leak 小卡、社群卡，以及每個 story 的分享框。
- **導向**：每個 story 的分享網址都只是首頁加 `utm_content=story-<id>`，網址裡不帶任何個人資料。
- **行動呼籲**：1/15 23:59 之前導向投稿，之後導向索票。
- **伺服器產圖**：OG（1200×630）與 README 卡（495×195）由伺服器自己的模板產生，裡面的 CJK 用完整的 Noto Sans TC 轉成路徑。README SVG 的 `Cache-Control` 設短一點，因為 GitHub camo 會快取。

### 2.5 後端、CORS、選擇後端、OAuth、追蹤

**端點**（`/v1`）

| 群組 | 端點 |
| --- | --- |
| 基本（A3） | `health`、`meta`（版本、功能旗標、`github_client_id`）、`github/token`、`github/revoke` |
| 分享卡（B6a） | `cards` 的建立與刪除、`readme.svg`、`og.png`、`/s/:id`（帶 OG meta 的 HTML，轉址並附 UTM） |
| 社群功能（B6b） | 宇宙雙胞胎（勾選 18+、城市、cosine 配對、送一個字典內的指令）；社群卡（需要 GitHub 登入才能加入，依 HMAC(github id) 去重，未滿 10 人回 404）；問題牆（送出、審核、SSE、admin token）；purge（2027-03-13 23:59 台北時間） |

- 刪除用的 token 只回傳一次，伺服器只存雜湊。
- `github/token` 換到 token 後原樣交給前端，伺服器不儲存、不寫 log。

**CORS**

- origin 白名單用環境變數 `CORS_ALLOWED_ORIGINS`，精確比對 scheme、host 與 port，啟動時驗證；production 拒絕 `*`。
- 只允許 GET、POST、DELETE 三種方法，以及 `content-type`、`authorization` 兩個標頭。
- `expose` 只開 `retry-after` 與 `x-request-id`；`max-age` 設 600。
- 不允許 credentials，全站不用 cookie。
- 公開資源（`/s/:id`、svg、png）加上 `Cross-Origin-Resource-Policy: cross-origin`；SVG 另加 `CSP default-src 'none'`。
- 整合測試涵蓋這些情況：允許與不允許的 origin、沒有 Origin、方法不符、標頭不符、preflight 快取、SSE。

**前端選擇後端**

- 順序：使用者在 `/settings` 的選擇（localStorage）優先；其次是部署時可以直接改、不必重 build 的 `config.json`；最後才是 build 時的 `VITE_API_BASE`。
- `?api=` 只在 dev build 有效，避免惡意連結。
- 不在白名單裡的後端：
  - 要在 Dialog 確認 host 才能使用。
  - 不能用來登入 GitHub OAuth。
- 連線時先打 `meta`。後端沒宣告的功能就隱藏；後端連不上時，核心體驗照常運作。
- fetch 一律 `credentials:'omit'`。

**GitHub OAuth**

- 一律走 PKCE（S256）加 state。
- redirect 到前端的 `/auth/github`。sitcon.org 的靜態主機要設好這個深層連結的 fallback。
- 每個環境各一個 OAuth App。
- 前端拿到 token 只放在記憶體裡，直接查 GitHub GraphQL，查完立刻呼叫 `revoke`。

**sitcon.org 共用 origin 與 GTM 的風險**（依 T1 審查修訂，2026-12-05）

sitcon.org 上的任何腳本（包括 GTM、Pixel 的 tag）都能讀取同源的 storage 與頁面 DOM。原則如下：

- **Web Storage 不放任何敏感值**：刪除 token、payload 字串、雙胞胎憑證、身分 token、非白名單後端的確認紀錄，一律只放在記憶體裡。重新整理頁面就會遺失，這是刻意的取捨。
  - 刪除：給使用者一條刪除連結（token 放在 hash 裡）讓他自己保存，或者用 GitHub 重新登入，由 HMAC(github id) 驗證身分後刪除。
  - 只有白名單內的後端選擇，可以存進 localStorage。
- **預設不載入 GTM**（coordinator 決定）：`config.json` 不設 `gtmId`。GTM 無法卸載，若在首頁載入，離開首頁時只能整頁重新載入，會破壞首頁到開始流程的連續轉場。若 SITCON 堅持要用 GTM，設定 `gtmId` 後只會在 `/` 與 `/privacy` 載入，代價是離開這兩頁時整頁重新載入。
- **成效改用第一方計數**：`landing`（帶 utm_content）、`share_click`、`card_download`、`cta_click`。CTA 連到 sitcon.org 時加上 UTM，轉換由 sitcon.org 自己的 GTM 在它的頁面上量測。keepalive 請求用 `text/plain`，屬於 CORS simple request，不需要 preflight。
- **（若啟用 GTM）只在沒有個人資料的頁面載入**：首頁（`/`）與隱私頁（`/privacy`）。
  - 載入前先清掉網址參數。
  - 請 SITCON 網站組把 Pixel 的 autoConfig 與自動進階比對關掉。
  - 只送 PageView。UTM 落地流量照樣能在首頁量到。
- **分享點擊與下載次數**：送到我們自己的後端 `POST /v1/events`，內容只有 `{name, card}`。後端只累加計數，不存 IP 或任何識別資訊，並設 rate limit；`GET /v1/admin/stats` 需要 admin token。
- **referrer**：全站使用 `strict-origin-when-cross-origin`，`/auth/github` 改用 `no-referrer`。
- **建議（待使用者決定）**：改用獨立子網域，例如 unwrapped.sitcon.org，可以從根本消除同源風險。

---

## 3. Orchestration 執行方式

### 執行設定

- **Coordinator**：本 session。CLI 是 `/home/nathan/.config/orca/cli/bin/orca`，也就是 `$ORCA_CLI_COMMAND`。
- **Worker**：`--agent claude --worktree new-child --name <task-id> --base-branch main`。每個 worker 在自己的分支上 commit；依 CLAUDE.md，commit 不能有任何 Claude 署名。
- **同時數量**：最多約 4 個。依 `parallel-start.md` 的 POSIX 寫法，一組在同一個 shell 指令裡啟動，然後結束 turn，等 Orca 喚醒，不輪詢。

### 防衝突規則

- **依賴與 lockfile**：S0 一次裝好版本表裡的全部依賴。worker 要加新依賴前，先用 `ask` 問 coordinator。`pnpm-lock.yaml`、`Cargo.lock`、`openapi.json` 衝突時，以 main 為準重新產生。
- **前端 registry**：路由與 story registry 在 S0 先建好 stub（`stories/registry.ts` 匯入 `act{1,2,3}/index.ts`，routes 也照 feature 分模組）。C 系列任務只改自己的資料夾。
- **後端 registry**：每個 feature 是一個獨立的 `OpenApiRouter` 模組；migration 依 feature 加上時間戳命名。
- **共用檔案**：copy deck 拆成多個檔案，每個檔案只由一個任務負責。`@theme` CSS 只有 A2 能改。

### Phase 0：coordinator 自己做

1. 初始 commit：worktree 需要一個 base commit。
2. 從 Drive 匯入素材到 `assets/kv/`：主視覺 SVG、LOGO SVG、2000px 頭像、VI 規範 PDF。worker 讀不到 Drive。
3. 寫 `docs/impl/README.md`（擁有權、DoD 格式、commit 規則、指令），並把本計劃複製成 `docs/impl/PLAN-impl.md`。
4. 每個任務寫一份 `docs/impl/tasks/<ID>.md`：目標、可以改的路徑、契約、DoD 證據清單。
5. 執行 `run-create --environment local --objective …`，再依拓撲順序呼叫 `task-create --spec-file … --deps '[…]'`。

### 每次被喚醒後

1. 讀報告。
2. 在該分支上自己重跑檢查：`pnpm -r lint typecheck test build`，或 `scripts/cargo.sh fmt --check && scripts/cargo.sh clippy --all-targets -- -D warnings && scripts/cargo.sh test`（Rust 一律透過資源受限的 wrapper）。
3. 對照 DoD 證據：測試輸出、行動版截圖或錄影、bundle 大小。
4. 不合格：用 `send --to dispatch:<id>` 送回原 worker 修正。
5. 合格：`merge --no-ff` 進 main。
6. 啟動 `task-list --ready` 列出的任務，依關鍵路徑排優先。報告裡有問題的任務，先修好才啟動它的下游。

### 每一波結束

- 開一個沒參與實作的 claude worker 做獨立驗證，逐項比對 spec 與 storyboard。
- 在 main 上跑 `/code-review high`。

### 需要使用者決定的點（coordinator 會停下來問，不自行放行）

- **G1**：storyboard、copy deck，以及兩者和資料矩陣的對齊。
- **G2**：名人名單與出處。
- **G3**：校準結果。
- **G4**：實機驗收。
- **對外動作**，每一次都要先確認：npm 發布（包括 beta）、部署、建立 OAuth App、修改 GTM 設定。

## 4. 任務 DAG

| ID | 任務 | 擁有路徑 | Deps | DoD 證據 |
| --- | --- | --- | --- | --- |
| S0 | Monorepo 骨架：工具鏈、全部依賴、路由與 story registry stub、拆好的 copy 檔、CJK lint 規則、Rust feature 模組 stub、docker-compose（Postgres 17）、CI 骨架 | 根目錄設定、各套件骨架 | P0 | `pnpm -r lint typecheck test build` 與 `cargo test` 在空 stub 上全綠 |
| A0 | 契約（§2.1）：資料矩陣、CDDL、字典、types.ts、5 個 fixture、openapi.yaml | `docs/contracts`、`packages/model/src/types.ts`、`packages/model/fixtures`、`packages/codec/dict` | S0 | 矩陣涵蓋全部 21 個 story 與卡片；fixture 通過 schema 驗證 |
| A5 | storyboard 與 copy deck：元素理由、時間軸、跳過規則、分享框、場景插畫 brief | `docs/design`、`packages/content/copy/*` | S0 | 每個元素都有理由；字數都在上限內；提出的資料需求和 A0 矩陣比對過 → **G1** |
| A4b | 名人研究：42 人、6 項特徵、每個分數都附出處 | `packages/content/data/celebrities*`、`docs/content/celebrities-review.md` | S0 | 通過 schema；涵蓋各領域、年代、性別與地區 → **G2** |
| A1 | codec：CBOR、壓縮、CRC、框架、長度上限、版本化的解碼器 | `packages/codec` | A0 | golden vectors；Node 與瀏覽器往返一致；全開資料約 1,300 字元；壓縮炸彈與 CRC 錯誤的測試 |
| A2 | 設計系統與 app shell：`@theme`（VI 六色、字型、動態 token）、Base UI 元件改 KV 風格、`/lab` 頁、isolation root、safe-area | `apps/web/src/{ui,styles,app,lab}` | S0 | `/lab` 在 375×812 的截圖；`@shadcn/lint` 與 a11y 零錯誤 |
| A3 | 後端基礎：設定、CORS、錯誤格式（RFC 9457）、`meta`、`github/token`、`github/revoke`、rate limit、全部 migration、Dockerfile | `crates/api`（core 與 github 模組） | A0 | CORS preflight 測試矩陣；OpenAPI 與契約一致；compose 起得來 |
| A4a | 資料表：技術誕生年、副檔名對語言、commit 白名單字、rubric 內文、地點規則 | `packages/content/data/*`（名人除外） | A0 | 通過 schema；每個值都有出處 |
| B1 | 宇宙渲染器（§2.3-1） | `apps/web/src/universe` | A2、A0 | 中階 Android profile 的 trace ≥55fps；context lost 測試；離屏輸出 |
| B2 | StoryPlayer 與動態元件（CountUp、KineticText、Reveal） | `apps/web/src/stories/engine`、`apps/web/src/motion` | A2、A0 | Playwright 手勢測試；reduced-motion 測試；120Hz 與切分頁的計時測試；暫停時動畫凍結 |
| B3 | view-model（PLAN.md 的所有衍生指標、名人配對、四軸、問卷計分、`available`） | `packages/model/src` | A0、A1、A4a | property tests；每個 story 在 5 個 fixture 下都有測試；配對分布報告 |
| B4 | collector 核心：git、shell、agent adapter、finalize、剪貼簿、ASCII 星系 | `packages/collector`（不含 semantic 與 leaks） | A1、A4a | fixture 家目錄 e2e；canary 洩漏測試；本機實跑的輸出 |
| B5 | 語意任務與 Leak Receipts | `packages/collector/src/{semantic,leaks}` | B4 | 標籤驗證；canary；gitleaks 規則轉換報告 |
| B6a | 伺服器產圖：cards、OG、README SVG、`/s/:id` | `crates/api/src/cards` | A3 | 快照測試；快取與 CORP 標頭 |
| B6b | 雙胞胎、社群卡、問題牆（含 SSE 與審核）、purge | `crates/api/src/{twins,groups,questions,purge}` | A3 | `sqlx::test`；去重；門檻；SSE；purge |
| B7 | 卡片合成器（§2.4） | `apps/web/src/cards/compositor` | A2、B1 | 和 CONCEPT.jpg 並排比對；iOS 的字距與字重 fallback |
| B8 | 前端資料層：API client（從 openapi 產生）、選擇後端、OAuth PKCE、GitHub GraphQL 轉成 `GitHubSnapshot`、revoke、全域 store、analytics 包裝 | `apps/web/src/{data,api,auth}` | A0、A3 | mock 測試；不在白名單的後端被擋；網址清理測試 |
| E1 | 素材：8 張地點插畫、起司、徽章，KV halftone 風格（SVG 或 shader） | `apps/web/src/assets/illustrations` | A5 | 和 VI 並排比對 → 併入 G4 |
| T1 | 威脅檢查（獨立 worker，只出報告） | 無 | A3、B8 | 報告；修正送回原任務 |
| C1 | 進入流程：首頁、勾選模組、prompt 產生（nonce、noreply email）、OAuth 畫面、貼上或拖檔、「這是你交出的全部資料」頁、nonce 不符的提醒、沒有 GitHub 時填暱稱、`/settings` | `apps/web/src/routes/{index,start,auth,settings}` | A1、A2、B3、B8、**G1** | 每一步的行動版錄影；E2E 測試 |
| C2a | 序幕與第一幕 1–5：運算中、第一個答案、一年份的答案、宇宙組成、技術年齡 | `stories/act1/{01-05}` | B1、B2、B3、B7、**G1** | 每張依 storyboard 的錄影；跳過規則；分享框 |
| C2b | 第一幕 6–10：感情狀態、旅程、指令歌單（先猜）、地點、時光機、名人 | `stories/act1/{06-10}` | 同上，加 E1；名人部分需 **G2** | 同上 |
| C3 | 第二幕：陣容、生氣理由、合作型態、Mostly Harmless、Agent 人格（選填 MBTI、和問卷結果對照）、宇宙雙胞胎 | `stories/act2` | 同上，加 B6b | 同上；沒有 agent 時只留單頁 |
| C4 | 第三幕與片尾：三個為什麼（起司）、評語三選一、寫下問題並勾選上牆、日期切換的行動呼籲、下載三張卡、連點 42 十三下 | `stories/act3` | 同上，加 B6b、C6a | 同上 |
| C5 | 13 題問卷：「42 題」玩笑、選項隨機、問卷版的 B 與 C 卡、第 13 題可上牆 | `routes/quiz` | A2、B2、B3、B7、B6b、C6a、**G1** | 計分測試；錄影 |
| C6a | 卡片模板：A、B、C、Leak 小卡、社群卡、story 分享框；9:16 與 4:5；UTM；QR code | `cards/templates` | B7、B3、**G1**；A 卡需 **G2** | 匯出圖和 CONCEPT.jpg 比對 |
| C6b | README 卡與連結預覽的勾選上傳、「我的上傳」頁與刪除 | `routes/me`、`cards/optin` | B6a、C6a、B8 | E2E：上傳 → 刪除 |
| C7 | 問題牆投影頁 `/wall`、審核 UI、社群頁、隱私頁、GTM 路由規則 | `routes/{wall,admin,groups,privacy}` | B6b、C1、B7 | 投影錄影；GTM 只送白名單事件的測試 |
| D1 | 校準：工具，加上志願者試玩（beta 先用 tarball；發布 npm `next` 要先確認） | `tools/calibrate` | B3、B4、B5 | 四軸門檻、μ/σ、配對分布報告 → **G3** |
| D2 | E2E、效能、a11y、視覺回歸 | `apps/web/e2e` | C1–C7 | 行動版測試全綠；Lighthouse 預算 |
| D3 | 安全與隱私總審（獨立 worker） | 只出報告 | C1–C7、B5、B6b | 威脅清單逐項關閉 |
| D4 | 發布工程：**完整的 GitHub Actions**（見下方清單）、npm provenance 的 dry-run、Docker image、子路徑 build、部署文件 | `.github/`、`deploy/` | D2、D3 | 每個 workflow 都跑過一次（`act` 或 PR 上的實際執行），結果全綠 → **G4** |

D4 要交付的 GitHub Actions（使用者要求全部做好）：
- `ci.yml`：在 PR 與 push 時，跑 pnpm 的 lint、typecheck、unit test 與 build，以及 `@shadcn/lint`；Rust 跑 fmt、clippy、`cargo test`（Postgres service container）；契約檢查比對產生的 OpenAPI 與 `docs/contracts/openapi.yaml`，並重算 codec 的 golden vectors；另外檢查 bundle 大小預算。
- `e2e.yml`：在 Playwright 的 iPhone 15 與 Pixel 7 profile 上跑 E2E 與視覺回歸，失敗時上傳 trace 與截圖。
- `collector-release.yml`：推 tag `collector-v*` 時，以 npm provenance 發布 `@sitcon/unwrapped`；先發 `next`，正式版要手動核准（environment protection）。
- `api-image.yml`：build 多架構的 Docker image 推到 GHCR，附 SBOM。
- `web-deploy.yml`：用 `VITE_BASE_PATH` 做子路徑 build，產生可直接部署的 artifact。部署目標由 environment 決定，需要手動核准。
- `security.yml`：CodeQL（JS/TS 與 Rust）、dependency-review、在 repo 上跑 gitleaks、`cargo audit`；每週排程執行。
- `purge-check.yml`：排程確認後端的 purge job 是否在 2027-03-13 之後執行過（打 `/v1/meta` 的健康欄位）。
- 外加 Dependabot 設定與 PR template。

### 啟動順序

1. Phase 0 做完後啟動 S0。
2. S0 合併後，同時啟動 A0、A5、A4b、A2。A5 與 A4b 要等人工審查，所以最先開。
3. A0 合併後啟動 A1、A3、A4a。
4. 接著依關鍵路徑推進 B 系列：B2、B1、B3、B7 優先，然後 B4、B8、B6、B5、E1。
5. G1 通過後，同時啟動 C1、C2a、C2b、C3，接著是 C4、C5、C6、C7。
6. 最後是 D 系列。

關鍵路徑是 S0 → A0 → A1 → B3 → (G1) → C2；另一條是 A2 → B1 → B7 → C6a → C4、C5。

## 5. 驗證（端到端）

1. collector：執行 `pnpm --filter @sitcon/unwrapped build`，再跑 `node packages/collector/dist/cli.js collect --modules git,agent,shell,leaks --emails … --nonce 4213` 和 `finalize`，在本機產生 `sc42.txt`，並確認 canary 沒有外洩。
2. 啟動服務：`docker compose up`（Postgres 與 api），再 `pnpm --filter web dev`；在 `/settings` 把後端指到 localhost。
3. 用 Playwright 的 iPhone 15 與 Pixel 7 profile 走完整流程：
   1. 勾選模組，複製 prompt。
   2. 用測試 OAuth App 登入。
   3. 貼上字串，查看解碼內容。
   4. 播完 21 個 stories，過程中測試點擊、長按、滑動、Esc。
   5. 匯出 A、B、C 三張卡。
   6. 勾選上傳，再刪除。
4. CORS：`curl -i -X OPTIONS -H 'Origin: …'`，允許與不允許的 origin 各打一次，比對回應標頭。
5. 實機（iOS Safari、Android Chrome）：safe-area、邊緣返回手勢、`navigator.share` 分享檔案、宇宙的 fps → **G4**。

## 6. 範圍外與風險

- 範圍外：CMYK 印刷版卡片。
- 背景音樂：Torus〈A Fresh Beginning〉（`apps/web/src/audio/story-music.ts`）。進入回顧前（/start）循環播放曲尾安靜的段落（120–136.543 秒，在 Stemora 用同一個檔案以耳朵調好的無縫循環點）；按下開始後它在序幕的靜默裡淡出，前奏接著淡入。前奏與主歌是同一段連續音源，序幕時讓音樂對齊故事時鐘，第一個重拍（3.815 秒）落在第一幕卡（EXPLORE）出現的那一格；EXPLORE 出現前不能往後跳。所有音量變化都用等功率曲線平滑過渡。曲目授權需確認可用於公開網站。
- 名人資料可能有錯，由 G2 把關。
- 四軸門檻在校準前使用暫定常數（標成 provisional），G3 之後固定。
- GTM 與 Pixel 的設定要靠 SITCON 網站組配合，屬於外部依賴。
- Motion 15 剛發布，先釘在 14。
