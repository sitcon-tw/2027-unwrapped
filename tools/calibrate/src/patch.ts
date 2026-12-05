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
  /** True when the run is a real calibration (enough real samples); false for a pipeline check. */
  final: boolean
}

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
  const status = ctx.final
    ? `Calibrated by D1 (tools/calibrate) on ${ctx.source.en}, ${ctx.date}: mean and sample standard deviation of the users whose story 1.10 plays (commits >= minCommitsPersona).`
    : `D1 PIPELINE CHECK, NOT A CALIBRATION: computed by tools/calibrate on ${ctx.source.en}, ${ctx.date}. Rerun on at least 30 real play-test strings before treating these as final.`
  const keptNote = kept.length ? ` Still provisional (not in the strings): ${kept.join(', ')}.` : ''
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
  return out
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
    const derivation = ctx.final
      ? `D1 校準：scale 兩端取${ctx.source.zh}原始值的 p5／p95（長尾的量在 log 空間取），門檻取資料位置中位數（${ctx.date}，tools/calibrate），之後固定。`
      : `D1 管線檢查，不是校準：scale 兩端取${ctx.source.zh}原始值的 p5／p95（長尾的量在 log 空間取），門檻取資料位置中位數（${ctx.date}，tools/calibrate）。等 30 位以上真人試玩資料重跑。`
    const block = out
      .slice(th, end)
      .replace(/"value": \d+/, `"value": ${axis.calibrated}`)
      .replace(/"provisional": (true|false)/, `"provisional": ${!ctx.final}`)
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
