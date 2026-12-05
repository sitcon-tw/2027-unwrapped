// Evidence generators for the B3 DoD: the celebrity-match distribution over synthetic users and
// the story decision table. Pure functions returning Markdown; tests write them to evidence/B3.

import { celebrityStats, rankCelebrities, userZ } from './celebrity'
import { celebrities } from './data'
import { skipReason } from './availability'
import { USER_FEATURE_STATS } from './calibration'
import { CELEBRITY_FEATURES, STORY_IDS, type CelebrityFeature, type ViewModel } from './types'
import { clamp, mulberry32 } from './util'

export const HOT_SHARE = 0.15

export interface DistributionRow {
  id: string
  name: string
  top1: number
  top3: number
}

/**
 * Draw `n` synthetic users around the calibrated reference population of calibration.ts
 * (USER_FEATURE_STATS, calibrated (synthetic, 2026-12-05): normal in each feature's transformed
 * unit, mapped back and clipped to the raw field's legal range; 30% have no GitHub so collab is
 * null), rank the 42 celebrities with the production matcher (cosine + CELEBRITY_BIAS), and count
 * how often each one is the top match and among the three cards. Independent normals, so this
 * is a smoke test of the matcher; the G3 targets are checked on the archetype population in
 * docs/calibration/report.md.
 */
export function celebrityDistribution(n = 10_000, seed = 42): DistributionRow[] {
  const rand = mulberry32(seed)
  const gauss = (): number => {
    const u = 1 - rand()
    const v = rand()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  /** One draw of a feature's raw value around its calibrated μ and σ. */
  const draw = (f: CelebrityFeature): number => {
    const s = USER_FEATURE_STATS[f]
    const t = s.mu + s.sigma * gauss()
    return s.transform === 'log10p1' ? 10 ** t - 1 : t
  }
  const stats = celebrityStats(celebrities)
  const top1 = new Map<string, number>()
  const top3 = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const raw: Record<CelebrityFeature, number | null> = {
      night: clamp(Math.round(draw('night')), 0, 1000),
      burst: clamp(Math.round(draw('burst')), -1000, 1000),
      volume: Math.max(30, Math.round(draw('volume'))),
      iterate: clamp(draw('iterate'), 0, 1),
      breadth: Math.max(0, Math.round(draw('breadth'))),
      collab: rand() < 0.3 ? null : clamp(draw('collab'), 0, 1),
    }
    const z = userZ(raw)
    const ranked = rankCelebrities(
      CELEBRITY_FEATURES.map((f) => z[f]),
      celebrities,
      stats,
    )
    const first = ranked[0]!.celebrity.id
    top1.set(first, (top1.get(first) ?? 0) + 1)
    for (const r of ranked.slice(0, 3))
      top3.set(r.celebrity.id, (top3.get(r.celebrity.id) ?? 0) + 1)
  }
  return celebrities
    .map((c) => ({
      id: c.id,
      name: c.name,
      top1: (top1.get(c.id) ?? 0) / n,
      top3: (top3.get(c.id) ?? 0) / n,
    }))
    .sort((a, b) => b.top1 - a.top1 || (a.id < b.id ? -1 : 1))
}

const pct = (x: number): string => `${(100 * x).toFixed(1)}%`

export function distributionMarkdown(rows: DistributionRow[], n: number, seed: number): string {
  const hot = rows.filter((r) => r.top1 > HOT_SHARE)
  const never = rows.filter((r) => r.top1 === 0)
  const lines = [
    '# B3 celebrity-match distribution',
    '',
    `Synthetic users: ${n.toLocaleString('en')} (seed ${seed}), drawn around the calibrated reference population in \`packages/model/src/calibration.ts\` (calibrated (synthetic, 2026-12-05)); 30% without GitHub (collab = null, z = 0). Matcher: production \`rankCelebrities\` (G2 mean-impute, cosine + CELEBRITY_BIAS, ties by id). The G3 targets (top-1 ≤ 6%, all 42 reachable) are checked on the archetype population in \`docs/calibration/report.md\`.`,
    '',
    '## Top 10 by top-1 share',
    '',
    '| # | id | name | top-1 | in top-3 |',
    '| --- | --- | --- | --- | --- |',
    ...rows
      .slice(0, 10)
      .map((r, i) => `| ${i + 1} | ${r.id} | ${r.name} | ${pct(r.top1)} | ${pct(r.top3)} |`),
    '',
    `Top-10 cumulative top-1 share: ${pct(rows.slice(0, 10).reduce((s, r) => s + r.top1, 0))}. Celebrities never top-1: ${never.length} (${never.map((r) => r.id).join(', ') || 'none'}).`,
    '',
    '## Hot-match check (> 15% top-1)',
    '',
  ]
  if (hot.length === 0)
    lines.push(
      'No celebrity exceeds 15%. No reweighting needed with the current table and calibrated μ/σ and bias.',
    )
  else
    lines.push(
      ...hot.map((r) => `- **${r.id}** wins ${pct(r.top1)} of users.`),
      '',
      "Reweighting suggestion: shrink the hot profile toward the mean on its most extreme trait (multiply that z by 0.7), or divide each celebrity's cosine by its expected top-1 rate (popularity normalization), then rerun this report. Recheck with tools/calibrate (docs/calibration/report.md), which fits CELEBRITY_BIAS.",
    )
  lines.push(
    '',
    '## All 42',
    '',
    '| id | top-1 | in top-3 |',
    '| --- | --- | --- |',
    ...rows.map((r) => `| ${r.id} | ${pct(r.top1)} | ${pct(r.top3)} |`),
    '',
  )
  return lines.join('\n')
}

/** Story x fixture: "available" or the skip reason. */
export function decisionTableMarkdown(vms: Record<string, ViewModel>): string {
  const roles = Object.keys(vms)
  return [
    '# B3 decision table',
    '',
    'Each story under the five fixtures: `available` or the skip reason (`skipReason` from `packages/model/src/availability.ts`). `universe-twin` additionally needs the backend `twins` feature and no decline at render time (`availableWithServices`).',
    '',
    `| story | ${roles.join(' | ')} |`,
    `| --- | ${roles.map(() => '---').join(' | ')} |`,
    ...STORY_IDS.map(
      (id) => `| ${id} | ${roles.map((r) => skipReason(vms[r]!, id) ?? 'available').join(' | ')} |`,
    ),
    '',
    `| 2.0 soloInterlude | ${roles.map((r) => String(vms[r]!.meta.soloInterlude)).join(' | ')} |`,
    '',
    '## Cards',
    '',
    `| card | ${roles.join(' | ')} |`,
    `| --- | ${roles.map(() => '---').join(' | ')} |`,
    ...(['A', 'B', 'C', 'LEAK'] as const).map(
      (k) =>
        `| ${k} | ${roles
          .map((r) => {
            const c = vms[r]!.cards[k]
            return c.ok ? ('basis' in c.value ? `ok (${String(c.value.basis)})` : 'ok') : c.reason
          })
          .join(' | ')} |`,
    ),
    '',
  ].join('\n')
}
