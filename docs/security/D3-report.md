# D3 安全與隱私總審報告

- 範圍：T1 之後的全部實作。後端 `crates/api/**`（A3、B6a、B6b、API follow-up 的 events），前端 `apps/web/src/**`（B8、C1–C7），collector `packages/collector/**`（B4、B5），codec `packages/codec/**`（A1）。依 `docs/impl/tasks/D3.md`、PLAN-impl §2.5、PLAN.md〈隱私、安全與資料限制〉與 `docs/security/T1-report.md`。
- 基準：main `f13d095`。只出報告，沒有改任何程式碼。
- 環境：
  - API 以 `APP_ENV=production` 在本機 `127.0.0.1:18463` 執行，`TRUSTED_PROXIES=127.0.0.1`，所以可以用 `x-forwarded-for` 模擬不同的 client。Postgres 17 用 `DB_PORT=54873`（compose project `d3-security`），審查結束後已經 `down -v`。
  - 前端：Vite dev server `localhost:15463`，用 Playwright Chromium 重現。
  - collector 與 codec 的 fuzz 用 vitest 執行，放在 `evidence/D3/fuzz/`。
- 證據目錄：`evidence/D3/`（已在 `.gitignore`，不 commit）。環境變數在 `evidence/D3/env.sh`；admin token 是測試用的 `d3-admin-token-0123456789abcdef`。

## 嚴重度定義

沿用 T1。

| 等級 | 意義 |
| --- | --- |
| 高 | 正式環境中，現實存在的第三方可以拿到使用者的 GitHub token、刪除權或原始資料 |
| 中 | 需要特定條件才能利用；或會讓安全、隱私承諾失效；或會讓 3/13 會場功能停擺 |
| 低 | 縱深防禦、設定防呆、需要人工審核才會造成影響 |
| 資訊 | 已接受的風險，或之後的任務要注意的事 |

## 結論

- T1 的 2 個高風險與 4 個中風險**全部已修正**，並有回歸測試（`crates/api/tests/t1_regressions.rs` 8 項、前端 `storage-audit.test.ts` 等）。
- F-WEB-5 與 F-API-4 只修了一部分，留下兩個低風險的殘留（D3-8、D3-9）。
- 這次沒有發現高風險。新發現 4 個中風險：
  - 一個是功能壞掉：events 有一半的事件名稱回 500。
  - 一個是會場可用性：問題牆的待審佇列 4 秒就能被灌滿。
  - 一個是隱私承諾不符：collector 會把自訂指令名稱的原文放進字串。
  - 一個是 T1 I-3 的條件沒做到：SSE 沒有同時連線上限。

## 發現總表

| ID | 嚴重度 | 標題 | 建議負責 |
| --- | --- | --- | --- |
| D3-1 | 中 | `/v1/events` 的 `landing`、`cta_click` 一律 500（DB CHECK 沒有跟著更新） | API follow-up（events，A3 一系） |
| D3-2 | 中 | 問題牆待審佇列可以在 4 秒內灌滿，之後全場投稿都回 429 | B6b（questions）、C7（審核 UI） |
| D3-3 | 中 | collector 會把字典外、用過 3 次以上的指令名稱原文放進字串，和「只輸出數字與分類代碼」不符 | B4（shell）、coordinator 決策 |
| D3-4 | 中 | SSE 沒有同時連線上限，也沒有 idle timeout 或最長存活時間（T1 I-3 的條件沒做到） | B6b |
| D3-5 | 低 | 公開卡片的評語與社群卡名稱沒有審核：全形字元可以繞過 URL 過濾，髒話不擋；群組名稱完全不過濾 | B6a（cards/validate）、B6b（groups） |
| D3-6 | 低 | 問題牆過濾可以用全形、soft hyphen、ZWNJ、word joiner、LRM 繞過（仍要人工審核） | B6b |
| D3-7 | 低 | `/v1/events` 可以灌水；`card` 沒有白名單，資料列數沒有上限，也能做逐人連結 | API follow-up、B8 |
| D3-8 | 低 | F-WEB-5 殘留：callback 頁的 bundle、字型等初始請求，同源 Referer 仍帶 `code` | A2／S0（`index.html`）、D4 |
| D3-9 | 低 | F-API-4 殘留：多租戶 denylist 漏掉 `*.com.tw`、`*.org.tw`、`*.co.uk`、`*.gitlab.io` 等 | A3 |
| D3-10 | 低 | 社群卡的 10 人門檻可以用 9 個分身帳號拆出單一成員的資料 | B6b、coordinator |
| D3-11 | 資訊 | purge 之後，端點仍會收新的資料（最多留 1 小時）；備份與 WAL 的保存期限沒有規範 | B6b、D4 |
| D3-12 | 資訊 | 隱私聲明（PLAN 草稿與 `/privacy` 文案）和實作有出入；聯絡信箱未設定 | coordinator（PLAN）、A5／C7（copy）、D4（config） |
| D3-13 | 資訊 | 卡片只能靠刪除連結刪除，連結遺失就永遠刪不掉（已接受的決定） | coordinator |
| D3-14 | 資訊 | OAuth 往返期間，PKCE verifier、state 與群組欄位放在 sessionStorage（同源可讀，T1 I-1 的殘留） | coordinator（子網域決策） |
| D3-15 | 資訊 | 宇宙雙胞胎可以用自己構造的向量探測其他人的城市分布 | B6b |
| DEP | 資訊 | `pnpm audit` 沒有漏洞；`cargo audit` 沒有漏洞，只有 1 個 unmaintained 警告（`basic-toml`） | D4 |

