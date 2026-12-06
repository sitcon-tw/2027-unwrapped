// buildViewModel: payload + GitHub snapshot + quiz -> ViewModel. Pure: no DOM, no network, no
// clock (the caller passes `now`). Provenance of every value: docs/contracts/data-matrix.md.

import { AgentKey, GitKey, MetaKey, type Payload } from '@unwrapped/codec'
import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }

import {
  answerJourneys,
  commandPlaylist,
  firstAnswer,
  monthGuess,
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
  pastedLeaksByType,
  quizAxes,
  universeTwin,
} from './act2'
import { agentVerdict, threeWhys, verdictAgentOf } from './act3'
import { celebrityMatch } from './celebrity'
import { code, languageName } from './data'
import { callToAction } from './quiz'
import { missing, ok, YEAR } from './section'
import {
  STORY_IDS,
  type AxisVM,
  type CardsVM,
  type DateRange,
  type GitHubSnapshot,
  type QuizResult,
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
  /** Card-page selections: verdict index, own question, self MBTI. */
  selections?: Partial<SelectionsSlice>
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
  quiz: QuizResult | null,
  opts: BuildOptions,
): ViewModelMeta {
  const nickname = opts.nickname?.trim() || null
  const displayName = gh?.name?.trim() || gh?.login || nickname
  const seedName = gh?.login ?? nickname ?? (p ? String(p[0][MetaKey.nonce]) : '')
  const answers: ViewModelMeta['answers'] = p?.[2]
    ? { count: p[2][AgentKey.replies], source: 'agent' }
    : p?.[1]
      ? { count: p[1][GitKey.commits], source: 'git' }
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
      git: !!p?.[1],
      agent: !!p?.[2],
      shell: !!p?.[3],
      semantic: !!p?.[4],
      leaks: !!p?.[5],
      github: gh !== null,
      quiz: quiz !== null,
    },
    answers,
    soloInterlude: p !== null && !p[2],
  }
}

type Sections = Omit<ViewModel, 'meta' | 'cards'>

function buildSections(
  p: Payload,
  gh: GitHubSnapshot | null,
  quiz: QuizResult | null,
  meta: ViewModelMeta,
  opts: BuildOptions,
): Sections {
  const sel = opts.selections ?? {}
  const persona = agentPersona(p, quiz, sel.selfMbti ?? null)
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
    'time-machine': timeMachine(gh),
    'celebrity-match': celebrityMatch(p, gh),
    'agent-lineup': agentLineup(p, meta.agentRange),
    'anger-reasons': angerReasons(p),
    'collab-styles': collabStyles(p),
    'mostly-harmless': mostlyHarmless(p),
    'agent-persona': persona,
    'universe-twin': universeTwin(p, persona),
    'three-whys': threeWhys(p),
    'agent-verdict': agentVerdict(p, meta.answers),
    'bring-your-question': ok({
      cta: callToAction(opts.now ?? 0),
      draft: sel.question ?? quiz?.question ?? null,
    }),
    credits: ok({ answers: meta.answers?.count ?? null }),
  }
}

function buildCards(
  p: Payload | null,
  s: Sections,
  meta: ViewModelMeta,
  quiz: QuizResult | null,
  opts: BuildOptions,
): CardsVM {
  const sel = opts.selections ?? {}
  const selfMbti = sel.selfMbti ?? null
  const ownQuestion = sel.question?.trim() || quiz?.question?.trim() || null

  // A: celebrity card.
  const celeb = s['celebrity-match']
  const git = p?.[1]
  let A: CardsVM['A'] = missing(celeb.ok ? 'module-off' : celeb.reason)
  const top = celeb.ok ? celeb.value.matches[0] : undefined
  if (celeb.ok && top && git) {
    const lang = git[GitKey.languages].find(([id]) => id !== 0)
    // The relationship badge stays on card A; its story was replaced by "top-project".
    const rel = relationshipStatus(p)
    A = ok({
      celebrity: {
        name: top.name,
        discipline: top.discipline,
        era: top.era,
        anecdote: top.anecdote,
      },
      similarity: top.similarity,
      reasons: top.reasons,
      commits: git[GitKey.commits],
      topLanguage: lang ? { name: languageName(lang[0]), share: lang[1] } : null,
      lateNight: git[GitKey.lateNight],
      relationship: rel.ok ? rel.value.code : null,
    })
  }

  // B: agent persona card (data, else quiz version).
  const persona = s['agent-persona']
  let B: CardsVM['B']
  if (persona.ok) {
    const anger = s['anger-reasons']
    const collab = s['collab-styles']
    const topAnger = anger.ok ? anger.value.reasons[0] : undefined
    B = ok({
      code: persona.value.code,
      basis: 'data',
      axes: persona.value.axes,
      topAnger: topAnger ? { code: topAnger.code, share: topAnger.share } : null,
      topCollab: collab.ok ? collab.value.top : null,
      range: meta.agentRange,
      selfMbti,
    })
  } else if (quiz) {
    const axes = quizAxes(quiz) as [AxisVM, AxisVM, AxisVM, AxisVM]
    B = ok({
      code: quiz.type,
      basis: 'quiz',
      axes,
      topAnger: null,
      topCollab: null,
      range: null,
      selfMbti,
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
      whys: whys.ok ? whys.value : null,
      agentName: verdict.value.agentName,
      text: verdicts[Math.min(Math.max(0, i), verdicts.length - 1)] ?? null,
      basis: 'agent',
    })
  } else if (ownQuestion && p) {
    C = ok({
      // No agent: the black hole shows the answer count fallback (commits).
      questions: whys.ok ? whys.value.questions : (meta.answers?.count ?? null),
      whys: whys.ok ? whys.value : null,
      agentName: null,
      text: ownQuestion,
      basis: 'own-question',
    })
  } else if (ownQuestion && quiz) {
    C = ok({ questions: null, whys: null, agentName: null, text: ownQuestion, basis: 'quiz' })
  } else {
    C = missing('not-started')
  }

  // Leak mini card: pasted findings only.
  const pasted = p ? pastedLeaksByType(p) : []
  const LEAK: CardsVM['LEAK'] = !p?.[5]
    ? missing('module-off')
    : pasted.length === 0
      ? missing('too-little-data')
      : ok({ byType: pasted })

  return { A, B, C, LEAK }
}

/**
 * Build the whole ViewModel. With no payload (quiz only, or nothing yet) every story section
 * is `module-off` and only the cards that the quiz can feed exist.
 */
export function buildViewModel(
  payload: Payload | null,
  github: GitHubSnapshot | null,
  quiz: QuizResult | null,
  opts: BuildOptions = {},
): ViewModel {
  const meta = buildMeta(payload, github, quiz, opts)
  const sections: Sections = payload
    ? buildSections(payload, github, quiz, meta, opts)
    : (Object.fromEntries(STORY_IDS.map((id: StoryId) => [id, missing('module-off')])) as Sections)
  return { meta, ...sections, cards: buildCards(payload, sections, meta, quiz, opts) }
}
