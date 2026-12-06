// Encode a card canvas as PNG in a worker (encode.worker.ts) where the browser can, on the page
// otherwise (canvas.toBlob). Same pixels either way: the worker draws an unscaled snapshot.

import type { EncodeRequest, EncodeResponse } from './encode.worker'

/** undefined: not tried yet; null: unavailable. */
let worker: Worker | null | undefined
let seq = 0
const pending = new Map<number, { resolve: (b: Blob) => void; reject: (e: Error) => void }>()

function getWorker(): Worker | null {
  if (worker !== undefined) return worker
  if (
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap === 'undefined' ||
    !('convertToBlob' in OffscreenCanvas.prototype)
  )
    return (worker = null)
  try {
    worker = new Worker(new URL('./encode.worker.ts', import.meta.url), {
      type: 'module',
      name: 'card-encode',
    })
  } catch {
    return (worker = null)
  }
  worker.onmessage = (e: MessageEvent<EncodeResponse>) => {
    const msg = e.data
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    if ('blob' in msg) p.resolve(msg.blob)
    else p.reject(new Error(`card encode worker: ${msg.error}`))
  }
  worker.onerror = () => {
    // Failed to load: encode on the page from now on; what was asked meanwhile fails once.
    worker?.terminate()
    worker = null
    for (const p of pending.values()) p.reject(new Error('card encode worker unavailable'))
    pending.clear()
  }
  return worker
}

function toBlobHere(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('compositor: toBlob returned null'))),
      'image/png',
    )
  })
}

/** The canvas as a PNG blob. */
export async function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  const w = getWorker()
  if (!w) return toBlobHere(canvas)
  const bitmap = await createImageBitmap(canvas)
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    const req: EncodeRequest = { id, bitmap }
    w.postMessage(req, [bitmap])
  })
}
