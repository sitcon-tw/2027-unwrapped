import { defineCopy } from '../src/define-copy'

/**
 * 第三幕「問題」（QUESTION，Signal Pink）與片尾。畫面見 docs/design/storyboard.md §A3。
 * 主題文案的句子逐字引用 docs/brand/theme-copy.md，不改寫。
 */
export const act3Copy = defineCopy({
  // 換幕卡（主題轉折句，逐字引用定稿）
  actKeyword: { text: 'QUESTION', max: 8 },
  actName: { text: '問題', max: 4 },
  actTurnA: { text: '答案變得前所未有地容易取得', max: 14 },
  actTurnB: { text: '我們卻還沒來得及想清楚，自己真正想問的是什麼。', max: 24 },

  // 3.1 三個為什麼（主題文案的三個問題當骨架，補上起司的橋接語）
  whyLead: { text: '今年你一共問了 Agent', max: 14 },
  whyQuestionsUnit: { text: '個問題', max: 4 },
  whyCheeseHint: { text: '就像起司越多，洞也越多——懂得越多，看見的未知也越多', max: 28 },
  whyKnow: { text: '我們為什麼想知道？', max: 10 },
  whyTrust: { text: '又為什麼相信？', max: 8 },
  whyChoose: { text: '而為什麼選擇？', max: 8 },
  whyAskLabel: { text: '都在追問「為什麼」', max: 12 },
  whyDoubtLabel: { text: '反問它「你確定嗎？」', max: 12 },
  whyOverrideLabel: { text: '推翻了 Agent 的提議', max: 14 },
  timesUnit: { text: '次', max: 2 },
  whyAnnounce: {
    text: '{questions} 個問題，{pct}% 在問為什麼；反問你確定嗎 {doubt} 次；推翻提議 {override} 次',
    max: 63,
  },

  // 3.2 Agent 給你的評語（三選一）
  verdictAnswers: { text: '今年你從它那裡拿了 {count} 個答案。', max: 24 },
  verdictListen: { text: '最後，換它來評價一下你。', max: 14 },
  verdictFrom: { text: '來自 {agent} 的真心話', max: 20 },
  verdictPick: { text: '挑一句印上你的分享卡', max: 12 },
  verdictQuote: { text: '「{verdict}」', max: 42 },

  // 3.3 那麼，就由你帶著問題來吧
  bringQuestion: { text: '那麼，就由你帶著問題來吧。', max: 14 },
  questionPlaceholder: { text: '寫下一個你還沒有答案的問題', max: 16 },
  starterWhy: { text: '為什麼……？', max: 8 },
  starterWhatIf: { text: '如果……會怎樣？', max: 10 },
  starterShould: { text: '我該不該……？', max: 8 },
  questionSkip: { text: '先跳過', max: 4 },
  wallOptIn: { text: '匿名投上 3/13 年會現場的問題牆', max: 18 },
  ctaSubmit: { text: '把問題變成一場議程', max: 10 },
  ctaSubmitDeadline: { text: '1/15 截止', max: 8 },
  ctaTicket: { text: '去索票', max: 4 },
  ctaCards: { text: '領取我的年度卡片', max: 10 },

  // 3.4 片尾（步驟一：三組結語隨機顯示；步驟二：邀請來 SITCON 2027）
  creditsClose1a: { text: '一個人對著螢幕寫 code，有時候挺孤單的。', max: 24 },
  creditsClose1b: { text: '但別忘了，還有一群跟你一樣的人在這裡。', max: 20 },
  creditsClose2a: { text: '2026 的坑都踩完了，辛苦啦。', max: 18 },
  creditsClose2b: { text: '不管是自己硬幹，還是跟 Agent 吵了一整年，你都走得很棒。', max: 32 },
  creditsClose3a: { text: '今年你拿了很多答案，也看見更多還沒解開的洞。', max: 22 },
  creditsClose3b: { text: '謝謝你一直沒有停止好奇，也沒有停止動手。', max: 20 },
  creditsInvite: { text: '還有記得來 SITCON 2027！', max: 20 },
  creditsClue: { text: '42', max: 2 },
  eggMultiply: { text: '6 × 7 = 42', max: 10 },
  eggMultiplyNote: { text: 'SITCON 六個字 × 學生計算機年會七個字', max: 23 },
  eggAdd: { text: '6 + 7 = 13', max: 10 },
  eggDate: { text: '3 月 13 日見', max: 9 },
})
