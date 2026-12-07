// Pure agent aggregation: normalized sessions -> agent payload map (docs/contracts/payload.cddl
// "2 agent"). The collector feeds it coding-agent transcripts; the web app feeds it chat exports
// read in the browser, so both produce the same module from the same kind of session.

import {
  graphemes,
  hasFeeling,
  isConfirm,
  isDetailed,
  isNumberedSpec,
  isOverride,
  isQuestion,
  isShortCorrection,
  isSwear,
  isThanks,
  isWhy,
} from './agent-lexicon'
import { modelId, toolId } from './dicts'
import { descending, localTime, permille } from './git-features'
import { AgentAxesKey, AgentKey, type AgentModule, type AgentUsage, type Stamp } from './schema'

// Normalized agent transcript model. Each source (a collector adapter, a web export parser) turns
// its own log format into AgentSession objects; aggregateAgents computes the payload from these
// alone.

export type AgentEvent =
  /** A message the human typed. `text` stays in memory; only counts leave the collector. */
  | { kind: 'human'; at: number; offset: number; text: string }
  /** One assistant reply (an API message), with the raw model id. */
  | { kind: 'reply'; at: number; offset: number; model: string }
  /** One tool call, by tool name only (never its input or result). */
  | { kind: 'tool'; at: number; offset: number; name: string }
  /** The human interrupted a turn. */
  | { kind: 'interrupt'; at: number; offset: number }

export interface AgentSession {
  /** agents.json id. */
  agent: number
  /** Unique within the agent (dedup key). */
  id: string
  /** False for subagent / review threads: their tool calls count, nothing else does. */
  human: boolean
  /** The session used plan mode at least once. */
  plan: boolean
  /** Events in file order. */
  events: AgentEvent[]
}

export interface AgentSourceData {
  sessions: AgentSession[]
  /**
   * Extra human messages outside the transcripts (Claude Code history.jsonl), each
   * `[epoch, offset, text?]`. The text only ever leaves as the masked first message of the year.
   */
  history: [number, number, string?][]
}

export interface AgentInput {
  agent: number
  data: AgentSourceData
}

interface Moment {
  at: number
  offset: number
  agent: number
  text?: string
}

/** Turns a raw message into the masked one-line quote, or undefined (see semantic/mask.ts). */
export type Quoter = (text: string) => string | undefined

export interface AgentAggregate {
  module: AgentModule | null
  /** Local days of transcript and history data, for meta 6. */
  transcriptDays: Map<number, number[]>
  historyDays: number[]
}

/**
 * Merge the per-agent data for one year. The full-year message list is the transcripts plus,
 * for days without any transcript prompt from that agent, its history timestamps.
 */
