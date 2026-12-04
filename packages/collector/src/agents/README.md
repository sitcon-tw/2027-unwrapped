# Agent adapters

The agent module reads each coding agent's local logs through an adapter and computes the
payload (`docs/contracts/payload.cddl`, key 2) from one normalized model, so a new agent only
needs a reader.

## Adding an agent

1. Make sure the agent has an id in `packages/codec/dict/agents.json` and its transcript source
   has a code in `codes.json` `source` (ask the coordinator; A0 owns the dictionaries). Until it
   has its own source code, use `OTHER_AGENT` (8).
2. Write `src/agents/<agent>.ts` exporting an `AgentAdapter` (`types.ts`):

   ```ts
   export const myAgent: AgentAdapter = {
     agent: 3, // agents.json id
     async read(ctx) {
       return { sessions, history: [] }
     },
   }
   ```

   - One `AgentSession` per conversation. `human: false` for subagent or reviewer threads (their
     tool calls still count; their messages and replies do not).
   - Events, in file order: `human` (text the person typed, with epoch seconds and the UTC
     offset; use `machineOffset(at)` when the log stores UTC), `reply` (one per assistant API
     message, with the raw model id), `tool` (tool name only), `interrupt`.
   - Set `plan` when the session used a planning mode.
   - Deduplicate inside the adapter (record ids, turn ids, message ids) so resumed or copied
     logs count once.
   - `history` holds extra prompt timestamps outside the transcripts, for agents that keep a
     longer prompt history than transcripts. Read timestamps only.
   - Add every working directory you see to `ctx.agentCwds`; git repo discovery uses them.

3. Register it in `AGENT_ADAPTERS` (`index.ts`) and map its source code in `TRANSCRIPT_SOURCE`.
4. Add fixture logs under `test/fixtures/home/` and extend the e2e expectations.

## Rules

- Stream files with `lines()` from `src/jsonl.ts`; it skips files over 50 MB.
- Read only the fields you need. Never read tool inputs or results, request dumps, titles or file
  snapshots. The Claude Code adapter shows the pattern: it skips forbidden record types before
  parsing and drops forbidden keys in the JSON reviver.
- Never throw. Report a failed source with `ctx.warn(kind, what)`; the message names a category
  of source, never a path.
- Text stays in memory. Only counts computed in `aggregate.ts` reach the payload; B5's semantic
  sampling receives typed messages through `ctx.shared.humanMessages`.
