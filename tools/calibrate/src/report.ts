// Markdown for docs/calibration/report.md (and the local-only report of the real samples).

import {
  CONCENTRATED_SHARE,
  HOT_SHARE,
  LOG_INPUTS,
  SCALE_QUANTILES,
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

/** What a log mapping for LOG_INPUTS would change, and the exact model edit it needs. */
function logMappingSection(a: Analysis): string[] {
  const rows = a.axes.filter((x) => x.logMapping.applies)
  if (!rows.length) return []
  return [
    '#### Log mapping for heavy-tailed inputs (needs a model change, not in the patch)',
    '',
    `With a linear mapping, the long right tail of ${[...LOG_INPUTS].join(' and ')} squeezes most people into the bottom of the scale. Mapping log10(1 + x) between log10(1 + lo) and log10(1 + hi) spreads them evenly. The model cannot express this today (\`scale\` is linear and mbti.json scales allow no extra field), so the patch keeps the linear mapping; with the same proposed ends the log mapping would give:`,
    '',
    '| axis | position p10 / p25 / p50 / p75 / p90 (log) | threshold (log) | threshold (linear, in the patch) |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (x) =>
        `| ${x.code} | ${spread(x.logMapping.positions)} | ${x.logMapping.threshold} | ${x.calibrated} |`,
    ),
    '',
    'Exact change to adopt it (owners: content for the JSON, model for the code):',
    '',
    '1. `packages/content/data/mbti.schema.json`, `axes.items.properties.scales.items.properties`: add `"transform": { "type": "string", "enum": ["identity", "log10p1"] }` (optional; absent = identity).',
    `2. \`packages/content/data/mbti.json\`: add \`"transform": "log10p1"\` to the scales of ${[...LOG_INPUTS].join(' and ')}, and set that axis's \`threshold.value\` to the "threshold (log)" above.`,
    "3. `packages/model/src/data.ts`, `PersonaAxisRule.scales`: add `transform?: 'identity' | 'log10p1'`.",
    "4. `packages/model/src/act2.ts`, `axisPosition`: replace `scale(x, sc.lo, sc.hi)` with `const t = (v: number) => (sc.transform === 'log10p1' ? Math.log10(1 + Math.max(0, v)) : v)` and `scale(t(x), t(sc.lo), t(sc.hi))`.",
    '5. Update the model fixture snapshots; rerun this tool (it computes "threshold (log)" the same way).',
    '',
  ]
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
    `Each input is mapped linearly from lo..hi to 0..1 and clipped outside, so values beyond the ends all look the same. Proposed ends = p${100 * SCALE_QUANTILES[0]} / p${100 * SCALE_QUANTILES[1]} of the raw values; for the heavy-tailed inputs (${[...LOG_INPUTS].join(', ')}) the percentiles are taken on log10(1 + x) and mapped back (percentiles commute with a monotone transform, so the ends are the same raw numbers; the log only matters for the mapping between them, see below). Clipped = share strictly beyond an end (a value exactly at an end still maps to 0 or 1 without loss).`,
    '',
    '| axis | input | p10 / p25 / p50 / p75 / p90 | scale before | clipped before (< lo / > hi) | scale proposed | clipped after (< lo / > hi) |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...a.axes.flatMap((x) =>
      x.inputs.map(
        (i) =>
          `| ${x.code} | ${i.raw} | ${spread(i.summary)} | ${i.lo}..${i.hi} | ${pct(i.atLo)} / ${pct(i.atHi)} | ${i.proposed.kept ? `${i.lo}..${i.hi} (kept: too little data)` : `**${i.proposed.lo}..${i.proposed.hi}**${i.proposed.log ? ' (log)' : ''}`} | ${pct(i.atLoAfter)} / ${pct(i.atHiAfter)} |`,
      ),
    ),
    '',
    '#### Thresholds',
    '',
    'Threshold after = median position with the proposed scale ends (linear mapping, as the model computes today), rounded. "Before" is the current scales and threshold.',
    '',
    '| axis | n | threshold before | threshold after | position before p10 / p25 / p50 / p75 / p90 | position after | high letter before → after |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...a.axes.map(
      (x) =>
        `| ${x.code} (${x.low}/${x.high}) | ${x.n} | ${x.provisional} | **${x.calibrated}** | ${spread(x.positionsBefore)} | ${spread(x.positions)} | ${pct(x.highShare.provisional)} → ${pct(x.highShare.calibrated)} |`,
    ),
    '',
    ...logMappingSection(a),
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
    `- \`${r.patchPaths.mbti}\`: in \`packages/content/data/mbti.json\`, the \`lo\`/\`hi\` of all eight axis inputs and the four \`threshold.value\` (the axis rules live there, not in calibration.ts). The log mapping above is not in the patch.`,
    '',
    'G3 (2026-12-05): not applied. The provisional constants stay until real play-test samples exist; then rerun this tool, and if the new patches pass review apply them from the repository root with `git apply docs/calibration/*.patch`, then update the tests pinned to the old constants (the `packages/model` fixture snapshots and the volume z test in `celebrity.test.ts`). Unchanged on purpose: `SCORE_CUTS` (normal quintiles, display only), `similarityPermille` (500 + 500·cos), `DAYTIME_HOURS`, `PROVISIONAL`.',
    '',
  )
  return lines.join('\n')
}
