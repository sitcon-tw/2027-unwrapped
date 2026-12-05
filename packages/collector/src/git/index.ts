import { basename } from 'node:path'

import type { GitModule } from '@unwrapped/codec/node'
import { GitKey } from '@unwrapped/codec/node'

import { languageName, SOURCE } from '../dicts'
import {
  RangeTracker,
  type CollectContext,
  type ModuleAdapter,
  type ModuleResult,
} from '../modules/types'
import { resolveAuthor } from '../identity'
import { dayString, localTime } from '../time'
import { discoverRepos } from './discover'
import { gitFeatures, type Commit, type RepoInfo } from './features'
import { githubIdentity, readCommits, rootCommit } from './log'
import { repoHash } from './repo-hash'
import { commitWordMatcher } from './words'

export const gitModule: ModuleAdapter<GitModule> = {
  name: 'git',
  async collect(ctx: CollectContext): Promise<ModuleResult<GitModule>> {
    const repos = await discoverRepos({
      home: ctx.home,
      roots: ctx.roots,
      excludes: ctx.excludes,
      cwds: ctx.agentCwds,
    })
    const author = await resolveAuthor({
      home: ctx.home,
      env: ctx.env,
      github: ctx.github,
      extras: ctx.emails,
      repos: repos.map((r) => r.top),
    })
    const seen = new Set<string>()
    const commits: Commit[] = []
    const infos: RepoInfo[] = []
    let failed = 0
    for (const loc of repos) {
      const raw = await readCommits(loc.top, author, ctx.year, commitWordMatcher)
      if (raw === undefined) {
        failed++
        continue
      }
      const inYear = raw.filter((c) => localTime(c.at, c.offset).year === ctx.year)
      const fresh = inYear.filter((c) => !seen.has(c.hash))
      if (fresh.length === 0) continue
      const index = infos.length
      const root = await rootCommit(loc.top)
      const gh = await githubIdentity(loc.top)
      const identity = gh ?? `local:${root?.hash ?? loc.common}`
      if (gh) ctx.shared.repoNames.add(gh)
      ctx.shared.repoNames.add(basename(loc.top))
      infos.push({ hash: repoHash(ctx.nonce, identity), rootAt: root?.at })
      for (const c of fresh) {
        seen.add(c.hash)
        commits.push({ ...c, repo: index })
      }
    }
    if (failed > 0) ctx.warn('git', `${failed} repo(s) could not be read`)

    const data = gitFeatures(commits, infos, ctx.year)
    const range = new RangeTracker()
    for (const c of commits) range.add(SOURCE.git, localTime(c.at, c.offset).day)
    const preview = data
      ? [
          { label: 'repos', value: `${repos.length} found, ${infos.length} with your commits` },
          { label: 'commits', value: String(data[GitKey.commits]) },
          { label: 'active days', value: String(data[GitKey.activeDays]) },
          { label: 'lines', value: `+${data[GitKey.linesAdded]} -${data[GitKey.linesDeleted]}` },
          {
            label: 'languages',
            value: data[GitKey.languages]
              .slice(0, 3)
              .map(([id, p]) => `${languageName(id)} ${(p / 10).toFixed(1)}%`)
              .join(', '),
          },
          { label: 'first commit', value: dayString(localTime(...data[GitKey.firstCommit]).day) },
        ]
      : [{ label: 'commits', value: `0 (${repos.length} repos searched)` }]
    return { data, dataRange: range.list(), preview }
  },
}
