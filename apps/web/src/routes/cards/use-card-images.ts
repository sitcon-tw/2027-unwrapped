import type { CardSize } from '@unwrapped/model'
import { useEffect, useMemo, useState } from 'react'

import {
  getCard,
  type PregenJob,
  type PreparedShare,
  pregenerate,
  prepareShare,
  releaseShare,
} from '@/cards/compositor'
import type { CardEntry } from '@/cards/templates'

export interface CardImage {
  /** Object URL of the PNG (the preview shows these exact pixels). */
  src: string
  /** Prepared before any click, so share() runs synchronously in the handler. */
  prepared: PreparedShare
}

const key = (id: string, size: CardSize): string => `${id}|${size}`

function job(e: CardEntry, size: CardSize): PregenJob {
  return { template: e.template, spec: e.specs[size], size }
}

/**
 * PNGs for every card in both sizes, generated ahead of time: the current size
 * first, then the other one in idle time. Returns what is ready so far.
 */
export function useCardImages(entries: readonly CardEntry[], size: CardSize) {
  const [images, setImages] = useState<ReadonlyMap<string, CardImage>>(new Map())

  const jobs = useMemo(() => {
    const other: CardSize = size === '9x16' ? '4x5' : '9x16'
    return [size, other].flatMap((s) => entries.map((e) => ({ id: e.id, size: s, job: job(e, s) })))
  }, [entries, size])

  useEffect(() => {
    const ctrl = new AbortController()
    const made: CardImage[] = []
    void (async () => {
      // The visible size, one card after another, in carousel order.
      for (const j of jobs.filter((x) => x.size === size)) {
        const blob = await getCard(j.job).catch(() => null)
        if (ctrl.signal.aborted) return
        if (!blob) continue
        const name = `sitcon-2027-unwrapped-${j.id.toLowerCase()}-${j.size}.png`
        const prepared = prepareShare(blob, name)
        const image: CardImage = { src: prepared.url, prepared }
        made.push(image)
        setImages((prev) => new Map(prev).set(key(j.id, j.size), image))
      }
      // The other size waits in the cache (idle time) for the format switch.
      await pregenerate(
        jobs.filter((x) => x.size !== size).map((x) => x.job),
        { signal: ctrl.signal },
      )
    })()
    return () => {
      ctrl.abort()
      for (const m of made) releaseShare(m.prepared)
      setImages(new Map())
    }
  }, [jobs, size])

  return (id: string): CardImage | undefined => images.get(key(id, size))
}
