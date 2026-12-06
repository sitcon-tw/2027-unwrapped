// Type contracts and pure functions: payload + GitHubSnapshot -> ViewModel.
export * from './types'
export { buildViewModel, type BuildOptions } from './build'
export { available, availableFor, availableWithServices, skipReason } from './availability'
export { callToAction } from './cta'
export * as calibration from './calibration'
export { seededShuffle } from './util'
export { YEAR as UNWRAPPED_YEAR } from './section'
