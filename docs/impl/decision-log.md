# Coordinator 決策紀錄

使用者授權 coordinator 自行決定產品與設計問題（2026-12-04 晚間起）。每一則記錄「決定了什麼、為什麼、影響哪些任務」。

對外的動作不在授權範圍內，仍然等使用者確認：npm 發布、部署、修改 GTM、建立 OAuth App。

## 2026-12-04

- **S0 允許有限的 inline style**：`@shadcn/lint` 的 `no-inline-styles` 改成只允許 transform、opacity 這類屬性與 CSS 變數。Motion 必須透過 `style` 綁定 MotionValue；顏色與排版仍然只能用 token。
- **Rust 資源限制**（使用者要求）：一律透過 `scripts/cargo.sh` 編譯，用 flock 排隊、共用 target 目錄、systemd scope 限制在 2G 記憶體、200% CPU。同時運作的 worker 最多 4 個。
- **A4b 不新增依賴**：名人資料的 schema 驗證改用手寫檢查器，避免平行 worker 的 lockfile 衝突。
- **A0 加依賴**：`packages/model` 可以依賴 codec，並以 type-only 方式依賴 React 與 Motion；版本與 `apps/web` 相同。
- **A0 的 12 個設計決定全部接受**，其中包括：
  - repo 以 48-bit HMAC 雜湊表示。
  - GitHub 身分驗證改用 `Authorization: GitHub <token>`，因為 CORS 只允許兩種標頭。
  - 「你確定嗎」與「推翻提議」改用詞庫計數，因為 120 則抽樣算不出絕對次數。
  - prompt 的 nonce 至少 8 位隨機數字。
- **契約先補缺口再擴散**：A0 先依 storyboard 的 data-needs 把 G-1 到 G-7 補齊，之後才開始 A1、A3、A4a，避免下游在變動中的契約上開發。
- **A2 的動態 token** 以核准後的 `motion-grammar.md` 為唯一來源，A2 的暫定值一律改掉。
- **G1、G2 第一輪**：使用者親自決定，見 `docs/design/G1-decisions.md`。
