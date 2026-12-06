import {
  createLayout,
  createProjector,
  markPoint,
  orbitPoint,
  BOKEH_PER_NEBULA,
  MAX_LINES,
  MAX_STARS,
  PARTICLE_CAPACITY,
  type SeedLayout,
} from './layout'
import { INK } from './colors'
import type { MaskImage } from './mask'
import { type Box, type OrnamentGate, ornamentTargets, ORNAMENT_CLEARANCE } from './ornaments'
import type { QualityTier } from './quality'
import {
  COMPOSITE_FS,
  FIELD_FS,
  FULLSCREEN_VS,
  HALFTONE_FS,
  PARTICLE_FS,
  PARTICLE_VS,
} from './shaders'
import { type FrameState, MAX_NEBULAE, MAX_PLANETS, orbitRoll, planetSlotsInUse } from './state'

/**
 * A region (fractions of the frame, origin top-left like CSS) where the
 * universe dims so text on top stays readable. strength 0..1, default 1.
 * Rasterized into the story channel of the quiet mask (mask.ts).
 */
export interface DimRect {
  x: number
  y: number
  width: number
  height: number
  strength?: number
}

/**
 * Historical limit of the uniform-based dim. The mask texture has no limit; the constant stays
 * for callers that size their own lists by it (cards compositor).
 */
export const MAX_DIM_RECTS = 4

/** The quiet mask as the GPU sees it: an image and the version it was built at. */
export interface MaskFrame {
  image: MaskImage
  version: number
}

export interface FrameParams {
  /** Drawing-buffer size in px. */
  width: number
  height: number
  /** Seconds; 0 for stills. */
  time: number
  /** Integrated black-hole swirl phase in radians (speed × time, summed per frame). */
  vortex: number
  tier: QualityTier
  /** Override the tier's internal scale (offscreen renders use 1). */
  internalScale?: number
  /** Quiet mask for this frame (mask.ts). */
  mask: MaskFrame
  /** Boxes ornaments must stay clear of, in drawing-buffer px, y down. */
  keepOut?: readonly Box[]
  /** Smooths ornament visibility; without it they switch at once. */
  ornamentGate?: OrnamentGate
  /** Milliseconds since the last frame (Infinity for stills). */
  dtMs?: number
  /** CSS width of the frame, to turn CSS clearances into drawing-buffer px. */
  cssWidth?: number
  /** Text of the orbit mark. */
  markLabel: string
}

type Uniforms = Record<string, WebGLUniformLocation | null>

interface Program {
  program: WebGLProgram
  u: Uniforms
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('universe: createShader failed')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(shader) ?? ''
    gl.deleteShader(shader)
    throw new Error(`universe: shader compile failed: ${log}`)
  }
  return shader
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string, names: string[]): Program {
  const program = gl.createProgram()
  const v = compile(gl, gl.VERTEX_SHADER, vs)
  const f = compile(gl, gl.FRAGMENT_SHADER, fs)
  gl.attachShader(program, v)
  gl.attachShader(program, f)
  gl.bindAttribLocation(program, 0, 'aPos')
  gl.bindAttribLocation(program, 1, 'aP')
  gl.linkProgram(program)
  gl.deleteShader(v)
  gl.deleteShader(f)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`universe: program link failed: ${gl.getProgramInfoLog(program) ?? ''}`)
  }
  const u: Uniforms = {}
  for (const name of names) u[name] = gl.getUniformLocation(program, name)
  return { program, u }
}

