// buildViewModel: payload + GitHub snapshot -> ViewModel. Pure: no DOM, no network, no
// clock (the caller passes `now`). Provenance of every value: docs/contracts/data-matrix.md.

import {
  AgentKey,
  GitKey,
  MetaKey,
  type GitModule,
  type Payload,
} from '@unwrapped/codec'
import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }

import {
  answerJourneys,
  commandPlaylist,
  firstAnswer,
  monthGuess,
  openSource,
  relationshipStatus,
  techAge,
  timeMachine,
  topProject,
  universeComposition,
  yearInAnswers,
} from './act1'
import {
  agentLineup,
  agentPersona,
  angerReasons,
  collabStyles,
  mostlyHarmless,
  universeTwin,
} from './act2'
import { agentVerdict, threeWhys, verdictAgentOf } from './act3'
import { celebrityMatch } from './celebrity'
import type { MemoryAxisKey, MemoryAxisScore, MemoryReport } from './memory'
import { callToAction } from './cta'
import { code, languageName } from './data'
import { missing, ok, YEAR } from './section'
import {
  STORY_IDS,
  type AxisVM,
  type CardsVM,
  type DateRange,
  type GitHubSnapshot,
  type MemoryStoryId,
  type PersonaCode,
  type SelectionsSlice,
  type StoryId,
  type ViewModel,
  type ViewModelMeta,
} from './types'
import { dayRange, fnv1a } from './util'

export interface BuildOptions {
  /** Current time, epoch ms (or a Date), for the CFP/tickets switch. Default: CFP. */
  now?: number | Date
  /** Nonce the prompt generator issued this session; a mismatch only warns. */
  expectedNonce?: number | null
  /** Nickname typed when not using GitHub. */
  nickname?: string | null
  /** Card-page selections: verdict index, own question. */
  selections?: Partial<SelectionsSlice>
  /** A web AI's look back from memory, when the person pasted one. */
  memory?: MemoryReport | null
}

/** codes.json `source` ids per agent id (agents.json `source`): where its transcript range comes from. */
const AGENT_SOURCE: Record<number, number> = Object.fromEntries(
  (agentsDict.entries as readonly { id: number; source?: number }[]).flatMap((e) =>
    e.source === undefined ? [] : [[e.id, e.source]],
  ),
)
const OTHER_AGENT_SOURCE = 8
/** Every source that holds agent data: transcripts of each agent, Claude history, other. */
const AGENT_SOURCES = new Set([...Object.values(AGENT_SOURCE), 3, OTHER_AGENT_SOURCE])

/**
 * "資料期間" for agent data (B card, story 2.1): the transcript range of the agent with the most
 * messages (agent 0[0]): its agents.json `source` (Claude Code -> CLAUDE_TRANSCRIPTS, Codex ->
 * CODEX, ...), else OTHER_AGENT; falls back to the union of all agent sources when that one is missing.
 */
function agentRangeOf(p: Payload): DateRange | null {
  const a = p[2]
  if (!a) return null
  const ranges = p[0][MetaKey.ranges]
  const primary = a[AgentKey.usage][0]?.[0]
  const src = primary === undefined ? undefined : (AGENT_SOURCE[primary] ?? OTHER_AGENT_SOURCE)
  const own = ranges.find(([s]) => s === src)
  if (own) return dayRange(own[1], own[2])
  const all = ranges.filter(([s]) => AGENT_SOURCES.has(s))
  if (all.length === 0) return null
  return dayRange(Math.min(...all.map((r) => r[1])), Math.max(...all.map((r) => r[2])))
}

function buildMeta(
  p: Payload | null,
  gh: GitHubSnapshot | null,
  opts: BuildOptions,
): ViewModelMeta {
  const nickname = opts.nickname?.trim() || null
  const displayName = gh?.name?.trim() || gh?.login || nickname
  const seedName = gh?.login ?? nickname ?? (p ? String(p[0][MetaKey.nonce]) : '')
  const git = gitModule(p, gh)
  const answers: ViewModelMeta['answers'] = p?.[2]
    ? { count: p[2][AgentKey.replies], source: 'agent' }
    : git
      ? { count: git[GitKey.commits], source: 'git' }
      : null
  return {
    displayName: displayName ?? null,
    seed: fnv1a(`${seedName}${YEAR}`),
    verdictAgent: p ? verdictAgentOf(p) : null,
    ranges: p
      ? p[0][MetaKey.ranges].map(([s, first, last]) => ({
          source: code('source', s),
          range: dayRange(first, last),
        }))
      : [],
    agentRange: p ? agentRangeOf(p) : null,
    nonceMismatch:
      p !== null &&
      opts.expectedNonce !== null &&
      opts.expectedNonce !== undefined &&
      p[0][MetaKey.nonce] !== opts.expectedNonce,
    has: {
      payload: p !== null,
      git: !!git,
      agent: !!p?.[2],
      shell: !!p?.[3],
      semantic: !!p?.[4],
      leaks: !!p?.[5],
      github: gh !== null,
      memory: (opts.memory ?? null) !== null,
    },
    answers,
  }
}

