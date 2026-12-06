// Page side of the offscreen universe worker (offscreen.worker.ts). A share card's universe is a
// 1080×1920 WebGL render plus a read-back: about 4 s of main thread under a 4x CPU slowdown on a
// machine without a GPU, which is a frozen story. In the worker it costs the page a small label
// canvas and two messages. Where the worker cannot run WebGL2 (no OffscreenCanvas WebGL in
// workers), renderUniverseOffscreen falls back to rendering on the page, as before.

import type { UniverseScene } from '@unwrapped/model'

import { drawFallback } from './canvas2d'
import { type DimRect, drawLabel, GlCore, labelFontPx } from './gl-core'
import { getGl, offscreenMask, renderStill } from './offscreen-core'
import type { StillRequest, StillResponse } from './offscreen.worker'
import { DEFAULT_MARK_LABEL, type OffscreenOptions } from './renderer'
import { resolveScene } from './state'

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

type Ctx2D = CanvasRenderingContext2D

async function loadLabelFont(text: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  try {
    await document.fonts.load(`500 16px "Noto Sans TC Variable"`, text)
  } catch {
    // A missing font only means the label renders in the fallback face.
  }
}

/**
 * Render a still at full resolution for share cards (B7): 1080×1920,
 * 1080×1350, 1200×630. Same scene and seed always give the same pixels.
 * Rendered in the offscreen worker where it can run WebGL2 (offscreen.ts), on the page otherwise.
 */
export async function renderUniverseOffscreen(
  scene: UniverseScene,
  width: number,
  height: number,
  opts: OffscreenOptions = {},
): Promise<ImageBitmap> {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const markLabel = opts.markLabel ?? DEFAULT_MARK_LABEL
  const dim = opts.dim ?? []
  await loadLabelFont(markLabel)
  const inWorker = await renderStillInWorker(scene, w, h, dim, markLabel)
  if (inWorker) return inWorker
  return renderStillHere(scene, w, h, dim, markLabel)
}

/** The page-thread render: no worker, or no WebGL2 in workers. */
async function renderStillHere(
  scene: UniverseScene,
  w: number,
  h: number,
  dim: readonly DimRect[],
  markLabel: string,
): Promise<ImageBitmap> {
  const state = resolveScene(scene)
  const canvas: HTMLCanvasElement | OffscreenCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const gl = getGl(canvas, true)
  if (gl) {
    const core = new GlCore(gl)
    try {
      return await createImageBitmap(renderStill(gl, core, state, w, h, dim, markLabel))
    } finally {
      core.dispose()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  const ctx = canvas.getContext('2d') as Ctx2D | null
  if (!ctx) throw new Error('universe: no WebGL2 and no Canvas2D for offscreen render')
  drawFallback(ctx, state, w, h, { mask: offscreenMask(w, h, dim).image })
  return canvas instanceof OffscreenCanvas
    ? canvas.transferToImageBitmap()
    : createImageBitmap(canvas)
}
