// Markdown for docs/calibration/report.md (and the local-only report of the real samples).

import {
  CONCENTRATED_SHARE,
  FIT_ITERATIONS,
  FIT_RATE,
  outcomeChecks,
  SIMILARITY_TARGETS,
  type Check,
  type Holdout,
  SCALE_QUANTILES,
  MIN_REAL_SAMPLES,
  type Analysis,
  type CelebrityResult,
} from './analyze.ts'
import type { Rejected } from './samples.ts'
import { CELEBRITY_BIAS_BOUND } from './workspace.ts'
import type { Summary } from './stats.ts'

const pct = (x: number): string => (Number.isFinite(x) ? `${(100 * x).toFixed(1)}%` : '–')
const num = (x: number, d = 0): string => (Number.isFinite(x) ? x.toFixed(d) : '–')
const share = (k: number, n: number): string => `${k} (${pct(n ? k / n : NaN)})`
const spread = (s: Summary, d = 0): string =>
  [s.p10, s.p25, s.median, s.p75, s.p90].map((x) => num(x, d)).join(' / ')

export interface DatasetRow {
  set: string
  description: string
  files: number
  rejected: Rejected[]
  analysis: Analysis
}

function celebritySection(
  c: CelebrityResult,
  before: CelebrityResult,
  a: Analysis,
  small: boolean,
): string[] {
  const lines = [
    '### Celebrity match',
    '',
    `Users whose story 1.10 plays: ${c.n}. Matcher: the production rule (G2 mean-impute, cosine over six z, ties by id) ranked by score = cosine + CELEBRITY_BIAS. "After" uses the calibrated μ/σ, the fitted bias and the new similarity anchors; "before" uses the constants currently in calibration.ts.`,
    '',
    '| # | id | name | bias | top-1 | in top-3 | top-1 before |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...c.rows.slice(0, 10).map((r, i) => {
      const b = before.rows.find((x) => x.id === r.id)!
      return `| ${i + 1} | ${r.id} | ${r.name} | ${r.bias >= 0 ? '+' : ''}${r.bias.toFixed(3)} | ${share(r.top1, c.n)} | ${share(r.top3, c.n)} | ${share(b.top1, before.n)} |`
    }),
    '',
    `Top-1 share: max ${pct(c.maxShare)} after (before ${pct(before.maxShare)}); celebrities never anyone's top match: ${c.unreachable.length} after (${c.unreachable.join(', ') || 'none'}), ${before.unreachable.length} before.`,
    '',
  ]
  if (small) {
    lines.push(
      `With ${c.n} user${c.n === 1 ? '' : 's'} one person is already ${pct(1 / Math.max(1, c.n))}; shares are not meaningful below ${MIN_REAL_SAMPLES}.`,
      '',
    )
    return lines
  }
  lines.push(
    '#### Hubness correction (CELEBRITY_BIAS)',
    '',
    `In six dimensions a few celebrity profiles sit in directions many users point to and win far more often; others are never anyone's nearest (PLAN anticipates reweighting). The fit starts every offset at 0 and moves it toward the uniform share 1/${c.rows.length} (bias += ${FIT_RATE} × (1/${c.rows.length} − share)), then re-centred (ranking depends only on differences) and clamped to ±${CELEBRITY_BIAS_BOUND} so nobody is pushed onto a clearly mismatched profile; it is deterministic and keeps the best of ${FIT_ITERATIONS} iterations (smallest max share, then fewest unreachable). Best iterate: ${a.fit.iterations}; bound binding: ${a.fit.bound ? 'yes' : 'no'}.`,
    '',
    '| id | bias | top-1 after |',
    '| --- | --- | --- |',
    ...[...c.rows]
      .sort((x, y) => x.bias - y.bias || (x.id < y.id ? -1 : 1))
      .map(
        (r) =>
          `| ${r.id} | ${r.bias >= 0 ? '+' : ''}${r.bias.toFixed(3)} | ${share(r.top1, c.n)} |`,
      ),
    '',
    '#### Similarity mapping (SIMILARITY_ANCHORS)',
    '',
    `The card shows "風格相似度" = piecewise-linear map of the clamped score (cosine + bias) through [score, ‰] anchors. Rank and display use the same score, so the three cards always read in descending order. Before: 500 + 500·cos, which put almost everyone's top match between ${num(before.similarity.p10)}‰ and ${num(before.similarity.p90)}‰ and made the number say little. After: the top-1 score percentiles p5 / p50 / p95 map to ${SIMILARITY_TARGETS.map(([, v]) => `${v}‰`).join(' / ')}, so a typical top match reads about 80% and the spread is visible.`,
    '',
    `Anchors: ${a.anchors.map(([x, y]) => `[${x}, ${y}]`).join(', ')}. Top-1 score p10 / p25 / p50 / p75 / p90: ${spread(c.topScore, 3)}. Displayed top-1 ‰ after: ${spread(c.similarity)} (before ${spread(before.similarity)}). Display follows rank for every user: ${c.displayFollowsRank ? 'yes' : 'NO'}.`,
    '',
  )
  return lines
}

