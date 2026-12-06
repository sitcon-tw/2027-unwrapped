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
const UNNAMED = act1Copy.unnamedRepo.text

/**
 * The full fixture with these repos marked private, as an OAuth `repo` scope login gives them,
 * and no public stand-ins (`publicAlt` / `publicRepos`) unless a test adds them.
 */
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
    'top-project': { ok: true, value: { ...mark(t.value), publicAlt: null } },
    'answer-journeys': {
      ok: true,
      value: { repos: j.value.repos.map(mark), publicRepos: null },
    },
    'time-machine': {
      ok: true,
      value: {
        ...m.value,
        topRepos: m.value.topRepos.map((r) => ({ ...mark(r), publicAlt: null })),
      },
    },
  }
}

const text = (frame: { data: unknown }) => JSON.stringify(frame.data)

describe('share frames and private repos', () => {
  it('1.5: a private top repo gives way to the top public one, numbers included', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    const t = vm['top-project']
    if (!t.ok) throw new Error('fixture')
    const alt = { ...t.value, name: 'nat1an/open-thing', isPrivate: false, share: 7 }
    const swapped: ViewModel = {
      ...vm,
      'top-project': { ok: true, value: { ...t.value, publicAlt: alt } },
    }
    const hidden = topProjectStory.shareFrame!(swapped)
    expect(hidden.data.hero).toBe('nat1an/open-thing')
    expect(text(hidden)).toContain('7')
    expect(text(hidden)).not.toContain('unwrapped-demo')
    expect(topProjectStory.shareFrame!(swapped, { revealPrivate: true }).data.hero).toBe(
      'nat1an/unwrapped-demo',
    )
    expect(sharesPrivateNames(topProjectStory, swapped)).toBe(true)
  })

  it('1.5: with no public repo to show, the private one reads as a private repo', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    expect(topProjectStory.shareFrame!(vm).data.hero).toBe(PRIVATE)
    expect(topProjectStory.shareFrame!(vm, { revealPrivate: true }).data.hero).toBe(
      'nat1an/unwrapped-demo',
    )
  })

  it('1.6: the top public repos replace the list when one is private', () => {
    const vm = withPrivate('nat1an/sitcon-2027-site')
    const j = vm['answer-journeys']
    if (!j.ok) throw new Error('fixture')
    const publicRepos = j.value.repos.filter((r) => !r.isPrivate)
    const swapped: ViewModel = {
      ...vm,
      'answer-journeys': { ok: true, value: { ...j.value, publicRepos } },
    }
    const hidden = text(journeyStory.shareFrame!(swapped))
    expect(hidden).not.toContain('nat1an/sitcon-2027-site')
    expect(hidden).not.toContain(PRIVATE)
    expect(hidden).toContain('nat1an/unwrapped-demo')
    expect(hidden).toContain('nat1an/thesis-notes')
    expect(text(journeyStory.shareFrame!(swapped, { revealPrivate: true }))).toContain(
      'nat1an/sitcon-2027-site',
    )
    expect(sharesPrivateNames(journeyStory, swapped)).toBe(true)
    // Without public stand-ins only the private one is replaced.
    const plain = text(journeyStory.shareFrame!(vm))
    expect(plain).toContain(PRIVATE)
    expect(plain).toContain('nat1an/unwrapped-demo')
  })

  it("1.9: a private year row shows that year's top public repo, or a private repo", () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    const hidden = timeMachineStory.shareFrame!(vm).data.support as string[]
    expect(hidden).toContain(`2026  ${PRIVATE}`)
    expect(hidden.join()).not.toContain('unwrapped-demo')
    expect(hidden).toContain('2025  sitcon-2026-site')
    const shown = timeMachineStory.shareFrame!(vm, { revealPrivate: true }).data.support
    expect(shown).toContain('2026  unwrapped-demo')
    expect(sharesPrivateNames(timeMachineStory, vm)).toBe(true)
    const m = vm['time-machine']
    if (!m.ok) throw new Error('fixture')
    const swapped: ViewModel = {
      ...vm,
      'time-machine': {
        ok: true,
        value: {
          ...m.value,
          topRepos: m.value.topRepos.map((r) =>
            r.isPrivate ? { ...r, publicAlt: { name: 'nat1an/side-quest', commits: 3 } } : r,
          ),
        },
      },
    }
    expect(timeMachineStory.shareFrame!(swapped).data.support).toContain('2026  side-quest')
    // A private repo the frame does not draw (older than its four rows) offers no switch.
    expect(sharesPrivateNames(timeMachineStory, withPrivate('nat1an/hello-world'))).toBe(false)
  })

  it('no private repo: the frame is the same either way, so no switch is offered', () => {
    const vm = fixtureViewModel('full')
    for (const story of [topProjectStory, journeyStory, openSourceStory, timeMachineStory]) {
      expect(text(story.shareFrame!(vm, { revealPrivate: true }))).toBe(text(story.shareFrame!(vm)))
      expect(sharesPrivateNames(story, vm)).toBe(false)
    }
    // A repo nothing could name (local git only) is not called private, here or on screen.
    const unnamed = fixtureViewModel('no-github')
    expect(topProjectStory.shareFrame!(unnamed, { revealPrivate: true }).data.hero).toBe(UNNAMED)
    expect(topProjectStory.announce(unnamed)).toContain(UNNAMED)
    expect(sharesPrivateNames(topProjectStory, unnamed)).toBe(false)
  })

  it('the screen shows the private name, with no private label', () => {
    const vm = withPrivate('nat1an/unwrapped-demo')
    expect(topProjectStory.announce(vm)).toContain('nat1an/unwrapped-demo')
    expect(topProjectStory.announce(vm)).not.toContain(PRIVATE)
    expect(journeyStory.announce(vm)).toContain('nat1an/unwrapped-demo')
    expect(timeMachineStory.announce(vm)).toContain('2026 unwrapped-demo')
  })
})
