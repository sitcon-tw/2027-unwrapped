import { AGENT } from './dicts'

type Env = Readonly<Record<string, string | undefined>>

/**
 * `AI_AGENT` values, the cross-agent convention a few agents already set. Matched on the
 * lower-cased value's prefix, so `github_copilot_vscode_agent` is Copilot.
 */
const AI_AGENT: [RegExp, number][] = [
  [/^claude/, AGENT.claudeCode],
  [/^codex/, AGENT.codex],
  [/^gemini/, AGENT.geminiCli],
  [/^cursor/, AGENT.cursor],
  [/^(github_)?copilot/, AGENT.copilot],
  [/^opencode/, AGENT.opencode],
  [/^kilo/, AGENT.kiloCode],
  [/^crush/, AGENT.crush],
  [/^goose/, AGENT.goose],
  [/^qwen/, AGENT.qwenCode],
  [/^(factory|droid)/, AGENT.factoryDroid],
  [/^amp/, AGENT.amp],
  [/^cline/, AGENT.cline],
  [/^roo/, AGENT.rooCode],
  [/^kiro/, AGENT.kiro],
  [/^windsurf|^codeium/, AGENT.windsurf],
  [/^antigravity/, AGENT.antigravity],
  [/^zed/, AGENT.zed],
  [/^kimi/, AGENT.kimiCode],
  [/^grok/, AGENT.grok],
  [/^augment|^auggie/, AGENT.augment],
  [/^(mistral|vibe)/, AGENT.mistralVibe],
]

/**
 * agents.json id of the coding agent this process runs under, from its environment; 0 = terminal.
 *
 * Each agent marks the shells it spawns differently (sources: each agent's shell tool, or the
 * public agent-detection libraries for closed-source ones). Agent-specific markers are checked
 * before generic ones: Kilo also sets OPENCODE=1, every VS Code fork sets TERM_PROGRAM=vscode,
 * and Cursor sets CURSOR_TRACE_ID even in terminals a person types into, so that one only counts
 * together with an agent-only marker.
 */
export function detectAgent(env: Env): number {
  const set = (k: string) => env[k] !== undefined && env[k] !== '' && env[k] !== '0'

  if (env.CLAUDECODE === '1' || env.CLAUDE_CODE_ENTRYPOINT) return AGENT.claudeCode
  if (env.CODEX_SANDBOX || env.CODEX_THREAD_ID || env.CODEX_SESSION_ID) return AGENT.codex

  if (set('KILO')) return AGENT.kiloCode
  if (set('CRUSH')) return AGENT.crush
  if (env.AGENT === 'goose' || set('GOOSE_TERMINAL')) return AGENT.goose

  const ai = env.AI_AGENT?.toLowerCase()
  if (ai) for (const [re, id] of AI_AGENT) if (re.test(ai)) return id

  if (set('OPENCODE') || set('OPENCODE_SESSION_ID')) return AGENT.opencode
  if (set('GEMINI_CLI')) return AGENT.geminiCli
  if (set('QWEN_CODE')) return AGENT.qwenCode
  if (set('COPILOT_CLI') || set('COPILOT_AGENT_SESSION_ID') || set('COPILOT_AGENT'))
    return AGENT.copilot
  if (
    set('CURSOR_AGENT') ||
    env.CURSOR_EXTENSION_HOST_ROLE === 'agent-exec' ||
    (set('CURSOR_TRACE_ID') && env.PAGER === 'head -n 10000 | cat')
  )
    return AGENT.cursor
  if (env.GROK_AGENT === '1') return AGENT.grok
  if (set('KIMI_CODE_SESSION_ID')) return AGENT.kimiCode
  if (set('PI_SESSION_ID')) return AGENT.pi
  if (set('AMP_THREAD_ID')) return AGENT.amp
  if (set('CLINE_ACTIVE')) return AGENT.cline
  if (set('ROO_ACTIVE')) return AGENT.rooCode
  if (set('ANTIGRAVITY_AGENT')) return AGENT.antigravity
  if (env.AWS_EXECUTION_ENV?.includes('AmazonQ-For-CLI')) return AGENT.amazonQ
  if (env.AWS_EXECUTION_ENV?.includes('Kiro')) return AGENT.kiro
  // Zed's agent terminals: Zed terminal plus the pager overrides only its agent sets.
  if (env.ZED_TERM === 'true' && env.GIT_PAGER === 'cat' && env.PAGER === '') return AGENT.zed
  if (set('CODEIUM_EDITOR_APP_ROOT')) return AGENT.windsurf
  return AGENT.none
}
