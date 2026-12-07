// The steps of /start, in order, from the scope choices: first the scopes themselves, then
// GitHub, then the coding agent (prompt, paste, data), then the web AI (the memory prompt and
// its answer). After the last step come the stories.

import type { Scopes, ScopeId } from './scope'

export const START_STEPS = [
  'scope',
  'github',
  'prompt',
  'paste',
  'data',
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
  memory: 'web',
  'memory-paste': 'web',
}

/** Which part of the flow a step belongs to (the step indicator lights that part). */
export function scopeOfStep(step: StartStep): 'scope' | ScopeId {
  return SCOPE_STEPS[step]
}

/** Every step for these choices, in order. */
export function stepsFor(scopes: Scopes): StartStep[] {
  const steps: StartStep[] = ['scope']
  if (scopes.github) steps.push('github')
  if (scopes.local) steps.push('prompt', 'paste', 'data')
  if (scopes.web) steps.push('memory', 'memory-paste')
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
 * A link straight to a step (`/start?step=paste`): the part that step belongs to, as if it had
 * been picked. Null for the scope step itself.
 */
export function adoptedScope(step: StartStep): ScopeId | null {
  const scope = scopeOfStep(step)
  return scope === 'scope' ? null : scope
}
