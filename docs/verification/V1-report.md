# V1 獨立驗證報告：storyboard 與實作的逐項比對

- 驗證對象：main `8be7471`（含 C5 Headline 修正與 lazy 路由）。
- 依據：`docs/design/storyboard.md`、`docs/design/motion-grammar.md`、`docs/design/G1-decisions.md`、`docs/impl/decision-log.md`（後來的決定優先）、`docs/impl/tasks/C*.md`、`PLAN.md`。
- 範圍：只出報告，沒有改任何程式碼。

## 0. 方法與實際跑過的指令

1. 逐頁閱讀 `apps/web/src/stories/**`、`routes/**`、`flow/**`、`cards/**`、`motion/**`、`stories/engine/**`，把 storyboard 元素表的每一列對到程式碼。
2. 文案與動態文法用 grep 檢查，再讀可疑的地方。
3. 抽樣渲染：`vite` dev server（`__LAB__` 為 true）加上 Playwright（Chromium，iPhone 15 裝置設定），用 `/story?fixture=&story=&freeze=` 截了 16 個 story 畫格，加上首頁與問卷，共 18 張。另外用腳本量首頁字標的寬度、讀 KineticText 在 Chromium 的實際切分。

| 指令 | 結果 |
| --- | --- |
| `pnpm install --frozen-lockfile` | Done in 583ms |
| `pnpm --filter @unwrapped/content test` | 4 files、578 tests 全過（每條文案都在字數上限內） |
| `grep -rnP "[\x{4e00}-\x{9fff}…]" apps/web/src`（排除測試與註解） | 0 筆 CJK 字面字串（只有一個 regex 字元範圍） |
| `node shots.mjs`（Playwright，18 張截圖） | 全部完成，`pageerror` 0 筆 |
| `node measure.mjs`（首頁 h1 寬度） | 375 寬：h1 `scrollWidth` 504、容器 319、整頁 `scrollWidth` 532；393 寬相同 |
| lab `available` 讀出 | full 21 張；sparse 10 張；no-agent 13 張（含 2.0）；no-github 20 張（無 1.9） |

沒有跑的：全 repo 的 lint、typecheck、vitest、e2e（各任務已跑過；這份報告只做比對）。也沒有在實機 Safari 上看。

證據截圖在 worktree 的 `evidence/V1/`（已在 `.gitignore`，不 commit）：
`/home/nathan/orca/workspaces/2027-unwrapped/v1-verification/evidence/V1/<名稱>.png`，名稱有 `home`、`quiz`、`p0`、`1.2`、`1.3`、`1.7-guess`、`1.7-reveal`、`1.10`、`2.0-solo`、`2.1`、`2.2`、`2.4`、`2.5`、`2.6-invite`、`3.1`、`3.2`、`3.3`、`3.4`。

## 1. 整體評估

實作的完成度很高。21 個 story、三張換幕卡、2.0、問卷、卡片頁與六個 O 頁面都在，而且多數元素的位置、時間軸與跳過規則都照 storyboard 寫成常數（`T11`、`T12`… 都標了 storyboard 出處）。PLAN 的功能清單逐條都找得到實作，42 彩蛋 9 處全部到位。文案沒有 CJK 字面字串，字數全部在上限內。動態幾乎都綁在 progress 上，往回翻會反轉方向，reduced-motion 也有完整的 crossfade 路徑。

問題集中在三類：

1. **一個功能整個沒做**：每個 story 的分享鈕（storyboard §0.2、PLAN「每個 story 都能單獨分享」）。`shareFrame` 都寫好了，但只有 lab 會呼叫。
2. **肉眼可見的版面錯誤**：首頁字標超出畫面、片尾英文句被切在單字中間、2.4 在「立刻輪換」旁邊說「安全」。
3. **互動頁的時間軸被引擎綁死**：interactive 頁固定 2 秒前導、4.4 秒揭曉，造成 3.2 的鋪陳句不到一秒就消失，以及 2.6 按「先不要」、3.3 按「拿走我的卡」之後有 4.4 秒什麼都不發生。

## 2. 最值得優先修的前 10 項

