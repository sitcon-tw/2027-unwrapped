// Act 1 sections (EXPLORE): data-matrix §2 "第一幕".

import {
  AgentKey,
  GitKey,
  GitReposKey,
  GitSessionKey,
  MetaKey,
  ShellKey,
  type AgentModule,
  type GitModule,
  type Payload,
  type ShellModule,
} from '@unwrapped/codec'

import { THRESHOLDS } from './calibration'
import {
  commandName,
  languageName,
  placeRules,
  relationshipRules,
  techCommands,
  techLanguages,
  techWeighting,
} from './data'
import { pick, type Features } from './rules'
import { missing, ok, YEAR } from './section'
import type {
  AnswerJourneysVM,
  CodingPlaceVM,
  CommandPlaylistVM,
  CommandVM,
  FirstAnswerVM,
  GitHubSnapshot,
  PlaceCode,
  RelationshipCode,
  RelationshipVM,
  Section,
  TechAgeVM,
  TimeMachineVM,
  UniverseCompositionVM,
  YearInAnswersVM,
} from './types'
import { cells, dayRange, dayToIso, range, repoHashSync, seededShuffle, sum, toLocal } from './util'

// ---------------------------------------------------------------- 1.1

export function firstAnswer(p: Payload): Section<FirstAnswerVM> {
  const git = p[1]
  const agent = p[2]
  if (!git && !agent) return missing('module-off')
  return ok({
    firstCommit: git ? toLocal(git[GitKey.firstCommit]) : null,
    firstAgentRequest: agent ? toLocal(agent[AgentKey.firstRequest]) : null,
  })
}

// ---------------------------------------------------------------- 1.2

export function yearInAnswers(p: Payload, gh: GitHubSnapshot | null): Section<YearInAnswersVM> {
  const git = p[1]
  const agent = p[2]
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
    })
  }
  return missing('module-off')
}

// ---------------------------------------------------------------- 1.3

export function universeComposition(p: Payload): Section<UniverseCompositionVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  const planets = git[GitKey.languages]
    .filter(([id, share]) => id !== 0 && share > 0)
    .slice(0, THRESHOLDS.maxPlanets)
    .map(([languageId, share]) => ({ languageId, name: languageName(languageId), share }))
  if (planets.length === 0) return missing('too-little-data')
  const languageCount = Math.max(git[GitKey.languageCount], planets.length)
  return ok({
    planets,
    languageCount,
    babelFish: languageCount >= THRESHOLDS.babelFishLanguages,
  })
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
      { name: c1.name, born: c1.year },
      { name: c2.name, born: c2.year },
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

// ---------------------------------------------------------------- 1.6

export function answerJourneys(p: Payload, gh: GitHubSnapshot | null): Section<AnswerJourneysVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  const top = git[GitKey.topRepos]
  if (top.length < 1) return missing('too-little-data')
  const nonce = p[0][MetaKey.nonce]
  const names = new Map<number, string>()
  for (const r of gh?.publicRepos ?? [])
    names.set(repoHashSync(nonce, r.nameWithOwner), r.nameWithOwner)
  return ok({
    repos: top.map(([hash, firstDay, hottestMonth, longestStreak, streakStart, commits]) => ({
      name: names.get(hash) ?? null,
      firstDay: dayToIso(firstDay),
      hottestMonth,
      longestStreak,
      streak: dayRange(streakStart, streakStart + Math.max(1, longestStreak) - 1),
      commits,
    })),
  })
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

const WEEKDAYS = [0, 1, 2, 3, 4]
const WEEKEND = [5, 6]

/** Time-of-week shares that places.json lets the agent histogram blend into. */
function timeShares(hw: readonly number[], total: number, fastFood: number): Features {
  const dorm = cells(hw, WEEKDAYS, [22, 23]) + cells(hw, [1, 2, 3, 4, 5], [0, 1])
  return {
    fastFoodShare: total > 0 ? fastFood / total : 0,
    dormShare: total > 0 ? dorm / total : 0,
    weekdayDaytimeShare: total > 0 ? cells(hw, WEEKDAYS, range(8, 18)) / total : 0,
    cafeShare: total > 0 ? cells(hw, WEEKEND, range(12, 18)) / total : 0,
  }
}

