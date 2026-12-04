import type { CardKind, CardSize, CardSpec, CardTemplate } from '@unwrapped/model'

import { composeCard, type RenderOptions } from './compose'

type Kind = CardKind | 'story'

export interface PregenJob<K extends Kind = Kind> {
  template: CardTemplate<K>
  spec: CardSpec<K>
  size: CardSize
}

/** Cache key: same template kind, size and spec give the same pixels. */
export function cardKey(job: PregenJob): string {
  return `${job.template.kind}|${job.size}|${JSON.stringify(job.spec)}`
}

const cache = new Map<string, Promise<Blob>>()

type Idle = (cb: () => void) => void

const defaultIdle: Idle = (cb) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => cb(), { timeout: 2000 })
  else setTimeout(cb, 1)
}

/** The blob for a card: cached if pregenerated (or in flight), else composed now. */
export function getCard(job: PregenJob, opts?: RenderOptions): Promise<Blob> {
  const key = cardKey(job)
  let hit = cache.get(key)
  if (!hit) {
    hit = composeCard(job.template, job.spec, job.size, opts)
    cache.set(key, hit)
    // A failed render is not cached; the next ask tries again.
    hit.catch(() => cache.delete(key))
  }
  return hit
}

export function peekCard(job: PregenJob): Promise<Blob> | undefined {
  return cache.get(cardKey(job))
}

export function clearCardCache(): void {
  cache.clear()
}

/**
 * Renders the cards one after another, each in its own idle slot, so the
 * last story's frame budget is never touched. Resolves when all are cached.
 * Already-cached jobs are skipped. `signal` stops before the next job.
 */
export async function pregenerate(
  jobs: readonly PregenJob[],
  opts: { signal?: AbortSignal; idle?: Idle; render?: RenderOptions } = {},
): Promise<void> {
  const idle = opts.idle ?? defaultIdle
  for (const job of jobs) {
    if (opts.signal?.aborted) return
    if (cache.has(cardKey(job))) continue
    await new Promise<void>((resolve) => idle(resolve))
    if (opts.signal?.aborted) return
    await getCard(job, opts.render).catch(() => undefined)
  }
}
