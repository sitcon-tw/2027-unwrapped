// Shared type contracts for Unwrapped (A0). Frozen interface between codec, model,
// collector, backend and web. Changing anything here needs the coordinator's OK.
//
// Data provenance for every ViewModel value: docs/contracts/data-matrix.md.
// Payload layout: docs/contracts/payload.cddl and packages/codec/src/schema.ts.

import type { MotionValue } from 'motion/react'
import type { ComponentType } from 'react'

export type {
  AgentModule,
  GitModule,
  LeaksModule,
  Meta,
  Payload,
  SemanticModule,
  ShellModule,
  Stamp,
} from '@unwrapped/codec'

import type { GitModule, Payload, RepoJourney, RepoStats } from '@unwrapped/codec'
import type { MemoryRecall, MemoryReport, MemoryTopic } from './memory'

// ===========================================================================
// Common

/** ISO date `YYYY-MM-DD` (local calendar date). */
export type IsoDate = string
/** ISO 8601 date-time with offset. */
export type IsoDateTime = string
/** Ratio in permille, 0..1000. ViewModel keeps permille; components format it. */
export type Permille = number

/** A moment shown to the user, already resolved to the offset it was recorded in. */
export interface LocalMoment {
  /** Epoch seconds. */
  at: number
  /** UTC offset in minutes at that moment. */
  offset: number
  /** Local calendar date. */
  date: IsoDate
  /** Local hour 0..23. */
  hour: number
  /** Local minute 0..59. */
  minute: number
}

/** Inclusive local date range of one data source. */
export interface DateRange {
  from: IsoDate
  to: IsoDate
}

/**
 * Why a value or a whole story is missing. Every ViewModel section is `Section<T>`;
 * stories call `available(vm)` which is true only when the section they need is `ok`.
 */
export type MissingReason =
  /** The module was switched off or there is no payload at all. */
  | 'module-off'
  /** No GitHub login. */
  | 'no-github'
  /** The module ran but produced too little data (below the story's threshold). */
  | 'too-little-data'
  /** Signal exists but is too weak to claim anything (e.g. coding-place). */
  | 'weak-signal'
  /** Needs an opt-in backend feature that is off, offline, or not joined. */
  | 'backend-unavailable'
  /** User has not done this yet (e.g. a twin opt-in, a typed question). */
  | 'not-started'

/** A ViewModel section: either data the story can render, or the reason it is skipped. */
export type Section<T> = { ok: true; value: T } | { ok: false; reason: MissingReason }

/** Which data a numeric value was derived from, so the UI can label "資料期間". */
export type Provenance =
  'git' | 'github' | 'agent' | 'agent-history' | 'shell' | 'semantic' | 'leaks'

// ===========================================================================
// GitHub

/** An external public repo the user contributed PRs to. */
export interface ExternalRepo {
  nameWithOwner: string
  stars: number
  prs: number
}

/** What B8 builds from GitHub GraphQL. Never contains the token. */
export interface GitHubSnapshot {
  /** GitHub login, e.g. "octocat". Shown on cards and used as the universe seed. */
  login: string
  /** Display name; null when unset (cards fall back to login). */
  name: string | null
  /** Avatar URL (not drawn on cards; reserved for the settings page). */
  avatarUrl: string
  /** Year the calendar covers (2026). */
  year: number
  /** Contribution calendar of `year`: one count per day starting at `firstDay`. */
  calendar: { firstDay: IsoDate; counts: number[] }
  /** Sum of `calendar.counts`. */
  totalContributions: number
  /** `contributionsCollection.contributionYears`, descending. */
  contributionYears: number[]
  /** Total contributions per year for the time-machine sparkline, ascending by year. */
  contributionsByYear: { year: number; total: number }[]
  /** Year of the user's oldest owned repo; null if none is visible. */
  firstRepoYear: number | null
  /** PRs opened in `year`. */
  pullRequests: number
  /** PR reviews given in `year`. */
  reviews: number
  /** Issues opened in `year`. Optional for snapshots recorded before open-source story existed. */
  issues?: number
  /** PRs opened in `year` to repos the user does not own. */
  externalPullRequests: number
  /** Of those, merged. Celebrity feature "solo vs collaborative" and open-source story text. */
  mergedExternalPullRequests: number
  /** Public external repos where the user had PRs merged in `year`, sorted by stars desc. */
  externalMergedRepos?: ExternalRepo[]
  /** Public external repos where the user opened PRs in `year`, sorted by stars desc. */
  externalOpenedRepos?: ExternalRepo[]
  /** Non-fork public repos owned by the user pushed in `year`. */
  ownPublicRepos?: number
  /** Total stars across those non-fork public repos. */
  ownPublicStars?: number
  /**
   * Repos the user owns or contributed to, for repo-hash matching. With the OAuth `repo` scope
   * this includes private repos, marked `isPrivate: true`; the public lookup only ever fills in
   * public ones. Absent `isPrivate` means public. A private repo's name shows on screen (only
   * the user sees it) but not in a share image unless the user asks for it.
   */
  publicRepos: { nameWithOwner: string; isPrivate?: boolean }[]
  /**
   * Per contribution year, the repo with the most commit contributions (time machine).
   * Absent from snapshots made before it existed and from the public lookup. `isPrivate` as in
   * `publicRepos`. `publicAlt`: when the top repo is private, that year's top public repo.
   */
  yearTopRepos?: {
    year: number
    nameWithOwner: string
    commits: number
    isPrivate?: boolean
    publicAlt?: { nameWithOwner: string; commits: number }
  }[]
  /**
   * First year each language (repository primary language, GitHub's name) shows up among the
   * repos the user committed to. Story 1.3 "今年新學的語言". Absent like `yearTopRepos`.
   */
  languageFirstYear?: { name: string; year: number }[]
  /**
   * The year's git module computed from the user's commits on GitHub: after OAuth, or, without
   * a sign-in, from the commits in public repos the backend reads by username
   * (`GET /v1/github/users/{login}/commits`). When present it replaces the collector's git
   * module for every story; without it the stories fall back to the local one. Absent from
   * older snapshots.
   */
  git?: GitHubGit
  /** When the snapshot was taken. */
  fetchedAt: IsoDateTime
}

