// F3 agent picker: one tile per agent, a monochrome mark (or neutral glyph) over its name.
// A radio group: Tab lands on the picked tile (or the first), arrow keys move and pick, as in
// any native radio set. The marks only show compatibility (assets/agents/README.md).

import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { AGENTS, type AgentId, isAgentId } from './agents'
import { AgentLogo } from './flow-icons'

/** The name each tile shows (and its accessible name). */
export const AGENT_NAME: Record<AgentId, string> = {
  'claude-code': flowCopy.agentClaudeCode.text,
  codex: flowCopy.agentCodex.text,
  gemini: flowCopy.agentGemini.text,
  cursor: flowCopy.agentCursor.text,
  copilot: flowCopy.agentCopilot.text,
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
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={value}
      onValueChange={(next) => {
        if (isAgentId(next)) onChange(next)
      }}
      data-agent-picker
      className="grid grid-cols-4 gap-2"
    >
      {AGENTS.map((agent) => (
        <Radio.Root
          key={agent}
          value={agent}
          data-agent={agent}
          data-legible
          className="group flex min-h-20 motion-press cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-cream-line bg-cream-wash px-1 py-2 text-center focus-ring motion-state hover:border-cream-muted data-checked:border-celestial data-checked:bg-celestial-wash"
        >
          <AgentLogo
            agent={agent}
            className="size-7 text-cream-muted motion-state group-data-checked:text-cream"
          />
          <span className="text-xs leading-tight font-bold text-cream-muted group-data-checked:text-cream">
            {AGENT_NAME[agent]}
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