export function analysisMarkdown(a: Analysis, heading: string, small: boolean): string {
  const lines: string[] = [`## ${heading}`, '']
  lines.push(
    '### Four persona axes',
    '',
    `Users whose story 2.5 plays from data (agent module, transcript messages ≥ 30): ${a.personaEligible}. Position = mbti.json \`position\` rule on the data alone; the semantic mix only touches the user's own card (PLAN) and is not part of the threshold.`,
    '',
    '#### Scale ends',
    '',
    `Each input goes through its mbti.json \`transform\` (log10p1 = log10(1 + x), for heavy-tailed lengths and counts; none = linear), then maps from lo..hi to 0..1 and is clipped outside, so values beyond the ends all look the same. Proposed ends = p${100 * SCALE_QUANTILES[0]} / p${100 * SCALE_QUANTILES[1]} of the raw values, taken in the transformed space and mapped back (percentiles commute with a monotone transform, so these are the same raw numbers; the transform only matters for the mapping between the ends). Clipped = share strictly beyond an end (a value exactly at an end still maps to 0 or 1 without loss).`,
    '',
    '| axis | input | transform | p10 / p25 / p50 / p75 / p90 | scale before | clipped before (< lo / > hi) | scale proposed | clipped after (< lo / > hi) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...a.axes.flatMap((x) =>
      x.inputs.map(
        (i) =>
          `| ${x.code} | ${i.raw} | ${i.proposed.log ? 'log10p1' : 'linear'} | ${spread(i.summary)} | ${i.lo}..${i.hi} | ${pct(i.atLo)} / ${pct(i.atHi)} | ${i.proposed.kept ? `${i.lo}..${i.hi} (kept: too little data)` : `**${i.proposed.lo}..${i.proposed.hi}**`} | ${pct(i.atLoAfter)} / ${pct(i.atHiAfter)} |`,
      ),
    ),
    '',
    '#### Thresholds',
    '',
    'Threshold after = median position with the proposed scale ends (transforms as in mbti.json), rounded. "Before" is the current scales and threshold.',
    '',
    '| axis | n | threshold before | threshold after | position before p10 / p25 / p50 / p75 / p90 | position after | high letter before → after |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...a.axes.map(
      (x) =>
        `| ${x.code} (${x.low}/${x.high}) | ${x.n} | ${x.provisional} | **${x.calibrated}** | ${spread(x.positionsBefore)} | ${spread(x.positions)} | ${pct(x.highShare.provisional)} → ${pct(x.highShare.calibrated)} |`,
    ),
    '',
    '### Six coding-persona features',
    '',
    `Users whose story 1.10 plays (git module, commits ≥ 30): ${a.celebrityEligible}. μ = mean, σ = sample standard deviation, both after \`transform\`.`,
    '',
    '| feature | transform | n | μ before | σ before | μ after | σ after | median | note |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...a.features.map(
      (f) =>
        `| ${f.feature} | ${f.transform} | ${f.n} | ${f.provisional.mu} | ${f.provisional.sigma} | **${f.calibrated.mu}** | **${f.calibrated.sigma}** | ${num(f.median, 3)} | ${f.note ?? ''} |`,
    ),
    '',
    ...celebritySection(a.celebrity, a.celebrityProvisional, a, small),
    '### 16 types',
    '',
    `Same ${a.types.n} users as the axes. "After" uses the proposed scale ends and thresholds. Concentrated = above ${pct(CONCENTRATED_SHARE)} (twice uniform).`,
    '',
    '| type | before | after |',
    '| --- | --- | --- |',
    ...a.types.codes.map(
      (c) =>
        `| ${c} | ${share(a.types.provisional[c]!, a.types.n)} | ${share(a.types.calibrated[c]!, a.types.n)} |`,
    ),
    '',
    `Empty after calibration: ${a.types.empty.length ? a.types.empty.join(', ') : 'none'}. Concentrated: ${a.types.concentrated.length ? a.types.concentrated.join(', ') : 'none'}.`,
    '',
  )
  return lines.join('\n')
}

export interface ReportInput {
  date: string
  command: string
  datasets: DatasetRow[]
  /** Which dataset the patch and the main analysis come from. */
  basis: string
  realCount: number
  /** Real samples are too few to print without identifying the volunteer. */
  realPrivate: string | null
  patchPaths: { calibration: string; mbti: string }
  /** "synthetic": G3 calibrates on the synthetic basis (user decision); "real"; or "check". */
  mode: 'synthetic' | 'real' | 'check'
  /** Generator description for a synthetic basis. */
  synthetic: string | null
  /** Fitted constants applied to another synthetic sample. */
  holdout: { description: string; result: Holdout } | null
}

function checksMarkdown(checks: readonly Check[]): string[] {
  return [
    '| check | target | result | |',
    '| --- | --- | --- | --- |',
    ...checks.map(
      (c) => `| ${c.check} | ${c.target} | ${c.value} | ${c.pass ? 'pass' : '**FAIL**'} |`,
    ),
    '',
  ]
}

