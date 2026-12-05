// Markdown for docs/calibration/report.md (and the local-only report of the real samples).

import {
  CONCENTRATED_SHARE,
  HOT_SHARE,
  MIN_REAL_SAMPLES,
  type Analysis,
  type CelebrityResult,
} from './analyze.ts'
import type { Rejected } from './samples.ts'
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

function celebritySection(c: CelebrityResult, before: CelebrityResult, small: boolean): string[] {
  const lines = [
    '### Celebrity match',
    '',
    `Users whose story 1.10 plays: ${c.n}. Matcher: the production rule (G2 mean-impute, cosine over six z, ties by id) with the calibrated μ/σ; the "before" column uses the provisional μ/σ.`,
    '',
    '| # | id | name | top-1 | in top-3 | top-1 before |',
    '| --- | --- | --- | --- | --- | --- |',
    ...c.rows.slice(0, 10).map((r, i) => {
      const b = before.rows.find((x) => x.id === r.id)!
      return `| ${i + 1} | ${r.id} | ${r.name} | ${share(r.top1, c.n)} | ${share(r.top3, c.n)} | ${share(b.top1, before.n)} |`
    }),
    '',
    `Distinct top-1 celebrities: ${c.rows.filter((r) => r.top1 > 0).length} of ${c.rows.length}. Never in anyone's top 3: ${c.rows.filter((r) => r.top3 === 0).length}.`,
    '',
    `"風格相似度" of each user's top match (‰, p10 / p25 / median / p75 / p90): ${spread(c.similarity)}. The card formula stays 500 + 500·cos (decision of 2026-12-05).`,
    '',
    `**Hot-match check (top-1 > ${pct(HOT_SHARE)}).**`,
    '',
  ]
  if (small)
    lines.push(
      `Skipped: with ${c.n} user${c.n === 1 ? '' : 's'} one person is already ${pct(1 / Math.max(1, c.n))}; the check is not meaningful below ${MIN_REAL_SAMPLES}.`,
      '',
    )
  else if (c.hot.length === 0)
    lines.push('No celebrity is above the limit. No reweighting needed.', '')
  else
    lines.push(
      '',
      '| id | top-1 | most extreme feature (z) | suggested shrink | top-1 after |',
      '| --- | --- | --- | --- | --- |',
      ...c.hot.map(
        (h) =>
          `| ${h.id} ${h.name} | ${pct(h.share)} | ${h.feature} (${num(h.z, 2)}) | ${h.factor === null ? 'none down to ×0.3: review the profile' : `×${h.factor}`} | ${h.shareAfter === null ? '–' : pct(h.shareAfter)} |`,
      ),
      '',
      'Suggestion: multiply that one z of the celebrity profile by the factor (only the matcher; the card scores stay), recompute, and rerun this report. The shrink is the smallest that brings the celebrity to the limit with everyone else fixed.',
      '',
    )
  return lines
}

export function analysisMarkdown(a: Analysis, heading: string, small: boolean): string {
  const lines: string[] = [`## ${heading}`, '']
  lines.push(
    '### Four persona axes',
    '',
    `Users whose story 2.5 plays from data (agent module, transcript messages ≥ 30): ${a.personaEligible}. Position = mbti.json \`position\` rule on the data alone; the semantic mix only touches the user's own card (PLAN) and is not part of the threshold. Threshold = median position, rounded.`,
    '',
    '| axis | n | threshold before | threshold after (median) | position p10 / p25 / p50 / p75 / p90 | high letter before → after |',
    '| --- | --- | --- | --- | --- | --- |',
    ...a.axes.map(
      (x) =>
        `| ${x.code} (${x.low}/${x.high}) | ${x.n} | ${x.provisional} | **${x.calibrated}** | ${spread(x.positions)} | ${pct(x.highShare.provisional)} → ${pct(x.highShare.calibrated)} |`,
    ),
    '',
    'Raw inputs (agent 14.x). The scale maps lo..hi to 0..1 and clips outside it; a large clipped share means the scale ends need moving too, not just the threshold.',
    '',
    '| axis | input | scale lo..hi | p10 / p25 / p50 / p75 / p90 | ≤ lo | ≥ hi |',
    '| --- | --- | --- | --- | --- | --- |',
    ...a.axes.flatMap((x) =>
      x.inputs.map(
        (i) =>
          `| ${x.code} | ${i.raw} | ${i.lo}..${i.hi} | ${spread(i.summary)} | ${pct(i.atLo)} | ${pct(i.atHi)} |`,
      ),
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
    ...celebritySection(a.celebrity, a.celebrityProvisional, small),
    '### 16 types',
    '',
    `Same ${a.types.n} users as the axes. "After" uses the calibrated thresholds. Concentrated = above ${pct(CONCENTRATED_SHARE)} (twice uniform).`,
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
}

export function reportMarkdown(r: ReportInput): string {
  const basis = r.datasets.find((d) => d.set === r.basis)!
  const lines = [
    '# D1 calibration report',
    '',
    `Generated by \`tools/calibrate\` on ${r.date}. Command:`,
    '',
    '```sh',
    r.command,
    '```',
    '',
    '## Data',
    '',
    '| dataset | what | files | decoded | rejected | story 1.10 plays | story 2.5 plays |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...r.datasets.map(
      (d) =>
        `| ${d.set} | ${d.description} | ${d.files} | ${d.analysis.samples} | ${d.rejected.length ? d.rejected.map((x) => x.error).join(', ') : 0} | ${d.analysis.celebrityEligible} | ${d.analysis.personaEligible} |`,
    ),
    '',
  ]
  if (r.realCount < MIN_REAL_SAMPLES)
    lines.push(
      '## Limitation',
      '',
      `Only ${r.realCount} real sample${r.realCount === 1 ? '' : 's'} (fewer than ${MIN_REAL_SAMPLES}). The medians and spreads below are **not a calibration**. As the spec requires, the tool was also run on synthetic data as a control; the patch is computed from the \`${r.basis}\` dataset to show the pipeline end to end and marks every value as provisional. Rerun with at least ${MIN_REAL_SAMPLES} play-test strings before G3 accepts final numbers.`,
      '',
      'The synthetic users are drawn around the provisional constants themselves, so on them the thresholds land near 500 and the μ/σ near the guesses by construction. What the control run does show: the decoder, the eligibility rules, the matcher and the type split behave on a few hundred users, and how concentrated the celebrity match and the 16 types are when the population looks like our guesses.',
      '',
    )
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
      lines.push(analysisMarkdown(real.analysis, 'Real samples', true))
  }
  lines.push(
    analysisMarkdown(
      basis.analysis,
      `Analysis: ${basis.set} (${basis.description})`,
      basis.set === 'real' && r.realCount < MIN_REAL_SAMPLES,
    ),
    '## Patches',
    '',
    `- \`${r.patchPaths.calibration}\`: \`USER_FEATURE_STATS\` μ/σ in \`packages/model/src/calibration.ts\`.`,
    `- \`${r.patchPaths.mbti}\`: the four \`threshold.value\` in \`packages/content/data/mbti.json\` (the axis thresholds live there, not in calibration.ts).`,
    '',
    'Apply after G3, from the repository root: `git apply docs/calibration/*.patch`, then update the tests pinned to the old constants (the `packages/model` fixture snapshots and the volume z test in `celebrity.test.ts`). Unchanged on purpose: `SCORE_CUTS` (normal quintiles, display only), `similarityPermille` (500 + 500·cos), `DAYTIME_HOURS`, `PROVISIONAL`.',
    '',
  )
  return lines.join('\n')
}
