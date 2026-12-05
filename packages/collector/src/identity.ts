// Which commits are yours. The web no longer asks for an email: the collector works it out on
// this machine from the git config it can see, plus the GitHub login the prompt carries.
// None of it ever leaves the machine: it only filters `git log`, and the payload holds counts.

import { escapeBre } from './git/log'
import { git } from './git/exec'

/** GitHub's login rule: 1–39 letters, digits or single inner hyphens. */
export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/

export function isGithubLogin(value: string): boolean {
  return GITHUB_LOGIN.test(value)
}

const NOREPLY_DOMAIN = 'users.noreply.github.com'

/** Decides whether a commit author email is the user's. */
export interface AuthorMatcher {
  /** `--author=` arguments for git log: a cheap pre-filter, matched as case-insensitive substrings. */
  readonly gitArgs: readonly string[]
  /** The exact decision on a commit's author email. */
  matches(email: string): boolean
  /** True when nothing could identify the user (git log is then skipped). */
  readonly empty: boolean
}

/**
 * Exact addresses (lower-cased) plus, with a login, both GitHub noreply forms:
 * `<login>@users.noreply.github.com` and `<digits>+<login>@users.noreply.github.com`.
 */
export function authorMatcher(emails: Iterable<string>, github: string | null): AuthorMatcher {
  const exact = new Set<string>()
  for (const e of emails) {
    const v = e.trim().toLowerCase()
    if (v) exact.add(v)
  }
  const login = github !== null && isGithubLogin(github) ? github.toLowerCase() : null
  const noreply = login ? `${login}@${NOREPLY_DOMAIN}` : null
  const gitArgs = [...exact].map((e) => `--author=${escapeBre(e)}`)
  // A substring pattern, so it also finds the `<digits>+` form; matches() then checks exactly.
  if (noreply) gitArgs.push(`--author=${escapeBre(noreply)}`)
  return {
    gitArgs,
    empty: gitArgs.length === 0,
    matches(email) {
      const v = email.toLowerCase()
      if (exact.has(v)) return true
      if (!noreply) return false
      if (v === noreply) return true
      const plus = v.indexOf('+')
      return plus > 0 && /^\d+$/.test(v.slice(0, plus)) && v.slice(plus + 1) === noreply
    },
  }
}

/**
 * The environment git reads its global config from: the collected home (a fixture in tests),
 * and the XDG / GIT_CONFIG_GLOBAL overrides only when the collected environment sets them.
 */
export function configEnv(
  home: string,
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string | undefined> {
  return {
    HOME: home,
    XDG_CONFIG_HOME: env.XDG_CONFIG_HOME,
    GIT_CONFIG_GLOBAL: env.GIT_CONFIG_GLOBAL,
  }
}

async function configEmail(
  args: readonly string[],
  cwd: string,
  env: Record<string, string | undefined>,
): Promise<string | null> {
  const out = await git(['config', ...args, '--get', 'user.email'], cwd, undefined, env)
  const v = out?.trim().toLowerCase()
  return v && /^[^\s@]+@[^\s@]+$/.test(v) ? v : null
}

export interface IdentityInput {
  home: string
  env: Readonly<Record<string, string | undefined>>
  /** Validated GitHub login from `--github`, or null. */
  github: string | null
  /** `--emails` extras. */
  extras: readonly string[]
  /** Top-level directories of the discovered repos. */
  repos: readonly string[]
}

/**
 * The union of `git config --global user.email`, each repo's effective `user.email` (which
 * resolves `includeIf`), the `--emails` extras and, with a login, the GitHub noreply forms.
 */
export async function resolveAuthor(input: IdentityInput): Promise<AuthorMatcher> {
  const env = configEnv(input.home, input.env)
  const emails = new Set<string>(input.extras.map((e) => e.trim().toLowerCase()).filter(Boolean))
  const global = await configEmail(['--global'], input.home, env)
  if (global) emails.add(global)
  for (const repo of input.repos) {
    const local = await configEmail([], repo, env)
    if (local) emails.add(local)
  }
  return authorMatcher(emails, input.github)
}
