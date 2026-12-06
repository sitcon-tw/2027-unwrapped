// buildViewModel: payload + GitHub snapshot + quiz -> ViewModel. Pure: no DOM, no network, no
// clock (the caller passes `now`). Provenance of every value: docs/contracts/data-matrix.md.

import { AgentKey, GitKey, MetaKey, type GitModule, type Payload } from '@unwrapped/codec'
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
  type RelationshipVM,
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
  gh: GitHubSnapshot | null,
  s: Sections,
  meta: ViewModelMeta,
  quiz: QuizResult | null,
  opts: BuildOptions,
): CardsVM {
  const sel = opts.selections ?? {}
  const selfMbti = sel.selfMbti ?? null
  const ownQuestion = sel.question?.trim() || quiz?.question?.trim() || null

  // A: 2026 coding profile bento card (requires git with >= 10 commits).
  const git = gitModule(p, gh)
  let A: CardsVM['A'] = !git
    ? missing('module-off')
    : git[GitKey.commits] < 10
      ? missing('too-little-data')
      : missing('too-little-data')
  if (git && git[GitKey.commits] >= 10) {
    const lang = git[GitKey.languages].find(([id]) => id !== 0)
    const rel = p ? relationshipStatus(withGit(p, git)) : missing<RelationshipVM>('module-off')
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

  // B: agent persona card (data, else quiz version).
  const persona = s['agent-persona']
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
      quizCode:
        persona.value.quizCompare && persona.value.quizCompare.differing.length > 0
          ? persona.value.quizCompare.quizCode
          : null,
      primaryAgent: lineup.ok ? (lineup.value.agents[0]?.name ?? null) : null,
      charsTyped: lineup.ok ? lineup.value.charsTyped : null,
      sessions: lineup.ok ? lineup.value.sessions : null,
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
      quizCode: null,
      primaryAgent: null,
      charsTyped: null,
      sessions: null,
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
      answers: meta.answers?.count ?? null,
      whys: whys.ok ? whys.value : null,
      longestLoop: anger.ok ? anger.value.longestLoop : null,
      warmth: anger.ok ? anger.value.warmth : null,
      agentName: verdict.value.agentName,
      text: verdicts[Math.min(Math.max(0, i), verdicts.length - 1)] ?? null,
      basis: 'agent',
    })
  } else if (ownQuestion && p) {
    C = ok({
      // No agent: the black hole shows the answer count fallback (commits).
      questions: whys.ok ? whys.value.questions : (meta.answers?.count ?? null),
      answers: meta.answers?.count ?? null,
      whys: whys.ok ? whys.value : null,
      longestLoop: null,
      warmth: null,
      agentName: null,
      text: ownQuestion,
      basis: 'own-question',
    })
  } else if (ownQuestion && quiz) {
    C = ok({
      questions: null,
      answers: null,
      whys: null,
      longestLoop: null,
      warmth: null,
      agentName: null,
      text: ownQuestion,
      basis: 'quiz',
    })
  } else {
    C = missing('not-started')
  }

  // Leak mini card: both pasted findings and the 0-leak "safe" badge when leaks ran.
  const harmless = s['mostly-harmless']
  const pasted = p ? pastedLeaksByType(p) : []
  const LEAK: CardsVM['LEAK'] =
    !p?.[5] || !harmless.ok
      ? missing('module-off')
      : ok({
          byType: pasted,
          total: harmless.value.total,
          onlyExampleKeys: harmless.value.onlyExampleKeys,
          maxLevel: harmless.value.maxLevel,
        })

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
  const source = payload && github?.git ? withGit(payload, github.git.module) : payload
  const sections: Sections = source
    ? buildSections(source, github, quiz, meta, opts)
    : (Object.fromEntries(STORY_IDS.map((id: StoryId) => [id, missing('module-off')])) as Sections)
  return { meta, ...sections, cards: buildCards(payload, github, sections, meta, quiz, opts) }
}

/**
 * The git module every story reads: the one built from the user's GitHub commits when the
 * snapshot has it (OAuth), else the collector's. Local git is only the fallback.
 */
function gitModule(p: Payload | null, gh: GitHubSnapshot | null): GitModule | undefined {
  return p ? (gh?.git?.module ?? p[1]) : undefined
}

/** `p` with its git module replaced (a copy; the stored payload is never changed). */
function withGit(p: Payload, git: GitModule): Payload {
  return { ...p, 1: git }
}
