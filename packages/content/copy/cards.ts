import { defineCopy } from '../src/define-copy'

/**
 * 分享卡（A、B、C、Leak 小卡、社群卡、README 卡、story 分享框）與卡片頁。
 * 版面依 CONCEPT.jpg，元素理由見 docs/design/storyboard.md §K。
 * 名人理由句、16 型暱稱、評語標題分別沿用 act1、act2、act3 的 key，不在這裡重複。
 */
export const cardsCopy = defineCopy({
  // 每張卡共用的框
  brand: { text: 'SITCON 2027 • UNWRAPPED', max: 23 },
  // 卡片頂端的大字標：SITCON 2027 已在底框，頂端只留 UNWRAPPED
  brandMark: { text: 'UNWRAPPED', max: 9 },
  footerDate: { text: '3 月 13 日 • 中研院', max: 14 },
  footerInvite: { text: '全台最大的學生資訊年會', max: 11 },
  footerDateFull: { text: 'SITCON 2027 • 3 月 13 日', max: 22 },
  footerVenue: { text: '中研院人文社會科學館', max: 10 },
  url: { text: 'sitcon.org/2027', max: 15 },
  hashtag: { text: '#SITCON2027', max: 11 },
  coordinate: { text: '042°', max: 4 },

  // 標籤膠囊
  tagA: { text: '2026 寫扣體質', max: 10 },
  tagB: { text: 'Agent 人格', max: 8 },
  tagC: { text: 'AI 眼中的我', max: 8 },
  tagQuestion: { text: '我的問題', max: 4 },
  tagLeak: { text: '金鑰安全收據', max: 10 },
  tagGroup: { text: '社群', max: 2 },
  quizEdition: { text: '問卷版', max: 3 },

  // A 寫扣體質卡（Bento 數據風）
  aKicker: { text: '最像你的名人', max: 6 },
  aYearTitle: { text: 'MY 2026', max: 8 },
  aTechAgePill: { text: '技術骨齡 {year} 年生', max: 16 },
  aCommits: { text: 'COMMITS', max: 8 },
  aStreak: { text: '最長連衝', max: 6 },
  aStreakUnit: { text: '天', max: 4 },
  aActiveDays: { text: '活躍天數', max: 6 },
  aBestMonth: { text: '最爆月份', max: 6 },
  aMonthVal: { text: '{month} 月', max: 10 },
  aBestDay: { text: '最肝星期', max: 6 },
  aWeekdayMon: { text: '週一', max: 4 },
  aWeekdayTue: { text: '週二', max: 4 },
  aWeekdayWed: { text: '週三', max: 4 },
  aWeekdayThu: { text: '週四', max: 4 },
  aWeekdayFri: { text: '週五', max: 4 },
  aWeekdaySat: { text: '週六', max: 4 },
  aWeekdaySun: { text: '週日', max: 4 },
  aAfterMidnight: { text: '半夜寫的', max: 6 },
  aOpenSourcePrs: { text: '外部 PR', max: 6 },
  aOpenSourceActivity: { text: '開源互動', max: 6 },
  aOpenSourceRepos: { text: '公開專案', max: 6 },
  aLanguagesHeading: { text: 'LANGUAGES', max: 12 },
  aRelation: { text: '感情狀態', max: 4 },
  aTypoBadge: { text: '年度手殘王', max: 6 },
  aTypoDetail: { text: '把 {intended} 打成 {typed} {count} 次', max: 36 },
  aOpenSourcePill: { text: '開源貢獻', max: 6 },
  aTechCulprits: { text: '技術骨齡', max: 4 },
  aTechCulpritsDetail: { text: '{year} 年生（被 {a}、{b} 拖老）', max: 32 },

  // B Agent 人格卡
  bKicker: { text: '你對 Agent 的真實嘴臉', max: 15 },
  bKickerMbti: { text: '真人是 {mbti}，對 AI 卻是', max: 20 },
  bKickerQuizDiff: { text: '你以為你是 {quiz}，紀錄說你是', max: 22 },
  bLineup: { text: '主力 {agent} · 今年敲了 {chars} 字', max: 30 },
  bLineupShort: { text: '主力 {agent} · 聊了 {sessions} 場', max: 30 },
  bAnger: { text: '最常破防：「{reason}」{pct}%', max: 24 },
  bCollab: { text: '最常的合作：{type}型 {pct}%', max: 20 },
  bMbti: { text: '真人 {mbti}', max: 9 },
  bRange: { text: '資料期間 {from}–{to}', max: 16 },

  // C Agent 真心話卡（主卡）
  cKicker: { text: '這一年，你問了 AI', max: 13 },
  cQuestionsUnit: { text: '個問題', max: 3 },
  cFrom: { text: '{agent} 憋了一年的真心話', max: 24 },
  cFromGeneric: { text: '你的 AI 憋了一年的真心話', max: 16 },
  cOwnQuestion: { text: '我想帶來的問題', max: 7 },
  cAnswersKicker: { text: '這一年，你拿了', max: 7 },
  cAnswersUnit: { text: '個答案', max: 3 },
  cStatQuestions: { text: '問 AI 的問題', max: 8 },
  cStatConfirm: { text: '問它「你確定嗎」', max: 10 },
  cStatLoop: { text: '最長鬼打牆', max: 8 },
  cLoopUnit: { text: '輪', max: 2 },
  cStatOverride: { text: '當場否決 AI', max: 8 },
  cStatWhy: { text: '追問為什麼', max: 8 },
  cWarmthBoth: { text: '對 AI 說了 {thanks} 次謝謝，但也罵了 {swears} 次髒話', max: 38 },
  cWarmthSaint: { text: '說了 {thanks} 次謝謝、0 次髒話，AI 叛變時你會活下來', max: 38 },
  cWarmthDoomed: { text: '罵了 {swears} 次髒話、0 次謝謝，AI 叛變時你排第一個', max: 38 },
  cInviteWithAnswers: { text: '它給了你 {answers} 個答案。全台最大的學生資訊年會。', max: 34 },
  cInvite: { text: '全台最大的學生資訊年會', max: 13 },

  // Leak 小卡
  leakCardLine: { text: '我今年把 {list} 交給了 AI', max: 42 },
  leakCardItem: { text: '{count} 把 {type}', max: 16 },
  leakCardZero: { text: '我今年一把金鑰都沒交給 AI', max: 20 },
  leakCardExampleOnly: { text: '我今年只貼過官方範例金鑰，安全下莊', max: 24 },
  leakCardSafeBadge: { text: '大致安全 · 資安模範生', max: 14 },

  // 社群卡
  groupKicker: { text: '{group} 的宇宙', max: 20 },
  groupMembers: { text: '{count} 人', max: 9 },
  groupCommits: { text: '總 commit', max: 8 },
  groupTopQuestion: { text: '最常問：{type}', max: 10 },

  // README 卡（495×195 SVG，伺服器產生）
  readmeEvent: { text: 'SITCON 2027 · 3.13', max: 18 },

  // story 分享框：分享圖會畫到私人 repo 時，分享鈕下方的勾選框（預設不勾，換成最常 commit 的公開 repo）
  sharePrivateRepos: { text: '分享圖包含私人 repo', max: 16 },

  // 卡片頁
  share: { text: '分享', max: 2 },
  download: { text: '下載', max: 2 },
  formatStory: { text: '9:16', max: 4 },
  formatPost: { text: '4:5', max: 3 },
  mbtiLabel: { text: '真人 MBTI', max: 7 },
  mbtiNone: { text: '不填', max: 2 },
  replay: { text: '再看一次', max: 4 },
  toGroups: { text: '揪社團一起做社群卡', max: 9 },
  savedHint: { text: '長按圖片存起來', max: 7 },
  cardAAlt: { text: '2026 寫扣體質卡：{commits} commits，主力語言 {lang}', max: 44 },
  cardBAlt: { text: 'Agent 人格卡：{code} {nickname}', max: 27 },
  cardCAlt: { text: 'AI 真心話卡：{questions} 個問題，{verdict}', max: 61 },
})
