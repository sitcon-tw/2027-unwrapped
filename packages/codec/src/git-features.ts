// Git feature extraction, shared by the collector (local `git log`) and the web app (commits
// read from GitHub after OAuth): deduplicated commits in -> git payload map out. Pure and
// platform-neutral.

import {
  GitKey,
  GitReposKey,
  GitSessionKey,
  type GitModule,
  type RepoJourney,
  type RepoStats,
  type Stamp,
} from './schema'

// ---------------------------------------------------------------- local time

export interface LocalTime {
  year: number
  /** 1..12 */
  month: number
  /** 1..31 */
  date: number
  /** 0..23 */
  hour: number
  minute: number
  /** 0 = Monday .. 6 = Sunday */
  weekday: number
  /** Days since 1970-01-01 of the local calendar date. */
  day: number
}

export function localTime(epoch: number, offset: number): LocalTime {
  const shifted = epoch + offset * 60
  const d = new Date(shifted * 1000)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    date: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: (d.getUTCDay() + 6) % 7,
    day: Math.floor(shifted / 86400),
  }
}

/** ISO week number (1..53) of a local calendar day. */
export function isoWeek(day: number): { year: number; week: number } {
  const d = new Date(day * 86400000)
  const weekday = (d.getUTCDay() + 6) % 7
  const thursday = new Date(d.getTime() + (3 - weekday) * 86400000)
  const year = thursday.getUTCFullYear()
  const jan1 = Date.UTC(year, 0, 1)
  return { year, week: Math.floor((thursday.getTime() - jan1) / 86400000 / 7) + 1 }
}

/** Index 0..52 into the weekly array for a day of `year`. Days in a neighbouring ISO year clamp. */
export function weekIndex(day: number, year: number): number {
  const w = isoWeek(day)
  if (w.year < year) return 0
  if (w.year > year) return 52
  return Math.min(w.week, 53) - 1
}

// ---------------------------------------------------------------- features

export interface Commit {
  hash: string
  at: number
  offset: number
  /** Index into the repo list. */
  repo: number
  langs: Map<number, [number, number]>
  added: number
  deleted: number
  fix: boolean
  revert: boolean
}

export interface RepoInfo {
  hash: number
  /** Root commit author time, if known. */
  rootAt: number | undefined
}

const SESSION_GAP = 2 * 3600
const BURST_WINDOW = 30 * 60
const BURST_COMMITS = 5
const REVIVAL_GAP = 90 * 86400

export const permille = (part: number, whole: number): number =>
  whole <= 0 ? 0 : Math.min(1000, Math.round((part * 1000) / whole))

function byTime(a: Commit, b: Commit): number {
  return a.at - b.at || (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0)
}

/** Sort `[key, count]` descending by count, ties by key ascending. */
export function descending<K extends number>(m: Map<K, number>): [K, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])
}

function stamp(c: Commit): Stamp {
  return [c.at, c.offset]
}

interface Session {
  commits: Commit[]
  start: LocalTime
  end: LocalTime
  minutes: number
}

function sessions(sorted: Commit[]): Session[] {
  const out: Session[] = []
  let cur: Commit[] = []
  for (const c of sorted) {
    const last = cur[cur.length - 1]
    if (last && c.at - last.at > SESSION_GAP) {
      out.push(makeSession(cur))
      cur = []
    }
    cur.push(c)
  }
  if (cur.length) out.push(makeSession(cur))
  return out
}

function makeSession(commits: Commit[]): Session {
  const first = commits[0]!
  const last = commits[commits.length - 1]!
  return {
    commits,
    start: localTime(first.at, first.offset),
    end: localTime(last.at, last.offset),
    minutes: Math.round((last.at - first.at) / 60),
  }
}

function isBurst(s: Session): boolean {
  const c = s.commits
  for (let i = 0, j = 0; j < c.length; j++) {
    while (c[j]!.at - c[i]!.at > BURST_WINDOW) i++
    if (j - i + 1 >= BURST_COMMITS) return true
  }
  return false
}

/** Longest run of consecutive days (earliest on ties): [length, startDay]. */
export function longestStreak(days: Iterable<number>): [number, number] {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  let best: [number, number] = [0, 0]
  let runStart = 0
  let runLen = 0
  let prev = Number.NaN
  for (const d of sorted) {
    if (d === prev + 1) runLen++
    else {
      runStart = d
      runLen = 1
    }
    if (runLen > best[0]) best = [runLen, runStart]
    prev = d
  }
  return best
}

