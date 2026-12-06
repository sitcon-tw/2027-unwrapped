// The workspace sources this tool reads. tools/calibrate is not a pnpm package (no new lockfile
// importer), so it reaches the codec and the model by relative path; `src/hooks.mjs` lets Node
// resolve their extensionless imports.

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export {
  AgentAxesKey,
  AgentKey,
  decodeSync,
  encodeSync,
  GitKey,
  PayloadInvalidError,
  type AgentModule,
  type DecodeError,
  type Payload,
} from '../../../packages/codec/src/node.ts'
export { axisPosition, transformed } from '../../../packages/model/src/act2.ts'
export {
  celebrityStats,
  celebrityZ,
  reasonsFor,
  userRaw,
} from '../../../packages/model/src/celebrity.ts'
export {
  CELEBRITY_BIAS,
  CELEBRITY_BIAS_BOUND,
  piecewiseLinear,
  SIMILARITY_ANCHORS,
  THRESHOLDS,
  USER_FEATURE_STATS,
  Z_CLAMP,
  similarityPermille,
} from '../../../packages/model/src/calibration.ts'
export {
  celebrities,
  personaAxes,
  type Celebrity,
  type PersonaAxisRule,
} from '../../../packages/model/src/data.ts'
export {
  CELEBRITY_FEATURES,
  type CelebrityFeature,
  type GitHubSnapshot,
} from '../../../packages/model/src/types.ts'

/** Repository root. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const CALIBRATION_TS = 'packages/model/src/calibration.ts'
export const MBTI_JSON = 'packages/content/data/mbti.json'
export const FIXTURES_DIR = 'packages/model/fixtures'
export const FIXTURE_ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