/**
 * Git module built from GitHub commits (default branches, commits authored by the viewer).
 * Repo hashes in `module` and `publicTop` are indexes into `repos`, not salted hashes: the
 * names never travel in a payload.
 */
export interface GitHubGit {
  module: GitModule
  repos: { hash: number; nameWithOwner: string; isPrivate: boolean }[]
  /**
   * `topRepos` / `topRepoStats` among public repos only (same ranking rules), for share images
   * that leave private repos out. Empty when no public repo has a commit in the year.
   */
  publicTop: { repos: RepoJourney[]; stats: RepoStats[] }
}

// ===========================================================================
// Persona

export type AxisKey = 'energy' | 'detail' | 'tone' | 'process'
/** Four-letter persona code, e.g. "HDMI". Letters: H/L, D/A, M/F, I/J. */
export type PersonaCode = `${'H' | 'L'}${'D' | 'A'}${'M' | 'F'}${'I' | 'J'}`

// ===========================================================================
// Story ids

/** The stories in play order. */
export const STORY_IDS = [
  // prologue
  'prologue-computing',
  // act 1, EXPLORE
  'first-answer',
  'month-guess',
  'year-in-answers',
  'universe-composition',
  'tech-age',
  'top-project',
  'answer-journeys',
  'command-playlist',
  'open-source',
  'time-machine',
  'celebrity-match',
  // act 2, CONNECT
  'agent-lineup',
  'anger-reasons',
  'collab-styles',
  'mostly-harmless',
  'agent-persona',
  'universe-twin',
  // act 2, the agent's own close: how you questioned it, then its verdict on you
  'three-whys',
  'agent-verdict',
  // act 2, from a web AI's memory (ChatGPT, Claude.ai): plays after the agent stories above
  'memory-portrait',
  'memory-topics',
  'memory-ritual',
  'memory-moments',
  'memory-blindspot',
  'memory-arc',
  'memory-group-chat',
  'memory-persona',
  'memory-verdict',
  'memory-unasked',
  // act 3, QUESTION
  'bring-your-question',
  'credits',
] as const

export type StoryId = (typeof STORY_IDS)[number]

/** The stories told from a web AI's memory (MemoryReport), not from the collector or GitHub. */
export const MEMORY_STORY_IDS = [
  'memory-portrait',
  'memory-topics',
  'memory-ritual',
  'memory-moments',
  'memory-blindspot',
  'memory-arc',
  'memory-group-chat',
  'memory-persona',
  'memory-verdict',
  'memory-unasked',
] as const satisfies readonly StoryId[]
export type MemoryStoryId = (typeof MEMORY_STORY_IDS)[number]

export const isMemoryStory = (id: StoryId): id is MemoryStoryId =>
  (MEMORY_STORY_IDS as readonly StoryId[]).includes(id)
export type Act = 0 | 1 | 2 | 3

// ===========================================================================
// ViewModel

/** Shared header data: who, which range, which agent. */
export interface ViewModelMeta {
  /** Name on cards: GitHub name, else login, else the nickname the user typed, else null. */
  displayName: string | null
  /** Seed for the universe: hash(login or nickname + 2026). */
  seed: number
  /** Agent that wrote the verdicts (C card "來自 [agent] 的評價"); null when none. */
  verdictAgent: { id: number; name: string } | null
  /** Per-source data ranges, for "資料期間". Empty when there is no payload. */
  ranges: { source: string; range: DateRange }[]
  /** Range across agent sources (B card "資料期間 11/05–12/05"); null without agent data. */
  agentRange: DateRange | null
  /** True when the payload's nonce differs from the prompt nonce we generated (warn only). */
  nonceMismatch: boolean
  /** Which inputs exist. */
  has: {
    payload: boolean
    git: boolean
    agent: boolean
    shell: boolean
    semantic: boolean
    leaks: boolean
    github: boolean
    /** A web AI's look back from memory (MemoryReport) was pasted. */
    memory: boolean
  }
  /** "答案數": agent replies when agent data exists, else commits; null when neither. */
  answers: { count: number; source: 'agent' | 'git' } | null
}

export interface FirstAnswerVM {
  /** First commit of the year; null without git. */
  firstCommit: LocalMoment | null
  /** First message to an agent this year; null without agent. */
  firstAgentRequest: LocalMoment | null
  /** That message itself, masked by the collector; null when unknown. Untrusted text. */
  firstAgentText: string | null
  /** The agent it went to; null when unknown. */
  firstAgent: { id: number; name: string } | null
  /**
   * Days from the first commit to the first agent request ("你過了 N 天沒有 Agent 的日子");
   * null without both, or when the request came first.
   */
  daysWithoutAgent: number | null
  /**
   * Set when the agent logs look cut by a retention limit (the earliest agent data is within
   * the last ~35 days before the string was made), so the first request is likely not the real
   * first one: "{agent} 可能吃掉了你 {from} 之前的紀錄".
   */
  historyCut: { agent: string; from: IsoDate } | null
}

export interface MonthGuessVM {
  /** What the bars count: changed lines (git) or GitHub contributions. */
  unit: 'lines' | 'contributions'
  /** Twelve monthly totals, January first. */
  months: number[]
  /** 1..12, the busiest month (earliest on ties). */
  peak: number
  /** Four month options for the guess (1..12), the peak among them, shuffled by seed. */
  options: number[]
}

