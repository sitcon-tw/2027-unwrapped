import { defineCopy } from '../src/define-copy'

/**
 * 網頁版 AI 的流程：選怎麼拆（匯出完整對話，或讓 AI 從記憶裡翻）、匯出的步驟與上傳、記憶版的
 * prompt 與貼回。整段都在瀏覽器裡處理（flow.browserOnly 會一直顯示在底部）。
 * `{name}` 是插值；`max` 是畫面上的字數預算。
 */
export const webaiCopy = defineCopy({
  // 選怎麼拆
  methodTitle: { text: '你的網頁版 AI', max: 8 },
  methodLead: { text: '兩種拆法，挑一種就好。', max: 12 },
  methodExport: { text: '匯出完整對話', max: 6 },
  methodExportWhat: {
    text: '到 ChatGPT 或 Claude 的設定匯出資料，把檔案拖進來。數字最準。',
    max: 39,
  },
  methodExportBadge: { text: '最準', max: 2 },
  methodMemory: { text: '讓你的 AI 從記憶裡翻', max: 12 },
  methodMemoryWhat: {
    text: '貼一段話給它，讓它憑記憶回顧你的一年。比較不準，但很好玩。',
    max: 32,
  },

  // 匯出完整對話
  exportTitle: { text: '匯出完整對話', max: 6 },
  exportPick: { text: '你用哪一個？', max: 6 },
  exportChatgpt: { text: 'ChatGPT', max: 7 },
  exportClaude: { text: 'Claude', max: 6 },
  exportChatgptStep1: { text: '打開 ChatGPT，點左下角的名字，進「設定」', max: 24 },
  exportChatgptStep2: { text: '到「資料控管」，按「匯出資料」並確認', max: 20 },
  exportChatgptStep3: { text: '信寄到你的信箱後，下載那個 zip', max: 17 },
  exportClaudeStep1: { text: '打開 Claude，點左下角的名字，進「設定」', max: 23 },
  exportClaudeStep2: { text: '到「隱私」，按「匯出資料」', max: 14 },
  exportClaudeStep3: { text: '信寄到你的信箱後，下載那個 zip', max: 17 },
  exportWait: { text: '匯出通常要幾分鐘，偶爾要等上幾小時。', max: 18 },
  exportDrop: { text: '把 zip 拖進來，或點這裡選檔案', max: 17 },
  exportDropHint: { text: '也可以只放裡面的 conversations.json', max: 27 },
  exportReading: { text: '正在讀你的對話…', max: 8 },
  exportCounting: { text: '正在數你今年的對話…', max: 10 },
  exportDone: { text: '讀好了', max: 3 },
  exportSummary: { text: '{source}：{conversations} 段對話、{messages} 則你打的訊息', max: 46 },
  exportRange: { text: '{from}–{to}', max: 11 },
  exportAnother: { text: '換一個檔案', max: 5 },
  exportErrNotExport: { text: '這看起來不是 ChatGPT 或 Claude 匯出的檔案', max: 29 },
  exportErrTooLarge: { text: '檔案太大了，讀不動', max: 9 },
  exportErrNoMessages: { text: '這份資料裡沒有 2026 年的對話', max: 17 },
  exportErrUnreadable: { text: '讀不開這個檔案，換一個試試', max: 13 },
  exportUseMemory: { text: '還沒收到信？先用記憶版', max: 11 },

  // 記憶版：把 prompt 貼給你的 AI
  memoryTitle: { text: '讓它從記憶裡翻', max: 7 },
  memoryPick: { text: '你用哪一個？', max: 6 },
  memoryChatgpt: { text: 'ChatGPT', max: 7 },
  memoryClaude: { text: 'Claude', max: 6 },
  memoryGemini: { text: 'Gemini', max: 6 },
  memoryOther: { text: '其他', max: 2 },
  memoryOpen: { text: '打開 {ai}，開一段新對話', max: 16 },
  memoryOpenYours: { text: '打開你的 AI，開一段新對話', max: 14 },
  memoryPaste: { text: '貼上這段話，送出', max: 8 },
  memoryCopy: { text: '複製這段話', max: 5 },
  memoryShow: { text: '看看這段話', max: 5 },
  memoryWait: { text: '等它回一段 JSON，整段複製起來', max: 17 },
  memoryHintChatgpt: { text: '先到設定確認「參考聊天紀錄」有打開，它才翻得到過去的對話', max: 28 },
  memoryHintClaude: { text: '先到設定確認「記憶」或「搜尋過去對話」有打開', max: 23 },
  memoryHintGemini: { text: '先確認「過去的對話」有打開，它才記得你', max: 20 },
  memoryHintOther: { text: '它要記得你，或能翻到你們過去的對話', max: 17 },
  memoryDone: { text: '我拿到回覆了', max: 6 },

  // 記憶版的 prompt（貼給網頁版 AI）。欄位名稱與 packages/model/src/memory.ts 一致。
  memoryPromptIntro: {
    text: '請幫我做 Unwrapped（SITCON 的 2026 程式人年度回顧）的「記憶版」。請根據你對我的記憶，以及你看得到的我們過去的對話，回顧我和你的 2026 年。',
    max: 83,
  },
  memoryPromptRules: {
    text: '規則：\n1. 只寫你真的記得、或在過去對話裡看得到的事。不記得的欄位填 null，不要編造。\n2. 不要寫進任何密鑰、密碼、email、電話、地址，或其他人的名字；引用我說過的話時，把這些換成「▇▇」。\n3. 語氣像老朋友：可以吐槽，但要善意。全部用繁體中文。\n4. 只輸出一個 JSON 程式碼區塊，照下面的格式，不要加任何其他文字。',
    max: 190,
  },
  memoryPromptTemplate: {
    text: '{\n  "unwrapped": "unwrapped-memory-1",\n  "ai": "你的產品名稱，例如 ChatGPT 或 Claude",\n  "recall": "rich、some 或 thin：你對我記得多少",\n  "portrait": { "title": "你幫我取的稱號，12 字內", "line": "一句話說你眼中的我，60 字內" },\n  "topics": ["我最常找你做的事，最多 3 個，每個 16 字內"],\n  "peak": { "slot": "dawn、morning、noon、afternoon、evening 或 late-night 擇一", "comment": "你對這個時段的觀察，60 字內" },\n  "dumbest": { "question": "我問過你最蠢的一個問題，改寫成一句，60 字內", "comment": "你的吐槽，60 字內" },\n  "harshest": { "quote": "我罵你最兇的一句話，60 字內", "context": "當時在做什麼，40 字內", "comment": "你現在想回我的話，60 字內" },\n  "catchphrase": { "phrase": "我最常對你說的口頭禪，20 字內", "comment": "你的觀察，60 字內" },\n  "groupChat": { "name": "如果你和其他 AI 為我開一個群組，群組名稱，16 字內", "messages": [{ "from": "說話的 AI 名稱", "text": "它在群組裡說的話，60 字內" }] },\n  "persona": { "code": "四個字母：H 或 L（話多或話少）、D 或 A（給細節或講抽象）、M 或 F（語氣冷靜或帶情緒）、I 或 J（邊做邊改或先規劃）", "why": "一句理由，60 字內" },\n  "verdicts": ["讀完我這一年後你想對我說的話，3 句，每句 40 字內"],\n  "unasked": "一個你覺得我今年該問、卻還沒問過你的問題，60 字內"\n}',
    max: 960,
  },
  memoryPromptChat: {
    text: 'groupChat 的 messages 請寫 4 到 6 則，讓 ChatGPT、Claude、Gemini 這些 AI 在群組裡聊我。',
    max: 69,
  },

  // 記憶版：貼回它的回覆
  memoryPasteTitle: { text: '貼上它的回覆', max: 6 },
  memoryPasteLead: { text: '整段貼上就好，多複製到前後的字也沒關係。', max: 20 },
  memoryPastePlaceholder: { text: '{ "unwrapped": "unwrapped-memory-1", … }', max: 40 },
  memoryErrNotFound: { text: '找不到它的回覆，確認有複製到大括號 { } 裡的內容', max: 26 },
  memoryErrNotJson: { text: '這段回覆的格式壞了，請它「只輸出 JSON」再試一次', max: 26 },
  memoryErrEmpty: { text: '它好像什麼都不記得。開啟記憶功能後再試，或改用匯出', max: 26 },
  memoryDropped: { text: '有 {count} 個部分看起來不對，已經略過', max: 23 },
  memoryPreviewTitle: { text: '這是它寫的全部內容', max: 9 },
  memoryPreviewStories: { text: '可以拆成 {count} 個故事', max: 16 },
  memoryNext: { text: '下一步', max: 3 },
})
