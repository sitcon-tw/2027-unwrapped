// SC42 payload schema v1: TypeScript types and integer field keys.
//
// This file is the TS twin of docs/contracts/payload.cddl. It only holds types and key
// constants; encoding and decoding live elsewhere in the codec (A1). Every key here has a
// row in docs/contracts/data-matrix.md (column "payload").
//
// Conventions (see docs/contracts/payload.md):
// - Every map key is a small unsigned integer. Use the *Key constants, never bare numbers.
// - Ratios are permille integers (0..1000). No floats anywhere.
// - Timestamps are epoch seconds; the UTC offset in minutes travels next to them (Stamp).
// - Calendar dates are Day: days since 1970-01-01 of the local calendar date.
// - Dictionary ids refer to packages/codec/dict/*.json.
// - A disabled module is absent from the top-level map, never present-but-empty.

/** Schema version written after `SC42.` in the framed string. */
export const SCHEMA_VERSION = 1 as const

/** Year the collector looks at. */
export const PAYLOAD_YEAR = 2026 as const

// ---------------------------------------------------------------------------
// Scalars

/** Unsigned integer. CBOR major type 0. */
export type Uint = number
/** Signed integer. CBOR major type 0 or 1. */
export type Int = number
/** Ratio in permille: 0..1000. */
export type Permille = number
/** Seconds since 1970-01-01T00:00:00Z. */
export type EpochSeconds = number
/** UTC offset in minutes, -720..840. Taipei is 480. */
export type OffsetMinutes = number
/** Days since 1970-01-01 of a local calendar date (the date as the user saw it). */
export type Day = number
/** Month of the year, 1..12. */
export type Month = number
/** 48-bit salted repo hash as an unsigned integer (0..2^48-1). See payload.md "Repo hash". */
export type RepoHash = number

/** A point in time with the offset it was recorded in: `[epochSeconds, offsetMinutes]`. */
export type Stamp = readonly [at: EpochSeconds, offset: OffsetMinutes]

/** 24x7 histogram, 168 counts. Index = weekday * 24 + hour; weekday 0 = Monday, local time. */
export type HourWeekHistogram = readonly Uint[]

/** Dictionary ids. */
export type CommandId = Uint
export type LanguageId = Uint
export type ModelId = Uint
export type ToolId = Uint
export type AgentId = Uint
export type AngerCode = Uint
export type CollabCode = Uint
export type QuestionCode = Uint
export type LeakTypeCode = Uint
export type LeakSourceCode = Uint
export type LeakLevelCode = Uint
export type SourceCode = Uint
export type ModuleCode = Uint
export type ShellCode = Uint

// ---------------------------------------------------------------------------
// Top level

/** Top-level keys. 0 is meta; 1..5 are the modules in prompt order. */
export const PayloadKey = {
  meta: 0,
  git: 1,
  agent: 2,
  shell: 3,
  semantic: 4,
  leaks: 5,
} as const

/** Module keys that may be switched off (everything except meta). */
export const MODULE_KEYS = [
  PayloadKey.git,
  PayloadKey.agent,
  PayloadKey.shell,
  PayloadKey.semantic,
  PayloadKey.leaks,
] as const
export type ModuleKey = (typeof MODULE_KEYS)[number]

/** The decoded SC42 v1 payload. Optional keys are modules the user switched off. */
export interface Payload {
  [PayloadKey.meta]: Meta
  [PayloadKey.git]?: GitModule
  [PayloadKey.agent]?: AgentModule
  [PayloadKey.shell]?: ShellModule
  [PayloadKey.semantic]?: SemanticModule
  [PayloadKey.leaks]?: LeaksModule
}

// ---------------------------------------------------------------------------
// 0 meta

export const MetaKey = {
  collector: 0,
  agent: 1,
  nonce: 2,
  generatedAt: 3,
  tzOffset: 4,
  modules: 5,
  ranges: 6,
  dicts: 7,
  year: 8,
  collectSeconds: 9,
} as const

/** `[source, firstDay, lastDay]`: actual data range of one source (codes.json `source`). */
export type SourceRange = readonly [source: SourceCode, first: Day, last: Day]