後面依序是 T1 逐項複查、各項發現的細節、通過項目，以及隱私聲明對照表。

---

## 一、T1 發現逐項複查

| T1 ID | 結果 | 依據 |
| --- | --- | --- |
| F-WEB-2（高） | **已修正** | Web Storage 只剩兩個 key：`unwrapped.backend`（只存白名單內的 base）和 `unwrapped.oauth`（OAuth 往返中的 PKCE），見 `apps/web/src/data/storage.ts:10`。上傳紀錄與刪除 token 只放記憶體（`apps/web/src/data/uploads.ts:1`），payload 也一樣。`src/data/storage-audit.test.ts` 會掃描所有 storage。GTM 預設不載入。 |
| F-WEB-3（高） | **已修正** | `withIdentityToken` 在 `/`、`/privacy` 或 GTM 已經載入過時一律拒絕，並在背景 revoke（`apps/web/src/auth/github.ts:268`）；`reauthForIdentity` 也不接受 GTM 路由當 returnTo。GTM 預設不載入。`src/auth/github.test.ts` 有涵蓋。 |
| F-WEB-1（中） | **已修正** | `readStoredBackend` 只讀 `base`，忽略 `confirmed`（`apps/web/src/api/backend.ts:122`）；非白名單後端的確認只放記憶體；只有白名單內的 base 才會寫入（`backend.ts:312`）。 |
| F-WEB-4（中） | **已修正** | `apps/web/src/auth/revoke.ts`：token 放在模組記憶體，重試 3 次（429 會遵守 Retry-After，5xx 與網路錯誤也重試），pagehide 時用 keepalive 再送一次，body 用 `text/plain`。後端 revoke 有獨立的 bucket，burst 60、每 0.5 秒補 1（`crates/api/src/github.rs:422`）。回歸測試：`f_web_4_revoke_has_its_own_lenient_bucket_sized_for_nat`。 |
| F-API-1（中） | **已修正** | 實測見 `evidence/D3/t1-api-recheck.txt`：trusted peer 沒送 XFF 時，輪換 `X-Real-IP`／`Forwarded` 的 12 個請求，第 11 個起都是 429。程式碼見 `middleware.rs` 的 `client_ip`；另有回歸測試。 |
| F-API-3（中） | **已修正** | production 沒設 `TRUSTED_PROXIES` 就拒絕啟動（`evidence/D3/config-recheck.txt`）。 |
| F-API-2（低） | **已修正** | 同一個 /64、輪換 interface id 的 12 個請求，第 11 個起都是 429（`t1-api-recheck.txt`）。 |
| F-WEB-5（低） | **部分修正** → D3-8 | 網址列的 code 會被清掉，`/auth/github` 也會設 `no-referrer`。但 JS 執行前的初始請求仍帶 code。 |
| F-API-4（低） | **部分修正** → D3-9 | `*.pages.dev`、`*.github.io` 等會被拒絕，但 denylist 有漏網之魚。 |
| F-API-5（低） | **已修正** | 實測 `co%64e=`、`access%5Ftoken=`、`CODE=` 都遮罩了；Bearer 與 body 裡的 canary 也沒有出現在 log（`t1-api-recheck.txt`）。 |
| F-API-7（低） | **已修正** | `redirect_uri` 必須等於 `FRONTEND_URL + auth/github`（`github.rs:119`）。回歸測試 `f_api_7_redirect_uri_is_pinned_to_the_frontend_callback` 斷言錯誤的 URI 不會打到 GitHub。 |
| F-API-6（資訊） | **已改善** | 未知欄位的錯誤不再帶欄位名稱（`pointer: ""`，有回歸測試）。 |
| I-1（資訊） | 仍然存在 | 同源風險要等子網域的決策。殘留見 D3-14。 |
| I-2（資訊） | 交給 D4 | `config.json` 的寫入權限等於完全控制，部署文件要寫明需要 review。 |
| I-3（資訊） | **部分做到** → D3-4 | 已做到：只推已核准的問題、JSON 編碼、heartbeat、走同一個 CORS layer、跨實例 LISTEN/NOTIFY、retract。沒做到：每個 IP 的同時連線上限與 idle timeout。 |

T1 回歸測試的實跑結果：`DATABASE_URL=… scripts/cargo.sh test -p unwrapped-api` 全部通過，共 lib 97、cors 9、github 11、http 10、t1_regressions 8 等 133 項（`evidence/D3/cargo-test.txt`）。

---

## 二、新發現

### D3-1（中）`/v1/events` 的 `landing` 與 `cta_click` 一律回 500

**位置**：`crates/api/migrations/20261205120000_events_create_event_counts.sql:6` 的 `check (name in ('share_click', 'card_download'))`。commit `85380ac` 在 `EventName` 加了 `Landing`、`CtaClick`，卻沒有新增 migration。`src/events/tests.rs` 只測了 `share_click`。

**重現**（`evidence/D3/events.txt` E1 段）：

```sh
for n in share_click card_download landing cta_click; do
  curl -s -o /dev/null -w "$n %{http_code}\n" -X POST -H 'content-type: text/plain;charset=UTF-8' \
    -d "{\"name\":\"$n\",\"card\":\"a\"}" http://127.0.0.1:18463/v1/events; done
```

