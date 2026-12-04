# 動態文法（Motion Grammar）

這份文件把 `docs/impl/PLAN-impl.md` §2.3 的動態文法寫成具體數值。A2 依此在 `apps/web/src/styles/theme.css`（`--ease-*`、`--duration-*`）與 `apps/web/src/styles/motion.ts` 建 token；B2 的動態元件與所有 C 任務只能引用這裡的 token 名稱，不寫死數字。

storyboard 裡的「進場時間」「退場方式」都用本檔的 token 名稱。

## 0. 五條總則

1. **只動 `transform` 與 `opacity`。** 色彩變化只發生在 WebGL 宇宙與進度條（`scaleX` 加上換色），DOM 元素不 tween 顏色、尺寸、位置屬性。
2. **進場慢、退場快。** 進場 480–720ms，退場 180–220ms。使用者已經在往下一張走，不要讓他等舊畫面離開。
3. **先落定主角，再補配角。** 主數字先數完，標籤在它落定後 120ms 才出現；一頁裡同時只有一個元素在「大動作」。
4. **慶祝才過衝。** 只有身分型揭曉（Agent 人格的類型代碼、第一名名人卡）用 `spring.celebrate`；其他一律不過衝。
5. **時間屬於引擎。** story 內一切動畫都由 engine 的 `progress`（0→1 的 MotionValue）推導；暫停時一起凍結，不依賴 CSS 動畫結束事件，也不用 `setTimeout` 推進畫面。

## 1. Duration（ms）

| Token | 值 | 用途 |
| --- | --- | --- |
| `duration.press` | 120 | 按鈕、選項的按下回饋（scale 0.97） |
| `duration.exitFast` | 180 | 元件退場（Dialog、Toast、Popover 關閉） |
| `duration.exit` | 220 | story 內元素與整頁退場 |
| `duration.ui` | 240 | 一般 UI 進場（Dialog、Collapsible、Toast 出現） |
| `duration.crossfade` | 300 | reduced-motion 下唯一的轉場 |
| `duration.enter` | 480 | story 內一行文字或一個元素的進場 |
| `duration.enterHero` | 720 | 每頁主角元素的進場 |
| `duration.countUp` | 800–1500 | 數字 count-up，公式見 §4 |
| `duration.scene` | 900 | 宇宙場景參數在 story 之間的 tween |
| `duration.actScene` | 1400 | 換幕時宇宙的調色盤與鏡頭 tween |
| `duration.morph` | 1200 | 「這是你交出的全部資料」→ 第一張 story、最後一張 story → 卡片頁的 morph |
| `duration.actCard` | 1600 | 換幕卡總長（進 400、停 980、退 220） |
| `duration.actCardLong` | 3200 | 第三幕換幕卡（多一句主題轉折句；G1 核准，時間軸見 §8） |
| `duration.flip` | 560 | 名人卡、分享卡的翻面（rotateY 180°） |
| `duration.holdBeforeAdvance` | 400 | 互動卡作答後，揭曉開始前的停頓 |

story 時長（秒）由 storyboard 逐頁指定：數據卡 6–8s、揭曉卡 8–12s、互動卡等作答。

## 2. Easing（cubic-bezier）

| Token | 值 | 用途 |
| --- | --- | --- |
| `ease.enter` | `cubic-bezier(0.16, 1, 0.3, 1)` | 進場（expo-out：一開始就到位，尾巴很長） |
| `ease.exit` | `cubic-bezier(0.55, 0, 1, 0.45)` | 退場（ease-in：加速離開） |
| `ease.move` | `cubic-bezier(0.65, 0, 0.35, 1)` | 宇宙場景、換幕、morph（兩端都柔） |
| `ease.count` | `cubic-bezier(0.22, 1, 0.36, 1)` | count-up（ease-out，最後幾個數字慢下來給人讀） |
| `ease.press` | `cubic-bezier(0.3, 0, 0.5, 1)` | 按下回饋 |
| `ease.linear` | `linear` | 只用於進度條的填滿 |

CSS 端命名：`--ease-enter`、`--ease-exit`、`--ease-move`、`--ease-count`、`--ease-press`；`--duration-press` 等同理（不帶單位以外的字尾）。

## 3. Spring

Motion 的 spring 用 stiffness／damping／mass 指定。下表附上阻尼比 ζ = damping / (2·√(stiffness·mass)) 與過衝量，方便驗證。

