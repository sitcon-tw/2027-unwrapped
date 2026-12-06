import { defineCopy } from '../src/define-copy'

/**
 * 隱私權聲明（首頁的 sheet）。上半部是承諾，下半部是個資法第 8 條的告知事項。
 * 每一條都要和程式碼的實際行為一致；改程式碼時記得回頭改這裡，反之亦然。
 */
export const privacyCopy = defineCopy({
  title: { text: '隱私權聲明', max: 5 },
  intro: {
    text: 'Unwrapped 是 SITCON 學生計算機年會為 SITCON 2027 做的程式人年度回顧。程式碼從開發第一天起就公開在 GitHub，下面每一條都能在程式碼裡查證。',
    max: 87,
  },
  promisesTitle: { text: '我們的承諾', max: 5 },

  // 1
  localTitle: { text: '年度回顧在你的電腦上完成', max: 12 },
  localBody: {
    text: 'collector 在你的電腦上讀 git 紀錄、agent 對話紀錄、shell 歷史與設定，本身不連網。它產生的字串大多是數字和分類代碼，另外最多還有：',
    max: 78,
  },
  localQuotes: {
    text: '你今年對 agent 說的第一句話，以及一句不滿，各不超過 60 字。程式碼、密鑰、網址、email 和路徑會換成佔位符，但人名、公司名這類詞遮不到',
    max: 74,
  },
  localVerdicts: { text: '你的 agent 為你寫的三句評語', max: 17 },
  localTimes: { text: '幾個時間點，例如你的第一個 commit', max: 20 },

  // 2
  stringTitle: { text: '字串不會上傳', max: 6 },
  stringBody: {
    text: '網站只在你的瀏覽器裡解讀字串，播放前先讓你看裡面的全部內容。字串和解出來的資料不會傳到任何伺服器（你勾選的上傳除外，見下方），重新整理頁面就不見了。',
    max: 74,
  },

  // 3
  semanticTitle: { text: '語意分析交給你自己的 agent', max: 16 },
  semanticBody: {
    text: '開啟語意分析時，collector 會從你的對話裡抽樣最多約 430 則訊息，遮罩後存成你電腦上的暫存檔，交給你的 agent 判讀。這些訊息會依你和該 agent 服務的條款送到它的模型供應商，SITCON 收不到。暫存檔在 finalize 完成後刪除，也可以隨時用 clean 指令刪除；你的 agent 自己的對話紀錄則依它的設定保留。',
    max: 172,
  },

  // 4
  leakTitle: { text: '密鑰只計數', max: 5 },
  leakBody: {
    text: 'collector 發現疑似密鑰時，字串裡只記類型、來源、月份和次數，不含密鑰本身。我們也不會拿密鑰去驗證還能不能用。',
    max: 59,
  },

  // 5
  githubTitle: { text: 'GitHub 只讀，讀完立刻撤銷', max: 16 },
  githubBody: {
    text: '登入時會要求 read:user 和 repo 權限，才讀得到私人 repo 和它們的 commit。',
    max: 51,
  },
  githubDirect: { text: '資料由你的瀏覽器直接向 GitHub 讀取，讀完立刻撤銷授權', max: 30 },
  githubServer: {
    text: 'SITCON 的伺服器只在交換授權碼時經手權杖，順便確認你的 GitHub 身分給社群卡用，不保存權杖',
    max: 51,
  },
  githubCommits: {
    text: '瀏覽器會讀今年每個 commit 的時間、增減行數和標題，算成統計數字就丟掉，不保存標題',
    max: 44,
  },
  githubPrivate: {
    text: '私人 repo 的名稱只顯示給你看，分享圖預設只放公開 repo，勾選才會放私人的',
    max: 41,
  },
  githubLookup: {
    text: '改用輸入帳號時，帳號會傳到 SITCON 的伺服器向 GitHub 查公開資料，只在記憶體暫存 10 分鐘',
    max: 53,
  },

  // 6
  uploadTitle: { text: '上傳一定要你勾選', max: 8 },
  uploadBody: { text: '下面四項功能都要你勾選才會上傳，而且只傳列出的內容。', max: 26 },
  uploadWhat: { text: '上傳', max: 2 },
  uploadWho: { text: '誰看得到', max: 4 },
  uploadKeep: { text: '保存到', max: 3 },
  readmeName: { text: 'README 卡', max: 8 },
  readmeWhat: { text: '人格類型、名人配對，以及可選的一句評語和寫下它的 agent', max: 30 },
  readmeWho: { text: '任何拿到圖片網址的人', max: 10 },
  readmeKeep: { text: '你用刪除連結刪除為止', max: 10 },
  twinName: { text: '宇宙雙胞胎（限勾選已滿 18 歲）', max: 17 },
  twinWhat: { text: '32 個行為特徵數值、城市、你最常用的指令', max: 21 },
  twinWho: { text: '配對對象只看到城市、那個指令和相似度', max: 18 },
  groupName: { text: '社群卡', max: 3 },
  groupWhat: {
    text: '群組名稱（建立時）、你的人格類型、commit 數、最常問的問題類型。用 GitHub 確認是你本人，但只存雜湊值，不存帳號',
    max: 62,
  },
  groupWho: {
    text: '知道群組代碼的人。滿 10 人才顯示彙總，不到 3 人的類別會併進「其他」',
    max: 37,
  },
  wallName: { text: '問題牆', max: 3 },
  wallWhat: { text: '你的問題，不含名字', max: 9 },
  wallWho: { text: '審核通過後公開顯示在問題牆', max: 13 },
  keepEvent: { text: '2027/3/13 年會結束後', max: 15 },
  uploadAfter: {
    text: '年會結束後一小時內刪除，資料庫備份最晚在 3/16 前刪除。',
    max: 30,
  },

  // 7
  trackingTitle: { text: '首頁的追蹤碼', max: 6 },
  trackingGtm: {
    text: '只有首頁會載入 SITCON 的 Google Tag Manager，內含 Google Analytics 與 Meta Pixel。它們會設定 cookie，由 Google 和 Meta 依各自的隱私政策處理',
    max: 108,
  },
  trackingNone: {
    text: '開始年度回顧之後，所有頁面都不會載入它們，年度回顧的內容也不會送進任何分析或廣告工具',
    max: 42,
  },
  trackingCount: {
    text: 'SITCON 的伺服器另外會累計分享、下載和按鈕點擊的次數，不和任何人對應',
    max: 37,
  },

  celebTitle: { text: '名人配對只是好玩', max: 8 },
  celebBody: {
    text: '配對的依據是從公開資料整理出的工作習慣，不代表當事人的觀點，也不是背書。',
    max: 36,
  },

  // 個資法第 8 條
  noticeTitle: { text: '個人資料蒐集告知事項', max: 10 },
  noticeLead: { text: '依個人資料保護法第 8 條，告知如下：', max: 19 },
  noticeCollectorLabel: { text: '蒐集者', max: 3 },
  noticeCollector: { text: 'SITCON 學生計算機年會', max: 14 },
  noticePurposeLabel: { text: '目的', max: 2 },
  noticePurpose: { text: '提供年度回顧服務、活動宣傳與成效統計、年會現場的問題牆', max: 27 },
  noticeTypesLabel: { text: '類別', max: 2 },
  noticeTypes: {
    text: 'GitHub 帳號與公開資料；你選擇上傳的內容（見上方）；連線資訊，例如 IP 和瀏覽器資訊，由主機、CDN、Google 和 Meta 處理',
    max: 71,
  },
  noticePeriodLabel: { text: '期間', max: 2 },
  noticePeriod: { text: '依上方各項的保存期限', max: 10 },
  noticeRegionLabel: { text: '地區', max: 2 },
  noticeRegion: {
    text: 'SITCON 的伺服器在臺灣；網頁由 Cloudflare 的全球節點提供，GitHub、Google 與 Meta 的服務也可能在臺灣以外',
    max: 70,
  },
  noticeRecipientsLabel: { text: '對象', max: 2 },
  noticeRecipients: {
    text: 'SITCON 工作人員（審核問題牆）、GitHub、Cloudflare、Google、Meta',
    max: 48,
  },
  noticeMethodLabel: { text: '方式', max: 2 },
  noticeMethod: { text: '以電子方式處理', max: 7 },
  noticeRightsLabel: { text: '你的權利', max: 4 },
  noticeRights: {
    text: '你可以請求查詢、閱覽、複製、補充或更正、停止蒐集處理或利用，以及刪除，請寫信到 {email}。上傳的資料大多沒有綁定身分，請附上刪除連結、卡片網址或問題內容，讓我們找得到那筆資料。',
    max: 91,
  },
  noticeOptionalLabel: { text: '不提供的影響', max: 6 },
  noticeOptional: {
    text: '不上傳任何資料也能使用完整的年度回顧，只是無法使用對應的上傳功能。',
    max: 33,
  },

  myUploads: { text: '我的上傳', max: 4 },
  settings: { text: '後端設定', max: 4 },
})