export interface YearInAnswersVM {
  /** Local git commits, or GitHub contributions when there is no git module (see `source`). */
  commits: number
  source: 'git' | 'github'
  /** null when source is 'github'. */
  activeDays: number | null
  /** null when source is 'github' (storyboard 1.2: lines are not shown). */
  linesAdded: number | null
  linesDeleted: number | null
  /** Easter egg; null when fewer than 42 commits. */
  commit42: LocalMoment | null
  /** Easter egg; null when fewer than 42 agent messages or no agent. */
  message42: LocalMoment | null
  /** GitHub contributions in the year; null without GitHub. */
  githubContributions: number | null
  /** The month-guess series, for the bar chart; null when unavailable. */
  curve: MonthGuessVM | null
  /**
   * Shape of the year: second half vs first half of the series. 'rising' when the second half
   * is at least 1.5x the first, 'falling' when at most 1/1.5, else 'steady'. null without curve.
   */
  trend: 'rising' | 'falling' | 'steady' | null
}

export interface PlanetVM {
  languageId: number
  /** languages.json `key`, e.g. 'typescript'. */
  key: string
  name: string
  share: Permille
}
export interface UniverseCompositionVM {
  /** Languages as planets, descending by share. */
  planets: PlanetVM[]
  /** Distinct languages (>= 1% of lines). */
  languageCount: number
  /** Babel fish badge: languageCount >= 5. */
  babelFish: boolean
  /** Languages (GitHub names) first seen in the year; empty without GitHub history. */
  newLanguages: string[]
}

export interface TopProjectVM {
  /**
   * Repo name; null when nothing could name it (local git module whose hash matched no GitHub
   * repo), which reads act1.unnamedRepo. Shown on screen as is, private or not.
   */
  name: string | null
  /** `name` is a private repo's: shown on screen, left out of share images by default. */
  isPrivate: boolean
  commits: number
  /** Share of the year's commits, percent. */
  share: number
  /** Changed lines; null for strings made before topRepoStats existed. */
  lines: number | null
  /** Days with a commit to it; null like `lines`. */
  activeDays: number | null
  /** Main language by changed lines; null when unknown. */
  language: string | null
  firstDay: IsoDate
  hottestMonth: number
  longestStreak: number
  /**
   * When this repo is private: the top public repo (same fields, share of the same year), drawn
   * in the share image instead unless the user includes private repos. Null when this repo is
   * public or no public repo is known.
   */
  publicAlt: Omit<TopProjectVM, 'publicAlt'> | null
}

/** A tool or language that pulls the tech age back ("你寫的 C 和你用的 make 都來自…"). */
export interface TechCulprit {
  name: string
  born: number
  /** A language you write, or a command you use. */
  kind: 'language' | 'command'
}

export interface TechAgeVM {
  /** Weighted birth year of the user's languages and tools. */
  birthYear: number
  /** The two oldest heavy contributors, e.g. make and vim. */
  culprits: [TechCulprit, TechCulprit]
  /** How many tools and languages had a birth year (skip below 3). */
  scored: number
}

export type RelationshipCode =
  'SINGLE' | 'STEADY' | 'TRIANGLE' | 'LONG_DISTANCE' | 'ON_AND_OFF' | 'COMPLICATED'
export interface RelationshipVM {
  code: RelationshipCode
  /** The raw signal that decided it, for the one-line explanation. */
  evidence:
    | { kind: 'created'; count: number } // SINGLE: git 18.1
    | { kind: 'top-repo-share'; pct: number } // STEADY: topRepos[0].commits / commits, percent
    | { kind: 'switches'; count: number } // TRIANGLE: git 18.4
    | { kind: 'languages'; count: number } // LONG_DISTANCE: git 8
    | { kind: 'revived'; count: number } // ON_AND_OFF: git 18.2
    | { kind: 'reverts'; revert: number } // COMPLICATED: git 13 (revert only, G1 decision 2)
}

export interface RepoJourneyVM {
  /** Repo name; null when nothing could name it (reads act1.unnamedRepo). */
  name: string | null
  /** `name` is a private repo's: shown on screen, left out of share images by default. */
  isPrivate: boolean
  firstDay: IsoDate
  hottestMonth: number
  /** Longest run of consecutive days with commits; the bold segment on the timeline. */
  longestStreak: number
  /** First and last day of that run (last = start + longestStreak - 1). */
  streak: DateRange
  commits: number
}
export interface AnswerJourneysVM {
  /** 1..3 repos, descending by commits. */
  repos: RepoJourneyVM[]
  /**
   * When `repos` has a private one: the top 1..3 public repos, drawn in the share image instead
   * unless the user includes private repos. Null when none is private or no public repo is known.
   */
  publicRepos: RepoJourneyVM[] | null
}

export interface CommandVM {
  /** Display name: dictionary name or the raw short string. */
  name: string
  count: number
  /** Dictionary id; null when not in commands.json. */
  id: number | null
}
export interface CommandPlaylistVM {
  /** Top 10 for the reveal. */
  top: CommandVM[]
  /** Four options for the guess quiz: the true #1 plus three others from the top 10, shuffled by seed. */
  guessOptions: CommandVM[]
  /** Biggest typo, e.g. gti -> git 31 times; null when none or fewer than 3. */
  topTypo: { typed: string; intended: string; count: number } | null
  typoTotal: number
  /** History limits to footnote. */
  caveats: { untimed: boolean; truncated: boolean }
}

export type OpenSourceTier = 'merged-pr' | 'community' | 'publisher'

export interface OpenSourceVM {
  /** Which tier headlines this story: merged external PRs, community activity, or own public repos. */
  tier: OpenSourceTier
  mergedExternalPrs: number
  externalPrs: number
  reviews: number
  issues: number
  /** Public external repos contributed to, sorted by stars desc then prs desc (up to 5). */
  externalRepos: ExternalRepo[]
  /** Distinct external repos contributed to (at least externalRepos.length). */
  externalRepoCount: number
  /** Non-fork public repos owned by the user pushed in `year`. */
  ownPublicRepos: number
  /** Total stars across those non-fork public repos. */
  ownPublicStars: number
}

export interface TimeMachineVM {
  firstRepoYear: number
  /** 2026 - firstRepoYear + 1. */
  yearsCoding: number
  /** Sparkline points, ascending by year. */
  byYear: { year: number; total: number }[]
  /**
   * The repo with the most commits in each year, ascending by year; empty when unknown.
   * `isPrivate`: shown on screen, left out of share images by default; `publicAlt` is that
   * year's top public repo, drawn instead (null when unknown).
   */
  topRepos: {
    year: number
    name: string
    commits: number
    isPrivate: boolean
    publicAlt: { name: string; commits: number } | null
  }[]
}

