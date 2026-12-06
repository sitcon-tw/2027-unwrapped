// Act 1 sections (EXPLORE): data-matrix §2 "第一幕".

import {
  AgentKey,
  GitKey,
  GitReposKey,
  MetaKey,
  ShellKey,
  type GitModule,
  type Payload,
  type RepoJourney,
  type RepoStats,
  type ShellModule,
} from '@unwrapped/codec'

import { THRESHOLDS } from './calibration'
import {
  agentName,
  commandName,
  languageKey,
  languageName,
  relationshipRules,
  techCommands,
  techLanguages,
  techWeighting,
} from './data'
import { pick, type Features } from './rules'
import { missing, ok, YEAR } from './section'
import type {
  AnswerJourneysVM,
  CommandPlaylistVM,
  CommandVM,
  ExternalRepo,
  FirstAnswerVM,
  GitHubSnapshot,
  MonthGuessVM,
  OpenSourceTier,
  OpenSourceVM,
  RelationshipCode,
  RelationshipVM,
  RepoJourneyVM,
  Section,
  TechAgeVM,
  TimeMachineVM,
  TopProjectVM,
  UniverseCompositionVM,
  YearInAnswersVM,
} from './types'
import { dayRange, dayToIso, range, repoHashSync, seededShuffle, sum, toLocal } from './util'

// ---------------------------------------------------------------- 1.1

/** Agent logs whose first day falls this close to the string's date look cut by retention. */
export const HISTORY_CUT_DAYS = 35

export function firstAnswer(p: Payload): Section<FirstAnswerVM> {
  const git = p[1]
  const agent = p[2]
  if (!git && !agent) return missing('module-off')
  const firstCommit = git ? toLocal(git[GitKey.firstCommit]) : null
  const firstAgentRequest = agent ? toLocal(agent[AgentKey.firstRequest]) : null
  const agentId = agent?.[AgentKey.firstAgent]
  const firstAgent = agentId === undefined ? null : { id: agentId, name: agentName(agentId) }
  const dayOf = (m: { at: number; offset: number }) => Math.floor((m.at + m.offset * 60) / 86400)
  const daysWithoutAgent =
    firstCommit && firstAgentRequest && dayOf(firstAgentRequest) > dayOf(firstCommit)
      ? dayOf(firstAgentRequest) - dayOf(firstCommit)
      : null
  const generatedDay = Math.floor(p[0][MetaKey.generatedAt] / 86400)
  const historyCut =
    firstAgentRequest && generatedDay - dayOf(firstAgentRequest) <= HISTORY_CUT_DAYS
      ? { agent: firstAgent?.name ?? 'Agent', from: firstAgentRequest.date }
      : null
  return ok({
    firstCommit,
    firstAgentRequest,
    firstAgentText: agent?.[AgentKey.firstText] ?? null,
    firstAgent,
    daysWithoutAgent,
    historyCut,
  })
}

// ---------------------------------------------------------------- 1.2 month guess

/** Monthly totals of the GitHub calendar (local dates as GitHub reports them). */
function githubMonths(gh: GitHubSnapshot): number[] {
  const months = new Array<number>(12).fill(0)
  const start = Date.parse(`${gh.calendar.firstDay}T00:00:00Z`)
  gh.calendar.counts.forEach((n, i) => {
    const d = new Date(start + i * 86400000)
    if (d.getUTCFullYear() === YEAR) months[d.getUTCMonth()]! += n
  })
  return months
}

export function monthGuess(
  p: Payload,
  gh: GitHubSnapshot | null,
  seed: number,
): Section<MonthGuessVM> {
  const lines = p[1]?.[GitKey.monthLines]
  const unit = lines ? ('lines' as const) : gh ? ('contributions' as const) : null
  if (!unit) return p[1] || gh ? missing('too-little-data') : missing('module-off')
  const months = lines ? [...lines] : githubMonths(gh!)
  const active = months.filter((n) => n > 0).length
  if (active < THRESHOLDS.minActiveMonths) return missing('too-little-data')
  const peak = months.indexOf(Math.max(...months)) + 1
  const others = seededShuffle(
    range(1, 13).filter((m) => m !== peak),
    seed ^ 0x51ed,
  ).slice(0, 3)
  return ok({ unit, months, peak, options: seededShuffle([peak, ...others], seed ^ 0x2718) })
}

function trendOf(months: readonly number[]): 'rising' | 'falling' | 'steady' {
  const first = sum(months.slice(0, 6))
  const second = sum(months.slice(6))
  if (second >= first * 1.5 && second > 0) return 'rising'
  if (first >= second * 1.5 && first > 0) return 'falling'
  return 'steady'
}

