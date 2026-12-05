// tools/calibrate entry. See ../README.md.

import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { analyze, MIN_REAL_SAMPLES } from './analyze.ts'
import { patches } from './patch.ts'
import { analysisMarkdown, reportMarkdown, type DatasetRow } from './report.ts'
import { listFiles, readSamples } from './samples.ts'
import { fixtureStrings, synthesize } from './synth.ts'
import { FIXTURE_ROLES, ROOT } from './workspace.ts'

const USAGE = `Usage (from the repository root):
  tools/calibrate/calibrate.sh fixtures --out DIR
  tools/calibrate/calibrate.sh synth --out DIR [--n 300] [--seed 42]
  tools/calibrate/calibrate.sh run [--real DIR]... [--control DIR]...
      [--report docs/calibration/report.md] [--patch-dir docs/calibration]
      [--private-report evidence/D1/report-real.md] [--date YYYY-MM-DD]

fixtures  writes the A0 fixtures as SC42 strings, one file each (quiz-only has none).
synth     writes N synthetic SC42 strings (control data; deterministic for a seed).
run       decodes every file in the folders (one volunteer per file), writes the report and
          the two patches. With fewer than ${MIN_REAL_SAMPLES} real samples the patches come from the control set
          and stay provisional.
`

/** Real samples below this are not printed in the committed report (they would identify people). */
const PRIVATE_BELOW = 5

const rel = (p: string): string => relative(ROOT, resolve(p)) || '.'
const today = (): string => new Date().toLocaleDateString('sv-SE')

function write(path: string, text: string): void {
  mkdirSync(resolve(path, '..'), { recursive: true })
  writeFileSync(path, text)
  process.stdout.write(`wrote ${rel(path)}\n`)
}

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      n: { type: 'string', default: '300' },
      seed: { type: 'string', default: '42' },
      real: { type: 'string', multiple: true, default: [] },
      control: { type: 'string', multiple: true, default: [] },
      report: { type: 'string', default: join(ROOT, 'docs/calibration/report.md') },
      'patch-dir': { type: 'string', default: join(ROOT, 'docs/calibration') },
      'private-report': { type: 'string' },
      date: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const cmd = positionals[0]
  if (values.help || !cmd) {
    process.stdout.write(USAGE)
    return 0
  }
  if (cmd === 'fixtures' || cmd === 'synth') {
    if (!values.out) throw new Error('--out is required')
    mkdirSync(values.out, { recursive: true })
    if (cmd === 'fixtures') {
      for (const { role, framed } of fixtureStrings(FIXTURE_ROLES)) {
        if (framed === null) process.stdout.write(`${role}: no payload, skipped\n`)
        else write(join(values.out, `${role}.txt`), framed + '\n')
      }
    } else {
      const strings = synthesize(Number(values.n), Number(values.seed))
      strings.forEach((s, i) =>
        writeFileSync(join(values.out!, `synthetic-${String(i).padStart(4, '0')}.txt`), s + '\n'),
      )
      process.stdout.write(`wrote ${strings.length} strings to ${rel(values.out)}\n`)
    }
    return 0
  }
  if (cmd !== 'run') throw new Error(`unknown command: ${cmd}`)

  const date = values.date ?? today()
  const real = readSamples(values.real, 'real')
  const control = readSamples(values.control, 'control')
  const count = (dirs: string[]): number => dirs.reduce((s, d) => s + listFiles(d).length, 0)
  const datasets: DatasetRow[] = []
  if (values.real.length)
    datasets.push({
      set: 'real',
      description: 'volunteer strings',
      files: count(values.real),
      rejected: real.rejected,
      analysis: analyze(real.samples),
    })
  if (values.control.length)
    datasets.push({
      set: 'control',
      description: values.control.map((d) => basename(resolve(d))).join(' + '),
      files: count(values.control),
      rejected: control.rejected,
      analysis: analyze(control.samples),
    })
  if (!datasets.length) throw new Error('give at least one --real or --control folder')

  const realCount = real.samples.length
  const final = realCount >= MIN_REAL_SAMPLES
  const basis = final || !values.control.length ? 'real' : 'control'
  const basisRow = datasets.find((d) => d.set === basis)!
  const source =
    basis === 'real'
      ? { en: `${realCount} real play-test strings`, zh: `${realCount} 份真人試玩字串` }
      : {
          en: `control data (${basisRow.description}, ${control.samples.length} strings)`,
          zh: `對照資料（${basisRow.description}，${control.samples.length} 份）`,
        }
  const p = patches(basisRow.analysis, { source, date, final })
  const calPath = join(values['patch-dir'], 'calibration.ts.patch')
  const mbtiPath = join(values['patch-dir'], 'mbti.json.patch')
  write(calPath, p.calibration)
  write(mbtiPath, p.mbti)

  const isPrivate = realCount > 0 && realCount < PRIVATE_BELOW
  const realRow = datasets.find((d) => d.set === 'real')
  if (realRow && values['private-report'])
    write(
      values['private-report'],
      `# D1 real samples (local only, do not commit)\n\nGenerated ${date}. ${realCount} sample(s).\n\n` +
        analysisMarkdown(realRow.analysis, 'Real samples', realCount < MIN_REAL_SAMPLES),
    )
  const command = [
    'tools/calibrate/calibrate.sh run',
    ...values.real.map((d) => `--real ${rel(d)}`),
    ...values.control.map((d) => `--control ${rel(d)}`),
    ...(values['private-report'] ? [`--private-report ${rel(values['private-report'])}`] : []),
  ].join(' ')
  write(
    values.report,
    reportMarkdown({
      date,
      command,
      datasets,
      basis,
      realCount,
      realPrivate: isPrivate
        ? `${realCount} real sample${realCount === 1 ? '' : 's'} decoded.`
        : null,
      patchPaths: { calibration: rel(calPath), mbti: rel(mbtiPath) },
    }),
  )
  return 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (e) {
  process.stderr.write(`calibrate: ${(e as Error).message}\n${USAGE}`)
  process.exitCode = 2
}