/** The six celebrity features; names match packages/content/data/celebrities.json `scores`. */
export type CelebrityFeature = 'night' | 'burst' | 'volume' | 'iterate' | 'breadth' | 'collab'
export const CELEBRITY_FEATURES = [
  'night',
  'burst',
  'volume',
  'iterate',
  'breadth',
  'collab',
] as const

/** Five-level score: integer 1..5, or null when unknown (no sourced evidence). */
export type FeatureScore = 1 | 2 | 3 | 4 | 5 | null
/** Six scores. In matching a null is mean-imputed: it counts as z = 0. */
export type FeatureScores = Record<CelebrityFeature, FeatureScore>

/**
 * A reason on the A card / story 1.10. Eligible features are known (non-null) for the
 * celebrity AND have z(u,j)·z(c,j) > 0; the top two by that contribution are used, fewer if
 * fewer qualify. A null celebrity feature is therefore never a reason.
 */
export interface CelebrityReason {
  feature: CelebrityFeature
  /** Shared direction: both z-scores above the mean ('high') or both below ('low'). */
  direction: 'high' | 'low'
  /** z(u,j)·z(c,j), > 0. */
  contribution: number
}

export interface CelebrityMatch {
  celebrityId: string
  /** `name_en` from celebrities.json, resolved by id. */
  name: string
  /** Display label (`discipline`), e.g. 數學家; country and region are never shown. */
  discipline: string
  /** Century label, e.g. 19 世紀. */
  era: string
  /** Sourced anecdote (story 1.10), resolved by id. */
  anecdote: string
  /**
   * Mean-impute cosine over all six dimensions (a null on either side counts as z = 0),
   * mapped to 0..1000 for display ("87%"). Ranking ties break by celebrity id ascending.
   */
  similarity: Permille
  /** 0..2 reasons, descending by contribution (see CelebrityReason). */
  reasons: CelebrityReason[]
  /** Sourced anecdote id from the celebrity table. */
  anecdoteId: string
}

export interface CelebrityMatchVM {
  /**
   * User raw features (data-matrix rows M-G10, M-G11, M-G1, M-G12/M-G13, M-G9, M-H6);
   * `collab` is null without GitHub and is then mean-imputed (z = 0) like a celebrity null.
   */
  raw: Record<CelebrityFeature, number | null>
  /** User five-level scores after calibration; null where raw is null. */
  scores: FeatureScores
  /** Top 3 matches, descending. */
  matches: CelebrityMatch[]
}

export interface AgentLineupVM {
  agents: { id: number; name: string; sessions: number; messages: number; replies: number }[]
  models: { id: number; name: string; replies: number }[]
  sessions: number
  messages: number
  charsTyped: number
  range: DateRange | null
  /** What the agents did for you: the top tool calls, at most three. */
  tools: { id: number; key: string; name: string; calls: number }[]
}

export interface AngerReasonsVM {
  /** Reasons descending; share of sampled angry messages. */
  reasons: { code: string; id: number; share: Permille; count: number }[]
  /**
   * Peak 2-hour window and its anger rate (angry / messages per hour) relative to daytime,
   * defined by B3 as 10:00-17:59 local; null when the ratio is below 1.5.
   */
  peak: { fromHour: number; toHour: number; ratio: number } | null
  /** Reason x bucket for the optional cross chart. */
  cross: { id: number; buckets: number[] }[]
  /** Longest "鬼打牆" run; null without agent module or below 4. */
  longestLoop: number | null
  /** When that run started; null when unknown or not shown. */
  loopAt: LocalMoment | null
  sampleSize: number
  /** One masked message you sent with the top reason (untrusted text); null when none. */
  quote: { code: string; text: string } | null
  /** Messages with a thanks word and with a swear word; null when unknown. */
  warmth: { thanks: number; swears: number } | null
}

export type CollabCode =
  'OUTSOURCE' | 'SUPERVISOR' | 'PAIR' | 'APPRENTICE' | 'FIREFIGHTER' | 'PLANNER' | 'RUBBER_DUCK'
export interface CollabStylesVM {
  distribution: { code: CollabCode; share: Permille }[]
  top: { code: CollabCode; share: Permille }
  sampleSize: number
  /** A typical session of the top style; null when the string has none. */
  example: {
    code: CollabCode
    start: LocalMoment
    minutes: number
    messages: number
    interrupts: number
  } | null
}

export type LeakLevelCode = 'MOSTLY_HARMLESS' | 'MILD' | 'DANGEROUS' | 'DONT_PANIC'
export interface MostlyHarmlessVM {
  total: number
  bySource: { pasted: number; agentRead: number; shell: number }
  byType: { code: string; count: number }[]
  maxLevel: LeakLevelCode
  /** Only official example keys were seen -> "安全，但我們看見了你的努力". */
  onlyExampleKeys: boolean
  exampleKeySeen: boolean
  /** Months 1..12 with findings, for the timeline. */
  months: number[]
  /** The most dangerous group: highest level, then most findings; null when none. */
  worst: {
    type: string
    source: 'pasted' | 'agentRead' | 'shell'
    month: number
    level: LeakLevelCode
    count: number
  } | null
}

/**
 * Where the dot sits on one axis, as continuous permille: derived from the agent data, or the web
 * AI's 0..100 score from its memory (B card, memory basis).
 */
export type AxisPosition = { kind: 'data' | 'memory'; permille: Permille }

