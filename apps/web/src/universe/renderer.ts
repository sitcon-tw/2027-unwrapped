import type { UniverseRenderer, UniverseScene } from '@unwrapped/model'

import { drawFallback } from './canvas2d'
import { StillCrossfader } from './crossfade'
import { type DimRect, GlCore, type MaskFrame } from './gl-core'
import {
  MASK_PAD,
  MaskSource,
  padRect,
  type PxRect,
  type QuietTarget,
  QuietTween,
} from './mask'
import { OrnamentGate } from './ornaments'
import { QualityGovernor, QUALITY_TIERS } from './quality'
import { createProjector } from './layout'
import { type FrameState, resolveScene } from './state'
import { DEFAULT_SCENE_DURATION, SceneTween } from './tween'

/** The hidden coordinate. A symbol, not copy: stories and cards pass `cards.coordinate`. */
export const DEFAULT_MARK_LABEL = '042°'

/** Black-hole swirl in radians per second at vortexSpeed 1. */
export const VORTEX_RATE = 0.7

/** Device-pixel-ratio cap (spec: DPR at most 2). */
export const MAX_DPR = 2

export interface UniverseRendererOptions {
  /** First scene, drawn without a tween. */
  scene: UniverseScene
  /** Draw one still frame per scene change and never run the render loop. */
  reducedMotion?: boolean
  /** Text of the orbit mark; defaults to {@link DEFAULT_MARK_LABEL}. */
  markLabel?: string
  /** Regions to dim under text (see {@link DimRect}). */
  dim?: DimRect[]
  /** Start in a lower quality tier (0 = full). */
  initialTier?: number
  /** Skip WebGL2 and use the Canvas2D fallback (tests, very old browsers). */
  forceFallback?: boolean
}

export type UniverseMode = 'webgl2' | 'canvas2d' | 'lost'

export interface UniverseStats {
  mode: UniverseMode
  /** Frames drawn since creation. */
  frames: number
  /** True while the rAF loop is scheduled. */
  running: boolean
  tier: number
  contextLosses: number
  contextRestores: number
  /** Drawing-buffer size. */
  width: number
  height: number
}

/** A body of the scene whose screen position stories may ask for. */
export type SceneBody = { kind: 'planet'; index: number } | { kind: 'blackHole' }

/** An axis-aligned box in CSS px, origin top-left, y down. */
export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Where a body of `state` falls in a `width`×`height` CSS-px frame: its
 * bounding box, origin top-left. Same projection as the shaders. Null when
 * the body is absent (empty planet slot, no black hole).
 */
export function bodyRectIn(
  state: FrameState,
  body: SceneBody,
  width: number,
  height: number,
): ScreenRect | null {
  const target =
    body.kind === 'planet'
      ? state.planets[body.index]
      : { x: state.blackHole.x, y: state.blackHole.y, radius: state.blackHole.radius }
  if (!target || !(target.radius > 0)) return null
  const projector = createProjector(state, width, height)
  const [px, py] = projector.toPx(target.x, target.y)
  const r = target.radius * state.camera.zoom * projector.unit
  // The projector's y runs bottom-up (gl_FragCoord); CSS runs top-down.
  return { x: px - r, y: height - py - r, width: 2 * r, height: 2 * r }
}

export interface OffscreenOptions {
  dim?: DimRect[]
  markLabel?: string
}

type Ctx2D = CanvasRenderingContext2D

