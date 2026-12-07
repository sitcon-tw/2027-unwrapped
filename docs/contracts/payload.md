# SC42 payload v1：人話版

正式定義在 [`payload.cddl`](./payload.cddl)；TypeScript 對應是 `packages/codec/src/schema.ts`（`Payload` 型別與 `*Key` 常數）。每個欄位用在哪個 story，見 [`data-matrix.md`](./data-matrix.md)。

## 字串長什麼樣

```
SC42.1.<base64url(deflate-raw(CBOR(payload)))>.<base64url(CRC-32)>
```

- CBOR 用 deterministic encoding：整數用最短編碼，map 的 key 依 bytewise 排序。同一份資料一定得到同一串字。
- deflate-raw level 9；base64url 不補 `=`。
- CRC-32（IEEE）算的是 `SC42.1.<資料>` 這段文字，4 bytes 轉 base64url。
- 網站只收 8,000 字元以內；解壓超過 64 KB 就中止。

編解碼的實作屬於 A1。這份文件只定義「解開後是什麼」。

## 共通規則

| 規則 | 說明 |
| --- | --- |
| key 都是小整數 | 頂層：0 meta、1 git、2 agent、3 shell、4 semantic、5 leaks。模組內的 key 也是 0 起算的整數。程式裡一律用 `GitKey.commits` 這類常數，不寫裸數字。 |
| 關掉的模組整個不出現 | 不會出現空的 map。`meta[5]`（啟用的模組）必須剛好等於出現的模組 key。 |
| 比例用千分比 | 0..1000 的整數，不用浮點數。48% 存成 480。 |
| 時間戳 | `stamp = [epoch 秒, UTC offset 分鐘]`。offset 跟著每個時間點走，因為出國時同一年會有不同時區。 |
| 日期 | `day` = 當地日曆日期距 1970-01-01 的天數。2026-01-01 是 20454。 |
| 直方圖 | 24×7 = 168 個整數，index = 星期 × 24 + 小時，星期 0 是週一，用該筆資料自己的當地時間。 |
| 字典 id | 指令、語言、模型、工具、agent 與所有分類代碼都換成 `packages/codec/dict/*.json` 的 id。字典外的指令名稱一律不寫進字串（D3-3），只計入指令總數與不同指令數；「其他」= 總數減去列出的次數。 |
| 排序 | 標了 descending 的陣列依次數由大到小，同數依 id 由小到大。 |
| 自由文字 | 只有兩種：collector 版本與三句評語。打錯字的字串不是使用者原文：它必須是由 `commands.json` 產生的打錯字詞表裡的字（前 200 個指令各自相鄰兩字對調、少一字或多重複一字），而且對應的指令 id 必須就是產生它的那個指令，否則驗證失敗（`schema_invalid`）。評語每句 ≤ 40 個 grapheme（UTF-8 ≤ 200 bytes），網站一律當不可信輸入、跳脫後才顯示。 |

## 各模組在裝什麼

### 0 meta（永遠存在）

collector 版本、判讀用的 agent（C 卡「來自 [agent] 的評價」的名字從這裡來；0 = 沒有 agent）、prompt 的 nonce、collector 的實際耗時 `collectSeconds`（key 9，序幕「花了 N 秒」；字串裡沒有這個欄位時網站改用不帶數字的備援句）、產生時間與時區、啟用的模組、**每個資料來源各自的起訖日**（git、Claude transcripts、Claude history、Codex、各種 shell 分開記，見 `codes.json` 的 `source`）、用到的字典版本、年份。

**網站自己產生的字串**：使用者上傳 ChatGPT 或 Claude.ai 的官方資料匯出時，瀏覽器在本機算出 agent 模組（`apps/web/src/webai/export`），對話原文不離開瀏覽器。這種字串只有 agent 模組；meta 0 是 `"web-export"`，meta 1 與 nonce 都是 0，時區是瀏覽器的，meta 6 只有一筆 `CHATGPT_EXPORT` 或 `CLAUDE_AI_EXPORT`，`collectSeconds` 是讀檔耗時。

### 1 git

commit 數、活躍天數、增刪行數、24×7 時段直方圖、第 1 與第 42 個 commit 的時間、語言佔比（前 12）、語言數與熵、午夜後比例、burstiness、fix 與 revert 次數、各時區的 commit 數、依時間序的時區變化次數、半小時分布（48 格）、session 特徵（爆發、跨午夜、最長、週末比例、跨日爆發、平日白天最長）、每週 commit 數（53 格）、repo 計數（新開、回頭救、兩個 repo 輪流的比例與依時間序的切換次數）、前三名 repo 的旅程。

force push 不計數（G1 決議 2）：key 14 退役，永不再用。地點、感情狀態等判定需要的特徵值都由 collector 算好，門檻在 A4a／B3。

commit message 本身不進 payload；collector 只用白名單字算出 `fixes` 這類次數。

### 2 agent

各 agent 的 session、訊息與回覆數、模型族、全年訊息數（含 `history.jsonl` 的時間戳）、打的字數、問句數、回覆數、24×7 時段、第一次請 agent 與第 42 則訊息的時間、中斷、plan mode、最長鬼打牆、工具次數、四軸的原始量、三個詞庫計數（為什麼、你確定嗎、推翻提議）、transcript 期間的訊息數（當分母）。