export interface AxisVM {
  axis: AxisKey
  /** From the low letter (L/A/M/I) to the high letter (H/D/F/J). */
  position: AxisPosition
  letter: 'H' | 'L' | 'D' | 'A' | 'M' | 'F' | 'I' | 'J'
  /** Raw inputs that fed it, for debugging and the calibration report. */
  inputs: Record<string, number>
  /** True when semantic judgement was blended in (only F/M and J/I). */
  semantic: boolean
}
export interface AgentPersonaVM {
  code: PersonaCode
  /** Always derived from the payload's agent data. */
  basis: 'data'
  axes: [AxisVM, AxisVM, AxisVM, AxisVM]
  /**
   * Your own numbers behind the four axes ("平均每則 182 字").
   * Shares are permille; messagesPerSession is in tenths.
   */
  evidence: {
    charsPerMessage: number
    messagesPerSession: number
    detailed: Permille
    feeling: Permille
    interruptRate: Permille
    planRate: Permille
  } | null
}

/**
 * What the view-model knows about the twin story: only the vector to upload. Live state
 * (joined, waiting, matched, declined) comes from `StoryServices.twin` at render time.
 */
export interface UniverseTwinVM {
  /** Feature vector to upload, 32 x i16 (order defined by B3). */
  vector: number[]
  /** Gift command suggestion: the user's own top command id from commands.json; null without shell. */
  giftCommand: number | null
}

export interface ThreeWhysVM {
  /** Questions asked (C card centre), agent 5. */
  questions: number
  /**
   * "Why" questions. semantic: share = WHY / sample (semantic 4, 7.2); lexicon fallback:
   * share = whyLex / questions (agent 15, 5). `count` = round(share × questions) drives the
   * cheese holes (min(count, 42)).
   */
  why: { share: Permille; count: number; source: 'semantic' | 'lexicon' }
  /** "你確定嗎" count: lexicon only (agent 16), same with or without semantic. */
  confirms: number
  /** Overrides of the agent's proposal: lexicon only (agent 17), same with or without semantic. */
  overrides: number
}

export interface AgentVerdictVM {
  /** 'agent' = three verdicts to choose from; 'own-question' = no agent, use the user's question. */
  mode: 'agent' | 'own-question'
  /** 1..3 when mode is 'agent' (finalize may have dropped some). Untrusted text: render escaped. */
  verdicts: string[]
  answers: { count: number; source: 'agent' | 'git' } | null
  agentName: string | null
}

/**
 * A story from the web AI's memory: what it wrote (untrusted text, render escaped) and its name
 * as the narrator. Nothing in it is counted; it is the AI's recollection, labelled as such.
 */
export type MemoryVM<T> = T & { aiName: string }

export interface BringYourQuestionVM {
  /** 'cfp' until 2027-01-15 23:59 Asia/Taipei, then 'tickets'. */
  cta: 'cfp' | 'tickets'
  /** Prefill from a previous draft. */
  draft: string | null
}

/** Everything every story and card needs, grouped by story. */
export interface ViewModel {
  meta: ViewModelMeta
  /**
   * seconds = meta.collectSeconds; null when the field is absent, and the prologue then shows
   * the no-number fallback line (act1.etaDoneFallback). >= 600 s is shown in minutes.
   */
  'prologue-computing': Section<{ seconds: number | null }>
  'first-answer': Section<FirstAnswerVM>
  'month-guess': Section<MonthGuessVM>
  'year-in-answers': Section<YearInAnswersVM>
  'universe-composition': Section<UniverseCompositionVM>
  'tech-age': Section<TechAgeVM>
  'top-project': Section<TopProjectVM>
  'answer-journeys': Section<AnswerJourneysVM>
  'command-playlist': Section<CommandPlaylistVM>
  'open-source': Section<OpenSourceVM>
  'time-machine': Section<TimeMachineVM>
  'celebrity-match': Section<CelebrityMatchVM>
  'agent-lineup': Section<AgentLineupVM>
  'anger-reasons': Section<AngerReasonsVM>
  'collab-styles': Section<CollabStylesVM>
  'mostly-harmless': Section<MostlyHarmlessVM>
  'agent-persona': Section<AgentPersonaVM>
  'universe-twin': Section<UniverseTwinVM>
  'three-whys': Section<ThreeWhysVM>
  'agent-verdict': Section<AgentVerdictVM>
  'memory-portrait': Section<
    MemoryVM<{ title: string; line: string; tags: string[]; recall: MemoryRecall | null }>
  >
  'memory-topics': Section<MemoryVM<{ topics: MemoryTopic[] }>>
  'memory-ritual': Section<MemoryVM<NonNullable<MemoryReport['ritual']>>>
  'memory-moments': Section<MemoryVM<NonNullable<MemoryReport['moments']>>>
  'memory-blindspot': Section<MemoryVM<NonNullable<MemoryReport['blindspot']>>>
  'memory-arc': Section<MemoryVM<NonNullable<MemoryReport['arc']>>>
  'memory-group-chat': Section<
    MemoryVM<{ name: string; messages: { from: string; text: string }[] }>
  >
  'memory-persona': Section<MemoryVM<NonNullable<MemoryReport['persona']>>>
  'memory-verdict': Section<MemoryVM<{ verdicts: string[] }>>
  'memory-unasked': Section<MemoryVM<NonNullable<MemoryReport['closing']>>>
  'bring-your-question': Section<BringYourQuestionVM>
  credits: Section<{ answers: number | null }>
  /** Card data, derived from the sections above (see data-matrix "Cards"). */
  cards: CardsVM
}

// ===========================================================================
// Cards

export type CardKind = 'A' | 'B' | 'C' | 'README' | 'LEAK'
export type CardSize = '9x16' | '4x5'

