import { defineCopy } from '../src/define-copy'

/**
 * 進入流程：首頁、勾選模組、prompt、貼上字串、「這是你交出的全部資料」、GitHub 回呼、/settings。
 * 畫面與元素理由見 docs/design/storyboard.md §F。
 * `{name}` 是插值；`max` 是畫面上的字數預算（插值以 docs/design/copy-review.md 的寬度上限估算）。
 */
export const flowCopy = defineCopy({
  // F1 首頁
  homeTitle: { text: 'Unwrapped', max: 9 },
  homeSubtitle: { text: '這一年，你寫下了什麼', max: 15 },
  homeStart: { text: '拆開我的 2026', max: 9 },
  homeDuration: { text: '約 3 分鐘', max: 6 },
  homePrivacy: { text: '隱私權聲明', max: 11 },
  // 背景音樂的 Uppbeat 授權標示（credit 信：A Fresh Beginning / Torus），首頁連結開 sheet
  homeMusicCredit: { text: '音樂：Torus〈A Fresh Beginning〉', max: 27 },
  musicTitle: { text: '背景音樂', max: 4 },
  musicTrack: { text: 'Torus〈A Fresh Beginning〉，來自 Uppbeat', max: 36 },
  homeMusicCreditLead: { text: 'Music from #Uppbeat (free for Creators!):', max: 41 },
  homeMusicLicense: { text: 'License code: XUB5N7IWGVNAH44J', max: 30 },

  // 首頁的三步驟說明條
  stepsLabel: { text: '步驟', max: 4 },
  step1: { text: '選你想拆的部分', max: 10 },
  step2: { text: '接上你的資料', max: 10 },
  step3: { text: '拆開你的 2026', max: 10 },

  // F2 選範圍：想拆開哪些部分（避開「紀錄」這類字眼）
  scopeTitle: { text: '想拆開哪一部分的 2026？', max: 14 },
  scopeGithub: { text: 'GitHub 上的 code', max: 14 },
  scopeGithubWhat: { text: '你今年的 commit、最常寫的語言、熬夜的時段', max: 24 },
  scopeLocal: { text: '電腦裡的 coding agent', max: 18 },
  scopeLocalWhat: { text: '你和 Claude Code、Codex 這些 agent 之間的一年', max: 35 },
  scopeWeb: { text: '網頁版的 AI 聊天', max: 12 },
  scopeWebWhat: { text: '你和 ChatGPT、Claude 聊了些什麼', max: 24 },
  scopeStart: { text: '開始', max: 4 },
  // F2–F4 的步驟指示：一個範圍一格
  stepScope: { text: '選範圍', max: 4 },
  stepGithub: { text: 'GitHub', max: 6 },
  stepLocal: { text: 'coding agent', max: 12 },
  stepWeb: { text: '網頁版 AI', max: 6 },

  // F2 GitHub 帳號（{count} 是 2026 年的貢獻數）
  githubTitle: { text: '你的 GitHub', max: 14 },
  githubOr: { text: '或', max: 1 },
  githubPublicLabel: { text: '只看公開的 commit', max: 12 },
  githubPublicReading: { text: '正在讀你公開 repo 的 commit…', max: 22 },
  githubPublicCount: { text: '{repos} 個公開 repo・{commits} 個 commit', max: 35 },
  githubPublicFailed: { text: '現在讀不到公開的 commit，可以先繼續', max: 21 },
  githubChecking: { text: '查詢中', max: 3 },
  githubNotFound: { text: '找不到這個帳號', max: 7 },
  githubInvalid: { text: 'GitHub 帳號只有英數字和 -', max: 17 },
  githubYear: { text: '2026 年的貢獻', max: 9 },
  githubNotYou: { text: '不是你？', max: 4 },
  githubUnavailable: { text: '現在查不到 GitHub 資料，可以先繼續', max: 21 },
  githubRepoScope: {
    text: 'GitHub 會請你授權私人 repo：要讀你今年的 commit，我們只讀不寫',
    max: 40,
  },

  // F3 調整要讀的資料（收合在 prompt 下方）
  moduleGit: { text: '你電腦裡的 commit', max: 12 },
  moduleGitReads: { text: '每次 commit 的時間、改了多少行、改了哪些類型的檔案', max: 29 },
  moduleAgent: { text: '和 AI agent 的對話', max: 14 },
  moduleAgentReads: { text: '你和 Claude Code、Codex 等 agent 的對話紀錄', max: 34 },
  moduleShell: { text: '終端機指令', max: 5 },
  moduleShellReads: { text: '你在 zsh、bash、fish 裡下過的指令紀錄', max: 25 },
  moduleSemantic: { text: '讓 agent 讀懂你的提問', max: 14 },
  moduleSemanticNeedsAgent: { text: '要有 agent 才能判讀', max: 13 },
  moduleSemanticReads: {
    text: '挑一些你問 agent 的話，遮掉敏感內容後交給你的 agent 判讀',
    max: 35,
  },
  moduleLeaks: { text: '金鑰小收據', max: 6 },
  githubLogin: { text: '用 GitHub 登入', max: 11 },
  emailLabel: { text: '其他 commit email', max: 15 },
  emailHint: { text: '公司或學校信箱', max: 7 },
  emailInvalid: { text: '這不像 email，不會寫進指令', max: 16 },
  emailAdd: { text: '再加一個', max: 4 },
  next: { text: '下一步', max: 3 },
  back: { text: '上一步', max: 3 },

  // F3 prompt 與步驟（{agent} 是下方 agent* 名稱，最長 14：GitHub Copilot）
  promptTitle: { text: '貼給你的 agent', max: 10 },
  promptPick: { text: '你用哪個 agent？', max: 11 },
  optionsToggle: { text: '調整要讀的資料', max: 7 },
  agentClaudeCode: { text: 'Claude Code', max: 11 },
  agentCodex: { text: 'Codex', max: 5 },
  agentGemini: { text: 'Gemini CLI', max: 10 },
  agentCursor: { text: 'Cursor', max: 6 },
  agentCopilot: { text: 'GitHub Copilot', max: 14 },
  agentAntigravity: { text: 'Antigravity', max: 11 },
  agentWindsurf: { text: 'Windsurf', max: 8 },
  agentOpencode: { text: 'OpenCode', max: 8 },
  agentKiro: { text: 'Kiro', max: 4 },
  agentCline: { text: 'Cline', max: 5 },
  agentOther: { text: '其他 agent', max: 8 },
  agentTerminal: { text: '沒有 agent', max: 8 },
  agentYours: { text: '你的 agent', max: 8 },
  promptStepsLabel: { text: '接下來', max: 3 },
  promptOpen: { text: '打開 {agent}，在哪個資料夾都行', max: 26 },
  promptOpenYours: { text: '打開你的 agent，在哪個資料夾都行', max: 19 },
  promptOpenTerminal: { text: '打開終端機', max: 5 },
  promptPaste: { text: '貼上這段指令', max: 6 },
  promptPasteTerminal: { text: '貼上這行指令，按 Enter', max: 14 },
  promptWait: { text: '等它跑完（約 1–3 分鐘），它會給你一串 SC42. 開頭的字串', max: 33 },
  promptWaitTerminal: { text: '跑完後，最後一行就是 SC42. 開頭的字串', max: 22 },
  hintClaudeCode: { text: '它問能不能執行指令時，選 Yes', max: 16 },
  hintCodex: { text: '沙盒擋下 npx 時，允許它在沙盒外執行', max: 20 },
  hintGemini: { text: '它要執行指令、讀家目錄的檔案時，選允許', max: 19 },
  hintCursor: { text: '用 Agent 模式，允許它在沙盒外執行', max: 20 },
  hintCopilot: { text: '切到 Agent 模式，執行指令時按 Allow', max: 24 },
  hintAntigravity: { text: '它要執行終端機指令時，按 Accept', max: 19 },
  hintWindsurf: { text: '在 Cascade 裡，它要執行指令時按 Run', max: 24 },
  hintOpencode: { text: '它問能不能執行指令時，選 Allow', max: 18 },
  hintKiro: { text: '它要執行指令時，按 Run', max: 13 },
  hintCline: { text: '用 Act 模式，執行指令時按 Run', max: 19 },
  hintOther: { text: '它要能在你的電腦上執行終端機指令', max: 16 },
  hintTerminal: { text: '需要 Node.js 20 以上', max: 16 },
  promptSkip: { text: '跳過這一段', max: 5 },

  // 退而求其次的選項：選之前，統一用一張 sheet 說清楚會錯過什麼（flow/tradeoff-sheet.tsx）。
  // 預設按鈕是回頭（cancel），要多按一下才會走這條路（confirm）。
  // 跳過「電腦裡的 coding agent」
  tradeoffSkipLocalTitle: { text: '確定要跳過嗎？', max: 7 },
  tradeoffSkipLocalMiss1: { text: '你最常對 agent 生氣的理由、你們怎麼合作', max: 23 },
  tradeoffSkipLocalMiss2: { text: '你在它眼中是哪一型的人（Agent 人格）', max: 22 },
  tradeoffSkipLocalMiss3: { text: '它憋了一年想對你說的話', max: 12 },
  tradeoffSkipLocalConfirm: { text: '還是跳過', max: 4 },
  tradeoffSkipLocalCancel: { text: '回去跑指令', max: 5 },
  // 「沒有 agent」：在終端機自己跑
  tradeoffTerminalTitle: { text: '沒有 agent，自己跑？', max: 13 },
  tradeoffTerminalLead: {
    text: '自己在終端機跑也拿得到資料，只是沒有 agent 幫你讀懂對話。',
    max: 32,
  },
  tradeoffTerminalMiss1: { text: '你最常對 AI 生氣的理由、你們怎麼合作', max: 22 },
  tradeoffTerminalMiss2: { text: 'agent 讀完你這一年後寫給你的評語', max: 20 },
  tradeoffTerminalConfirm: { text: '自己跑', max: 4 },
  tradeoffTerminalCancel: { text: '我有 agent', max: 8 },
  // 不登入 GitHub，只看公開的 commit
  tradeoffPublicTitle: { text: '只看公開的 commit？', max: 13 },
  tradeoffPublicLead: { text: '不登入的話，我們只讀得到你公開 repo 裡的 commit。', max: 31 },
  tradeoffPublicMiss1: { text: '私人 repo 裡的 commit，一個都算不到', max: 24 },
  tradeoffPublicMiss2: { text: '最常寫的專案和語言比例，可能跟你感覺的不一樣', max: 22 },
  tradeoffPublicMiss3: { text: '你大多寫在私人 repo 的話，第一幕會很空', max: 22 },
  tradeoffPublicAdvice: { text: '登入只用來讀資料，讀完我們會立刻銷毀授權。', max: 22 },
  tradeoffPublicConfirm: { text: '只看公開的', max: 5 },
  tradeoffPublicCancel: { text: '改用登入', max: 4 },
  // 網頁版 AI：讓它從記憶裡翻，而不是匯出完整對話
  tradeoffMemoryTitle: { text: '讓 AI 憑記憶回顧？', max: 11 },
  tradeoffMemoryLead: { text: '它記得多少就說多少，記不清的地方可能會用猜的。', max: 24 },
  tradeoffMemoryMiss1: { text: '真實的數字：聊了幾次、打了多少字、幾點最常找它', max: 24 },
  tradeoffMemoryMiss2: { text: '算出來的 Agent 人格；這裡的四個字母是它猜的', max: 25 },
  tradeoffMemoryMiss3: { text: '沒開記憶功能的話，它可能幾乎想不起你', max: 18 },
  tradeoffMemoryAdvice: { text: '想準一點就匯出完整對話，一樣只在你的瀏覽器裡處理。', max: 26 },
  tradeoffMemoryConfirm: { text: '就讓它翻記憶', max: 6 },
  tradeoffMemoryCancel: { text: '改用匯出', max: 4 },

  // 本地與網頁版 AI 的每一步底下都放這一行（flow/browser-only-note.tsx）
  browserOnly: {
    text: '你在這裡交出的資料只會在你的瀏覽器裡處理，永遠不會傳到 SITCON 或任何其他伺服器。',
    max: 44,
  },
  browserOnlySource: { text: '原始碼都在 GitHub 上，歡迎檢查', max: 19 },
  promptShow: { text: '看看指令內容', max: 6 },
  promptIntro: { text: '請幫我跑 Unwrapped（SITCON 的 2026 程式人年度回顧）。', max: 38 },
  promptRun: { text: '{step}. 執行：{command}', max: 22 },
  promptLabel: {
    // Word for word packages/collector/src/semantic/PROMPT.md (B5, authoritative); a web test guards it.
    text: '{step}. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔，先讀檔案裡 rubric 指向的判讀規則，再照任務檔的 output 格式把結果寫進 ~/.sitcon-unwrapped/labels/<任務>.json。只輸出規定的代碼與 3 句評語，不要引用原文，也不要寫進任何密鑰、路徑、repo 名稱或個資。',
    max: 173,
  },
  promptReport: {
    text: '{step}. 把最後拿到的字串原封不動放進一個程式碼區塊給我，讓我直接複製；再告訴我它有沒有複製到剪貼簿，並提醒我它也存在 sc42.txt（給我完整路徑）。結果先別看也別跟我說，我想自己在網站上拆。',
    max: 101,
  },
  promptDenied: {
    text: '如果指令被拒絕或在等我確認，請告訴我要按同意（Allow／核准）才能繼續，並一步一步教我在目前的 agent 裡怎麼做。遇到其他問題（Node 版本、網路、權限、找不到檔案等），請自己想辦法解決、盡量幫我處理好，真的需要我動手時再告訴我具體該做什麼。',
    max: 125,
  },
  promptCopy: { text: '複製指令', max: 4 },
  promptCopied: { text: '已複製', max: 3 },
  promptDone: { text: '我拿到字串了', max: 6 },

  // F4 貼上字串
  pasteTitle: { text: '貼上你拿到的字串', max: 8 },
  pastePlaceholder: { text: 'SC42.1.…', max: 8 },
  pasteDrop: { text: '或拖進 sc42.txt', max: 12 },
  pasteChecking: { text: '解碼中', max: 3 },
  errNotFound: { text: '找不到 SC42 開頭的字串', max: 14 },
  errChecksum: { text: '字串不完整，請重新複製', max: 11 },
  errVersion: { text: '這個字串比網站新，請重新整理', max: 14 },
  errTooLong: { text: '太長了，不像 Unwrapped 的字串', max: 20 },
  errDecode: { text: '解不開，請重跑 finalize', max: 16 },
  errSchema: { text: '內容格式不對，請重跑 finalize', max: 19 },
  errSecret: { text: '評語裡疑似有密鑰，已拒收', max: 12 },
  warnNonce: { text: '這串不是這次的 prompt 產生的，仍可繼續', max: 23 },

  // F5 這是你交出的全部資料
  dataTitle: { text: '這是你交出的全部資料', max: 10 },
  dataRange: { text: '{from}–{to}', max: 11 },
  dataAgent: { text: '判讀：{agent}', max: 15 },
  dataRaw: { text: '原始內容', max: 4 },
  dataStart: { text: '開始播放', max: 4 },
  fieldCommits: { text: 'commit', max: 6 },
  fieldActiveDays: { text: '活躍天數', max: 4 },
  fieldLines: { text: '改動行數', max: 4 },
  fieldLanguages: { text: '語言占比', max: 4 },
  fieldHourHistogram: { text: '時段分布', max: 4 },
  fieldRepos: { text: 'repo（已雜湊）', max: 9 },
  fieldSessions: { text: 'session', max: 7 },
  fieldTurns: { text: '回合', max: 2 },
  fieldWordsTyped: { text: '你打的字', max: 4 },
  fieldQuestions: { text: '問句', max: 2 },
  fieldInterrupts: { text: '中斷', max: 2 },
  fieldPlanMode: { text: 'plan mode', max: 9 },
  fieldModels: { text: '模型', max: 2 },
  fieldTools: { text: '工具呼叫', max: 4 },
  fieldTopCommands: { text: '前 20 名指令', max: 8 },
  fieldTypos: { text: '打錯字', max: 3 },
  fieldAngerReasons: { text: '不滿理由', max: 4 },
  fieldCollabTypes: { text: '協作型態', max: 4 },
  fieldQuestionTypes: { text: '問題類型', max: 4 },
  fieldVerdicts: { text: '評語', max: 2 },
  fieldLeakTypes: { text: '密鑰類型與數量', max: 7 },

  // GitHub OAuth 回呼 /auth/github
  authLoading: { text: '正在向 GitHub 確認', max: 13 },
  authStageExchange: { text: '正在確認 GitHub 授權…', max: 15 },
  authStageProfile: { text: '正在讀取你的 2026 貢獻紀錄…', max: 18 },
  authStageHistory: { text: '找到你了，正在翻過去 {years} 年的紀錄…', max: 24 },
  authStageHistoryOne: { text: '找到你了，正在整理你的專案與 PR…', max: 20 },
  // 讀今年 commit 的階段（跟歷史同時跑，通常最久）：進度條下方的數字
  authStageCommits: { text: '正在讀你今年 {repos} 個 repo 的 commit…', max: 31 },
  authCommitsCount: { text: '{done} / {repos} 個 repo・已讀 {commits} 個 commit', max: 45 },
  authSlowHint: { text: '你的紀錄有點豐富，GitHub 正在翻箱倒櫃…', max: 24 },
  authFailed: { text: '登入沒有成功', max: 6 },
  authRetry: { text: '再試一次', max: 4 },
  authSkip: { text: '先不登入', max: 4 },

  // /settings
  settingsTitle: { text: '後端', max: 2 },
  settingsCurrent: { text: '目前使用', max: 4 },
  settingsOnline: { text: '連線正常', max: 4 },
  settingsOffline: { text: '連不上；故事與卡片照常', max: 11 },
  settingsCustom: { text: '自訂後端網址', max: 6 },
  settingsApply: { text: '使用', max: 2 },
  settingsReset: { text: '還原預設', max: 4 },
  settingsConfirmTitle: { text: '要使用這個後端嗎？', max: 9 },
  settingsConfirmBody: { text: '{host} 不在官方清單，不能用來登入 GitHub。', max: 62 },
  settingsConfirm: { text: '仍要使用', max: 4 },
  cancel: { text: '取消', max: 2 },

  // Retired by U2a (the modules step and the in-row GitHub login are gone). Only D2's
  // e2e/c1-flow.spec.ts and e2e/u1-onboarding.spec.ts still read these; drop with their update.
  modulesTitle: { text: '你想回顧哪些部分？', max: 10 },
  githubLoggedIn: { text: '已登入 {login}', max: 43 },
  nicknameLabel: { text: '卡片上的名字', max: 6 },
  promptTitleNoAgent: { text: '貼進你的終端機', max: 7 },

  // StoryPlayer 介面（storyboard §0.2）：音樂鈕、暫停鈕與關閉鈕是圖示，以下只給螢幕閱讀器
  pause: { text: '暫停', max: 2 },
  play: { text: '繼續播放', max: 4 },
  close: { text: '關閉', max: 2 },
  musicOff: { text: '關閉音樂', max: 4 },
  musicOn: { text: '開啟音樂', max: 4 },
  playerLabel: { text: '年度回顧', max: 4 },
  // 分享鈕（storyboard §0.2，Z4 右下，圖示）與 iOS 不支援分享時的長按存圖
  playerShare: { text: '分享這頁', max: 4 },
  playerShareImage: { text: '這頁的分享圖', max: 6 },
  playerSaveHint: { text: '長按圖片存起來', max: 7 },
})
