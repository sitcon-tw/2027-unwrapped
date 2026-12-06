// F3 agent picker: one chip per agent, a monochrome mark (or neutral glyph) beside its name.
// Optional and light: one row that scrolls sideways on a phone (the cut-off chip at the edge
// says there is more) and wraps on a wider screen, so the copy button below stays in the first
// screen. A radio group: Tab lands on the picked chip (or the first), arrow keys move and pick,
// as in any native radio set. The marks only show compatibility (assets/agents/README.md).

import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useEffect, useRef } from 'react'

import { AGENTS, type AgentId, isAgentId } from './agents'
import { AgentLogo } from './agent-logo'

/** The name each tile shows (and its accessible name). */
export const AGENT_NAME: Record<AgentId, string> = {
  'claude-code': flowCopy.agentClaudeCode.text,
  codex: flowCopy.agentCodex.text,
  gemini: flowCopy.agentGemini.text,
  cursor: flowCopy.agentCursor.text,
  copilot: flowCopy.agentCopilot.text,
  antigravity: flowCopy.agentAntigravity.text,
  windsurf: flowCopy.agentWindsurf.text,
  opencode: flowCopy.agentOpencode.text,
  kiro: flowCopy.agentKiro.text,
  cline: flowCopy.agentCline.text,
  other: flowCopy.agentOther.text,
  terminal: flowCopy.agentTerminal.text,
}

export function AgentPicker({
  value,
  onChange,
  labelledBy,
}: {
  value: AgentId | null
  onChange: (agent: AgentId) => void
  /** Id of the visible question that names the group. */
  labelledBy: string
}) {
  const row = useRef<HTMLDivElement>(null)
  // A pick kept from earlier in the session may sit past the edge: bring it into the row, once.
  useEffect(() => {
    const el = row.current
    const picked = el?.querySelector<HTMLElement>('[data-checked]')
    if (!el || !picked || el.scrollWidth <= el.clientWidth) return
    el.scrollLeft = picked.offsetLeft - (el.clientWidth - picked.offsetWidth) / 2
  }, [])
  return (
    <RadioGroup
      ref={row}
      aria-labelledby={labelledBy}
      value={value}
      onValueChange={(next) => {
        if (isAgentId(next)) onChange(next)
      }}
      data-agent-picker
      // The 4 px inset keeps the focus ring inside the scrolling row.
      className="relative -m-1 flex gap-2 overflow-x-auto p-1 sm:flex-wrap"
    >
      {AGENTS.map((agent) => (
        <Radio.Root
          key={agent}
          value={agent}
          data-agent={agent}
          data-legible
          className="group flex min-h-11 shrink-0 motion-press cursor-pointer items-center gap-2 rounded-full border border-hairline bg-surface pr-4 pl-3 focus-ring motion-state hover:border-cream-muted data-checked:border-celestial data-checked:bg-celestial-wash"
        >
          <AgentLogo
            agent={agent}
            className="size-5 shrink-0 text-cream-muted motion-state group-data-checked:text-cream"
          />
          <span className="text-sm font-bold whitespace-nowrap text-cream-muted group-data-checked:text-cream">
            {AGENT_NAME[agent]}
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