/**
 * Compute the git module. `commits` must already be deduplicated by hash and filtered to the
 * year; returns null when there is nothing.
 */
export function gitFeatures(commits: Commit[], repos: RepoInfo[], year: number): GitModule | null {
  if (commits.length === 0) return null
  const sorted = [...commits].sort(byTime)
  const local = new Map<Commit, LocalTime>(sorted.map((c) => [c, localTime(c.at, c.offset)]))
  const lt = (c: Commit) => local.get(c)!

  const hourWeek = new Array<number>(168).fill(0)
  const halfHours = new Array<number>(48).fill(0)
  const weekly = new Array<number>(53).fill(0)
  const days = new Set<number>()
  const tz = new Map<number, number>()
  const langLines = new Map<number, number>()
  const monthLines = new Array<number>(12).fill(0)
  let added = 0
  let deleted = 0
  let lateNight = 0
  let weekend = 0
  let fixes = 0
  let reverts = 0
  let tzChanges = 0
  let prevOffset: number | undefined

  for (const c of sorted) {
    const t = lt(c)
    hourWeek[t.weekday * 24 + t.hour]!++
    halfHours[t.hour * 2 + (t.minute >= 30 ? 1 : 0)]!++
    weekly[weekIndex(t.day, year)]!++
    days.add(t.day)
    tz.set(c.offset, (tz.get(c.offset) ?? 0) + 1)
    if (prevOffset !== undefined && prevOffset !== c.offset) tzChanges++
    prevOffset = c.offset
    added += c.added
    deleted += c.deleted
    monthLines[t.month - 1]! += c.added + c.deleted
    for (const [lang, [a, d]] of c.langs) langLines.set(lang, (langLines.get(lang) ?? 0) + a + d)
    if (t.hour < 6) lateNight++
    if (t.weekday >= 5) weekend++
    if (c.fix) fixes++
    if (c.revert) reverts++
  }

  // Languages: shares of changed lines; known languages only in the top list.
  const totalLines = [...langLines.values()].reduce((s, v) => s + v, 0)
  const languages = descending(langLines)
    .filter(([id, n]) => id !== 0 && n > 0)
    .slice(0, 12)
    .map(([id, n]) => [id, Math.floor((n * 1000) / totalLines)] as const)
    .filter(([, share]) => share > 0)
  const languageCount = [...langLines.entries()].filter(
    ([id, n]) => id !== 0 && totalLines > 0 && n * 100 >= totalLines,
  ).length
  let entropy = 0
  for (const n of langLines.values()) {
    if (n <= 0) continue
    const p = n / totalLines
    entropy -= p * Math.log2(p)
  }

  // Burstiness of inter-commit gaps.
  const gaps: number[] = []
  for (let i = 1; i < sorted.length; i++) gaps.push(sorted[i]!.at - sorted[i - 1]!.at)
  let burstiness = 0
  if (gaps.length >= 2) {
    const mu = gaps.reduce((s, g) => s + g, 0) / gaps.length
    const sigma = Math.sqrt(gaps.reduce((s, g) => s + (g - mu) ** 2, 0) / gaps.length)
    if (sigma + mu > 0) burstiness = Math.round(((sigma - mu) / (sigma + mu)) * 1000)
  }

  // Sessions.
  const ss = sessions(sorted)
  let bursts = 0
  let crossMidnight = 0
  let crossDayBursts = 0
  let longest = 0
  let longestDaytime = 0
  for (const s of ss) {
    const burst = isBurst(s)
    const cross = s.start.day !== s.end.day
    if (burst) bursts++
    if (cross) crossMidnight++
    if (burst && cross) crossDayBursts++
    longest = Math.max(longest, s.minutes)
    if (s.start.weekday < 5 && s.start.hour >= 8 && s.start.hour < 18) {
      longestDaytime = Math.max(longestDaytime, s.minutes)
    }
  }

  // Repos.
  const perRepo = new Map<number, Commit[]>()
  for (const c of sorted) {
    const list = perRepo.get(c.repo)
    if (list) list.push(c)
    else perRepo.set(c.repo, [c])
  }
  const repoCounts = new Map<number, number>([...perRepo].map(([r, l]) => [r, l.length]))
  const ranked = descending(repoCounts)
  let rootsInYear = 0
  for (const r of perRepo.keys()) {
    const at = repos[r]?.rootAt
    if (at !== undefined) {
      const first = perRepo.get(r)![0]!
      if (localTime(at, first.offset).year === year) rootsInYear++
    }
  }
  let revivals = 0
  for (const list of perRepo.values()) {
    for (let i = 1; i < list.length; i++)
      if (list[i]!.at - list[i - 1]!.at >= REVIVAL_GAP) revivals++
  }
  const top2 = ranked.slice(0, 2).map(([r]) => r)
  let triangleWeeks = 0
  let switches = 0
  const activeWeeks = weekly.filter((n) => n > 0).length
  if (top2.length === 2) {
    const [a, b] = top2 as [number, number]
    const weekA = new Array<number>(53).fill(0)
    const weekB = new Array<number>(53).fill(0)
    let prev: number | undefined
    for (const c of sorted) {
      const w = weekIndex(lt(c).day, year)
      if (c.repo === a) weekA[w]!++
      if (c.repo === b) weekB[w]!++
      if (c.repo === a || c.repo === b) {
        if (prev !== undefined && prev !== c.repo) switches++
        prev = c.repo
      }
    }
    for (let w = 0; w < 53; w++) {
      const total = weekly[w]!
      if (total > 0 && weekA[w]! > 0 && weekB[w]! > 0 && (weekA[w]! + weekB[w]!) * 10 >= total * 8)
        triangleWeeks++
    }
  }

  const topRepos: RepoJourney[] = ranked.slice(0, 3).map(([r, n]) => {
    const list = perRepo.get(r)!
    const months = new Map<number, number>()
    for (const c of list) {
      const m = lt(c).month
      months.set(m, (months.get(m) ?? 0) + 1)
    }
    const hottest = descending(months)[0]![0]
    const [streak, streakStart] = longestStreak(list.map((c) => lt(c).day))
    return [repos[r]?.hash ?? 0, lt(list[0]!).day, hottest, streak, streakStart, n] as const
  })
  const topRepoStats: RepoStats[] = ranked.slice(0, 3).map(([r]) => {
    const list = perRepo.get(r)!
    const langs = new Map<number, number>()
    let lines = 0
    for (const c of list) {
      lines += c.added + c.deleted
      for (const [lang, [a, d]] of c.langs)
        if (lang !== 0) langs.set(lang, (langs.get(lang) ?? 0) + a + d)
    }
    const main = descending(langs).find(([, n]) => n > 0)?.[0] ?? 0
    return [lines, new Set(list.map((c) => lt(c).day)).size, main] as const
  })

  return {
    [GitKey.commits]: sorted.length,
    [GitKey.activeDays]: days.size,
    [GitKey.linesAdded]: added,
    [GitKey.linesDeleted]: deleted,
    [GitKey.hourWeek]: hourWeek,
    [GitKey.firstCommit]: stamp(sorted[0]!),
    [GitKey.commit42]: sorted.length >= 42 ? stamp(sorted[41]!) : null,
    [GitKey.languages]: languages,
    [GitKey.languageCount]: languageCount,
    [GitKey.languageEntropy]: Math.round(entropy * 1000),
    [GitKey.lateNight]: permille(lateNight, sorted.length),
    [GitKey.burstiness]: burstiness,
    [GitKey.fixes]: fixes,
    [GitKey.reverts]: reverts,
    [GitKey.tzOffsets]: descending(tz).slice(0, 8),
    [GitKey.sessions]: {
      [GitSessionKey.bursts]: bursts,
      [GitSessionKey.crossMidnight]: crossMidnight,
      [GitSessionKey.longestMinutes]: longest,
      [GitSessionKey.weekend]: permille(weekend, sorted.length),
      [GitSessionKey.count]: ss.length,
      [GitSessionKey.crossDayBursts]: crossDayBursts,
      [GitSessionKey.longestDaytimeMinutes]: longestDaytime,
    },
    [GitKey.weekly]: weekly,
    [GitKey.repos]: {
      [GitReposKey.active]: perRepo.size,
      [GitReposKey.created]: rootsInYear,
      [GitReposKey.revived]: revivals,
      [GitReposKey.alternation]: permille(triangleWeeks, activeWeeks),
      [GitReposKey.switches]: switches,
    },
    [GitKey.topRepos]: topRepos,
    [GitKey.tzChanges]: tzChanges,
    [GitKey.halfHours]: halfHours,
    [GitKey.monthLines]: monthLines,
    [GitKey.topRepoStats]: topRepoStats,
  }
}
