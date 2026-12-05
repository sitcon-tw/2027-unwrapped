# Unwrapped 試玩：志願者說明

> **現況（2026-12-05）**：G3 校準最後改用合成資料完成（使用者決定），沒有招募志願者；結果見 [`report.md`](report.md)。這份說明和試玩流程保留下來，供之後用真人字串重新校準（`calibrate.sh run --real …`）。

謝謝你幫忙試玩。我們需要大約 30 位志願者的字串，用來決定 Agent 人格四條軸的量尺兩端與門檻（門檻取中位數，之後就固定），也用來檢查名人配對會不會集中在少數幾個人身上。

整個流程在你的電腦上跑，大約一分鐘。你交出來的只有一串以 `SC42.` 開頭、一千多個字元的字串。

## 你需要

- Node.js 20 以上（`node --version`）。
- 我們給你的檔案 `sitcon-unwrapped-0.0.0.tgz`。這個版本還沒發布到 npm，所以要用檔案路徑執行。

## 怎麼跑

1. 開一個**空的資料夾**，把 tgz 放進去，在那裡開終端機。不要在某個專案的資料夾裡跑：npm 會把路徑當成那個專案的，結果會找不到檔案。

   ```sh
   mkdir ~/unwrapped-playtest && mv ~/Downloads/sitcon-unwrapped-0.0.0.tgz ~/unwrapped-playtest/
   cd ~/unwrapped-playtest
   ```

2. 收集。nonce 用我們給你的數字；沒有的話就用 `42130613`。

   ```sh
   npx ./sitcon-unwrapped-0.0.0.tgz collect --modules git,agent,shell --nonce 42130613
   ```

   - 預設用 `git config user.email` 篩出你的 commit。如果你用好幾個 email commit，加上 `--emails a@example.com,b@example.com`。
   - 程式碼放在比較深的地方（家目錄往下超過 4 層）就加 `--root ~/path/to/code`；不想被讀的資料夾加 `--exclude ~/path`。兩者都可以重複。

3. 產生字串。

   ```sh
   npx ./sitcon-unwrapped-0.0.0.tgz finalize
   ```

   collect 跑完會提示 `npx @sitcon/unwrapped finalize`，請改用上面這行：套件還沒上 npm，照提示打會失敗。

   finalize 會在終端機印出字串裡的全部內容（每個模組的彙總數字），最後一行是字串本身，同時存成 `~/.sitcon-unwrapped/sc42.txt`，也會複製到剪貼簿。送出前請先看過那份預覽。

4. 把字串交出去（見下面〈字串交給誰〉）。

5. 清掉本機檔案。

   ```sh
   npx ./sitcon-unwrapped-0.0.0.tgz clean --all
   ```

   `clean` 刪除暫存檔（`state.json`、`tasks/`、`labels/`；finalize 通常已經刪掉了）；加 `--all` 連 `sc42.txt` 一起刪，`~/.sitcon-unwrapped` 空了就整個移除。collector 不會寫到這個資料夾以外的地方。

## 會讀什麼

這次試玩只開三個模組：`git`、`agent`、`shell`。語意分析（semantic）和 Leak Receipts（leaks）不開，collector 也不會碰那兩類資料。

| 模組 | 讀什麼 | 進入字串的只有 |
| --- | --- | --- |
| git | 家目錄往下 4 層（`--root` 指定的資料夾往下 6 層）找到的 git repo，以及 agent 紀錄裡出現過的工作目錄；只看你 email 的 2026 年 commit：時間、時區、改動行數、副檔名、commit message | 時段直方圖、commit 數、活躍天數、語言比例、深夜比例、修 bug 與 revert 的次數等數字；commit message 只統計白名單裡的常見字；repo 只以雜湊值出現 |
| agent | Claude Code 的 `~/.claude`（或 `CLAUDE_CONFIG_DIR`）、Codex 的 `~/.codex`（或 `CODEX_HOME`）裡的對話紀錄 | session 數、訊息數、你打的字數、問句數、時段、中斷次數、plan mode 次數、工具呼叫種類、模型，以及人格四軸用的八個比例 |
| shell | zsh、bash、fish 的 history 檔 | 前 20 名指令的名稱、次數和常見打錯字；參數一律丟掉，看起來像個人名稱的指令只算「其他」 |

## 不會讀、不會交出的東西

- 程式碼和檔案內容：collector 不打開 repo 裡的檔案，只讀 git log。
- 對話原文、commit message 原文、指令參數、路徑、repo 名稱、密鑰：都不進字串。
- 網路：collector 不連網，也不上傳任何東西。字串要不要交、交給誰，完全由你決定。
- 字串只是編碼，不是加密，任何人都能解開；正因為如此，你交出去的就是 finalize 預覽印出來的那些數字，沒有別的。

## 字串交給誰

> **TBD-by-user**：收件人與保存期限都還沒定，由使用者確認後填入，確認前不要把這份說明發出去。

- 收件人：**TBD-by-user**（草案：私訊邀請你試玩的 SITCON 2027 開發組成員）。不要貼在公開頻道或群組。
- 字串只用來校準：算四軸的 scale 兩端與門檻、六個程式特徵的平均與標準差，以及名人配對和 16 型的分布。
- 報告只放彙總數字；樣本少於 5 份時連彙總都不放進 repo。個別字串不 commit、不公開。
- 保存期限：**TBD-by-user**（草案：門檻定案後刪除）。

想反悔的話，聯絡同一個收件人，我們就把你的字串刪掉，之後重算。
