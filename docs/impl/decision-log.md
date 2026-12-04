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
- **G2 名人（coordinator 決定）**：
  - **配對採 mean-impute**：未知特徵視為 z=0，使用者向量固定用全部 6 維。
    - 第二輪模擬（10,000 人）：null-aware cosine 讓資料稀疏的名人被高估，前 10 名吃掉 56%；mean-impute 下每人的第一名配對率落在 0.9%–4.4%。
    - 換句話說，我們不能宣稱「你和一個我們幾乎不了解的人很像」。
  - **理由**：只用「名人分數已知、而且貢獻為正」的特徵。
  - **保留 Tridgell**：他的 BitKeeper 事件正是 git 誕生的起點，對這群使用者是有趣的連結，不是個人爭議。
  - **保留 Mahfouz**：爭議針對的是他的作品；軼事只寫他規律的寫作作息，不提遇襲。
  - **坂本龍一與林懷民同分**：再為其中一人研究一個有出處的特徵來打破平手。
  - **Paris Review 的兩則引文**：補上可自動驗證的第二出處。
  - **42 則軼事全部獨立查核**，因為它們會印在公開的分享卡上。
- **名人軼事查核結果**：42 則中 31 則有出處支持，8 則部分正確，1 則沒有出處支持（朱銘把因果寫反了），2 則來源連不上（已用其他出處佐證）。
  - 全部改成出處說得出來的版本。
  - 語氣規則：卡片保持輕鬆，只談工作風格，不提疾病、死因、自殺、遇襲與政治。因此改寫了貝多芬（耳聾）、草間彌生（精神病院）、坂本龍一、居禮與梵谷的軼事。
  - 年代規則：寫出此人生存的世紀，2000 年後過世的人寫成「20–21 世紀」。
  - 顯示欄位：名人卡只顯示 `discipline` 標籤（例如宮本茂是「遊戲設計師」），`country` 和 `region` 只供內部使用，不顯示。吳健雄的國籍依維基百科寫成「中華民國／美國」。
- **插畫一律是裝飾**：storyboard 中每張插畫旁邊都有畫面文字，以及 aria-live 的播報，所以 SVG 一律 `aria-hidden`，不加 `<title>`，也不必為插畫另外寫 copy key。起司改成看得出是起司的三角楔形；洞的數量上限是 42，洞從邊緣切開。
- **G2 結案**：名人名單定稿，共 42 人，其中女性 18 人，涵蓋各大洲；沒有分數完全相同的兩人。
  - 每個分數不是有出處，就是標成 unknown。
  - mean-impute 模擬：沒有人超過 15%；第一名是吳爾芙，4.3%；前 10 名合計 35.3%；每一位名人都至少是某個人的第一名。
  - 測試會擋下死亡、疾病、戰爭等用詞。
  - **待使用者手動核對**：兩篇 Paris Review 的引文，以及 phys.org 的 Mirzakhani 報導（皆有 bot 防護）。Open Culture 的佐證已附上並核對過。
- **SC42 字串長度維持 1,840 字元**（PLAN 原本估約 1,300）：多出來的是 storyboard 需要的欄位，codec 本身已經是最小編碼。這串字是用剪貼簿或拖檔傳遞，不會讓人手打，只占上限的 23%；為了縮短而量化直方圖不值得。另加 2,000 字元的預算測試，防止 payload 繼續變大。
- **驗證器只保留一份**：model 的 fixture 驗證器改成 re-export codec 的 validate（交給 B3）。評語的密鑰檢查放在 web 解碼之後再做一次（C1），作為 finalize 之外的第二道防線。
- **`/lab` 子頁自動收集**：放在 `routes/lab/children/*.tsx` 的檔案會被 `import.meta.glob` 自動收集，避免平行任務編輯同一份路由檔。lab 的開關改用編譯期常數 `__LAB__`（`vite dev` 或 `VITE_LAB=1` 時才是 true），production build 已驗證不會包含任何 lab chunk。
- **A3 後端的 10 項決定全部接受**：
  - 新增 `FEATURES` 環境變數，控制 meta 的功能旗標。
  - production 環境下缺少憑證就拒絕啟動。
  - origin pattern 的 `*` 只匹配一段 DNS label，而且整串錨定。
  - GitHub OAuth 錯誤回 400，上游錯誤回 502。
  - CORP 標頭依路徑套用到整個 app。
  - CORS 已用 curl 驗證：不允許的 origin 不會拿到 ACAO 標頭。
