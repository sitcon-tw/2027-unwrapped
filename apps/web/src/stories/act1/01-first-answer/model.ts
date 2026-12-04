import { act1Copy } from '@unwrapped/content/copy/act1'
import type { LocalMoment, ViewModel } from '@unwrapped/model'

import { fill, momentVars } from '@/stories/common'

/**
 * Which layout 1.1 plays (storyboard skip rules): both moments; only the
 * commit (no agent: label 2 and date 2 drop); or only the agent request (no
 * git: date 2 becomes the hero).
 */
export type FirstAnswerLayout =
  | { kind: 'both'; commit: LocalMoment; agent: LocalMoment }
  | { kind: 'commit'; commit: LocalMoment }
  | { kind: 'agent'; agent: LocalMoment }

export function firstAnswerLayout(vm: ViewModel): FirstAnswerLayout | null {
  const section = vm['first-answer']
  if (!section.ok) return null
  const { firstCommit: commit, firstAgentRequest: agent } = section.value
  if (commit && agent) return { kind: 'both', commit, agent }
  if (commit) return { kind: 'commit', commit }
  if (agent) return { kind: 'agent', agent }
  return null
}

export const dateTimeText = (m: LocalMoment) => fill(act1Copy.dateTime.text, momentVars(m))
export const dateOnlyText = (m: LocalMoment) => fill(act1Copy.dateOnly.text, momentVars(m))

/** The date part of act1.dateTime (everything before `{time}`), filled. */
export function datePartOfDateTime(m: LocalMoment): string {
  const [before = ''] = act1Copy.dateTime.text.split('{time}')
  return fill(before, momentVars(m)).trim()
}

export function firstAnswerAnnounce(vm: ViewModel): string {
  const layout = firstAnswerLayout(vm)
  if (!layout) return ''
  if (layout.kind === 'agent')
    return `${act1Copy.firstAgentLabel.text} ${dateOnlyText(layout.agent)}`
  const first = `${act1Copy.firstCommitLabel.text} ${dateTimeText(layout.commit)}`
  if (layout.kind === 'commit') return first
  return `${first}. ${act1Copy.firstAgentLabel.text} ${dateOnlyText(layout.agent)}`
}
