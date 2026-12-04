import type { StoryDefinition, StoryServices, UniverseScene } from '@unwrapped/model'
import { useEffect, useMemo, useState } from 'react'

import { useReducedMotionControl } from '@/app'
import { Button, cn, Field, FieldRow, Switch } from '@/ui'

import { StoryPlayer } from '../story-player'
import { demoStories, demoViewModel } from './demo-stories'

const offlineServices: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'error', problem: 'lab' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

function Broken(): never {
  throw new Error('lab: this story fails on purpose')
}

/** A story that throws on render, to show error isolation (`?broken=1`). */
const brokenStory: StoryDefinition = {
  ...demoStories[0]!,
  id: 'tech-age',
  Component: Broken,
  announce: () => 'broken',
}

function params(): URLSearchParams {
  return new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
}

/**
 * /lab/stories: the StoryPlayer with three demo stories built on the A0
 * `full` fixture. Query flags for tests: `open=1` opens at once,
 * `reduced=1` forces reduced motion, `broken=1` inserts a failing story.
 * The universe is a stub that records `setScene` calls.
 */
export function StoriesLab() {
  const query = useMemo(() => params(), [])
  const [open, setOpen] = useState(query.get('open') === '1')
  const [scenes, setScenes] = useState<{ palette: string; duration: number }[]>([])
  const { reduced, systemReduced, setOverride } = useReducedMotionControl()
  useEffect(() => {
    if (query.get('reduced') === '1') setOverride(true)
  }, [query, setOverride])

  const stories = useMemo(() => {
    if (query.get('broken') !== '1') return demoStories
    const [first, ...rest] = demoStories
    return first ? [first, brokenStory, ...rest] : demoStories
  }, [query])

  const universe = useMemo(
    () => ({
      setScene: (scene: UniverseScene, opts: { duration: number }) =>
        setScenes((list) => [...list, { palette: scene.palette.primary, duration: opts.duration }]),
    }),
    [],
  )

  return (
    <main
      data-route="lab-stories"
      data-scene-calls={scenes.map((s) => `${s.palette}:${s.duration}`).join(' ')}
      className="mx-auto flex max-w-xl flex-col gap-8 pt-safe-8 px-safe-5 pb-safe-16"
    >
      {/*
       * Hidden and inert while the player is open: the player is modal and
       * transparent (the universe would sit behind it). Focus returns here on close.
       */}
      <header className={cn('flex flex-col gap-4', open && 'invisible')} inert={open}>
        <p className="type-display text-xs text-cream-muted">SITCON 2027 · UNWRAPPED</p>
        <h1 className="text-4xl font-black">Story player</h1>
        <p className="text-cream-muted">
          Three demo stories from the full fixture: two in act 1, one interactive in act 2.
        </p>
        <Field>
          <FieldRow spread>
            <span>Reduced motion</span>
            <Switch
              checked={reduced}
              onCheckedChange={(checked) => setOverride(checked === systemReduced ? null : checked)}
            />
          </FieldRow>
        </Field>
        <Button variant="primary" onClick={() => setOpen(true)} data-lab-play>
          Play demo
        </Button>
      </header>
      {open ? (
        <StoryPlayer
          stories={stories}
          vm={demoViewModel}
          services={offlineServices}
          universe={universe}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </main>
  )
}