```
share_click -> 204
card_download -> 204
landing -> 500
cta_click -> 500
ERROR ... new row for relation "event_counts" violates check constraint "event_counts_name_check"
```

**影響**：
- 決策紀錄說 GTM 預設不載入，改用第一方計數量測 UTM 落地與 CTA 轉換。但這兩個事件一筆都存不進去。
- 前端是 fire-and-forget（`analytics/index.ts:92`），錯誤被吞掉，所以畫面上看不出來。
- 每一次落地都會在 server log 留下一筆 ERROR。

**建議修法**：
- 新增 migration：`alter table event_counts drop constraint event_counts_name_check, add constraint … check (name in ('share_click','card_download','landing','cta_click'))`。
- 加一個 `sqlx::test`，對 `EventName` 的每個值都 POST 一次並斷言 204，防止之後再新增事件時漏掉。

### D3-2（中）問題牆待審佇列可以被灌滿

**位置**：`crates/api/src/questions/mod.rs:269`。`pending >= questions_pending_max`（預設 300）時，所有人一律回 429。這是全域上限，不分來源；每個 IP 的額度是 burst 30、之後每 2 秒 1 則，而重複檢查只擋「同樣的文字」。

**重現**（`evidence/D3/questions-flood.txt`）：從 10 個 IP 各送 30 則不同的垃圾問題。

```
accepted=291 in 3.698816218 s      （前一段測試已經佔了 9 則，合計 300）
--- a legitimate attendee from a fresh IP now:
HTTP/1.1 429 Too Many Requests
retry-after: 60
"detail":"The question queue is busy. Please try again in a minute."
```

**影響**：
- 3/13 當天，任何人用 10 個 IP（或一台主機、手機熱點輪換），4 秒就能讓全場投不了稿。
- 要等審核人員一則一則 reject 才會解除，而 `/admin` 沒有批次操作。
- 為了會場 NAT 而改成「不依賴 IP 的防灌水」，反而變成一個全域的 DoS 開關。

**建議修法**（B6b）：
- 每個 client key（IP 或 /64）另外有一個待審上限，例如 20，大小要考慮會場 NAT；全域上限只當最後一道保險。
- 全域上限滿時，優先擋待審數最多的那幾個 key，而不是擋所有人。
- 審核 API 加上批次 reject（例如「某時間點之後、某 key 的全部待審」），C7 在 UI 上提供對應操作。
- 佇列超過 80% 時寫 warn log，方便現場察覺。

### D3-3（中）自訂指令名稱的原文會進到字串

**位置**：`packages/collector/src/shell/index.ts`（指令名稱計數）。依決策紀錄，字典外、用過 3 次以上的指令會以原文保存。只有像使用者名稱、主機名稱、email、repo 名稱或雜湊值的才會改計入「其他」（`c709ba0`）。

**重現**：`pnpm --filter @sitcon/unwrapped exec vitest run --config ../../evidence/D3/fuzz/vitest.config.ts collector-fuzz`（`D3_FUZZ_N=40`）。

- 每個隨機產生的家目錄都埋了約 150–300 個 canary：
  - OS 帳號、主機名稱、repo、owner、branch、檔名、檔案內容；
  - commit message 與 commit 裡的 AWS key；
  - Claude Code 的訊息、路徑、email、URL、程式碼區塊，以及自訂 MCP tool 名稱、model 名稱、tool_result 與 stdout；
  - Codex 的訊息、model、function 名稱與 output；
  - zsh／bash 的指令、參數、env 密鑰、ssh 主機、路徑、腳本名稱、alias。
- 每個家目錄都跑全部 5 個模組（git、agent、shell、semantic、leaks），再跑 fake agent 與 finalize，然後在 framed 字串、`sc42.txt` 與解碼後的 payload 裡搜尋每個 canary（不分大小寫）。密鑰類 canary 也會在 task 檔裡搜尋。

```
D3 fuzz { iterations: 40, refused: 0, leakCount: 40, byKind: { 'payload:custom-cmd': 40 } }
payload … "3": {"0": 88, "1": [["qzjoonmyx", 18], [3, 12], [86, 10], …
```

在 40 個家目錄、上萬個 canary 中，**只有「自訂指令名稱」這一類會外洩，而且 40 次都會發生**。其他各類（密鑰、路徑、repo、email、訊息原文、model、tool 名稱、腳本名稱）都沒有進入 payload，task 檔裡也沒有任何密鑰。詳細結果見 `evidence/D3/fuzz/results.json`。

**影響**：
- 公司內部 CLI、客戶專案的指令名稱（例如 `acme-deploy`）都會以原文進入字串（每個最多 24 字元）。
- PLAN〈字串格式〉寫的是「唯一的自由文字是 agent 寫的 3 句評語」；隱私頁 `pLocalBody` 寫的是「只輸出彙總後的數字與分類代碼」。兩者都與實際行為不符。
- 字串預設不會離開瀏覽器，而且使用者在資料頁看得到內容，所以是中風險，不是高風險。但使用者貼字串給別人、分享指令歌單時，這些名稱會一起出去。分享框是否包含自訂名稱，本次沒有驗證。

**建議修法**（擇一，需要 coordinator 決定）：
1. 只把字典內的指令存成文字，其他一律計入匿名的「其他」，或存成不可逆的類別。
2. 保留現在的行為，但：
   - 修改 PLAN 與 `/privacy` 文案，明確寫出「常用的自訂指令名稱會以原文出現」；
   - 資料頁把這些名稱特別標示出來；
   - collector 加上 `--no-command-names` 選項。
