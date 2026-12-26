// Helpers shared by story folders (C2a owns these files; others add, not edit).
export { AgentMark } from './agent-mark'
export { clockTime, fill, formatNumber, momentVars, pad2, percent } from './format'
export { preloadStoryText } from './fonts'
export {
  ACT_PALETTE,
  actScene,
  commitParticles,
  LANGUAGE_PLANET_SLOTS,
  languagePlanets,
  planetRadius,
  type SceneOptions,
} from './scene'
export { publicFirst, sharedRepoName, storyFrame, type StoryFrameContent } from './share'
export { FitColumn, type FitColumnProps } from './fit-column'
export { StoryStage, type StoryStageProps } from './stage'
export { useProgressEffect } from './use-progress-effect'
export { useTextDim, ZONE_DIM } from './use-dim'
export {
  HEADLINE_SIZES,
  Headline,
  type HeadlineProps,
  type HeadlineSize,
  hasOrphan,
  lineLengths,
  ORPHAN_MAX,
} from './headline'
