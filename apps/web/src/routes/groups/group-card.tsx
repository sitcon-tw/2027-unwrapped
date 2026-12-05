// K-G 社群卡 (storyboard §K-G): C6a's template filled from GET /v1/groups/{code}, shown as the
// PNG it will download (what you see is the file), with one download button.

import { cardsCopy } from '@unwrapped/content/copy/cards'
import { m } from 'motion/react'
import { useEffect, useState } from 'react'

import { track } from '@/analytics'
import { getCard } from '@/cards/compositor'
import { type CardGroupData, cardGroupTemplate, groupCardSpec } from '@/cards/templates'
import { questionLabel } from '@/flow/data-view'
import { duration, ease, scale, seconds } from '@/styles/motion'
import { Button } from '@/ui'

import type { GroupAggregate } from './groups-api'

/** The API's persona bucket for types held by fewer than 3 members together (D3-10). */
export const OTHER_PERSONA = 'other'
/** codes.json `question` id 0 (OTHER): also holds types shared by fewer than 3 members. */
export const OTHER_QUESTION = 0

/**
 * The template's data from the k-anonymous aggregate (D3-10): types most members first, at most
 * 16, with the merged `other` bucket always last and labelled with codes.json's OTHER label
 * ("其他") instead of the raw key. Every named bucket has at least 3 members and every type in
 * `other` fewer, so a named type is the true leader; code 0 is the top question only when no
 * named type is left.
 */
export function groupCardData(g: GroupAggregate): CardGroupData {
  const named = g.personas
    .filter((p) => p.persona !== OTHER_PERSONA)
    .sort((a, b) => b.count - a.count)
  const merged = g.personas.filter((p) => p.persona === OTHER_PERSONA)
  const personas = [...named.slice(0, merged.length ? 15 : 16), ...merged.slice(0, 1)]
  const byCount = [...g.question_types].sort((a, b) => b.count - a.count)
  const top = byCount.find((q) => q.code !== OTHER_QUESTION) ?? byCount[0]
  return {
    name: g.name,
    members: g.members,
    types: personas.map((p) =>
      p.persona === OTHER_PERSONA ? questionLabel(OTHER_QUESTION) : p.persona,
    ),
    typeCounts: personas.map((p) => p.count),
    commits: g.commits,
    topQuestion: top ? questionLabel(top.code) : null,
  }
}

/** Universe seed from the code: every group gets its own sky, the same one every time. */
export function groupSeed(code: string): number {
  let h = 2166136261
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619)
  return h >>> 0
}

export function GroupCard({ group }: { group: GroupAggregate }) {
  const [src, setSrc] = useState<string | null>(null)
  const data = groupCardData(group)
  const alt = cardsCopy.groupKicker.text.replace('{group}', data.name)

  useEffect(() => {
    let url: string | null = null
    let live = true
    const spec = groupCardSpec(groupCardData(group), { seed: groupSeed(group.code) })
    getCard({ template: cardGroupTemplate, spec, size: '9x16' }).then(
      (blob) => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      },
      () => undefined,
    )
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [group])

  const download = () => {
    if (!src) return
    const a = document.createElement('a')
    a.href = src
    a.download = `sitcon-2027-unwrapped-group-${group.code}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    track({ name: 'card_download', card: 'GROUP' })
  }

  return (
    <div data-group-card={group.code} className="flex flex-col items-center gap-4">
      <div className="aspect-9/16 w-full overflow-hidden rounded-xl bg-navy-deep">
        {src && (
          <m.img
            src={src}
            alt={alt}
            className="size-full object-cover"
            initial={{ opacity: 0, scale: scale.heroFrom }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: seconds(duration.enterHero), ease: [...ease.enter] }}
          />
        )}
      </div>
      <div className="grid w-full">
        <Button variant="accent" size="lg" disabled={!src} onClick={download}>
          {cardsCopy.download.text}
        </Button>
      </div>
    </div>
  )
}