/** Dictionary versions the collector used, in this fixed order. */
export type DictVersions = readonly [
  commands: Uint,
  extensions: Uint,
  languages: Uint,
  models: Uint,
  tools: Uint,
  agents: Uint,
  codes: Uint,
]

export interface Meta {
  /**
   * Collector semver, e.g. "1.0.0". 1..32 chars. "web-export" when the browser built the
   * payload from a ChatGPT or Claude.ai data export (agent module only, agent 0, nonce 0).
   */
  [MetaKey.collector]: string
  /** agents.json id of the agent that ran the semantic step; 0 = none (ran in a terminal). */
  [MetaKey.agent]: AgentId
  /** Nonce from the prompt, 0..4294967295. Seeds the repo-hash salt; the web warns on mismatch. */
  [MetaKey.nonce]: Uint
  /** When finalize ran. */
  [MetaKey.generatedAt]: EpochSeconds
  /** Collector machine's UTC offset at generation time. */
  [MetaKey.tzOffset]: OffsetMinutes
  /** Enabled modules, ascending, unique; equals the module keys present in the payload. */
  [MetaKey.modules]: readonly ModuleCode[]
  /** Actual first/last day per data source. One entry per source that produced data. */
  [MetaKey.ranges]: readonly SourceRange[]
  /** Dictionary versions used to encode ids. */
  [MetaKey.dicts]: DictVersions
  /** Year covered; 2026 for this edition. */
  [MetaKey.year]: Uint
  /** Wall-clock seconds from `collect` start to `finalize` end (prologue "花了 {seconds} 秒"). */
  [MetaKey.collectSeconds]: Uint
}

// ---------------------------------------------------------------------------
// 1 git

export const GitKey = {
  commits: 0,
  activeDays: 1,
  linesAdded: 2,
  linesDeleted: 3,
  hourWeek: 4,
  firstCommit: 5,
  commit42: 6,
  languages: 7,
  languageCount: 8,
  languageEntropy: 9,
  lateNight: 10,
  burstiness: 11,
  fixes: 12,
  reverts: 13,
  // 14 is retired (was forcePushes; dropped by G1 decision 2). Never reuse it.
  tzOffsets: 15,
  sessions: 16,
  weekly: 17,
  repos: 18,
  topRepos: 19,
  tzChanges: 20,
  halfHours: 21,
  monthLines: 22,
  topRepoStats: 23,
} as const

/** `[language, permille of changed lines]`. */
export type LanguageShare = readonly [language: LanguageId, share: Permille]
/** `[offset, commits]`: how many commits were authored in each UTC offset. */
export type OffsetCount = readonly [offset: OffsetMinutes, commits: Uint]

export const GitSessionKey = {
  bursts: 0,
  crossMidnight: 1,
  longestMinutes: 2,
  weekend: 3,
  count: 4,
  crossDayBursts: 5,
  longestDaytimeMinutes: 6,
} as const

/** Coding sessions: consecutive commits no more than 2 hours apart. Inputs to coding-place. */
export interface GitSessions {
  /** Sessions with at least 5 commits inside 30 minutes. */
  [GitSessionKey.bursts]: Uint
  /** Sessions that cross local midnight. */
  [GitSessionKey.crossMidnight]: Uint
  /** Longest session, first to last commit, in minutes. */
  [GitSessionKey.longestMinutes]: Uint
  /** Share of commits made on Saturday or Sunday. */
  [GitSessionKey.weekend]: Permille
  /** Number of sessions. */
  [GitSessionKey.count]: Uint
  /** Sessions that are a burst (>= 5 commits in 30 min) and cross local midnight ("一天之內爆發又跨日"). */
  [GitSessionKey.crossDayBursts]: Uint
  /** Longest session that starts Mon-Fri 08:00-17:59 local, in minutes ("平日白天，一坐就是 N 小時"). */
  [GitSessionKey.longestDaytimeMinutes]: Uint
}

