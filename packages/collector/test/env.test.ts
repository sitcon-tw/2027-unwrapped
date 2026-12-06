import agents from '@unwrapped/codec/dict/agents.json' with { type: 'json' }
import { describe, expect, it } from 'vitest'

import { AGENT } from '../src/dicts'
import { detectAgent } from '../src/env'

describe('AGENT ids', () => {
  it('match agents.json key for key', () => {
    const camel = (k: string) => k.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
    expect(Object.fromEntries(agents.entries.map((e) => [camel(e.key), e.id]))).toEqual(AGENT)
  })
})

describe('detectAgent', () => {
  const cases: [string, Record<string, string>, number][] = [
    ['terminal', { TERM_PROGRAM: 'vscode' }, AGENT.none],
    ['Claude Code', { CLAUDECODE: '1' }, AGENT.claudeCode],
    ['Codex', { CODEX_SANDBOX: 'seatbelt' }, AGENT.codex],
    ['Gemini CLI', { GEMINI_CLI: '1' }, AGENT.geminiCli],
    ['Qwen Code', { QWEN_CODE: '1' }, AGENT.qwenCode],
    ['Copilot CLI', { COPILOT_CLI: '1' }, AGENT.copilot],
    [
      'VS Code Copilot',
      { AI_AGENT: 'github_copilot_vscode_agent', TERM_PROGRAM: 'vscode' },
      AGENT.copilot,
    ],
    ['opencode', { AGENT: '1', OPENCODE: '1', AI_AGENT: 'opencode' }, AGENT.opencode],
    ['Kilo (also sets OPENCODE)', { AGENT: '1', OPENCODE: '1', KILO: '1' }, AGENT.kiloCode],
    ['Crush', { CRUSH: '1', AGENT: 'crush' }, AGENT.crush],
    ['Goose', { AGENT: 'goose', GOOSE_TERMINAL: '1' }, AGENT.goose],
    ['Cursor agent', { CURSOR_TRACE_ID: 'x', CURSOR_AGENT: '1' }, AGENT.cursor],
    ['Cursor, a person typing', { CURSOR_TRACE_ID: 'x', TERM_PROGRAM: 'vscode' }, AGENT.none],
    ['Grok', { GROK_AGENT: '1' }, AGENT.grok],
    ['Grok profile name is not Grok', { GROK_AGENT: 'reviewer' }, AGENT.none],
    ['Pi', { PI_SESSION_ID: 'abc' }, AGENT.pi],
    ['Cline', { CLINE_ACTIVE: 'true' }, AGENT.cline],
    ['Roo', { ROO_ACTIVE: 'true' }, AGENT.rooCode],
    ['Antigravity', { ANTIGRAVITY_AGENT: '1' }, AGENT.antigravity],
    ['Amazon Q', { AWS_EXECUTION_ENV: 'AmazonQ-For-CLI Version/1.2' }, AGENT.amazonQ],
    ['Zed agent', { ZED_TERM: 'true', GIT_PAGER: 'cat', PAGER: '' }, AGENT.zed],
    ['Zed, a person typing', { ZED_TERM: 'true', TERM_PROGRAM: 'zed' }, AGENT.none],
  ]
  for (const [name, env, id] of cases) it(name, () => expect(detectAgent(env)).toBe(id))
})
