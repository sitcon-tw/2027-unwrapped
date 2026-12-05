/**
 * LAB ONLY (behind __LAB__): /story driven by a fixture instead of the store,
 * for C2a's evidence. Never shipped.
 *
 * Flags:
 * - `fixture=<role>`   full | no-agent | no-github | quiz-only | sparse
 * - `story=<id>`       play only this story (its act card comes first)
 * - `freeze=<0..1>`    with `story`: render that story still at this progress
 * - `reduced=1`        force reduced motion
 * - `twin=<state>`     not-joined | waiting | matched | off: mocked online
 *                      services for story 2.6 (default: offline, so 2.6 is skipped)
 *
 * `window.__storyLab.sharePng(id, size)` renders a story's shareFrame() with
 * the lab template and resolves to a PNG data URL.
 */
import type { StoryDefinition, StoryServices, TwinState, ViewModel } from '@unwrapped/model'
import { motionValue } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { useReducedMotion, useReducedMotionControl } from '@/app'
import { renderCard } from '@/cards/compositor'
import { StoryTimelineProvider } from '@/motion'
import { resolveDuration } from '@/stories/engine'
import { stories as registry } from '@/stories/registry'
import { StoryUniverseProvider } from '@/stories/universe-context'

import { StoryPage } from '../story-page'
import { useStoryUniverseCanvas } from '../use-universe'
import { fixtureViewModel, isFixtureRole } from './fixtures'
import { labStoryTemplate } from './share-template'

const LAB_TWIN_STATES = ['not-joined', 'waiting', 'matched', 'off'] as const
type LabTwin = (typeof LAB_TWIN_STATES)[number]

const LAB_MATCH: TwinState = {
  status: 'matched',
  id: 'lab',
  match: { city: 'TXG', giftCommand: 1, similarity: 912 },
}

function labTwinState(flag: LabTwin): TwinState {
  if (flag === 'waiting') return { status: 'waiting', id: 'lab' }
  if (flag === 'matched') return LAB_MATCH
  return { status: 'not-joined' }
}

/** Online services with twins on and no network: joining waits, as a fresh backend would. */
function useLabServices(flag: string | null): StoryServices {
  const twinFlag = (LAB_TWIN_STATES as readonly string[]).includes(flag ?? '')
    ? (flag as LabTwin)
    : null
  const [twin, setTwin] = useState<TwinState>(() => labTwinState(twinFlag ?? 'not-joined'))
  return useMemo(() => {
    if (!twinFlag) return offlineServices
    const set = (state: TwinState) => {
      setTwin(state)
      return Promise.resolve(state)
    }
    return {
      features: {
        cards: true,
        twins: twinFlag !== 'off',
        groups: true,
        questions: true,
        github: true,
      },
      backendStatus: 'online',
      twin,
      joinTwin: () => set({ status: 'waiting', id: 'lab' }),
      declineTwin: () => setTwin({ status: 'declined' }),
      refreshTwin: () => Promise.resolve(twin),
    }
  }, [twinFlag, twin])
}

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

/** One story held still at `at` progress over the real universe. */
function FrozenStory({
  story,
  vm,
  at,
  services,
}: {
  story: StoryDefinition
  vm: ViewModel
  at: number
  services: StoryServices
}) {
  const reducedMotion = useReducedMotion()
  const scene = useMemo(() => story.scene(vm), [story, vm])
  const { canvasRef, renderer, handle } = useStoryUniverseCanvas(scene, reducedMotion)
  const progress = useMemo(() => motionValue(at), [at])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!renderer) return
    renderer.setScene(scene, { duration: 0 })
    let live = true
    void Promise.resolve(story.prepare(vm)).finally(() => {
      // Two frames: the story's own effects (lit ratio, label positions) settle.
      requestAnimationFrame(() => requestAnimationFrame(() => live && setReady(true)))
    })
    return () => {
      live = false
    }
  }, [renderer, scene, story, vm])
  const spec = useMemo(() => {
    const d = resolveDuration(story, vm)
    return d === 'interactive'
      ? ({ kind: 'interactive' } as const)
      : ({ kind: 'timed', durationMs: d } as const)
  }, [story, vm])
  return (
    <main data-route="story" data-frozen={at} data-ready={ready || undefined}>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 h-dvh w-full"
        aria-hidden="true"
        data-universe
      />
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
                  active={renderer !== null}
                  direction={1}
                  reducedMotion={reducedMotion}
                  onInteractiveDone={() => {}}
                  services={services}
                />
              </div>
            </StoryTimelineProvider>
          </StoryUniverseProvider>
        </div>
      </div>
    </main>
  )
}

export function StoryLab() {
  const query = useMemo(() => new URLSearchParams(window.location.search), [])
  const role = query.get('fixture')
  const only = query.get('story')
  const freeze = query.get('freeze')
  const services = useLabServices(query.get('twin'))
  const { setOverride } = useReducedMotionControl()
  useEffect(() => {
    if (query.get('reduced') === '1') setOverride(true)
  }, [query, setOverride])

  const vm = useMemo(() => (isFixtureRole(role) ? fixtureViewModel(role) : null), [role])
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
  if (frozen) return <FrozenStory story={frozen} vm={vm} at={Number(freeze)} services={services} />
  if (ended) return <main data-route="story" data-ended />
  return (
    <StoryPage
      vm={vm}
      services={services}
      stories={stories}
      onClose={() => setEnded(true)}
      onEnd={() => setEnded(true)}
    />
  )
}
