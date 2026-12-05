// Glyphs for the entry flow's three steps and the agent picker, in the KV's line language
// (24px grid, 1.75px strokes, round caps; see ui/icons.tsx). Decorative: callers give the name.

import type { SVGProps } from 'react'

import {
  type AgentMark,
  claudeCodeMark,
  copilotMark,
  cursorMark,
  geminiMark,
} from '@/assets/agents/marks'

import type { AgentId } from './agents'

type IconProps = SVGProps<SVGSVGElement>

function Line({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  )
}

/** Step 1: your GitHub username, the `@` the field starts with. */
export function AtIcon(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M15.5 8.5v4.75a2.25 2.25 0 0 0 4.5 0V12a8 8 0 1 0-3.5 6.6" />
    </Line>
  )
}

/** Step 2: your agent, on your own computer. */
export function LaptopIcon(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M2.5 19h19M8.5 9.5l2 1.5-2 1.5M12.5 12.5h3" />
    </Line>
  )
}

/** Step 3: unwrap your 2026. */
export function GiftIcon(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3.5" y="8.5" width="17" height="4" rx="1" />
      <path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5C10.5 5 7 4.5 7 6.5S10 8.5 12 8.5zM12 8.5c1.5-3.5 5-4 5-2s-3 2-5 2z" />
    </Line>
  )
}

/** The privacy promise: raw data stays on the computer. */
export function LockIcon(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />
    </Line>
  )
}

export function ClipboardIcon(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="5" y="4.5" width="14" height="16.5" rx="2" />
      <path d="M9 4.5V3.5h6v1M9 4.5a1.5 1.5 0 0 0 1.5 1.5h3A1.5 1.5 0 0 0 15 4.5M8.5 11h7M8.5 15h5" />
    </Line>
  )
}

/** Waiting for the collector. */
export function HourglassIcon(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 5 9 6 9 8.5s-9 3.5-9 8.5M16.5 3.5c0 5-9 6-9 8.5s9 3.5 9 8.5" />
    </Line>
  )
}

/** No agent: a terminal window. */
export function TerminalIcon(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M7 10l3 2.5L7 15M12.5 15h4.5" />
    </Line>
  )
}

/** Any other agent: a chat bubble. */
export function ChatIcon(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      <path d="M8 11h.01M12 11h.01M16 11h.01" />
    </Line>
  )
}

/**
 * Neutral glyph for an agent without a vendored mark (Codex: Simple Icons has none). A ring with
 * a prompt chevron, so it reads as "a coding agent" without borrowing anyone's logo.
 */
export function AgentGlyphIcon(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 9.5l2.5 2.5L9 14.5M13 14.5h2.5" />
    </Line>
  )
}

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
    case 'codex':
      return <AgentGlyphIcon {...props} />
    case 'other':
      return <ChatIcon {...props} />
    case 'terminal':
      return <TerminalIcon {...props} />
  }
}
