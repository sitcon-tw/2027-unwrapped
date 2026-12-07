// Two sources of agent statistics in one year: the collector's payload (coding agents on the
// person's computer) and the payload the browser builds from a web chat export (ChatGPT,
// Claude.ai). Act 2 reads one agent module, so the two are merged here. Counts add up;
// shares and averages are re-weighted by what they were averaged over; "firsts" take the
// earlier. The 42nd message cannot be recomputed from two aggregates, so it is kept only where
// it is certainly right (see `message42`).

import {
  AgentAxesKey,
  AgentKey,
  type AgentAxes,
  type AgentModule,
  type AgentUsage,
  MetaKey,
  type Payload,
  type Stamp,
} from '@unwrapped/codec'

const MAX_MODELS = 8
const MAX_TOOLS = 12

/** Sum `[id, n]` pairs by id, descending by n (ties: lower id first), at most `max`. */
function sumPairs(
  a: readonly (readonly [number, number])[],
  b: readonly (readonly [number, number])[],
  max: number,
): [number, number][] {
  const sums = new Map<number, number>()
  for (const [id, n] of [...a, ...b]) sums.set(id, (sums.get(id) ?? 0) + n)
  return [...sums]
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .slice(0, max)
}

function mergeUsage(a: readonly AgentUsage[], b: readonly AgentUsage[]): AgentUsage[] {
  const by = new Map<number, [number, number, number]>()
  for (const [agent, sessions, messages, replies] of [...a, ...b]) {
    const have = by.get(agent) ?? [0, 0, 0]
    by.set(agent, [have[0] + sessions, have[1] + messages, have[2] + replies])
  }
  return [...by]
    .map(([agent, [s, m, r]]) => [agent, s, m, r] as const)
    .sort((x, y) => y[2] - x[2] || x[0] - y[0])
}

const earlier = (x: Stamp, y: Stamp): Stamp => (y[0] < x[0] ? y : x)

/** Weighted mean of two values, rounded; the weights are what each was averaged over. */
function weighted(x: number, wx: number, y: number, wy: number): number {
  const w = wx + wy
  return w > 0 ? Math.round((x * wx + y * wy) / w) : 0
}

function mergeAxes(a: AgentModule, b: AgentModule): AgentAxes {
  const xa = a[AgentKey.axes]
  const xb = b[AgentKey.axes]
  // Per-message values are averaged over transcript messages, per-session ones over sessions.
  const ma = a[AgentKey.transcriptMessages]
  const mb = b[AgentKey.transcriptMessages]
  const sa = a[AgentKey.sessions]
  const sb = b[AgentKey.sessions]
  const K = AgentAxesKey
  const perMessage = (k: (typeof K)[keyof typeof K]) => weighted(xa[k], ma, xb[k], mb)
  const perSession = (k: (typeof K)[keyof typeof K]) => weighted(xa[k], sa, xb[k], sb)
  return {
    [K.charsPerMessage]: perMessage(K.charsPerMessage),
    [K.messagesPerSession]: perSession(K.messagesPerSession),
    [K.detailed]: perMessage(K.detailed),
    [K.feeling]: perMessage(K.feeling),
    [K.shortFollowups]: perMessage(K.shortFollowups),
    [K.interruptRate]: perMessage(K.interruptRate),
    [K.planRate]: perSession(K.planRate),
    [K.specFirst]: perSession(K.specFirst),
  }
}

/**
 * The 42nd message of the merged year. Kept when one side has it and the other side's first
 * message comes after it (then the other side cannot have shifted it); otherwise unknown.
 */
function message42(a: AgentModule, b: AgentModule): Stamp | null {
  const ma = a[AgentKey.message42]
  const mb = b[AgentKey.message42]
  const fa = a[AgentKey.firstRequest]
  const fb = b[AgentKey.firstRequest]
  if (ma && fb[0] > ma[0]) return ma
  if (mb && fa[0] > mb[0]) return mb
  return null
}

/** One agent module out of two. */
export function mergeAgentModules(a: AgentModule, b: AgentModule): AgentModule {
  const K = AgentKey
  const add = (k: (typeof K)[keyof typeof K]) =>
    (a[k] as number) + (b[k] as number)
  const firstFromA = a[K.firstRequest][0] <= b[K.firstRequest][0]
  const first = firstFromA ? a : b
  const loopFromA = a[K.longestLoop] >= b[K.longestLoop]
  const loop = loopFromA ? a : b
  const hw = a[K.hourWeek].map((n, i) => n + (b[K.hourWeek][i] ?? 0))
  const out: AgentModule = {
    [K.usage]: mergeUsage(a[K.usage], b[K.usage]),
    [K.models]: sumPairs(a[K.models], b[K.models], MAX_MODELS),
    [K.sessions]: add(K.sessions),
    [K.messages]: add(K.messages),
    [K.chars]: add(K.chars),
    [K.questions]: add(K.questions),
    [K.replies]: add(K.replies),
    [K.hourWeek]: hw,
    [K.firstRequest]: earlier(a[K.firstRequest], b[K.firstRequest]),
    [K.message42]: message42(a, b),
    [K.interrupts]: add(K.interrupts),
    [K.planSessions]: add(K.planSessions),
    [K.longestLoop]: loop[K.longestLoop],
    [K.tools]: sumPairs(a[K.tools], b[K.tools], MAX_TOOLS),
    [K.axes]: mergeAxes(a, b),
    [K.whyLex]: add(K.whyLex),
    [K.confirmLex]: add(K.confirmLex),
    [K.overrideLex]: add(K.overrideLex),
    [K.transcriptMessages]: add(K.transcriptMessages),
  }
  const firstText = first[K.firstText]
  if (firstText !== undefined) out[K.firstText] = firstText
  const firstAgent = first[K.firstAgent]
  if (firstAgent !== undefined) out[K.firstAgent] = firstAgent
  const loopAt = loop[K.loopAt]
  if (loopAt !== undefined && out[K.longestLoop] > 0) out[K.loopAt] = loopAt
  const wa = a[K.warmth]
  const wb = b[K.warmth]
  if (wa || wb) out[K.warmth] = [(wa?.[0] ?? 0) + (wb?.[0] ?? 0), (wa?.[1] ?? 0) + (wb?.[1] ?? 0)]
  return out
}

/**
 * The collector's payload with a web export's agent data folded in. Either may be null. The
 * collector's meta (nonce, semantic agent, collect time) wins; ranges and modules are unioned.
 * The web export only ever carries meta and the agent module.
 */
export function mergeWebExport(local: Payload | null, web: Payload | null): Payload | null {
  if (!web) return local
  if (!local) return web
  const la = local[2]
  const wa = web[2]
  const agent = la && wa ? mergeAgentModules(la, wa) : (la ?? wa)
  const modules = [...new Set([...local[0][MetaKey.modules], ...web[0][MetaKey.modules]])].sort(
    (x, y) => x - y,
  )
  const meta = {
    ...local[0],
    [MetaKey.modules]: modules,
    [MetaKey.ranges]: [...local[0][MetaKey.ranges], ...web[0][MetaKey.ranges]],
  }
  const out: Payload = { ...local, 0: meta }
  if (agent) out[2] = agent
  return out
}
