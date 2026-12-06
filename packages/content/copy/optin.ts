import { defineCopy } from '../src/define-copy'

/**
 * 需要使用者勾選才會上傳的功能，以及 /me、/groups、/wall、/admin。隱私權聲明在 privacy.ts。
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
  wallReviewed: { text: '審核後才會投影', max: 7 },
  wallSent: { text: '3/13 現場見', max: 8 },
  /** /wall 右下角的 SITCON 字標；KV 的 LOGO SVG 到位後由 WallMark 改畫 SVG。 */
  wallMark: { text: 'SITCON', max: 6 },

  // 宇宙雙胞胎（2.6）
  twinInvite: { text: '找一位寫 code 習慣跟你超像的陌生人？', max: 22 },
  twinAdult: { text: '我已滿 18 歲', max: 8 },
  twinCityLabel: { text: '城市', max: 2 },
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

  // /admin/questions（工作人員用）
  adminTokenLabel: { text: '管理 token', max: 8 },
  adminEnter: { text: '進入', max: 2 },
  adminPending: { text: '待審 {count}', max: 10 },
  adminApprove: { text: '核准（A）', max: 5 },
  adminReject: { text: '拒絕（R）', max: 5 },
  adminEmpty: { text: '目前沒有待審的問題', max: 9 },
  adminWrongToken: { text: 'token 不對，再試一次', max: 13 },
})
