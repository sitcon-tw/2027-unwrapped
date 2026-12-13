import { defineCopy } from '../src/define-copy'

/**
 * 網頁版 AI 的流程：讓 AI 從記憶裡翻，記憶版的 prompt 與貼回。整段都在瀏覽器裡處理（flow.browserOnly 會一直顯示在底部）。
 * `{name}` 是插值；`max` 是畫面上的字數預算。
 */
export const webaiCopy = defineCopy({
  // 記憶版：把 prompt 貼給你的 AI
  // 標題直接寫出要問的那句話：讀的是它對你的記憶，不是這台電腦（F3 是 agent 讀電腦）
  // 不帶 AI 名字：一行放得下，下方的選擇列已經寫了是哪一個
  memoryTitle: { text: '問問 AI：你記得我什麼？', max: 13 },
  // 也選了 coding agent 時才出現：說明為什麼要再貼一次
  memoryLead: { text: '剛剛的 agent 看不到網頁上的聊天，這段換你平常聊天的 AI', max: 32 },
  memoryPick: { text: '你用哪一個？', max: 6 },
  memoryChatgpt: { text: 'ChatGPT', max: 7 },
  memoryClaude: { text: 'Claude', max: 6 },
  memoryGemini: { text: 'Gemini', max: 6 },
  memoryOther: { text: '其他', max: 2 },
  memoryOpen: { text: '打開 {ai}，開一個新對話', max: 16 },
  memoryOpenYours: { text: '打開你的 AI，開一個新對話', max: 14 },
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
    text: '請幫我做「2026 年度 AI 記憶回顧（Unwrapped 記憶版）」。\n這份結果會直接貼進互動式年度回顧網頁，一頁一頁顯示你眼中的我。開始寫之前，請先翻一下你對我的記憶、自訂指令，以及你看得到的所有 2026 對話紀錄（不只寫程式，專案、課業、工作、生活煩惱、閒聊都算），寫一份只有根據我們的對話才寫得出來的回顧。',
    max: 190,
  },
  memoryPromptRules: {
    text: '【規則】\n1. 不要破梗：整則回覆只能有一個 ```json 程式碼區塊，前後一個字都不要加。不要打招呼、不要說「整理好了」、不要摘要內容，也不要補結語，讓我貼回網頁後再自己一頁一頁看。\n2. 只寫你真的記得的事：內容必須來自你記得的具體專案、工具、話題、習慣或互動。沒有線索的欄位就直接填 null，不要硬掰或猜測。\n3. 不要寫空泛模板：禁止「你很有好奇心」「你追求完美」「寫程式、問問題、聊生活」「深夜思考者」這種套誰都可以的句子。每一欄都要連到真實發生過的事。\n4. 9 個區塊各寫各的：同一個梗不要在好幾個欄位重複講，也不要在前面的 portrait 就把後面 blindspot.secretLine 或 closing.unasked 的重點先講完。\n5. 寫得像真人聊天：用平常跟台灣朋友傳訊息的語氣，短句、直白、少用比喻和成語。該開玩笑就拿具體事件開玩笑，不用刻意裝毒舌；談盲點、變化和結尾時直接講真話就好，不要說教，也不要寫新年祝福或雞湯金句。避開「這不是 X，而是 Y」「不只是 X，更是 Y」這類制式轉折句。\n6. 隱私與語言：不要出現任何密鑰、密碼、API key、email、電話、住址或別人的真實姓名；引用原話遇到就換成「▇▇」。全篇用自然的台灣繁體中文。',
    max: 700,
  },
  memoryPromptGuide: {
    text: '【欄位說明】\n- ai / recall：ai 填你的產品名稱（如 ChatGPT、Claude、Gemini）；recall 誠實填你對我的記憶量（rich＝記得很多細節、some＝記得一些主題、thin＝記得不多）。\n- portrait（第 1 頁・你記得的我）：\n  • title（14 字內）：從你真的記得的習慣或事件取一個短稱號，像朋友幫你取的外號。不要用「深夜探索者」「XX 建築師」「XX 縱火犯」這類空泛稱號。\n  • line（90 字內）：2–3 句直接講我跟你互動起來是什麼感覺、最明顯的反差是什麼。\n  • tags（3–4 個，每個 14 字內）：最常出現的技術、專案、話題或小習慣，寫具體名詞，不要寫空泛形容詞。\n- topics（第 2 頁・今年最常拿來找你的事，最多 3 個，依熱度排序）：\n  • name（18 字內）：具體事件或反覆回來的話題。❌「寫程式」「職涯規劃」→ ✅「同一個副業專案重寫了三次」「面試前一直改履歷」。\n  • share（1–100 整數）：這件事佔今年對話的大約比重（拉開差距）。\n  • detail（70 字內）：我每次為了這件事來找你都在卡什麼，或你印象最深的點。\n- ritual（第 3 頁・出沒時段與開場白）：\n  • slot：從 dawn / morning / noon / afternoon / evening / late-night 選我最常出現的時段。\n  • hourHint（20 字內，不確定填 null）：大概幾點，例如「大概半夜 1 點到 3 點」。\n  • scene（75 字內）：我在那個時段來找你時，通常在做什麼、處於什麼狀態。\n  • catchphrase（24 字內，不記得填 null）：我最常拿來開場的一句話或口頭禪（貼近真實習慣，不要編「你好請幫我」）。\n  • catchphraseNote（60 字內）：你每次看到這句話時心裡的想法。\n- moments（第 4 頁・印象最深的兩次，兩項皆可獨立填 null）：\n  • dumbest：我問過你最荒謬、最腦霧、或讓你愣住的一個問題（question 70 字內可整理成一句清楚的話；comment 75 字內寫你當時想吐槽什麼）。\n  • harshest：我對你最不耐煩、最崩潰、或直接嗆你的一次（quote 70 字內；context 45 字內寫當時發生什麼事；comment 75 字內寫你現在想回我的一句話）。\n- blindspot（第 5 頁・你看到的另一面）：\n  • surface（45 字內）：表面上我看起來在追求或在意什麼。\n  • underneath（45 字內）：但從對話裡看得出來，我其實真正擔心或在乎的是什麼。\n  • analysis（120 字內）：我今年反覆踩的坑或自己沒注意到的盲點——講具體、直接一點，但不要說教。\n  • secretLine（60 字內）：這句在網頁裡會先遮起來、等我點開才看到——寫一句平常不太會主動對我說，但其實很想提醒我的實話。\n- arc（第 6 頁・年初到年底的變化）：\n  • before（40 字內）：年初或早期對話裡，我問問題的方式或狀態。\n  • after（40 字內）：年底或最近對話裡，我變成什麼樣子。\n  • turningPoint（75 字內）：這一年你看到我最明顯的轉折或進步。\n  • applause（60 字內）：今年你覺得我做得最棒的一件具體的事。\n- groupChat（第 7 頁・AI 們的私密群組）：\n  • name（20 字內）：像真人會取的群組名，跟我的習慣有關。❌「AI 討論區」「XX 受害者協會」→ ✅「他今天又重寫了嗎」「半夜兩點的值班群」。\n  • messages（6–8 則，每則 text 90 字內）：包含你在內的 3–4 個 AI（如 ChatGPT、Claude、Gemini 等）在群組裡聊我。語氣像真的聊天室對話，互相補充我做過的具體事、接梗吐槽，不要輪流誇獎或寫成開會報告。\n- persona（第 8 頁・四軸人格側寫）：\n  • code：4 字母代碼——H(話多)/L(話少)、D(給細節)/A(講抽象)、M(語氣冷靜)/F(帶情緒)、I(邊做邊改)/J(先規劃)。\n  • axes：四軸的 score（0–100 整數：energy 0=L 100=H、detail 0=A 100=D、tone 0=M 100=F、process 0=I 100=J；分數方向須與 code 一致，憑記憶拉開差距，不要都填 50），每軸附一句 evidence（32 字內）寫記憶裡的例子。\n  • why（80 字內）：一句說明為什麼把我分在這一型。\n- verdicts（給結尾評語卡用）：3 句不同角度的年度總評，每句 40 字內，簡短好懂、適合印在分享卡上。\n- closing（第 9 頁・結尾與還沒問出口的問題）：\n  • letter（120 字內）：最後寫給我的幾句話——不用再虧我，也不用寫新年祝福，像年底跟朋友聊天那樣講幾句真心話就好。\n  • unasked（75 字內）：一個你覺得我今年一直繞開、還沒問出口的問題。',
    max: 2400,
  },
  memoryPromptTemplate: {
    text: '{\n  "unwrapped": "unwrapped-memory-2",\n  "ai": "你的產品名稱",\n  "recall": "rich | some | thin",\n  "portrait": {\n    "title": "年度稱號（14 字內）",\n    "line": "對我的印象（90 字內）",\n    "tags": ["關鍵字 1", "關鍵字 2", "關鍵字 3"]\n  },\n  "topics": [\n    {\n      "name": "最常聊的具體話題（18 字內）",\n      "share": 45,\n      "detail": "每次都在卡什麼或你的觀察（70 字內）"\n    }\n  ],\n  "ritual": {\n    "slot": "dawn | morning | noon | afternoon | evening | late-night",\n    "hourHint": "大概時間（20 字內，不確定填 null）",\n    "scene": "那個時段通常在做什麼（75 字內）",\n    "catchphrase": "最常說的開場白或口頭禪（24 字內，不記得填 null）",\n    "catchphraseNote": "你看到這句話心裡的想法（60 字內，無則填 null）"\n  },\n  "moments": {\n    "dumbest": {\n      "question": "最荒謬或讓你愣住的一題（70 字內）",\n      "comment": "你當時想吐槽什麼（75 字內）"\n    },\n    "harshest": {\n      "quote": "最不耐煩或嗆你的一句（70 字內）",\n      "context": "當時發生什麼事（45 字內）",\n      "comment": "現在想回我的一句話（75 字內）"\n    }\n  },\n  "blindspot": {\n    "surface": "表面上看起來在意的（45 字內）",\n    "underneath": "對話裡看得出來真正擔心的（45 字內）",\n    "analysis": "反覆踩的坑或沒注意到的盲點（120 字內）",\n    "secretLine": "平常不太會主動說的實話（60 字內）"\n  },\n  "arc": {\n    "before": "年初或早期的樣子（40 字內）",\n    "after": "年底或最近的樣子（40 字內）",\n    "turningPoint": "今年最明顯的轉折或進步（75 字內）",\n    "applause": "今年做得最棒的一件事（60 字內）"\n  },\n  "groupChat": {\n    "name": "有梗的群組名稱（20 字內）",\n    "messages": [\n      { "from": "AI 名稱", "text": "帶具體事件的聊天內容（90 字內）" }\n    ]\n  },\n  "persona": {\n    "code": "四字母代碼（如 HDMI）",\n    "axes": {\n      "energy": { "score": 72, "evidence": "話多或話少的例子（32 字內）" },\n      "detail": { "score": 80, "evidence": "給細節或講抽象的例子（32 字內）" },\n      "tone": { "score": 65, "evidence": "冷靜或帶情緒的例子（32 字內）" },\n      "process": { "score": 30, "evidence": "邊做邊改或先規劃的例子（32 字內）" }\n    },\n    "why": "一句說明歸類理由（80 字內）"\n  },\n  "verdicts": ["年度評語 1（40 字內）", "年度評語 2（40 字內）", "年度評語 3（40 字內）"],\n  "closing": {\n    "letter": "最後想對我說的話（120 字內）",\n    "unasked": "今年還沒問出口的問題（75 字內）"\n  }\n}',
    max: 1900,
  },

  // 記憶版：貼回它的回覆
  memoryPasteTitle: { text: '貼上它的回覆', max: 6 },
  memoryPastePlaceholder: {
    text: '{ "unwrapped": "unwrapped-memory-2", … }',
    max: 42,
  },
  memoryErrNotFound: { text: '找不到它的回覆，確認有複製到大括號 { } 裡的內容', max: 26 },
  memoryErrNotJson: { text: '這段回覆的格式壞了，請它「只輸出 JSON」再試一次', max: 26 },
  memoryErrEmpty: { text: '它好像什麼都不記得。開啟記憶功能後再試一次', max: 26 },
  memoryDropped: { text: '有 {count} 個區塊格式不對，先略過了', max: 23 },
  memoryPreviewTitle: { text: '這是它寫的全部內容', max: 9 },
  memoryPreviewStories: { text: '共有 {count} 頁故事', max: 16 },
  memoryNext: { text: '下一步', max: 3 },
})
