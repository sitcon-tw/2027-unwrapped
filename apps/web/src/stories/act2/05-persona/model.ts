import { act2Copy } from '@unwrapped/content/copy/act2'
import type { AgentPersonaVM, AxisKey, AxisVM, ViewModel } from '@unwrapped/model'

import { personaLine, personaName } from '@/cards/templates/labels'
import { fill } from '@/stories/common'
import { duration, stagger } from '@/styles/motion'

import { spoken } from '../common'

export const PERSONA_MS = 10000

/** Storyboard 2.5 timeline (ms). */
export const T25 = { label: 120, code: 480, afterCode: 200, axes: 2800 } as const

export const AXIS_ORDER: readonly AxisKey[] = ['energy', 'detail', 'tone', 'process']

/** Left (low letter) and right (high letter) end labels per axis. */
export const AXIS_ENDS: Record<AxisKey, { low: string; high: string }> = {
  energy: { low: act2Copy.axisLurker.text, high: act2Copy.axisHyper.text },
  detail: { low: act2Copy.axisAbstract.text, high: act2Copy.axisDetailed.text },
  tone: { low: act2Copy.axisMechanical.text, high: act2Copy.axisFeeling.text },
  process: { low: act2Copy.axisIterative.text, high: act2Copy.axisJudging.text },
}

export function personaValue(vm: ViewModel): AgentPersonaVM | null {
  const s = vm['agent-persona']
  return s.ok && vm.meta.has.agent ? s.value : null
}

/** Dot position 0..1 from the low end. */
export function axisFraction(a: AxisVM): number {
  return a.position.permille / 1000
}

/** True when the axis landed on its high letter (H/D/F/J). */
export function isHigh(a: AxisVM): boolean {
  return 'HDFJ'.includes(a.letter)
}

/** Letters land one by one; the nickname follows once the last has settled. */
export function codeTimes() {
  const lastAt = T25.code + 3 * stagger.item
  const settled = lastAt + duration.enterHero
  const name = settled + T25.afterCode
  const line = name + T25.afterCode
  return { letter: (i: number) => T25.code + i * stagger.item, settled, name, line }
}

export function personaAnnounce(vm: ViewModel): string {
  const p = personaValue(vm)
  if (!p) return ''
  return spoken(
    act2Copy.personaLabel.text,
    p.code,
    personaName(p.code),
    personaLine(p.code),
  )
}

/** Your own number behind one axis ("每則平均 182 字…"); null without the evidence. */
export function evidenceText(p: AgentPersonaVM, axis: AxisKey): string | null {
  const e = p.evidence
  if (!e) return null
  const pct = (permille: number) => Math.round(permille / 10)
  switch (axis) {
    case 'energy':
      return fill(act2Copy.evidenceEnergy.text, {
        chars: e.charsPerMessage,
        messages: Math.round(e.messagesPerSession / 10),
      })
    case 'detail':
      return fill(act2Copy.evidenceDetail.text, { pct: pct(e.detailed) })
    case 'tone':
      return fill(act2Copy.evidenceTone.text, { pct: pct(e.feeling) })
    case 'process':
      return fill(act2Copy.evidenceProcess.text, {
        interrupt: pct(e.interruptRate),
        plan: pct(e.planRate),
      })
  }
}
