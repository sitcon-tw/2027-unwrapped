// What an offscreen still needs, on the page or in the offscreen worker: a WebGL2 context, the
// one-off quiet mask and the render-and-read-back step. No DOM here (the worker has none).

import { type DimRect, GlCore, type MaskFrame } from './gl-core'
import { MaskSource } from './mask'
import { QUALITY_TIERS } from './quality'
import type { FrameState } from './state'

export function getGl(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preserve: boolean,
): WebGL2RenderingContext | null {
  try {
    return canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: preserve,
      powerPreference: 'default',
    })
  } catch {
    return null
  }
}

/** GL rows run bottom-up; ImageData rows run top-down. */
export function flipRows(pixels: Uint8ClampedArray, w: number, h: number): ImageData {
  const out = new Uint8ClampedArray(pixels.length)
  const row = w * 4
  for (let y = 0; y < h; y++) {
    out.set(pixels.subarray(y * row, (y + 1) * row), (h - 1 - y) * row)
  }
  return new ImageData(out, w, h)
}

/** A one-off mask for an offscreen still: the story channel only, at the still's size. */
export function offscreenMask(w: number, h: number, dim: readonly DimRect[]): MaskFrame {
  const source = new MaskSource()
  source.update({ width: w, height: h, quiet: [], dim })
  return { image: source.image, version: source.version }
}

/**
 * Draw `state` as a full-resolution still into `core`'s context (sized `w`×`h`) and read the
 * pixels back, top row first. Same scene and seed always give the same pixels.
 */
export function renderStill(
  gl: WebGL2RenderingContext,
  core: GlCore,
  state: FrameState,
  w: number,
  h: number,
  dim: readonly DimRect[],
  markLabel: string,
): ImageData {
  core.render(state, {
    width: w,
    height: h,
    time: 0,
    vortex: 0,
    tier: QUALITY_TIERS[0]!,
    internalScale: 1,
    mask: offscreenMask(w, h, dim),
    markLabel,
  })
  // Copy the pixels out before the context is released or reused: a bitmap that still points
  // at the drawing buffer would go blank with it.
  const pixels = new Uint8ClampedArray(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  return flipRows(pixels, w, h)
}
