// Sampling for the semantic tasks: frustrated-message prefilter (lexicon + heuristics), question
// sample, session skeletons. Inputs are in-memory typed messages and sessions from the agent
// module; outputs are still raw text, masked later in tasks.ts.

import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }

import type { AgentSession } from '../agents/types'
import {
  isConfirm,
  isOverride,
  isQuestion,
  isShortCorrection,
  isSwear,
  isThanks,
} from '../agents/lexicon'
import type { HumanMessageRef } from '../modules/types'
import { localTime } from '../time'

export type Rng = () => number

export function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

export function pick<T>(xs: readonly T[], n: number, rng: Rng): T[] {
  return shuffle(xs, rng).slice(0, n)
}

// ------------------------------------------------------------------------------------ anger

/** Strong signals (swearing, insults, explicit anger): weight 2. */
const STRONG =
  /(幹|靠北|靠|媽的|他媽|白癡|白痴|智障|爛透|垃圾|廢物|氣死|火大|受不了|煩死|\bwtf\b|\bfuck|\bshit\b|\bdamn\b|\bstupid\b|\buseless\b|\bidiot)/i

/** Complaint signals aimed at the agent: weight 1 each (counted once per pattern). */
const COMPLAINTS: RegExp[] = [
  /(不對|錯了|搞錯|弄錯|不是這樣|不是這個意思|不是我要的|我不是說|\bwrong\b|\bnot what i\b)/i,
  /(又壞|還是壞|還是不行|還是錯|還是一樣|又錯|又來|又是|又漏|\bstill (broken|failing|wrong|not)\b|\bagain\b)/i,
  /(沒叫你|誰叫你|不要亂|別亂|我只要|\bdidn'?t ask\b|\bwho told you\b)/i,
  /(我說過|我講過|說了不要|講了不准|規則寫|一開始就講|\bi (said|told you)\b)/i,
  /(根本不存在|不存在|哪來的|你編的|自己生出來|\bdoesn'?t exist\b|\bmade (it|that) up\b|\bhallucinat)/i,
  /(你剛剛|前面你說|上一輪|你一下說|\byou just said\b)/i,
  /(敷衍|偷懶|只留了|TODO 就|刪掉測試|把測試刪|\blazy\b)/i,
  /(太慢|好慢|慢死|跑了.{0,4}(分鐘|小時)|\btoo slow\b|\btaking forever\b)/i,
  /(講重點|太長了|不用解釋|廢話|囉嗦|\btoo long\b|\btl;?dr\b|\bjust give me\b)/i,
  /(不要問|別問|不用問|直接做|一直問|\bjust do it\b|\bstop asking\b)/i,
  /(第[二三四五六七八九十兩\d]+次|已經犯|一犯再犯|同一個錯|\bsecond time\b|\bthird time\b)/i,
  /(改回來|復原|還原|\brevert\b|\bundo\b|\bstop\b|停下|停！|停!)/i,
  /(為什麼又|為什麼要改|為什麼不聽|怎麼又|\bwhy did you\b|\bwhy would you\b)/i,
]

const PUNCT = /([?？]{2,}|[!！]{2,}|[?？][!！]|[!！][?？])/
const SHOUT = /\b[A-Z]{3,}\b(?:\W+\b[A-Z]{3,}\b){2,}/

/** Frustration score of one typed message (0 = not a candidate). */
export function angerScore(text: string): number {
  let s = STRONG.test(text) ? 2 : 0
  for (const r of COMPLAINTS) if (r.test(text)) s++
  if (PUNCT.test(text)) s++
  if (SHOUT.test(text)) s++
  return s
}

export const TARGET = { anger: 100, sessions: 30, questions: 120, verdictSamples: 30 } as const

/** Up to `n` most frustrated-looking messages (score >= 2 first, then 1), random within a score. */
export function selectAnger(
  msgs: readonly HumanMessageRef[],
  rng: Rng,
  n: number = TARGET.anger,
): HumanMessageRef[] {
  const scored = shuffle(msgs, rng)
    .map((m) => ({ m, s: angerScore(m.text) }))
    .filter((x) => x.s > 0)
  scored.sort((a, b) => Math.min(b.s, 3) - Math.min(a.s, 3))
  return scored.slice(0, n).map((x) => x.m)
}

export function selectQuestions(
  msgs: readonly HumanMessageRef[],
  rng: Rng,
  n: number = TARGET.questions,
): HumanMessageRef[] {
  return pick(
    msgs.filter((m) => isQuestion(m.text)),
    n,
    rng,
  )
}

/**
 * Sample messages for the verdict task: mix up to 8 frustrated/emotional messages with general
 * ones so the agent hears both the owner's everyday style and their breaking points.
 */
export function selectVerdictSamples(
  msgs: readonly HumanMessageRef[],
  rng: Rng,
  n: number = TARGET.verdictSamples,
): HumanMessageRef[] {
  const spicy = selectAnger(msgs, rng, Math.min(8, Math.floor(n / 3)))
  const seen = new Set(spicy)
  const rest = pick(
    msgs.filter((m) => !seen.has(m)),
    Math.max(0, n - spicy.length),
    rng,
  )
  return shuffle([...spicy, ...rest], rng)
}

// --------------------------------------------------------------------------------- sessions

/** Tool name -> short lower-case kind used in skeletons (`read×4`). */
const TOOL_KIND: [RegExp, string][] = [
  [/^mcp__/, 'mcp'],
  [/^(read|notebookread|read_file|view|view_image|cat)$/i, 'read'],
  [/^(edit|multiedit|notebookedit|apply_patch|str_replace\w*|update_file)$/i, 'edit'],
  [/^(write|create_file|write_file)$/i, 'write'],
  [/^(bash|bashoutput|killshell|killbash|shell|exec_command|local_shell|run|terminal)$/i, 'bash'],
  [/^(grep|search|rg|search_files)$/i, 'grep'],
  [/^(glob|ls|list_dir|list_files|find)$/i, 'glob'],
  [/^(webfetch|websearch|web_search|fetch|browser\w*)$/i, 'web'],
  [/^(task|agent|spawn\w*|subagent)$/i, 'task'],
  [/^(todowrite|todoread|update_plan|plan)$/i, 'todo'],
]

export function toolKind(name: string): string {
  for (const [re, k] of TOOL_KIND) if (re.test(name)) return k
  const letters = name
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, 12)
  return letters || 'other'
}

/** At most this many entries in a skeleton tool sequence. */
const MAX_TOOL_RUNS = 16

export interface Skeleton {
  turns: number
  interrupts: number
  planMode: boolean
  tools: string[]
}

export interface SessionSample {
  skeleton: Skeleton
  first: string
  samples: string[]
  /** `[at, offset, minutes, humanMessages, interrupts]` of the session in the year. */
  meta: [number, number, number, number, number]
}

export function skeleton(s: AgentSession): Skeleton {
  let turns = 0
  let interrupts = 0
  const runs: [string, number][] = []
  for (const e of s.events) {
    if (e.kind === 'human') turns++
    else if (e.kind === 'interrupt') interrupts++
    else if (e.kind === 'tool') {
      const k = toolKind(e.name)
      const last = runs[runs.length - 1]
      if (last && last[0] === k) last[1]++
      else runs.push([k, 1])
    }
  }
  return {
    turns,
    interrupts,
    planMode: s.plan,
    tools: runs.slice(0, MAX_TOOL_RUNS).map(([k, n]) => `${k}×${n}`),
  }
}

/** Evenly spaced picks from `xs` (keeps time order). */
function spread<T>(xs: readonly T[], n: number): T[] {
  if (xs.length <= n) return [...xs]
  return Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)] as T)
}

