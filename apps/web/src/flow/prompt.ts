// F3: the prompt the user pastes to their agent, or the one npx line for people without one.
// Format: PLAN.md 〈Prompt 怎麼跟著開關變〉. Wording: flow.prompt* in the copy deck.

import { flowCopy } from '@unwrapped/content/copy/flow'

import { enabledLocalModules, type ModuleSelection } from './modules'

/** The pinned collector the prompt runs. Pinned so the rubrics are the audited ones. */
export const COLLECTOR_SPEC = '@sitcon/unwrapped@1.0.0'

const EMAIL = /^[^\s@,]+@[^\s@,]+$/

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
  emails: readonly string[]
  nonce: number
  /** No agent: one npx line for the terminal instead of a prompt. */
  noAgent: boolean
}

/** `npx … collect --modules … [--emails …] --nonce …`. */
export function collectCommand({ modules, emails, nonce }: Omit<PromptInput, 'noAgent'>): string {
  const parts = [`npx ${COLLECTOR_SPEC} collect`]
  const local = enabledLocalModules(modules)
  parts.push(`--modules ${local.join(',')}`)
  const list = normalizeEmails(emails)
  if (modules.git && list.length > 0) parts.push(`--emails ${list.join(',')}`)
  parts.push(`--nonce ${nonce}`)
  return parts.join(' ')
}

export function finalizeCommand(): string {
  return `npx ${COLLECTOR_SPEC} finalize`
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
  if (input.noAgent) return [`${collect} && ${finalizeCommand()}`]
  const lines: string[] = [flowCopy.promptIntro.text]
  let step = 1
  lines.push(fill(flowCopy.promptRun.text, { step: step++, command: collect }))
  if (input.modules.semantic) lines.push(fill(flowCopy.promptLabel.text, { step: step++ }))
  lines.push(fill(flowCopy.promptRun.text, { step: step++, command: finalizeCommand() }))
  lines.push(fill(flowCopy.promptReport.text, { step: step++ }))
  return lines
}

/** What the copy button puts on the clipboard. */
export function buildPrompt(input: PromptInput): string {
  return buildPromptLines(input).join('\n')
}

/** True when at least one collector module is on (otherwise there is nothing to run). */
export function hasLocalModules(modules: ModuleSelection): boolean {
  return enabledLocalModules(modules).length > 0
}
