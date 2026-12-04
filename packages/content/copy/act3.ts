import { defineCopy } from '../src/define-copy'

/**
 * 第三幕「問題」（QUESTION，Signal Pink）與片尾。畫面見 docs/design/storyboard.md §A3。
 * 主題文案的句子逐字引用 docs/brand/theme-copy.md，不改寫。
 */
export const act3Copy = defineCopy({
  // 換幕卡（主題轉折句，逐字引用定稿）
  actKeyword: { text: 'QUESTION', max: 8 },
  actName: { text: '問題', max: 2 },
  actTurnA: { text: '答案變得前所未有地容易取得', max: 13 },
  actTurnB: { text: '我們卻還沒來得及想清楚，自己真正想問的是什麼。', max: 23 },

  // 3.1 三個為什麼（主題文案的三個問題當骨架）
  whyKnow: { text: '我們為什麼想知道？', max: 9 },
  whyTrust: { text: '又為什麼相信？', max: 7 },
  whyChoose: { text: '而為什麼選擇？', max: 7 },
  whyQuestionsUnit: { text: '個問題', max: 3 },
  whyAskLabel: { text: '在問「為什麼」', max: 7 },
  whyDoubtLabel: { text: '反問「你確定嗎？」', max: 9 },
  whyOverrideLabel: { text: '推翻 agent 的提議', max: 12 },
  timesUnit: { text: '次', max: 1 },
  whyAnnounce: {
    text: '{questions} 個問題，{pct}% 在問為什麼；反問你確定嗎 {doubt} 次；推翻提議 {override} 次',
    max: 63,
  },

  // 3.2 Agent 給你的評語（三選一）
  verdictAnswers: { text: '答案，你今年拿了 {count} 個。', max: 19 },
  verdictListen: { text: '最後，聽聽它怎麼說你。', max: 11 },
  verdictFrom: { text: '來自 {agent} 的評價', max: 19 },
  verdictPick: { text: '挑一句帶走', max: 5 },
  verdictQuote: { text: '「{verdict}」', max: 42 },

  // 3.3 那麼，就由你帶著問題來吧
  bringQuestion: { text: '那麼，就由你帶著問題來吧。', max: 13 },
  questionPlaceholder: { text: '你最想問的問題', max: 7 },
  starterWhy: { text: '為什麼……？', max: 6 },
  starterWhatIf: { text: '如果……會怎樣？', max: 8 },
  starterShould: { text: '我該不該……？', max: 7 },
  questionSkip: { text: '先不寫', max: 3 },
  wallOptIn: { text: '放上 3/13 的問題牆', max: 12 },
  ctaSubmit: { text: '把問題變成一場議程', max: 9 },
  ctaSubmitDeadline: { text: '1/15 截止', max: 7 },
  ctaTicket: { text: '索票', max: 2 },
  ctaCards: { text: '拿走我的卡', max: 5 },

  // 3.4 片尾
  credits: { text: 'So long, and thanks for all the commits.', max: 40 },
  creditsClue: { text: '42', max: 2 },
  eggMultiply: { text: '6 × 7 = 42', max: 10 },
  eggMultiplyNote: { text: 'SITCON 六個字 × 學生計算機年會七個字', max: 23 },
  eggAdd: { text: '6 + 7 = 13', max: 10 },
  eggDate: { text: '3 月 13 日見', max: 9 },
})