| # | 問題 | 嚴重度 | 修法 | owner |
| --- | --- | --- | --- | --- |
| 1 | 每個 story 沒有分享鈕，也沒有 `utm_content=story-<id>` 的分享網址 | 功能缺失 | player chrome 在 Z4 右下加 44px 圖示鈕，progress ≥ 0.7 淡入；按下時用 `shareFrame(vm)` 加 C6a 的 story frame 合成 PNG，在 click handler 裡同步呼叫 `navigator.share`；2.6 狀態 A/B、換幕卡不顯示 | B2（player）＋ C6a（story frame） |
| 2 | 首頁字標「Unwrapped」寬 504px，375/393 寬的手機上被切掉，整頁可以左右捲 | 體驗明顯受損 | 字標改用會縮字的 Headline，或依寬度選字級（同 1.2 的 `heroSizeClass` 做法）；加一個 375 寬的 e2e 斷言 `scrollWidth <= innerWidth` | C1 |
| 3 | 片尾「So long, and t / hanks…」在單字中間斷行 | 體驗明顯受損 | `splitKinetic` 對拉丁字母改成整個單字一個 unit（或把同一單字的 grapheme 包進 `whitespace-nowrap` 的外層）；CJK 也要保留避頭點規則 | B2（motion）＋ C4 |
| 4 | 2.4 找到 23 把 key、章是「立刻輪換」，旁邊卻印「安全，但我們看見了你的努力」 | 體驗明顯受損 | `exampleLine` 只在 `onlyExampleKeys` 時回傳；分享框同步 | C3 |
| 5 | 2.6 按「先不要」後停在只剩標籤的頁面 4.4 秒；storyboard 要直接前進 | 體驗明顯受損 | StoryProps 加一個「完成並直接前進」（跳過 reveal）的出口，decline 用它 | B2 ＋ C3 |
| 6 | 3.3 按「拿走我的卡」或「先不寫」後，畫面停 4.4 秒沒有任何變化才進片尾 | 體驗明顯受損 | 同第 5 項，送出完成就直接前進；或 reveal 期間給明確回饋 | B2 ＋ C4 |
| 7 | 3.2 的鋪陳被壓進 2 秒：「答案，你今年拿了 N 個」只出現約 0.9 秒 | 體驗明顯受損 | interactive timeline 允許每頁自訂 `introMs`（3.2 需要 4.4s），恢復 storyboard 的 120 / 2400 / 3000 / 3200 / 4400 | B2 ＋ C4 |
| 8 | 3.1 最後一幀「58 次 推翻 agent 的提議」大字與下方三數並列重複；起司看不出是起司，和黑洞疊成一團 | 體驗明顯受損 | 第三段在 10800ms 三數並列出現時退場（需 coordinator 改 storyboard）；起司移到不與黑洞重疊的位置並請設計師看過（design-qa 已列） | C4 ＋ E1，coordinator 核准 |
| 9 | 2.5、2.6、2.1 的文字下方宇宙仍很亮，Feeling/Judging 等淡色字與 halftone 點互相干擾 | 體驗明顯受損 | 提高 `useTextDim` 的調暗強度或範圍，對淡色字（`cream-faint`）用像素取樣驗證 ≥4.5:1（同 /wall 的做法） | B1 ＋ C3 |
| 10 | Signal Pink 用在非 SITCON 行動：卡片頁「分享」、2.6「加入配對」 | 細節偏離 | 改成 `accent`（Orbit Blue）或第二幕的 Lavender；Signal Pink 只留給問題與 SITCON CTA（decision-log C1、C5–C7 規則） | C6a、C3 |

## 3. 依嚴重度的問題清單

### 3.1 功能缺失

| # | 畫面 | 元素 | 狀態 | 證據 | 建議修法 | owner |
| --- | --- | --- | --- | --- | --- | --- |
| F-1 | §0.2 所有 story | 分享鈕（70% 後淡入） | 缺少 | `stories/engine/story-player.tsx:638-667` chrome 只有進度條、暫停、關閉；`grep shareFrame(` 只在 `routes/story/lab/story-lab.tsx:305-306` | 見前 10 項 #1 | B2、C6a |
| F-2 | §0.4 分享框 | 分享網址 `utm_content=story-<id>` | 缺少 | 全 repo 沒有 `story-${…}` 的 UTM 組法 | 隨 F-1 實作；只帶首頁加 `utm_content`，不帶個人資料 | B2、C6a |

其餘 PLAN 功能都有實作，見 §6。

### 3.2 體驗明顯受損

