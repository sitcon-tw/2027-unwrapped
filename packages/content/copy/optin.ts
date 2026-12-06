import { defineCopy } from '../src/define-copy'

/**
 * 需要使用者勾選才會上傳的功能，以及隱私頁、/me、/groups、/wall、/admin。
 * 每個上傳點都先寫「會上傳什麼、留到何時」，再給按鈕。畫面見 docs/design/storyboard.md §O。
 */
export const optinCopy = defineCopy({
  // 共用
  uploads: { text: '會上傳：{fields}', max: 24 },
  keepUntilEvent: { text: '3/13 年會結束後刪除', max: 12 },
  keepUntilDelete: { text: '保留到你刪除為止', max: 8 },
  agree: { text: '同意並上傳', max: 5 },
  decline: { text: '先不要', max: 3 },

  // 問題牆（3.3 與問卷第 13 題）
  wallFields: { text: '這個問題，不含名字', max: 9 },
  wallReviewed: { text: '審核後才會投影', max: 7 },
  wallSent: { text: '3/13 現場見', max: 8 },
  /** /wall 右下角的 SITCON 字標；KV 的 LOGO SVG 到位後由 WallMark 改畫 SVG。 */
  wallMark: { text: 'SITCON', max: 6 },

  // 宇宙雙胞胎（2.6）
  twinInvite: { text: '找一位寫 code 習慣跟你超像的陌生人？', max: 22 },
  twinAdult: { text: '我已滿 18 歲', max: 8 },
  twinCityLabel: { text: '城市', max: 2 },
  twinFields: { text: '特徵向量與城市，不含原始資料', max: 14 },
  twinNoContact: { text: '對方只看得到城市，沒有任何聯絡方式', max: 17 },
  twinJoin: { text: '加入配對', max: 4 },
  twinWaiting: { text: '還在找，晚點回來看', max: 9 },

  // README 卡與連結預覽（卡片頁）
  readmeToggle: { text: '產生 README 卡與連結預覽', max: 16 },
  readmeFields: { text: '類型代碼、名人名字', max: 9 },
  readmeVerdict: { text: '也放上評語', max: 5 },
  readmeCopy: { text: '複製 Markdown', max: 11 },
  readmeShortLink: { text: '短網址', max: 3 },
  deleteLinkLabel: { text: '刪除連結', max: 4 },
  deleteLinkHint: { text: '只顯示這一次，請自己存好', max: 12 },

  // 社群卡 /groups
  groupsTitle: { text: '社群卡', max: 3 },
  groupsWhy: { text: '滿 10 人，就有你們的集體宇宙', max: 16 },
  groupCreate: { text: '建立群組', max: 4 },
  groupNameLabel: { text: '社團、學校或社群名稱', max: 10 },
  groupCodeLabel: { text: '群組代碼', max: 4 },
  groupJoin: { text: '加入', max: 2 },
  groupNeedLogin: { text: '需要 GitHub 登入，用來避免重複加入', max: 21 },
  groupFields: { text: '類型、commit 數、問題類型', max: 16 },
  groupShareCode: { text: '分享代碼', max: 4 },
  groupProgress: { text: '{count} / 10', max: 12 },
  groupNotFound: { text: '找不到這個代碼', max: 7 },
  groupFailed: { text: '沒有成功，再試一次', max: 9 },

  // /me 我的上傳
  meTitle: { text: '我的上傳', max: 4 },
  meEmpty: { text: '這次沒有上傳任何東西', max: 10 },
  kindReadme: { text: 'README 卡與連結預覽', max: 13 },
  kindTwin: { text: '宇宙雙胞胎', max: 5 },
  kindGroup: { text: '社群卡', max: 3 },
  kindWall: { text: '問題牆', max: 3 },
  meDelete: { text: '刪除', max: 2 },
  meDeleteConfirm: { text: '刪掉就找不回來了', max: 8 },
  meDeleted: { text: '已刪除', max: 3 },
  meDeleteFailed: { text: '沒刪成功，再試一次', max: 9 },
  meGithubDelete: { text: '用 GitHub 重新登入來刪除', max: 16 },
  meOtherDevice: { text: '在別的裝置上傳的？', max: 9 },

  // /privacy 隱私頁（以 PLAN.md 草稿為基礎）
  privacyTitle: { text: '你的資料怎麼走', max: 7 },
  privacyIntro: {
    text: 'Unwrapped 是 SITCON 2027 的程式人年度回顧。以下是我們對你的資料的承諾；程式碼全部開源，任何人都能檢查。',
    max: 63,
  },
  pLocalTitle: { text: '原始資料不離開你的電腦', max: 11 },
  pLocalBody: {
    text: 'collector 在你的電腦上讀 git 紀錄、agent 對話紀錄與 shell 指令，只輸出彙總後的數字與分類代碼。',
    max: 61,
  },
  pNoStoreTitle: { text: '網站不保存你的資料', max: 9 },
  pNoStoreBody: {
    text: '故事與卡片都在你的瀏覽器裡算出來，預設不傳任何內容到 SITCON 的伺服器。',
    max: 39,
  },
  pInspectTitle: { text: '字串可以自己檢查', max: 8 },
  pInspectBody: { text: '字串只是編碼，不是加密；開始播放前，你會先看到裡面的全部內容。', max: 31 },
  pSemanticTitle: { text: '語意分析由你自己的 agent 完成', max: 18 },
  pSemanticBody: {
    text: '抽樣的訊息先移除程式碼與疑似密鑰，再交給你的 agent 判讀，依你和該服務的條款送到它的模型供應商；SITCON 收不到。',
    max: 62,
  },
  pGithubTitle: { text: 'GitHub 只讀公開資料', max: 13 },
  pGithubBody: {
    text: '你填的 GitHub 帳號會傳到 SITCON 的伺服器，只用來向 GitHub 查公開資料，伺服器不留存。改用登入時，我們不保存你的存取權杖。',
    max: 72,
  },
  pConsentTitle: { text: '上傳一定經過你同意', max: 9 },
  pConsentBody: {
    text: 'README 卡、連結預覽、宇宙雙胞胎、社群卡與問題牆，都要你勾選才上傳，而且只傳各自需要的欄位。README 卡留到你刪除為止，其餘在 2027 年 3 月 13 日年會結束後刪除。',
    max: 92,
  },
  pTrackingTitle: { text: '不追蹤你的內容', max: 7 },
  pTrackingBody: {
    text: '只有首頁與本頁會載入 Google Analytics 與 Meta Pixel，只記錄瀏覽。卡片來源、投稿、索票、分享與下載次數由 SITCON 伺服器匿名累加，不記錄 IP；年度回顧內容不會送進任何分析或廣告工具。',
    max: 110,
  },
  pTwinTitle: { text: '宇宙雙胞胎只限 18 歲以上', max: 14 },
  pTwinBody: { text: '配對結果只顯示城市，也不提供任何聯絡方式。', max: 21 },
  pCelebTitle: { text: '名人配對只是好玩', max: 8 },
  pCelebBody: {
    text: '依公開資料整理的工作習慣比對，不代表當事人的觀點，也不是背書。在世的人可以要求移除。',
    max: 42,
  },
  pContactTitle: { text: '聯絡我們', max: 4 },
  pContactBody: { text: '對資料使用有任何疑問，請寫信到 {email}。', max: 47 },
  privacyMyUploads: { text: '我的上傳', max: 4 },
  privacySettings: { text: '後端設定', max: 4 },

  // /admin/questions（工作人員用）
  adminTokenLabel: { text: '管理 token', max: 8 },
  adminEnter: { text: '進入', max: 2 },
  adminPending: { text: '待審 {count}', max: 10 },
  adminApprove: { text: '核准（A）', max: 5 },
  adminReject: { text: '拒絕（R）', max: 5 },
  adminEmpty: { text: '目前沒有待審的問題', max: 9 },
  adminWrongToken: { text: 'token 不對，再試一次', max: 13 },
})
