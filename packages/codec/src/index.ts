// SC42 string format: CBOR, deflate-raw, base64url, CRC-32. Shared by web and collector.
//
// This module is platform-neutral (no compression). Import the package root to get the right
// entry for your platform through conditional exports: `node` resolves to ./node.ts (sync and
// async API on zlib), `browser` and everything else to ./browser.ts (async API on Compression
// Streams). `@unwrapped/codec/node` and `@unwrapped/codec/browser` pick one explicitly.

export * from './cbor'
export * from './core'
export * from './schema'
export * from './text'
export { validatePayloadV1, type Issue } from './validate'
export {
  descending,
  gitFeatures,
  isoWeek,
  localTime,
  longestStreak,
  permille,
  weekIndex,
  type Commit as GitCommit,
  type LocalTime,
  type RepoInfo as GitRepoInfo,
} from './git-features'
export { DICT_VERSIONS, modelId, toolId } from './dicts'
export {
  graphemes,
  hasFeeling,
  isConfirm,
  isDetailed,
  isNumberedSpec,
  isOverride,
  isQuestion,
  isShortCorrection,
  isSwear,
  isThanks,
  isWhy,
} from './agent-lexicon'
export {
  AgentAccumulator,
  aggregateAgents,
  type AgentAggregate,
  type AgentInputSink,
  type AgentEvent,
  type AgentInput,
  type AgentSession,
  type AgentSourceData,
  type Quoter,
} from './agent-features'