| # | 畫面 | 元素 | 狀態 | 證據 | 建議修法 | owner |
| --- | --- | --- | --- | --- | --- | --- |
| X-1 | F1 首頁 | 字標 | 偏離（爆版） | `routes/index/route.tsx:35`（`text-6xl` = 88px）；`evidence/V1/home.png`；量測見 §0 | 見 #2 | C1 |
| X-2 | 3.4 片尾 | 片尾句 | 偏離（斷字） | `motion/kinetic-text.tsx:40`：去掉空白後 32 個 grapheme × 18ms = 576 < 600，所以沒有改成逐詞，每個字母各自是 inline-block；`stories/act3/04-credits/credits.tsx:96`；`evidence/V1/3.4.png` | 見 #3。3.2 評語與 3.3 標題也用 grapheme 模式，含英文的評語（例如提到 Claude Code）會同樣斷字 | B2、C4 |
| X-3 | 2.4 Mostly Harmless? | 範例 key 句 | 偏離（矛盾） | `stories/act2/04-leak/model.ts:66` 用 `exampleKeySeen ||`；`evidence/V1/2.4.png` | 見 #4 | C3 |
| X-4 | 2.6 雙胞胎 | 「略過」 | 偏離 | `stories/act2/06-twin/twin.tsx:297-300` decline 後呼叫 `onInteractiveDone`，進入 4.4s reveal；`model.ts:61-62` declined 顯示 `'none'` | 見 #5 | B2、C3 |
| X-5 | 3.3 帶著問題來 | 拿卡、略過 | 偏離 | `stories/act3/03-bring-question/bring-question.tsx:97` `finish()` 只呼叫 `onInteractiveDone`；`stories/engine/timeline.ts:17,23` reveal 固定 4.4s | 見 #6 | B2、C4 |
| X-6 | 3.2 評語 | 答案數、鋪陳、來源、評語、指示 | 偏離（時間軸） | `stories/act3/02-verdict/model.ts:16-24`（120/1000/1300/1400/1850，註解承認是被引擎 2s 前導壓縮）；storyboard 是 120/2400/3000/3200/4400 | 見 #7 | B2、C4 |
| X-7 | 3.1 三個為什麼 | 第三段與三數並列 | 多出（重複字） | `stories/act3/01-three-whys/three-whys.tsx:11` 第三段沒有 exitAt；`evidence/V1/3.1.png` 同一畫面兩次「58 次 推翻 agent 的提議」 | 第三段在 `T31.row` 退場（storyboard 改「10800ms 退場」，需 coordinator 核准） | C4 |
| X-8 | 3.1 三個為什麼 | 起司 | 偏離 | `evidence/V1/3.1.png`：起司浮在黑洞上緣，看不出楔形，洞也辨識不出 | 起司與黑洞錯開（storyboard：黑洞在背景 40%），起司加不透明底色；設計師複核（design-qa 已列 E1） | E1、C4 |
| X-9 | 2.5、2.6、2.1、2.0 | 文字下方調暗 | 偏離 | `evidence/V1/2.5.png`（Lurker、Feeling、Judging 與點陣混在一起）、`2.6-invite.png`、`2.0-solo.png` | 見 #9 | B1、C3 |
| X-10 | 1.7、2.6 C | 揭曉長度 | 偏離 | storyboard 1.7 揭曉 6s、2.6 B 5s / C 7s；引擎 reveal 固定 4.4s（`timeline.ts:17-29`） | 同 #7，允許每頁自訂 `revealMs` | B2、C2b、C3 |

### 3.3 細節偏離

