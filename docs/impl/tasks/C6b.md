# C6b README 卡與連結預覽的上傳，以及「我的上傳」

- **Deps**：B6a、C6a、B8
- **先讀**：
  - `docs/impl/README.md`
  - `docs/impl/PLAN-impl.md` §2.5（同源風險）
  - `PLAN.md`〈在哪裡算、怎麼追蹤〉〈伺服器只存這些〉
  - `docs/design/storyboard.md`（`/me` 與 opt-in 頁）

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
