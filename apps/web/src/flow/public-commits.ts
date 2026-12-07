// The public path of F2: a typed login's commits in public repos, read for the person by the
// SITCON backend (GET /v1/github/users/{login}/commits, with the server's scope-less token) and
// turned into the git module here, by the same code as the OAuth path (gitFromCommits).

import type { GitHubGit } from '@unwrapped/model'
import { UNWRAPPED_YEAR } from '@unwrapped/model'

import { gitFromCommits, type CommitNode, type RepoMeta } from '@/auth/commits'

export type PublicCommits =
  | { kind: 'ok'; git: GitHubGit | null; repos: number; commits: number }
  | { kind: 'unavailable' }

const TIMEOUT_MS = 40_000

/** Read and convert; never throws except to hand an abort back to the caller. */
export async function loadPublicCommits(
  base: string,
  login: string,
  signal?: AbortSignal,
): Promise<PublicCommits> {
  const url = `${base}/v1/github/users/${encodeURIComponent(login)}/commits?year=${UNWRAPPED_YEAR}`
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  let body: unknown
  try {
    const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    if (!res.ok) return { kind: 'unavailable' }
    body = await res.json()
  } catch (cause) {
    if (signal?.aborted) throw cause
    return { kind: 'unavailable' }
  }
  const b = body as { repos?: unknown; commits?: unknown }
  if (!Array.isArray(b.repos) || !Array.isArray(b.commits)) return { kind: 'unavailable' }
  const repos = (b.repos as RepoMeta[]).filter((r) => r && !r.isPrivate)
  const commits = (b.commits as CommitNode[][]).slice(0, repos.length)
  const git = gitFromCommits(repos, commits, UNWRAPPED_YEAR)
  return {
    kind: 'ok',
    git,
    repos: repos.length,
    commits: commits.reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0),
  }
}
