// Turn an analysis into patches against the live files. The tool never writes the targets: the
// patches go to the coordinator, who applies them (`git apply`) after G3.

import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Analysis } from './analyze.ts'
import { CALIBRATION_TS, MBTI_JSON, ROOT } from './workspace.ts'

export interface PatchContext {
  /** What the numbers came from, in English (calibration.ts) and Chinese (mbti.json). */
  source: { en: string; zh: string }
  /** ISO date of the run. */
  date: string
  /**
   * synthetic: G3 calibration on synthetic users (user decision, 2026-12-05); real: calibration
   * on at least 30 real strings; check: a pipeline check whose values stay provisional.
   */
  mode: 'synthetic' | 'real' | 'check'
}

/** The marker written next to calibrated values. */
export const statusLabel = (ctx: PatchContext): string =>
  ctx.mode === 'synthetic'
    ? `calibrated (synthetic, ${ctx.date})`
    : ctx.mode === 'real'
      ? `calibrated (real, ${ctx.date})`
      : 'provisional (D1 pipeline check)'

const final = (ctx: PatchContext): boolean => ctx.mode !== 'check'

const fmt = (x: number): string => String(x)

/** Re-wrap prose into ` * ` comment lines of at most 100 columns. */
function commentLines(text: string): string {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > 100 - 3) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines.join('\n * ')
}

export function patchedCalibration(text: string, a: Analysis, ctx: PatchContext): string {
  let out = text
  for (const f of a.features) {
    const re = new RegExp(
      `^(\\s+${f.feature}: \\{ mu: )[^,]+(, sigma: )[^,]+(, transform: '\\w+' \\},)$`,
      'm',
    )
    if (!re.test(out))
      throw new Error(`calibration.ts: no USER_FEATURE_STATS line for ${f.feature}`)
    out = out.replace(re, `$1${fmt(f.calibrated.mu)}$2${fmt(f.calibrated.sigma)}$3`)
  }
  const vol = a.features.find((f) => f.feature === 'volume')!.calibrated
  out = out.replace(
    /(git 0 commits, on log10\(1 \+ x\): mu ≈ )\d+( commits, one sigma ≈ ×)[\d.]+/,
    `$1${Math.round(10 ** vol.mu - 1)}$2${(10 ** vol.sigma).toFixed(1)}`,
  )
  const kept = a.features.filter((f) => f.keptProvisional).map((f) => f.feature)
  const status = final(ctx)
    ? `Status: ${statusLabel(ctx)}. Mean and sample standard deviation over ${ctx.source.en} whose story 1.10 plays (commits >= minCommitsPersona); see docs/calibration/report.md.`
    : `D1 PIPELINE CHECK, NOT A CALIBRATION: computed by tools/calibrate on ${ctx.source.en}, ${ctx.date}. Rerun on at least 30 real play-test strings before treating these as final.`
  const keptNote = kept.length
    ? ` Still provisional (no data in the strings): ${kept.join(', ')}.`
    : ''
  // The doc comment of USER_FEATURE_STATS, from its first line to the closing `*/`.
  const re =
    /(\/\*\*\n \* Celebrity match: reference-population mean)[\s\S]*?(\n \*\/\nexport const USER_FEATURE_STATS)/
  if (!re.test(out)) throw new Error('calibration.ts: USER_FEATURE_STATS comment not found')
  const body = commentLines(
    "Celebrity match: reference-population mean and standard deviation of each user feature, in the feature's raw unit after `transform`. A user's z-score is (transform(raw) - mu) / sigma, clamped to ±Z_CLAMP. " +
      status +
      keptNote,
  )
  out = out.replace(re, () => `/**\n * ${body}\n */\nexport const USER_FEATURE_STATS`)
  out = replaceBlock(
    out,
    /\/\*\*\n \* Match score \(cosine \+ CELEBRITY_BIAS[\s\S]*?\n\]\n/,
    similarityBlock(a, ctx),
    'SIMILARITY_ANCHORS',
  )
  out = replaceBlock(
    out,
    /\/\*\*\n \* Per-celebrity additive offset[\s\S]*?export const CELEBRITY_BIAS[^\n]*\{(?:\}|[\s\S]*?\n\})\n/,
    biasBlock(a, ctx),
    'CELEBRITY_BIAS',
  )
  return out
}

function replaceBlock(text: string, re: RegExp, block: string, name: string): string {
  if (!re.test(text)) throw new Error(`calibration.ts: ${name} block not found`)
  return text.replace(re, () => block)
}

function similarityBlock(a: Analysis, ctx: PatchContext): string {
  const status = final(ctx)
    ? `Status: ${statusLabel(ctx)}: the top-1 score percentiles p5 / p50 / p95 of ${ctx.source.en} map to 600 / 800 / 950 permille (docs/calibration/report.md).`
    : `D1 pipeline check, not a calibration (${ctx.date}).`
  return [
    '/**',
    ` * ${commentLines(`Match score (cosine + CELEBRITY_BIAS, -1..1 after clamping) to the "風格相似度" permille on the card, piecewise linear through these [score, permille] anchors. Rank and display use the same score, so the three cards always read in descending order. ${status}`)}`,
    ' */',
    'export const SIMILARITY_ANCHORS: readonly (readonly [score: number, permille: number])[] = [',
    ...a.anchors.map(([x, y]) => `  [${x}, ${y}],`),
    ']',
    '',
  ].join('\n')
}