- **生氣理由分類定稿**：OTHER 之外共 11 類，一類對一句文案、一份 rubric 定義。
  - 新增 CONTRADICT、JUST_DO_IT、TOO_SLOW；「不要亂加東西」併入 I_DIDNT_ASK（範圍越界）。
  - 容易混淆的幾組要在 rubric 定義清楚邊界：STILL_BROKEN 與 SAME_MISTAKE、I_DIDNT_ASK 與 IGNORED_RULES、MADE_IT_UP 與 CONTRADICT。
  - 技術誕生年一律用維基百科 infobox 的 "First appeared"。
- **B8 資料層**：
  - 受信任的後端清單由部署方設定：`allowedBackends`、`apiBase`、`VITE_API_BASE`。
  - 外部 PR 的定義是 `is:pr author:X -user:X`，算 merge 數時再加 `is:merged`。組織 repo 也算外部貢獻，這符合「開源貢獻」的精神。
  - `StoryServices`（雙胞胎的 API 與狀態）由 B8 負責；app 啟動時的初始化也由 B8 接上。
  - GTM 的 id 從 `config.json` 的 `gtmId` 讀，沒有這個欄位就不載入 GTM。
- **StoryPlayer（B2）的 11 項決定**：
  - 9 項接受，其中包括：往回翻時跳過換幕卡；手機比例比 9:16 更窄長時，stories 填滿整個螢幕，和 IG 一樣；不做 focus trap。
  - 第 2 項改回 storyboard 的設計：互動頁等待超過 8 秒才讓進度條開始呼吸。先讓人讀題，不催促。
  - 第 5 項加上 `StoryProps.active`：下一張 story 會先在背景 mount 以預熱，副作用只能在 `active` 時啟動。
- **`/story` 路由的整合交給 C2a**：VM（B3）、services（B8）、宇宙（B1）與 registry 由它接起來。
- **宇宙渲染器（B1）合併**：結構與 VI 相符，但比 CONCEPT 暗、平。
  - 調校方向：色階的峰值要到 Starlight Cream（黑洞內緣、行星地平線、星雲核心），halftone 底下加一層同色的柔光，空心圈出現在中密度區域。
  - 補上 UniverseScene 的 `litRatio`：故事 1.2 的 commit 粒子要和 count-up 同步點亮。另補 `focus`、`vortexSpeed`。
  - Reduced motion 下換場改成兩張靜態畫面的 crossfade。
  - Signal Pink 以 HEX `#FF82C0` 為準（PDF 的 RGB 欄是筆誤）。
- **手勢速度**：放開時的速度只看最後約 100ms 的移動；手指停住後再放開就是 0，和原生的 sheet、stories 一致。
- **view-model（B3）8 項全部接受**：
  - 資料期間取訊息最多的那個 agent。
  - 相似度顯示為 500 + 500·cos（暫定，D1 會校準）。
  - 技術年齡的「凶手」依資料表計算，`full` fixture 算出 Python 與 make（PLAN 的 make、vim 只是示意）。
  - 行動呼籲以 2027-01-16 00:00（台北時間）為切換點。
  - 生氣高峰的倍率，以 10–18 點為白天基準。
  - 問卷答案的 key 是題號 1–12（從 1 起算），選項 a–d。
  - codec 的 parity 測試改成「同一個函式」的守門測試。
- **重型 JS 指令也要限制資源**：全 repo 的 type-aware lint 峰值約 1.6GB。新增 `scripts/heavy.sh`：用全機共用的鎖排隊、記憶體上限 3G、Node heap 上限 2G、nice。開發中只跑自己路徑的檢查，全 repo 的指令最後透過 heavy.sh 跑一次。
