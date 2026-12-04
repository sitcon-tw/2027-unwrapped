import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'

import { parseArgs, USAGE } from './args'
import { runCollect } from './collect'
import { runFinalize } from './finalize'
import { painter } from './output/ansi'
import { renderGalaxy } from './output/galaxy'
import { cleanLines, collectLines } from './output/messages'
import { renderPreview } from './output/preview'
import { runClean } from './paths'
import { COLLECTOR_NAME, COLLECTOR_VERSION } from './version'

const out = (s: string) => process.stdout.write(s + '\n')
const err = (s: string) => process.stderr.write(s + '\n')

function gitEmail(): string[] {
  try {
    const e = execFileSync('git', ['config', '--get', 'user.email'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return e ? [e] : []
  } catch {
    return []
  }
}

async function main(): Promise<number> {
  const cmd = parseArgs(process.argv.slice(2))
  const paint = painter(process.env, process.stdout.isTTY === true)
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
      const emails = cmd.emails.length ? cmd.emails : gitEmail()
      const r = await runCollect({ ...cmd, emails })
      for (const name of r.unavailable) err(`${name}: not available in this version, skipped`)
      for (const w of r.state.warnings) err(`warning: ${w}`)
      for (const line of collectLines(r)) out(line)
      return 0
    }
    case 'clean': {
      for (const line of cleanLines(await runClean(homedir(), cmd.all))) out(line)
      return 0
    }
    case 'finalize': {
      const r = await runFinalize({ clipboard: cmd.clipboard })
      if (!r.ok) {
        err(`finalize stopped:`)
        for (const i of r.issues) err(`  - ${i}`)
        return 1
      }
      for (const w of r.warnings) err(`warning: ${w}`)
      out(renderPreview(r.preview, paint))
      out('')
      out(renderGalaxy(r.payload, r.framed, paint))
      out('')
      out(`${r.framed.length} characters, saved to ${r.file}`)
      out(
        r.copiedWith
          ? `copied to the clipboard (${r.copiedWith})`
          : 'clipboard not available: paste the file above or the line below',
      )
      out(r.framed)
      return 0
    }
  }
}

main().then(
  (code) => {
    process.exitCode = code
  },
  () => {
    err(`${COLLECTOR_NAME}: unexpected error`)
    process.exitCode = 1
  },
)
