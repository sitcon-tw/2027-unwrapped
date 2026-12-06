// Page side of the offscreen universe worker (offscreen.worker.ts). A share card's universe is a
// 1080×1920 WebGL render plus a read-back: about 4 s of main thread under a 4x CPU slowdown on a
// machine without a GPU, which is a frozen story. In the worker it costs the page a small label
// canvas and two messages. Where the worker cannot run WebGL2 (no OffscreenCanvas WebGL in
// workers), renderUniverseOffscreen falls back to rendering on the page, as before.

import type { UniverseScene } from '@unwrapped/model'

import { type DimRect, drawLabel, labelFontPx } from './gl-core'
import type { StillRequest, StillResponse } from './offscreen.worker'

/** A worker render that takes longer than this is given up (the card is skipped, not frozen). */
const WORKER_TIMEOUT_MS = 20_000

interface Pending {
  resolve: (bitmap: ImageBitmap | null) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

/** undefined: not tried yet; null: unavailable, render on the page. */
let worker: Worker | null | undefined
let seq = 0
const pending = new Map<number, Pending>()

function settleAll(value: null): void {
  for (const p of pending.values()) {
    clearTimeout(p.timer)
    p.resolve(value)
  }
  pending.clear()
}

function disable(): void {
  worker?.terminate()
  worker = null
  settleAll(null)
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker
  if (
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap === 'undefined'
  )
    return (worker = null)
  try {
    worker = new Worker(new URL('./offscreen.worker.ts', import.meta.url), {
      type: 'module',
      name: 'universe-offscreen',
    })
  } catch {
    return (worker = null)
  }
  worker.onmessage = (e: MessageEvent<StillResponse>) => {
    const msg = e.data
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    clearTimeout(p.timer)
    if ('bitmap' in msg) p.resolve(msg.bitmap)
    else if (msg.unsupported) {
      p.resolve(null)
      disable()
    } else p.reject(new Error(`universe worker: ${msg.error}`))
  }
  // A worker that fails to load (CSP, old engine) never answers: render on the page instead.
  worker.onerror = () => disable()
  return worker
}

/** The orbit mark's label as pixels, drawn with the page's fonts at the still's size. */
function labelPixels(text: string, width: number, height: number): ImageData | null {
  const canvas = drawLabel(text, labelFontPx(width, height), true)
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  return ctx ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null
}

/**
 * Render a still in the worker. Resolves null when the worker is unavailable (the caller renders
 * on the page); rejects when the worker failed or timed out.
 */
export function renderStillInWorker(
  scene: UniverseScene,
  width: number,
  height: number,
  dim: readonly DimRect[],
  markLabel: string,
): Promise<ImageBitmap | null> {
  const w = getWorker()
  if (!w) return Promise.resolve(null)
  const label = labelPixels(markLabel, width, height)
  if (!label) return Promise.resolve(null)
  const id = ++seq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('universe worker: timed out'))
    }, WORKER_TIMEOUT_MS)
    pending.set(id, { resolve, reject, timer })
    const req: StillRequest = { id, scene, width, height, dim: [...dim], markLabel, label }
    w.postMessage(req, [label.data.buffer])
  })
}

/** Test hook: forget the worker. */
export function resetOffscreenWorkerForTests(): void {
  worker?.terminate()
  worker = undefined
  settleAll(null)
}