function biasBlock(a: Analysis, ctx: PatchContext): string {
  const status = final(ctx)
    ? `Status: ${statusLabel(ctx)}: fitted by tools/calibrate on ${ctx.source.en} so that top-1 shares even out, |bias| <= CELEBRITY_BIAS_BOUND (docs/calibration/report.md).`
    : `D1 pipeline check, not a calibration (${ctx.date}).`
  const entries = Object.entries(a.fit.bias).sort(([x], [y]) => (x < y ? -1 : 1))
  return [
    '/**',
    ` * ${commentLines(`Per-celebrity additive offset on the cosine, for ranking and display (hubness correction: in six dimensions a few profiles would otherwise win far more often than others). Celebrities not listed get 0. Reasons still use the raw per-feature z contributions. ${status}`)}`,
    ' */',
    entries.length
      ? `export const CELEBRITY_BIAS: Readonly<Record<string, number>> = {\n${entries.map(([k, v]) => `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${v},`).join('\n')}\n}`
      : 'export const CELEBRITY_BIAS: Readonly<Record<string, number>> = {}',
    '',
  ].join('\n')
}

export function patchedMbti(text: string, a: Analysis, ctx: PatchContext): string {
  let out = text
  for (const axis of a.axes) {
    const start = out.indexOf(`"code": "${axis.code}"`)
    if (start < 0) throw new Error(`mbti.json: no axis ${axis.code}`)
    // Scale ends: the first "lo" and "hi" after each input's "raw" inside this axis.
    for (const input of axis.inputs) {
      const at = out.indexOf(`"raw": "${input.raw}"`, start)
      const close = out.indexOf('}', at)
      if (at < 0 || close < 0) throw new Error(`mbti.json: no scale ${input.raw} in ${axis.code}`)
      const scale = out
        .slice(at, close)
        .replace(/"lo": -?[\d.]+/, `"lo": ${input.proposed.lo}`)
        .replace(/"hi": -?[\d.]+/, `"hi": ${input.proposed.hi}`)
      out = out.slice(0, at) + scale + out.slice(close)
    }
    const th = out.indexOf('"threshold": {', start)
    const end = out.indexOf('}', th)
    if (th < 0 || end < 0) throw new Error(`mbti.json: no threshold for ${axis.code}`)
    const derivation = final(ctx)
      ? `${statusLabel(ctx)}：scale 兩端取${/^\d/.test(ctx.source.zh) ? ' ' : ''}${ctx.source.zh}原始值的 p5／p95（transform 為 log10p1 的量在 log 空間取），門檻取資料位置中位數（tools/calibrate，見 docs/calibration/report.md）。`
      : `D1 管線檢查，不是校準：scale 兩端取${ctx.source.zh}原始值的 p5／p95（長尾的量在 log 空間取），門檻取資料位置中位數（${ctx.date}，tools/calibrate）。等 30 位以上真人試玩資料重跑。`
    const block = out
      .slice(th, end)
      .replace(/"value": \d+/, `"value": ${axis.calibrated}`)
      .replace(/"provisional": (true|false)/, `"provisional": ${!final(ctx)}`)
      .replace(/"derivation": "(?:[^"\\]|\\.)*"/, `"derivation": ${JSON.stringify(derivation)}`)
    out = out.slice(0, th) + block + out.slice(end)
  }
  JSON.parse(out)
  return out
}

/** Unified diff with a/ and b/ paths, ready for `git apply`. Empty when nothing changes. */
export function unifiedDiff(path: string, before: string, after: string): string {
  if (before === after) return ''
  const dir = mkdtempSync(join(tmpdir(), 'calibrate-'))
  try {
    writeFileSync(join(dir, 'a'), before)
    writeFileSync(join(dir, 'b'), after)
    const r = spawnSync('diff', ['-u', '--label', `a/${path}`, '--label', `b/${path}`, 'a', 'b'], {
      cwd: dir,
      encoding: 'utf8',
    })
    if (r.status !== 1) throw new Error(`diff failed: ${r.stderr}`)
    return `diff --git a/${path} b/${path}\n${r.stdout}`
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function patches(a: Analysis, ctx: PatchContext): { calibration: string; mbti: string } {
  const cal = readFileSync(join(ROOT, CALIBRATION_TS), 'utf8')
  const mbti = readFileSync(join(ROOT, MBTI_JSON), 'utf8')
  return {
    calibration: unifiedDiff(CALIBRATION_TS, cal, patchedCalibration(cal, a, ctx)),
    mbti: unifiedDiff(MBTI_JSON, mbti, patchedMbti(mbti, a, ctx)),
  }
}
