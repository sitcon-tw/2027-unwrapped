// Read one repo's commits with a single `git log` call (PLAN-impl 2.2). The subject is read only
// to count whitelisted words and is dropped right after; file paths only feed the language
// table and the skip rules.

import { languageOf } from '../dicts'
import { isoOffset } from '../time'
import { git } from './exec'

export interface RawCommit {
  hash: string
  /** Author time, epoch seconds. */
  at: number
  /** Author UTC offset, minutes. */
  offset: number
  /** Lines added/deleted per language id, after the skip rules. */
  langs: Map<number, [number, number]>
  added: number
  deleted: number
  /** Subject words, already matched: did it hit fix / revert. */
  fix: boolean
  revert: boolean
}

/** Single-file numstat above this many changed lines is skipped. */
export const HUGE_FILE_LINES = 5000

const LOCK_FILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'cargo.lock',
  'gemfile.lock',
  'poetry.lock',
  'pipfile.lock',
  'composer.lock',
  'go.sum',
  'flake.lock',
  'uv.lock',
  'pdm.lock',
  'mix.lock',
  'pubspec.lock',
  'podfile.lock',
  'packages.lock.json',
  'deno.lock',
  'gradle.lockfile',
])

const VENDORED_DIR =
  /(^|\/)(node_modules|vendor|vendored|third_party|third-party|thirdparty|bower_components|\.yarn|Pods|jspm_packages|site-packages|__generated__)\//
const MINIFIED = /\.min\.(js|css)$|\.(map)$/

/** True when a numstat path should not count (lock file, vendored or minified). */
export function skippedPath(path: string): boolean {
  const base = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  if (LOCK_FILES.has(base) || base.endsWith('.lock')) return true
  if (VENDORED_DIR.test(path)) return true
  return MINIFIED.test(base)
}

/** Escape an email for git's default (POSIX basic) regex in --author. */
export function escapeBre(s: string): string {
  return s.replace(/[.[\]*^$\\]/g, '\\$&')
}

export interface WordMatcher {
  fix(subject: string): boolean
  revert(subject: string): boolean
}

/**
 * git log for the user's commits around the year. The year filter itself happens later on each
 * commit's own local date, so the git-side window is padded by two days.
 */
export async function readCommits(
  repo: string,
  emails: readonly string[],
  year: number,
  words: WordMatcher,
): Promise<RawCommit[] | undefined> {
  if (emails.length === 0) return []
  const args = [
    '-c',
    'core.quotepath=off',
    'log',
    '--all',
    '--no-merges',
    '--use-mailmap',
    '--regexp-ignore-case',
    ...emails.map((e) => `--author=${escapeBre(e)}`),
    `--since=${year - 1}-12-30T00:00:00Z`,
    `--until=${year + 1}-01-02T00:00:00Z`,
    '--numstat',
    '--no-renames',
    '--format=%x1e%H%x1f%aI%x1f%ct%x1f%aE%x1f%s',
  ]
  const out = await git(args, repo)
  if (out === undefined) return undefined
  const wanted = new Set(emails)
  const commits: RawCommit[] = []
  for (const chunk of out.split('\x1e')) {
    if (!chunk) continue
    const nl = chunk.indexOf('\n')
    const header = nl === -1 ? chunk : chunk.slice(0, nl)
    const [hash, aI, , aE, subject = ''] = header.split('\x1f')
    if (!hash || !aI || !aE) continue
    // --author is a substring regex over "Name <email>"; keep exact email matches only.
    if (!wanted.has(aE.toLowerCase())) continue
    const ms = Date.parse(aI)
    const offset = isoOffset(aI)
    if (Number.isNaN(ms) || offset === undefined) continue
    const c: RawCommit = {
      hash,
      at: Math.floor(ms / 1000),
      offset,
      langs: new Map(),
      added: 0,
      deleted: 0,
      fix: words.fix(subject),
      revert: words.revert(subject),
    }
    if (nl !== -1) {
      for (const line of chunk.slice(nl + 1).split('\n')) {
        if (!line) continue
        const [a, d, path] = line.split('\t')
        if (a === undefined || d === undefined || path === undefined) continue
        if (a === '-' || d === '-') continue // binary
        const add = Number(a)
        const del = Number(d)
        if (!Number.isFinite(add) || !Number.isFinite(del)) continue
        if (add + del > HUGE_FILE_LINES) continue
        if (skippedPath(path)) continue
        c.added += add
        c.deleted += del
        const lang = languageOf(path)
        const cur = c.langs.get(lang)
        if (cur) {
          cur[0] += add
          cur[1] += del
        } else c.langs.set(lang, [add, del])
      }
    }
    commits.push(c)
  }
  return commits
}

/** Earliest root commit (hash and author time) of a repo. */
export async function rootCommit(repo: string): Promise<{ hash: string; at: number } | undefined> {
  const out = await git(['log', '--all', '--max-parents=0', '--format=%H%x1f%at'], repo)
  if (!out) return undefined
  let best: { hash: string; at: number } | undefined
  for (const line of out.trim().split('\n')) {
    const [hash, at] = line.split('\x1f')
    if (!hash || !at) continue
    const t = Number(at)
    if (!best || t < best.at || (t === best.at && hash < best.hash)) best = { hash, at: t }
  }
  return best
}

/** "owner/name" for a github.com remote (origin first), else undefined. */
export async function githubIdentity(repo: string): Promise<string | undefined> {
  const out = await git(['remote', '-v'], repo)
  if (!out) return undefined
  const urls = out
    .trim()
    .split('\n')
    .map((l) => l.split(/\s+/))
    .filter((p) => p.length >= 2)
    .sort((a, b) => (a[0] === 'origin' ? -1 : 0) - (b[0] === 'origin' ? -1 : 0))
    .map((p) => p[1] ?? '')
  for (const url of urls) {
    const m = /github\.com[:/]+([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url)
    if (m?.[1] && m[2]) return `${m[1]}/${m[2]}`.toLowerCase()
  }
  return undefined
}