3. 在 collector 的 canary 測試加入這個情境，讓之後採用的規則有測試保護。

### D3-4（中）SSE 沒有同時連線上限與存活時間上限

**位置**：`crates/api/src/questions/mod.rs:455`。stream 只有連線速率限制（burst 10、之後每 10 秒 1 條），沒有同時連線數上限。heartbeat 每 25 秒一次，所以連線永遠不會因為閒置而結束。

**重現**（`evidence/D3/sse.txt`）：

```
### S1. 100 concurrent SSE streams from 10 client IPs (10 each = one burst), held 35 s
established connections to :18463 after 30 s: 100
streams that received a heartbeat: 100
```

**影響**：
- 單一 IP 可以累積 10 + 6×分鐘數 條連線，1 小時約 370 條，而且不會自己斷。
- 換 /64 或換幾個 IP 就能線性放大，耗盡 fd 與 ingress 的連線數，連帶影響 `/wall` 投影與整個 API。
- 每條新連線還會做一次 backlog 查詢。

**建議修法**（B6b）：
- 每個 client key 的同時連線上限，例如 4（一個 `DashMap<IpAddr, Semaphore>`，stream drop 時釋放），再加上全域上限，例如 2,000。
- 每條 stream 最長存活 30 分鐘，到期就結束，讓 EventSource 用 `Last-Event-ID` 重連。
- D4 的部署文件寫明 ingress 的 idle 與 max-connection 設定。

### D3-5（低）公開卡片評語與群組名稱沒有審核，過濾也能繞過

**位置**：
- `crates/api/src/cards/validate.rs:67`（`verdict_problem`）重用 `questions::filter` 的 `has_url`／`has_email`，但比對前沒有做 NFKC 正規化，也沒有檢查髒話。
- `crates/api/src/groups/mod.rs:179`（`clean_name`）只限制長度和 `char::is_control`：不檢查 URL、email、髒話，也不擋 bidi 與零寬字元。

**重現**（`evidence/D3/cards.txt` C1 段）：

```
快來 ｅｖｉｌ．ｃｏｍ 領獎 -> {"id":"r_oN7gdUSN7TV_DtKNu46w", ...}   (201，公開的 README SVG／OG 圖上會畫出這段字)
what the fuck 這 agent  -> {"id":"PIjmPFizWdsJ2cRUvVavwQ", ...}   (201)
```

群組名稱需要 GitHub 身分；這次測試環境沒有開 github 功能，所以只做了程式碼審查。

**影響**：
- 任何人都能做出帶 SITCON 品牌的公開圖片（README 卡、OG 預覽、10 人以上的社群卡），上面寫釣魚網址或髒話。
- 不能注入程式碼：文字一律轉成 path，`/s/{id}` 也不放使用者文字，見〈通過項目〉。風險只在品牌與內容層面。

**建議修法**：
- 共用一個 `normalize_for_screening`：先做 NFKC，去掉 Unicode default-ignorable 字元，再把 `。．｡＠` 當成分隔字元，之後才跑 URL、email、密鑰與髒話檢查。
- 評語與群組名稱也套用 profanity 清單。
- `clean_name` 改用 cards 的 `is_forbidden_char`。

### D3-6（低）問題牆過濾可以繞過

**位置**：`crates/api/src/questions/filter.rs`。`is_forbidden_char` 只擋 `U+202A–202E`、`U+2066–2069`、`U+200B`、`U+FEFF`；URL 與髒話都只比對 ASCII。

**重現**（`evidence/D3/questions-filter.txt`）：下面這些都回 201，進入待審佇列。對照組 `evil.com`、`what the fuck`、`me@evil.com` 都回 422。

```
看 ｅｖｉｌ．ｃｏｍ 這網站   201
加我 evil。com              201
上 evil[.]com 看            201
what the ｆｕｃｋ           201
what the f­ck          201
what the f‌uck         201
fu⁠ck this             201
rtl ‏mark              201
寫信 me＠evil．com          201
```

**影響**：所有問題都要經過人工審核，所以只會增加審核負擔。但 ZWNJ、LRM 這類不可見字元會讓審核人員看到的文字和實際內容不同。

**建議修法**：同 D3-5 的正規化。`is_forbidden_char` 改成和 cards 一樣的範圍（`U+00AD`、`U+061C`、`U+180E`、`U+200B–200F`、`U+2028–202E`、`U+2060–206F`、私用區）。

### D3-7（低）`/v1/events` 可以灌水，`card` 沒有白名單

**位置**：`crates/api/src/events/mod.rs:103`。`card` 只要符合 `^[a-z0-9-]{1,40}$` 就收。每個 IP 是 burst 20、每秒 2 次；`text/plain` 不需要 preflight，任何網站都能讓訪客的瀏覽器送出。

**重現**（`evidence/D3/events.txt`）：

```
### E2. cross-site POST from an arbitrary origin (no preflight needed)
204 acao=
### E3. unbounded card cardinality: 5 distinct per-recipient ids
204 204 204 204 204
### E5. rotating IPv6 /64 behind the trusted proxy (25 requests, 25 prefixes)
204 204 … 204（全部通過）
 share_click   | victim-1-5155  | 1
```