| # | 畫面 | 元素 | 狀態 | 證據 | 建議修法 | owner |
| --- | --- | --- | --- | --- | --- | --- |
| D-1 | K 卡片頁、2.6 | 主要按鈕顏色 | 偏離 | `routes/cards/cards-page.tsx:287`、`stories/act2/06-twin/twin.tsx:149` 用 `primary`（Signal Pink） | 見 #10 | C6a、C3 |
| D-2 | 共用 UI | `motion-state` 會 tween 顏色 | 偏離 | `styles/theme.css:271-272` `transition-property: opacity, background-color, border-color, color`；用在 Switch、Checkbox、Input、Tabs、RadioGroup、卡片頁頁碼點 | 顏色改成即時切換，只保留 opacity/transform（motion-grammar §0-1） | A2 |
| D-3 | 1.7、2.6 C | 指令名的等寬字 | 偏離 | storyboard 1.7 選項與排行、2.6 禮物都寫「等寬字」；`stories/**` 沒有任何 `font-mono` | 加 `font-mono`（token 若沒有等寬字型，請 A2 加 Noto Sans Mono 或決定維持 Noto Sans 並改 storyboard） | C2b、C3（或 coordinator 改 storyboard） |
| D-4 | 2.2 生氣 | 24 小時環 | 偏離 | storyboard：直徑 60% 寬；`evidence/V1/2.2.png` 實際約 20–25% 寬，0/6/12/18 刻度字很小 | Z3 只有 18% 高，放不下 60% 寬的環：讓環跨 Z3–Z4 或把鬼打牆移到環旁 | C3 |
| D-5 | 2.2 生氣 | 環上的 0/6/12/18 刻度 | 多出 | `stories/act2/02-anger/anger.tsx` `[0, 6, 12, 18].map`；storyboard 沒有刻度，理由寫「不需要文字解釋分布」 | 刻度是數字不是文案，影響小；保留的話請 coordinator 在 storyboard 補理由 | C3、coordinator |
| D-6 | 2.2 生氣 | 引言進場 | 偏離 | storyboard：逐字 `stagger.grapheme`；實作 `Reveal variant="hero"`（`anger.tsx:107`） | 改 `KineticText granularity="grapheme"`（先修 X-2） | C3 |
| D-7 | 2.1 陣容 | 模型膠囊、打字數 | 偏離（位置） | storyboard：Z3 左、Z3 右；實作都在 Z2，因為 Z3 給了軌道（`lineup.tsx` 註解） | 版面合理，請 coordinator 在 storyboard 追認 | C3、coordinator |
| D-8 | 2.3 合作 | 型態名 | 偏離（位置） | storyboard：百分比右側；實作在百分比下方（`collab.tsx`） | 同上，追認即可 | C3、coordinator |
| D-9 | 3.2 評語 | 三張卡的排列 | 偏離（已由 spec 覆蓋） | storyboard：垂直排列；C4 spec 要「左右翻看」，實作是水平 snap 捲動 | 以 C4 spec 為準，storyboard 需同步 | coordinator |
| D-10 | 3.4 片尾 | 彩蛋計時 | 偏離 | `credits.tsx:66-68` 用 `setTimeout` 推進三行；motion-grammar §0-5 不用 setTimeout 推進畫面。暫停鍵在彩蛋期間不會凍結 | 彩蛋綁在一個自己的 MotionValue clock，跟著 `paused` 停 | C4 |
| D-11 | F2–F4 進入流程 | 往回的退場方向 | 偏離 | `flow/ui.tsx:47` 退場固定 `exitY(1)`；按「上一步」也往上退 | `Enter` 接受方向（同 quiz 的 `dir`） | C1 |
| D-12 | K 卡片頁 | 進場位移 | 偏離 | `routes/cards/cards-page.tsx` 的 `enter()` 寫死 `y: 12`，不是 `offset.enterY`（24） | 改用 token | C6a |
| D-13 | 1.10 名人 | 第 2、3 名卡的領域與年代 | 偏離 | `evidence/V1/1.10.png`：被第 1 名卡蓋住，只露出名字和 % | 側卡把資料行移到名字上方，或第 1 名卡往下移 | C2b |
| D-14 | /groups | 沒有資料時的「拆開我的 2026」連結 | 多出 | `routes/groups/groups-page.tsx:300-306`；storyboard O5 沒有 | 合理的入口，請 coordinator 追認 | C7、coordinator |
| D-15 | /wall | SITCON 標誌 | 偏離（等素材） | `optin.wallMark` 文字字標；storyboard 是 LOGO SVG | 等 KV 素材（decision-log B6a 已記） | C7、使用者提供素材 |
| D-16 | KineticText（3.2、3.3） | CJK 避頭點 | 偏離 | 逐字 inline-block 會讓標點獨自落到行首、或拆開詞（`3.2.png`：「為什 / 麼」） | 隨 X-2 修；逐字動畫外層保留瀏覽器的換行規則 | B2 |

## 4. 逐畫面比對表

狀態：✓ 符合；缺少；多出；偏離。已被 decision-log 或 C spec 覆蓋的差異標「✓（決議）」。

### 4.1 StoryPlayer 共用（§0.2–§0.4）

| 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- |
| 進度條（每 story 一段、依幕上色、scaleX） | ✓ | `stories/engine/progress-bar.tsx`；換幕卡不佔段 | — | B2 |
| 互動頁 8 秒後呼吸、reduced 固定 0.75 | ✓ | `progress-bar.tsx`、`timeline.ts:breatheAfterMs` | — | B2 |
| 暫停鈕、關閉鈕 44px 圖示 | ✓ | `story-player.tsx:647-667` | — | B2 |
| 分享鈕 | 缺少 | F-1 | 見 #1 | B2、C6a |
| 整頁退場 `duration.exit`＋`offset.exitY`、往回反向 | ✓ | `story-player.tsx` `pageVariants`、`AnimatePresence mode="popLayout" custom={direction}` | — | B2 |
| 往回時跳過換幕卡 | ✓（決議） | `playlist.ts:prevIndex` | — | B2 |
| aria-live announce | ✓ | `story-player.tsx:571` 加上各 story 的 `announce` | — | B2 |
| 分享框（brand、膠囊、foot、042°） | ✓（模板存在） | `cards/templates/story-frame.ts`、各 story 的 `shareFrame` | 隨 F-1 接上 | C6a |

### 4.2 進入流程 F1–F6

