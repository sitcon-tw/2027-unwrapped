import { act1Copy } from '@unwrapped/content/copy/act1'
import type { ViewModel } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { sharesPrivateNames } from '@/stories/engine/story-share'

import { topProjectStory } from './05-top-project'
import { journeyStory } from './06-journey'
import { openSourceStory } from './08-open-source'
import { timeMachineStory } from './09-time-machine'

const PRIVATE = act1Copy.privateRepo.text

/** The full fixture with these repos marked private, as an OAuth `repo` scope login gives them. */
function withPrivate(...names: string[]): ViewModel {
  const vm = fixtureViewModel('full')
  const t = vm['top-project']
  const j = vm['answer-journeys']
  const m = vm['time-machine']
  if (!t.ok || !j.ok || !m.ok) throw new Error('fixture')
  const mark = <R extends { name: string | null }>(r: R) => ({
    ...r,
    isPrivate: r.name !== null && names.includes(r.name),
  })
  return {
    ...vm,
    'top-project': { ok: true, value: mark(t.value) },
    'answer-journeys': { ok: true, value: { repos: j.value.repos.map(mark) } },
    'time-machine': { ok: true, value: { ...m.value, topRepos: m.value.topRepos.map(mark) } },
  }
}

const text = (frame: { data: unknown }) => JSON.stringify(frame.data)

describe('share frames and private repo names', () => {
  it('1.5: the name is hidden by default and drawn when revealed', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    expect(topProjectStory.shareFrame!(vm).data.hero).toBe(PRIVATE)
    expect(topProjectStory.shareFrame!(vm, { revealPrivate: false }).data.hero).toBe(PRIVATE)
    expect(topProjectStory.shareFrame!(vm, { revealPrivate: true }).data.hero).toBe(
      'nat1an/unwrapped-demo',
    )
    expect(sharesPrivateNames(topProjectStory, vm)).toBe(true)
  })

  it('1.6: only the private repo is replaced; public ones keep their names', () => {
    const vm = withPrivate('nat1an/sitcon-2027-site')
    const hidden = text(journeyStory.shareFrame!(vm))
    expect(hidden).not.toContain('nat1an/sitcon-2027-site')
    expect(hidden).toContain(PRIVATE)
    expect(hidden).toContain('nat1an/unwrapped-demo')
    expect(hidden).toContain('nat1an/thesis-notes')
    expect(text(journeyStory.shareFrame!(vm, { revealPrivate: true }))).toContain(
      'nat1an/sitcon-2027-site',
    )
    expect(sharesPrivateNames(journeyStory, vm)).toBe(true)
  })

  it('1.9: a private year row reads as a private repo, without its owner either', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    const hidden = timeMachineStory.shareFrame!(vm).data.support as string[]
    expect(hidden).toContain(`2026  ${PRIVATE}`)
    expect(hidden.join()).not.toContain('unwrapped-demo')
    expect(hidden).toContain('2025  sitcon-2026-site')
    const shown = timeMachineStory.shareFrame!(vm, { revealPrivate: true }).data.support
    expect(shown).toContain('2026  unwrapped-demo')
    expect(sharesPrivateNames(timeMachineStory, vm)).toBe(true)
    // A private repo the frame does not draw (older than its four rows) offers no switch.
    expect(sharesPrivateNames(timeMachineStory, withPrivate('nat1an/hello-world'))).toBe(false)
  })

  it('no private repo: the frame is the same either way, so no switch is offered', () => {
    const vm = fixtureViewModel('full')
    for (const story of [topProjectStory, journeyStory, openSourceStory, timeMachineStory]) {
      expect(text(story.shareFrame!(vm, { revealPrivate: true }))).toBe(text(story.shareFrame!(vm)))
      expect(sharesPrivateNames(story, vm)).toBe(false)
    }
    // A repo GitHub could not name is never drawn: nothing to reveal.
    const unnamed = fixtureViewModel('no-github')
    expect(topProjectStory.shareFrame!(unnamed, { revealPrivate: true }).data.hero).toBe(PRIVATE)
    expect(sharesPrivateNames(topProjectStory, unnamed)).toBe(false)
  })

  it('the screen still shows the private name (only the user sees it)', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    expect(topProjectStory.announce(vm)).toContain('nat1an/unwrapped-demo')
    expect(journeyStory.announce(vm)).toContain('nat1an/unwrapped-demo')
    expect(timeMachineStory.announce(vm)).toContain('2026 unwrapped-demo')
  })
})
