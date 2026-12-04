// Golden SC42 strings pinned by the codec (A1), shared by the flow tests.
import full from '../../../../packages/codec/test/vectors/full.json' with { type: 'json' }
import noAgent from '../../../../packages/codec/test/vectors/no-agent.json' with { type: 'json' }
import sparse from '../../../../packages/codec/test/vectors/sparse.json' with { type: 'json' }

export const GOLDEN = {
  full: full.string,
  noAgent: noAgent.string,
  sparse: sparse.string,
}