export const GitReposKey = {
  active: 0,
  created: 1,
  revived: 2,
  alternation: 3,
  switches: 4,
} as const

/** `[changedLines, activeDays, mainLanguage]` of one top repo ("你花最多心力的專案"). */
export type RepoStats = readonly [lines: Uint, activeDays: Uint, language: LanguageId]

/** Repo-level counters for relationship-status. */
export interface GitRepos {
  /** Repos with at least one of the user's commits in the year. */
  [GitReposKey.active]: Uint
  /** Repos whose root commit falls in the year. */
  [GitReposKey.created]: Uint
  /** Times a repo got a commit after 90+ days of silence. */
  [GitReposKey.revived]: Uint
  /** Share of active weeks where the top two repos both had commits and together made >= 80%. */
  [GitReposKey.alternation]: Permille
  /**
   * Chronological switches between the top two repos: walk the user's commits to those two repos
   * in time order and count how often consecutive commits change repo ("兩個 repo 輪流，換了 N 次").
   */
  [GitReposKey.switches]: Uint
}

/**
 * One of the top-3 repos by commits:
 * `[hash, firstDay, hottestMonth, longestStreakDays, streakStart, commits]`.
 * The longest streak is the longest run of consecutive local days with commits (earliest on
 * ties); it ends on `streakStart + longestStreak - 1`.
 */
export type RepoJourney = readonly [
  hash: RepoHash,
  firstDay: Day,
  hottestMonth: Month,
  longestStreak: Uint,
  streakStart: Day,
  commits: Uint,
]

export interface GitModule {
  /** Commits by the user in the year, deduplicated by hash across repos, merges excluded. */
  [GitKey.commits]: Uint
  /** Distinct local days with at least one commit. */
  [GitKey.activeDays]: Uint
  /** Lines added (numstat, lock/vendored/binary/huge files skipped). */
  [GitKey.linesAdded]: Uint
  /** Lines deleted (same filter). */
  [GitKey.linesDeleted]: Uint
  /** Commits per weekday x hour, 168 entries. */
  [GitKey.hourWeek]: HourWeekHistogram
  /** First commit of the year. */
  [GitKey.firstCommit]: Stamp
  /** 42nd commit of the year in time order; null when there are fewer than 42. */
  [GitKey.commit42]: Stamp | null
  /** Top languages by changed lines, descending, at most 12. Shares sum to <= 1000. */
  [GitKey.languages]: readonly LanguageShare[]
  /** Distinct known languages (id != 0) with at least 1% of changed lines. */
  [GitKey.languageCount]: Uint
  /** Shannon entropy of the full language distribution, in millibits. */
  [GitKey.languageEntropy]: Uint
  /** Share of commits made between 00:00 and 05:59 local time. */
  [GitKey.lateNight]: Permille
  /** Burstiness of inter-commit gaps, (sigma - mu) / (sigma + mu), scaled to -1000..1000. */
  [GitKey.burstiness]: Int
  /** Commits whose message starts with or contains a whitelisted fix word. */
  [GitKey.fixes]: Uint
  /** Revert commits. */
  [GitKey.reverts]: Uint
  /** Commits per UTC offset, descending by commits, at most 8. */
  [GitKey.tzOffsets]: readonly OffsetCount[]
  /** Session features for coding-place. */
  [GitKey.sessions]: GitSessions
  /** Commits per ISO week 1..53, 53 entries. */
  [GitKey.weekly]: readonly Uint[]
  /** Repo counters for relationship-status. */
  [GitKey.repos]: GitRepos
  /** Top repos by commits, at most 3, descending. */
  [GitKey.topRepos]: readonly RepoJourney[]
  /** Times the UTC offset changed between chronologically consecutive commits. */
  [GitKey.tzChanges]: Uint
  /** Commits per local half hour (00:00, 00:30, ... 23:30), all weekdays, 48 entries. */
  [GitKey.halfHours]: readonly Uint[]
  /** Changed lines (added + deleted, same filter as linesAdded) per local month, 12 entries. Optional. */
  [GitKey.monthLines]?: readonly Uint[]
  /** One entry per `topRepos` row, same order. Optional. */
  [GitKey.topRepoStats]?: readonly RepoStats[]
}

