# tools/calibrate

D1 calibration. Reads a folder of SC42 strings (one volunteer per file), decodes them with the
production codec, and computes:

- the four Agent-persona axes: proposed scale ends (lo/hi) for all eight raw inputs at their
  p5/p95 (heavy-tailed inputs `agent 14.0` and `agent 14.1` in log10(1 + x) space), the clipped
  share before and after, the data-only position (mbti.json `position` rule, no semantic mix)
  under the proposed ends, and its median as the new threshold. A log mapping for the
  heavy-tailed inputs needs a model change, which the report describes instead of patching;
- μ and σ (mean, sample SD, after `transform`) of the six coding-persona features;
- the celebrity-match distribution with the production matcher (G2 mean-impute): top 10, top-1
  similarity spread, and a reweighting suggestion for any celebrity above 15% top-1;
- the 16-type distribution before and after: empty types and types above 2/16.

It writes `docs/calibration/report.md` plus two patches, `calibration.ts.patch`
(`USER_FEATURE_STATS`) and `mbti.json.patch` (the eight `lo`/`hi` and the four
`threshold.value`). It never edits those targets. G3 (2026-12-05) keeps the provisional constants
until real play-test samples exist; the patches are applied only after a rerun on real data.

```sh
tools/calibrate/calibrate.sh fixtures --out evidence/D1/samples/fixtures   # A0 fixtures as strings
tools/calibrate/calibrate.sh synth --out evidence/D1/samples/synthetic --n 300 --seed 42
tools/calibrate/calibrate.sh run --real evidence/D1/samples/real \
  --control evidence/D1/samples/fixtures --control evidence/D1/samples/synthetic \
  --private-report evidence/D1/report-real.md
pnpm exec vitest run --maxWorkers=3 --project calibrate
```

Rules the tool follows:

- **Fewer than 30 real samples**: the report says so, and the patches come from the control set,
  marked as a pipeline check with every value still provisional.
- **Fewer than 5 real samples**: the committed report prints only their count; per-sample numbers
  go to `--private-report` (keep it under `evidence/`, which is not committed).
- `collab` needs the GitHub snapshot, which strings do not carry, so it always stays provisional.

## Synthetic data

`synth` starts every user from the A0 `full` fixture, redraws commits (log-normal around 200),
the git features 9–13 and the eight agent axis inputs around the provisional constants (with a
shared "chatty" factor for ENERGY and a "planner" factor for PROCESS), drops the agent module for
20%, and repairs the codec's cross-field invariants so every string validates. It is a control
for the pipeline, not a model of real people: thresholds land near 500 on it by construction.

## Running without a build

`tools/calibrate` is not a pnpm package, so it adds no lockfile importer. `calibrate.sh` runs
`src/cli.ts` with Node 24's `--experimental-transform-types` and a resolve hook
(`src/hooks.mjs`) that adds the `.ts` the workspace sources leave out of their imports. The
sources are imported by relative path from `src/workspace.ts`.
