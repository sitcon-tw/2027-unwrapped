// The pure aggregation lives in @unwrapped/codec (agent-features.ts) so the web app can run the
// same code on chat exports read in the browser. Re-exported here under the collector's names.

export {
  aggregateAgents,
  type AgentAggregate,
  type AgentInput,
  type Quoter,
} from '@unwrapped/codec/node'