| 畫面 | 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- | --- |
| F1 | 識別列、副標、時長、主按鈕（Orbit Blue）、兩個次要入口、隱私連結；時間 0/120/360/600/640/720/800 | ✓ | `routes/index/route.tsx:28-73` | — | C1 |
| F1 | 字標 | 偏離 | X-1 | 見 #2 | C1 |
| F2 | 步驟點、標題、6 個模組 Switch、Collapsible 讀／送、GitHub 登入、暱稱、email、story 數、下一步；宇宙依模組亮起 | ✓ | `flow/modules-step.tsx`、`flow/scenes.ts:39-49` | — | C1 |
| F3 | 步驟點、標題（含 no-agent 版）、prompt、複製＋Toast、前進、上一步 | ✓ | `flow/prompt-step.tsx` | — | C1 |
| F4 | 貼上框、拖放、狀態列、nonce 警告；SC42 化成粒子 | ✓ | `flow/paste-step.tsx:16,40,141` | — | C1 |
| F5 | 標題、判讀者、模組分組＋資料期間、原始內容（42 微亮）、開始；30% 預告、morph 落入 | ✓ | `flow/data-step.tsx:34-41,117-124`、`flow/data-view.ts:152` | — | C1 |
| F6 | 讀取中、失敗、重試、改填暱稱 | ✓ | `routes/auth/route.tsx` | — | C1 |
| F2–F4 | 往回方向 | 偏離 | D-11 | — | C1 |

### 4.3 序幕與第一幕

| 畫面 | 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- | --- |
| P0 | 進度條（3% 爬升、2000ms `spring.calm` 衝 100%）、預估時間、完成句三種、粒子 2000ms 點亮、二次 announce | ✓ | `act1/00-prologue/prologue.tsx:13-84` | — | C2a |
| X1 | 關鍵字（Orbit Blue）、幕名；0/120 進、1380 退；第一幕全空時不插入 | ✓ | `engine/act-card.tsx`、`styles/motion.ts:163-177`、`playlist.ts:buildPlaylist` | — | B2 |
| 1.1 | 標籤 1、日期時間（分鐘 count-up）、標籤 2、日期 2；三種版面；第二段出現軌道 | ✓ | `act1/01-first-answer/first-answer.tsx:15,40-86` | — | C2a |
| 1.2 | commit 數、活躍天數、改動行數、第 42 個 commit（40%）；粒子與 count-up 同步 15%→100% | ✓ | `act1/02-year-of-answers/year-of-answers.tsx`、`model.ts:8` | — | C2a |
| 1.3 | 行星數、最大行星標籤、其他行星名、巴別魚（≥5 種）；標籤綁行星座標 | ✓ | `act1/03-universe/universe-composition.tsx`、`evidence/V1/1.3.png` | — | C2a |
| 1.4 | 標籤、年份從 2026 倒數、凶手膠囊（名＋年） | ✓ | `act1/04-stack-age/tech-age.tsx` | — | C2a |
| 1.5 | 標籤、徽章（`spring.calm`、不過衝）、證據句；只用 revert 判定 | ✓ | `act1/05-relationship/relationship.tsx`、`model.ts:12-16` | — | C2b |
| 1.6 | 標籤、月份刻度、軌跡 ×3（`pathLength`）、repo 名／私人 repo、最熱月、最長連續 | ✓ | `act1/06-journey/journey.tsx`、`model.ts:13-40` | — | C2b |
| 1.7 | 問題、選項 2×2、回饋（描邊與 40%）、標籤、排行 ×10（scaleX）、打錯字、radiogroup、只播前 3 名 | ✓ | `act1/07-command-playlist/command-playlist.tsx`、`evidence/V1/1.7-guess.png`、`1.7-reveal.png` | — | C2b |
| 1.7 | 揭曉長度 6s、等寬字 | 偏離 | X-10、D-3 | — | B2、C2b |
| 1.8 | 標籤、插畫依 `data-layer` 分層、地點名、證據句 | ✓ | `act1/08-place/place.tsx`、`model.ts:15-23` | — | C2b |
| 1.9 | 標籤、年份倒數、歷年折線（`pathLength`）；無 GitHub 跳過 | ✓ | `act1/09-time-machine/time-machine.tsx`、lab：no-github 沒有 1.9 | — | C2b |
| 1.10 | 標籤、卡背 ×3、第 3/2/1 名依序翻面（1500/2700/3900）、第 1 名 `spring.celebrate`、免責（含非背書）、星星隨翻面點亮 | ✓ | `act1/10-celebrity/model.ts:10-17`、`celebrity.tsx`、`evidence/V1/1.10.png` | — | C2b |
| 1.10 | 側卡的領域與年代 | 偏離 | D-13 | — | C2b |

### 4.4 第二幕