| Token | stiffness | damping | mass | ζ | 過衝 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `spring.calm` | 260 | 32 | 1 | 0.99 | 無 | 預設：卡片、徽章、清單項目落位 |
| `spring.soft` | 170 | 26 | 1 | 1.00 | 無 | 大面積：卡片頁輪播、Sheet、宇宙之外的大區塊 |
| `spring.gesture` | 500 | 45 | 1 | 1.01 | 無 | 跟手：下滑關閉、卡片拖曳放開後回彈 |
| `spring.celebrate` | 320 | 22 | 1 | 0.61 | 約 9% | **只用於**慶祝型揭曉：類型代碼（2.5、問卷結果）、第一名名人卡（1.10） |

**綁在 progress 上的 spring。** story 內的動畫不能跑真實時間的 spring（暫停會凍不住），A2 在 `motion.ts` 提供 `springEase(token)`：把 spring 取樣成 0→1 的 easing 函式（60 個樣本，過衝的部分保留），再搭配 `useTransform(progress, [t0, t1], [from, to], { ease })`。這樣 spring 的手感和暫停凍結兩者都能保住。story 以外的 UI（Dialog、卡片頁）直接用 spring transition。

## 4. 數字 count-up

- 時長：`clamp(800, 800 + 175 × log10(max(n, 1)), 1500)` ms。1 位數 800ms、4 位數約 1500ms。
- easing：`ease.count`；字體 `tabular-nums`，千分位用 `Intl.NumberFormat('zh-TW')`。
- 百分比只數整數部分；小數不 count-up。
- 標籤（單位、說明）在數字落定後 `+120ms` 以 `duration.enter` 進場。
- reduced-motion：直接顯示最終值。

## 5. Stagger

| Token | 值 | 用途 |
| --- | --- | --- |
| `stagger.line` | 50ms | `KineticText` 逐行 |
| `stagger.grapheme` | 18ms | 逐字（CJK 用 `Intl.Segmenter`）；整行總長上限 600ms，超過就改成逐詞 |
| `stagger.item` | 60ms | 清單、指令歌單、圖例 |
| `stagger.card` | 1200ms | 名人卡依序翻面的間隔 |
| `stagger.beat` | 3000–4000ms | 同一頁內的「段落」換段（例如三個為什麼） |

## 6. 位移與尺度

| Token | 值 | 用途 |
| --- | --- | --- |
| `offset.enterY` | 24px → 0 | 文字與元素進場上浮 |
| `offset.exitY` | 0 → -12px（往前翻）／0 → +12px（往回翻） | 退場方向跟著翻頁方向 |
| `scale.heroFrom` | 0.96 → 1 | 主角元素進場（搭配 opacity） |
| `scale.press` | 1 → 0.97 | 按下 |
| `scale.celebrateFrom` | 0.6 → 1 | 慶祝型揭曉的起點（配 `spring.celebrate`） |

## 7. 換頁與「場景重疊」

參考 GitHub Unwrapped：背景是一個連續的宇宙，前景交棒時有一小段重疊，所以從不出現「全空」的一幀。

1. 使用者點下一張的當下：舊頁前景以 `duration.exit`、`ease.exit`、`offset.exitY` 退場。
2. 同一時刻宇宙開始 `duration.scene`（或換幕時 `duration.actScene`）的參數 tween。
3. 新頁的 `progress` 從 0 開始；新頁第一個元素的進場時間寫在 storyboard，最早是 120ms。也就是舊頁退場的後 100ms 與新頁進場重疊。
4. 往回翻：方向全部反轉（`offset.exitY` 取正值），宇宙 tween 也反向。
5. `AnimatePresence` 用 `mode="popLayout"`、`custom={direction}`。

## 8. 換幕的色彩轉場

| 幕 | 進度條與強調色 | 宇宙調色盤（主／輔） | 換幕卡關鍵字 |
| --- | --- | --- | --- |
| 序幕 | Starlight Cream | Navy 底，粒子未點亮 | 無 |
| 第一幕 答案 | Orbit Blue | Orbit Blue／Celestial Blue | EXPLORE |
| 第二幕 你與你的 Agent 們 | Cosmic Lavender | Lavender／Celestial Blue | CONNECT |
| 第三幕 問題 | Signal Pink | Signal Pink／Lavender | QUESTION |

第一、二幕換幕卡時間軸（`duration.actCard` = 1600ms）：

