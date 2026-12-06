// The offscreen universe worker (P3): renders share-card stills off the main thread, so a
// 1080×1920 render and its read-back never block a story's frames. One WebGL2 context, kept
// between renders. The page draws the orbit mark's label (it has the web fonts) and sends it.

import type { UniverseScene } from '@unwrapped/model'

import { type DimRect, GlCore } from './gl-core'
import { getGl, renderStill } from './offscreen-core'
import { resolveScene } from './state'

export interface StillRequest {
  id: number
  scene: UniverseScene
  width: number
  height: number
  dim: DimRect[]
  markLabel: string
  /** The label as drawn by the page at `labelFontPx(width, height)`. */
  label: ImageData
}

export type StillResponse =
  { id: number; bitmap: ImageBitmap } | { id: number; error: string; unsupported?: boolean }

interface Gpu {
  canvas: OffscreenCanvas
  gl: WebGL2RenderingContext
  core: GlCore
}

let gpu: Gpu | null = null
let label: ImageData | null = null

function context(width: number, height: number): Gpu | null {
  if (gpu && gpu.gl.isContextLost()) gpu = null
  if (!gpu) {
    const canvas = new OffscreenCanvas(width, height)
    const gl = getGl(canvas, true)
    if (!gl) return null
    gpu = { canvas, gl, core: new GlCore(gl, { labelSource: () => label! }) }
  }
  if (gpu.canvas.width !== width) gpu.canvas.width = width
  if (gpu.canvas.height !== height) gpu.canvas.height = height
  return gpu
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<StillRequest>) => void) | null
  postMessage(message: StillResponse, transfer?: Transferable[]): void
}

scope.onmessage = (e) => {
  const req = e.data
  void (async () => {
    try {
      const g = context(req.width, req.height)
      if (!g) {
        scope.postMessage({ id: req.id, error: 'no WebGL2 in worker', unsupported: true })
        return
      }
      label = req.label
      const image = renderStill(
        g.gl,
        g.core,
        resolveScene(req.scene),
        req.width,
        req.height,
        req.dim,
        req.markLabel,
      )
      const bitmap = await createImageBitmap(image)
      scope.postMessage({ id: req.id, bitmap }, [bitmap])
    } catch (error) {
      scope.postMessage({ id: req.id, error: String(error) })
    }
  })()
}