| 畫面 | 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- | --- |
| X2 | 關鍵字（Lavender）、幕名；沒有 agent 照播 | ✓ | `engine/act-card.tsx`；lab no-agent 有 `agent-lineup`（2.0） | — | B2 |
| 2.0 | 句子 600ms、只在沒有 agent 時；之後直接進 X3 | ✓ | `act2/01-lineup/solo.tsx`、`model.ts:27`、`evidence/V1/2.0-solo.png` | — | C3 |
| 2.1 | 標籤、session 數、agent 名綁軌道、模型膠囊、打字數、資料期間、第 42 則（40%） | ✓ | `act2/01-lineup/lineup.tsx`、`evidence/V1/2.1.png` | — | C3 |
| 2.1 | 模型與打字數的位置 | 偏離 | D-7 | — | C3 |
| 2.2 | 標籤、引言、百分比、高峰句、鬼打牆；倍數 < 1.5 不顯示環 | ✓ | `act2/02-anger/anger.tsx`、`model.ts:13-20` | — | C3 |
| 2.2 | 環大小、刻度、引言逐字 | 偏離／多出 | D-4、D-5、D-6 | — | C3 |
| 2.3 | 標籤、百分比、型態名、一句話、圖例貼弧；弧長＝占比 | ✓ | `act2/03-collab/collab.tsx`、`model.ts:12` | — | C3 |
| 2.3 | 型態名位置 | 偏離 | D-8 | — | C3 |
| 2.4 | 標題、總數、來源兩行、類型明細（≤5）、等級章（警示才用 Signal Pink）、輪換連結；0 的變體；分享框不含來源兩行 | ✓ | `act2/04-leak/leak.tsx`、`index.ts:30-45`、`evidence/V1/2.4.png` | — | C3 |
| 2.4 | 範例 key 句 | 偏離 | X-3 | 見 #4 | C3 |
| 2.5 | 標籤、四字母逐字 `celebrate`、暱稱、一句話、四軸（首字母強調）、問卷對照（不同字母 Signal Pink 底線）、真人 MBTI；沒有值時不渲染 | ✓ | `act2/05-persona/persona.tsx`、`model.ts`、`evidence/V1/2.5.png` | — | C3 |
| 2.5 | 文字下方調暗 | 偏離 | X-9 | — | B1、C3 |
| 2.6 A | 標籤、邀請句、18+ 勾選、城市（22 縣市＋OVS）、上傳說明、加入（未勾或未選城市停用）／略過 | ✓ | `act2/06-twin/twin.tsx:93-166`、`evidence/V1/2.6-invite.png` | — | C3 |
| 2.6 A | 略過後直接前進、加入按鈕顏色 | 偏離 | X-4、D-1 | — | B2、C3 |
| 2.6 B/C | 孤星、等待句；連線、城市、禮物；D 狀態整頁跳過；declined 記在記憶體 | ✓（決議：T1 改記憶體） | `twin.tsx:320-345`、`playlist.ts:BACKEND_GATED` | — | C3 |

### 4.5 第三幕

| 畫面 | 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- | --- |
| X3 | 關鍵字（Signal Pink）、幕名、轉折句（900ms 逐行，以「……」連接）、2980 退場、3.2s | ✓ | `engine/act-card.tsx:10,24-27,63-67`、`styles/motion.ts:171-177` | — | B2 |
| 3.1 | 起司（洞 = min(為什麼, 42)、每洞 40ms）、問題總數、三段（1200/4800/8400）、三數並列 10800、第一個數字 Signal Pink | ✓ | `act3/01-three-whys/model.ts:9-25`、`three-whys.tsx` | — | C4 |
| 3.1 | 重複字、起司辨識度 | 多出／偏離 | X-7、X-8 | 見 #8 | C4、E1 |
| 3.2 | 答案數、鋪陳、來源（Signal Pink）、評語 ×3（純文字、radiogroup）、指示；選中的 `spring.calm` 移到中央；寫入 `selections.verdictIndex` | ✓ | `act3/02-verdict/verdict.tsx:60-204` | — | C4 |
| 3.2 | 時間軸、排列方向 | 偏離 | X-6、D-9 | 見 #7 | B2、C4 |
| 3.3 | 主題句（Signal Pink 逐字）、輸入框（80 字、可見 label）、開頭提示 ×3、上牆勾選與說明、日期場地、主行動（依日期 CFP／索票，Signal Pink）、拿卡、送出 Toast、略過 | ✓ | `act3/03-bring-question/bring-question.tsx`、`model.ts:9-17`、`evidence/V1/3.3.png` | — | C4 |
| 3.3 | 拿卡／略過後的等待 | 偏離 | X-5 | 見 #6 | B2、C4 |
| 3.4 | 片尾句、42（44px、50%、aria-label）、連點回饋粒子、彩蛋三行（0/2400/4200、日期 Signal Pink）、暫停 3s 後繼續、morph 到卡片頁 | ✓ | `act3/04-credits/credits.tsx`、`model.ts:5-25`、`morph.ts` | — | C4 |
| 3.4 | 片尾句斷字、彩蛋計時 | 偏離 | X-2、D-10 | 見 #3 | B2、C4 |