export function aggregateAgents(
  inputs: AgentInput[],
  year: number,
  quote: Quoter = () => undefined,
): AgentAggregate {
  const inYear = (at: number, offset: number) => localTime(at, offset).year === year

  const fullYear: Moment[] = []
  const usage = new Map<number, { sessions: number; messages: number; replies: number }>()
  const models = new Map<number, number>()
  const tools = new Map<number, number>()
  const transcriptDays = new Map<number, number[]>()
  const historyDays: number[] = []

  let sessions = 0
  let transcriptMessages = 0
  let chars = 0
  let questions = 0
  let replies = 0
  let interrupts = 0
  let planSessions = 0
  let longestLoop = 0
  let detailed = 0
  let feeling = 0
  let shortFollowups = 0
  let specFirst = 0
  let whyLex = 0
  let confirmLex = 0
  let overrideLex = 0
  let thanks = 0
  let swears = 0
  let loopAt: Stamp | undefined

  const use = (agent: number) => {
    let u = usage.get(agent)
    if (!u) usage.set(agent, (u = { sessions: 0, messages: 0, replies: 0 }))
    return u
  }

  for (const { agent, data } of inputs) {
    const daysWithTranscript = new Set<number>()
    const dayList: number[] = []
    for (const s of data.sessions) {
      for (const e of s.events) {
        if (!inYear(e.at, e.offset)) continue
        if (e.kind === 'tool') tools.set(toolId(e.name), (tools.get(toolId(e.name)) ?? 0) + 1)
      }
      if (!s.human) continue
      const humans = s.events.filter((e) => e.kind === 'human' && inYear(e.at, e.offset))
      if (humans.length === 0) continue
      const u = use(agent)
      sessions++
      u.sessions++
      if (s.plan) planSessions++

      let loop = 0
      let loopStart: Stamp | undefined
      let seenHuman = false
      let firstHuman = true
      for (const e of s.events) {
        if (!inYear(e.at, e.offset)) continue
        if (e.kind === 'reply') {
          replies++
          u.replies++
          const m = modelId(e.model)
          models.set(m, (models.get(m) ?? 0) + 1)
          continue
        }
        if (e.kind === 'interrupt') {
          interrupts++
          continue
        }
        if (e.kind !== 'human') continue
        const day = localTime(e.at, e.offset).day
        daysWithTranscript.add(day)
        dayList.push(day)
        fullYear.push({ at: e.at, offset: e.offset, agent, text: e.text })
        u.messages++
        transcriptMessages++
        const text = e.text
        const len = graphemes(text)
        chars += len
        const q = isQuestion(text)
        if (q) questions++
        if (q && isWhy(text)) whyLex++
        if (isConfirm(text)) confirmLex++
        if (seenHuman && isOverride(text)) overrideLex++
        if (isDetailed(text)) detailed++
        if (hasFeeling(text)) feeling++
        if (isThanks(text)) thanks++
        if (isSwear(text)) swears++
        if (firstHuman && isNumberedSpec(text)) specFirst++
        firstHuman = false
        seenHuman = true
        if (isShortCorrection(text, len)) {
          shortFollowups++
          loop++
          if (loop === 1) loopStart = [e.at, e.offset]
          if (loop > longestLoop) {
            longestLoop = loop
            loopAt = loopStart
          }
        } else loop = 0
      }
    }
    if (dayList.length) transcriptDays.set(agent, dayList)
    for (const [at, offset, text] of data.history) {
      if (!inYear(at, offset)) continue
      const day = localTime(at, offset).day
      historyDays.push(day)
      if (daysWithTranscript.has(day)) continue
      fullYear.push({ at, offset, agent, text })
      use(agent).messages++
    }
  }

  if (fullYear.length === 0) return { module: null, transcriptDays, historyDays }

  fullYear.sort((a, b) => a.at - b.at || a.agent - b.agent)
  const hourWeek = new Array<number>(168).fill(0)
  for (const m of fullYear) {
    const t = localTime(m.at, m.offset)
    hourWeek[t.weekday * 24 + t.hour]!++
  }
  const stamp = (m: Moment): Stamp => [m.at, m.offset]
  const first = fullYear[0]!
  // The first message with readable text on the first message's day stands in for it, so a
  // leading slash command or pasted log does not hide the question.
  const firstDay = localTime(first.at, first.offset).day
  let firstText: string | undefined
  for (const m of fullYear) {
    if (localTime(m.at, m.offset).day !== firstDay) break
    firstText = m.text === undefined ? undefined : quote(m.text)
    if (firstText) break
  }

  const usageList: AgentUsage[] = [...usage.entries()]
    .filter(([, u]) => u.messages + u.sessions + u.replies > 0)
    .sort((a, b) => b[1].messages - a[1].messages || a[0] - b[0])
    .map(([agent, u]) => [agent, u.sessions, u.messages, u.replies] as const)

  const module: AgentModule = {
    [AgentKey.usage]: usageList,
    [AgentKey.models]: descending(models).slice(0, 8),
    [AgentKey.sessions]: sessions,
    [AgentKey.messages]: fullYear.length,
    [AgentKey.chars]: chars,
    [AgentKey.questions]: questions,
    [AgentKey.replies]: replies,
    [AgentKey.hourWeek]: hourWeek,
    [AgentKey.firstRequest]: stamp(fullYear[0]!),
    [AgentKey.message42]: fullYear.length >= 42 ? stamp(fullYear[41]!) : null,
    [AgentKey.interrupts]: interrupts,
    [AgentKey.planSessions]: planSessions,
    [AgentKey.longestLoop]: longestLoop,
    [AgentKey.tools]: descending(tools).slice(0, 12),
    [AgentKey.axes]: {
      [AgentAxesKey.charsPerMessage]: transcriptMessages
        ? Math.round(chars / transcriptMessages)
        : 0,
      [AgentAxesKey.messagesPerSession]: sessions
        ? Math.round((transcriptMessages * 10) / sessions)
        : 0,
      [AgentAxesKey.detailed]: permille(detailed, transcriptMessages),
      [AgentAxesKey.feeling]: permille(feeling, transcriptMessages),
      [AgentAxesKey.shortFollowups]: permille(shortFollowups, transcriptMessages),
      [AgentAxesKey.interruptRate]: permille(interrupts, transcriptMessages),
      [AgentAxesKey.planRate]: permille(planSessions, sessions),
      [AgentAxesKey.specFirst]: permille(specFirst, sessions),
    },
    [AgentKey.whyLex]: whyLex,
    [AgentKey.confirmLex]: confirmLex,
    [AgentKey.overrideLex]: overrideLex,
    [AgentKey.transcriptMessages]: transcriptMessages,
    ...(firstText === undefined ? {} : { [AgentKey.firstText]: firstText }),
    [AgentKey.firstAgent]: first.agent,
    ...(loopAt === undefined ? {} : { [AgentKey.loopAt]: loopAt }),
    [AgentKey.warmth]: [thanks, swears] as const,
  }
  return { module, transcriptDays, historyDays }
}