// ---------------------------------------------------------------- 1.2

export function yearInAnswers(
  p: Payload,
  gh: GitHubSnapshot | null,
  seed: number,
): Section<YearInAnswersVM> {
  const git = p[1]
  const agent = p[2]
  const guess = monthGuess(p, gh, seed)
  const curve = guess.ok ? guess.value : null
  const trend = curve ? trendOf(curve.months) : null
  const message42 = agent ? toLocal(agent[AgentKey.message42]) : null
  const githubContributions = gh ? gh.totalContributions : null
  if (git) {
    if (git[GitKey.commits] < THRESHOLDS.minCommitsYear) return missing('too-little-data')
    return ok({
      commits: git[GitKey.commits],
      source: 'git',
      activeDays: git[GitKey.activeDays],
      linesAdded: git[GitKey.linesAdded],
      linesDeleted: git[GitKey.linesDeleted],
      commit42: toLocal(git[GitKey.commit42]),
      message42,
      githubContributions,
      curve,
      trend,
    })
  }
  if (gh) {
    if (gh.totalContributions < THRESHOLDS.minCommitsYear) return missing('too-little-data')
    return ok({
      commits: gh.totalContributions,
      source: 'github',
      activeDays: null,
      linesAdded: null,
      linesDeleted: null,
      commit42: null,
      message42,
      githubContributions,
      curve,
      trend,
    })
  }
  return missing('module-off')
}

// ---------------------------------------------------------------- 1.3

export function universeComposition(
  p: Payload,
  gh: GitHubSnapshot | null = null,
): Section<UniverseCompositionVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  const planets = git[GitKey.languages]
    .filter(([id, share]) => id !== 0 && share > 0)
    .slice(0, THRESHOLDS.maxPlanets)
    .map(([languageId, share]) => ({
      languageId,
      key: languageKey(languageId),
      name: languageName(languageId),
      share,
    }))
  if (planets.length === 0) return missing('too-little-data')
  const languageCount = Math.max(git[GitKey.languageCount], planets.length)
  return ok({
    planets,
    languageCount,
    babelFish: languageCount >= THRESHOLDS.babelFishLanguages,
    newLanguages: newLanguages(gh),
  })
}

/** Languages whose first year among the user's GitHub repos is this year, at most three. */
export function newLanguages(gh: GitHubSnapshot | null): string[] {
  const firsts = gh?.languageFirstYear ?? []
  // Without any earlier year there is nothing to be "new" against.
  if (!firsts.some((l) => l.year < YEAR)) return []
  return firsts
    .filter((l) => l.year === YEAR)
    .map((l) => l.name)
    .slice(0, 3)
}

// ---------------------------------------------------------------- 1.4

interface TechItem {
  domain: 'commands' | 'languages'
  id: number
  name: string
  year: number
  weight: number
}

/** Tech age per tech-birth-years.json `weighting`. */
export function techAge(p: Payload): Section<TechAgeVM> {
  const git = p[1]
  const shell = p[3]
  if (!git && !shell) return missing('module-off')

  const cmd: Omit<TechItem, 'weight'>[] = []
  const cmdCounts: number[] = []
  for (const [ref, count] of shell?.[ShellKey.top] ?? []) {
    if (typeof ref !== 'number' || count <= 0) continue
    const t = techCommands.get(ref)
    if (!t || t.ubiquitous) continue
    cmd.push({ domain: 'commands', id: t.id, name: t.name, year: t.year })
    cmdCounts.push(count)
  }
  const lang: Omit<TechItem, 'weight'>[] = []
  const langShares: number[] = []
  for (const [id, share] of git?.[GitKey.languages] ?? []) {
    if (id === 0 || share <= 0) continue
    const t = techLanguages.get(id)
    if (!t) continue
    lang.push({ domain: 'languages', id, name: t.name, year: t.year })
    langShares.push(share)
  }
  const scored = cmd.length + lang.length
  if (scored < THRESHOLDS.minTechItems) return missing('too-little-data')

  const mix = techWeighting.domainMix
  const both = cmd.length > 0 && lang.length > 0
  const cmdMix = both ? mix.commands : cmd.length > 0 ? 1 : 0
  const langMix = both ? mix.languages : lang.length > 0 ? 1 : 0
  const cmdTotal = sum(cmdCounts)
  const langTotal = sum(langShares)
  const items: TechItem[] = [
    ...cmd.map((c, i) => ({ ...c, weight: (cmdMix * cmdCounts[i]!) / cmdTotal })),
    ...lang.map((l, i) => ({ ...l, weight: (langMix * langShares[i]!) / langTotal })),
  ]
  const mean = sum(items.map((i) => i.weight * i.year))
  const ranked = items
    .map((i) => ({ ...i, pull: i.weight * (mean - i.year) }))
    .sort(
      (a, b) =>
        b.pull - a.pull ||
        a.year - b.year ||
        (a.domain === b.domain ? 0 : a.domain === 'commands' ? -1 : 1) ||
        a.id - b.id,
    )
  // Culprits: the two items with pull > 0. With fewer (everything born the same year), the
  // oldest remaining items fill in so the tuple always has two entries.
  const positive = ranked.filter((i) => i.pull > 0)
  const rest = ranked.filter((i) => i.pull <= 0).sort((a, b) => a.year - b.year || a.id - b.id)
  const [c1, c2] = [...positive, ...rest] as unknown as [TechItem, TechItem]
  return ok({
    birthYear: Math.round(mean),
    culprits: [
      { name: c1.name, born: c1.year, kind: c1.domain === 'commands' ? 'command' : 'language' },
      { name: c2.name, born: c2.year, kind: c2.domain === 'commands' ? 'command' : 'language' },
    ],
    scored,
  })
}

