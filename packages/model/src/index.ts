// Type contracts and pure functions: payload + GitHubSnapshot -> ViewModel.
export * from './types'
export { buildViewModel, type BuildOptions } from './build'
export { available, availableFor, availableWithServices, skipReason } from './availability'
export { callToAction } from './cta'
export * as calibration from './calibration'
export { seededShuffle } from './util'
export { YEAR as UNWRAPPED_YEAR } from './section'
export {
  clip,
  extractObject,
  MEMORY_LIMITS,
  MEMORY_MARKER,
  MEMORY_MAX_CHARS,
  memoryStoryCount,
  parseMemoryReport,
  PEAK_SLOTS,
  stringLeaves,
  type MemoryParseError,
  type MemoryParseOptions,
  type MemoryParseResult,
  type MemoryRecall,
  type MemoryReport,
  type PeakSlot,
} from './memory'
export { mergeAgentModules, mergeWebExport } from './merge'
