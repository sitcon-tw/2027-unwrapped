# C6b README 卡與連結預覽的上傳，以及「我的上傳」

- **Deps**：B6a、C6a、B8
- **先讀**：
  - `docs/impl/README.md`
  - `docs/impl/PLAN-impl.md` §2.5（同源風險）
  - `PLAN.md`〈在哪裡算、怎麼追蹤〉〈伺服器只存這些〉
  - `docs/design/storyboard.md`（`/me` 與 opt-in 頁）

## 開工前要知道的決定（2026-12-05）

- **基礎設施**：
  - 全 app 只有一個宇宙：用 `useUniverse()`（`apps/web/src/universe/host.tsx`），不要另外 mount canvas。
  - 不可以用任何 Web Storage 存 token、payload 或上傳紀錄（PLAN-impl §2.5）。刪除連結交給使用者自己保存。
  - 後端呼叫一律走 B8 的 client。分享、下載與 CTA 送 `/v1/events`，app 預設沒有 GTM。
  - 按鈕：一般主要動作用 `accent`（Orbit Blue）；Signal Pink（`primary`）只留給 SITCON 的行動呼籲與問題。
  - 資料標籤用 `codes.json` 的中文 label；句子放在 copy deck。
  - lab 頁放在 `routes/lab/children/`；e2e 加在 `apps/web/e2e/<task>-*.spec.ts`；證據跑 `scripts/heavy.sh`，並且只開 1 個 worker。
- **檢查**：自己路徑的檢查先跑；最後用 heavy.sh 對全 repo 跑一次 lint、typecheck、test。

- **README／連結預覽**：
  - `POST /v1/cards` 的欄位見 openapi。名人只傳 id，由伺服器查表。
  - 回應的 `share_url` 是 `/s/{id}`（UTM 為 `utm_source=unwrapped`，medium 是 `link`），README 的 markdown 用 `readme_url`。
  - 刪除可以用 bearer token，也可以用 GitHub 身分（B8 的 `reauthForIdentity`／`withIdentityToken`）。
  - `/me` 的清單只放在記憶體，重新整理就會消失，所以畫面要提醒使用者保存刪除連結。

## 你擁有的路徑

- `apps/web/src/cards/optin/**`
- `apps/web/src/routes/me/**`

## 要求

- README opt-in 的 UI 照 storyboard K 段，文案在 `optin.*`。卡片頁（C6a 的 `routes/cards`）要預留勾選開關的位置。需要修改 C6a 的檔案時先 ask。
- UTM 一律用 `utm_source=unwrapped`，medium 分成 `card`、`link`、`readme`，`utm_content=card-<kind>`。

- 在卡片頁加一個勾選開關：「產生 README 卡與連結預覽」。
  - 勾選前，先完整列出會上傳的欄位。
  - 評語預設不上傳，要另外勾選。
- 上傳完成後提供：
  - README 的 Markdown 片段，可一鍵複製。
  - 帶 OG 預覽的短網址。
  - 一條刪除連結，請使用者自己保存。刪除 token 放在網址的 hash 裡。
- `/me`
  - 列出這次頁面期間上傳過的所有東西。依 T1 審查後的規則，這份清單只放在記憶體裡，重新整理頁面就會消失；使用者要靠自己保存的刪除連結。畫面上要明確提示「請保存刪除連結」。
  - 打開 `#del=` 連結時，直接進入刪除確認。
  - 提供「用 GitHub 重新登入來刪除」的選項。
  - 每一項都能一鍵刪除，並在畫面上給出明確的結果回饋。
- 刪除 token **不能存進任何 Web Storage**，localStorage 和 sessionStorage 都不行（PLAN-impl §2.5，T1 F-WEB-2）。

## DoD 證據

- E2E（mock 後端與實際後端各一次）：上傳、複製、刪除；刪除後再讀取，`/s/:id` 回 410。
- 測試證明 localStorage 裡從頭到尾沒有出現 token。
