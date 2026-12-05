/**
 * LAB ONLY (behind __LAB__): /story driven by a fixture instead of the store,
 * for C2a's evidence. Never shipped.
 *
 * Flags:
 * - `fixture=<role>`   full | no-agent | no-github | quiz-only | sparse
 * - `story=<id>`       play only this story (its act card comes first)
 * - `freeze=<0..1>`    with `story`: render that story still at this progress
 * - `reduced=1`        force reduced motion
 * - `commits=<n>`      override 1.2's commit count (layout checks)
 * - `languages=<n>`    pad 1.3 with extra small languages up to n (layout checks)
 *
 * `window.__storyLab.sharePng(id, size)` renders a story's shareFrame() with
 * the lab template and resolves to a PNG data URL.
 */
import type { StoryDefinition, StoryServices, ViewModel } from '@unwrapped/model'
import { motionValue } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { useReducedMotion, useReducedMotionControl } from '@/app'
import { renderCard } from '@/cards/compositor'
import { StoryTimelineProvider } from '@/motion'
import { stories as registry } from '@/stories/registry'
import { type StoryUniverse, StoryUniverseProvider } from '@/stories/universe-context'
import { useUniverse } from '@/universe/host'

import { StoryPage } from '../story-page'
import { fixtureViewModel, isFixtureRole } from './fixtures'
import { labStoryTemplate } from './share-template'

const offlineServices: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'error', problem: 'lab' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

declare global {
  interface Window {
    __storyLab?: {
      vm: ViewModel
      available: Record<string, boolean>
      sharePng(id: string, size: '9x16' | '4x5'): Promise<string>
    }
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

/** One story held still at `at` progress over the app's universe. */
function FrozenStory({ story, vm, at }: { story: StoryDefinition; vm: ViewModel; at: number }) {
  const reducedMotion = useReducedMotion()
  const scene = useMemo(() => story.scene(vm), [story, vm])
  const host = useUniverse()
  const { ready, setScene, setLitRatio, setDimRects, bodyScreenRect } = host
  const handle = useMemo<StoryUniverse | null>(
    () => (ready ? { setScene, setLitRatio, setDimRects, bodyScreenRect } : null),
    [ready, setScene, setLitRatio, setDimRects, bodyScreenRect],
  )
  const progress = useMemo(() => motionValue(at), [at])
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!ready) return
    setScene(scene, { duration: 0 })
    let live = true
    void Promise.resolve(story.prepare(vm)).finally(() => {
      // Two frames: the story's own effects (lit ratio, label positions) settle.
      requestAnimationFrame(() => requestAnimationFrame(() => live && setSettled(true)))
    })
    return () => {
      live = false
    }
  }, [ready, setScene, scene, story, vm])
  const spec = useMemo(
    () =>
      typeof story.duration === 'number'
        ? ({ kind: 'timed', durationMs: story.duration } as const)
        : ({ kind: 'interactive' } as const),
    [story],
  )
  return (
    <main data-route="story" data-frozen={at} data-ready={settled || undefined}>
      <div className="fixed inset-0 flex h-dvh flex-col overflow-hidden text-cream">
        <div className="relative mx-auto aspect-9/16 h-full max-w-full py-safe px-safe">
          <StoryUniverseProvider value={handle}>
            <StoryTimelineProvider
              progress={progress}
              spec={spec}
              direction={1}
              reducedMotion={reducedMotion}
            >
              <div className="absolute inset-0">
                <story.Component
                  vm={vm}
                  progress={progress}
                  paused
                  active={ready}
                  direction={1}
                  reducedMotion={reducedMotion}
                  onInteractiveDone={() => {}}
                  services={offlineServices}
                />
              </div>
            </StoryTimelineProvider>
          </StoryUniverseProvider>
        </div>
      </div>
    </main>
  )
}

const LAB_LANGUAGES = ['Lua', 'Ruby', 'Kotlin', 'Swift', 'Haskell', 'Elixir', 'Zig', 'Dart']

/** Lab-only overrides for layout checks; the fixture data is otherwise untouched. */
export function withOverrides(
  vm: ViewModel,
  { commits, languages }: { commits: string | null; languages: string | null },
): ViewModel {
  let next = vm
  const y = next['year-in-answers']
  if (commits !== null && y.ok) {
    next = {
      ...next,
      'year-in-answers': { ok: true, value: { ...y.value, commits: Number(commits) } },
    }
  }
  const u = next['universe-composition']
  if (languages !== null && u.ok) {
    const want = Number(languages)
    const planets = [...u.value.planets]
    for (let i = 0; planets.length < want && i < LAB_LANGUAGES.length; i++) {
      planets.push({ languageId: 900 + i, name: LAB_LANGUAGES[i]!, share: 10 })
    }
    next = {
      ...next,
      'universe-composition': {
        ok: true,
        value: {
          ...u.value,
          planets,
          languageCount: planets.length,
          babelFish: planets.length >= 5,
        },
      },
    }
  }
  return next
}

export function StoryLab() {
  const query = useMemo(() => new URLSearchParams(window.location.search), [])
  const role = query.get('fixture')
  const only = query.get('story')
  const freeze = query.get('freeze')
  const { setOverride } = useReducedMotionControl()
  useEffect(() => {
    if (query.get('reduced') === '1') setOverride(true)
  }, [query, setOverride])

  const vm = useMemo(
    () =>
      isFixtureRole(role)
        ? withOverrides(fixtureViewModel(role), {
            commits: query.get('commits'),
            languages: query.get('languages'),
          })
        : null,
    [role, query],
  )
  const stories = useMemo(() => (only ? registry.filter((s) => s.id === only) : registry), [only])
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    if (!vm) return
    window.__storyLab = {
      vm,
      available: Object.fromEntries(registry.map((s) => [s.id, s.available(vm)])),
      async sharePng(id, size) {
        const story = registry.find((s) => s.id === id)
        if (!story?.shareFrame) throw new Error(`no share frame for ${id}`)
        const canvas = await renderCard(labStoryTemplate, story.shareFrame(vm), size)
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'),
        )
        return blobToDataUrl(blob)
      },
    }
    return () => {
      delete window.__storyLab
    }
  }, [vm])

  if (!vm) return null
  const frozen = only && freeze !== null ? registry.find((s) => s.id === only) : undefined
  if (frozen) return <FrozenStory story={frozen} vm={vm} at={Number(freeze)} />
  if (ended) return <main data-route="story" data-ended />
  return (
    <StoryPage
      vm={vm}
      services={offlineServices}
      stories={stories}
      onClose={() => setEnded(true)}
      onEnd={() => setEnded(true)}
    />
  )
}