/** Up to `n` sessions with at least one typed message in `year`. */
export function selectSessions(
  sessions: readonly AgentSession[],
  year: number,
  rng: Rng,
  n: number = TARGET.sessions,
): SessionSample[] {
  const eligible = sessions.filter((s) =>
    s.events.some((e) => e.kind === 'human' && localTime(e.at, e.offset).year === year),
  )
  return pick(eligible, n, rng).map((s) => {
    const texts = s.events.flatMap((e) => (e.kind === 'human' && e.text ? [e.text] : []))
    const sk = skeleton(s)
    const timed = s.events.filter((e) => localTime(e.at, e.offset).year === year)
    const start = timed[0] ?? s.events[0]!
    const end = timed[timed.length - 1] ?? start
    const minutes = Math.max(0, Math.round((end.at - start.at) / 60))
    return {
      skeleton: sk,
      first: texts[0] ?? '',
      samples: spread(texts.slice(1), 5),
      meta: [start.at, start.offset, minutes, sk.turns, sk.interrupts],
    }
  })
}

// ---------------------------------------------------------------------------------- summary

export interface Summary {
  messages: number
  questionShare: number
  sessions: number
  medianTurnsPerSession: number
  interrupts: number
  planModeSessions: number
  busiestHours: number[]
  lateNightShare: number
  medianMessageLength: number
  topTools: string[]
  thanksCount: number
  swearCount: number
  confirmCount: number
  overrideCount: number
  longestLoop: number
  agentsUsed: { name: string; share: number }[]
}