function getGl(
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
function flipRows(pixels: Uint8ClampedArray, w: number, h: number): ImageData {
  const out = new Uint8ClampedArray(pixels.length)
  const row = w * 4
  for (let y = 0; y < h; y++) {
    out.set(pixels.subarray(y * row, (y + 1) * row), (h - 1 - y) * row)
  }
  return new ImageData(out, w, h)
}

async function loadLabelFont(text: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  try {
    await document.fonts.load(`500 16px "Noto Sans TC Variable"`, text)
  } catch {
    // A missing font only means the label renders in the fallback face.
  }
}

/** A one-off mask for an offscreen still: the story channel only, at the still's size. */
function offscreenMask(w: number, h: number, dim: readonly DimRect[]): MaskFrame {
  const source = new MaskSource()
  source.update({ width: w, height: h, quiet: [], dim })
  return { image: source.image, version: source.version }
}

/**
 * Render a still at full resolution for share cards (B7): 1080×1920,
 * 1080×1350, 1200×630. Same scene and seed always give the same pixels.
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
  await loadLabelFont(markLabel)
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
      core.render(state, {
        width: w,
        height: h,
        time: 0,
        vortex: 0,
        tier: QUALITY_TIERS[0]!,
        internalScale: 1,
        mask: offscreenMask(w, h, opts.dim ?? []),
        markLabel,
      })
      // Copy the pixels out before the context is released: a bitmap that still
      // points at the drawing buffer would go blank with it.
      const pixels = new Uint8ClampedArray(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return await createImageBitmap(flipRows(pixels, w, h))
    } finally {
      core.dispose()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  const ctx = canvas.getContext('2d') as Ctx2D | null
  if (!ctx) throw new Error('universe: no WebGL2 and no Canvas2D for offscreen render')
  drawFallback(ctx, state, w, h, { mask: offscreenMask(w, h, opts.dim ?? []).image })
  return canvas instanceof OffscreenCanvas
    ? canvas.transferToImageBitmap()
    : createImageBitmap(canvas)
}

/**
 * The full-screen universe behind every story. One canvas for the whole
 * session: scenes tween, the canvas never remounts.
 */
export class HalftoneUniverse implements UniverseRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly tween: SceneTween
  private readonly governor: QualityGovernor
  private gl: WebGL2RenderingContext | null = null
  private core: GlCore | null = null
  private ctx2d: Ctx2D | null = null
  private mode: UniverseMode = 'webgl2'
  private reduced: boolean
  private markLabel: string
  private dim: DimRect[]
  /** Quiet zones from the DOM (legible.ts), with their enter/exit fades. */
  private readonly quiet = new QuietTween()
  /** Content column(s) ornaments keep out of, CSS px. */
  private columns: PxRect[] = []
  private readonly mask = new MaskSource()
  private readonly ornaments = new OrnamentGate()
  private paused = false
  private hidden = false
  private disposed = false
  private rafId = 0
  private stillId = 0
  private lastTs = 0
  private time = 0
  /** Integrated swirl phase: speed changes never make the vortex jump. */
  private vortex = 0
  private litOverride: number | null = null
  private readonly fader: StillCrossfader
  private crossfadeNext = false
  private frames = 0
  private contextLosses = 0
  private contextRestores = 0
  private resizeObserver: ResizeObserver | null = null
  private readonly cleanups: (() => void)[] = []

  constructor(canvas: HTMLCanvasElement, opts: UniverseRendererOptions) {
    this.canvas = canvas
    this.tween = new SceneTween(resolveScene(opts.scene))
    this.governor = new QualityGovernor(opts.initialTier ?? 0)
    this.reduced = opts.reducedMotion ?? false
    this.markLabel = opts.markLabel ?? DEFAULT_MARK_LABEL
    this.dim = [...(opts.dim ?? [])]
    this.fader = new StillCrossfader(canvas)

    if (!opts.forceFallback) this.gl = getGl(canvas, false)
    if (this.gl) {
      try {
        this.core = new GlCore(this.gl)
      } catch (error) {
        console.error(error)
        this.core = null
        this.gl = null
      }
    }
    if (!this.core) {
      this.mode = 'canvas2d'
      this.ctx2d = canvas.getContext('2d')
    }

    this.listen(canvas, 'webglcontextlost', (e) => {
      e.preventDefault()
      this.contextLosses += 1
      this.mode = 'lost'
      this.core = null
      this.stopLoop()
    })
    this.listen(canvas, 'webglcontextrestored', () => {
      if (!this.gl || this.disposed) return
      try {
        this.core = new GlCore(this.gl)
        this.mode = 'webgl2'
        this.contextRestores += 1
        this.update()
      } catch (error) {
        console.error(error)
      }
    })
    if (typeof document !== 'undefined') {
      this.hidden = document.visibilityState === 'hidden'
      this.listen(document, 'visibilitychange', () => {
        this.hidden = document.visibilityState === 'hidden'
        this.update()
      })
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resize()) this.update(true)
      })
      this.resizeObserver.observe(canvas)
    }
    this.resize()
    this.update(true)
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void): void {
    target.addEventListener(type, fn)
    this.cleanups.push(() => target.removeEventListener(type, fn))
  }

  /** Match the drawing buffer to the canvas's CSS size × DPR (capped). True if it changed. */
  private resize(): boolean {
    const dpr = Math.min(MAX_DPR, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)
    const cssW = this.canvas.clientWidth || this.canvas.width
    const cssH = this.canvas.clientHeight || this.canvas.height
    const w = Math.max(1, Math.round(cssW * dpr))
    const h = Math.max(1, Math.round(cssH * dpr))
    if (w === this.canvas.width && h === this.canvas.height) return false
    this.canvas.width = w
    this.canvas.height = h
    return true
  }

  private get canAnimate(): boolean {
    return !this.disposed && !this.paused && !this.hidden && !this.reduced && this.mode === 'webgl2'
  }

  /** Start or stop the loop to match the current state; draw a still when it is stopped. */
  private update(redraw = false): void {
    if (this.canAnimate) {
      if (!this.rafId) {
        this.lastTs = 0
        this.governor.resetWindow()
        this.rafId = requestAnimationFrame(this.tick)
      }
      return
    }
    this.stopLoop()
    if (redraw) this.requestStill()
  }

  private stopLoop(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  /** One static frame on the next animation frame (coalesced). */
  private requestStill(): void {
    if (this.disposed || this.stillId || this.mode === 'lost') return
    if (this.hidden) return
    this.stillId = requestAnimationFrame((ts) => {
      this.stillId = 0
      if (this.canAnimate) return
      // Reduced motion: fade the previous still out over the new one (motion-grammar §9).
      if (this.crossfadeNext && this.reduced) this.fader.begin()
      this.crossfadeNext = false
      this.draw(ts, 0)
      if (this.reduced) this.fader.capture()
    })
  }

  private readonly tick = (ts: number): void => {
    this.rafId = 0
    if (!this.canAnimate) return
    let dt = 0
    if (this.lastTs) {
      const delta = ts - this.lastTs
      dt = Math.min(delta, 100) / 1000
      this.time += dt
      this.governor.sample(delta)
    }
    this.lastTs = ts
    this.draw(ts, dt)
    this.rafId = requestAnimationFrame(this.tick)
  }

  private stateAt(now: number): FrameState {
    const state = this.tween.at(now)
    return this.litOverride === null ? state : { ...state, litRatio: this.litOverride }
  }

  /** Build this frame's mask (only re-rasterized when it changed) and the ornament keep-out. */
  private maskFrame(dtMs: number): { mask: MaskFrame; keepOut: PxRect[]; cssWidth: number } {
    const { width, height } = this.canvas
    const cssWidth = this.canvas.clientWidth || width
    const cssHeight = this.canvas.clientHeight || height
    this.quiet.step(dtMs)
    const quiet = this.quiet.rects()
    this.mask.update({ width: cssWidth, height: cssHeight, quiet, dim: this.dim })
    // Ornaments keep out of the column and every quiet zone (padded like the mask), in buffer px.
    const k = width / cssWidth
    const keepOut = [...this.columns, ...quiet.map((r) => padRect(r, MASK_PAD))].map((r) => ({
      x: r.x * k,
      y: r.y * k,
      width: r.width * k,
      height: r.height * k,
    }))
    return { mask: { image: this.mask.image, version: this.mask.version }, keepOut, cssWidth }
  }

  private draw(now: number, dt: number): void {
    const state = this.stateAt(now)
    this.vortex = (this.vortex + dt * VORTEX_RATE * state.vortexSpeed) % (Math.PI * 200)
    const { width, height } = this.canvas
    // Stills snap the quiet zones; the loop fades them.
    const dtMs = this.canAnimate ? dt * 1000 : Infinity
    const { mask, keepOut, cssWidth } = this.maskFrame(dtMs)
    if (this.core) {
      this.core.render(state, {
        width,
        height,
        time: this.time,
        vortex: this.vortex,
        tier: this.governor.current,
        mask,
        keepOut,
        ornamentGate: this.ornaments,
        dtMs,
        cssWidth,
        markLabel: this.markLabel,
      })
    } else if (this.ctx2d) {
      drawFallback(this.ctx2d, state, width, height, { mask: mask.image, keepOut })
    } else {
      return
    }
    this.frames += 1
  }

  setScene(
    scene: UniverseScene,
    opts: { duration: number } = { duration: DEFAULT_SCENE_DURATION },
  ): void {
    if (this.disposed) return
    // A new scene brings its own lit ratio.
    this.litOverride = null
    if (this.canAnimate) {
      this.tween.to(scene, opts.duration ?? DEFAULT_SCENE_DURATION, performance.now())
    } else {
      // Reduced motion, paused, hidden or fallback: no tween, one still of the target.
      this.tween.jump(scene)
      if (this.reduced) this.crossfadeNext = true
      this.requestStill()
    }
  }

  /**
   * Set the lit fraction of commit particles (0..1) right away, without a tween:
   * story 1.2 calls it every frame from its progress. Costs one number per frame.
   * Cleared by the next setScene.
   */
  setLitRatio(ratio: number): void {
    if (this.disposed) return
    this.litOverride = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 1))
    if (!this.canAnimate) this.requestStill()
  }

  /**
   * Dim regions under text (PLAN: the image under text dims itself), as frame fractions. Drawn
   * into the mask's story channel with the same falloff and strength as before; any number.
   */
  setDimRects(rects: readonly DimRect[]): void {
    this.dim = rects.map((r) => ({ ...r }))
    this.update(true)
  }

  /**
   * The DOM's quiet zones (legible.ts): text and control boxes in viewport CSS px, keyed by
   * element so each fades in and out on its own; and the content columns ornaments avoid.
   */
  setQuietZones(targets: readonly QuietTarget[], columns: readonly PxRect[] = []): void {
    if (this.disposed) return
    const membership = this.quiet.set(targets)
    this.columns = columns.map((c) => ({ ...c }))
    if (!this.canAnimate) {
      // Reduced motion: a page change crossfades its still instead of cutting.
      if (membership && this.reduced) this.crossfadeNext = true
      this.requestStill()
    }
  }

  /** Mask texture uploads so far (tests). */
  get maskUploads(): number {
    return this.core?.maskUploads ?? 0
  }

  setReducedMotion(reduced: boolean): void {
    if (reduced === this.reduced) return
    this.reduced = reduced
    if (reduced) this.tween.jump(this.tween.targetState)
    this.update(true)
  }

  setMarkLabel(label: string): void {
    this.markLabel = label
    this.update(true)
  }

  renderOffscreen(
    scene: UniverseScene,
    width: number,
    height: number,
    opts: OffscreenOptions = {},
  ): Promise<ImageBitmap> {
    return renderUniverseOffscreen(scene, width, height, {
      markLabel: this.markLabel,
      ...opts,
    })
  }

  /**
   * Read-only: where a body will sit once the current scene tween lands, as a
   * box in CSS px relative to the canvas's top-left corner. Stories use it to
   * place DOM labels next to planets (storyboard 1.3). Null for absent bodies.
   */
  bodyScreenRect(body: SceneBody): ScreenRect | null {
    const width = this.canvas.clientWidth || this.canvas.width
    const height = this.canvas.clientHeight || this.canvas.height
    return bodyRectIn(this.tween.targetState, body, width, height)
  }

  pause(): void {
    this.paused = true
    this.update()
  }

  resume(): void {
    this.paused = false
    this.update(true)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stopLoop()
    if (this.stillId) cancelAnimationFrame(this.stillId)
    this.resizeObserver?.disconnect()
    for (const fn of this.cleanups) fn()
    this.core?.dispose()
    this.core = null
    this.fader.dispose()
  }

  get stats(): UniverseStats {
    return {
      mode: this.mode,
      frames: this.frames,
      running: this.rafId !== 0,
      tier: this.governor.tier,
      contextLosses: this.contextLosses,
      contextRestores: this.contextRestores,
      width: this.canvas.width,
      height: this.canvas.height,
    }
  }
}

export function createUniverseRenderer(
  canvas: HTMLCanvasElement,
  opts: UniverseRendererOptions,
): HalftoneUniverse {
  return new HalftoneUniverse(canvas, opts)
}
