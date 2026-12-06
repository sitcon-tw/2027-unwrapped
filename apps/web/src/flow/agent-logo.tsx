// The agent picker's pictures: vendor marks where vendored, else a flow glyph. Its own module so
// the marks load with F3, not with the home page (D2: home JS budget; flow-icons is on home).

import {
  type AgentMark,
  claudeCodeMark,
  clineMark,
  copilotMark,
  cursorMark,
  geminiMark,
  opencodeMark,
  windsurfMark,
} from '@/assets/agents/marks'

import type { AgentId } from './agents'
import { AgentGlyphIcon, ChatIcon, type IconProps, TerminalIcon } from './flow-icons'

function Mark({ mark, ...props }: IconProps & { mark: AgentMark }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      data-mark={mark.slug}
      {...props}
    >
      <path d={mark.path} />
    </svg>
  )
}

/** The picker's picture for each choice: the vendor mark where we have one, else a glyph. */
export function AgentLogo({ agent, ...props }: IconProps & { agent: AgentId }) {
  switch (agent) {
    case 'claude-code':
      return <Mark mark={claudeCodeMark} {...props} />
    case 'gemini':
      return <Mark mark={geminiMark} {...props} />
    case 'cursor':
      return <Mark mark={cursorMark} {...props} />
    case 'copilot':
      return <Mark mark={copilotMark} {...props} />
    case 'windsurf':
      return <Mark mark={windsurfMark} {...props} />
    case 'opencode':
      return <Mark mark={opencodeMark} {...props} />
    case 'cline':
      return <Mark mark={clineMark} {...props} />
    case 'codex':
    case 'antigravity':
    case 'kiro':
      return <AgentGlyphIcon {...props} />
    case 'other':
      return <ChatIcon {...props} />
    case 'terminal':
      return <TerminalIcon {...props} />
  }
}