**影響**：
- 計數可以任意灌水。每個 IP 每天約 17 萬次，換 /64 還能線性放大。所以這些數字只能當參考，不能當 KPI。
- `card` 可以任意命名，`event_counts` 的資料列數沒有上限。
- `landing` 的 card 直接取自 `utm_content`，所以發連結的人可以做「每個收件人一個值」，再從 `/v1/admin/stats` 看出誰哪天點過。只有 SITCON 的 admin 看得到，因此是低風險。

**建議修法**：
- 後端為每個 name 建立 card 白名單：share_click／card_download 是卡片種類與 story id；cta_click 是 `cfp`／`tickets`；landing 是 `direct` 與 `card-<kind>`，或另一份明確的活動代碼清單。不在清單上的值存成 `other`。
- 前端 `landingCard` 也套用同一份清單。
- 在 PLAN 與 dashboard 註明這些計數可以偽造。

### D3-8（低）F-WEB-5 殘留：callback 頁的初始請求仍在同源 Referer 帶 code

**位置**：`apps/web/index.html:5` 全站是 `strict-origin-when-cross-origin`，同源請求會送出完整網址。`/auth/github` 的 `no-referrer` 要等 JS 執行（`startApp` 的 `applyReferrerPolicy`）才會生效。

**重現**：`node evidence/D3/referrer.cjs "$(node -p "require.resolve('playwright')")"`（在 `apps/web` 底下執行，輸出在 `evidence/D3/referrer.txt`）。用 Playwright 開 `http://localhost:15463/auth/github?code=D3CANARYCODE&state=s`。

```
requests carrying the code in Referer: 10
  GET /src/app/main.tsx  Referer: http://localhost:15463/auth/github?code=D3CANARYCODE&state=s
  GET /…/noto-sans-tc-123-wght-normal.woff2  Referer: …?code=D3CANARYCODE&state=s
address bar after load: http://localhost:15463/auth/github
meta referrer now: no-referrer
```

production build 的請求比較少，但 JS bundle、CSS、字型仍然會在 JS 執行前送出。

**影響**：code 會留在 sitcon.org 靜態主機的 access log（Referer 欄位）。code 只能用一次、綁定 PKCE，而且幾秒內就會被換掉，所以是低風險。

**建議修法**：
- `index.html` 全站改用 `<meta name="referrer" content="strict-origin">`：本 app 不需要同源的完整 Referer。
- 或者由 D4 在靜態主機對 `/auth/github` 回應 `Referrer-Policy: no-referrer` 標頭。

### D3-9（低）F-API-4 殘留：多租戶 denylist 有漏網之魚

**位置**：`crates/api/src/config.rs:84` 的 `MULTI_TENANT_SUFFIXES` 與 `OriginPattern::parse`。

**重現**（`evidence/D3/config-recheck.txt`）：下面這些 pattern，production 都可以正常啟動（`configuration loaded … patterns=1`）：

```
https://*.com.tw   https://*.org.tw   https://*.co.uk   https://*.gitlab.io
https://*.azurewebsites.net   https://*.appspot.com   https://*.surge.sh
https://*.r2.dev   https://*.deno.dev   https://*.up.railway.app
```

**影響**：`*.com.tw` 會允許任何台灣公司的網域。這屬於設定防呆：只要少打一段就會整片開放，而 CORS 是 `text/plain` 以外端點的唯一來源限制。

**建議修法**：
- 2 個字母的 ccTLD 前一段是 `com|org|net|edu|gov|co|ac|or|ne|go` 時，要求 `*` 之後至少再多一段。
- 把上面這些後綴補進清單。
- 或者 production 乾脆禁用 pattern，只允許 exact origin；pattern 只給 preview 環境使用。

### D3-10（低）社群卡門檻可以用分身帳號拆解

**位置**：`crates/api/src/groups/mod.rs:401`，`members < MIN_MEMBERS` 時回 404。

**問題**：
- 攻擊者用 9 個自己的 GitHub 帳號加入，再加上 1 位目標成員，就湊滿 10 人。
- 扣掉自己已知的 9 筆，就能精確算出這位成員的 persona、commit 數與最常問的問題類型。
- 成員退出再加入時比對前後的彙總，也能做同樣的推算。

**影響**：這些欄位的敏感度不高（類型代碼與一個 commit 數），GitHub 帳號也要一個一個申請，所以是低風險。

**建議修法**：接受並寫進 PLAN 的風險清單；或者 commits 只顯示四捨五入或分級後的值。

### D3-11（資訊）purge 的邊界

- `purge::run_at`（`crates/api/src/purge/mod.rs:45`）每小時刪除 twins、groups、group_members、questions，purge 測試都通過。但過了 `purge_after` 之後，POST 端點仍然收新的資料，最多會留 1 小時才被下一輪刪掉。
  - 建議：`now > purge_after` 時，twins、groups、questions 的寫入一律回 410（或 `feature-off`），`/v1/meta` 的 features 也一併關閉。
- cards 依 PLAN 保留到使用者刪除，刪除後留下 tombstone，只剩 id、種類與 utm。這和承諾一致。
- `event_counts` 沒有個人資料，不在 purge 範圍內，這是合理的。
- D4 要在部署文件寫明：資料庫備份與 PITR／WAL 的保存期限（例如 ≤ 7 天），並在 3/13 後確認備份也已過期。否則「3 月 13 日後刪除」只在主庫成立。

### D3-12（資訊）隱私聲明與實作的出入

