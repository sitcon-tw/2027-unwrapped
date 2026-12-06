import { defineCopy } from '../src/define-copy'

/**
 * 序幕與第一幕「答案」（EXPLORE，Orbit Blue）。畫面見 docs/design/storyboard.md §P0、§A1。
 * 數字、名稱、日期一律插值；數字本身是主角，所以文案只寫標籤。
 */
export const act1Copy = defineCopy({
  // 換幕卡
  actKeyword: { text: 'EXPLORE', max: 7 },
  actName: { text: '答案', max: 2 },

  // P0 你的 Agent 們運算中
  etaLong: { text: '預計完成：750 萬年', max: 11 },
  // {seconds}／{minutes} 來自 meta.collectSeconds；欄位不存在時才用 etaDoneFallback，不編造秒數
  etaDone: { text: '算好了，花了 {seconds} 秒。', max: 19 },
  etaDoneMinutes: { text: '算好了，花了 {minutes} 分鐘。', max: 20 },
  etaDoneFallback: { text: '算好了，比預計快了一點。', max: 12 },

  // 1.1 第一個答案：先是你問 agent 的第一句話，再是第一個 commit，最後是中間隔了幾天
  firstAskLabel: { text: '你今年第一個問 Agent 的問題是', max: 22 },
  firstAskQuote: { text: '「{text}」', max: 62 },
  firstAskWhen: { text: '{month} 月 {day} 日 {time}', max: 24 },
  // 沒有原文（舊字串或整句都被遮罩）時，日期當主角
  firstAskNoText: { text: '你今年第一次問 Agent，是在', max: 20 },
  firstCommitThen: { text: '而你的第一個 commit 在', max: 15 },
  firstCommitLabel: { text: '今年第一個 commit', max: 12 },
  firstAgentLabel: { text: '第一次請 agent 幫忙', max: 13 },
  daysWithoutAgent: { text: '你過了 {days} 天沒有 Agent 的日子！', max: 26 },
  // daysWithoutAgent >= CRAFTSMAN_DAYS（web 端常數）才出現
  oldCraftsman: { text: '好一個老工匠！', max: 7 },
  historyCut: { text: '很遺憾的，{agent} 可能吃掉了你 {month}/{day} 之前的紀錄', max: 40 },
  firstAgentWith: { text: '陪你問出第一句的是', max: 9 },
  dateTime: { text: '{month} 月 {day} 日 {time}', max: 24 },
  dateOnly: { text: '{month} 月 {day} 日', max: 17 },

  // 1.2 猜猜哪個月（互動）
  monthGuessLines: { text: '猜猜你今年哪個月寫最多 code？', max: 21 },
  monthGuessContrib: { text: '猜猜你今年哪個月最忙？', max: 11 },
  monthOption: { text: '{month} 月', max: 13 },
  monthAnswer: { text: '是 {month} 月', max: 15 },

  // 1.2b 你的一年（揭曉）
  curveLabel: { text: '你的 2026', max: 7 },
  curvePeakLines: { text: '{month} 月寫了 {lines} 行', max: 22 },
  curvePeakContrib: { text: '{month} 月有 {count} 次貢獻', max: 26 },
  trendRising: { text: '越寫越多：下半年是上半年的 {ratio} 倍', max: 27 },
  trendFalling: { text: '上半年衝很猛，下半年慢了下來', max: 14 },
  trendSteady: { text: '一整年都很穩', max: 6 },
  yearCommitsUnit: { text: 'commits', max: 7 },
  yearActiveDaysUnit: { text: '天有寫 code', max: 8 },
  yearLinesUnit: { text: '行改動', max: 3 },
  yearTotals: { text: '{commits} 個 commit・{days} 天有寫 code', max: 38 },
  year42: { text: '第 42 個：{month}/{day} {time}', max: 27 },

  // 1.3 你的語言
  langLead: { text: '你今年寫的 code 有', max: 16 },
  langHero: { text: '{pct}%', max: 10 },
  langIs: { text: '是 {language}', max: 22 },
  langNew: { text: '今年新學會：{languages}', max: 40 },
  langJoin: { text: '、', max: 1 },
  planetsUnit: { text: '顆行星', max: 3 },
  planetLabel: { text: '{language} {pct}%', max: 17 },
  babelFish: { text: '巴別魚', max: 3 },
  babelFishWhy: { text: '寫了 {count} 種語言', max: 18 },
  planetsAnnounce: { text: '{count} 種語言，最多的是 {language}，占 {pct}%', max: 36 },
  langQuipDefault: { text: '你的選擇，你的宇宙', max: 9 },

  // 1.4 技術年齡（凶手句：語言用「寫的」，指令用「用的」）
  techAgeLabel: { text: '你的技術年齡', max: 6 },
  techAgeUnit: { text: '年生', max: 2 },
  techAgeCulprits: { text: '凶手', max: 2 },
  techFromDecade: { text: '{who} 都來自 {decade} 年代', max: 40 },
  techFromYears: { text: '{a} 來自 {yearA} 年，{b} 來自 {yearB} 年', max: 44 },
  techWrote: { text: '你寫的 {name}', max: 18 },
  techUsed: { text: '你用的 {name}', max: 18 },
  techBoth: { text: '{a} 和{b}', max: 38 },
  techAnd: { text: '{a} 和 {b}', max: 30 },

  // 1.5 你花最多心力的專案
  topProjectLabel: { text: '你花最多心力的專案', max: 9 },
  topProjectShare: { text: '{pct}% 的 commit 都給了它', max: 20 },
  topProjectDays: { text: '{days} 天', max: 12 },
  topProjectDaysUnit: { text: '有碰它', max: 3 },
  topProjectLines: { text: '{lines} 行', max: 10 },
  topProjectLinesUnit: { text: '改動', max: 2 },
  topProjectSince: { text: '{month}/{day} 開始，{hot} 月最熱，最長連續 {streak} 天', max: 46 },
  topProjectAnnounce: { text: '{name}：{pct}% 的 commit，{days} 天，{lines} 行', max: 60 },

  // 卡片 A 的感情狀態徽章（story 已改成「你花最多心力的專案」）
  relationLabel: { text: '你和程式碼的感情狀態', max: 10 },
  relationSingle: { text: '單身', max: 2 },
  relationSingleWhy: { text: '開了 {count} 個新 repo', max: 18 },
  relationSteady: { text: '穩定交往', max: 4 },
  relationSteadyWhy: { text: '{pct}% 的 commit 給同一個 repo', max: 25 },
  relationTriangle: { text: '三角戀', max: 3 },
  relationTriangleWhy: { text: '兩個 repo 輪流，換了 {count} 次', max: 23 },
  relationLongDistance: { text: '遠距離戀愛', max: 5 },
  relationLongDistanceWhy: { text: '同時寫 {count} 種語言', max: 15 },
  relationLingering: { text: '藕斷絲連', max: 4 },
  relationLingeringWhy: { text: '回去救了 {count} 次舊 repo', max: 20 },
  relationComplicated: { text: '一言難盡', max: 4 },
  relationComplicatedWhy: { text: 'revert 了 {revert} 次', max: 19 },

  // 1.6 三個答案的旅程
  journeyLabel: { text: '三個答案的旅程', max: 7 },
  privateRepo: { text: '一個私人 repo', max: 9 },
  journeyPeak: { text: '最熱', max: 2 },
  journeyStreak: { text: '連續 {days} 天', max: 11 },
  journeyAnnounce: { text: '{repo}：{start} 開始，{peak} 月最熱，最長連續 {days} 天', max: 52 },

  // 1.7 年度指令歌單（先猜再揭曉）
  cmdGuessQuestion: { text: '猜猜你最常打的指令？', max: 10 },
  cmdPlaylistLabel: { text: '你最常用的指令', max: 7 },
  cmdTypo: { text: '你打錯 {typo} {count} 次', max: 21 },
  cmdPlaylistAnnounce: { text: '第 {rank} 名 {command}，{count} 次', max: 32 },

  // 1.9 時光機
  timeMachineLabel: { text: '你的第一個 repo', max: 10 },
  timeMachineYears: { text: '每一年，你最用心的 repo', max: 18 },
  timeMachineRow: { text: '{year}　{repo}', max: 60 },

  // 1.10 最像你的名人（理由句也用在 A 卡）
  celebLabel: { text: '最像你的名人', max: 6 },
  celebSimilarity: { text: '風格相似度', max: 5 },
  celebDisclaimer: { text: '只比工作風格，非本人觀點或背書', max: 15 },
  reasonNightHigh: { text: '你們都在深夜趕工', max: 8 },
  reasonNightLow: { text: '你們都在白天把事做完', max: 10 },
  reasonBurstHigh: { text: '衝刺一波接一波', max: 7 },
  reasonBurstLow: { text: '每天一點，穩穩前進', max: 9 },
  reasonVolumeHigh: { text: '產量驚人', max: 4 },
  reasonVolumeLow: { text: '少而精', max: 3 },
  reasonReviseHigh: { text: '改了又改，直到滿意', max: 9 },
  reasonReviseLow: { text: '多半一次到位', max: 6 },
  reasonBreadthHigh: { text: '什麼領域都想碰', max: 7 },
  reasonBreadthLow: { text: '專心把一件事做深', max: 8 },
  reasonSoloHigh: { text: '喜歡一個人埋頭做', max: 8 },
  reasonSoloLow: { text: '總在跟別人一起做', max: 8 },
})

