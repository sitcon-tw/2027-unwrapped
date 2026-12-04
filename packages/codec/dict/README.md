# SC42 字典

collector 把名稱換成 id 寫進 payload，網站用同一份字典換回名稱。所有字典都跟著 codec 套件發布，collector 與 web 共用。

| 檔案              | 內容                                                                                                                                                               | id 規則                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `commands.json`   | 常用 shell 指令（約 500 個）                                                                                                                                       | 從 1 起算；字典外的指令以字串存（≤ 24 bytes） |
| `languages.json`  | 語言：`key`、顯示名稱、首次公開年份 `born`                                                                                                                         | 0 = other                                     |
| `extensions.json` | 小寫副檔名（不含點）或完整檔名 → 語言 id                                                                                                                           | 只在 collector 端用，不進 payload             |
| `models.json`     | 模型族：`match` 是對小寫 model id 的 glob；`priority` 大者先比                                                                                                     | 0 = other                                     |
| `tools.json`      | agent 工具名稱歸類，`mcp__*` 一律最後比對                                                                                                                          | 0 = other                                     |
| `agents.json`     | Claude Code、Codex 等；`name` 就是 C 卡「來自 [agent] 的評價」顯示的字                                                                                             | 0 = none                                      |
| `codes.json`      | 所有分類代碼，分節：`anger`、`collab`、`question`、`leakLevel`、`leakType`、`leakSource`、`source`、`module`、`relationship`、`place`、`shell`、`axis`、`cardKind` | 每節各自一個 id 空間                          |

## 規則

1. **append-only**：只能在最後新增，id 永不重用、永不改語意。要淘汰一個項目，加 `"deprecated": true`，不要刪。
2. **有變動就升 `version`**：每個檔案各自一個整數 `version`。collector 把用到的版本寫進 `meta[7]`（順序：commands、extensions、languages、models、tools、agents、codes）。
3. **`code` 字串穩定**：`codes.json` 的 `code`（例如 `I_DIDNT_ASK`）是 rubric 與 label 檔裡用的值，和 id 一樣不能改。`label`、`example`、`description` 只是參考用字；畫面上的文案一律在 `packages/content/copy`。
4. **比對規則**：
   - 指令：取第一個 token，剝掉 `sudo`、`doas`、`env`、`time`、`nohup`、`command`、`builtin` 前綴後完全比對（區分大小寫）。
   - 打錯字：不在字典裡、和字典中前 200 名常用指令的編輯距離 ≤ 2。`sl` 刻意不在字典裡，留給「ls 打成 sl」。
   - 模型：小寫後依 `priority`（大先）再依 id 順序找第一個符合的 glob；都不符合 = 0。
   - 工具：先完全比對 `match`，再比 glob；`mcp__*` 是最後的 catch-all。
   - 副檔名：先比完整檔名（`Dockerfile`、`Makefile`），再比小寫副檔名。歧義的副檔名固定解讀：`.m` → Objective-C、`.v` → Verilog、`.h` → C。
5. **語言誕生年**：`born` 是維基百科 infobox 的「First appeared／Initial release」年份（同時列出內部與公開日期時取公開的那個；沒有 infobox 才用首次公開發表），技術年齡用；A4a 的資料表可以補出處或更細的工具年份，但不能改這裡的 id。

## 誰會改這裡

只有 A0 擁有這個資料夾。其他任務需要新的 id，先用 Orca `ask` coordinator，由 A0（或 coordinator 指派的人）append。
