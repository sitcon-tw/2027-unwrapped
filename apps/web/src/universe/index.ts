// The universe behind every story and card: a WebGL2 halftone renderer.
export { VI_RGB } from './colors'
export { type DimRect, MAX_DIM_RECTS } from './gl-core'
export { DEMO_SEED, type PresetId, PRESETS } from './presets'
export { QUALITY_TIERS, type QualityTier } from './quality'
export {
  createUniverseRenderer,
  DEFAULT_MARK_LABEL,
  HalftoneUniverse,
  MAX_DPR,
  type OffscreenOptions,
  type UniverseMode,
  type UniverseRendererOptions,
  type UniverseStats,
} from './renderer'
export { renderUniverseOffscreen } from './offscreen'
export { DEFAULT_SCENE_DURATION } from './tween'
export { LEGIBLE_ATTR, SCOPE_ATTR } from './legible'
export { MASK_FEATHER, MASK_PAD, type PxRect, type QuietRect } from './mask'
export { measureFrames, type FrameReport } from './measure'
