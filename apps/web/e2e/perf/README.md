# Performance budget and real-device measurement

`budget.json` is the D2 budget. Two places read it:

- `e2e/d2-perf.spec.ts` (Pixel 7, Chromium) checks it on every e2e run: home initial JS
  (gzip), home LCP and TBT under Lighthouse's mobile throttling (median of 3), and 30 s of
  story playback under a 4x CPU slowdown with a Chrome trace. The playback probe taps on (→)
  after 2.5 s on every page and lets the first act card end on its own, so it sees at least 8
  switches whatever the frame rate; `switchTo` in the report says where each switch went. Both
  budgets are enforced (P3 removed the `test.fail` marks).
- `apps/web/lighthouserc.json` holds the same numbers for D4's Lighthouse CI run
  (`.github/workflows/e2e.yml`). LHCI resolves `staticDistDir` against the working directory,
  and the action runs from the repo root, so the path is `./apps/web/dist`; the action uploads
  the reports as an artifact. To run it locally, from the repo root, after a production build:
  `npx @lhci/cli autorun --config=apps/web/lighthouserc.json --upload.target=filesystem
  --upload.outputDir=evidence/D2/lighthouse`.

```sh
scripts/heavy.sh pnpm --filter web exec playwright test d2-perf --project="Pixel 7" --workers=1
```

The report is written to `evidence/D2/perf/report.json`, and the trace to
`evidence/D2/perf/playback-trace.json`, which opens in Chrome DevTools > Performance.

The CI machine has no GPU, so WebGL runs on SwiftShader and its frame times are a CPU worst
case. The suite asserts mean frame time only with `PERF_STRICT_FPS=1`. Real fps is measured
on phones (G4).

## G4: fps on iOS Safari and Android Chrome

1. Open the deployed app on the phone. Use the normal build, not a lab build. Paste a string
   and start the stories. Turn off Low Power Mode and battery saver. Let the phone cool down
   first.
2. Load `fps-probe.js` into the page:
   - **Android Chrome:** connect over USB, open `chrome://inspect` on a desktop, inspect the
     tab, and paste the file into the console.
   - **iOS Safari:** turn on Settings > Safari > Advanced > Web Inspector, connect to a Mac,
     choose Safari > Develop > (phone) > (tab), and paste the file into the console.
   - **Either:** make a bookmarklet from `javascript:` followed by the file's contents.
3. Let the stories play for 30 s. Tap through interactive pages as a reader would.
4. The probe shows fps, mean, p95 and dropped frames in the top-left corner. It also logs a
   JSON report as `[fps-probe]` and keeps it in `window.__fpsProbe`.
5. Record one report per device and browser, plus one with Reduce Motion on.
   The budget is a mean frame time of 18 ms or less (about 55 fps).

The probe sends nothing anywhere. Reload the page to remove it.
