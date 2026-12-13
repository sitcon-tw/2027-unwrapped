import { defineCopy } from '../src/define-copy'

/**
 * 第二幕的記憶版：網頁版 AI（ChatGPT、Claude.ai……）翻開它對你的記憶，寫一份年度側寫，分成九頁。
 * {ai} 是它的名字，其他內容是它寫的（不可信文字，一律跳脫顯示）。
 */
export const memoryCopy = defineCopy({
  // 共用記憶量標籤與 AI 旁白
  recallRich: { text: '熟到像室友', max: 6 },
  recallSome: { text: '記得不少', max: 4 },
  recallThin: { text: '還不太熟', max: 8 },
  aiSays: { text: '{ai}：{comment}', max: 110 },

  // Page 1 · 它記憶裡的你
  portraitKicker: { text: '翻開 {ai} 的記憶', max: 24 },
  portraitLead: { text: '它對你的印象是', max: 8 },
  portraitAnnounce: { text: '{ai} 記得的你：{title}。{tags}。{line}', max: 220 },

  // Page 2 · 三大主線／執念
  topicsKicker: { text: '你今年最常拿來煩 {ai} 的事', max: 22 },
  topicsShare: { text: '{share}%', max: 8 },
  topicsAnnounce: { text: '你今年最常拿來煩 {ai} 的事：{topics}', max: 320 },

  // Page 3 · 出沒時段 × 開場白
  ritualKicker: { text: '你最常找 {ai} 的時段', max: 20 },
  ritualCatchphraseOnlyKicker: { text: '你找 {ai} 最常說的開場白', max: 20 },
  peakDawn: { text: '天剛亮', max: 3 },
  peakMorning: { text: '早上', max: 2 },
  peakNoon: { text: '中午', max: 2 },
  peakAfternoon: { text: '下午', max: 2 },
  peakEvening: { text: '晚上', max: 2 },
  peakLateNight: { text: '深夜', max: 2 },
  ritualQuote: { text: '「{phrase}」', max: 32 },
  ritualAnnounce: { text: '你最常在{slot}找 {ai}。{scene} 開場白：{phrase}。{note}', max: 240 },

  // Page 4 · 印象最深的兩次
  momentsKicker: { text: '{ai} 到現在還記得的事', max: 24 },
  momentsDumbestTag: { text: '讓它沉默三秒的問題', max: 10 },
  momentsHarshestTag: { text: '你最沒耐心的那次', max: 10 },
  momentsQuote: { text: '「{text}」', max: 84 },
  momentsAnnounce: { text: '{ai} 到現在還記得的事。{summary}', max: 360 },

  // Page 5 · 它看到的另一面：反差與盲點
  blindspotKicker: { text: '你可能沒發現，但 {ai} 注意到了', max: 24 },
  blindspotSurfaceLabel: { text: '表面上', max: 4 },
  blindspotUnderneathLabel: { text: '其實', max: 3 },
  blindspotRevealBtn: { text: '點開 {ai} 沒說出口的那句', max: 28 },
  blindspotAnnounce: {
    text: '你可能沒發現，但 {ai} 注意到了：表面上{surface}，其實{underneath}。{analysis} {secret}',
    max: 360,
  },

  // Page 6 · 這一年，你變了哪裡
  arcKicker: { text: '從年初聊到年底，{ai} 看到的變化', max: 26 },
  arcEarlyLabel: { text: '年初', max: 2 },
  arcLateLabel: { text: '年底', max: 2 },
  arcApplauseLabel: { text: '今年做得最棒的事', max: 10 },
  arcAnnounce: {
    text: '從年初到年底的變化：年初{before}，年底{after}。{turningPoint} {applause}',
    max: 320,
  },

  // Page 7 · AI 們的私密群組
  chatKicker: { text: '如果 AI 們有一個關於你的群組', max: 18 },
  chatMembers: { text: '{count} 人', max: 11 },
  chatLine: { text: '{from}：{text}', max: 120 },
  chatAnnounce: { text: '如果 AI 們有一個關於你的群組：{name}。', max: 48 },

  // Page 8 · 它眼中的你：四軸人格側寫
  personaKicker: { text: '{ai} 覺得你是', max: 20 },
  personaAnnounce: { text: '{ai} 覺得你是 {code}，{name}。{why}', max: 150 },

  // Page 9 · 它給你的評語（共用評語頁，三選一印上 Chat 卡；其餘文字沿用 act3.verdict*）
  verdictLead: { text: '{ai} 記得的你，大概就是這些。', max: 28 },

  // Page 10 · 結尾與還沒問出口的問題
  closingKicker: { text: '最後，{ai} 想對你說', max: 24 },
  closingUnaskedOnlyKicker: { text: '{ai} 覺得你今年還沒問出口的問題', max: 26 },
  closingUnaskedLabel: { text: '它覺得你今年還沒問出口的問題', max: 16 },
  closingQuote: { text: '「{question}」', max: 90 },
  closingBridge: { text: '答案它都能給，但問題得由你帶來。', max: 18 },
  closingAnnounce: {
    text: '最後 {ai} 想對你說：{letter} 它覺得你還沒問出口的問題：{question}',
    max: 260,
  },
})