type Sections = Omit<ViewModel, 'meta' | 'cards'>

function buildSections(
  p: Payload,
  gh: GitHubSnapshot | null,
  meta: ViewModelMeta,
  opts: BuildOptions,
): Sections {
  const persona = agentPersona(p)
  const seconds = p[0][MetaKey.collectSeconds]
  return {
    'prologue-computing': ok({ seconds: typeof seconds === 'number' ? seconds : null }),
    'first-answer': firstAnswer(p),
    'month-guess': monthGuess(p, gh, meta.seed),
    'year-in-answers': yearInAnswers(p, gh, meta.seed),
    'universe-composition': universeComposition(p, gh),
    'tech-age': techAge(p),
    'top-project': topProject(p, gh),
    'answer-journeys': answerJourneys(p, gh),
    'command-playlist': commandPlaylist(p, meta.seed),
    'open-source': openSource(gh),
    'time-machine': timeMachine(gh),
    'celebrity-match': celebrityMatch(p, gh),
    'agent-lineup': agentLineup(p, meta.agentRange),
    'anger-reasons': angerReasons(p),
    'collab-styles': collabStyles(p),
    'mostly-harmless': mostlyHarmless(p),
    'agent-persona': persona,
    'universe-twin': universeTwin(p, persona),
    'three-whys': threeWhys(p),
    ...memorySections(opts.memory ?? null),
    'agent-verdict': agentVerdict(p, meta.answers),
    'bring-your-question': ok({
      cta: callToAction(opts.now ?? 0),
      draft: opts.selections?.question ?? null,
    }),
    credits: ok({ answers: meta.answers?.count ?? null }),
  }
}