// ---------------------------------------------------------------- 1.5

export function relationshipFeatures(git: GitModule): Features {
  const commits = git[GitKey.commits]
  const repos = git[GitKey.repos]
  const top = git[GitKey.topRepos][0]
  return {
    commits,
    activeRepos: repos[GitReposKey.active],
    newRepos: repos[GitReposKey.created],
    newRepoRatio: repos[GitReposKey.created] / Math.max(1, repos[GitReposKey.active]),
    topRepoShare: top && commits > 0 ? top[5] / commits : 0,
    alternatingWeeks: repos[GitReposKey.alternation] / 1000,
    switches: repos[GitReposKey.switches],
    languages: git[GitKey.languageCount],
    revivals: repos[GitReposKey.revived],
    reverts: git[GitKey.reverts],
    revertRate: commits > 0 ? git[GitKey.reverts] / commits : 0,
  }
}

export function relationshipStatus(p: Payload): Section<RelationshipVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  if (git[GitKey.commits] < relationshipRules.minCommits) return missing('too-little-data')
  const f = relationshipFeatures(git)
  const best = pick(relationshipRules.types, f, relationshipRules.minStrength)
  if (!best) return missing('too-little-data')
  const code = best.type.code as RelationshipCode
  const evidence: RelationshipVM['evidence'] = (() => {
    switch (code) {
      case 'SINGLE':
        return { kind: 'created', count: f.newRepos! }
      case 'STEADY':
        return { kind: 'top-repo-share', pct: Math.round(100 * f.topRepoShare!) }
      case 'TRIANGLE':
        return { kind: 'switches', count: f.switches! }
      case 'LONG_DISTANCE':
        return { kind: 'languages', count: f.languages! }
      case 'ON_AND_OFF':
        return { kind: 'revived', count: f.revivals! }
      case 'COMPLICATED':
        return { kind: 'reverts', revert: f.reverts! }
    }
  })()
  return ok({ code, evidence })
}

// ---------------------------------------------------------------- 1.5 top project

interface RepoName {
  name: string | null
  isPrivate: boolean
}

const UNNAMED: RepoName = { name: null, isPrivate: false }

/** Whether `p`'s git module is the one built from GitHub commits (`gh.git`, see build.ts). */
function gitFromGitHub(
  p: Payload,
  gh: GitHubSnapshot | null,
): gh is GitHubSnapshot & {
  git: NonNullable<GitHubSnapshot['git']>
} {
  return !!gh?.git && p[1] === gh.git.module
}

/**
 * Repo hash -> "owner/name" and whether it is private. A git module built from GitHub carries
 * its own names; the collector's salted hashes are matched against every repo the snapshot
 * knows (OAuth `repo` scope). A repo listed twice is private if either entry says so.
 */
function repoNames(p: Payload, gh: GitHubSnapshot | null): Map<number, RepoName> {
  const names = new Map<number, RepoName>()
  if (gitFromGitHub(p, gh)) {
    for (const r of gh.git.repos)
      names.set(r.hash, { name: r.nameWithOwner, isPrivate: r.isPrivate })
    return names
  }
  const nonce = p[0][MetaKey.nonce]
  for (const r of gh?.publicRepos ?? []) {
    const hash = repoHashSync(nonce, r.nameWithOwner)
    const isPrivate = r.isPrivate === true || names.get(hash)?.isPrivate === true
    names.set(hash, { name: r.nameWithOwner, isPrivate })
  }
  return names
}

