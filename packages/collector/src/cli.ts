import { homedir } from 'node:os'

import { parseArgs, USAGE } from './args'
import { runCollect } from './collect'
import { runFinalize } from './finalize'
import { painter, type Painter } from './output/ansi'
import { renderBanner, seedOf } from './output/banner'
import {
  bannerCaption,
  cleanLines,
  collectHeader,
  collectLinesAgent,
  collectLinesHuman,
  finalizeFailedLines,
  finalizeLinesAgent,
  finalizeLinesHuman,
  warningLine,
} from './output/messages'
import { progressView } from './output/progress'
import { runClean } from './paths'
import { COLLECTOR_NAME, COLLECTOR_VERSION } from './version'

const out = (s: string) => process.stdout.write(s + '\n')
const err = (s: string) => process.stderr.write(s + '\n')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Cursor tricks need a real terminal; colour alone (FORCE_COLOR into a pipe) is not enough. */
const canAnimate = () => process.stdout.isTTY === true && process.env.TERM !== 'dumb'

/** The banner fades in from the top, one row at a time. */
async function revealBanner(seed: number, paint: Painter): Promise<void> {
  const rows = renderBanner(seed, paint).split('\n')
  if (!canAnimate()) {
    out(rows.join('\n'))
    return
  }
  for (const row of rows) {
    out(row)
    await sleep(28)
  }
}

async function main(): Promise<number> {
  const cmd = parseArgs(process.argv.slice(2))
  const agent = (cmd.kind === 'collect' || cmd.kind === 'finalize') && cmd.agent
  const paint = painter(process.env, process.stdout.isTTY === true && !agent)
  switch (cmd.kind) {
    case 'help':
      out(USAGE)
      return 0
    case 'version':
      out(`${COLLECTOR_NAME} ${COLLECTOR_VERSION}`)
      return 0
    case 'error':
      err(`${COLLECTOR_NAME}: ${cmd.message}`)
      err(USAGE)
      return 2
    case 'collect': {
      // Author emails come from git config and --github on this machine (identity.ts).
      if (agent) {
        const r = await runCollect(cmd)
        for (const name of r.unavailable) err(`${name}: not available in this version, skipped`)
        for (const w of r.state.warnings) err(warningLine(w, true))
        for (const line of collectLinesAgent(r)) out(line)
        return 0
      }
      for (const line of collectHeader(paint)) out(line)
      const view = progressView((s) => process.stdout.write(s), paint, canAnimate())
      let r
      try {
        r = await runCollect({ ...cmd, onProgress: (e) => view.handle(e) })
      } finally {
        view.stop()
      }
      for (const w of r.state.warnings) err(warningLine(w, false))
      for (const line of collectLinesHuman(r, paint)) out(line)
      return 0
    }
    case 'clean': {
      for (const line of cleanLines(await runClean(homedir(), cmd.all))) out(line)
      return 0
    }
    case 'finalize': {
      const r = await runFinalize({ clipboard: cmd.clipboard })
      if (!r.ok) {
        for (const line of finalizeFailedLines(r.issues, agent)) err(line)
        return 1
      }
      for (const w of r.warnings) err(warningLine(w, agent))
      if (agent) {
        for (const line of finalizeLinesAgent(r)) out(line)
        return 0
      }
      out('')
      await revealBanner(seedOf(r.framed), paint)
      out(bannerCaption(paint))
      for (const line of finalizeLinesHuman(r, paint)) out(line)
      return 0
    }
  }
}

// Ctrl-C during the animation: give the cursor back before leaving.
process.once('SIGINT', () => {
  process.stdout.write('\x1b[?25h\n')
  process.exit(130)
})

main().then(
  (code) => {
    process.exitCode = code
  },
  () => {
    err(`${COLLECTOR_NAME}: unexpected error`)
    process.exitCode = 1
  },
)