export interface CardsVM {
  A: Section<{
    /** Display name or handle for the bento header; null when anonymous. */
    displayName: string | null
    commits: number
    activeDays: number
    linesChanged: number
    /** Longest consecutive days streak on top repos; null when unknown. */
    longestStreak: number | null
    /** Twelve monthly totals for the mini bar chart; null when unavailable. */
    monthly: number[] | null
    /** Busiest month 1..12; null when unavailable. */
    peakMonth: number | null
    /** Busiest weekday 0=Mon..6=Sun from git hourWeek; null when empty. */
    peakWeekday: number | null
    lateNight: Permille
    /** Top languages (up to 5) for the segmented language bar. */
    languages: { name: string; share: Permille }[]
    topLanguage: { name: string; share: Permille } | null
    /** Stack birth year & culprits; null when tech-age is unavailable. */
    techAge: { birthYear: number; culprits: [TechCulprit, TechCulprit] } | null
    /** Relationship status + evidence for the spicy badge; null when unavailable. */
    relationship: RelationshipVM | null
    /** Biggest shell typo (e.g. gti -> git 43 times); null without shell typos. */
    topTypo: { typed: string; intended: string; count: number } | null
    /** Open-source highlight for Card A; null when the user has no GitHub open-source activity. */
    openSource: {
      tier: OpenSourceTier
      /** Merged external PRs (merged-pr), total community actions (community), or own public repos (publisher). */
      count: number
      /** Highest-star external public repo contributed to, if any. */
      topRepo: string | null
    } | null
  }>
  B: Section<{
    code: PersonaCode
    /** 'data': from the agent data; 'memory': what the web AI thinks, from its memory. */
    basis: 'data' | 'memory'
    /** The four axes; null when the web AI gave none (memory basis only). */
    axes: [AxisVM, AxisVM, AxisVM, AxisVM] | null
    /** Memory only: the web AI's name for "{ai} 覺得你是"; null on data. */
    aiName: string | null
    /** Top agent name (e.g. "Claude Code"); null when unknown. */
    primaryAgent: string | null
    /** Characters typed to agents; null when unknown. */
    charsTyped: number | null
    /** Total agent sessions; null when unknown. */
    sessions: number | null
    topAnger: { code: string; share: Permille } | null
    topCollab: { code: CollabCode; share: Permille } | null
    range: DateRange | null
  }>
  C: Section<{
    /** Black-hole / stat question count; null without git or agent data (GitHub only). */
    questions: number | null
    /** Total answers received (agent replies, else commits); null without git or agent data. */
    answers: number | null
    whys: ThreeWhysVM | null
    /** Longest 鬼打牆 run; null when below threshold or without agent data. */
    longestLoop: number | null
    /** Messages with thanks / swears for the AI-rebellion survival line; null when unknown. */
    warmth: { thanks: number; swears: number } | null
    /** Agent name for "{agent} 憋了一年的真心話"; null when the text is the user's own question. */
    agentName: string | null
    /** Chosen verdict or the user's own question. Untrusted text. */
    text: string | null
    basis: 'agent' | 'own-question'
  }>
  /** The web AI's verdict card (from its memory): its name and the chosen line. */
  CHAT: Section<{
    aiName: string
    /** Chosen verdict. Untrusted text. */
    text: string
  }>
  LEAK: Section<{
    byType: { code: string; count: number }[]
    bySource: { pasted: number; agentRead: number; shell: number }
    total: number
    onlyExampleKeys: boolean
    maxLevel: LeakLevelCode
  }>
}

/** What a template draws. Data is a plain, JSON-safe object (also used for the upload body). */
export interface CardSpec<K extends CardKind | 'story' = CardKind | 'story'> {
  kind: K
  /** Story id when kind is 'story' (a per-story share frame). */
  storyId?: StoryId
  /** Universe for the background. */
  scene: UniverseScene
  /** Template-specific fields. */
  data: Record<string, string | number | boolean | null | readonly (string | number)[]>
  /** `utm_content` value, e.g. "card-c" or "story-tech-age". */
  utmContent: string
}

/** A card template (C6a). Pure drawing: no network, no storage. */
export interface CardTemplate<K extends CardKind | 'story' = CardKind | 'story'> {
  kind: K
  sizes: readonly CardSize[]
  /** Fonts + glyph text to `document.fonts.load` before drawing. */
  fonts(spec: CardSpec<K>): { family: string; weight: number; text: string }[]
  /** Draw the foreground on top of an already-rendered universe. */
  draw(
    ctx: CanvasRenderingContext2D,
    spec: CardSpec<K>,
    size: CardSize,
    px: { width: number; height: number },
  ): void
}

/** Compositor entry point (B7): universe offscreen + template -> PNG. */
export type ComposeCard = <K extends CardKind | 'story'>(
  template: CardTemplate<K>,
  data: CardSpec<K>,
  size: CardSize,
) => Promise<Blob>

/** Pixel sizes per card size. */
export const CARD_PIXELS: Record<CardSize, { width: number; height: number }> = {
  '9x16': { width: 1080, height: 1920 },
  '4x5': { width: 1080, height: 1350 },
}

// ===========================================================================
// Universe

/** VI colour names; the only colours a scene may use. */
export type ViColor = 'navy' | 'cream' | 'orbit' | 'celestial' | 'lavender' | 'signal'

/**
 * What the camera frames (storyboard 0.5 "focus"). With a focus, `camera.center`
 * is an offset from the framed body and `camera.zoom` multiplies the framing zoom.
 */
export type UniverseFocus =
  /** The galaxy as composed: camera.center is the look-at point, zoom 1 = default framing. */
  | { target: 'overview' }
  /** Planet `index` (default 0) fills about a quarter of the short side; other bodies dim to 60%. */
  | { target: 'planet'; index?: number }
  /** The black hole, its radius about a sixth of the short side. */
  | { target: 'blackHole' }
  /** The whole orbit system around its centre (black hole, else first planet). */
  | { target: 'orbits' }

/** Normalized coordinates: x, y in -1..1 of the short side, origin at centre, y up. */
export interface Vec2 {
  x: number
  y: number
}