/**
 * 1.3 語言評語，key 是 packages/codec/dict/languages.json 的 `key`。不在表裡的語言用
 * act1Copy.langQuipDefault。只調侃語言，不調侃人。
 */
export const languageQuips = defineCopy({
  typescript: { text: '型別比你的人生還嚴格', max: 12 },
  javascript: { text: 'undefined is not a function，但你還是愛它', max: 32 },
  python: { text: '縮排就是你的信仰', max: 10 },
  rust: { text: '你和 borrow checker 吵了一整年，然後和好了', max: 28 },
  go: { text: 'if err != nil，你寫到閉著眼睛都會', max: 24 },
  java: { text: 'AbstractSingletonProxyFactoryBean 的家鄉', max: 40 },
  kotlin: { text: '比 Java 少寫一半，比 Java 多開心一倍', max: 24 },
  c: { text: '你親手管理每一個 byte', max: 14 },
  cpp: { text: '你懂 template，template 不一定懂你', max: 26 },
  csharp: { text: 'Java 的好朋友，只是更早到下班', max: 18 },
  swift: { text: '你的 optional 都有好好 unwrap', max: 22 },
  ruby: { text: '寫 code 是為了快樂，你懂', max: 16 },
  php: { text: '它還在，你也還在', max: 8 },
  lua: { text: '從遊戲到編輯器設定，你都嵌得進去', max: 16 },
  r: { text: '你的 code 都長成了圖表', max: 14 },
  haskell: { text: '你寫了一整年，沒有任何副作用', max: 14 },
  elixir: { text: '讓它崩潰，然後優雅地重啟', max: 12 },
  dart: { text: '一套 code，到處都是 widget', max: 18 },
  zig: { text: '沒有隱藏的控制流，也沒有隱藏的你', max: 16 },
  shell: { text: '你的人生就是一串 pipe', max: 12 },
  sql: { text: 'SELECT * FROM 你的一年', max: 20 },
  html: { text: '你說它是程式語言，我們不爭', max: 13 },
  css: { text: '你終於學會置中了', max: 8 },
  scss: { text: '巢狀到第五層的那一刻，你沉默了', max: 15 },
  vue: { text: '漸進式地，你一路寫進來了', max: 12 },
  svelte: { text: '編譯完就消失，只留下好看的畫面', max: 15 },
  markdown: { text: '你寫的文件比 code 多，這很好', max: 18 },
  tex: { text: '你排版的不是論文，是信仰', max: 12 },
  nix: { text: '你的環境可以重現，你的心情不一定', max: 16 },
  assembly: { text: '你和 CPU 直接對話', max: 12 },
  verilog: { text: '你寫的 code 會變成電路', max: 14 },
  solidity: { text: '你的 bug 會花錢', max: 10 },
})
