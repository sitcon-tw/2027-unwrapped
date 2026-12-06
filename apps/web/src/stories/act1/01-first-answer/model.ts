import { act1Copy } from '@unwrapped/content/copy/act1'
import type { FirstAnswerVM, LocalMoment, ViewModel } from '@unwrapped/model'

import { fill, formatNumber, momentVars } from '@/stories/common'

/** From this many days without an agent, the craftsman line shows. */
export const CRAFTSMAN_DAYS = 60

/**
 * Which layout 1.1 plays: the agent beat first (with the question when known), then the first
 * commit and the days between (`both`); only the commit (no agent); or only the agent (no git).
 */
export type FirstAnswerLayout =
  | { kind: 'both'; commit: LocalMoment; agent: LocalMoment; v: FirstAnswerVM }
  | { kind: 'commit'; commit: LocalMoment; v: FirstAnswerVM }
  | { kind: 'agent'; agent: LocalMoment; v: FirstAnswerVM }

export function firstAnswerLayout(vm: ViewModel): FirstAnswerLayout | null {
  const section = vm['first-answer']
  if (!section.ok) return null
  const v = section.value
  const { firstCommit: commit, firstAgentRequest: agent } = v
  if (commit && agent) return { kind: 'both', commit, agent, v }
  if (commit) return { kind: 'commit', commit, v }
  if (agent) return { kind: 'agent', agent, v }
  return null
}

export const dateTimeText = (m: LocalMoment) => fill(act1Copy.dateTime.text, momentVars(m))
export const dateOnlyText = (m: LocalMoment) => fill(act1Copy.dateOnly.text, momentVars(m))

/** The date part of act1.dateTime (everything before `{time}`), filled. */
export function datePartOfDateTime(m: LocalMoment): string {
  const [before = ''] = act1Copy.dateTime.text.split('{time}')
  return fill(before, momentVars(m)).trim()
}

/** 「the question」, or null when the collector had no readable text for it. */
export function questionText(v: FirstAnswerVM): string | null {
  return v.firstAgentText ? fill(act1Copy.firstAskQuote.text, { text: v.firstAgentText }) : null
}

/** "你過了 N 天沒有 Agent 的日子！"; null when there is no gap to tell. */
export function daysText(v: FirstAnswerVM): string | null {
  return v.daysWithoutAgent === null
    ? null
    : fill(act1Copy.daysWithoutAgent.text, { days: formatNumber(v.daysWithoutAgent) })
}

/**
 * The line under the days: the agent logs look cut (retention) -> "{agent} 可能吃掉了你…"; a
 * long stretch without one -> "好一个老工匠！"; else nothing.
 */
export function daysAside(v: FirstAnswerVM): string | null {
  if (v.historyCut) {
    const [, month, day] = v.historyCut.from.split('-').map(Number)
    return fill(act1Copy.historyCut.text, {
      agent: v.historyCut.agent,
      month: month ?? 0,
      day: day ?? 0,
    })
  }
  if (v.daysWithoutAgent !== null && v.daysWithoutAgent >= CRAFTSMAN_DAYS)
    return act1Copy.oldCraftsman.text
  return null
}

export function firstAnswerAnnounce(vm: ViewModel): string {
  const layout = firstAnswerLayout(vm)
  if (!layout) return ''
  const parts: string[] = []
  if (layout.kind !== 'commit') {
    const q = questionText(layout.v)
    parts.push(
      q
        ? `${act1Copy.firstAskLabel.text} ${q}`
        : `${act1Copy.firstAskNoText.text} ${dateTimeText(layout.agent)}`,
    )
  }
  if (layout.kind !== 'agent') {
    const label =
      layout.kind === 'both' ? act1Copy.firstCommitThen.text : act1Copy.firstCommitLabel.text
    parts.push(`${label} ${dateTimeText(layout.commit)}`)
  }
  for (const line of [daysText(layout.v), daysAside(layout.v)]) if (line) parts.push(line)
  if (layout.v.firstAgent) parts.push(`${act1Copy.firstAgentWith.text} ${layout.v.firstAgent.name}`)
  return parts.join('. ')
}
