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
  renderUniverseOffscreen,
  type UniverseMode,
  type UniverseRendererOptions,
  type UniverseStats,
} from './renderer'
export { DEFAULT_SCENE_DURATION } from './tween'
export { measureFrames, type FrameReport } from './measure'
