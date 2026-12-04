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
  etaDone: { text: '算好了，花了 {seconds} 秒。', max: 19 },
  computingAnnounce: { text: '運算中', max: 3 },

  // 1.1 第一個答案
  firstCommitLabel: { text: '今年第一個 commit', max: 12 },
  firstAgentLabel: { text: '第一次請 agent 幫忙', max: 13 },
  dateTime: { text: '{month} 月 {day} 日 {time}', max: 24 },
  dateOnly: { text: '{month} 月 {day} 日', max: 17 },

  // 1.2 一年份的答案
  yearCommitsUnit: { text: 'commits', max: 7 },
  yearActiveDaysUnit: { text: '天有寫 code', max: 8 },
  yearLinesUnit: { text: '行改動', max: 3 },
  year42: { text: '第 42 個：{month}/{day} {time}', max: 27 },

  // 1.3 你的宇宙組成
  planetsUnit: { text: '顆行星', max: 3 },
  planetLabel: { text: '{language} {pct}%', max: 17 },
  babelFish: { text: '巴別魚', max: 3 },
  planetsAnnounce: { text: '{count} 種語言，最多的是 {language}，占 {pct}%', max: 36 },

  // 1.4 技術年齡
  techAgeLabel: { text: '你的技術年齡', max: 6 },
  techAgeUnit: { text: '年生', max: 2 },
  techAgeCulprits: { text: '凶手', max: 2 },

  // 1.5 你和程式碼的感情狀態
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
  relationComplicatedWhy: { text: 'revert {revert} 次、force push {force} 次', max: 38 },

  // 1.6 三個答案的旅程
  journeyLabel: { text: '三個答案的旅程', max: 7 },
  privateRepo: { text: '一個私人 repo', max: 9 },
  journeyPeak: { text: '最熱', max: 2 },
  journeyStreak: { text: '連續 {days} 天', max: 11 },
  journeyAnnounce: { text: '{repo}：{start} 開始，{peak} 月最熱，最長連續 {days} 天', max: 52 },

  // 1.7 年度指令歌單（先猜再揭曉）
  cmdGuessQuestion: { text: '猜猜你最常打的指令？', max: 10 },
  cmdGuessRight: { text: '答對了', max: 3 },
  cmdGuessWrong: { text: '差一點', max: 3 },
  cmdPlaylistLabel: { text: '年度指令歌單', max: 6 },
  cmdTypo: { text: '你打錯 {typo} {count} 次', max: 21 },
  cmdPlaylistAnnounce: { text: '第 {rank} 名 {command}，{count} 次', max: 32 },

  // 1.8 你的寫 code 地點（地點規則由 A4a 定義，這裡只放名稱與證據句）
  placeLabel: { text: '你的寫 code 地點', max: 11 },
  placeFastFood: { text: '凌晨三點的速食店', max: 8 },
  placeFastFoodWhy: { text: '{pct}% 的 commit 在凌晨 1 到 5 點', max: 27 },
  placeTopBunk: { text: '宿舍上鋪', max: 4 },
  placeTopBunkWhy: { text: '平日晚上 10 點到 2 點最多', max: 16 },
  placeHackathon: { text: '黑客松會場地板', max: 7 },
  placeHackathonWhy: { text: '有 {count} 次一天之內爆發又跨日', max: 20 },
  placeLastTrain: { text: '末班捷運', max: 4 },
  placeLastTrainWhy: { text: '{pct}% 的 commit 擠在 23 點到 0 點半', max: 29 },
  placeBackRow: { text: '教室最後一排', max: 6 },
  placeBackRowWhy: { text: '平日白天，一小段一小段地寫', max: 13 },
  placeLibrary: { text: '圖書館靠窗座位', max: 7 },
  placeLibraryWhy: { text: '平日白天，一坐就是 {hours} 小時', max: 20 },
  placeAirport: { text: '機場登機門', max: 5 },
  placeAirportWhy: { text: '換了 {count} 個時區還在 commit', max: 23 },
  placeCafe: { text: '週末的咖啡廳', max: 6 },
  placeCafeWhy: { text: '{pct}% 的 commit 在週末下午', max: 21 },

  // 1.9 時光機
  timeMachineLabel: { text: '你的第一個 repo', max: 10 },
  timeMachineYears: { text: '寫 code 的第 {years} 年', max: 19 },

  // 1.10 最像你的名人（理由句也用在 A 卡）
  celebLabel: { text: '最像你的名人', max: 6 },
  celebSimilarity: { text: '風格相似度', max: 5 },
  celebDisclaimer: { text: '只比工作風格，不代表本人觀點', max: 14 },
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