// ---------------------------------------------------------------------------
// 2 agent

export const AgentKey = {
  usage: 0,
  models: 1,
  sessions: 2,
  messages: 3,
  chars: 4,
  questions: 5,
  replies: 6,
  hourWeek: 7,
  firstRequest: 8,
  message42: 9,
  interrupts: 10,
  planSessions: 11,
  longestLoop: 12,
  tools: 13,
  axes: 14,
  whyLex: 15,
  confirmLex: 16,
  overrideLex: 17,
  transcriptMessages: 18,
  firstText: 19,
  firstAgent: 20,
  loopAt: 21,
  warmth: 22,
} as const

/** Per agent: `[agent, sessions, humanMessages, replies]`. */
export type AgentUsage = readonly [agent: AgentId, sessions: Uint, messages: Uint, replies: Uint]
/** `[model family, replies]`. */
export type ModelUsage = readonly [model: ModelId, replies: Uint]
/** `[tool, calls]`. */
export type ToolUsage = readonly [tool: ToolId, calls: Uint]

export const AgentAxesKey = {
  charsPerMessage: 0,
  messagesPerSession: 1,
  detailed: 2,
  feeling: 3,
  shortFollowups: 4,
  interruptRate: 5,
  planRate: 6,
  specFirst: 7,
} as const

/** Raw, deterministic inputs to the four persona axes (thresholds live in B3). */
export interface AgentAxes {
  /** Mean characters per human message (graphemes). H/L axis. */
  [AgentAxesKey.charsPerMessage]: Uint
  /** Mean human messages per session, in tenths (52 = 5.2). H/L axis. */
  [AgentAxesKey.messagesPerSession]: Uint
  /** Share of human messages with code, a path, a line number, an error or a URL. D/A axis. */
  [AgentAxesKey.detailed]: Permille
  /** Share of human messages with thanks/please/haha/crying/!/swearing. M/F axis. */
  [AgentAxesKey.feeling]: Permille
  /** Share of human messages that are short corrections ("不對", "改一下"). I/J axis (I). */
  [AgentAxesKey.shortFollowups]: Permille
  /** Interrupted turns per human message. I/J axis (I). */
  [AgentAxesKey.interruptRate]: Permille
  /** Share of sessions that used plan mode. I/J axis (J). */
  [AgentAxesKey.planRate]: Permille
  /** Share of sessions whose first message is a numbered spec. I/J axis (J). */
  [AgentAxesKey.specFirst]: Permille
}

export interface AgentModule {
  /** Usage per agent, descending by messages. */
  [AgentKey.usage]: readonly AgentUsage[]
  /** Replies per model family, descending, at most 8. */
  [AgentKey.models]: readonly ModelUsage[]
  /** Sessions started by a human (subagent threads excluded). */
  [AgentKey.sessions]: Uint
  /** Human messages in the year: transcripts plus Claude Code history.jsonl timestamps. */
  [AgentKey.messages]: Uint
  /** Characters the user typed (graphemes), transcript window only. */
  [AgentKey.chars]: Uint
  /** Human messages that are questions (？/? or question words), transcript window only. */
  [AgentKey.questions]: Uint
  /** Assistant replies ("答案數"), transcript window only. */
  [AgentKey.replies]: Uint
  /** Human messages per weekday x hour (full year, history included), 168 entries. */
  [AgentKey.hourWeek]: HourWeekHistogram
  /** First human message of the year to any agent. */
  [AgentKey.firstRequest]: Stamp
  /** 42nd human message of the year; null when fewer than 42. */
  [AgentKey.message42]: Stamp | null
  /** Interrupted turns. */
  [AgentKey.interrupts]: Uint
  /** Sessions that used plan mode at least once. */
  [AgentKey.planSessions]: Uint
  /** Longest run of consecutive short corrections in one session ("鬼打牆" rounds). */
  [AgentKey.longestLoop]: Uint
  /** Tool calls per tool id, descending, at most 12. */
  [AgentKey.tools]: readonly ToolUsage[]
  /** Persona axis raw values. */
  [AgentKey.axes]: AgentAxes
  /** Questions matching the "why" lexicon (為什麼/why/怎麼會). Fallback for three-whys. */
  [AgentKey.whyLex]: Uint
  /** Messages matching the "are you sure" lexicon (你確定/are you sure/真的嗎). */
  [AgentKey.confirmLex]: Uint
  /** Messages that reject the agent's previous proposal (lexicon + position rule). */
  [AgentKey.overrideLex]: Uint
  /** Human messages inside the transcript window (denominator for chars/questions/lexicons). */
  [AgentKey.transcriptMessages]: Uint
  /**
   * The first message itself, masked (secrets, code, paths, URLs replaced) and cut to
   * LIMITS.quoteGraphemes. Optional; absent when the text is unknown. Untrusted text.
   */
  [AgentKey.firstText]?: string
  /** Agent that received the first message. Optional. */
  [AgentKey.firstAgent]?: AgentId
  /** When the longest run of short corrections started. Optional; absent when longestLoop is 0. */
  [AgentKey.loopAt]?: Stamp
  /** `[thanks, swears]`: transcript messages with a thanks/please word, and with a swear word. Optional. */
  [AgentKey.warmth]?: readonly [thanks: Uint, swears: Uint]
}

