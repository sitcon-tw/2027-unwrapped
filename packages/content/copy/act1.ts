import { defineCopy } from '../src/define-copy'

/**
 * 序幕與第一幕「答案」（EXPLORE，Orbit Blue）。畫面見 docs/design/storyboard.md §P0、§A1。
 * 數字、名稱、日期一律插值；語氣活潑、像跟台灣工程師朋友一起看年度回顧。
 */
export const act1Copy = defineCopy({
  // 換幕卡
  actKeyword: { text: 'EXPLORE', max: 7 },
  actName: { text: '今年你寫下的那些', max: 10 },
  actSubtitle: { text: '先來看看你的 2026 寫了些什麼', max: 20 },

  // P0 你的 Agent 們運算中
  etaLead: { text: '正在翻你的 2026 寫 code 紀錄…', max: 22 },
  etaLong: { text: '預計完成：750 萬年', max: 14 },
  etaLog1: { text: '正在數你今年寫了幾個 commit…', max: 20 },
  etaLog2: { text: '整理你跟 agent 的對話紀錄…', max: 18 },
  etaLog3: { text: '正在校準宇宙座標 042°…', max: 16 },
  // {seconds}／{minutes} 來自 meta.collectSeconds；欄位不存在時才用 etaDoneFallback，不編造秒數
  etaDone: { text: '開玩笑的，{seconds} 秒就算好了！', max: 24 },
  etaDoneMinutes: { text: '開玩笑的，{minutes} 分鐘就算好了！', max: 24 },
  etaDoneFallback: { text: '開玩笑的，一下就算好了！', max: 16 },
  etaLaunch: { text: '準備進入你的 2026', max: 12 },

  // 1.1 第一個答案：先是你問 agent 的第一句話，再是第一個 commit，最後是中間隔了幾天
  firstAskLabel: { text: '2026 年，你丟給 Agent 的第一句話', max: 24 },
  firstAskQuote: { text: '「{text}」', max: 62 },
  firstAskWhen: { text: '{month} 月 {day} 日 {time}', max: 24 },
  // 沒有原文（舊字串或整句都被遮罩）時，日期當主角
  firstAskNoText: { text: '你今年第一次找 Agent 救火，是在', max: 22 },
  firstCommitThen: { text: '至於今年第一個 commit，落在', max: 20 },
  firstCommitLabel: { text: '今年第一個 commit', max: 14 },
  firstAgentLabel: { text: '第一次找 Agent 幫忙', max: 14 },
  daysWithoutAgent: { text: '在這之前，你靠自己手刻了 {days} 天！', max: 28 },
  // daysWithoutAgent >= CRAFTSMAN_DAYS（web 端常數）才出現
  oldCraftsman: { text: '純手工撐超久，respect。', max: 16 },
  historyCut: { text: '（不過 {agent} 好像沒留 {month}/{day} 之前的對話）', max: 40 },
  firstAgentWith: { text: '當時接住你第一句話的是', max: 14 },
  dateTime: { text: '{month} 月 {day} 日 {time}', max: 24 },
  dateOnly: { text: '{month} 月 {day} 日', max: 17 },

  // 1.2 猜猜哪個月（互動）
  monthGuessLines: { text: '考考你：今年哪個月寫最多 code？', max: 22 },
  monthGuessContrib: { text: '考考你：今年哪個月最肝？', max: 16 },
  monthOption: { text: '{month} 月', max: 13 },
  monthAnswer: { text: '答案是 {month} 月！', max: 16 },

  // 1.2b 你的一年（揭曉）
  curveLabel: { text: '你的 2026 寫 code 節奏', max: 20 },
  curveUnitLines: { text: '1–12 月改動行數分佈', max: 16 },
  curveUnitContrib: { text: '1–12 月貢獻次數分佈', max: 16 },
  curvePeakLines: { text: '{month} 月爆寫了 {lines} 行', max: 24 },
  curvePeakContrib: { text: '{month} 月衝出 {count} 次貢獻', max: 26 },
  trendRising: { text: '越寫越嗨：下半年是上半年的 {ratio} 倍', max: 28 },
  trendFalling: { text: '上半年狂衝，下半年終於喘口氣', max: 18 },
  trendSteady: { text: '一整年火力都很穩！', max: 12 },
  yearCommitsUnit: { text: 'commits', max: 7 },
  yearActiveDaysUnit: { text: '天有寫 code', max: 10 },
  yearLinesUnit: { text: '行增刪', max: 6 },
  yearTotals: { text: '共 {commits} 個 commit・{days} 天有打開寫 code', max: 42 },
  year42: { text: '今年第 42 個 commit：{month}/{day} {time}', max: 40 },

  // 1.3 你的語言
  langLead: { text: '今年你改動的程式碼裡，有', max: 18 },
  langHero: { text: '{pct}%', max: 10 },
  langIs: { text: '都是 {language}', max: 24 },
  langNew: { text: '今年新解鎖：{languages}', max: 40 },
  langJoin: { text: '、', max: 1 },
  planetsUnit: { text: '種語言', max: 6 },
  planetLabel: { text: '{language} {pct}%', max: 17 },
  babelFish: { text: '多語種玩家', max: 8 },
  babelFishWhy: { text: '今年一口氣碰了 {count} 種語言', max: 22 },
  planetsAnnounce: { text: '{count} 種語言，最多的是 {language}，占 {pct}%', max: 36 },
  langQuipDefault: { text: '這一年，它陪你走最遠', max: 14 },

  // 1.4 技術年齡（凶手句：語言用「寫的」，指令用「用的」）
  techAgeLabel: { text: '照你常用工具的誕生年算，你的技術棧是', max: 22 },
  techAgeUnit: { text: '年生', max: 4 },
  techAgeCulprits: { text: '關鍵工具', max: 6 },
  techFromDecade: { text: '主要靠 {who}，通通來自 {decade} 年代', max: 44 },
  techFromYears: { text: '{a}（{yearA}）和{b}（{yearB}）把你拉回這個年代', max: 48 },
  techWrote: { text: '你寫的 {name}', max: 18 },
  techUsed: { text: '你用的 {name}', max: 18 },
  techBoth: { text: '{a} 和{b}', max: 38 },
  techAnd: { text: '{a} 和 {b}', max: 30 },

  // 1.5 你花最多心力的專案
  topProjectLabel: { text: '今年把你綁最緊的專案', max: 14 },
  topProjectShare: { text: '有 {pct}% 的 commit 都給了它', max: 22 },
  topProjectDays: { text: '{days} 天', max: 12 },
  topProjectDaysUnit: { text: '有碰它', max: 6 },
  topProjectLines: { text: '{lines} 行', max: 12 },
  topProjectLinesUnit: { text: '增刪改動', max: 6 },
  topProjectSince: { text: '{month}/{day} 開工・{hot} 月最爆・最長連寫 {streak} 天', max: 48 },
  topProjectAnnounce: { text: '{name}：{pct}% 的 commit，{days} 天，{lines} 行', max: 60 },

  // 卡片 A 的感情狀態徽章（story 已改成「今年把你綁最緊的專案」）
  relationLabel: { text: '你和程式碼的感情狀態', max: 12 },
  relationSingle: { text: '花心開坑中', max: 6 },
  relationSingleWhy: { text: '開了 {count} 個新 repo', max: 20 },
  relationSteady: { text: '穩定交往', max: 6 },
  relationSteadyWhy: { text: '{pct}% 的 commit 給同一個 repo', max: 26 },
  relationTriangle: { text: '三角戀', max: 4 },
  relationTriangleWhy: { text: '兩個 repo 輪流切，換了 {count} 次', max: 26 },
  relationLongDistance: { text: '多語劈腿中', max: 6 },
  relationLongDistanceWhy: { text: '同時寫 {count} 種語言', max: 16 },
  relationLingering: { text: '藕斷絲連', max: 6 },
  relationLingeringWhy: { text: '回去救了 {count} 次舊 repo', max: 22 },
  relationComplicated: { text: '一言難盡', max: 6 },
  relationComplicatedWhy: { text: 'revert 了 {revert} 次', max: 20 },

  // 1.6 今年陪你最久的三個專案
  journeyLabel: { text: '今年陪你最久的三個專案', max: 14 },
  journeyLegend: { text: '從開工畫到年底・亮點是最忙的月份', max: 20 },
  // 分享圖預設不放私人 repo，換成最常 commit 的公開 repo；沒有公開的可換時才寫這個
  privateRepo: { text: '一個私人 repo', max: 10 },
  // 只有本機 git、GitHub 對不上名字的 repo（畫面與分享圖都用這個）
  unnamedRepo: { text: '你的某個 repo', max: 10 },
  journeyPeak: { text: '最忙', max: 4 },
  journeyStreak: { text: '連衝 {days} 天', max: 12 },
  journeyAnnounce: { text: '{repo}：{start} 開始，{peak} 月最忙，最長連衝 {days} 天', max: 52 },

  // 1.7 年度指令歌單（先猜再揭曉）
  cmdGuessQuestion: { text: '猜猜你今年敲最多次的指令？', max: 16 },
  cmdPlaylistLabel: { text: '你的年度指令排行榜', max: 12 },
  cmdCount: { text: '{count} 次', max: 14 },
  cmdTypo: { text: '順帶一提，你手滑打了 {count} 次 {typo}', max: 28 },
  cmdPlaylistAnnounce: { text: '第 {rank} 名 {command}，{count} 次', max: 32 },

  // 1.8 開源足跡
  ossMergedLabel: { text: '今年，你走進了別人的宇宙', max: 16 },
  ossMergedUnit: { text: '個外部 PR 被 merge', max: 16 },
  ossMergedRepos: { text: '把程式碼送進了 {count} 個開源專案', max: 26 },
  ossMergedSingleRepo: { text: '把程式碼送進了 {repo}', max: 60 },
  ossCommunityLabel: { text: '今年，你在開源宇宙留下的足跡', max: 18 },
  ossCommunityUnit: { text: '次公開互動', max: 10 },
  ossCommunityNote: { text: '發問跟 review，也是讓開源往前走的方式', max: 24 },
  ossPublisherLabel: { text: '今年，你把作品放進了公開宇宙', max: 18 },
  ossPublisherUnit: { text: '個公開專案', max: 10 },
  ossPublisherStars: { text: '一共收穫了 {stars} 顆星星', max: 20 },
  ossPublisherNote: { text: '願意把作品開源給世界看，就是第一步', max: 22 },
  ossReposHeading: { text: '你的改動落腳在這些專案', max: 16 },
  ossStatPrs: { text: '{count} 個外部 PR', max: 18 },
  ossStatReviews: { text: '{count} 次 Review', max: 18 },
  ossStatIssues: { text: '{count} 個 Issue', max: 18 },
  ossStarMilestone: { text: '其中 {repo} 有 {stars} 顆星，全世界都在用你的改動', max: 72 },
  ossAnnounceMerged: { text: '今年共有 {count} 個外部 PR 被 merge，送進 {repos}', max: 96 },
  ossAnnounceRepoCount: { text: '{count} 個開源專案', max: 16 },
  ossAnnounceCommunity: { text: '今年在開源社群留下 {count} 次互動', max: 32 },
  ossAnnouncePublisher: { text: '今年公開了 {count} 個自己的專案', max: 32 },

  // 1.9 時光機
  timeMachineLabel: { text: '你在 GitHub 的起點', max: 14 },
  timeMachineSparkLabel: { text: '從那年到今年的活躍走勢', max: 16 },
  timeMachineYears: { text: '每年 commit 最多的專案', max: 18 },
  timeMachineRow: { text: '{year}　{repo}', max: 60 },

  // 1.10 最像你的名人（理由句也用在 A 卡）
  celebLabel: { text: '寫 code 的節奏，你最像……', max: 16 },
  celebSimilarity: { text: '風格相似度', max: 6 },
  celebDisclaimer: { text: '只比工作習慣，純屬好玩，非本人背書', max: 20 },
  reasonNightHigh: { text: '都在深夜趕工', max: 8 },
  reasonNightLow: { text: '習慣白天把事做完', max: 10 },
  reasonBurstHigh: { text: '一波一波集中爆肝', max: 10 },
  reasonBurstLow: { text: '每天一點穩穩推進', max: 10 },
  reasonVolumeHigh: { text: '產量超猛', max: 6 },
  reasonVolumeLow: { text: '少動手但很精準', max: 8 },
  reasonReviseHigh: { text: '反覆改到滿意為止', max: 10 },
  reasonReviseLow: { text: '常一次就寫到位', max: 8 },
  reasonBreadthHigh: { text: '什麼坑都想跳看看', max: 10 },
  reasonBreadthLow: { text: '專心把一件事做深', max: 10 },
  reasonSoloHigh: { text: '喜歡自己埋頭寫', max: 8 },
  reasonSoloLow: { text: '很常跟大家一起協作', max: 10 },
})