逐條對照見第四節。需要修改的有：
- PLAN.md 草稿第 7 條「網站只用 sitcon.org 既有的 GTM 記錄瀏覽次數」與實作不符：實作預設不載入 GTM，改用第一方計數。決策紀錄已經標成待使用者確認。
- `/privacy` 的 `pTrackingBody`（`packages/content/copy/optin.ts:102`）：
  - 寫「只有首頁和隱私頁使用 GTM」，但預設其實完全沒有 GTM；
  - 第一方計數只提到「分享與下載次數」，沒有提 `landing`（含 utm_content）與 `cta_click`。
- `pLocalBody`「只輸出彙總後的數字與分類代碼」：見 D3-3。
- 聯絡信箱：`config.json` 沒有設 `contactEmail`，隱私頁就不會顯示聯絡方式（`privacy-page.tsx:2`）。上線前必須設定。

### D3-13（資訊）卡片只能靠刪除連結刪除

決策紀錄已經接受「v1 不做 GitHub 刪除」。後端仍保留 `Authorization: GitHub` 的刪除路徑（`cards/mod.rs:463`），前端則不會綁定 owner。PLAN 寫的是「README 卡保留到你刪除為止」，所以連結遺失的卡片會永久公開。建議 `/privacy` 或上傳完成畫面明確寫出這一點；C6b 的提示已經有，這裡只是提醒。

### D3-14（資訊）OAuth 往返期間的 sessionStorage

`unwrapped.oauth`（`apps/web/src/auth/github.ts:136`）在 GitHub 往返期間存著 verifier、state、backend 與 returnTo；群組流程的 returnTo hash 裡還有 persona、commits、問題類型。
- 同源腳本可以讀到 verifier，再配合網址上的 code，就能自己去換 token。
- 這是 T1 I-1（共用 origin）的殘留。GTM 預設不載入時，只剩「sitcon.org 其他頁面被攻破」這種情況。根本解法仍然是獨立子網域。

### D3-15（資訊）宇宙雙胞胎的探測

`find_match`（`crates/api/src/twins/mod.rs:206`）會把最接近的人的城市、贈送指令與相似度回給任何加入者。攻擊者可以用構造的向量大量加入（burst 15、之後每 4 秒 1 次），粗略掃出各種特徵組合的城市分布。只能得到城市層級的資訊，而且沒有聯絡管道，所以是可以接受的風險。

### DEP 依賴套件

| 指令 | 結果 | 證據 |
| --- | --- | --- |
| `pnpm audit` | `No known vulnerabilities found` | `evidence/D3/pnpm-audit.txt` |
| `scripts/cargo.sh audit`（1617 筆 advisory，349 個 crate） | 沒有漏洞；1 個警告：`basic-toml 0.1.10` unmaintained（RUSTSEC-2026-0374，build-time 依賴） | `evidence/D3/cargo-audit.txt` |

---

## 三、通過項目

**字串解碼的 DoS**（`evidence/D3/codec-dos.txt`；Node 與瀏覽器的 DecompressionStream 兩條路徑都測過）：

```
compression bomb: 6 MB of zeros            chars=    7805 node=decompress_limit 2.0ms web=decompress_limit 10.7ms
CBOR nested arrays, depth 20000            chars=      62 node=cbor_invalid 0.5ms web=cbor_invalid 3.7ms
CBOR nested maps, depth 20000              chars=      90 node=cbor_invalid 0.2ms web=cbor_invalid 0.7ms
CBOR array claiming 2^52 items             chars=      24 node=cbor_invalid 0.1ms web=cbor_invalid 0.4ms
CBOR text claiming 4 GB                    chars=      25 node=cbor_invalid 0.1ms web=cbor_invalid 0.5ms
CBOR 60 KB flat array of 0                 chars=     121 node=schema_invalid 3.8ms web=schema_invalid 3.4ms
1,000,000-char paste of fake candidates    chars=  999989 node=crc_mismatch 50.9ms web=crc_mismatch 30.0ms
1,000,001-char paste                       chars= 1000001 node=too_long 0.0ms web=too_long 0.0ms
10 MB paste of zero-width chars            chars=10000000 node=too_long 0.0ms web=too_long 0.0ms
```

- 解壓縮上限 64 KB（串流途中就中止）。CBOR 有深度上限 16，宣告的長度不能超過剩餘的 input，也要求 canonical 編碼。貼上上限 100 萬字元。
- CRC 不是 MAC，但通過 CRC 之後仍有上述上限，所以不影響。

**評語與問題的 XSS**（DOM、canvas、SVG、OG、`/s/{id}`）：
- 前端的 `dangerouslySetInnerHTML` 只有 5 處，來源都是 `import.meta.glob` 打包的插畫（`assets/illustrations/index.ts:64`），名稱來自 enum，不接受使用者輸入。
- 評語、問題與群組名稱一律以 React 文字節點，或 canvas `fillText`（卡片合成器、`/wall` 的 particle-text）呈現，沒有字串拼接的 SVG 或 HTML。
- README SVG（`evidence/D3/readme-xss.svg`）：
  - askama HTML escape 之後，文字經 usvg 轉成 path；
  - 輸出裡沒有 `<script`、`<text`、`href`、`<foreignObject`、` on`；
  - 標頭有 `CSP default-src 'none'`、`nosniff`、`CORP cross-origin`。