function buildCards(
  p: Payload | null,
  gh: GitHubSnapshot | null,
  s: Sections,
  meta: ViewModelMeta,
  opts: BuildOptions,
): CardsVM {
  const sel = opts.selections ?? {}
  const ownQuestion = sel.question?.trim() || null

  // A: 2026 coding profile bento card (requires git with >= 10 commits).
  const git = gitModule(p, gh)
  let A: CardsVM['A'] = !git
    ? missing('module-off')
    : git[GitKey.commits] < 10
      ? missing('too-little-data')
      : missing('too-little-data')
  if (git && git[GitKey.commits] >= 10) {
    const lang = git[GitKey.languages].find(([id]) => id !== 0)
    const rel = relationshipStatus(withGit(p ?? NO_MODULES, git))
    const os = s['open-source']
    const openSourceCard = os.ok
      ? {
          tier: os.value.tier,
          count:
            os.value.tier === 'merged-pr'
              ? os.value.mergedExternalPrs
              : os.value.tier === 'community'
                ? os.value.externalPrs + os.value.reviews + os.value.issues
                : os.value.ownPublicRepos,
          topRepo: os.value.externalRepos[0]?.nameWithOwner ?? null,
        }
      : null
    const mg = s['month-guess']
    const uc = s['universe-composition']
    const ta = s['tech-age']
    const cp = s['command-playlist']
    const streaks = git[GitKey.topRepos].map((r) => r[3]).filter((n) => n > 0)
    const longestStreak = streaks.length ? Math.max(...streaks) : null
    const hw = git[GitKey.hourWeek]
    let peakWeekday: number | null = null
    if (hw.length === 168) {
      let best = 0
      for (let d = 0; d < 7; d++) {
        let sum = 0
        for (let h = 0; h < 24; h++) sum += hw[d * 24 + h] ?? 0
        if (sum > best) {
          best = sum
          peakWeekday = d
        }
      }
    }
    const languages = uc.ok
      ? uc.value.planets.slice(0, 5).map((pl) => ({ name: pl.name, share: pl.share }))
      : git[GitKey.languages]
          .filter(([id]) => id !== 0)
          .slice(0, 5)
          .map(([id, share]) => ({ name: languageName(id), share }))
    A = ok({
      displayName: meta.displayName,
      commits: git[GitKey.commits],
      activeDays: git[GitKey.activeDays],
      linesChanged: git[GitKey.linesAdded] + git[GitKey.linesDeleted],
      longestStreak,
      monthly: mg.ok ? mg.value.months : null,
      peakMonth: mg.ok ? mg.value.peak : null,
      peakWeekday,
      lateNight: git[GitKey.lateNight],
      languages,
      topLanguage: lang ? { name: languageName(lang[0]), share: lang[1] } : null,
      techAge: ta.ok ? { birthYear: ta.value.birthYear, culprits: ta.value.culprits } : null,
      relationship: rel.ok ? rel.value : null,
      topTypo: cp.ok ? cp.value.topTypo : null,
      openSource: openSourceCard,
    })
  }

  // B: agent persona card from the agent data; else what the web AI thinks, from its memory.
  const persona = s['agent-persona']
  const memoryPersona = s['memory-persona']
  const anger = s['anger-reasons']
  const lineup = s['agent-lineup']
  let B: CardsVM['B']
  if (persona.ok) {
    const collab = s['collab-styles']
    const topAnger = anger.ok ? anger.value.reasons[0] : undefined
    B = ok({
      code: persona.value.code,
      basis: 'data',
      axes: persona.value.axes,
      primaryAgent: lineup.ok ? (lineup.value.agents[0]?.name ?? null) : null,
      charsTyped: lineup.ok ? lineup.value.charsTyped : null,
      sessions: lineup.ok ? lineup.value.sessions : null,
      topAnger: topAnger ? { code: topAnger.code, share: topAnger.share } : null,
      topCollab: collab.ok ? collab.value.top : null,
      range: meta.agentRange,
      aiName: null,
    })
  } else if (memoryPersona.ok) {
    B = ok({
      code: memoryPersona.value.code,
      basis: 'memory',
      axes: memoryAxes(memoryPersona.value.code, memoryPersona.value.axes),
      aiName: memoryPersona.value.aiName,
      primaryAgent: null,
      charsTyped: null,
      sessions: null,
      topAnger: null,
      topCollab: null,
      range: null,
    })
  } else {
    B = missing(p ? persona.reason : 'not-started')
  }

  // C: verdict card.
  const verdict = s['agent-verdict']
  const whys = s['three-whys']
  let C: CardsVM['C']
  if (verdict.ok) {
    const i = sel.verdictIndex ?? 0
    const verdicts = verdict.value.verdicts
    C = ok({
      questions: whys.ok ? whys.value.questions : (meta.answers?.count ?? null),
      answers: meta.answers?.count ?? null,
      whys: whys.ok ? whys.value : null,
      longestLoop: anger.ok ? anger.value.longestLoop : null,
      warmth: anger.ok ? anger.value.warmth : null,
      agentName: verdict.value.agentName,
      text: verdicts[Math.min(Math.max(0, i), verdicts.length - 1)] ?? null,
      basis: 'agent',
    })
  } else if (ownQuestion && (p || meta.has.github) && !s['memory-verdict'].ok) {
    C = ok({
      // No agent: the black hole shows the answer count fallback (commits; null on GitHub only).
      questions: whys.ok ? whys.value.questions : (meta.answers?.count ?? null),
      answers: meta.answers?.count ?? null,
      whys: whys.ok ? whys.value : null,
      longestLoop: null,
      warmth: null,
      agentName: null,
      text: ownQuestion,
      basis: 'own-question',
    })
  } else {
    C = missing('not-started')
  }

  // Leak receipt card: full breakdown by type & source, plus 0-leak "safe" badge when leaks ran.
  // Its story (2.4) is part of act 2, which only plays with agent data, so the card needs that too.
  const harmless = s['mostly-harmless']
  const LEAK: CardsVM['LEAK'] =
    !p?.[5] || !p[2] || !harmless.ok
      ? missing('module-off')
      : ok({
          byType: harmless.value.byType,
          bySource: harmless.value.bySource,
          total: harmless.value.total,
          onlyExampleKeys: harmless.value.onlyExampleKeys,
          maxLevel: harmless.value.maxLevel,
        })

  // CHAT: the web AI's verdict, from its memory (its own story plays after the memory pages).
  const mv = s['memory-verdict']
  const chatText = mv.ok
    ? mv.value.verdicts[Math.min(Math.max(0, sel.memoryVerdictIndex ?? 0), mv.value.verdicts.length - 1)]
    : undefined
  const CHAT: CardsVM['CHAT'] =
    mv.ok && chatText
      ? ok({ aiName: mv.value.aiName, text: chatText })
      : missing(opts.memory ? 'too-little-data' : 'module-off')

  return { A, B, C, CHAT, LEAK }
}

/**
 * A payload with no modules, for the GitHub-only path: every section that reads only the
 * payload comes out `module-off`, the ones that fall back to the GitHub snapshot (month curve,
 * year in answers, open source, time machine) still play. Never leaves this file: `meta.has`
 * and the cards read the real payload, which is null there.
 */
const NO_MODULES: Payload = [
  {
    [MetaKey.collector]: '',
    [MetaKey.agent]: 0,
    [MetaKey.nonce]: 0,
    [MetaKey.generatedAt]: 0,
    [MetaKey.tzOffset]: 0,
    [MetaKey.modules]: [],
    [MetaKey.ranges]: [],
    [MetaKey.dicts]: [0, 0, 0, 0, 0, 0, 0],
    [MetaKey.year]: YEAR,
    [MetaKey.collectSeconds]: 0,
  },
]

