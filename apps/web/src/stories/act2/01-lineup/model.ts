import { act2Copy, toolVerbs } from '@unwrapped/content/copy/act2'
import type { AgentLineupVM, ViewModel } from '@unwrapped/model'

import { countUpEnds } from '@/motion'
import { fill, formatNumber, momentVars } from '@/stories/common'
import { stagger } from '@/styles/motion'

import { rangeText } from '../common'

/** 2.1 runs 8s; as 2.0 (no agent) the same slot runs 5s (storyboard 0.6). */
export const LINEUP_MS = 8000
export const SOLO_MS = 5000

/** Storyboard 2.1 timeline (ms). */
export const T21 = {
  label: 120,
  sessions: 360,
  /** Orbits draw one after another from here. */
  orbits: 360,
  orbitDraw: 900,
  modelsAfterCount: 400,
  range: 2400,
  clue: 5200,
} as const

/** Storyboard 2.0: the lone planet shows first, the sentence after. */
export const T20 = { sentence: 600 } as const

/** Orbits drawn: one per agent, at most four (the rest would crowd the planet). */
export const MAX_ORBITS = 4
/** Session dots per orbit before switching to density (a dotted ring). */
export const MAX_DOTS = 42

export function lineupValue(vm: ViewModel): AgentLineupVM | null {
  const s = vm['agent-lineup']
  return s.ok && vm.meta.has.agent && s.value.agents.length > 0 ? s.value : null
}

/** 2.0 plays in this slot: a payload with no agent module (meta.soloInterlude). */
export function isSolo(vm: ViewModel): boolean {
  return vm.meta.soloInterlude && lineupValue(vm) === null
}

export function lineupAvailable(vm: ViewModel): boolean {
  return lineupValue(vm) !== null || vm.meta.soloInterlude
}

export function lineupDuration(vm: ViewModel): number {
  return isSolo(vm) ? SOLO_MS : LINEUP_MS
}

/** Agents with orbits, busiest first. */
export function orbitAgents(l: AgentLineupVM): AgentLineupVM['agents'] {
  return [...l.agents].sort((a, b) => b.sessions - a.sessions).slice(0, MAX_ORBITS)
}

/** Top three models by replies (the pills in Z3). */
export function topModels(l: AgentLineupVM): string[] {
  return [...l.models]
    .sort((a, b) => b.replies - a.replies)
    .slice(0, 3)
    .map((x) => x.name)
}

/** "第 42 則訊息：1/9 23:42"; null below 42 human messages. */
export function lineup42Text(vm: ViewModel): string | null {
  const y = vm['year-in-answers']
  const m42 = y.ok ? y.value.message42 : null
  return m42 ? fill(act2Copy.lineup42.text, momentVars(m42)) : null
}

export function lineupRangeText(l: AgentLineupVM): string | null {
  return rangeText(l.range)
}

/** Z3 timings after the session count settles. */
export function lineupTimes(l: AgentLineupVM) {
  const count = countUpEnds(l.sessions, T21.sessions)
  const models = count.settle + T21.modelsAfterCount
  return { count, models, words: models + stagger.item }
}

const list = new Intl.ListFormat('zh-TW', { type: 'conjunction', style: 'short' })

export function lineupAnnounce(vm: ViewModel): string {
  if (isSolo(vm)) return act2Copy.soloTitle.text
  const l = lineupValue(vm)
  if (!l) return ''
  return fill(act2Copy.lineupAnnounce.text, {
    agents: list.format(l.agents.map((a) => a.name)),
    sessions: formatNumber(l.sessions),
  })
}

/** Characters per A4 page for "大約 N 頁 A4". */
export const LINEUP_PAGE_CHARS = 500

/** "大約 N 頁 A4"; null below one page. */
export function pagesText(l: AgentLineupVM): string | null {
  const pages = Math.round(l.charsTyped / LINEUP_PAGE_CHARS)
  return pages >= 1 ? fill(act2Copy.lineupPages.text, { pages: formatNumber(pages) }) : null
}

/** "它們替你跑了 1,203 次指令、讀了 4,000 次檔案"; null without known tools. */
export function didText(l: AgentLineupVM): string | null {
  const verbs: Readonly<Record<string, { text: string }>> = toolVerbs
  const things = l.tools
    .flatMap((t) => {
      const verb = verbs[t.key]
      return verb && t.calls > 0 ? [fill(verb.text, { count: formatNumber(t.calls) })] : []
    })
    .slice(0, 2)
  return things.length
    ? fill(act2Copy.lineupDid.text, { things: things.join(act2Copy.lineupThingsJoin.text) })
    : null
}
