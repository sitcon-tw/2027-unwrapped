import { defineCopy } from '../src/define-copy'

/**
 * 第二幕的記憶版：網頁版 AI（ChatGPT、Claude.ai……）憑記憶回顧你的一年。這裡沒有統計數字，
 * 只有它記得的事，所以每一頁都標明「憑記憶」。{ai} 是它的名字，其他內容是它寫的（不可信文字，
 * 一律跳脫顯示）。
 */
export const memoryCopy = defineCopy({
  // 每一頁的小字：提醒這是記憶，不是統計
  clue: { text: '憑 {ai} 的記憶，不是統計', max: 22 },
  recallThin: { text: '它說它記得的不多', max: 8 },

  portraitKicker: { text: '{ai} 翻了翻它對你的記憶……', max: 24 },
  portraitLead: { text: '在它眼中，你是', max: 7 },
  portraitAnnounce: { text: '{ai} 眼中的你：{title}。{line}', max: 96 },

  topicsKicker: { text: '你最常找 {ai} 做的事', max: 20 },
  topicsAnnounce: { text: '你最常找 {ai} 做的事：{topics}', max: 80 },

  peakKicker: { text: '你最常找 {ai} 的時候', max: 20 },
  peakDawn: { text: '天剛亮', max: 3 },
  peakMorning: { text: '早上', max: 2 },
  peakNoon: { text: '中午', max: 2 },
  peakAfternoon: { text: '下午', max: 2 },
  peakEvening: { text: '晚上', max: 2 },
  peakLateNight: { text: '深夜', max: 2 },
  peakAnnounce: { text: '你最常在{slot}找 {ai}。{comment}', max: 90 },

  dumbestKicker: { text: '你問過 {ai} 最蠢的問題', max: 22 },
  dumbestQuote: { text: '「{question}」', max: 62 },
  dumbestAnnounce: { text: '你問過 {ai} 最蠢的問題：{question}。{comment}', max: 150 },

  harshestKicker: { text: '你罵 {ai} 最兇的一次', max: 20 },
  harshestQuote: { text: '「{quote}」', max: 62 },
  aiSays: { text: '{ai}：{comment}', max: 80 },
  harshestAnnounce: { text: '你罵 {ai} 最兇的一次：{quote}。{context}。{comment}', max: 190 },

  catchphraseKicker: { text: '你對 {ai} 的口頭禪', max: 20 },
  catchphraseQuote: { text: '「{phrase}」', max: 22 },
  catchphraseAnnounce: { text: '你對 {ai} 的口頭禪：{phrase}。{comment}', max: 110 },

  chatKicker: { text: '如果 AI 們有一個關於你的群組', max: 16 },
  chatMembers: { text: '{count} 位成員', max: 11 },
  chatLine: { text: '{from}：{text}', max: 80 },
  chatAnnounce: { text: '如果 AI 們有一個關於你的群組：{name}。', max: 40 },

  personaKicker: { text: '{ai} 猜你是', max: 20 },
  personaGuess: { text: '它猜的，不是算的', max: 8 },
  personaAnnounce: { text: '{ai} 猜你是 {code}，{name}。{why}', max: 110 },

  unaskedKicker: { text: '{ai} 覺得你還沒問的問題', max: 22 },
  unaskedQuote: { text: '「{question}」', max: 62 },
  unaskedBridge: { text: '答案它可以給你。問題，得由你帶來。', max: 17 },
  unaskedAnnounce: { text: '{ai} 覺得你還沒問的問題：{question}', max: 90 },
})