// ---------------------------------------------------------------------------
// 3 shell

export const ShellKey = {
  total: 0,
  top: 1,
  typos: 2,
  typoTotal: 3,
  shells: 4,
  timed: 5,
  truncated: 6,
  distinct: 7,
} as const

/**
 * A command: commands.json id only. Names outside the dictionary are never written (D3-3); they
 * count in `total` and `distinct`, so "other" = total minus the listed counts.
 */
export type CommandRef = CommandId
/** `[command, count]`. */
export type CommandCount = readonly [command: CommandRef, count: Uint]
/**
 * `[typed, intended, count]`, e.g. `["gti", <git id>, 31]`. typed is not user text: it must be an
 * entry of the dictionary-generated typo vocabulary (validate.ts TYPO_VOCABULARY) whose source
 * command is `intended`.
 */
export type TypoCount = readonly [typed: string, intended: CommandId, count: Uint]

export interface ShellModule {
  /** Commands in history (first token only, sudo/env prefixes stripped). */
  [ShellKey.total]: Uint
  /** Top commands by count, at most 20, descending. */
  [ShellKey.top]: readonly CommandCount[]
  /** Top typos (dictionary-generated vocabulary: one adjacent swap, drop or doubling of a top-200 command), at most 10. */
  [ShellKey.typos]: readonly TypoCount[]
  /** All typo occurrences. */
  [ShellKey.typoTotal]: Uint
  /** Shells read (codes.json `shell`). */
  [ShellKey.shells]: readonly ShellCode[]
  /** True when at least one history file carried timestamps. */
  [ShellKey.timed]: boolean
  /** True when a history file looked cut at HISTSIZE. */
  [ShellKey.truncated]: boolean
  /** Distinct command names. */
  [ShellKey.distinct]: Uint
}

// ---------------------------------------------------------------------------
// 4 semantic

export const SemanticKey = {
  anger: 0,
  angerHours: 1,
  angerCross: 2,
  collab: 3,
  questions: 4,
  verdicts: 5,
  axes: 6,
  samples: 7,
  canary: 8,
  angerQuote: 9,
  collabExamples: 10,
} as const

/** `[code, count]` for any codes.json section. */
export type CodeCount = readonly [code: Uint, count: Uint]
/** Anger reason by six 4-hour local buckets (00-04, 04-08, ... 20-24): `[reason, buckets]`. */
export type AngerCross = readonly [reason: AngerCode, buckets: readonly Uint[]]
/** Sample sizes: `[angerItems, sessionItems, questionItems]`. */
export type SampleSizes = readonly [anger: Uint, sessions: Uint, questions: Uint]
/**
 * A typical session of one collaboration style:
 * `[style, start, minutes, humanMessages, interrupts]`.
 */
