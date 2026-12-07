// The steps of /start, in order, from the scope choices: first the scopes themselves, then
// GitHub, then the coding agent (prompt, paste, data), then the web AI (how, then either the
// export or the memory prompt and its answer). After the last step come the stories.

import type { Scopes, ScopeId, WebMethod } from './scope'

export const START_STEPS = [
  'scope',
  'github',
  'prompt',
  'paste',
  'data',
  'web',
  'export',
  'memory',
  'memory-paste',
] as const
export type StartStep = (typeof START_STEPS)[number]

export function isStartStep(v: unknown): v is StartStep {
  return typeof v === 'string' && (START_STEPS as readonly string[]).includes(v)
}

const SCOPE_STEPS: Record<StartStep, 'scope' | ScopeId> = {
  scope: 'scope',
  github: 'github',
  prompt: 'local',
  paste: 'local',
  data: 'local',
  web: 'web',
  export: 'web',
  memory: 'web',
  'memory-paste': 'web',
}

/** Which part of the flow a step belongs to (the step indicator lights that part). */
export function scopeOfStep(step: StartStep): 'scope' | ScopeId {
  return SCOPE_STEPS[step]
}

/** Every step for these choices, in order. Before a web method is picked, the web part is one step. */
export function stepsFor(scopes: Scopes, webMethod: WebMethod | null): StartStep[] {
  const steps: StartStep[] = ['scope']
  if (scopes.github) steps.push('github')
  if (scopes.local) steps.push('prompt', 'paste', 'data')
  if (scopes.web) {
    steps.push('web')
    if (webMethod === 'export') steps.push('export')
    if (webMethod === 'memory') steps.push('memory', 'memory-paste')
  }
  return steps
}

/** The step before and after `step`; null before the first and after the last (the stories). */
export function neighbours(
  steps: readonly StartStep[],
  step: StartStep,
): { prev: StartStep | null; next: StartStep | null } {
  const i = steps.indexOf(step)
  if (i < 0) return { prev: null, next: null }
  return { prev: steps[i - 1] ?? null, next: steps[i + 1] ?? null }
}

/** The first step after a whole part of the flow (to skip it); null when the stories come next. */
export function afterScope(steps: readonly StartStep[], scope: ScopeId): StartStep | null {
  const last = steps.findLastIndex((s) => scopeOfStep(s) === scope)
  return last < 0 ? null : (steps[last + 1] ?? null)
}

/** The parts lit in the step indicator: choosing, then each chosen part in flow order. */
export function indicatorParts(scopes: Scopes): ('scope' | ScopeId)[] {
  return ['scope', ...(['github', 'local', 'web'] as const).filter((id) => scopes[id])]
}

/**
 * A link straight to a step (`/start?step=paste`): the part that step belongs to, and for the
 * web AI's steps their method, as if they had been picked. Null for the scope step itself.
 */
export function adoptedScope(
  step: StartStep,
): { scope: ScopeId; webMethod: WebMethod | null } | null {
  const scope = scopeOfStep(step)
  if (scope === 'scope') return null
  const webMethod = step === 'export' ? 'export' : step.startsWith('memory') ? 'memory' : null
  return { scope, webMethod }
}
