import {
  CARD_PIXELS,
  type CardKind,
  type CardSize,
  type CardSpec,
  type CardTemplate,
  type UniverseScene,
} from '@unwrapped/model'

import { renderUniverseOffscreen, type DimRect, MAX_DIM_RECTS } from '@/universe'

import { prepareFonts, type FontPlan } from './fonts'
import { type CardLayout, drawLayout, drawScrims, type DrawEnv, layoutText } from './nodes'

type Kind = CardKind | 'story'

/** A template described as a layout tree (see nodes.ts) instead of imperative drawing. */
export interface LayoutTemplate<K extends Kind = Kind> extends CardTemplate<K> {
  layout(spec: CardSpec<K>, size: CardSize, px: { width: number; height: number }): CardLayout
  /**
   * Async assets the drawing needs (e.g. illustration point lists), loaded before `draw`.
   * renderCard awaits it alongside the background and fonts.
   */
  prepare?(spec: CardSpec<K>): Promise<void>
}

export interface RenderOptions {
  /** Draw safe-area guides and other debug-only primitives. */
  debug?: boolean
  /** Force the static font faces (iOS path) on any device. */
  forceStatic?: boolean
  /** Draw into this canvas (the on-screen preview) instead of a new one. */
  canvas?: HTMLCanvasElement
  /** Background renderer; defaults to the universe (B1). Tests pass a stub. */
  background?: (
    scene: UniverseScene,
    width: number,
    height: number,
    opts: { dim: DimRect[] },
  ) => Promise<CanvasImageSource & { close?: () => void }>
}

let activePlan: FontPlan | null = null

/**
 * The font plan of the card being drawn. Imperative templates call this inside
 * `draw` to build `ctx.font` strings with the same faces the compositor loaded.
 */
export function currentFontPlan(): FontPlan {
  if (!activePlan) throw new Error('compositor: currentFontPlan() outside of draw')
  return activePlan
}

function isLayoutTemplate<K extends Kind>(t: CardTemplate<K>): t is LayoutTemplate<K> {
  return typeof (t as Partial<LayoutTemplate<K>>).layout === 'function'
}

/**
 * Builds a CardTemplate from a layout function: fonts are derived from the
 * layout's text and draw() paints the tree.
 */
export function defineLayoutTemplate<K extends Kind>(def: {
  kind: K
  sizes: readonly CardSize[]
  layout: LayoutTemplate<K>['layout']
  prepare?: LayoutTemplate<K>['prepare']
}): LayoutTemplate<K> {
  return {
    ...def,
    fonts(spec) {
      const size = def.sizes[0] ?? '9x16'
      const { text, weights } = layoutText(def.layout(spec, size, CARD_PIXELS[size]).nodes)
      return weights.map((weight) => ({ family: 'Noto Sans TC', weight, text }))
    },
    draw(ctx, spec, size, px) {
      const env: DrawEnv = { ctx, fonts: currentFontPlan(), ...px, debug: drawDebug }
      drawLayout(env, def.layout(spec, size, px).nodes)
    },
  }
}

let drawDebug = false

function makeCanvas(width: number, height: number, into?: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = into ?? document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/**
 * Draws a card into a canvas and returns it. This canvas is the preview: the
 * page shows it scaled down, and composeCard encodes the same pixels.
 *
 * 1. universe offscreen at full card size, dimmed under the layout's scrims;
 * 2. feathered scrims behind the text blocks;
 * 3. the foreground, after every glyph it uses has loaded.
 */
export async function renderCard<K extends Kind>(
  template: CardTemplate<K>,
  spec: CardSpec<K>,
  size: CardSize,
  opts: RenderOptions = {},
): Promise<HTMLCanvasElement> {
  const px = CARD_PIXELS[size]
  const layout = isLayoutTemplate(template) ? template.layout(spec, size, px) : null
  const scrims = layout?.scrims ?? []
  const dim: DimRect[] = scrims.slice(0, MAX_DIM_RECTS).map((s) => ({
    x: s.x,
    y: s.y,
    width: s.width,
    height: s.height,
    strength: s.strength ?? 0.55,
  }))

  const fontsWanted = template.fonts(spec)
  const text = fontsWanted.map((f) => f.text).join(' ')
  const weights = [...new Set(fontsWanted.map((f) => f.weight))]

  const background =
    opts.background ?? ((scene, w, h, o) => renderUniverseOffscreen(scene, w, h, o))
  const prepared = isLayoutTemplate(template) ? template.prepare?.(spec) : undefined
  const [bitmap, plan] = await Promise.all([
    background(spec.scene, px.width, px.height, { dim }),
    prepareFonts(text, weights, { forceStatic: opts.forceStatic }),
    prepared,
  ])

  const canvas = makeCanvas(px.width, px.height, opts.canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('compositor: no 2D context')
  ctx.drawImage(bitmap, 0, 0, px.width, px.height)
  bitmap.close?.()

  const env: DrawEnv = { ctx, fonts: plan, ...px, debug: opts.debug ?? false }
  drawScrims(env, scrims)

  activePlan = plan
  drawDebug = env.debug
  try {
    template.draw(ctx, spec, size, px)
  } finally {
    activePlan = null
    drawDebug = false
  }
  return canvas
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('compositor: toBlob returned null'))),
      'image/png',
    )
  })
}

/** Universe + template -> PNG (B7). Matches `ComposeCard` in @unwrapped/model. */
export async function composeCard<K extends Kind>(
  template: CardTemplate<K>,
  data: CardSpec<K>,
  size: CardSize,
  opts: RenderOptions = {},
): Promise<Blob> {
  return canvasToPng(await renderCard(template, data, size, opts))
}