/** Names of the snapshot's private repos (`publicRepos` entries marked `isPrivate`). */
function privateRepoNames(gh: GitHubSnapshot): Set<string> {
  return new Set(gh.publicRepos.filter((r) => r.isPrivate === true).map((r) => r.nameWithOwner))
}

const isPublicNamed = (n: RepoName | undefined): n is RepoName & { name: string } =>
  !!n && n.name !== null && !n.isPrivate

/**
 * The public repos to draw in share images instead of private ones, ranked like `topRepos`
 * (with their `topRepoStats` row when known). From GitHub: the public-only ranking; from the
 * collector: the named public rows among its top three.
 */
function publicTop(
  p: Payload,
  gh: GitHubSnapshot | null,
  names: Map<number, RepoName>,
): { row: RepoJourney; stats: RepoStats | undefined; name: string }[] {
  if (gitFromGitHub(p, gh)) {
    const { repos, stats } = gh.git.publicTop
    return repos.flatMap((row, i) => {
      const n = names.get(row[0])
      return isPublicNamed(n) ? [{ row, stats: stats[i], name: n.name }] : []
    })
  }
  const git = p[1]
  if (!git) return []
  return git[GitKey.topRepos].flatMap((row, i) => {
    const n = names.get(row[0])
    return isPublicNamed(n) ? [{ row, stats: git[GitKey.topRepoStats]?.[i], name: n.name }] : []
  })
}

function topProjectOf(
  row: RepoJourney,
  stats: RepoStats | undefined,
  name: RepoName,
  commits: number,
): Omit<TopProjectVM, 'publicAlt'> {
  const [, firstDay, hottestMonth, longestStreak, , repoCommits] = row
  return {
    ...name,
    commits: repoCommits,
    share: Math.round((100 * repoCommits) / commits),
    lines: stats ? stats[0] : null,
    activeDays: stats ? stats[1] : null,
    language: stats && stats[2] !== 0 ? languageName(stats[2]) : null,
    firstDay: dayToIso(firstDay),
    hottestMonth,
    longestStreak,
  }
}

export function topProject(p: Payload, gh: GitHubSnapshot | null): Section<TopProjectVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  const top = git[GitKey.topRepos][0]
  const commits = git[GitKey.commits]
  if (!top || commits < THRESHOLDS.minCommitsPersona) return missing('too-little-data')
  const names = repoNames(p, gh)
  const name = names.get(top[0]) ?? UNNAMED
  const alt = name.isPrivate ? publicTop(p, gh, names)[0] : undefined
  return ok({
    ...topProjectOf(top, git[GitKey.topRepoStats]?.[0], name, commits),
    publicAlt: alt
      ? topProjectOf(alt.row, alt.stats, { name: alt.name, isPrivate: false }, commits)
      : null,
  })
}

// ---------------------------------------------------------------- 1.6

function journeyOf(row: RepoJourney, name: RepoName): RepoJourneyVM {
  const [, firstDay, hottestMonth, longestStreak, streakStart, commits] = row
  return {
    ...name,
    firstDay: dayToIso(firstDay),
    hottestMonth,
    longestStreak,
    streak: dayRange(streakStart, streakStart + Math.max(1, longestStreak) - 1),
    commits,
  }
}

export function answerJourneys(p: Payload, gh: GitHubSnapshot | null): Section<AnswerJourneysVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  const top = git[GitKey.topRepos]
  if (top.length < 1) return missing('too-little-data')
  const names = repoNames(p, gh)
  const repos = top.map((row) => journeyOf(row, names.get(row[0]) ?? UNNAMED))
  const alts = repos.some((r) => r.isPrivate)
    ? publicTop(p, gh, names)
        .slice(0, 3)
        .map((a) => journeyOf(a.row, { name: a.name, isPrivate: false }))
    : []
  return ok({ repos, publicRepos: alts.length ? alts : null })
}

// ---------------------------------------------------------------- 1.7

const commandVM = (ref: number | string, count: number): CommandVM =>
  typeof ref === 'number'
    ? { name: commandName(ref) ?? `#${ref}`, count, id: commandName(ref) === null ? null : ref }
    : { name: ref, count, id: null }

