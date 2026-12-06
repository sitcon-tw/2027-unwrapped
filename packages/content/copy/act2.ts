import { defineCopy } from '../src/define-copy'

/**
 * 第二幕「你與你的 Agent 們」（CONNECT，Cosmic Lavender）。畫面見 docs/design/storyboard.md §A2。
 * 16 型 Agent 人格的暱稱與一句話也放這裡；B 卡、問卷結果頁共用。
 */
export const act2Copy = defineCopy({
  // 換幕卡
  actKeyword: { text: 'CONNECT', max: 7 },
  actName: { text: '你與你的 Agent 們', max: 12 },

  // 沒有 agent 時的單頁
  soloTitle: { text: '今年你幾乎都自己來', max: 9 },

  // 2.1 你的 Agent 陣容
  lineupLabel: { text: '你的 Agent 陣容', max: 11 },
  lineupSessionsUnit: { text: '個 session', max: 9 },
  lineupWordsUnit: { text: '字是你打的', max: 5 },
  lineupRange: { text: '資料期間 {from}–{to}', max: 16 },
  lineup42: { text: '第 42 則訊息：{month}/{day} {time}', max: 29 },
  lineupAnnounce: { text: '{agents}，共 {sessions} 個 session', max: 49 },
  // 一頁 A4 以 LINEUP_PAGE_CHARS（web 端常數，500 字）計
  lineupPages: { text: '大約 {pages} 頁 A4', max: 19 },
  lineupDid: { text: '它們替你{things}', max: 16 },
  lineupThingsJoin: { text: '、', max: 1 },

  // 2.2 你最常對 Agent 生氣的理由（理由代碼 → copy key 見 data/anger-copy.json，定義見 data/rubrics/anger.md）
  angerLabel: { text: '你最常說的不滿', max: 7 },
  angerQuote: { text: '「{reason}」', max: 11 },
  angerUnchanged: { text: '我沒叫你改那個', max: 7 },
  angerMisread: { text: '你沒看懂我的意思', max: 8 },
  angerBrokeAgain: { text: '又壞了', max: 3 },
  angerSameMistake: { text: '又犯一樣的錯', max: 6 },
  angerMadeUp: { text: '這不存在吧', max: 5 },
  angerIgnoredRules: { text: '我說過了', max: 4 },
  angerLazy: { text: '不要偷懶', max: 4 },
  angerTooWordy: { text: '講重點', max: 3 },
  angerContradict: { text: '你剛剛不是這樣說的', max: 9 },
  angerJustDoIt: { text: '不要問，直接做', max: 7 },
  angerTooSlow: { text: '太慢了', max: 3 },
  angerPeak: { text: '{from} 到 {to} 點，機率是白天的 {ratio} 倍', max: 32 },
  angerLoop: { text: '最長鬼打牆：連續 {rounds} 輪', max: 19 },
  angerLoopAt: { text: '{month}/{day} {time}，你和它鬼打牆了 {rounds} 輪', max: 43 },
  angerYouSaid: { text: '你真的說過：', max: 6 },
  angerSaidQuote: { text: '「{text}」', max: 12 },
  angerWarmth: { text: '但你也說了 {thanks} 次謝謝', max: 22 },
  angerWarmthSwear: { text: '罵了 {swears} 次髒話，也說了 {thanks} 次謝謝', max: 36 },

  // 2.3 你和 Agent 們怎麼合作
  collabLabel: { text: '你和 Agent 們怎麼合作', max: 14 },
  collabTypeSuffix: { text: '{type}型', max: 7 },
  collabOutsource: { text: '外包', max: 2 },
  collabOutsourceLine: { text: '交代完就走', max: 5 },
  collabSupervise: { text: '監工', max: 2 },
  collabSuperviseLine: { text: '每一步都盯著', max: 6 },
  collabPair: { text: '結對', max: 2 },
  collabPairLine: { text: '一來一往一起寫', max: 7 },
  collabApprentice: { text: '學徒', max: 2 },
  collabApprenticeLine: { text: '邊做邊問為什麼', max: 7 },
  collabFirefight: { text: '救火', max: 2 },
  collabFirefightLine: { text: '出事了才找它', max: 6 },
  collabPlan: { text: '規劃', max: 2 },
  collabPlanLine: { text: '先討論，再動手', max: 7 },
  collabRubberDuck: { text: '橡皮鴨', max: 3 },
  collabRubberDuckLine: { text: '講著講著自己就懂了', max: 9 },
  collabAnnounce: { text: '{pct}% 的 session 是{type}型', max: 25 },
  collabExample: { text: '最典型的一次：{month}/{day} {time}', max: 31 },
  collabExampleStats: { text: '{duration}・{messages} 則訊息・打斷它 {interrupts} 次', max: 48 },
  collabExampleCalm: { text: '{duration}・{messages} 則訊息', max: 29 },
  durationHours: { text: '{hours} 小時 {minutes} 分', max: 26 },
  durationMinutes: { text: '{minutes} 分鐘', max: 16 },

  // 2.4 Mostly Harmless?
  leakLabel: { text: 'Mostly Harmless?', max: 16 },
  leakTotalUnit: { text: '把疑似密鑰讓 agent 看過', max: 15 },
  leakPasted: { text: '你親手貼的', max: 5 },
  leakRead: { text: '它自己翻到的', max: 6 },
  leakShell: { text: '在 shell 裡', max: 10 },
  leakLevelHarmless: { text: 'Mostly Harmless', max: 15 },
  leakLevelCareful: { text: '留意一下', max: 4 },
  leakLevelDanger: { text: '危險', max: 2 },
  leakLevelRotate: { text: '立刻輪換', max: 4 },
  leakExampleOnly: { text: '安全，但我們看見了你的努力', max: 13 },
  leakZero: { text: '一把都沒有', max: 5 },
  leakRotateLink: { text: '怎麼輪換金鑰', max: 6 },
  leakWorst: { text: '最危險的一把：{type}，{month} 月，{source}', max: 36 },
  leakAnnounce: { text: '{total} 把疑似密鑰：{pasted} 把你貼的，{read} 把它翻到的', max: 40 },

  // 2.5 你的 Agent 人格
  personaLabel: { text: '你和 Agent 們說話的方式', max: 15 },
  axisHyper: { text: 'Hyper-chatty', max: 12 },
  axisLurker: { text: 'Lurker', max: 6 },
  axisDetailed: { text: 'Detailed', max: 8 },
  axisAbstract: { text: 'Abstract', max: 8 },
  axisMechanical: { text: 'Mechanical', max: 10 },
  axisFeeling: { text: 'Feeling', max: 7 },
  axisIterative: { text: 'Iterative', max: 9 },
  axisJudging: { text: 'Judging', max: 7 },
  personaVsQuiz: { text: '你以為是 {quizCode}，資料說是 {code}', max: 27 },
  personaSame: { text: '四個字母全對', max: 6 },
  personaMbti: { text: '真人是 {mbti}', max: 10 },
  evidenceEnergy: { text: '每則平均 {chars} 字，每個 session {messages} 則', max: 42 },
  evidenceDetail: { text: '{pct}% 的訊息帶 code、路徑或錯誤訊息', max: 28 },
  evidenceTone: { text: '{pct}% 的訊息有謝謝、哈哈或驚嘆號', max: 24 },
  evidenceProcess: {
    text: '打斷它的比例 {interrupt}%，{plan}% 的 session 先開 plan mode',
    max: 54,
  },

  typeHDMIName: { text: '高畫質傳輸線', max: 6 },
  typeHDMILine: { text: '需求用 4K 畫質一路串流給 agent', max: 20 },
  typeHDMJName: { text: '規格書', max: 3 },
  typeHDMJLine: { text: '開工前先寫好 RFC', max: 10 },
  typeHDFIName: { text: '實況主', max: 3 },
  typeHDFILine: { text: '每一步都配旁白', max: 7 },
  typeHDFJName: { text: '熱血 PM', max: 5 },
  typeHDFJLine: { text: '規格和加油打氣一起給', max: 10 },
  typeHAMIName: { text: '腦力激盪機', max: 5 },
  typeHAMILine: { text: '點子一個接一個丟，邊丟邊改', max: 13 },
  typeHAMJName: { text: '架構師', max: 3 },
  typeHAMJLine: { text: '先畫藍圖，再讓 agent 施工', max: 16 },
  typeHAFIName: { text: 'Vibe Coder', max: 10 },
  typeHAFILine: { text: '「欸你就照感覺做做看」', max: 11 },
  typeHAFJName: { text: '夢想家', max: 3 },
  typeHAFJLine: { text: '願景講得很完整，細節交給 agent', max: 18 },
  typeLDMIName: { text: 'grep', max: 4 },
  typeLDMILine: { text: '一行指令、一個路徑、一次一件事', max: 15 },
  typeLDMJName: { text: '編譯器', max: 3 },
  typeLDMJLine: { text: '輸入精準，輸出就精準', max: 10 },
  typeLDFIName: { text: '深夜 hotfix', max: 9 },
  typeLDFILine: { text: '話不多，但每句都很急', max: 10 },
  typeLDFJName: { text: '細心的 reviewer', max: 12 },
  typeLDFJLine: { text: '字少、點準、會說謝謝', max: 10 },
  typeLAMIName: { text: 'git push -f', max: 11 },
  typeLAMILine: { text: '一句話，然後直接衝', max: 9 },
  typeLAMJName: { text: 'cron job', max: 8 },
  typeLAMJLine: { text: '交代一句，然後準時出現', max: 11 },
  typeLAFIName: { text: '即興演奏家', max: 5 },
  typeLAFILine: { text: '短短幾句，靠感覺一路改', max: 11 },
  typeLAFJName: { text: '許願池', max: 3 },
  typeLAFJLine: { text: '一次許好願，然後等它實現', max: 12 },

  // 2.6 你的宇宙雙胞胎（同意與上傳說明在 optin.ts）
  twinLabel: { text: '你的宇宙雙胞胎', max: 7 },
  twinFrom: { text: '在{city}', max: 9 },
  twinGift: { text: '送你一個指令', max: 6 },
})

/**
 * 2.1「它們替你…」：key 是 packages/codec/dict/tools.json 的 `key`，{count} 已格式化。
 * 不在表裡的工具不列。
 */
export const toolVerbs = defineCopy({
  bash: { text: '跑了 {count} 次指令', max: 14 },
  read: { text: '讀了 {count} 次檔案', max: 14 },
  edit: { text: '改了 {count} 次 code', max: 16 },
  write: { text: '寫了 {count} 個新檔案', max: 15 },
  'apply-patch': { text: '上了 {count} 次 patch', max: 17 },
  glob: { text: '翻了 {count} 次目錄', max: 14 },
  grep: { text: '搜了 {count} 次 code', max: 16 },
  'web-fetch': { text: '上網讀了 {count} 個網頁', max: 16 },
  'web-search': { text: '幫你 Google 了 {count} 次', max: 20 },
  task: { text: '派出 {count} 個小幫手', max: 15 },
  todo: { text: '列了 {count} 次待辦', max: 14 },
})
