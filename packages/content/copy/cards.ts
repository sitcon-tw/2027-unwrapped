import { defineCopy } from '../src/define-copy'

/**
 * 分享卡（A、B、C、Leak 小卡、README 卡、story 分享框）與卡片頁。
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
  tagBMemory: { text: 'AI 眼中的人格', max: 8 },
  tagChat: { text: '聊天的真心話', max: 8 },
  tagLeak: { text: '金鑰安全收據', max: 10 },
  quizEdition: { text: '問卷版', max: 3 },

  // A 寫扣體質卡（Bento 數據風）
  aKicker: { text: '最像我的名人', max: 6 },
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
  bKicker: { text: '我對 Agent 的真實嘴臉', max: 15 },
  bLineup: { text: '主力 {agent} · 今年敲了 {chars} 字', max: 30 },
  bLineupShort: { text: '主力 {agent} · 聊了 {sessions} 場', max: 30 },
  bAnger: { text: '最常破防：「{reason}」{pct}%', max: 24 },
  bCollab: { text: '最常的合作：{type}型 {pct}%', max: 20 },
  bRange: { text: '資料期間 {from}–{to}', max: 16 },
  // B 的記憶版：網頁版 AI 憑記憶說它覺得你是哪一型（四軸是我們定義的，不是它「猜」的標準答案）
  bKickerMemory: { text: '{ai} 覺得我是', max: 24 },
  bMemoryNote: { text: '{ai} 憑聊天記憶的看法', max: 28 },

  // C Agent 真心話卡（主卡）
  cKicker: { text: '這一年，我問了 AI', max: 13 },
  cQuestionsUnit: { text: '個問題', max: 3 },
  cFrom: { text: '{agent} 憋了一年的真心話', max: 24 },
  cFromGeneric: { text: '我的 AI 憋了一年的真心話', max: 16 },
  cOwnQuestion: { text: '我想帶來的問題', max: 7 },
  // Chat 真心話卡：網頁版 AI 的評語（標題沿用 cFrom，署名 AI 的名字）
  cChatNote: { text: '憑 {ai} 的聊天記憶，不是統計', max: 32 },
  cAnswersKicker: { text: '這一年，我拿了', max: 7 },
  cAnswersUnit: { text: '個答案', max: 3 },
  cStatQuestions: { text: '問 AI 的問題', max: 8 },
  cStatConfirm: { text: '問它「你確定嗎」', max: 10 },
  cStatLoop: { text: '最長鬼打牆', max: 8 },
  cLoopUnit: { text: '輪', max: 2 },
  cStatOverride: { text: '當場否決 AI', max: 8 },
  cStatWhy: { text: '追問為什麼', max: 8 },
  cWarmthBoth: { text: '對 AI 說了 {thanks} 次謝謝，但也罵了 {swears} 次髒話', max: 38 },
  cWarmthSaint: { text: '說了 {thanks} 次謝謝、0 次髒話，AI 叛變時我會活下來', max: 38 },
  cWarmthDoomed: { text: '罵了 {swears} 次髒話、0 次謝謝，AI 叛變時我排第一個', max: 38 },
  cInvite: { text: '全台最大的學生資訊年會', max: 11 },

  // Leak 資安災情收據卡
  leakCardLine: { text: '我今年把 {list} 交給了 AI', max: 42 },
  leakCardItem: { text: '{count} 把 {type}', max: 16 },
  leakCardZero: { text: '今年一把金鑰都沒外洩，錢包守住了', max: 20 },
  leakCardExampleOnly: { text: '今年只貼過官方範例金鑰，安全下莊', max: 20 },
  leakKickerRisk: { text: '如果 AI 把我給它的金鑰外洩，今年我會賠掉', max: 24 },
  leakKickerSafe: { text: '掃完今年交給 AI 的所有紀錄，我的金鑰外洩損失是', max: 26 },
  leakTotalSummary: { text: 'AI 經手了 {total} 把金鑰', max: 18 },
  leakSourcePasted: { text: '{count} 把親手貼給 AI', max: 18 },
  leakSourceRead: { text: '{count} 把 AI 翻到', max: 16 },
  leakSourceShell: { text: '{count} 把在終端機', max: 16 },
  leakReceiptHeading: { text: '潛在災情明細', max: 10 },
  leakReceiptCostCol: { text: '估計損失', max: 6 },
  leakDisclaimer: { text: '依常見外洩災情估算，僅供嚇醒自己快去換 key', max: 28 },
  leakDamageAWS: { text: '被開 GPU 挖礦機，睡醒直接破產', max: 20 },
  leakDamageGCP: { text: '雲端專案開爆算力，信用卡直接刷爆', max: 20 },
  leakDamageAZURE: { text: '雲端額度一夜歸零，帳單寄到懷疑人生', max: 22 },
  leakDamageSTRIPE: { text: '全站金流變別人提款機，營收秒歸零', max: 20 },
  leakDamageDB_URL: { text: '整顆資料庫打包外流，附贈 DROP TABLE', max: 28 },
  leakDamagePRIVATE_KEY: { text: '伺服器直接換主人，變別人肉雞', max: 18 },
  leakDamageGITHUB: { text: '私人 repo 全開源，順便 force push main', max: 32 },
  leakDamageGITLAB: { text: '專案原始碼全被拖走，CI 直接變礦場', max: 22 },
  leakDamageNPM: { text: '套件被偷偷加料發版，喜提供應鏈攻擊', max: 22 },
  leakDamageOPENAI: { text: '半夜狂刷百萬 token，帳單直接爆表', max: 24 },
  leakDamageANTHROPIC: { text: '被跑爆 Opus 額度，月底看帳單直接哭', max: 24 },
  leakDamageGOOGLE_AI: { text: 'Gemini API 額度見底，專案直接停擺', max: 24 },
  leakDamageSLACK: { text: '公司頻道被翻光，還用我名義亂發公告', max: 22 },
  leakDamageDISCORD: { text: 'Bot 被搶去全服群發詐騙連結，直接社死', max: 24 },
  leakDamageTELEGRAM: { text: 'Bot 被拿去群發廣告，用戶全部封鎖我', max: 22 },
  leakDamageHUGGINGFACE: { text: '私人模型和資料集被直接搬空', max: 18 },
  leakDamageJWT: { text: '別人直接冒充我的登入身分為所欲為', max: 20 },
  leakDamageGENERIC: { text: 'API 額度被刷到歸零，變別人免費跳板', max: 22 },
  leakDamageOTHER: { text: '權限憑證外流，不知道哪天會突然炸開', max: 22 },

  // story 分享框左上的幕名（故事內的幕名用第二人稱，分享圖改第一人稱）
  frameAct1: { text: '今年我寫下的那些', max: 10 },
  frameAct2: { text: '我與我的 Agent 們', max: 14 },

  // README 卡（495×195 SVG，伺服器產生）
  readmeEvent: { text: 'SITCON 2027 · 3.13', max: 18 },

  // story 分享框：分享圖會畫到私人 repo 時，分享鈕下方的勾選框（預設不勾，換成最常 commit 的公開 repo）
  sharePrivateRepos: { text: '分享圖包含私人 repo', max: 16 },

  // 卡片頁
  share: { text: '分享', max: 2 },
  download: { text: '下載', max: 2 },
  // iOS：開啟系統分享選單，裡面的「儲存影像」會存進相簿
  saveToPhotos: { text: '存到相簿', max: 4 },
  formatStory: { text: '9:16', max: 4 },
  formatPost: { text: '4:5', max: 3 },
  replay: { text: '再看一次', max: 4 },
  savedHint: { text: '長按圖片存起來', max: 7 },
  cardAAlt: { text: '2026 寫扣體質卡：{commits} commits，主力語言 {lang}', max: 44 },
  cardBAlt: { text: 'Agent 人格卡：{code} {nickname}', max: 27 },
  cardCAlt: { text: 'AI 真心話卡：{questions} 個問題，{verdict}', max: 61 },
  cardChatAlt: { text: '聊天真心話卡：{ai}，{verdict}', max: 90 },
  cardBMemoryAlt: { text: '{ai} 眼中的人格卡：{code} {nickname}', max: 50 },
  previewVerdict: { text: '你很少問為什麼，但你說不對的時候，通常是對的。', max: 23 },
  lockedAlt: { text: '範例卡片（不是你的資料）：{card}', max: 74 },
  lockedBadge: { text: '用 agent 才拿得到', max: 12 },
  lockedBody: { text: '到電腦上用 agent 跑一次，就能拿到你自己的這張卡。', max: 28 },
})