const AGENT_NAMES = new Map(
  (agentsDict.entries as readonly { id: number; name: string }[]).map((e) => [e.id, e.name]),
)

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] as number
}

/** Year summary for the verdict task: counts and shares only, no text. */
export function summarize(
  msgs: readonly HumanMessageRef[],
  sessions: readonly AgentSession[],
  year: number,
): Summary {
  const hours = new Array<number>(24).fill(0)
  const byAgent = new Map<number, number>()
  let thanksCount = 0
  let swearCount = 0
  let confirmCount = 0
  for (const m of msgs) {
    hours[localTime(m.at, m.offset).hour]!++
    byAgent.set(m.agent, (byAgent.get(m.agent) ?? 0) + 1)
    if (isThanks(m.text)) thanksCount++
    if (isSwear(m.text)) swearCount++
    if (isConfirm(m.text)) confirmCount++
  }
  const inYear = sessions.filter((s) =>
    s.events.some((e) => e.kind === 'human' && localTime(e.at, e.offset).year === year),
  )
  const tools = new Map<string, number>()
  let interrupts = 0
  let overrideCount = 0
  let longestLoop = 0
  for (const s of inYear) {
    let seenHuman = false
    let loop = 0
    for (const e of s.events) {
      if (e.kind === 'interrupt') interrupts++
      if (e.kind === 'tool') tools.set(toolKind(e.name), (tools.get(toolKind(e.name)) ?? 0) + 1)
      if (e.kind === 'human' && localTime(e.at, e.offset).year === year) {
        if (seenHuman && isOverride(e.text)) overrideCount++
        seenHuman = true
        if (isShortCorrection(e.text)) {
          loop++
          if (loop > longestLoop) longestLoop = loop
        } else loop = 0
      }
    }
  }
  const late = hours.slice(0, 5).reduce((a, b) => a + b, 0)
  const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round((a / b) * 100))
  const agentsUsed = [...byAgent.entries()]
    .filter(([id]) => id !== 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 4)
    .map(([id, n]) => ({ name: AGENT_NAMES.get(id) ?? `agent#${id}`, share: pct(n, msgs.length) }))
  return {
    messages: msgs.length,
    questionShare: pct(msgs.filter((m) => isQuestion(m.text)).length, msgs.length),
    sessions: inYear.length,
    medianTurnsPerSession: median(
      inYear.map((s) => s.events.filter((e) => e.kind === 'human').length),
    ),
    interrupts,
    planModeSessions: inYear.filter((s) => s.plan).length,
    busiestHours: hours
      .map((n, h) => [h, n] as const)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 3)
      .map(([h]) => h),
    lateNightShare: pct(late, msgs.length),
    medianMessageLength: median(msgs.map((m) => [...m.text].length)),
    topTools: [...tools.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 5)
      .map(([k, n]) => `${k}×${n}`),
    thanksCount,
    swearCount,
    confirmCount,
    overrideCount,
    longestLoop,
    agentsUsed,
  }
}