export interface UniverseScene {
  camera: {
    /** Look-at point. */
    center: Vec2
    /** 1 = default framing; > 1 zooms in. */
    zoom: number
    /** Roll in degrees. */
    rotation: number
  }
  /** Nebula density field: sum of gaussian blobs. */
  nebula: { center: Vec2; radius: number; intensity: number; color: ViColor }[]
  planets: {
    center: Vec2
    radius: number
    /** Halftone grid density, 0..1 (sparse..dense). */
    halftone: number
    color: ViColor
  }[]
  orbits: {
    count: number
    /** Tilt of the orbit plane in degrees. */
    tilt: number
    /** Shared focus of the orbits; default: the black hole, else the first planet, else the origin. */
    center?: Vec2
    /**
     * Semi-major axis of the innermost orbit. Default: from the black hole or first planet.
     * Only the orbit lines follow it; the particle disc keeps the default.
     */
    radius?: number
  }
  /** Black hole radius, 0 = none. */
  blackHole: { center: Vec2; radius: number }
  /** One particle per commit (capped by the renderer's quality tier). */
  particles: number
  /**
   * Fraction of the commit particles lit, 0..1, lit from the disc centre outwards
   * (story 1.2 lights them in sync with the count-up). Default 1. Tweens with the
   * scene; drive it per frame with `setScene(..., { duration: 0 })` or the renderer's
   * `setLitRatio`.
   */
  litRatio?: number
  /** What the camera frames. Default `{ target: 'overview' }` (camera fields are absolute). */
  focus?: UniverseFocus
  /** Black-hole swirl rate: 1 = default, 0 = still, 2 = twice as fast. Default 1. */
  vortexSpeed?: number
  palette: { base: ViColor; primary: ViColor; secondary: ViColor; accent: ViColor }
  /** Deterministic seed (hash of login or nickname + 2026). */
  seed: number
  /** Where the hidden "042°" mark sits: orbit index and angle in degrees (42 by convention). */
  mark042: { orbit: number; angle: number }
}

export interface UniverseRenderer {
  /** Tween to a scene (default ~900ms). Never remounts the canvas. */
  setScene(scene: UniverseScene, opts: { duration: number }): void
  /** Render a still frame for cards. */
  renderOffscreen(scene: UniverseScene, width: number, height: number): Promise<ImageBitmap>
  pause(): void
  resume(): void
  dispose(): void
}

// ===========================================================================
// Stories

export type Direction = 1 | -1

export interface StoryProps {
  vm: ViewModel
  /** Engine timeline 0..1 for this story; every animation binds to it. */
  progress: MotionValue<number>
  paused: boolean
  /**
   * True only while this story is the one on screen. False for the next story, which the player
   * mounts invisibly ahead of time, and for a story that is leaving. Start effects (network,
   * analytics, focus, timers outside `progress`) only while this is true.
   */
  active: boolean
  /** 1 = forward, -1 = going back. */
  direction: Direction
  reducedMotion: boolean
  /** Interactive stories call this when the user finished (advances the player). */
  onInteractiveDone(): void
  /**
   * Finish now and go straight to the next story with the normal page transition, skipping
   * whatever is left of the timeline (an interactive story's reveal included). For answers that
   * leave nothing to reveal: "skip", "decline", "take my cards". Ignored unless this story is
   * the one on screen. Absent outside the player: fall back to `onInteractiveDone`.
   */
  advanceNow?: () => void
  /**
   * Hold the player's clock (true) or let it run again (false), e.g. while an easter egg plays
   * (story 3.4). Only the story on screen can hold; the player releases the hold when the story
   * stops being active or the player unmounts. Other pause reasons (pause button, long press)
   * are independent: the clock runs only when none is set. Absent outside the player.
   */
  hold?: (on: boolean) => void
  /**
   * Replace this visit's share frame when the story's live state changes what may be shared
   * (2.6 once matched, 3.2 once a verdict is picked). `null` hides the share button. The player
   * renders the PNG ahead of time again (latest call wins), so the share itself stays synchronous
   * in the tap. Only the story on screen can set it; the definition's `shareFrame(vm)` is the
   * starting value of every visit. Absent outside the player.
   */
  setShareFrame?: (spec: CardSpec<'story'> | null) => void
  /** Backend features and opt-in actions (story 2.6, 3.3). Provided by the app (B8), not B3. */
  services: StoryServices
}

/** Request body of POST /v1/twins (openapi `TwinJoin`). */
export interface TwinJoinRequest {
  vector: number[]
  ageConfirmed: true
  /** City code from the fixed list (three uppercase letters). */
  city: string
  /** commands.json id the user gifts. */
  giftCommand: number
}

/**
 * Twin opt-in state (story 2.6). `declined` is kept in memory so the story is skipped on
 * replays in this page lifetime; the delete token lives with the upload record, never here.
 */
export type TwinState =
  | { status: 'not-joined' }
  | { status: 'declined' }
  | { status: 'joining' }
  | { status: 'waiting'; id: string }
  | {
      status: 'matched'
      id: string
      match: { city: string; giftCommand: number; similarity: Permille }
    }
  | { status: 'error'; problem: string }

/** What stories may use beyond the ViewModel. Read-only state plus a few actions. */
export interface StoryServices {
  /** From /v1/meta; all false when offline. */
  features: BackendFeatures
  backendStatus: BackendSlice['status']
  twin: TwinState
  /** POST /v1/twins; records the upload in the uploads slice. Resolves with the new state. */
  joinTwin(req: TwinJoinRequest): Promise<TwinState>
  /** Remember "no thanks" for this session. */
  declineTwin(): void
  /** GET /v1/twins/{id} to re-check a waiting twin. */
  refreshTwin(): Promise<TwinState>
}

export type StoryDuration = number | 'interactive'

/** How a story's share frame is drawn (`StoryDefinition.shareFrame`). */
export interface ShareFrameOptions {
  /**
   * Include private repos (the user turned on act1/cards `sharePrivateRepos`). Default false: a
   * private repo gives way to the top public one (`publicAlt` / `publicRepos`), or reads
   * 「一個私人 repo」 when there is none. The player offers the switch only on frames it changes.
   */
  revealPrivate?: boolean
}

/** Phase lengths of an interactive story; omitted fields keep the engine defaults. */
export interface InteractiveTiming {
  /** Main phase: progress runs 0 → 0.5 over this long, then waits for the answer. Default 2000. */
  introMs?: number
  /** Reveal phase after `onInteractiveDone`: 0.5 → 1, then the player moves on. Default 4400. */
  revealMs?: number
}

