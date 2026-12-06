import { defineCopy } from '../src/define-copy'

/**
 * 第二幕「你與你的 Agent 們」（CONNECT，Cosmic Lavender）。畫面見 docs/design/storyboard.md §A2。
 * 16 型 Agent 人格的暱稱與一句話也放這裡；B 卡、問卷結果頁共用。
 */
export const act2Copy = defineCopy({
  // 換幕卡
  actKeyword: { text: 'CONNECT', max: 7 },
  actName: { text: '你與你的 Agent 們', max: 14 },
  actSubtitle: { text: '那些把工作丟給它、又忍不住唸它的日子', max: 22 },

  // 沒有 agent 時的單頁
  soloTitle: { text: '今年你幾乎都靠自己手寫，超硬派！', max: 18 },

  // 2.1 你的 Agent 陣容
  lineupLabel: { text: '今年陪你寫 code 的 Agent 陣容', max: 24 },
  lineupSessionsUnit: { text: '次對話（session）', max: 14 },
  lineupModelsLabel: { text: '最常叫的模型', max: 10 },
  lineupWordsUnit: { text: '字是你親手敲的', max: 10 },
  lineupRange: { text: '統計期間 {from}–{to}', max: 18 },
  lineup42: { text: '第 42 則訊息：{month}/{day} {time}', max: 29 },
  lineupAnnounce: { text: '{agents}，共 {sessions} 次對話', max: 49 },
  // 一頁 A4 以 LINEUP_PAGE_CHARS（web 端常數，500 字）計
  lineupPages: { text: '大約 {pages} 頁 A4', max: 19 },
  lineupDid: { text: '它們幫你{things}', max: 18 },
  lineupThingsJoin: { text: '、', max: 1 },

  // 2.2 你最常對 Agent 生氣的理由（理由代碼 → copy key 見 data/anger-copy.json，定義見 data/rubrics/anger.md）
  angerLabel: { text: '你最常對 Agent 崩潰的瞬間', max: 16 },
  angerQuote: { text: '「{reason}」', max: 14 },
  pctAngerUnit: { text: '的生氣都是因為這個', max: 12 },
  angerUnchanged: { text: '我沒叫你改那個', max: 8 },
  angerMisread: { text: '你沒看懂我的意思', max: 10 },
  angerBrokeAgain: { text: '怎麼又壞了', max: 6 },
  angerSameMistake: { text: '又犯一樣的錯', max: 8 },
  angerMadeUp: { text: '這 API 根本不存在吧', max: 14 },
  angerIgnoredRules: { text: '我剛剛說過了', max: 8 },
  angerLazy: { text: '不要偷懶省略啊', max: 8 },
  angerTooWordy: { text: '講重點就好', max: 6 },
  angerContradict: { text: '你剛剛不是這樣說的', max: 10 },
  angerJustDoIt: { text: '不要問了直接改', max: 8 },
  angerTooSlow: { text: '跑太慢了吧', max: 6 },
  angerPeak: { text: '{from}–{to} 點最容易火大，是白天的 {ratio} 倍', max: 34 },
  angerLoop: { text: '最長鬼打牆：來回卡了 {rounds} 輪', max: 22 },
  angerLoopAt: { text: '{month}/{day} {time}，你和它鬼打牆了 {rounds} 輪', max: 43 },
  angerYouSaid: { text: '歷史紀錄顯示你真的講過：', max: 14 },
  angerSaidQuote: { text: '「{text}」', max: 16 },
  angerWarmth: { text: '但你還是很有禮貌，說了 {thanks} 次謝謝', max: 26 },
  angerWarmthSwear: { text: '雖然罵了 {swears} 次髒話，也說了 {thanks} 次謝謝', max: 38 },

  // 2.3 你和 Agent 們怎麼合作
  collabLabel: { text: '你都怎麼跟 Agent 合作？', max: 16 },
  collabTypeSuffix: { text: '{type}型', max: 8 },
  collabOutsource: { text: '外包', max: 4 },
  collabOutsourceLine: { text: '交代完就放生，等它交差', max: 14 },
  collabSupervise: { text: '監工', max: 4 },
  collabSuperviseLine: { text: '每改一行都要盯著看', max: 12 },
  collabPair: { text: '結對', max: 4 },
  collabPairLine: { text: '有來有往，像真隊友一起寫', max: 14 },
  collabApprentice: { text: '學徒', max: 4 },
  collabApprenticeLine: { text: '邊做邊追問這段為什麼這樣寫', max: 16 },
  collabFirefight: { text: '救火', max: 4 },
  collabFirefightLine: { text: '報錯炸開了才急忙叫它來', max: 14 },
  collabPlan: { text: '規劃', max: 4 },
  collabPlanLine: { text: '先講好規格再動手，超有條理', max: 16 },
  collabRubberDuck: { text: '橡皮鴨', max: 4 },
  collabRubberDuckLine: { text: '打著打著，自己就想通了', max: 14 },
  collabAnnounce: { text: '{pct}% 的對話是{type}型', max: 25 },
  collabExample: { text: '最經典的一次：{month}/{day} {time}', max: 32 },
  collabExampleStats: { text: '{duration}・{messages} 則訊息・中途打斷 {interrupts} 次', max: 48 },
  collabExampleCalm: { text: '{duration}・{messages} 則訊息', max: 29 },
  durationHours: { text: '{hours} 小時 {minutes} 分', max: 26 },
  durationMinutes: { text: '{minutes} 分鐘', max: 16 },

  // 2.4 金鑰安全檢查（收據風）
  leakLabel: { text: '你的金鑰還安全嗎？', max: 14 },
  leakTotalUnit: { text: '把疑似金鑰曾讓 Agent 看過', max: 18 },
  leakPasted: { text: '你親手貼進去的', max: 10 },
  leakRead: { text: '它自己翻檔案看到的', max: 12 },
  leakShell: { text: '在終端機紀錄裡', max: 12 },
  leakLevelHarmless: { text: '大致安全', max: 8 },
  leakLevelCareful: { text: '留意一下', max: 8 },
  leakLevelDanger: { text: '有點危險', max: 8 },
  leakLevelRotate: { text: '建議馬上換掉', max: 10 },
  leakExampleOnly: { text: '都是範例金鑰，沒事！', max: 14 },
  leakZero: { text: '一把都沒外洩，超穩！', max: 14 },
  leakRotateLink: { text: '怎麼撤銷與重發金鑰', max: 12 },
  leakWorst: { text: '最要注意的一把：{type}（{month} 月，{source}）', max: 40 },
  leakAnnounce: { text: '{total} 把疑似金鑰：{pasted} 把你貼的，{read} 把它翻到的', max: 42 },

  // 2.5 你的 Agent 人格（首字 H/L/D/A/M/F/I/J 會自動上色對應四字代碼）
  personaLabel: { text: '你的 Agent 對話人格', max: 16 },
  axisHyper: { text: 'H 話超多', max: 10 },
  axisLurker: { text: 'L 省話王', max: 10 },
  axisDetailed: { text: 'D 給足細節', max: 10 },
  axisAbstract: { text: 'A 講大方向', max: 10 },
  axisMechanical: { text: 'M 直接下指令', max: 12 },
  axisFeeling: { text: 'F 像在聊天', max: 10 },
  axisIterative: { text: 'I 邊做邊改', max: 10 },
  axisJudging: { text: 'J 先規劃再做', max: 12 },
  personaVsQuiz: { text: '測驗你選 {quizCode}，實際紀錄是 {code}', max: 30 },
  personaSame: { text: '測驗跟實際紀錄四個字母全中！', max: 18 },
  personaMbti: { text: '真人 MBTI：{mbti}', max: 14 },
  evidenceEnergy: { text: '每則平均 {chars} 字，每次對話 {messages} 則', max: 42 },
  evidenceDetail: { text: '{pct}% 的訊息會附 code、路徑或錯誤訊息', max: 30 },
  evidenceTone: { text: '{pct}% 的訊息有謝謝、哈哈或驚嘆號', max: 26 },
  evidenceProcess: {
    text: '中途打斷比例 {interrupt}%，{plan}% 會先開 plan mode',
    max: 54,
  },

  typeHDMIName: { text: '4K 直播主', max: 8 },
  typeHDMILine: { text: '細節超清楚，邊寫邊即時連線調整', max: 18 },
  typeHDMJName: { text: '行動規格書', max: 8 },
  typeHDMJLine: { text: '開工前先把 RFC 寫好寫滿', max: 16 },
  typeHDFIName: { text: '實況解說員', max: 8 },
  typeHDFILine: { text: '每一步都配旁白，超有臨場感', max: 16 },
  typeHDFJName: { text: '熱血 PM', max: 8 },
  typeHDFJLine: { text: '規格給得齊，加油打氣也沒少', max: 16 },
  typeHAMIName: { text: '點子發射器', max: 8 },
  typeHAMILine: { text: '靈感一個接一個丟，邊丟邊改', max: 16 },
  typeHAMJName: { text: '總架構師', max: 8 },
  typeHAMJLine: { text: '先畫好大藍圖，細節放給它施工', max: 18 },
  typeHAFIName: { text: 'Vibe Coder', max: 12 },
  typeHAFILine: { text: '「欸你就照這個感覺幫我做做看」', max: 18 },
  typeHAFJName: { text: '願景推手', max: 8 },
  typeHAFJLine: { text: '目標講得超完整，實作全交給它', max: 18 },
  typeLDMIName: { text: '人形 grep', max: 8 },
  typeLDMILine: { text: '一行指令、一個路徑、精準俐落', max: 16 },
  typeLDMJName: { text: '人形編譯器', max: 8 },
  typeLDMJLine: { text: '輸入精準到不行，絕不廢話', max: 16 },
  typeLDFIName: { text: '深夜救火隊', max: 8 },
  typeLDFILine: { text: '字不多，但每句都看得出很急', max: 16 },
  typeLDFJName: { text: '溫柔 Reviewer', max: 14 },
  typeLDFJLine: { text: '字少、點準、改完還會說謝謝', max: 16 },
  typeLAMIName: { text: 'git push -f', max: 12 },
  typeLAMILine: { text: '丟一句話，然後直接衝了', max: 14 },
  typeLAMJName: { text: '排程大師', max: 8 },
  typeLAMJLine: { text: '交代一句就放手，時間到來驗收', max: 18 },
  typeLAFIName: { text: '即興玩家', max: 8 },
  typeLAFILine: { text: '短短幾句，靠直覺一路改到好', max: 16 },
  typeLAFJName: { text: '許願池常客', max: 8 },
  typeLAFJLine: { text: '一次許好願，坐等它變出來', max: 16 },

  // 2.6 你的宇宙雙胞胎（同意與上傳說明在 optin.ts）
  twinLabel: { text: '你的宇宙雙胞胎', max: 10 },
  twinFrom: { text: '同樣在{city}寫 code', max: 20 },
  twinGift: { text: '他最常用的指令，送你試試', max: 14 },
})

/**
 * 2.1「它們幫你…」：key 是 packages/codec/dict/tools.json 的 `key`，{count} 已格式化。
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
  'web-search': { text: '幫你查了 {count} 次資料', max: 20 },
  task: { text: '派出 {count} 個小幫手', max: 15 },
  todo: { text: '列了 {count} 次待辦', max: 14 },
})