export function placeFeatures(
  git: GitModule,
  agent: AgentModule | undefined,
): {
  features: Features
  gitOnly: Features
} {
  const commits = git[GitKey.commits]
  const half = git[GitKey.halfHours]
  const sessions = git[GitKey.sessions]
  const gitShares = timeShares(
    git[GitKey.hourWeek],
    commits,
    sum(range(2, 10).map((i) => half[i] ?? 0)),
  )
  const base: Features = {
    commits,
    weekendShare: sessions[GitSessionKey.weekend] / 1000,
    burstRate: sessions[GitSessionKey.bursts] / Math.max(1, sessions[GitSessionKey.count]),
    crossDayBursts: sessions[GitSessionKey.crossDayBursts],
    lastMetroShare:
      commits > 0 ? ((half[46] ?? 0) + (half[47] ?? 0) + (half[0] ?? 0)) / commits : 0,
    commitsPerSession: commits / Math.max(1, sessions[GitSessionKey.count]),
    longestDaytimeMinutes: sessions[GitSessionKey.longestDaytimeMinutes],
    tzCount: git[GitKey.tzOffsets].length,
    tzChanges: git[GitKey.tzChanges],
  }
  const gitOnly = { ...base, ...gitShares }
  const blend = placeRules.agentBlend
  if (!agent || agent[AgentKey.messages] < blend.minMessages) return { features: gitOnly, gitOnly }
  const ahw = agent[AgentKey.hourWeek]
  const atotal = sum(ahw)
  const agentShares = timeShares(ahw, atotal, cells(ahw, range(0, 7), [1, 2, 3, 4]))
  const features: Features = { ...gitOnly }
  for (const k of blend.applies)
    features[k] = (1 - blend.weight) * (gitShares[k] ?? 0) + blend.weight * (agentShares[k] ?? 0)
  return { features, gitOnly }
}

export function codingPlace(p: Payload): Section<CodingPlaceVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  if (git[GitKey.commits] < placeRules.minCommits) return missing('weak-signal')
  const { features, gitOnly } = placeFeatures(git, p[2])
  const best = pick(placeRules.types, features, placeRules.minStrength)
  if (!best) return missing('weak-signal')
  const code = best.type.code as PlaceCode
  const pct = (x: number): { pct: number } => ({ pct: Math.round(100 * x) })
  const evidence: CodingPlaceVM['evidence'] = (() => {
    switch (code) {
      case 'FAST_FOOD_3AM':
        return pct(gitOnly.fastFoodShare!)
      case 'LAST_METRO':
        return pct(gitOnly.lastMetroShare!)
      case 'CAFE':
        return pct(gitOnly.cafeShare!)
      case 'HACKATHON_FLOOR':
        return { count: gitOnly.crossDayBursts! }
      case 'AIRPORT_GATE':
        return { count: Math.max(0, gitOnly.tzCount! - 1) }
      case 'LIBRARY_WINDOW':
        return { hours: Math.round(gitOnly.longestDaytimeMinutes! / 60) }
      case 'DORM_BUNK':
      case 'LECTURE_BACKROW':
        return null
    }
  })()
  return ok({ code, strength: best.strength, evidence })
}

// ---------------------------------------------------------------- 1.9

export function timeMachine(gh: GitHubSnapshot | null): Section<TimeMachineVM> {
  if (!gh) return missing('no-github')
  const y = gh.firstRepoYear
  if (y === null || y >= YEAR) return missing('too-little-data')
  return ok({
    firstRepoYear: y,
    yearsCoding: YEAR - y + 1,
    byYear: [...gh.contributionsByYear].sort((a, b) => a.year - b.year),
  })
}