const COMMON_U = ['uRes', 'uCam', 'uMask']
const FIELD_U = [
  ...COMMON_U,
  'uCell',
  'uVortex',
  'uNoise',
  'uBokeh',
  'uBokehCol',
  'uBokehCount',
  'uPlanet',
  'uPlanetCol',
  'uPlanetEmph',
  'uPlanetCount',
  'uBH',
  'uOrbit',
  'uOrbitShape',
  'uPrimary',
  'uSecondary',
  'uAccent',
]
const HALFTONE_U = [...COMMON_U, 'uField', 'uCell', 'uSeedHash', 'uGlow', 'uBase']
const COMPOSITE_U = [
  ...COMMON_U,
  'uScene',
  'uLabel',
  'uPx',
  'uTime',
  'uOrbit',
  'uOrbitShape',
  'uLineCol',
  'uStars',
  'uStarAlpha',
  'uStarCount',
  'uLines',
  'uLineAlpha',
  'uLineCount',
  'uMarkRect',
  'uMarkPt',
  'uLeader',
  'uNodes',
  'uNodeCount',
  'uInk',
  'uLabelCol',
]
const PARTICLE_U = [
  'uRes',
  'uCam',
  'uMask',
  'uOrbit',
  'uOrbitShape',
  'uBH',
  'uTime',
  'uLit',
  'uLitRatio',
  'uAgg',
  'uSize',
  'uPrimary',
  'uAccent',
]

const CREAM: [number, number, number] = [1, 0.953, 0.89]

/** Strength of the glow under the halftone marks. */
const GLOW = 1.0

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas

function createScratchCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

/**
 * Pixel size of the orbit mark's label: 9 units of `uPx` (device px per design px), which is
 * the short side / 390 for an offscreen still.
 */
export function labelFontPx(width: number, height: number, uPx?: number): number {
  return Math.max(8, Math.round(9 * (uPx ?? Math.min(width, height) / 390)))
}

/** Live frames: marks grow with the window up to this factor of their phone size. */
const LIVE_SCALE_MAX = 1.25
/** Live frames: the largest halftone cell at tier 0, in CSS px (the key visual's pitch). */
const MAX_CELL_CSS = 7
/** Cap on cells across the short side (a 4K window), for the field pass's cost. */
const MAX_CELLS_ACROSS = 220

/** Nodes riding the orbits besides the 042° mark (composite pass). */
const MAX_NODES = 12
const LAVENDER: [number, number, number] = [197 / 255, 181 / 255, 255 / 255]

/** A label image the GPU can upload: a canvas, or its pixels (offscreen worker). */
export type LabelSource = AnyCanvas | ImageData

/**
 * Rasterize the mark label once per size into an alpha texture source. `readBack`: a canvas the
 * caller will read pixels from (getImageData on a GPU canvas waits for the GPU).
 */
