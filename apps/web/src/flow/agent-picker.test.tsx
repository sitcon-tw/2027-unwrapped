import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { AgentPicker } from './agent-picker'
import { AGENTS, type AgentId } from './agents'

function Harness({ initial = null }: { initial?: AgentId | null }) {
  const [value, setValue] = useState<AgentId | null>(initial)
  return (
    <>
      <h1 id="q">{flowCopy.promptTitle.text}</h1>
      <AgentPicker value={value} onChange={setValue} labelledBy="q" />
      <output data-testid="value">{value ?? ''}</output>
    </>
  )
}

const radios = () => screen.getAllByRole('radio')
const value = () => screen.getByTestId('value').textContent

describe('AgentPicker', () => {
  afterEach(cleanup)

  it('is a radio group named by the question, one radio per agent, by name', () => {
    render(<Harness />)
    expect(screen.getByRole('radiogroup', { name: flowCopy.promptTitle.text })).toBeTruthy()
    expect(radios()).toHaveLength(AGENTS.length)
    for (const name of [
      flowCopy.agentClaudeCode.text,
      flowCopy.agentCodex.text,
      flowCopy.agentGemini.text,
      flowCopy.agentCursor.text,
      flowCopy.agentCopilot.text,
      flowCopy.agentAntigravity.text,
      flowCopy.agentWindsurf.text,
      flowCopy.agentOpencode.text,
      flowCopy.agentKiro.text,
      flowCopy.agentCline.text,
      flowCopy.agentOther.text,
      flowCopy.agentTerminal.text,
    ]) {
      expect(screen.getByRole('radio', { name })).toBeTruthy()
    }
  })

  it('picks with a click and shows the pick as checked', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('radio', { name: flowCopy.agentCodex.text }))
    expect(value()).toBe('codex')
    expect(
      screen.getByRole('radio', { name: flowCopy.agentCodex.text }).getAttribute('aria-checked'),
    ).toBe('true')
  })

  // Arrow-key movement needs real layout (Base UI's composite); e2e/u1-onboarding.spec.ts covers it.

  it('preselects the terminal for the no-agent entry', () => {
    render(<Harness initial="terminal" />)
    expect(
      screen.getByRole('radio', { name: flowCopy.agentTerminal.text }).getAttribute('aria-checked'),
    ).toBe('true')
  })
})
