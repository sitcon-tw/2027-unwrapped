// Library entry (tests and B5). The CLI lives in cli.ts.
export { parseArgs, USAGE, type Command } from './args'
export { runCollect, type CollectOptions, type CollectOutcome } from './collect'
export { runClean, type CleanResult } from './paths'
export { runFinalize, type FinalizeOptions, type FinalizeResult } from './finalize'
export {
  MODULES,
  registerModule,
  type FinalizeContext,
  type FinalizeOutcome,
  type PluggableModule,
} from './modules/registry'
export * from './modules/types'
export { COLLECTOR_NAME, COLLECTOR_VERSION } from './version'