- OG PNG 由 resvg 產生，image href resolver 已停用。
- `/s/{id}`（`evidence/D3/landing.html`）：
  - 不放任何使用者文字（類型與名人名稱都由伺服器查表）；
  - redirect 目標固定為 `FRONTEND_URL` 加上固定的 UTM，不是 open redirect；
  - CSP 只允許該頁自己 inline script 的 hash，並有 `base-uri 'none'`、`form-action 'none'`、`frame-ancestors 'none'`；
  - 未知或格式錯誤的 id 回 404。
- `/admin` 的問題列表以 React 文字呈現。

**後端**：
- CORS 矩陣（`evidence/D3/cors.txt`）：大小寫、http、`:443`、結尾點、`null`、前後綴相似的 origin 都拿不到 ACAO。preflight 只允許 GET、POST、DELETE 與 `content-type`、`authorization`，`max-age` 600，不帶 credentials。SSE 也走同一個 layer：不允許的 origin 沒有 ACAO。
- `text/plain` 端點的 CSRF 面（`evidence/D3/text-plain.txt`）：只有 `github/revoke` 與 `events` 接受 `text/plain`；questions、cards、twins、groups 對 `text/plain`、form、multipart 都回 400。所有 DELETE 都需要 `Authorization`，因此一定會觸發 preflight。
  - revoke 被跨站呼叫的風險：攻擊者必須先知道 token，最多只能讓 token 失效。
  - events 被跨站呼叫的影響見 D3-7。
- 刪除授權：cards、twins、questions、group 成員都用 43 字元的 token，伺服器只存 SHA-256，用常數時間比較。錯誤的 token 回 401，未知的 id 回 404。id 是 16 bytes 亂數，所以回應碼的差異沒有實際影響。群組可以用成員自己的 token，或 GitHub 身分退出。
- admin（`evidence/D3/admin.txt`）：
  - 沒有 token 回 401，錯誤的 token 回 403；SHA-256 加常數時間比較；第 31 次猜測起回 429；token 不會出現在 log。
  - 前端 `/admin` 的 token 只放在 React state，用 `type=password autoComplete=off`，從不寫進 storage 或網址。
  - 建議 D4 寫明 admin token 至少要有 128 bits 亂數：hash 沒有加鹽，弱 token 一旦 hash 外洩就能離線破解。
- rate limit 的 key：只信任 trusted proxy 送來的 XFF，取最右邊不信任的那一跳；IPv6 以 /64 為單位（實測見第一節）。body 上限 16 KB，20 KB 回 413。
- purge：`src/purge/tests.rs` 全部通過（時間注入、紀錄 run、`/v1/meta` 的 `purge_last_run`）。

**前端**：
- 群組的 returnTo hash（`apps/web/src/routes/groups/intent.ts`）：
  - 白名單 key、每個 key 只能出現一次，每個值都驗證格式；讀一次就立刻用 `replaceState` 清掉。
  - 自己做的連結（沒有 identity token）只會預填表單，**不會自動跳到 GitHub 授權、也不會自動加入**，所以沒有強迫加入群組的 CSRF。
  - 欄位只有 persona、commits、問題類型與群組代碼或名稱。
- `safeReturn`（`routes/auth/route.tsx:28`）只接受 `/` 開頭、不是 `//` 開頭的路徑。`/\evil` 這種寫法理論上會被瀏覽器當成跨站網址，但來源只有同源的 sessionStorage，而且 `history.replaceState` 遇到跨站網址會直接丟例外，所以不構成風險。建議順手改成用 `new URL(path, origin).origin === location.origin` 判斷。
- GTM：
  - `config.json` 沒有 `gtmId` 就完全不載入；
  - 有 `gtmId` 時，只在 `/`、`/privacy` 且沒有個人資料時載入，載入前先清理網址；
  - 送進 dataLayer 的只有 `page_view`；
  - 離開 GTM 頁面時整頁重新載入。
- 相關單元測試 15 個檔案、196 項全部通過（`evidence/D3/web-tests.txt`）。

**collector**：
- 除了 D3-3，40 個隨機家目錄的 fuzz 沒有任何 canary 進入 payload，task 檔裡也沒有任何密鑰。
- 每一次都能成功 finalize（`refused: 0`）。

---

## 四、隱私聲明對照表

承諾以 PLAN.md〈隱私聲明（草稿）〉與 `/privacy` 文案（`packages/content/copy/optin.ts:74–115`）為準。

