// Story motion primitives. Everything here moves only transform and opacity
// and derives its timing from the engine's progress, so a paused story freezes.
export { CountUp, countUpEnds, type CountUpProps } from './count-up'
export {
  GUESS_REVEAL,
  type GuessOption,
  type GuessResult,
  GuessThenReveal,
  type GuessThenRevealProps,
} from './guess-then-reveal'
export {
  type KineticGranularity,
  KineticText,
  type KineticTextProps,
  splitKinetic,
} from './kinetic-text'
export { Reveal, type RevealProps } from './reveal'
export { Stagger, type StaggerProps } from './stagger'
export {
  type StoryTimeline,
  StoryTimelineProvider,
  useLocalProgress,
  useStoryTimeline,
} from './timeline-context'
export {
  type EnterExitOptions,
  type EnterExitStyle,
  type EnterVariant,
  useEnterExit,
} from './use-enter-exit'
