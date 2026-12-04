import { defineCopy } from '../src/define-copy'

/**
 * 分享卡（A、B、C、Leak 小卡、社群卡、README 卡、story 分享框）與卡片頁。
 * 版面依 CONCEPT.jpg，元素理由見 docs/design/storyboard.md §K。
 * 名人理由句、16 型暱稱、評語標題分別沿用 act1、act2、act3 的 key，不在這裡重複。
 */
export const cardsCopy = defineCopy({
  // 每張卡共用的框
  brand: { text: 'SITCON 2027 • UNWRAPPED', max: 23 },
  footerDate: { text: '3 月 13 日 • 中研院', max: 14 },
  footerInvite: { text: '帶著你的問題來', max: 7 },
  footerDateFull: { text: 'SITCON 2027 • 3 月 13 日', max: 22 },
  footerVenue: { text: '中研院人文社會科學館', max: 10 },
  url: { text: 'sitcon.org/2027', max: 15 },
  hashtag: { text: '#SITCON2027', max: 11 },
  coordinate: { text: '042°', max: 4 },

  // 標籤膠囊
  tagA: { text: '程式人格', max: 4 },
  tagB: { text: 'Agent 人格', max: 8 },
  tagC: { text: 'Agent 評語', max: 8 },
  tagQuestion: { text: '我的問題', max: 4 },
  tagLeak: { text: 'Leak Receipts', max: 13 },
  tagGroup: { text: '社群', max: 2 },
  quizEdition: { text: '問卷版', max: 3 },

  // A 程式人格卡
  aKicker: { text: '最像你的名人', max: 6 },
  aSimilarity: { text: '風格相似度', max: 5 },
  aCommits: { text: 'commits', max: 7 },
  aTopLanguage: { text: '最大的行星', max: 5 },
  aAfterMidnight: { text: '午夜之後', max: 4 },
  aRelation: { text: '感情狀態', max: 4 },
  aDisclaimer: { text: '依公開資料比對工作風格，非本人觀點或背書', max: 20 },

  // B Agent 人格卡
  bKicker: { text: '你和 Agent 們說話的方式', max: 15 },
  bAnger: { text: '最常生氣：「{reason}」{pct}%', max: 21 },
  bCollab: { text: '最常的合作：{type}型 {pct}%', max: 20 },
  bMbti: { text: '真人 {mbti}', max: 9 },
  bRange: { text: '資料期間 {from}–{to}', max: 16 },

  // C Agent 評語卡（主卡）
  cKicker: { text: '這一年，你問了 agent', max: 13 },
  cQuestionsUnit: { text: '個問題', max: 3 },
  cFrom: { text: '來自 {agent} 的評價', max: 19 },
  cOwnQuestion: { text: '我想帶來的問題', max: 7 },
  cAnswersKicker: { text: '這一年，你拿了', max: 7 },
  cAnswersUnit: { text: '個答案', max: 3 },
  cInvite: { text: '那麼，就由你帶著問題來吧。', max: 13 },

  // Leak 小卡
  leakCardLine: { text: '我今年把 {list} 交給了 AI', max: 42 },
  leakCardItem: { text: '{count} 把 {type}', max: 16 },

  // 社群卡
  groupKicker: { text: '{group} 的宇宙', max: 20 },
  groupMembers: { text: '{count} 人', max: 9 },
  groupCommits: { text: '總 commit', max: 8 },
  groupTopQuestion: { text: '最常問：{type}', max: 10 },

  // README 卡（495×195 SVG，伺服器產生）
  readmeEvent: { text: 'SITCON 2027 · 3.13', max: 18 },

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
  cardAAlt: { text: '程式人格卡：最像 {name}，相似度 {pct}%', max: 34 },
  cardBAlt: { text: 'Agent 人格卡：{code} {nickname}', max: 27 },
  cardCAlt: { text: 'Agent 評語卡：{questions} 個問題，{verdict}', max: 61 },
})