### 4.6 卡片頁 K 與卡片

| 元素 | 狀態 | 證據 | 修法 | owner |
| --- | --- | --- | --- | --- |
| 輪播（C、B、A；問卷版 B、C；Leak 卡在最後）、頁碼點、比例切換、鍵盤 ←→、每張 alt | ✓ | `routes/cards/cards-page.tsx:89-318`、`cards/templates/specs.ts:258` | — | C6a |
| 分享（click 內同步 `navigator.share`）、下載、存圖提示 | ✓ | `cards-page.tsx:150-175,277-293` | 分享鈕顏色見 D-1 | C6a |
| 真人 MBTI（只在 B 卡、16 型＋不填） | ✓ | `cards-page.tsx:253-276` | — | C6a |
| README 勾選與上傳後的複製、短網址、刪除連結 | ✓ | `cards/optin/readme-opt-in.tsx` | — | C6b |
| 社群入口、重看 | ✓ | `cards-page.tsx:306-315` | — | C6a |
| A／B／C／Leak／社群卡模板、042°、QR（`utm_content=card-c`） | ✓ | `cards/templates/card-*.ts`、`scenes.ts:55-58` | — | C6a |
| 進場位移 | 偏離 | D-12 | — | C6a |

### 4.7 問卷 Q0–Q14

| 畫面 | 元素 | 狀態 | 證據 | owner |
| --- | --- | --- | --- | --- |
| Q0 | 標題、題數（42）、開始 | ✓ | `routes/quiz/route.tsx:74-85` | C5 |
| Q1–Q12 | 進度（1/42 → n/13）、玩笑註只在 Q2、情境、選項 ×4 隨機、選完 400ms 前進、上一題；宇宙軌道每題傾斜 | ✓ | `routes/quiz/question-step.tsx`、`model.ts:151-176` | C5 |
| Q13 | 進度、題目、輸入框、開頭提示、上牆勾選與說明、送出、跳過 | ✓ | `routes/quiz/final-step.tsx` | C5 |
| Q14 | 標籤＋問卷版、類型代碼、暱稱＋一句話、四軸、拿卡、對照入口、重測 | ✓ | `routes/quiz/result-step.tsx` | C5 |

### 4.8 O 頁面

| 畫面 | 元素 | 狀態 | 證據 | owner |
| --- | --- | --- | --- | --- |
| O1 /wall | 宇宙、最新問題（粒子聚合）、舊問題 12 則、SITCON 標誌、60s 位移、斷線不顯示錯誤 | ✓ | `routes/wall/wall-page.tsx:4,65-81`、`particle-text.tsx` | C7 |
| O1 /wall | LOGO SVG | 偏離（等素材） | D-15 | C7 |
| O2 /settings | 標題、目前後端、狀態、自訂欄、套用、還原、確認 Dialog；入口只在隱私頁頁尾 | ✓ | `routes/settings/route.tsx`、`privacy-page.tsx`（`privacySettings`） | C1 |
| O3 /me | 標題、清單（類型＋保存期限＋刪除）、空狀態、AlertDialog、結果 Toast、`#del=` 直接確認 | ✓ | `routes/me/me-page.tsx` | C6b |
| O3 /me | 其他裝置（GitHub 刪除） | ✓（決議：v1 只用刪除連結，改成醒目的刪除連結提示） | decision-log「卡片刪除只用刪除連結」 | C6b |
| O4 /privacy | 標題、引言、承諾、頁尾兩個連結；聯絡信箱可關；追蹤條文改寫成「預設不載入 GTM」 | ✓ | `routes/privacy/privacy-page.tsx` | C7 |
| O5 /groups | 標題、說明、加入、建立、登入要求、上傳說明、10 格星點、分享代碼、社群卡 | ✓ | `routes/groups/groups-page.tsx:37,121-144` | C7 |
| O5 /groups | 沒資料時的首頁連結 | 多出 | D-14 | C7 |
| O6 /admin | token 欄、待審數、問題卡、核准／拒絕（A/R 鍵）、空狀態 | ✓ | `routes/admin/admin-page.tsx:129-134` | C7 |

## 5. 文案與動態文法

### 文案

- 元件裡沒有 CJK 字面字串（grep 0 筆；lint 規則也在）。
- copy deck 每條都在上限內（content 測試 578 項全過）。
- 重複或多餘的字：3.1 最後一幀的重複（X-7）；2.4 的矛盾句（X-3）。其他頁沒有看到「畫面已經表達的資訊再寫一次」。
- 插值後的長度（例如 `act1.year42`、`act2.angerPeak` 加上數字）沒有測試，只靠 Headline 縮字。目前截圖都沒有爆版。

