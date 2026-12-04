// Act 3 sections (QUESTION): data-matrix §2 "第三幕" and 〈三個為什麼〉.

import { AgentKey, MetaKey, SemanticKey, type Payload } from '@unwrapped/codec'

import { agentName } from './data'
import { missing, ok } from './section'
import type { AgentVerdictVM, Section, ThreeWhysVM, ViewModelMeta } from './types'
import { permille } from './util'

const WHY = 1 // codes.json question WHY

export function threeWhys(p: Payload): Section<ThreeWhysVM> {
  const a = p[2]
  if (!a) return missing('module-off')
  const questions = a[AgentKey.questions]
  const s = p[4]
  const sample = s?.[SemanticKey.samples][2] ?? 0
  let ratio: number
  let source: ThreeWhysVM['why']['source']
  if (s && sample > 0) {
    const why = s[SemanticKey.questions].find(([c]) => c === WHY)?.[1] ?? 0
    ratio = why / sample
    source = 'semantic'
  } else {
    ratio = questions > 0 ? Math.min(1, a[AgentKey.whyLex] / questions) : 0
    source = 'lexicon'
  }
  return ok({
    questions,
    why: { share: permille(ratio, 1), count: Math.round(ratio * questions), source },
    confirms: a[AgentKey.confirmLex],
    overrides: a[AgentKey.overrideLex],
  })
}

export function verdictAgentOf(p: Payload): { id: number; name: string } | null {
  const id = p[0][MetaKey.agent]
  return id === 0 ? null : { id, name: agentName(id) }
}

export function agentVerdict(
  p: Payload,
  answers: ViewModelMeta['answers'],
): Section<AgentVerdictVM> {
  const s = p[4]
  if (!s) return missing('module-off')
  const verdicts = [...s[SemanticKey.verdicts]]
  if (verdicts.length === 0) return missing('too-little-data')
  return ok({
    mode: 'agent',
    verdicts,
    answers,
    agentName: verdictAgentOf(p)?.name ?? null,
  })
}
