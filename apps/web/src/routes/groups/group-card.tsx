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

/** The template's data from the aggregate: types most members first, at most 16. */
export function groupCardData(g: GroupAggregate): CardGroupData {
  const personas = [...g.personas].sort((a, b) => b.count - a.count).slice(0, 16)
  const top = [...g.question_types].sort((a, b) => b.count - a.count)[0]
  return {
    name: g.name,
    members: g.members,
    types: personas.map((p) => p.persona),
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
