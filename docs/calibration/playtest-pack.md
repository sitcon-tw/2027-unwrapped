# 試玩包與校準流程（給籌備團隊）

志願者看的是 [`volunteer.md`](volunteer.md)。這份是發包、收字串、重跑校準的步驟。

## 1. 做 tarball（不發布）

在 repo 根目錄：

```sh
scripts/heavy.sh pnpm --filter @sitcon/unwrapped build
mkdir -p evidence/D1/pack
(cd packages/collector && npm pack --pack-destination ../../evidence/D1/pack)
sha256sum evidence/D1/pack/sitcon-unwrapped-*.tgz
```

`dist/cli.js` 是單檔 bundle，沒有執行期依賴，tarball 約 104 kB。D1 在 `9e0a67d` 上做的 `sitcon-unwrapped-0.0.0.tgz` 的 sha256 是 `b9859a18eb2ffe3148f4a4f8f3567f025d3adc87e8b4629f96fcf601482d02bf`；發給志願者時一併附上 sha256。`volunteer.md` 裡的收件人與保存期限標成 TBD-by-user，使用者確認前不要發出去。

已知行為：

- `npx ./sitcon-unwrapped-0.0.0.tgz …` 必須在不屬於任何 npm 專案的資料夾裡跑。在這個 repo 裡面跑，npm 會把相對路徑解析到 workspace 根目錄，結果是 `ENOENT`。
- collect 結束時提示 `npx @sitcon/unwrapped finalize`。套件上 npm 之前，這行會失敗，所以 volunteer.md 改寫成 tarball 路徑。

## 2. 收字串

每位志願者一個檔案，放在**不進 git** 的資料夾，例如 `evidence/D1/samples/real/`（`evidence/` 已在 `.gitignore`）。檔名不要用真名；檔案內容只要含有 `SC42.` 字串就行，前後多貼了文字也沒關係。

## 3. 重跑校準

```sh
tools/calibrate/calibrate.sh run \
  --real evidence/D1/samples/real \
  --control evidence/D1/samples/fixtures --control evidence/D1/samples/synthetic \
  --private-report evidence/D1/report-real.md
```

產出 `docs/calibration/report.md`、`calibration.ts.patch`、`mbti.json.patch`（八個輸入的 scale 兩端 lo／hi 與四個門檻）。真人樣本達到 30 份，patch 就改從真人資料計算，並把門檻標成定案（`provisional: false`）；不到 30 份，patch 來自對照資料，所有數值都標為暫定。對照資料的產生方式見 [`tools/calibrate/README.md`](../../tools/calibrate/README.md)。

G3（2026-12-05）決定先不套用：一份真人樣本不算校準，合成資料只是重複我們自己的假設，所以暫定常數維持到有真人試玩樣本為止。有了樣本就重跑，新的 patch 通過審查後，在 repo 根目錄執行 `git apply docs/calibration/*.patch`，再更新受影響的測試：`packages/model` 的 fixture snapshot，以及 `celebrity.test.ts` 裡假設 μ = 2.3（200 commits 時 z ≈ 0）的那一條。

## 4. 發布到 npm `next` tag（需要使用者同意，本任務不執行）

只有在使用者明確同意之後才執行。版本號由使用者決定，下面的 `0.1.0-next.0` 只是示意。

```sh
cd packages/collector
npm version 0.1.0-next.0 --no-git-tag-version
cd ../..
scripts/heavy.sh pnpm --filter @sitcon/unwrapped build
cd packages/collector
npm publish --dry-run --tag next --access public   # 先看要上傳哪些檔案
npm publish --tag next --access public
npm dist-tag ls @sitcon/unwrapped                  # 確認 latest 沒有被動到
```

發布後，志願者可以改用 `npx @sitcon/unwrapped@next collect …`，volunteer.md 的指令也要一起改。
