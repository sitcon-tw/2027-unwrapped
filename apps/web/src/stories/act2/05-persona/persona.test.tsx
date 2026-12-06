import { act2Copy } from '@unwrapped/content/copy/act2'
import { buildViewModel, type PersonaCode, type QuizResult, type ViewModel } from '@unwrapped/model'
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FIXTURES, fixtureViewModel } from '@/routes/story/lab/fixtures'

import { renderStory } from '../test-utils'
import { agentPersonaStory } from './index'
import { axisFraction, compareLine, compareText, mbtiText, personaValue } from './model'
import { AgentPersona, personaLit } from './persona'

afterEach(cleanup)

/** The full fixture's payload with the given selections and quiz, as the store would build it. */
function vmWith(opts: { selfMbti?: string | null; quiz?: QuizResult | null }): ViewModel {
  const f = FIXTURES.full
  return buildViewModel(f.payload, f.github, opts.quiz ?? null, {
    selections: { selfMbti: opts.selfMbti ?? null },
  })
}

const quiz = (type: PersonaCode): QuizResult => ({ ...(FIXTURES.full.quiz as QuizResult), type })

describe('2.5 agent persona: self-reported MBTI and quiz comparison', () => {
  it('shows neither element when selections hold neither (no empty shell, no placeholder)', () => {
    const vm = vmWith({})
    const p = personaValue(vm)!
    expect(p.selfMbti).toBeNull()
    expect(p.quizCompare).toBeNull()
    const { container } = renderStory(AgentPersona, vm)
    expect(container.querySelector('[data-compare]')).toBeNull()
    expect(container.querySelector('[data-mbti]')).toBeNull()
    expect(container.querySelector('[data-zone="z4"]')).toBeNull()
  })

  it('shows the self-reported MBTI only when it was entered', () => {
    const vm = vmWith({ selfMbti: 'INFP' })
    expect(mbtiText(personaValue(vm)!)).toBe(act2Copy.personaMbti.text.replace('{mbti}', 'INFP'))
    const { container } = renderStory(AgentPersona, vm)
    expect(container.querySelector('[data-mbti]')?.textContent).toContain('INFP')
    expect(container.querySelector('[data-compare]')).toBeNull()
    expect(agentPersonaStory.announce(vm)).toContain('INFP')
  })

  it('puts "you thought / the data says" side by side and underlines the differing letters', () => {
    const vm = vmWith({ quiz: quiz('LDMJ') })
    const p = personaValue(vm)!
    expect(p.code).toBe('HDMI')
    expect(p.quizCompare?.differing).toEqual(['energy', 'process'])
    expect(compareText(p)).toBe(
      act2Copy.personaVsQuiz.text.replace('{quizCode}', 'LDMJ').replace('{code}', 'HDMI'),
    )
    const line = compareLine(p)
    expect(line?.kind).toBe('differ')
    const { container } = renderStory(AgentPersona, vm)
    const compare = container.querySelector('[data-compare="differ"]')!
    expect(compare.textContent).toContain('LDMJ')
    expect(compare.textContent).toContain('HDMI')
    // Two letters differ, underlined in both codes: four marks; the count is never written out.
    const marked = compare.querySelectorAll('.decoration-signal')
    expect([...marked].map((m) => m.textContent)).toEqual(['L', 'J', 'H', 'I'])
  })

  it('says "all four letters right" when the quiz matches', () => {
    const vm = vmWith({ quiz: quiz('HDMI') })
    const { container } = renderStory(AgentPersona, vm)
    expect(container.querySelector('[data-compare="same"]')?.textContent).toBe(
      act2Copy.personaSame.text,
    )
  })

  it('shows both when both exist, and shares them', () => {
    const vm = vmWith({ quiz: quiz('LDMJ'), selfMbti: 'ENTJ' })
    const { container } = renderStory(AgentPersona, vm)
    expect(container.querySelector('[data-compare]')).not.toBeNull()
    expect(container.querySelector('[data-mbti]')).not.toBeNull()
    const clue = agentPersonaStory.shareFrame!(vm).data.clue as string
    expect(clue).toContain('ENTJ')
    expect(clue).toContain('LDMJ')
  })

  it('places dots by permille (data) and by quiz step', () => {
    const p = personaValue(fixtureViewModel('full'))!
    const energy = p.axes[0]
    // The dot sits where the model put the axis (no constant pinned here, so recalibrating the
    // model's scales does not break this test); the full fixture is an H on ENERGY.
    expect(energy.axis).toBe('energy')
    expect(energy.letter).toBe('H')
    if (energy.position.kind !== 'data') throw new Error('full fixture: expected a data position')
    expect(axisFraction(energy)).toBeCloseTo(energy.position.permille / 1000)
    expect(axisFraction(energy)).toBeGreaterThan(0)
    expect(axisFraction(energy)).toBeLessThan(1)
    expect(axisFraction({ ...p.axes[0], position: { kind: 'quiz', highVotes: 2 } })).toBeCloseTo(
      0.625,
    )
  })

  it('flashes every particle once the code lands', () => {
    expect(personaLit(0, false)).toBeLessThan(1)
    expect(personaLit(1400, false)).toBe(1)
    expect(personaLit(9000, false)).toBeLessThan(1)
    expect(personaLit(0, true)).toBe(1)
  })
})

describe('2.5 your own numbers', () => {
  it('backs each axis with the number behind it', async () => {
    const { evidenceText, personaValue } = await import('./model')
    const p = personaValue(fixtureViewModel('full'))!
    expect(evidenceText(p, 'energy')).toMatch(/^每則平均 \d+ 字，每個 session \d+ 則$/)
    expect(evidenceText(p, 'process')).toContain('plan mode')
    expect(evidenceText({ ...p, evidence: null }, 'tone')).toBeNull()
  })
})
