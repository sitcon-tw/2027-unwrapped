// The message classifiers live in @unwrapped/codec (agent-lexicon.ts), shared with the web app.
// Re-exported here under the collector's names.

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
} from '@unwrapped/codec/node'
