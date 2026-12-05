# tools/calibrate

D1 calibration. Reads a folder of SC42 strings (one volunteer per file), decodes them with the
production codec, and computes:

- the four Agent-persona axes: proposed scale ends (lo/hi) for all eight raw inputs at their
  p5/p95 (taken in log10(1 + x) space for inputs whose mbti.json `transform` is `log10p1`,
  today `agent 14.0` and `agent 14.1`), the clipped share before and after, the data-only
  position (mbti.json `position` rule with its transforms, no semantic mix) under the proposed
  ends, and its median as the new threshold;
- μ and σ (mean, sample SD, after `transform`) of the six coding-persona features;
- the celebrity-match distribution with the production matcher (G2 mean-impute): top 10, top-1
  similarity spread, and a reweighting suggestion for any celebrity above 15% top-1;
- the 16-type distribution before and after: empty types and types above 2/16.

It writes `docs/calibration/report.md` plus two patches against the live files:
`calibration.ts.patch` (`USER_FEATURE_STATS`, `SIMILARITY_ANCHORS`, `CELEBRITY_BIAS`) and
`mbti.json.patch` (the eight `lo`/`hi` and the four `threshold.value`). It never edits the targets
itself; `git apply docs/calibration/*.patch` does. A rerun on the same data gives empty patches.

G3 (user decision, 2026-12-05) calibrated on synthetic users (`--mode synthetic`) and the patches
are applied; the report starts with the outcome checks (16 types between 1% and 20%, celebrity
top-1 share <= 6% with all 42 reachable, axis clipping <= 5% per end), repeated on a held-out set.
The real-sample path (`--real`, at least 30 strings) stays for a later re-calibration.

Celebrity hubness: `fitBias` moves a per-celebrity offset on the cosine toward the uniform top-1
share, re-centred and clamped to ±`CELEBRITY_BIAS_BOUND` (0.08); the card's similarity maps the same
biased score through `SIMILARITY_ANCHORS` (top-1 score p5 / p50 / p95 -> 600 / 800 / 950 permille), so
display order always follows rank.

```sh
tools/calibrate/calibrate.sh fixtures --out evidence/D1/samples/fixtures   # A0 fixtures as strings
tools/calibrate/calibrate.sh synth --out evidence/D1/samples/synthetic3000 --n 3000 --seed 2027
tools/calibrate/calibrate.sh synth --out evidence/D1/samples/holdout3000 --n 3000 --seed 2028
tools/calibrate/calibrate.sh run --real evidence/D1/samples/real \
  --control evidence/D1/samples/synthetic3000 --holdout evidence/D1/samples/holdout3000 \
  --mode synthetic --private-report evidence/D1/report-real.md
pnpm exec vitest run --maxWorkers=3 --project calibrate
```

Rules the tool follows:

- **Fewer than 30 real samples**: the report says so, and the patches come from the control set,
  marked as a pipeline check with every value still provisional.
- **Fewer than 5 real samples**: the committed report prints only their count; per-sample numbers
  go to `--private-report` (keep it under `evidence/`, which is not committed).
- `collab` needs the GitHub snapshot, which strings do not carry, so it always stays provisional.

## Synthetic data

`synth` draws each user from a mixture of four archetypes (student 35%, heavy agent user 25%,
light user 20%, git-only 20%) with log-normal counts and lengths, logit-normal shares,
zero-inflated plan-mode and spec rates, and shared latent factors for plausible correlations
(night owl, prolific, long-form, planner). The heavy agent user is anchored on the one real sample.
GitHub fields (collab) are not in SC42 strings, so `synth` writes them to a hidden `.github.json`
beside the strings, and `.manifest.json` records n and seed. Every parameter is in `src/synth.ts`
and printed in the report.

## Running without a build

`tools/calibrate` is not a pnpm package, so it adds no lockfile importer. `calibrate.sh` runs
`src/cli.ts` with Node 24's `--experimental-transform-types` and a resolve hook
(`src/hooks.mjs`) that adds the `.ts` the workspace sources leave out of their imports. The
sources are imported by relative path from `src/workspace.ts`.