/**
 * 1.3 語言評語，key 是 packages/codec/dict/languages.json 的 `key`。不在表裡的語言用
 * act1Copy.langQuipDefault。台灣工程師日常共鳴，不講 AI 冷笑話。
 */
export const languageQuips = defineCopy({
  typescript: { text: '嘴上嫌紅線煩，寫起來還是離不開型別', max: 22 },
  javascript: { text: 'undefined is not a function，老朋友了', max: 32 },
  python: { text: 'import 完就能跑，真香', max: 16 },
  rust: { text: '過編譯的那一刻，覺得自己無敵', max: 18 },
  go: { text: 'if err != nil 打到肌肉記憶了', max: 24 },
  java: { text: '類別名稱越長，心裡越踏實', max: 16 },
  kotlin: { text: '寫完這個就真的回不去 Java 了', max: 20 },
  c: { text: '每個 pointer 和 byte 都自己扛', max: 22 },
  cpp: { text: '編譯錯誤噴三百行，你還是看懂了', max: 18 },
  csharp: { text: '工具鏈順到讓人羨慕', max: 14 },
  swift: { text: '跟 Xcode 磨合完，還是寫得很順', max: 20 },
  ruby: { text: '寫起來真的很開心，懂的都懂', max: 16 },
  php: { text: '嘴它的人很多，但它真的穩', max: 16 },
  lua: { text: '從遊戲腳本到 Neovim 設定全包了', max: 22 },
  r: { text: '別人寫系統，你都在畫圖跑統計', max: 18 },
  haskell: { text: '寫了一整年，主打一個純粹', max: 16 },
  elixir: { text: '壞了就重啟，系統穩得跟什麼一樣', max: 18 },
  dart: { text: '萬物皆 Widget，套就對了', max: 18 },
  zig: { text: '手動管記憶體的新派玩家', max: 14 },
  shell: { text: '能用一行指令解決的，絕不點滑鼠', max: 18 },
  sql: { text: 'SELECT * FROM 你的 2026', max: 22 },
  html: { text: '你說它算程式語言，我們就不爭了', max: 18 },
  css: { text: '今年終於跟 div 置中和解了', max: 16 },
  scss: { text: '巢狀縮到第五層，自己都快迷路', max: 18 },
  vue: { text: '元件切得順，開發心情就好', max: 16 },
  svelte: { text: '寫起來輕巧，編譯完乾淨溜溜', max: 16 },
  markdown: { text: '文件寫得比 code 還勤，隊友感謝你', max: 22 },
  tex: { text: '調排版調到半夜，只為了完美對齊', max: 18 },
  nix: { text: '花三天配環境，只為了一句「保證重現」', max: 22 },
  assembly: { text: '直接跟 CPU 面對面溝通的狠人', max: 18 },
  verilog: { text: '別人的 code 跑在螢幕上，你的變電路', max: 22 },
  solidity: { text: '寫個 bug 真的會燒錢，心臟夠大顆', max: 20 },
})