export function drawLabel(text: string, fontPx: number, readBack = false): AnyCanvas {
  // Two channels, read premultiplied: red is the glyphs, green a soft halo the composite
  // pass darkens under them so the label reads over a busy halftone.
  const pad = Math.ceil(fontPx * 0.8)
  const probe = createScratchCanvas(1, 1)
  const pctx = probe.getContext('2d') as CanvasRenderingContext2D | null
  // The VI sets numbers and coordinates in a monospace face (Space Mono); the system one stands in.
  const font = `400 ${fontPx}px "Space Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace`
  const spacing = fontPx * 0.12
  let width = fontPx * text.length
  if (pctx) {
    pctx.font = font
    width = Math.ceil(pctx.measureText(text).width + spacing * text.length)
  }
  const canvas = createScratchCanvas(width + pad * 2, Math.ceil(fontPx * 1.4) + pad * 2)
  const ctx = canvas.getContext(
    '2d',
    readBack ? { willReadFrequently: true } : undefined,
  ) as CanvasRenderingContext2D | null
  if (ctx) {
    ctx.font = font
    ctx.textBaseline = 'middle'
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`
    const y = canvas.height / 2
    ctx.globalCompositeOperation = 'lighter'
    ctx.shadowColor = 'rgb(0, 255, 0)'
    ctx.shadowBlur = fontPx * 0.7
    ctx.fillStyle = 'rgb(0, 255, 0)'
    ctx.fillText(text, pad, y)
    ctx.fillText(text, pad, y)
    ctx.shadowBlur = 0
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = 'rgb(255, 0, 0)'
    ctx.fillText(text, pad, y)
  }
  return canvas
}

/** Seed hash folded into a float the shader can offset its cell hash with. */
function seedFloat(seed: number): number {
  return ((seed >>> 0) % 9973) * 0.731
}

/**
 * All GPU state for one WebGL2 context. Rebuild it from scratch after a
 * context loss (resources do not survive one).
 */
export class GlCore {
  private readonly gl: WebGL2RenderingContext
  private field!: Program
  private halftone!: Program
  private composite!: Program
  private particlesProg!: Program
  private quad!: WebGLBuffer
  private quadVao!: WebGLVertexArrayObject
  private particleBuf!: WebGLBuffer
  private particleVao!: WebGLVertexArrayObject
  private fbo!: WebGLFramebuffer
  private fboTex!: WebGLTexture
  private fboSize: [number, number] = [0, 0]
  private fieldFbo!: WebGLFramebuffer
  private fieldTex!: WebGLTexture
  private fieldSize: [number, number] = [0, 0]
  private labelTex!: WebGLTexture
  private labelKey = ''
  private labelSize: [number, number] = [1, 1]
  private maskTex!: WebGLTexture
  private maskVersion = -1
  private layout: SeedLayout | null = null
  private readonly labelSource: (text: string, fontPx: number) => LabelSource

  /**
   * `labelSource` draws the orbit mark's label; the default rasterizes it with the page's
   * fonts. A worker, which has no web fonts, passes the label the page drew for it.
   */
  constructor(
    gl: WebGL2RenderingContext,
    opts: { labelSource?: (text: string, fontPx: number) => LabelSource } = {},
  ) {
    this.gl = gl
    this.labelSource = opts.labelSource ?? drawLabel
    this.init()
  }

  private init(): void {
    const gl = this.gl
    this.field = link(gl, FULLSCREEN_VS, FIELD_FS, FIELD_U)
    this.halftone = link(gl, FULLSCREEN_VS, HALFTONE_FS, HALFTONE_U)
    this.composite = link(gl, FULLSCREEN_VS, COMPOSITE_FS, COMPOSITE_U)
    this.particlesProg = link(gl, PARTICLE_VS, PARTICLE_FS, PARTICLE_U)

    this.quad = gl.createBuffer()
    this.quadVao = gl.createVertexArray()
    gl.bindVertexArray(this.quadVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    this.particleBuf = gl.createBuffer()
    this.particleVao = gl.createVertexArray()
    gl.bindVertexArray(this.particleVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf)
    gl.bufferData(gl.ARRAY_BUFFER, PARTICLE_CAPACITY * 16, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)

    this.fbo = gl.createFramebuffer()
    this.fboTex = gl.createTexture()
    this.fboSize = [0, 0]
    this.fieldFbo = gl.createFramebuffer()
    this.fieldTex = gl.createTexture()
    this.fieldSize = [0, 0]
    this.labelTex = gl.createTexture()
    this.labelKey = ''
    this.maskTex = gl.createTexture()
    this.maskVersion = -1
    this.layout = null
  }

  /** Upload the quiet mask when its version is new; it stays bound on unit 3. */
  private ensureMask(mask: MaskFrame): void {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    if (mask.version === this.maskVersion) return
    const { image } = mask
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG8,
      image.cols,
      image.rows,
      0,
      gl.RG,
      gl.UNSIGNED_BYTE,
      image.data,
    )
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.maskVersion = mask.version
    this.maskUploads += 1
  }

  /** Mask uploads since creation (tests: the texture only changes with its inputs). */
  maskUploads = 0

  private ensureLayout(seed: number): SeedLayout {
    if (this.layout?.seed === seed) return this.layout
    const layout = createLayout(seed)
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, layout.particles)
    this.layout = layout
    return layout
  }

  private ensureFbo(w: number, h: number): void {
    if (this.fboSize[0] === w && this.fboSize[1] === h) return
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.fboSize = [w, h]
  }

  /** One texel per halftone cell, mipmapped for the glow. */
  private ensureField(cols: number, rows: number): void {
    if (this.fieldSize[0] === cols && this.fieldSize[1] === rows) return
    const gl = this.gl
    const levels = Math.floor(Math.log2(Math.max(cols, rows))) + 1
    if (this.fieldSize[0] !== 0) {
      // Immutable storage cannot be resized: start from a fresh texture.
      gl.deleteTexture(this.fieldTex)
      this.fieldTex = gl.createTexture()
    }
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex)
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, cols, rows)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fieldTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.fieldSize = [cols, rows]
  }

  private ensureLabel(text: string, fontPx: number): void {
    const key = `${text}@${fontPx}`
    if (key === this.labelKey) return
    const source = this.labelSource(text, fontPx)
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.labelTex)
    // Premultiplied, so red and green are plain coverage (see drawLabel).
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.labelKey = key
    this.labelSize = [source.width, source.height]
  }

  private setCommon(p: Program, s: FrameState, w: number, h: number): void {
    const gl = this.gl
    gl.uniform2f(p.u.uRes!, w, h)
    gl.uniform4f(p.u.uCam!, s.camera.x, s.camera.y, s.camera.zoom, s.camera.rotation)
    gl.uniform1i(p.u.uMask!, 3)
  }

  render(s: FrameState, f: FrameParams): void {
    const gl = this.gl
    if (gl.isContextLost()) return
    const layout = this.ensureLayout(s.seed)
    const { width, height, time } = f
    const scale = f.internalScale ?? f.tier.internalScale
    const iw = Math.max(1, Math.round(width * scale))
    const ih = Math.max(1, Math.round(height * scale))
    this.ensureFbo(iw, ih)
    const roll = orbitRoll(s.seed)
    const tiltCos = Math.cos(s.orbitTilt)
    const short = Math.min(width, height)
    // Live frames size their marks in CSS px, so a desktop window shows the key visual's fine
    // grain instead of a phone frame blown up; offscreen stills (cards, no cssWidth) keep the
    // phone frame's proportions at any pixel size.
    const dpr = f.cssWidth ? width / f.cssWidth : 0
    const shortCss = dpr ? short / dpr : 0
    const uPx = dpr ? dpr * Math.min(LIVE_SCALE_MAX, Math.max(1, shortCss / 390)) : short / 390
    const across = dpr
      ? Math.min(
          MAX_CELLS_ACROSS,
          Math.max(f.tier.cellsAcross, (shortCss * f.tier.cellsAcross) / (64 * MAX_CELL_CSS)),
        )
      : f.tier.cellsAcross

    // Upload the label first: it binds a texture, which must not clobber pass 2's bindings.
    this.ensureLabel(f.markLabel, labelFontPx(width, height, uPx))
    this.ensureMask(f.mask)

    // Pass 0: the density field, one texel per cell, then its mip chain for the glow.
    const cell = Math.min(iw, ih) / across
    const cols = Math.ceil(iw / cell)
    const rows = Math.ceil(ih / cell)
    this.ensureField(cols, rows)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFbo)
    gl.viewport(0, 0, cols, rows)
    gl.disable(gl.BLEND)
    const fp = this.field
    gl.useProgram(fp.program)
    this.setCommon(fp, s, iw, ih)
    gl.uniform1f(fp.u.uCell!, cell)
    gl.uniform1f(fp.u.uVortex!, f.vortex)
    gl.uniform2f(fp.u.uNoise!, layout.noiseOffset[0], layout.noiseOffset[1])
    // Each nebula becomes a cluster of bokeh plates (the key visual's 光 layer).
    const bokeh = new Float32Array(MAX_NEBULAE * BOKEH_PER_NEBULA * 4)
    const bokehCol = new Float32Array(MAX_NEBULAE * BOKEH_PER_NEBULA * 3)
    let bokehCount = 0
    s.nebulae.forEach((n, i) => {
      if (n.radius <= 0 || n.intensity <= 0) return
      for (let k = 0; k < BOKEH_PER_NEBULA; k++) {
        const b = layout.bokeh[i * BOKEH_PER_NEBULA + k]!
        bokeh.set(
          [
            n.x + b.dx * n.radius,
            n.y + b.dy * n.radius,
            b.radius * n.radius * 1.15,
            b.gain * n.intensity,
          ],
          bokehCount * 4,
        )
        // Hot cream core, the nebula's own colour, a lavender lean, the scene's accent.
        const toward = k === 0 ? CREAM : k === 2 ? LAVENDER : k === 3 ? s.palette.accent : n.color
        const t = k === 0 ? 0.45 : k === 1 ? 0 : 0.4
        bokehCol.set(
          [0, 1, 2].map((c) => n.color[c]! + (toward[c]! - n.color[c]!) * t),
          bokehCount * 3,
        )
        bokehCount++
      }
    })
    gl.uniform4fv(fp.u.uBokeh!, bokeh)
    gl.uniform3fv(fp.u.uBokehCol!, bokehCol)
    gl.uniform1i(fp.u.uBokehCount!, bokehCount)
    const pl = new Float32Array(MAX_PLANETS * 4)
    const plCol = new Float32Array(MAX_PLANETS * 3)
    const plEmph = new Float32Array(MAX_PLANETS)
    s.planets.forEach((p, i) => {
      pl.set([p.x, p.y, p.radius, p.halftone], i * 4)
      plCol.set(p.color, i * 3)
      plEmph[i] = p.emphasis
    })
    gl.uniform4fv(fp.u.uPlanet!, pl)
    gl.uniform3fv(fp.u.uPlanetCol!, plCol)
    gl.uniform1fv(fp.u.uPlanetEmph!, plEmph)
    gl.uniform1i(fp.u.uPlanetCount!, planetSlotsInUse(s))
    gl.uniform3f(fp.u.uBH!, s.blackHole.x, s.blackHole.y, s.blackHole.radius)
    gl.uniform4f(fp.u.uOrbit!, s.orbitCenter.x, s.orbitCenter.y, s.orbitBase, s.orbitCount)
    gl.uniform2f(fp.u.uOrbitShape!, tiltCos, roll)
    gl.uniform3fv(fp.u.uPrimary!, s.palette.primary)
    gl.uniform3fv(fp.u.uSecondary!, s.palette.secondary)
    gl.uniform3fv(fp.u.uAccent!, s.palette.accent)
    gl.bindVertexArray(this.quadVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex)
    gl.generateMipmap(gl.TEXTURE_2D)

    // Pass 1: one halftone mark per cell over the glow, at internal resolution.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, iw, ih)
    const ht = this.halftone
    gl.useProgram(ht.program)
    this.setCommon(ht, s, iw, ih)
    gl.uniform1i(ht.u.uField!, 2)
    gl.uniform1f(ht.u.uCell!, cell)
    gl.uniform1f(ht.u.uSeedHash!, seedFloat(s.seed))
    gl.uniform1f(ht.u.uGlow!, GLOW)
    gl.uniform3fv(ht.u.uBase!, INK)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Pass 2: composite at full resolution with the crisp overlay.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    const cp = this.composite
    gl.useProgram(cp.program)
    this.setCommon(cp, s, width, height)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.uniform1i(cp.u.uScene!, 0)
    gl.uniform1f(cp.u.uPx!, uPx)
    gl.uniform1f(cp.u.uTime!, time)
    gl.uniform4f(cp.u.uOrbit!, s.orbitCenter.x, s.orbitCenter.y, s.orbitBase, s.orbitCount)
    gl.uniform2f(cp.u.uOrbitShape!, tiltCos, roll)
    gl.uniform3fv(cp.u.uLineCol!, CREAM)

    const proj = createProjector(s, width, height)
    const stars = new Float32Array(MAX_STARS * 4)
    const starPx: [number, number][] = []
    layout.stars.forEach((st, i) => {
      const [x, y] = proj.toPx(st.x, st.y, 0.45)
      starPx.push([x, y])
      stars.set([x, y, st.kind === 'plus' ? 0 : st.kind === 'ring' ? 1 : 2, st.size * uPx], i * 4)
    })
    gl.uniform4fv(cp.u.uStars!, stars)
    gl.uniform1i(cp.u.uStarCount!, layout.stars.length)
    const lines = new Float32Array(MAX_LINES * 4)
    layout.lines.forEach(([a, b], i) => {
      lines.set([...starPx[a]!, ...starPx[b]!], i * 4)
    })
    gl.uniform4fv(cp.u.uLines!, lines)
    gl.uniform1i(cp.u.uLineCount!, layout.lines.length)

    // 042° mark: on the chosen orbit, label to the side away from the orbit centre.
    const markAlpha = Math.min(1, Math.max(0, s.orbitCount - Math.round(s.mark.orbit)))
    const [mwx, mwy] = markPoint(s)
    const [mx, my] = proj.toPx(mwx, mwy)
    const [ocx] = proj.toPx(s.orbitCenter.x, s.orbitCenter.y)
    const [lw, lh] = this.labelSize
    // The label hangs off a short diagonal leader, out and up from the node (y up here),
    // like the coordinates in the key visual. It flips to stay inside the frame.
    const lead = 12 * uPx
    let sx = mx >= ocx ? 1 : -1
    let sy = 1
    if (sx > 0 && mx + lead + lw > width) sx = -1
    if (sx < 0 && mx - lead - lw < 0) sx = 1
    if (my + lead + lh > height) sy = -1
    const ex = mx + sx * lead
    const ey = my + sy * lead * 0.75
    // The texture pads the glyphs by its halo; tuck that padding under the leader's end.
    const inset = Math.ceil(labelFontPx(width, height) * 0.8)
    const x0 = sx > 0 ? ex - inset * 0.6 : ex - lw + inset * 0.6
    const y0 = ey - lh / 2
    const leader: [number, number, number, number] = [
      mx + sx * 5.2 * uPx * 0.8,
      my + sy * 5.2 * uPx * 0.6,
      ex - sx * 2 * uPx,
      ey,
    ]

    // Nodes: a hollow ring or two on every orbit, drifting slowly (Kepler-ish: outer is slower).
    const nodes = new Float32Array(MAX_NODES * 4)
    let nodeCount = 0
    const orbits = Math.ceil(s.orbitCount)
    for (let i = 0; i < orbits && nodeCount < MAX_NODES; i++) {
      const fadeIn = Math.min(1, Math.max(0, s.orbitCount - i))
      const per = i === 0 ? 1 : 2
      for (let k = 0; k < per && nodeCount < MAX_NODES; k++) {
        const h = Math.sin((s.seed % 9973) * 0.137 + i * 12.9898 + k * 78.233) * 43758.5453
        const phase = (h - Math.floor(h)) * Math.PI * 2
        const speed = 0.035 / Math.pow(1 + 0.4 * i, 1.5)
        const [nx, ny] = proj.toPx(...orbitPoint(s, i, phase + time * speed))
        if (nx < -20 || ny < -20 || nx > width + 20 || ny > height + 20) continue
        if (Math.hypot(nx - mx, ny - my) < 24 * uPx) continue
        const size = (k === 0 ? 3.4 : 2.6) * uPx
        nodes.set([nx, ny, size, fadeIn], nodeCount * 4)
        nodeCount++
      }
    }
    gl.uniform4fv(cp.u.uNodes!, nodes)
    gl.uniform1i(cp.u.uNodeCount!, nodeCount)
    gl.uniform3f(
      cp.u.uInk!,
      s.palette.base[0] * 0.22,
      s.palette.base[1] * 0.2,
      s.palette.base[2] * 0.26,
    )
    gl.uniform3fv(cp.u.uLabelCol!, LAVENDER)
    gl.uniform4f(cp.u.uLeader!, ...leader)
    // Ornaments clear of the content (ornaments.ts); geometry y-down for the keep-out test.
    const clear = ORNAMENT_CLEARANCE * (width / Math.max(1, f.cssWidth ?? width))
    const tickR = 5.2 * uPx
    const targets = ornamentTargets(
      {
        stars: starPx.map(([x, y], i) => ({
          x,
          y: height - y,
          reach: layout.stars[i]!.size * uPx + 2 * uPx + clear,
        })),
        lines: layout.lines,
        label:
          markAlpha > 0
            ? {
                x: Math.min(x0, mx - tickR) - clear,
                y: height - Math.max(y0 + lh, my + tickR) - clear,
                width: Math.max(x0 + lw, mx + tickR) - Math.min(x0, mx - tickR) + 2 * clear,
                height: Math.max(y0 + lh, my + tickR) - Math.min(y0, my - tickR) + 2 * clear,
              }
            : null,
      },
      f.keepOut ?? [],
    )
    const vis = f.ornamentGate ? f.ornamentGate.step(targets, f.dtMs ?? Infinity) : targets
    const starAlpha = new Float32Array(MAX_STARS)
    starAlpha.set(vis.stars.slice(0, MAX_STARS))
    const lineAlpha = new Float32Array(MAX_LINES)
    lineAlpha.set(vis.lines.slice(0, MAX_LINES))
    gl.uniform1fv(cp.u.uStarAlpha!, starAlpha)
    gl.uniform1fv(cp.u.uLineAlpha!, lineAlpha)

    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.labelTex)
    gl.uniform1i(cp.u.uLabel!, 1)
    gl.uniform4f(cp.u.uMarkRect!, x0, y0, x0 + lw, y0 + lh)
    gl.uniform3f(cp.u.uMarkPt!, mx, my, markAlpha * vis.label)
    gl.bindVertexArray(this.quadVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // Pass 3: commit particles, one instance each up to the tier's cap.
    const cap = f.tier.particleCap
    const lit = Math.min(s.particles, cap)
    const count = Math.ceil(lit)
    if (count > 0 && s.litRatio > 0) {
      const pp = this.particlesProg
      gl.useProgram(pp.program)
      this.setCommon(pp, s, width, height)
      gl.uniform4f(pp.u.uOrbit!, s.orbitCenter.x, s.orbitCenter.y, s.discBase, s.orbitCount)
      gl.uniform2f(pp.u.uOrbitShape!, tiltCos, roll)
      gl.uniform3f(pp.u.uBH!, s.blackHole.x, s.blackHole.y, s.blackHole.radius)
      gl.uniform1f(pp.u.uTime!, time)
      gl.uniform1f(pp.u.uLit!, lit)
      gl.uniform1f(pp.u.uLitRatio!, s.litRatio)
      gl.uniform1f(pp.u.uAgg!, s.particles > cap ? Math.min(3, Math.log2(s.particles / cap)) : 0)
      gl.uniform1f(pp.u.uSize!, 1.7 * uPx)
      gl.uniform3fv(pp.u.uPrimary!, s.palette.primary)
      gl.uniform3fv(pp.u.uAccent!, s.palette.accent)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(this.particleVao)
      gl.drawArraysInstanced(gl.POINTS, 0, 1, count)
      gl.disable(gl.BLEND)
    }
    gl.bindVertexArray(null)
  }

  dispose(): void {
    const gl = this.gl
    if (gl.isContextLost()) return
    gl.deleteProgram(this.field.program)
    gl.deleteProgram(this.halftone.program)
    gl.deleteProgram(this.composite.program)
    gl.deleteProgram(this.particlesProg.program)
    gl.deleteBuffer(this.quad)
    gl.deleteBuffer(this.particleBuf)
    gl.deleteVertexArray(this.quadVao)
    gl.deleteVertexArray(this.particleVao)
    gl.deleteFramebuffer(this.fbo)
    gl.deleteTexture(this.fboTex)
    gl.deleteFramebuffer(this.fieldFbo)
    gl.deleteTexture(this.fieldTex)
    gl.deleteTexture(this.labelTex)
    gl.deleteTexture(this.maskTex)
  }
}