**期間不同**：`messages` 與時段是全年（history.jsonl 只讀時間）；字數、問句、回覆、詞庫是 transcript 保留期間（Claude Code 預設約 30 天）。網站要標出各自的資料期間，見 meta 6。

網頁匯出（ChatGPT、Claude.ai）：一段對話算一個 session，只走目前顯示的那條分支；匯出裡沒有 history、中斷與 plan mode，這三項一律是 0；Claude.ai 的匯出沒有模型名稱，模型族是空的；沒有能在瀏覽器跑的遮罩，所以不放第一則訊息原文（key 19）。

### 3 shell

指令總數、前 20 名、打錯字前 10 名（詞表裡的打錯字 + 原本想打的指令 id + 次數）、打錯字總數、讀了哪些 shell、有沒有時間戳、有沒有被 `HISTSIZE` 截斷、不同指令數。只保留第一個 token，參數一律丟掉；前 20 名只放字典 id，字典外的指令只算進總數與不同指令數。

### 4 semantic（需要 agent 判讀）

生氣理由分布、生氣訊息的 24 小時分布、理由 × 6 個 4 小時時段的交叉表、七種協作型態分布、問題類型分布、3 句評語（agent 寫 3 句；任何一句不合格，finalize 就拒絕編碼、不會剔除，並說明是第幾句、違反哪條規則、遮罩後的問題片段，以及下一步：改寫 `labels/verdict.json` 後重跑 finalize）、agent 對 F 與 J 兩軸的判讀、三個任務的樣本數、canary 正確率（低於 800‰ finalize 會拒絕）。

分布都是**樣本內**的次數（生氣約 100 則、session 約 30 個、問句約 120 則），網站算比例時用樣本數當分母，不要外推成全年次數。

### 5 leaks

依「類型 × 來源 × 月份 × 危險等級」分組的次數、是否看過官方範例 key、總數。**密鑰本身與任何片段都不進字串**；「最危險的一則」只印在終端機上。

## Repo 雜湊

前三名 repo 不存名稱，只存 48-bit 雜湊：

```
salt     = SHA-256("sc42/repo-salt/v1/" + nonce 的十進位字串)
identity = 小寫的 "owner/name"         （remote 是 github.com 時）
         | "local:" + root commit hash   （其他情況，永遠比對不到）
hash     = HMAC-SHA256(key = salt, msg = identity) 的前 6 bytes，big-endian 轉成整數
```

網站拿 meta 的 nonce 算出同一個 salt，對 `GitHubSnapshot.publicRepos` 的每個 `nameWithOwner` 算雜湊，比對到的才顯示名稱，其他一律「你的某個 repo」。有用 GitHub 登入時，故事改用 `GitHubSnapshot.git`（瀏覽器從 GitHub 讀今年的 commit 算出的 git 模組，名稱直接附上），這裡的比對只剩本機 git 的備援用途。參考實作：`packages/model/fixtures/repo-hash.ts`（WebCrypto，瀏覽器與 Node 通用）。

salt 依 nonce 而變，所以不同人、不同次產生的字串無法互相比對同一個 repo。

**nonce 至少 8 位隨機數字**（prompt 產生器的規則；PLAN 範例的 `4213` 只是示意）。4 位數只有一萬種可能，任何人都能窮舉 salt 去猜私人 repo 名稱。schema 的範圍維持 0..4294967295，不另外強制位數，舊字串照樣能解。

## JSON 表示法（fixture 與除錯用）

fixture 的 `payload.json` 是 CBOR 的 JSON 鏡像：

- 整數 key 寫成十進位字串（`"0"`、`"19"`），其他型別一對一。
- payload 不存在時（只做問卷）整個檔案是 `null`。
- TS 的 `Payload` 型別用數字 key，`JSON.parse` 出來的物件可以直接用 `GitKey.commits` 存取。

驗證器：`packages/model/fixtures/validate.ts`。除了型別與範圍，還檢查這些跨欄位規則：

- `meta[5]` 等於實際出現的模組 key，且遞增。
- git：時段直方圖與每週陣列的總和 = commit 數；半小時分布每兩格的和 = 直方圖該小時的總和；跨日爆發 ≤ 爆發；平日白天最長 ≤ 最長；只有一個時區時時區變化必為 0；不能出現退役的 key 14；語言佔比總和 ≤ 1000；commit 數 < 42 時 `commit42` 必為 null，反之必不為 null。
- agent：時段直方圖總和 = `messages`；各 agent 回覆數總和 = `replies`、session 總和 = `sessions`；`message42` 規則同上。
- semantic：需要 agent 模組，`meta[1]` 不能是 0；各分布總和 = 對應樣本數；生氣時段總和 = 非 OTHER 的生氣數；交叉表每列總和 = 該理由次數；評語 0–3 句（schema 保留 0–3 以相容；collector 產生的字串一定是 3 句，因為 finalize 拒絕而不剔除），每句 ≤ 40 grapheme，不含 URL、email 或路徑。
- leaks：各列次數總和 = `total`。

## 版本與相容

- schema 版本寫在字串的第二段（`SC42.1.`）。新增欄位或改語意都要升版；網站保留每一版的解碼器。
- 字典的版本記在 meta 7；字典只能 append，id 永不重用，所以舊字串用新字典解碼結果不變。