| # | 承諾 | 程式碼位置 | 測試或證據 | 結果 |
| --- | --- | --- | --- | --- |
| 1 | 原始資料不離開你的電腦；collector 只輸出彙總的數字與分類代碼 | `packages/collector/src/{git,agents,shell,leaks}`；finalize 驗證 `src/semantic/validate.ts` | `test/canary.test.ts`、`src/semantic/e2e.test.ts`、`evidence/D3/fuzz/results.json`（40 個家目錄） | **部分不符**：自訂指令名稱會以原文出現（D3-3） |
| 2 | 網站不保存資料，預設不傳任何內容到 SITCON 伺服器 | 只在使用者勾選後才上傳（`cards/optin`、`stories/act2/06-twin`、`routes/groups`、`stories/act3/03-bring-question`）；storage 規則 `apps/web/src/data/storage.ts` | `src/data/storage-audit.test.ts`、`cards/optin/optin.test.ts` | 符合。預設會送出匿名的 `landing` 計數（不含內容），建議在文案提到（D3-12） |
| 3 | 字串可以自己檢查，播放前會先看到全部內容 | codec 解碼（`packages/codec`）、資料頁（C1 `flow/` 的 F5） | codec golden vectors、C1 E2E | 符合 |
| 4 | 語意分析由你自己的 agent 完成，送出前移除程式碼與疑似密鑰，SITCON 收不到 | `packages/collector/src/semantic/{mask,select,tasks}.ts` | `src/semantic/e2e.test.ts`（canary 不出現在 task 檔）；D3 fuzz 中 task 檔沒有密鑰 | 符合 |
| 5 | GitHub 只要求 `read:user user:email`；不保存 token | `apps/web/src/auth/github.ts:18`；`crates/api/src/github.rs`（不存、不寫 log、`no-store`）；`auth/revoke.ts` | `tests/github.rs`、`tests/log_masking.rs`、`auth/github.test.ts`、`auth/revoke.test.ts` | 符合 |
| 6a | 上傳一定經過同意，只傳各自需要的欄位 | cards：`cards/validate.rs`（persona、名人 id、評語、agent id、GitHub login）；twins：向量、城市、指令 id；groups：persona、commits、問題類型；questions：文字與來源 | `cards/tests`、`twins/tests.rs`、`groups/tests.rs`、`questions/tests.rs` | 符合。PLAN〈伺服器只存這些〉沒列出的實際欄位：雙胞胎多存城市與贈送指令，社群卡多存群組名稱與成員的 HMAC(github id)，建議補進表格 |
| 6b | README 卡保留到你刪除為止，其餘在 2027-03-13 年會結束後刪除 | `crates/api/src/purge/mod.rs`（預設 `2027-03-13T23:59:59+08:00`，每小時執行）；cards tombstone 在 `cards/mod.rs:479` | `src/purge/tests.rs`；`/v1/meta.purge_last_run` 交給 D4 的 `purge-check.yml` | 符合。邊界問題見 D3-11 |
| 6c | 每一項都能一鍵刪除（PLAN） | `DELETE /v1/{cards,twins,questions}/{id}`、`DELETE /v1/groups/{code}/members/me`；前端 `/me#del=…` | C6b 的 E2E（上傳 → 刪除） | 符合，但卡片只能靠刪除連結（D3-13） |
| 7 | 不追蹤你的內容，年度回顧的內容不會進任何分析或廣告工具 | `apps/web/src/analytics/index.ts`（dataLayer 只收 `page_view`；GTM 預設不載入）；`crates/api/src/events`（只存 day、name、card） | `analytics/analytics.test.ts`、`app/startup.test.ts`、`events/tests.rs` | 內容方面符合。文案提到的 GTM 與實作不符，`landing`／`cta_click` 目前存不進去（D3-1、D3-12） |
| 8 | 宇宙雙胞胎只限 18 歲以上，只顯示城市，沒有聯絡管道 | `crates/api/src/twins/mod.rs:163`（沒勾 18+ 回 422）；回應只有 city、gift_command、similarity | `twins/tests.rs`、`api/twins.test.ts` | 符合（18+ 是自行勾選，這是設計上接受的限制） |
| 9 | 名人配對只是好玩，在世者可以要求移除 | `packages/content/data/celebrities*` | G2 結案紀錄 | 不屬於安全範圍；移除流程需要聯絡信箱（D3-12） |
| 10 | 聯絡我們 | `config.json` 的 `contactEmail` → `privacy-page.tsx` | — | **未設定**，上線前必須補上（D3-12） |
| PLAN | 自由文字一律跳脫後才顯示，含疑似密鑰就拒收 | 前端解碼後的二次檢查（C1）；cards、questions 的 `looks_like_secret` | 見〈通過項目〉的 XSS 段 | 符合 |
| PLAN | 不把年度回顧資料送進 GTM 或 Pixel（sitcon.org 同源風險） | storage 只有兩個 key，都不敏感；GTM 預設不載入 | `storage-audit.test.ts`、`analytics.test.ts` | 符合；殘留風險見 D3-14 與 T1 I-1 |

---

## 五、重現環境與指令

```sh
DB_PORT=54873 docker compose -p d3-security up -d db
scripts/cargo.sh build -p unwrapped-api
. evidence/D3/env.sh          # APP_ENV=production、TRUSTED_PROXIES=127.0.0.1、FEATURES=cards,twins,groups,questions
~/.cache/sitcon-unwrapped/target/debug/unwrapped-api > evidence/D3/server.log 2>&1 &
# 各段 curl 指令就在對應的 evidence/D3/*.txt 檔案開頭
DATABASE_URL=postgres://unwrapped:unwrapped@127.0.0.1:54873/unwrapped scripts/cargo.sh test -p unwrapped-api
cd packages/collector && D3_FUZZ_N=40 pnpm exec vitest run --config ../../evidence/D3/fuzz/vitest.config.ts
cd apps/web && pnpm exec vitest run --maxWorkers=2 src/api src/auth src/data src/app/startup.test.ts src/analytics src/routes/groups src/cards/optin src/routes/privacy src/routes/wall
DB_PORT=54873 docker compose -p d3-security down -v
```

這次沒有開啟 github 功能（沒有 OAuth App 的憑證），所以 GitHub 身分相關的路徑（群組名稱、建立與加入群組、用 GitHub 刪除卡片）只做程式碼審查，並引用既有的 mock 測試（`tests/github.rs`、`groups/tests.rs`），沒有呼叫真實的 api.github.com。
