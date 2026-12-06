import { act1Copy } from '@unwrapped/content/copy/act1'
import type { ExternalRepo, OpenSourceVM, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'

/** Story 1.8 timestamps in ms. */
export const T18 = {
  label: 120,
  hero: 360,
  sub: 1200,
  repos: 1800,
  stats: 2800,
  clue: 3600,
} as const

export const STAR_MILESTONE_MIN = 1000
export const MAX_DISPLAY_REPOS = 3

export function openSourceValue(vm: ViewModel): OpenSourceVM | null {
  const section = vm['open-source']
  return section.ok ? section.value : null
}

/** Compact star count, e.g. 950 -> "950", 12400 -> "12.4k". */
export function formatStars(stars: number): string {
  if (stars >= 1000) {
    return `${(stars / 1000).toFixed(1).replace(/\.0$/, '')}k`
  }
  return formatNumber(stars)
}

export function heroCount(o: OpenSourceVM): number {
  switch (o.tier) {
    case 'merged-pr':
      return o.mergedExternalPrs
    case 'community':
      return o.externalPrs + o.reviews + o.issues
    case 'publisher':
      return o.ownPublicRepos
  }
}

export function labelText(o: OpenSourceVM): string {
  switch (o.tier) {
    case 'merged-pr':
      return act1Copy.ossMergedLabel.text
    case 'community':
      return act1Copy.ossCommunityLabel.text
    case 'publisher':
      return act1Copy.ossPublisherLabel.text
  }
}

export function unitText(o: OpenSourceVM): string {
  switch (o.tier) {
    case 'merged-pr':
      return act1Copy.ossMergedUnit.text
    case 'community':
      return act1Copy.ossCommunityUnit.text
    case 'publisher':
      return act1Copy.ossPublisherUnit.text
  }
}

export function subText(o: OpenSourceVM): string | null {
  if (o.tier === 'merged-pr') {
    if (o.externalRepoCount === 1 && o.externalRepos[0]) {
      return fill(act1Copy.ossMergedSingleRepo.text, { repo: o.externalRepos[0].nameWithOwner })
    }
    if (o.externalRepoCount > 1) {
      return fill(act1Copy.ossMergedRepos.text, { count: formatNumber(o.externalRepoCount) })
    }
    return null
  }
  if (o.tier === 'publisher' && o.ownPublicStars > 0) {
    return fill(act1Copy.ossPublisherStars.text, { stars: formatStars(o.ownPublicStars) })
  }
  return null
}

export interface RepoBadgeRow {
  nameWithOwner: string
  starsLabel: string | null
  prsLabel: string | null
}

export function repoRows(o: OpenSourceVM): RepoBadgeRow[] {
  return o.externalRepos.slice(0, MAX_DISPLAY_REPOS).map((r: ExternalRepo) => ({
    nameWithOwner: r.nameWithOwner,
    starsLabel: r.stars > 0 ? `★ ${formatStars(r.stars)}` : null,
    prsLabel: r.prs > 1 ? `×${r.prs}` : null,
  }))
}

export function secondaryStats(o: OpenSourceVM): string[] {
  const out: string[] = []
  if (o.tier === 'community' && o.externalPrs > 0) {
    out.push(fill(act1Copy.ossStatPrs.text, { count: formatNumber(o.externalPrs) }))
  }
  if (o.reviews > 0) {
    out.push(fill(act1Copy.ossStatReviews.text, { count: formatNumber(o.reviews) }))
  }
  if (o.issues > 0) {
    out.push(fill(act1Copy.ossStatIssues.text, { count: formatNumber(o.issues) }))
  }
  return out
}

export function clueText(o: OpenSourceVM): string | null {
  if (o.tier === 'merged-pr') {
    const top = o.externalRepos[0]
    if (top && top.stars >= STAR_MILESTONE_MIN) {
      return fill(act1Copy.ossStarMilestone.text, {
        repo: top.nameWithOwner,
        stars: formatStars(top.stars),
      })
    }
    return null
  }
  if (o.tier === 'community') return act1Copy.ossCommunityNote.text
  return act1Copy.ossPublisherNote.text
}

export function openSourceAnnounce(vm: ViewModel): string {
  const o = openSourceValue(vm)
  if (!o) return ''
  if (o.tier === 'merged-pr') {
    const repos =
      o.externalRepos.length > 0
        ? o.externalRepos
            .slice(0, MAX_DISPLAY_REPOS)
            .map((r) => r.nameWithOwner)
            .join(act1Copy.langJoin.text)
        : fill(act1Copy.ossAnnounceRepoCount.text, { count: formatNumber(o.externalRepoCount) })
    return fill(act1Copy.ossAnnounceMerged.text, {
      count: formatNumber(o.mergedExternalPrs),
      repos,
    })
  }
  if (o.tier === 'community') {
    return fill(act1Copy.ossAnnounceCommunity.text, { count: formatNumber(heroCount(o)) })
  }
  return fill(act1Copy.ossAnnouncePublisher.text, { count: formatNumber(o.ownPublicRepos) })
}