/**
 * Build the whole ViewModel. With a payload, every story reads it (and GitHub where it helps).
 * Without one but with a GitHub snapshot (the person skipped the collector), only the stories
 * GitHub alone can feed play; the prologue's "花了 N 秒" has nothing to count. With neither,
 * every section is `module-off`.
 */
export function buildViewModel(
  payload: Payload | null,
  github: GitHubSnapshot | null,
  opts: BuildOptions = {},
): ViewModel {
  const meta = buildMeta(payload, github, opts)
  const memory = opts.memory ?? null
  const base = payload ?? (github || memory ? NO_MODULES : null)
  const source = base && github?.git ? withGit(base, github.git.module) : base
  const sections: Sections = source
    ? buildSections(source, github, meta, opts)
    : (Object.fromEntries(STORY_IDS.map((id: StoryId) => [id, missing('module-off')])) as Sections)
  if (!payload && (github || memory)) sections['prologue-computing'] = ok({ seconds: null })
  return { meta, ...sections, cards: buildCards(payload, github, sections, meta, opts) }
}

type MemorySectionId = MemoryStoryId

/**
 * The memory stories: each plays when the web AI filled its part. Without a report every one is
 * `module-off`; a part it left out (it did not remember) is `too-little-data`.
 */
function memorySections(m: MemoryReport | null): Pick<Sections, MemorySectionId> {
  if (!m) {
    const off = missing<never>('module-off')
    return {
      'memory-portrait': off,
      'memory-topics': off,
      'memory-ritual': off,
      'memory-moments': off,
      'memory-blindspot': off,
      'memory-arc': off,
      'memory-group-chat': off,
      'memory-persona': off,
      'memory-verdict': off,
      'memory-unasked': off,
    }
  }
  const aiName = m.aiName
  const of = <T extends object>(v: T | null) =>
    v ? ok({ ...v, aiName }) : missing<T & { aiName: string }>('too-little-data')
  return {
    'memory-portrait': of(
      m.portrait ? { ...m.portrait, tags: [...m.portrait.tags], recall: m.recall } : null,
    ),
    'memory-topics': of(m.topics.length > 0 ? { topics: m.topics.map((t) => ({ ...t })) } : null),
    'memory-ritual': of(m.ritual ? { ...m.ritual } : null),
    'memory-moments': of(
      m.moments
        ? {
            dumbest: m.moments.dumbest ? { ...m.moments.dumbest } : null,
            harshest: m.moments.harshest ? { ...m.moments.harshest } : null,
          }
        : null,
    ),
    'memory-blindspot': of(m.blindspot ? { ...m.blindspot } : null),
    'memory-arc': of(m.arc ? { ...m.arc } : null),
    'memory-group-chat': of(
      m.groupChat
        ? { name: m.groupChat.name, messages: m.groupChat.messages.map((x) => ({ ...x })) }
        : null,
    ),
    'memory-persona': of(
      m.persona
        ? {
            code: m.persona.code,
            why: m.persona.why,
            axes: m.persona.axes
              ? {
                  energy: { ...m.persona.axes.energy },
                  detail: { ...m.persona.axes.detail },
                  tone: { ...m.persona.axes.tone },
                  process: { ...m.persona.axes.process },
                }
              : null,
          }
        : null,
    ),
    'memory-verdict': of(m.verdicts.length > 0 ? { verdicts: [...m.verdicts] } : null),
    'memory-unasked': of(m.closing ? { ...m.closing } : null),
  }
}

/** The web AI's four 0..100 axis scores as the B card's axes; null when it gave none. */
function memoryAxes(
  code: PersonaCode,
  axes: Record<MemoryAxisKey, MemoryAxisScore> | null,
): [AxisVM, AxisVM, AxisVM, AxisVM] | null {
  if (!axes) return null
  const keys = ['energy', 'detail', 'tone', 'process'] as const
  const [a, b, c, d] = keys.map(
    (axis, i): AxisVM => ({
      axis,
      position: { kind: 'memory', permille: axes[axis].score * 10 },
      letter: code[i] as AxisVM['letter'],
      inputs: {},
      semantic: false,
    }),
  )
  return [a!, b!, c!, d!]
}

/**
 * The git module every story reads: the one built from the user's GitHub commits when the
 * snapshot has it (OAuth), else the collector's. Local git is only the fallback.
 */
function gitModule(p: Payload | null, gh: GitHubSnapshot | null): GitModule | undefined {
  return gh?.git?.module ?? p?.[1]
}

/** `p` with its git module replaced (a copy; the stored payload is never changed). */
function withGit(p: Payload, git: GitModule): Payload {
  return { ...p, 1: git }
}
