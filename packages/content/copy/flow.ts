import { defineCopy } from '../src/define-copy'

/**
 * 進入流程：首頁、勾選模組、prompt、貼上字串、「這是你交出的全部資料」、GitHub 回呼、/settings。
 * 畫面與元素理由見 docs/design/storyboard.md §F。
 * `{name}` 是插值；`max` 是畫面上的字數預算（插值以 docs/design/copy-review.md 的寬度上限估算）。
 */
export const flowCopy = defineCopy({
  // F1 首頁
  homeKicker: { text: 'SITCON 2027 · 2026 程式人年度回顧', max: 26 },
  homeTitle: { text: 'Unwrapped', max: 9 },
  homeSubtitle: { text: '生命、宇宙及萬事萬物的終極答案', max: 15 },
  homeStart: { text: '拆開我的 2026', max: 9 },
  homeDuration: { text: '約 3 分鐘', max: 6 },
  homeNoAgent: { text: '我沒有 agent', max: 9 },
  homeQuizOnly: { text: '只玩心理測驗', max: 6 },
  homePrivacy: { text: '原始資料不離開你的電腦', max: 11 },

  // F2 勾選模組
  modulesTitle: { text: '要讓 agent 讀哪些？', max: 13 },
  modulesStoryCount: { text: '{count} 個 story', max: 15 },
  moduleDetails: { text: '讀什麼、送什麼', max: 7 },
  moduleGithub: { text: 'GitHub', max: 6 },
  moduleGithubReads: { text: '讀：貢獻日曆、PR、review、歷年貢獻', max: 21 },
  moduleGithubSends: { text: '送：不經過字串，網站直接向 GitHub 讀', max: 22 },
  moduleGit: { text: '本機 git', max: 6 },
  moduleGitReads: { text: '讀：你的 commit 時間、改動量、副檔名', max: 22 },
  moduleGitSends: { text: '送：時段直方圖與統計，不含程式碼', max: 16 },
  moduleAgent: { text: 'Agent 對話', max: 8 },
  moduleAgentReads: { text: '讀：Claude Code、Codex 的對話紀錄', max: 25 },
  moduleAgentSends: { text: '送：次數、字數、時段，不含原文', max: 15 },
  moduleShell: { text: 'Shell 指令', max: 8 },
  moduleShellReads: { text: '讀：zsh、bash、fish 的 history', max: 25 },
  moduleShellSends: { text: '送：前 20 名指令名稱，參數全丟', max: 17 },
  moduleSemantic: { text: '語意分析', max: 4 },
  moduleSemanticReads: { text: '讀：抽樣、遮罩後的訊息，由你的 agent 判讀', max: 24 },
  moduleSemanticSends: { text: '送：分類代碼與 3 句評語', max: 13 },
  moduleLeaks: { text: 'Leak Receipts', max: 13 },
  moduleLeaksReads: { text: '讀：對話與 history 裡疑似密鑰的樣式', max: 22 },
  moduleLeaksSends: { text: '送：類型與數量，不含密鑰本身', max: 14 },
  githubLogin: { text: '用 GitHub 登入', max: 11 },
  githubLoggedIn: { text: '已登入 {login}', max: 43 },
  nicknameLabel: { text: '卡片上的名字', max: 6 },
  emailLabel: { text: 'commit 用的 email', max: 15 },
  emailHint: { text: '只在你的電腦上篩 commit', max: 15 },
  emailAdd: { text: '再加一個', max: 4 },
  next: { text: '下一步', max: 3 },
  back: { text: '上一步', max: 3 },

  // F3 prompt（prompt 本身是給 agent 讀的，照 PLAN.md 範本）
  promptTitle: { text: '貼給你的 agent', max: 10 },
  promptTitleNoAgent: { text: '貼進你的終端機', max: 7 },
  promptIntro: { text: '請幫我跑 Unwrapped（SITCON 的 2026 程式人年度回顧）。', max: 38 },
  promptRun: { text: '{step}. 執行：{command}', max: 22 },
  promptLabel: {
    // Word for word packages/collector/src/semantic/PROMPT.md (B5, authoritative); a web test guards it.
    text: '{step}. 打開 ~/.sitcon-unwrapped/tasks/ 裡的每個任務檔，先讀檔案裡 rubric 指向的判讀規則，再照任務檔的 output 格式把結果寫進 ~/.sitcon-unwrapped/labels/<任務>.json。只輸出規定的代碼與 3 句評語，不要引用原文，也不要寫進任何密鑰、路徑、repo 名稱或個資。',
    max: 173,
  },
  promptReport: {
    text: '{step}. 把印出的預覽給我看，並告訴我字串有沒有複製到剪貼簿；沒有的話，給我 sc42.txt 的完整路徑。',
    max: 57,
  },
  promptCopy: { text: '複製', max: 2 },
  promptCopied: { text: '已複製', max: 3 },
  promptDone: { text: '我拿到字串了', max: 6 },

  // F4 貼上字串
  pasteTitle: { text: '把字串貼回來', max: 6 },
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
  authFailed: { text: '登入沒有成功', max: 6 },
  authRetry: { text: '再試一次', max: 4 },
  authSkip: { text: '不登入，填暱稱', max: 7 },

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

  // StoryPlayer 介面（storyboard §0.2）：暫停鈕與關閉鈕是圖示，以下只給螢幕閱讀器
  pause: { text: '暫停', max: 2 },
  play: { text: '繼續播放', max: 4 },
  close: { text: '關閉', max: 2 },
  playerLabel: { text: '年度回顧', max: 4 },
  // 分享鈕（storyboard §0.2，Z4 右下，圖示）與 iOS 不支援分享時的長按存圖
  playerShare: { text: '分享這頁', max: 4 },
  playerShareImage: { text: '這頁的分享圖', max: 6 },
  playerSaveHint: { text: '長按圖片存起來', max: 7 },
})
