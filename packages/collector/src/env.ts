import { AGENT } from './dicts'

/** agents.json id of the coding agent this process runs under, from its environment; 0 = terminal. */
export function detectAgent(env: Readonly<Record<string, string | undefined>>): number {
  if (env.CLAUDECODE === '1' || env.CLAUDE_CODE_ENTRYPOINT) return AGENT.claudeCode
  if (env.CODEX_SANDBOX || env.CODEX_THREAD_ID || env.CODEX_SESSION_ID) return AGENT.codex
  return AGENT.none
}