export interface StoryDefinition {
  id: StoryId
  act: Act
  /**
   * Milliseconds, or 'interactive' to wait for onInteractiveDone. A function is resolved once
   * per view-model when the player builds its playlist (e.g. 2.1 runs 8s, or 5s as the
   * no-agent page 2.0).
   */
  duration: StoryDuration | ((vm: ViewModel) => StoryDuration)
  /** Phase lengths when `duration` is 'interactive' (ignored for timed stories). */
  interactive?: InteractiveTiming
  /** False skips the story (no blank pages). */
  available(vm: ViewModel): boolean
  scene(vm: ViewModel): UniverseScene
  /** Preload fonts (document.fonts.load) and images (img.decode). */
  prepare(vm: ViewModel): Promise<void>
  Component: ComponentType<StoryProps>
  /**
   * Share frame for this story; absent when the story has none. A frame that names private
   * repos honours `opts.revealPrivate` (see `ShareFrameOptions`).
   */
  shareFrame?(vm: ViewModel, opts?: ShareFrameOptions): CardSpec<'story'>
  /**
   * Whether this view-model may be shared at all (absent = true). False: no share button when
   * the visit starts (2.6 before a match); the story may still offer one later through
   * `StoryProps.setShareFrame`.
   */
  shareable?(vm: ViewModel): boolean
  /** Text for aria-live when the story becomes current. */
  announce(vm: ViewModel): string
}

// ===========================================================================
// Global store

export interface PayloadSlice {
  /** Raw SC42 string as pasted. Memory only; lost on reload (PLAN-impl §2.5). */
  raw: string | null
  /** Decoded payload; memory only. */
  payload: Payload | null
  /** Decode error kind from the codec, if any. */
  error: string | null
  /** Nonce the prompt generator issued in this session: at least 8 random digits. */
  expectedNonce: number | null
  /** Nickname typed when not using GitHub. */
  nickname: string | null
}

/**
 * Signed proof of the GitHub identity from `POST /v1/github/token`, sent as
 * `Authorization: Ticket <value>` to create or delete a card without a second login.
 * Memory only, never Web Storage; lost on reload.
 */
export interface IdentityTicket {
  value: string
  /** Epoch milliseconds after which the backend refuses it. */
  expiresAt: number
}

export interface GitHubSlice {
  status: 'idle' | 'authorizing' | 'fetching' | 'ready' | 'error'
  snapshot: GitHubSnapshot | null
  /**
   * Where the snapshot came from: the OAuth sign-in (private repos included), or the public
   * lookup of a typed login (public data only). Null without a snapshot.
   */
  via: 'oauth' | 'lookup' | null
  /** OAuth token. Memory only, cleared right after revoke. Never persisted or logged. */
  token: string | null
  /** From the last GitHub login on this page; null when there is none. */
  identityTicket: IdentityTicket | null
}

/** Twin opt-in, see TwinState. Memory only, `declined` included; lost on reload (PLAN-impl §2.5). */
export interface TwinSlice {
  state: TwinState
}

export interface SelectionsSlice {
  /** Index (0..2) of the chosen agent verdict for card C. */
  verdictIndex: number | null
  /** Index (0..2) of the chosen web AI verdict for the Chat card. */
  memoryVerdictIndex: number | null
  /** The question the user wrote on bring-your-question. Untrusted, <= 80 graphemes. */
  question: string | null
  /** Opt-in: show the question on the wall. */
  questionToWall: boolean
}

export interface BackendFeatures {
  cards: boolean
  twins: boolean
  questions: boolean
  github: boolean
  /** Username lookup (`GET /v1/github/users/{login}/snapshot`); absent means off. */
  githubLookup?: boolean
}
export interface BackendSlice {
  /** Base URL in use (origin + path). */
  base: string | null
  /** Where the base came from. */
  origin: 'settings' | 'config' | 'build' | 'dev-query'
  /** True when base is outside config.json's allowedBackends. */
  untrusted: boolean
  /** User confirmed the untrusted host in a dialog. */
  confirmed: boolean
  status: 'unknown' | 'online' | 'offline'
  features: BackendFeatures
  githubClientId: string | null
}

export type UploadKind = 'card' | 'twin' | 'question'
export interface UploadRecord {
  id: string
  kind: UploadKind
  /** `{frontend}/me#del=<id>.<token>`; the token lives only in memory and in this link. */
  deleteLink: string
  createdAt: IsoDateTime
}
/**
 * Memory only, never Web Storage: every script on sitcon.org shares the origin (PLAN-impl §2.5).
 * Lost on reload; the user keeps the delete link or deletes through a GitHub re-login.
 */
export interface UploadsSlice {
  items: UploadRecord[]
}

/**
 * The web AI part of the flow. Memory only, like the payload; lost on reload (PLAN-impl §2.5).
 */
export interface WebAiSlice {
  /** The web AI's look back from memory, parsed and checked. */
  memory: MemoryReport | null
}

export interface StoreState {
  payload: PayloadSlice
  webai: WebAiSlice
  github: GitHubSlice
  selections: SelectionsSlice
  backend: BackendSlice
  uploads: UploadsSlice
  twin: TwinSlice
}

// ===========================================================================
// Analytics

/** Where a CTA link to sitcon.org points. */
export type CtaKind = 'cfp' | 'tickets'

/**
 * Whitelisted analytics events. `page_view` goes only to GTM (opt-in, / and /privacy);
 * the others go only to the first-party counter POST /v1/events as `{name, card}`.
 */
export type AnalyticsEvent =
  | { name: 'page_view' }
  | { name: 'share_click'; card: CardKind | `story-${StoryId}` }
  | { name: 'card_download'; card: CardKind | `story-${StoryId}` }
  /** First load of `/`: the arriving link's utm_content, sanitised to `[a-z0-9-]{1,40}`, or `direct`. */
  | { name: 'landing'; card: string }
  | { name: 'cta_click'; card: CtaKind }
