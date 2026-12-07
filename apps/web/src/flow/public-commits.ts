// The public path of F2: a typed login's commits in public repos, read for the person by the
// SITCON backend (GET /v1/github/users/{login}/commits, with the server's scope-less token;
// api/public-commits.ts validates the answer) and turned into the git module by the same code as
// the OAuth path (gitFromCommits). Loaded on demand, when the person goes on without signing in.

import type { GitHubGit } from '@unwrapped/model'

import { fetchPublicCommits, gitFromPublicCommits } from '@/api/public-commits'

export type PublicCommits =
  { kind: 'ok'; git: GitHubGit | null; repos: number; commits: number } | { kind: 'unavailable' }

/** Read and convert; never throws except to hand an abort back to the caller. */
export async function loadPublicCommits(
  base: string,
  login: string,
  signal?: AbortSignal,
): Promise<PublicCommits> {
  const result = await fetchPublicCommits(base, login, signal ? { signal } : {})
  if (result.kind !== 'ok') return { kind: 'unavailable' }
  return {
    kind: 'ok',
    git: gitFromPublicCommits(result) ?? null,
    repos: result.repos.length,
    commits: result.commits.reduce((n, list) => n + list.length, 0),
  }
}
