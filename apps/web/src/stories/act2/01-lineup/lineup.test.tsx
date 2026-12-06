import { act2Copy } from '@unwrapped/content/copy/act2'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { renderStory } from '../test-utils'
import { agentLineupStory } from './index'
import { AgentLineup } from './lineup'
import { isSolo, lineup42Text, lineupRangeText, lineupValue, orbitAgents, topModels } from './model'

afterEach(cleanup)

describe('2.1 agent lineup / 2.0 solo', () => {
  it('lists agents busiest first, the top three models and the data range', () => {
    const l = lineupValue(fixtureViewModel('no-github'))!
    expect(orbitAgents(l).map((a) => a.name)).toEqual(['Codex', 'Claude Code'])
    expect(topModels(l)).toEqual(['GPT-5 Codex', 'GPT-5', 'Claude Sonnet'])
    expect(lineupRangeText(l)).toBe(
      act2Copy.lineupRange.text.replace('{from}', '09/01').replace('{to}', '12/05'),
    )
  })

  it('shows the 42nd message only from 42 messages on', () => {
    expect(lineup42Text(fixtureViewModel('full'))).toContain('23:42')
    expect(lineup42Text(fixtureViewModel('sparse'))).toBeNull()
  })

  it('renders one orbit per agent with its name', () => {
    const { container } = renderStory(AgentLineup, fixtureViewModel('full'))
    expect(
      [...container.querySelectorAll('[data-orbit]')].map((g) => g.getAttribute('data-orbit')),
    ).toEqual(['Claude Code', 'Codex'])
    expect(screen.getByText(act2Copy.lineupLabel.text)).toBeTruthy()
  })

  it('renders the solo sentence and no orbits without agent data', () => {
    const vm = fixtureViewModel('no-agent')
    expect(isSolo(vm)).toBe(true)
    const { container } = renderStory(AgentLineup, vm)
    expect(container.textContent).toContain(act2Copy.soloTitle.text)
    expect(container.querySelector('[data-orbit]')).toBeNull()
    expect(agentLineupStory.announce(vm)).toBe(act2Copy.soloTitle.text)
    expect(agentLineupStory.shareFrame!(vm).data.hero).toBe(act2Copy.soloTitle.text)
  })

  it('announces the agents and the session count', () => {
    const text = agentLineupStory.announce(fixtureViewModel('full'))
    expect(text).toContain('Claude Code')
    expect(text).toContain('227')
  })
})

describe('2.1 what the agents did', () => {
  it('turns typed characters into pages and names the top tools', async () => {
    const { didText, lineupValue, pagesText } = await import('./model')
    const l = lineupValue(fixtureViewModel('full'))!
    expect(pagesText(l)).toMatch(/^大約 [\d,]+ 頁 A4$/)
    expect(pagesText({ ...l, charsTyped: 100 })).toBeNull()
    expect(didText({ ...l, tools: [] })).toBeNull()
  })
})