### 動態文法

| 規則 | 結果 | 證據 |
| --- | --- | --- |
| 只動 transform 與 opacity | 大致符合。例外：`motion-state` tween 顏色（D-2） | grep `animate=`／`initial=`／`exit=` 沒有寬高顏色屬性；`styles/theme.css:271-272` |
| 動畫綁在 progress 上 | 符合。例外：3.4 彩蛋用 setTimeout（D-10，有 hold 暫停引擎）；3.3 的 Toast 與開頭提示是互動回饋 | `motion/use-enter-exit.ts`、`count-up.tsx`、`timeline-context.tsx` |
| 退場比進場快 | 符合：退場 220／180ms，進場 480／720ms | `styles/motion.ts:20-42` |
| 往回時方向反轉 | stories 符合（`exitY(dir)`、`useEnterExit` 用 direction）；進入流程不符合（D-11） | `motion/use-enter-exit.ts`、`flow/ui.tsx:47` |
| reduced-motion 只 crossfade、計時不變 | 符合：Motion 設 `reducedMotion='always'`，primitive 改 `duration.crossfade` 的 opacity，CountUp 直接顯示終值，計時仍由 clock 推進 | `app/reduced-motion.tsx:59`、`use-enter-exit.ts`、`count-up.tsx` |
| 不依賴 CSS 動畫結束事件 | 符合：stories 內沒有 `animationend`／`transitionend` | grep |

## 6. PLAN.md 功能清單

| 功能 | 狀態 | 證據 |
| --- | --- | --- |
| 42 彩蛋 #1 第 42 個 commit | ✓ | 1.2 `year42Text` |
| #2 第 42 則訊息 | ✓ | 2.1 `lineup42Text`，`evidence/V1/2.1.png` |
| #3 SC42（F4 粒子、F5 微亮） | ✓ | `flow/paste-step.tsx:141`、`flow/data-step.tsx:117` |
| #4 042° 座標（宇宙與每張卡） | ✓ | `universe/layout.ts:117`、`cards/templates/scenes.ts:55`；截圖可見 |
| #5 連點 42 十三下 | ✓ | `act3/04-credits/model.ts:13` |
| #6 謊稱 42 題 | ✓ | `routes/quiz/route.tsx:79`、`question-step.tsx` |
| #7 起司最多 42 洞 | ✓ | `act3/01-three-whys/model.ts:27-30` |
| #8 42 位名人 | ✓ | `packages/content/data/celebrities.json` 42 筆 |
| #9 ASCII 星系 | ✓ | `packages/collector/src/output/galaxy.ts:3,87` |
| 沒有 agent 的路徑（2.0、C 卡放自己的問題） | ✓ | lab no-agent 播 13 張；`cards/templates/card-c.ts` |
| 沒有 GitHub 的路徑（暱稱、跳過 1.9） | ✓ | F2 暱稱欄；lab no-github 無 `time-machine` |
| 只做問卷（B、C 卡，問卷版標示） | ✓ | `routes/quiz/**`、`cardEntries` 的 `quizOnly` |
| MBTI 對照（真人 MBTI 只在卡片頁填；2.5 只讀 selections） | ✓ | `cards-page.tsx:253-276`、`act2/05-persona/model.ts:mbtiText`、`routes/story/route.tsx` 開播時讀 selections |
| 三個為什麼 | ✓ | 3.1 |
| 評語三選一 | ✓ | 3.2 |
| 問題牆（送出、審核、投影、retract） | ✓ | 3.3、Q13、`/admin`、`/wall` |
| 宇宙雙胞胎（18+、城市、禮物指令） | ✓ | 2.6 |
| 社群卡（滿 10 人） | ✓ | `/groups`、`cards/templates/card-group.ts` |
| README 卡與連結預覽 | ✓ | `cards/optin/**`、`crates/api/src/cards` |
| Leak 小卡 | ✓ | `cards/templates/card-leak.ts`、`cardEntries` |
| 每個 story 單獨分享 | **缺少** | F-1 |
| 行動呼籲依 1/15 切換 | ✓ | 3.3 `ctaHref(kind)` |

## 7. 需要 coordinator 決定的事

1. 第 8 項：3.1 第三段要不要在三數並列出現時退場（storyboard 原文寫「整頁」）。
2. D-3：1.7 與 2.6 的指令要不要用等寬字（PLAN 寫全站 Noto Sans，storyboard 寫等寬字）。
3. D-5、D-7、D-8、D-9、D-14：位置或元素的小差異，實作理由合理，建議在 storyboard 追認。
4. 第 5–7 項都要改 B2 的 interactive timeline（每頁自訂前導與揭曉長度、加一個「直接前進」的出口），會動到 `StoryProps` 型別，屬共用介面變更。