| ms | 事件 |
| --- | --- |
| 0 | 宇宙開始 `duration.actScene` 調色盤 tween（`ease.move`）；進度條下一段由舊色換新色（進度條是 SVG／canvas 填色，不是 DOM 屬性 tween） |
| 0–400 | 關鍵字（EXPLORE 等）`scale.heroFrom` + opacity，`ease.enter`；字距由 CSS 固定，不 tween |
| 120–520 | 幕名（例如「答案」）`offset.enterY` 進場 |
| 400–1380 | 停留 |
| 1380–1600 | 全部 `duration.exit` 退場 |

第三幕換幕卡 QUESTION 時間軸（`duration.actCardLong` = 3200ms，G1 核准）。前 520ms 與上表相同，多出來的時間全部留給轉折句：

| ms | 事件 |
| --- | --- |
| 0 | 宇宙開始 `duration.actScene` 調色盤 tween 到 Signal Pink；黑洞第一次出現 |
| 0–400 | 關鍵字 QUESTION `scale.heroFrom` + opacity，`ease.enter` |
| 120–520 | 幕名「問題」`offset.enterY` 進場 |
| 900–1430 | 轉折句兩行逐行進場（`duration.enter`、`stagger.line`），不逐字，避免拖慢閱讀 |
| 1430–2980 | 停留，給人讀完約 36 字 |
| 2980–3200 | 全部 `duration.exit` 退場 |

換幕卡不算在 21 個 story 裡，不能分享；點擊照常可以跳過。

## 9. 宇宙換場時長

| 情境 | 時長 | easing |
| --- | --- | --- |
| 同一幕內換 story | `duration.scene` 900ms | `ease.move` |
| 換幕 | `duration.actScene` 1400ms | `ease.move` |
| 進入流程頁之間 | `duration.scene` 900ms | `ease.move` |
| 資料頁 → 序幕（morph） | `duration.morph` 1200ms | `ease.move` |
| 片尾 → 卡片頁 | `duration.morph` 1200ms | `ease.move` |
| 快速連點（上一個 tween 未完成） | 從目前插值狀態接著 tween 到新目標，不重頭跑 | 同上 |
| reduced-motion | 不 tween，定格；換 story 時以 `duration.crossfade` 交叉淡化兩張靜態幀 | linear |

## 10. 進度條

- 每張 story 一段，段與段之間 2px 間距；以 `scaleX` 繪製，`transform-origin: left`。
- 已播：100%；播放中：由 `progress` 驅動，`ease.linear`；未播：20% 透明度的底色。
- 顏色依幕分組（§8）。互動卡在等待作答時，該段以 1.6s 週期做 opacity 0.5↔1 的呼吸（reduced-motion 時不呼吸，固定 0.75）。

## 11. Reduced motion

`prefers-reduced-motion: reduce` 時：

- 所有進退場只用 `duration.crossfade` 的 opacity，不位移、不縮放、不翻面（翻面改成交叉淡化正反面）。
- 數字直接顯示最終值；`KineticText` 一次整段出現。
- 宇宙定格，不跑 render loop。
- 計時照常由 JS 時鐘控制；不因少了動畫而加速跳頁。
- 慶祝型揭曉不過衝。
- 片尾 42 彩蛋照樣可觸發，結果直接顯示。

## 12. 互動回饋

| 情境 | 動法 |
| --- | --- |
| 按下按鈕、選項 | `scale.press`，`duration.press`，`ease.press`；放開以 `spring.calm` 回 1 |
| 猜題選錯 | 選項 opacity 降到 0.4；正確答案以 `scale.heroFrom` + 強調色描邊出現。**不搖晃**（避免 x 位移的負面感，也讓 reduced-motion 一致） |
| 複製成功 | Toast 由下方 `offset.enterY` 進場，2s 後 `duration.exitFast` 退場 |
| 長按暫停 | 前景 opacity 不變；介面（進度條、按鈕）在 ≥600ms 時以 `duration.exit` 淡出 |
| 下滑關閉 | 整個 player 跟手 `y` 與 `scale`（1→0.92），放開超過門檻就 `spring.gesture` 收走，否則回彈 |

## 13. 效能紀律

- `will-change: transform, opacity` 只給目前與下一張 story。
- 每頁 `prepare()`：`document.fonts.load` 該頁會出現的文字（含插值後的結果）、`img.decode()` 插畫。
- 同時在動的 DOM 元素不超過 12 個；逐字動畫超過上限改逐詞。
