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
  /**
   * One assistant reply (an API message), with the raw model id. `model` is absent when the log
   * does not name one (a chat export): the reply counts, but in no model family.
   */
  | { kind: 'reply'; at: number; offset: number; model?: string }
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
 * One input (one adapter's data, or one chat export) being fed to an AgentAccumulator: all of
 * its sessions first, then its history, then `end()`.
 */
export interface AgentInputSink {
  /** Count one session. Only numbers are kept (and, with a quoter, the human messages' text). */
  session(s: AgentSession): void
  /** Extra human messages outside the transcripts; call after the input's last session. */
  history(entries: Iterable<readonly [number, number, string?]>): void
  /** Close the input. */
  end(): void
}

/**
 * The agent aggregation fed one session at a time, so a caller can drop each session (and its
 * text) as soon as it is counted. `aggregateAgents` is the batch form. Without a quoter no
 * message text is kept at all.
 */
export class AgentAccumulator {
  private readonly fullYear: Moment[] = []
  private readonly usage = new Map<
    number,
    { sessions: number; messages: number; replies: number }
  >()
  private readonly models = new Map<number, number>()
  private readonly tools = new Map<number, number>()
  private readonly transcriptDays = new Map<number, number[]>()
  private readonly historyDays: number[] = []

  private sessions = 0
  private transcriptMessages = 0
  private chars = 0
  private questions = 0
  private replies = 0
  private interrupts = 0
  private planSessions = 0
  private longestLoop = 0
  private detailed = 0
  private feeling = 0
  private shortFollowups = 0
  private specFirst = 0
  private whyLex = 0
  private confirmLex = 0
  private overrideLex = 0
  private thanks = 0
  private swears = 0
  private loopAt: Stamp | undefined
  private readonly year: number
  private readonly quote: Quoter | undefined

  constructor(year: number, quote?: Quoter) {
    this.year = year
    this.quote = quote
  }

  private inYear(at: number, offset: number): boolean {
    return localTime(at, offset).year === this.year
  }

  private use(agent: number) {
    let u = this.usage.get(agent)
    if (!u) this.usage.set(agent, (u = { sessions: 0, messages: 0, replies: 0 }))
    return u
  }

  /** Start one input for `agent` (agents.json id). */
  begin(agent: number): AgentInputSink {
    const daysWithTranscript = new Set<number>()
    const dayList: number[] = []
    return {
      session: (s) => this.addSession(agent, s, daysWithTranscript, dayList),
      history: (entries) => this.addHistory(agent, entries, daysWithTranscript),
      end: () => {
        if (dayList.length) this.transcriptDays.set(agent, dayList)
      },
    }
  }

  private addSession(
    agent: number,
    s: AgentSession,
    daysWithTranscript: Set<number>,
    dayList: number[],
  ): void {
    for (const e of s.events) {
      if (!this.inYear(e.at, e.offset)) continue
      if (e.kind === 'tool')
        this.tools.set(toolId(e.name), (this.tools.get(toolId(e.name)) ?? 0) + 1)
    }
    if (!s.human) return
    if (!s.events.some((e) => e.kind === 'human' && this.inYear(e.at, e.offset))) return
    const u = this.use(agent)
    this.sessions++
    u.sessions++
    if (s.plan) this.planSessions++

    let loop = 0
    let loopStart: Stamp | undefined
    let seenHuman = false
    let firstHuman = true
    for (const e of s.events) {
      if (!this.inYear(e.at, e.offset)) continue
      if (e.kind === 'reply') {
        this.replies++
        u.replies++
        if (e.model !== undefined) {
          const m = modelId(e.model)
          this.models.set(m, (this.models.get(m) ?? 0) + 1)
        }
        continue
      }
      if (e.kind === 'interrupt') {
        this.interrupts++
        continue
      }
      if (e.kind !== 'human') continue
      const day = localTime(e.at, e.offset).day
      daysWithTranscript.add(day)
      dayList.push(day)
      this.fullYear.push({
        at: e.at,
        offset: e.offset,
        agent,
        text: this.quote ? e.text : undefined,
      })
      u.messages++
      this.transcriptMessages++
      const text = e.text
      const len = graphemes(text)
      this.chars += len
      const q = isQuestion(text)
      if (q) this.questions++
      if (q && isWhy(text)) this.whyLex++
      if (isConfirm(text)) this.confirmLex++
      if (seenHuman && isOverride(text)) this.overrideLex++
      if (isDetailed(text)) this.detailed++
      if (hasFeeling(text)) this.feeling++
      if (isThanks(text)) this.thanks++
      if (isSwear(text)) this.swears++
      if (firstHuman && isNumberedSpec(text)) this.specFirst++
      firstHuman = false
      seenHuman = true
      if (isShortCorrection(text, len)) {
        this.shortFollowups++
        loop++
        if (loop === 1) loopStart = [e.at, e.offset]
        if (loop > this.longestLoop) {
          this.longestLoop = loop
          this.loopAt = loopStart
        }
      } else loop = 0
    }
  }

  private addHistory(
    agent: number,
    entries: Iterable<readonly [number, number, string?]>,
    daysWithTranscript: Set<number>,
  ): void {
    for (const [at, offset, text] of entries) {
      if (!this.inYear(at, offset)) continue
      const day = localTime(at, offset).day
      this.historyDays.push(day)
      if (daysWithTranscript.has(day)) continue
      this.fullYear.push({ at, offset, agent, text: this.quote ? text : undefined })
      this.use(agent).messages++
    }
  }

  /** The agent module (null without a human message in the year) and the day lists. */
  finish(): AgentAggregate {
    const { fullYear, transcriptDays, historyDays } = this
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
    if (this.quote) {
      for (const m of fullYear) {
        if (localTime(m.at, m.offset).day !== firstDay) break
        firstText = m.text === undefined ? undefined : this.quote(m.text)
        if (firstText) break
      }
    }

    const usageList: AgentUsage[] = [...this.usage.entries()]
      .filter(([, u]) => u.messages + u.sessions + u.replies > 0)
      .sort((a, b) => b[1].messages - a[1].messages || a[0] - b[0])
      .map(([agent, u]) => [agent, u.sessions, u.messages, u.replies] as const)

    const { sessions, transcriptMessages, chars, loopAt } = this
    const module: AgentModule = {
      [AgentKey.usage]: usageList,
      [AgentKey.models]: descending(this.models).slice(0, 8),
      [AgentKey.sessions]: sessions,
      [AgentKey.messages]: fullYear.length,
      [AgentKey.chars]: chars,
      [AgentKey.questions]: this.questions,
      [AgentKey.replies]: this.replies,
      [AgentKey.hourWeek]: hourWeek,
      [AgentKey.firstRequest]: stamp(fullYear[0]!),
      [AgentKey.message42]: fullYear.length >= 42 ? stamp(fullYear[41]!) : null,
      [AgentKey.interrupts]: this.interrupts,
      [AgentKey.planSessions]: this.planSessions,
      [AgentKey.longestLoop]: this.longestLoop,
      [AgentKey.tools]: descending(this.tools).slice(0, 12),
      [AgentKey.axes]: {
        [AgentAxesKey.charsPerMessage]: transcriptMessages
          ? Math.round(chars / transcriptMessages)
          : 0,
        [AgentAxesKey.messagesPerSession]: sessions
          ? Math.round((transcriptMessages * 10) / sessions)
          : 0,
        [AgentAxesKey.detailed]: permille(this.detailed, transcriptMessages),
        [AgentAxesKey.feeling]: permille(this.feeling, transcriptMessages),
        [AgentAxesKey.shortFollowups]: permille(this.shortFollowups, transcriptMessages),
        [AgentAxesKey.interruptRate]: permille(this.interrupts, transcriptMessages),
        [AgentAxesKey.planRate]: permille(this.planSessions, sessions),
        [AgentAxesKey.specFirst]: permille(this.specFirst, sessions),
      },
      [AgentKey.whyLex]: this.whyLex,
      [AgentKey.confirmLex]: this.confirmLex,
      [AgentKey.overrideLex]: this.overrideLex,
      [AgentKey.transcriptMessages]: transcriptMessages,
      ...(firstText === undefined ? {} : { [AgentKey.firstText]: firstText }),
      [AgentKey.firstAgent]: first.agent,
      ...(loopAt === undefined ? {} : { [AgentKey.loopAt]: loopAt }),
      [AgentKey.warmth]: [this.thanks, this.swears] as const,
    }
    return { module, transcriptDays, historyDays }
  }
}

/**
 * Merge the per-agent data for one year. The full-year message list is the transcripts plus,
 * for days without any transcript prompt from that agent, its history timestamps.
 */
export function aggregateAgents(
  inputs: AgentInput[],
  year: number,
  quote?: Quoter,
): AgentAggregate {
  const acc = new AgentAccumulator(year, quote)
  for (const { agent, data } of inputs) {
    const sink = acc.begin(agent)
    for (const s of data.sessions) sink.session(s)
    sink.history(data.history)
    sink.end()
  }
  return acc.finish()
}