export function reportMarkdown(r: ReportInput): string {
  const basis = r.datasets.find((d) => d.set === r.basis)!
  const checks = outcomeChecks(basis.analysis, r.holdout?.result ?? null)
  const lines = [
    '# D1 calibration report',
    '',
    `Generated by \`tools/calibrate\` on ${r.date}. Command:`,
    '',
    '```sh',
    r.command,
    '```',
    '',
  ]
  if (r.mode === 'synthetic')
    lines.push(
      `**Status: calibrated (synthetic, ${r.date}).** G3 was decided by the user on 2026-12-05: calibrate on synthetic data, no volunteers. The constants below are applied to \`packages/model/src/calibration.ts\` and \`packages/content/data/mbti.json\`. The play-test path (\`docs/calibration/volunteer.md\`, \`--real\`) stays for a later re-calibration on real strings.`,
      '',
      '## Outcome checks',
      '',
      ...checksMarkdown(checks),
    )
  lines.push(
    '## Data',
    '',
    '| dataset | what | files | decoded | rejected | story 1.10 plays | story 2.5 plays |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...r.datasets.map(
      (d) =>
        `| ${d.set} | ${d.description} | ${d.files} | ${d.analysis.samples} | ${d.rejected.length ? d.rejected.map((x) => x.error).join(', ') : 0} | ${d.analysis.celebrityEligible} | ${d.analysis.personaEligible} |`,
    ),
    '',
  )
  if (r.mode === 'synthetic')
    lines.push(
      '## Limitation',
      '',
      `Synthetic users are a model of the audience, not the audience. The generator below encodes our assumptions (archetype mix, medians, spreads, correlations), anchored on one real sample; the thresholds and μ/σ inherit those assumptions. Thresholds are medians, so the letter split stays near 50/50 whatever the scale, and the hubness fit and the similarity anchors depend on the shape of the population more than on its centre. Rerun with real strings (\`--real\`, at least ${MIN_REAL_SAMPLES}) when they exist.`,
      '',
    )
  else if (r.realCount < MIN_REAL_SAMPLES)
    lines.push(
      '## Limitation',
      '',
      `Only ${r.realCount} real sample${r.realCount === 1 ? '' : 's'} (fewer than ${MIN_REAL_SAMPLES}). The numbers below are **not a calibration**; the patch is computed from the \`${r.basis}\` dataset to show the pipeline end to end and marks every value as provisional.`,
      '',
    )
  if (r.synthetic) lines.push(r.synthetic)
  if (r.realPrivate)
    lines.push(
      '## Real samples',
      '',
      `${r.realPrivate} Per-sample numbers would identify the volunteer, so this report prints only the counts above; the full analysis of the real set is in the local-only report \`evidence/D1/report-real.md\` (not committed).`,
      '',
    )
  else {
    const real = r.datasets.find((d) => d.set === 'real')
    if (real && r.basis !== 'real')
      lines.push(
        analysisMarkdown(real.analysis, 'Real samples', real.analysis.samples < MIN_REAL_SAMPLES),
      )
  }
  lines.push(
    analysisMarkdown(
      basis.analysis,
      `Analysis: ${basis.set} (${basis.description})`,
      basis.set === 'real' && r.realCount < MIN_REAL_SAMPLES,
    ),
  )
  if (r.holdout) {
    const h = r.holdout.result
    lines.push(
      '## Held-out check',
      '',
      `The fitted constants (μ/σ, scale ends, thresholds, bias, anchors) applied unchanged to ${r.holdout.description}: ${h.celebrity.n} users with story 1.10, ${h.types.n} with story 2.5. Guards against fitting the bias and thresholds to one sample's noise.`,
      '',
      `Celebrity top-1 share max ${pct(h.celebrity.maxShare)} (${h.celebrity.rows[0]!.id}); unreachable: ${h.celebrity.unreachable.length ? h.celebrity.unreachable.join(', ') : 'none'}. Displayed top-1 ‰ p10 / p25 / p50 / p75 / p90: ${spread(h.celebrity.similarity)}.`,
      '',
      '| type | held out |',
      '| --- | --- |',
      ...h.types.codes.map((c) => `| ${c} | ${share(h.types.calibrated[c]!, h.types.n)} |`),
      '',
    )
  }
  lines.push(
    '## Patches',
    '',
    `- \`${r.patchPaths.calibration}\`: \`packages/model/src/calibration.ts\`: \`USER_FEATURE_STATS\` μ/σ, \`SIMILARITY_ANCHORS\`, \`CELEBRITY_BIAS\`.`,
    `- \`${r.patchPaths.mbti}\`: \`packages/content/data/mbti.json\`: the \`lo\`/\`hi\` of all eight axis inputs and the four \`threshold.value\`.`,
    '',
    r.mode === 'synthetic'
      ? 'Applied in the same change as this report (the patches show the diff against the constants before G3). Unchanged on purpose: `SCORE_CUTS` (normal quintiles of the calibrated z, display only), `DAYTIME_HOURS`, the story skip `THRESHOLDS`, and `collab` μ/σ (strings carry no GitHub data).'
      : 'Not applied. Rerun on real strings, review, then `git apply docs/calibration/*.patch` and update the tests pinned to the old constants.',
    '',
  )
  return lines.join('\n')
}
