// F3: the prompt the user pastes to their agent, or the one npx line for people without one.
// Format: PLAN.md 〈Prompt 怎麼跟著開關變〉. Wording: flow.prompt* in the copy deck.

import { flowCopy } from '@unwrapped/content/copy/flow'

import { isGithubLogin } from '@/api/lookup'

import { enabledLocalModules, type ModuleSelection } from './modules'

/** The collector package, as named to people (F3's one-line summary). */
export const COLLECTOR_NAME = '@sitcon/unwrapped'

/** The collector the prompt runs: whatever the `latest` dist-tag points at. */
export const COLLECTOR_SPEC = `${COLLECTOR_NAME}@latest`

/**
 * A plain address: the command is pasted into a shell, so only characters with no meaning
 * there pass (no quotes, `$`, backticks, `;`, spaces or commas).
 */
const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+$/

export function isPlainEmail(value: string): boolean {
  return EMAIL.test(value.trim().toLowerCase())
}

/** Lower-cased, de-duplicated, valid addresses in first-seen order. */
export function normalizeEmails(emails: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of emails) {
    const e = raw.trim().toLowerCase()
    if (!EMAIL.test(e) || seen.has(e)) continue
    seen.add(e)
    out.push(e)
  }
  return out
}

/** At least 8 random digits (A0): 10,000,000..4,294,967,295, from crypto. */
export function newNonce(random: () => number = cryptoUint32): number {
  const min = 10_000_000
  const span = 4_294_967_295 - min
  return min + (random() % (span + 1))
}

function cryptoUint32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!
}

export interface PromptInput {
  modules: ModuleSelection
  /** GitHub login from F2; dropped unless it passes GitHub's login rule. */
  github: string | null
  /** Extra commit addresses from the options; invalid ones are dropped. */
  emails: readonly string[]
  nonce: number
  /** No agent: one npx line for the terminal instead of a prompt. */
  noAgent: boolean
}

/**
 * `npx … collect --modules … [--github …] [--emails …] --nonce … [--agent]`. The login and the
 * extra addresses only tell the user's commits apart, so they ride along only when git is read.
 * `--agent` swaps the animated, decorated terminal screen for the plain text an agent needs;
 * people running the line themselves get the decorated one.
 * Every value is validated here: nothing typed reaches the command unchecked.
 */
export function collectCommand({
  modules,
  github,
  emails,
  nonce,
  noAgent = false,
}: Omit<PromptInput, 'noAgent'> & { noAgent?: boolean }): string {
  const parts = [`npx ${COLLECTOR_SPEC} collect`]
  const local = enabledLocalModules(modules)
  parts.push(`--modules ${local.join(',')}`)
  if (modules.git && github !== null && isGithubLogin(github)) parts.push(`--github ${github}`)
  const list = normalizeEmails(emails)
  if (modules.git && list.length > 0) parts.push(`--emails ${list.join(',')}`)
  parts.push(`--nonce ${nonce}`)
  if (!noAgent) parts.push('--agent')
  return parts.join(' ')
}

export function finalizeCommand(noAgent = false): string {
  return `npx ${COLLECTOR_SPEC} finalize${noAgent ? '' : ' --agent'}`
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) =>
    key in values ? String(values[key]) : m,
  )
}

/**
 * The lines shown in the prompt block, one entry per line. Semantic off drops the labelling step
 * and later steps move up (B5 PROMPT.md). Without an agent: a single terminal line.
 */
export function buildPromptLines(input: PromptInput): string[] {
  const collect = collectCommand(input)
  if (input.noAgent) return [`${collect} && ${finalizeCommand(true)}`]
  const lines: string[] = [flowCopy.promptIntro.text]
  let step = 1
  lines.push(fill(flowCopy.promptRun.text, { step: step++, command: collect }))
  if (input.modules.semantic) lines.push(fill(flowCopy.promptLabel.text, { step: step++ }))
  lines.push(fill(flowCopy.promptRun.text, { step: step++, command: finalizeCommand() }))
  lines.push(fill(flowCopy.promptReport.text, { step: step++ }))
  lines.push(flowCopy.promptDenied.text)
  return lines
}

/** What the copy button puts on the clipboard. */
export function buildPrompt(input: PromptInput): string {
  return buildPromptLines(input).join('\n')
}

/** One run of a prompt line: `code` runs must never wrap inside. */
export interface LineSegment {
  text: string
  code: boolean
}

/**
 * A token is a run of printable ASCII, where a `<…>` placeholder with no spaces (it may hold
 * CJK, as in `labels/<任務>.json`) counts as part of the token. Everything else is prose.
 */
const TOKEN = /(?:[!-;=-~]|<[^>\s]*>)+/g

/**
 * Splits a prompt line so the renderer can keep tokens whole: `npx`, `collect`, `--modules`,
 * `~/.sitcon-unwrapped/tasks/` become `code` runs (rendered nowrap, scrolling sideways when
 * longer than the box); spaces and CJK prose between them still wrap normally. Joining the
 * texts gives the line back unchanged.
 */
export function lineSegments(line: string): LineSegment[] {
  const out: LineSegment[] = []
  let last = 0
  for (const match of line.matchAll(TOKEN)) {
    const at = match.index
    if (at > last) out.push({ text: line.slice(last, at), code: false })
    out.push({ text: match[0], code: true })
    last = at + match[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last), code: false })
  return out
}

/** True when at least one collector module is on (otherwise there is nothing to run). */
export function hasLocalModules(modules: ModuleSelection): boolean {
  return enabledLocalModules(modules).length > 0
}
