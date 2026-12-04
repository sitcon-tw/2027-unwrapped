import { defineCopy } from '../src/define-copy'

/**
 * 13 題心理測驗，題目與選項逐字照 PLAN.md〈心理測驗版〉。
 * 選項字母對應寫在每個 key 後面的註解，計分（每軸 3 題多數決）屬於 B3；
 * 選項順序每次隨機（C5）。第 13 題的開頭提示沿用 act3 的 starter*。
 */
export const quizCopy = defineCopy({
  introCount: { text: '本測驗共 42 題', max: 9 },
  introTitle: { text: '你對 agent 是哪一型？', max: 14 },
  introStart: { text: '開始', max: 2 },
  progress: { text: '{index} / {total}', max: 17 },
  jokeNote: { text: '開玩笑的，6 + 7 = 13。', max: 16 },

  q01: { text: '你打開 agent，第一句話通常是……', max: 19 },
  q01a: { text: '先寒暄再講正事', max: 7 }, // H
  q01b: { text: '一整段背景與需求', max: 8 }, // H
  q01c: { text: '「修 bug」', max: 7 }, // L
  q01d: { text: '直接貼錯誤訊息，一個字都不加', max: 14 }, // L

  q02: { text: 'agent 問你：「要用哪個資料庫？」', max: 19 },
  q02a: { text: '回一段 PostgreSQL 和 SQLite 的比較', max: 27 }, // H
  q02b: { text: '「你覺得呢？」然後跟它討論', max: 13 }, // H
  q02c: { text: '「SQLite」', max: 8 }, // L
  q02d: { text: '「隨便」', max: 4 }, // L

  q03: { text: '一個 session 結束時，你們大概聊了……', max: 23 },
  q03a: { text: '50 則以上，捲不到頂', max: 11 }, // H
  q03b: { text: '二三十則，有來有往', max: 9 }, // H
  q03c: { text: '五則以內', max: 4 }, // L
  q03d: { text: '一則，它做完我就關掉', max: 10 }, // L

  q04: { text: '要 agent 修 bug，你會給它……', max: 20 },
  q04a: { text: '錯誤訊息全文和行號', max: 9 }, // D
  q04b: { text: '檔案路徑和重現步驟', max: 9 }, // D
  q04c: { text: '「登入怪怪的，你看一下」', max: 12 }, // A
  q04d: { text: '「它又壞了」', max: 6 }, // A

  q05: { text: '要 agent 做一個新頁面，你的需求是……', max: 22 },
  q05a: { text: '欄位、顏色、斷點全部列好', max: 12 }, // D
  q05b: { text: '一個參考網址加三個重點', max: 11 }, // D
  q05c: { text: '「做一個像 Notion 的東西」', max: 17 }, // A
  q05d: { text: '「做得好看一點」', max: 8 }, // A

  q06: { text: '接手一個沒有 README 的專案，你請 agent……', max: 28 },
  q06a: { text: '列出 src/api/ 每個 endpoint 的輸入輸出', max: 29 }, // D
  q06b: { text: '先跑測試，回報哪些壞了', max: 11 }, // D
  q06c: { text: '「這專案在幹嘛？」', max: 9 }, // A
  q06d: { text: '「幫我理解一下」', max: 8 }, // A

  q07: { text: 'agent 第三次改壞同一個檔案', max: 16 },
  q07a: { text: '「不對。只改 utils.ts。」', max: 17 }, // M
  q07b: { text: '直接 revert，重下指令', max: 14 }, // M
  q07c: { text: '「拜託你認真一點……」', max: 11 }, // F
  q07d: { text: '打出一排大哭表情', max: 8 }, // F

  q08: { text: 'agent 一次就做對了', max: 12 },
  q08a: { text: '什麼都不說，直接下一題', max: 11 }, // M
  q08b: { text: '「OK」', max: 4 }, // M
  q08c: { text: '「謝謝！」', max: 5 }, // F
  q08d: { text: '「太神了吧」', max: 6 }, // F

  q09: { text: '凌晨三點，CI 紅了', max: 10 },
  q09a: { text: '把 log 丟給 agent，什麼都不加', max: 20 }, // M
  q09b: { text: '「CI failed. Fix.」', max: 17 }, // M
  q09c: { text: '「救命」', max: 4 }, // F
  q09d: { text: '「為什麼是我」', max: 7 }, // F

  q10: { text: '開始一個新功能之前，你會……', max: 14 },
  q10a: { text: '先寫好規格再讓 agent 照做', max: 16 }, // J
  q10b: { text: '先開 plan mode，看完計畫才放行', max: 20 }, // J
  q10c: { text: '「先做做看」', max: 6 }, // I
  q10d: { text: '邊看邊改，改到順眼為止', max: 11 }, // I

  q11: { text: 'agent 做到一半，你發現方向錯了', max: 18 },
  q11a: { text: '停下來重寫規格，從頭來', max: 11 }, // J
  q11b: { text: '回去改計畫，改完再繼續', max: 11 }, // J
  q11c: { text: '直接打斷：「不是這樣，改成……」', max: 16 }, // I
  q11d: { text: '讓它做完，再一點一點修', max: 11 }, // I

  q12: { text: '宇宙 30 秒後毀滅，你只能對 agent 說最後一句話', max: 28 },
  q12a: { text: '「照 TODO.md 的順序，能做多少做多少」', max: 23 }, // J
  q12b: { text: '「先 commit，再 push」', max: 17 }, // J
  q12c: { text: '「git push -f」', max: 13 }, // I
  q12d: { text: '「隨便做點什麼，讓這 30 秒值得」', max: 18 }, // I

  q13: { text: '最後一題沒有標準答案。你最想問的問題是什麼？', max: 22 },
  q13Skip: { text: '跳過', max: 2 },
  submit: { text: '看結果', max: 3 },

  // 結果頁
  resultHasData: { text: '有資料？貼字串來對照', max: 10 },
  resultToCards: { text: '拿走我的卡', max: 5 },
  resultRetake: { text: '重測', max: 2 },
})
