import { useEffect, useState } from 'react'

import { type IllustrationName, loadIllustrationSvg } from '@/assets/illustrations'

const cache = new Map<IllustrationName, Promise<string>>()

/** An illustration's SVG markup (generated, trusted asset), loaded once per name. */
export function loadIllustration(name: IllustrationName): Promise<string> {
  let pending = cache.get(name)
  if (!pending) {
    pending = loadIllustrationSvg(name).catch((error: unknown) => {
      cache.delete(name)
      throw error
    })
    cache.set(name, pending)
  }
  return pending
}

/**
 * The markup of `name` once loaded (null until then, or with no name).
 * `prepare()` should call `loadIllustration` first so it is usually ready on
 * the first frame. Illustrations are decorative: the SVG is aria-hidden.
 */
export function useIllustrationSvg(name: IllustrationName | null): string | null {
  const [svg, setSvg] = useState<{ name: IllustrationName; markup: string } | null>(null)
  useEffect(() => {
    if (!name) return
    let live = true
    loadIllustration(name)
      .then((markup) => live && setSvg({ name, markup }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [name])
  return svg && svg.name === name ? svg.markup : null
}
