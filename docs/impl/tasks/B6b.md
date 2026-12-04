# B6b 宇宙雙胞胎、社群卡、問題牆、purge

> Rust 指令一律用 `scripts/cargo.sh`（見 docs/impl/README.md §2），不要直接呼叫 cargo。

- **Deps**：A3
- **先讀**：
  - `docs/impl/README.md`
  - `docs/impl/PLAN-impl.md` §2.5
  - `PLAN.md` 的〈你的宇宙雙胞胎〉〈社群卡〉〈問題牆〉〈未成年使用者〉〈伺服器只存這些〉
  - `docs/contracts/openapi.yaml`

## 你擁有的路徑

`crates/api/src/{twins,groups,questions,purge}/**`

## 要求

### 宇宙雙胞胎

- `POST /v1/twins`
  - 請求內容：`{vector: [i16; N], age_confirmed: true, city: <城市代碼>, gift_command: <字典 id>}`。
  - `age_confirmed` 不是 true 就回 400；城市只接受固定清單中的代碼。
- 配對方式：用 cosine 相似度暴力搜尋，資料量在 10 萬以內都可以接受。
  - 回傳最相近的一位：`{city, gift_command, similarity}`，不含任何可以識別或聯絡對方的資訊。
  - 母體不足 20 人時，回「還在等你的雙胞胎」。
- `DELETE /v1/twins/:id`：用 bearer 刪除。

### 社群卡

- `POST /v1/groups`
  - 建立群組，產生一個好唸的群組代碼。
  - 需要 GitHub 身分。
  - 依 HMAC 做 rate limit：每人一天最多建立 3 個。
- `POST /v1/groups/:code/members`
  - 加入時同時上傳：類型代碼、commit 總數、最常見的問題類型代碼。
  - 需要 GitHub 身分，依 HMAC(github id) 去重；重複加入就更新資料。
- `GET /v1/groups/:code`
  - 未滿 10 人回 404，避免讓人推測群組是否存在。
  - 滿 10 人回傳彙總：類型分布、總 commit 數、問題類型分布。
- 成員可以退出群組：GitHub 身分與 bearer 兩種方式都要支援。

### 問題牆

- `POST /v1/questions`
  - 請求內容：`{text ≤ 80 字, source: 'story' | 'quiz'}`。
  - 擋疑似密鑰、URL、email，並過濾不雅字詞（詞表放在 repo 內）。
  - 進來的問題一律是 `pending`。
- `DELETE /v1/questions/:id`：用 bearer 刪除。
- 審核端點，需要 `Authorization: Bearer <admin>`，比對 `ADMIN_TOKEN_HASH`：
  - `GET /v1/admin/questions?status=pending`
  - `POST /v1/admin/questions/:id/approve`
  - `POST /v1/admin/questions/:id/reject`
- `GET /v1/questions/stream`
  - 用 SSE 推送已核准的問題。
  - 連線時先送最近 50 則，之後即時推送；每 25 秒送一次 heartbeat；支援 `Last-Event-ID` 重連。
  - CORS 套用同一份白名單，EventSource 會帶 Origin，要一併處理。
- `GET /v1/questions/approved?cursor=`：分頁版，給不支援 SSE 的情境用。

### purge

- 由 tokio 排程，每小時執行一次。
- 過了 `PURGE_AFTER`（預設 `2027-03-13T23:59:59+08:00`）之後，刪除 twins、groups、group_members、questions。
- 刪除的筆數寫進 log，並更新 `/v1/meta` 的 `purge_last_run`。
- cards 不在 purge 範圍內，保留到使用者自己刪除為止。

## DoD 證據

- 每個端點都有 `sqlx::test` 測試，涵蓋：
  - 18+ 閘門
  - 配對結果
  - 群組 10 人門檻、去重、未滿時回 404
  - 問題的過濾與審核流程
  - SSE：初始批次、即時推送、heartbeat、重連
  - purge 用時間注入測試
- 只有 admin token 能審核，其他身分會被拒絕。
- 確認 OpenAPI 和契約一致。