export type CollabExample = readonly [
  style: CollabCode,
  start: Stamp,
  minutes: Uint,
  messages: Uint,
  interrupts: Uint,
]
/** Agent judgement for two axes: `[feeling, judging]`. */
export type SemanticAxes = readonly [feeling: Permille, judging: Permille]

export interface SemanticModule {
  /** Anger reasons among sampled frustrated messages (codes.json `anger`), descending. */
  [SemanticKey.anger]: readonly CodeCount[]
  /** Messages judged angry (reason != OTHER) by local hour, 24 entries. */
  [SemanticKey.angerHours]: readonly Uint[]
  /** Reason x 4-hour bucket cross table. */
  [SemanticKey.angerCross]: readonly AngerCross[]
  /** Collaboration style per sampled session (codes.json `collab`), descending. */
  [SemanticKey.collab]: readonly CodeCount[]
  /** Question types among sampled questions (codes.json `question`), descending. */
  [SemanticKey.questions]: readonly CodeCount[]
  /**
   * Up to three one-line verdicts about the user, each <= 40 graphemes. The agent writes three;
   * finalize refuses invalid ones so the agent rewrites them; 0..3 remain. Untrusted text.
   */
  [SemanticKey.verdicts]: readonly string[]
  /** The agent's read of the F and J axes. */
  [SemanticKey.axes]: SemanticAxes
  /** How many items each task had. */
  [SemanticKey.samples]: SampleSizes
  /** Canary accuracy (>= 800 or finalize refuses). */
  [SemanticKey.canary]: Permille
  /**
   * `[reason, text]`: one masked message the agent labelled with the top reason, cut to
   * LIMITS.quoteGraphemes. Optional. Untrusted text.
   */
  [SemanticKey.angerQuote]?: readonly [reason: AngerCode, text: string]
  /** One example session per labelled style, ordered like `collab`. Optional. */
  [SemanticKey.collabExamples]?: readonly CollabExample[]
}

// ---------------------------------------------------------------------------
// 5 leaks

export const LeaksKey = {
  items: 0,
  exampleKey: 1,
  total: 2,
} as const

/** `[type, source, month, level, count]`: leaks grouped by these four attributes. */
export type LeakItem = readonly [
  type: LeakTypeCode,
  source: LeakSourceCode,
  month: Month,
  level: LeakLevelCode,
  count: Uint,
]

export interface LeaksModule {
  /** Grouped findings, at most 64 rows. Never contains the secret or any part of it. */
  [LeaksKey.items]: readonly LeakItem[]
  /** True when an official documentation example key (e.g. AKIAIOSFODNN7EXAMPLE) was seen. */
  [LeaksKey.exampleKey]: boolean
  /** Total findings (sum of item counts). Example keys are not counted here. */
  [LeaksKey.total]: Uint
}

// ---------------------------------------------------------------------------
// Limits shared by encoder, decoder and validators.

export const LIMITS = {
  /** Framed string length the web accepts. */
  maxFramedChars: 8000,
  /** Decompressed bytes cap (bomb guard). */
  maxInflatedBytes: 65536,
  collectorChars: 32,
  commandNameChars: 24,
  verdictGraphemes: 40,
  /** UTF-8 byte cap per verdict (40 graphemes of up to 4 bytes, plus combining marks). */
  verdictBytes: 200,
  /** Graphemes of a quoted message (agent firstText, semantic angerQuote). */
  quoteGraphemes: 60,
  /** UTF-8 byte cap per quoted message. */
  quoteBytes: 300,
  languages: 12,
  tzOffsets: 8,
  topRepos: 3,
  models: 8,
  tools: 12,
  shellTop: 20,
  shellTypos: 10,
  leakItems: 64,
  hourWeek: 168,
  weeks: 53,
  hours: 24,
  halfHours: 48,
  verdicts: 3,
  angerBuckets: 6,
  maxNonce: 4294967295,
  maxRepoHash: 2 ** 48 - 1,
  minOffset: -720,
  maxOffset: 840,
} as const
