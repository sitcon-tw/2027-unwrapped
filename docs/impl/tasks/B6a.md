# B6a 伺服器產圖：README 卡、OG、短網址落地頁

> Rust 指令一律用 `scripts/cargo.sh`（見 docs/impl/README.md §2），不要直接呼叫 cargo。

- **Deps**：A3
- **先讀**：
  - `docs/impl/README.md`
  - `docs/impl/PLAN-impl.md` §2.4、§2.5
  - `PLAN.md`〈分享卡〉〈版面規則〉〈伺服器只存這些〉
  - `docs/contracts/openapi.yaml`
  - `CONCEPT.jpg`

## 開工前要知道的決定（2026-12-05）

- **rate limit**：會場 NAT 有數百人共用同一個 IP，`POST /v1/cards` 的額度要比照問題（burst 30），細節見 `crates/api/README.md`。
- **GitHub 身分驗證**：header 用 `Authorization: GitHub <token>`，並使用 A3 的 HMAC helper。
- **刪除連結**：格式是 `{frontend}/me#del=<id>.<token>`（B8 產生）。後端只存 token 的雜湊。
- **字型**：Noto Sans TC 授權為 OFL，放在 `crates/api/assets/fonts/`。Docker image 需要包含這個字型；`Dockerfile.dockerignore` 已有前例，請同步更新。
- **最後一關**：要上卡片的文字，伺服器端一律再檢查一次密鑰樣式、URL、email，有符合就拒收。

## 你擁有的路徑

- `crates/api/src/cards/**`
- `crates/api/assets/**`：字型與模板

## 要求

### API

- `POST /v1/cards`
  - request：卡上要顯示的欄位，例如類型代碼、名人名字、Agent 評語（選填），以及 `card_kind`。
  - 驗證：每個欄位有長度上限、限定字元集；文字含疑似密鑰就拒絕。
  - response：`{id, delete_token, readme_url, og_url, share_url}`。
- `DELETE /v1/cards/:id`
  - 授權方式二選一：`Authorization: Bearer <delete_token>`，或 GitHub 身分。GitHub 身分用 A3 的 HMAC helper，前提是建立時有綁定 HMAC。

### 產圖

- `GET /v1/cards/:id/readme.svg`（495×195）
  - 用 askama 模板產生 SVG，再用 usvg 把文字轉成 path，讓 GitHub camo 不需要字型也能顯示。
  - 字型使用 repo 內附的 Noto Sans TC 完整字型（OFL），授權檔一併附上。
  - 背景是 VI 風格的 halftone 星點，用程式產生，依 id 決定 seed。
  - 標頭：`Content-Type: image/svg+xml`、`Cache-Control: public, max-age=300`、`Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'`、CORP cross-origin。
- `GET /v1/cards/:id/og.png`（1200×630）
  - 用 resvg 渲染成 PNG，快取在記憶體 LRU 或檔案系統。
  - 標頭：`Cache-Control: public, max-age=86400`，卡片刪除後要失效。

### 落地頁

- `GET /s/:id`
  - 回傳最小的 HTML：`og:title`、`og:description`、`og:image`、`twitter:card`。
  - 用 `<meta http-equiv="refresh">` 加 JS 轉址到 `FRONTEND_URL`，並帶上 `utm_source=share&utm_medium=card&utm_content=card-<kind>`。
- 卡片被刪除後回 410，頁面導向首頁。

### 其他

- 每張卡都要包含：SITCON 2027 標誌、3 月 13 日、中研院人文社會科學館、短網址、#SITCON2027。
- 依 `features.cards` 決定這組端點是否啟用。

## DoD 證據

- 快照測試：兩種卡在 3 組不同資料下的 SVG 與 PNG，放進 `tests/snapshots`。
- SVG 安全測試：輸出裡沒有 `<text>`、沒有 `<script>`、沒有外部引用。
- 測試涵蓋刪除流程：bearer 與 GitHub 身分兩種授權，以及刪除後的 410 與快取失效。
- 輸入驗證：超長、控制字元與疑似密鑰的輸入都要被拒絕。
- 附上 3 張實際產出的 PNG 和 SVG，放在 `evidence/B6a/`。