export function commandPlaylist(p: Payload, seed: number): Section<CommandPlaylistVM> {
  const shell: ShellModule | undefined = p[3]
  if (!shell) return missing('module-off')
  const top = shell[ShellKey.top].slice(0, 10).map(([ref, count]) => commandVM(ref, count))
  if (shell[ShellKey.distinct] < THRESHOLDS.minDistinctCommands || top.length < 4)
    return missing('too-little-data')
  const others = seededShuffle(top.slice(1), seed).slice(0, 3)
  const guessOptions = seededShuffle([top[0]!, ...others], seed ^ 0x9e3779b9)
  const typo = shell[ShellKey.typos][0]
  const topTypo =
    typo && typo[2] >= THRESHOLDS.minTypoCount
      ? { typed: typo[0], intended: commandName(typo[1]) ?? `#${typo[1]}`, count: typo[2] }
      : null
  return ok({
    top,
    guessOptions,
    topTypo,
    typoTotal: shell[ShellKey.typoTotal],
    caveats: { untimed: !shell[ShellKey.timed], truncated: shell[ShellKey.truncated] },
  })
}

// ---------------------------------------------------------------- 1.8

/**
 * Fallback external repo list from `publicRepos` when the snapshot predates `external*Repos`.
 * Public repos only, like `external*Repos`: a private repo is not open source, and its name would
 * reach story 1.8's share frame and card A.
 */
function fallbackExternalRepos(gh: GitHubSnapshot): ExternalRepo[] {
  const ownerPrefix = `${gh.login.toLowerCase()}/`
  return gh.publicRepos
    .filter(
      (r) =>
        r.nameWithOwner &&
        r.isPrivate !== true &&
        !r.nameWithOwner.toLowerCase().startsWith(ownerPrefix),
    )
    .map((r) => ({ nameWithOwner: r.nameWithOwner, stars: 0, prs: 0 }))
}

export function openSource(gh: GitHubSnapshot | null): Section<OpenSourceVM> {
  if (!gh) return missing('no-github')
  const mergedExternalPrs = Math.max(0, gh.mergedExternalPullRequests)
  const externalPrs = Math.max(0, gh.externalPullRequests)
  const reviews = Math.max(0, gh.reviews)
  const issues = Math.max(0, gh.issues ?? 0)
  const ownPublicRepos = Math.max(0, gh.ownPublicRepos ?? 0)
  const ownPublicStars = Math.max(0, gh.ownPublicStars ?? 0)

  let tier: OpenSourceTier
  if (mergedExternalPrs > 0) {
    tier = 'merged-pr'
  } else if (externalPrs + reviews + issues > 0) {
    tier = 'community'
  } else if (ownPublicRepos > 0) {
    tier = 'publisher'
  } else {
    return missing('too-little-data')
  }

  const rawRepos =
    tier === 'merged-pr'
      ? ((gh.externalMergedRepos?.length ? gh.externalMergedRepos : null) ??
        (gh.externalOpenedRepos?.length ? gh.externalOpenedRepos : null) ??
        fallbackExternalRepos(gh))
      : tier === 'community'
        ? ((gh.externalOpenedRepos?.length ? gh.externalOpenedRepos : null) ??
          fallbackExternalRepos(gh))
        : []

  const dedup = new Map<string, ExternalRepo>()
  for (const r of rawRepos) {
    if (!r.nameWithOwner) continue
    const prev = dedup.get(r.nameWithOwner)
    if (!prev || r.stars > prev.stars || (r.stars === prev.stars && r.prs > prev.prs)) {
      dedup.set(r.nameWithOwner, r)
    }
  }
  const sorted = [...dedup.values()].sort(
    (a, b) => b.stars - a.stars || b.prs - a.prs || a.nameWithOwner.localeCompare(b.nameWithOwner),
  )

  return ok({
    tier,
    mergedExternalPrs,
    externalPrs,
    reviews,
    issues,
    externalRepos: sorted.slice(0, 5),
    externalRepoCount: sorted.length,
    ownPublicRepos,
    ownPublicStars,
  })
}

// ---------------------------------------------------------------- 1.9

export function timeMachine(gh: GitHubSnapshot | null): Section<TimeMachineVM> {
  if (!gh) return missing('no-github')
  const y = gh.firstRepoYear
  if (y === null || y >= YEAR) return missing('too-little-data')
  const privateNames = privateRepoNames(gh)
  return ok({
    firstRepoYear: y,
    yearsCoding: YEAR - y + 1,
    byYear: [...gh.contributionsByYear].sort((a, b) => a.year - b.year),
    topRepos: (gh.yearTopRepos ?? [])
      .filter((r) => r.commits > 0)
      .sort((a, b) => a.year - b.year)
      .map((r) => ({
        year: r.year,
        name: r.nameWithOwner,
        commits: r.commits,
        isPrivate: r.isPrivate === true || privateNames.has(r.nameWithOwner),
        publicAlt: r.publicAlt
          ? { name: r.publicAlt.nameWithOwner, commits: r.publicAlt.commits }
          : null,
      })),
  })
}
