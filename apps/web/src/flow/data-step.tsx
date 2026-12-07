import { useNavigate } from '@tanstack/react-router'
import { GitKey, PayloadKey } from '@unwrapped/codec'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { buildViewModel } from '@unwrapped/model'
import { m, useMotionValue } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { storyMusic } from '@/audio/story-music'
import { store, updateSlice, useStore } from '@/data/store'
import { duration } from '@/styles/motion'
import { Button, Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/ui'
import { useUniverse } from '@/universe/host'

import { type DataGroup, dataGroups, type FieldValue, rawView, verdictAgentName } from './data-view'
import { BrowserOnlyNote } from './browser-only-note'
import { StepBar } from './flow-steps'
import { dataScene, fallInScene } from './scenes'
import { flowStore } from './state'
import { Enter, useFlowScene, usePageExit } from './ui'

/**
 * F5 這是你交出的全部資料 (storyboard §F5): everything the string holds, before any story.
 * `onNext` is there when more of the flow follows (the web AI part): the button goes on to it
 * instead of falling into the stories.
 */
export function DataStep({ onBack, onNext }: { onBack: () => void; onNext?: () => void }) {
  const payload = useStore((s) => s.payload.payload)
  const raw = useStore((s) => s.payload.raw)
  const nickname = useStore((s) => s.payload.nickname)
  const github = useStore((s) => s.github.snapshot)
  const navigate = useNavigate()
  const universe = useUniverse()
  const { visible, leave, Presence } = usePageExit()
  const [leaving, setLeaving] = useState(false)

  const seed = useMemo(
    () => (payload ? buildViewModel(payload, github, { nickname }).meta.seed : 0),
    [payload, github, nickname],
  )
  const commits = payload?.[PayloadKey.git]?.[GitKey.commits] ?? 0
  const scene = useMemo(() => dataScene(commits, seed), [commits, seed])
  useFlowScene(scene)

  // The morph: the foreground leaves, the universe falls into the galaxy over duration.morph,
  // then P0 takes over the same canvas.
  useEffect(() => {
    if (!leaving) return
    universe.setScene(fallInScene(scene), { duration: duration.morph })
    const timer = window.setTimeout(() => void navigate({ to: '/story' }), duration.morph)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the morph starts
  }, [leaving])

  if (!payload || !raw) return null
  const groups = dataGroups(payload)
  const agent = verdictAgentName(payload)
  const { prefix, json } = rawView(payload, raw)

  const start = () => {
    if (onNext) {
      onNext()
      return
    }
    // GitHub switched off: its data does not go into the stories.
    if (!flowStore.getState().modules.github && store.getState().github.snapshot) {
      updateSlice('github', { snapshot: null, status: 'idle' })
    }
    // Inside the tap: iOS only lets a gesture start audio. The track loads during the morph.
    storyMusic.unlock()
    leave(() => undefined)
    setLeaving(true)
  }

  return (
    <div className="flex flex-1 flex-col">
      <Presence>
        {visible && (
          <div key="data" className="flex flex-1 flex-col">
            <Enter at={0} className="mt-2">
              <h1 data-legible className="text-2xl font-black text-cream">
                {flowCopy.dataTitle.text}
              </h1>
            </Enter>
            {agent && (
              <Enter at={120} className="mt-1">
                <p data-legible className="text-sm text-cream-muted">
                  {flowCopy.dataAgent.text.replace('{agent}', agent)}
                </p>
              </Enter>
            )}

            <div className="mt-6 flex flex-col gap-6">
              {groups.map((group, i) => (
                <Enter key={group.module} as="section" at={200 + i * 60}>
                  <GroupView group={group} />
                </Enter>
              ))}
              <Enter at={200 + groups.length * 60}>
                <Collapsible data-legible>
                  <CollapsibleTrigger>{flowCopy.dataRaw.text}</CollapsibleTrigger>
                  <CollapsiblePanel>
                    <pre
                      className="max-h-80 overflow-auto rounded-md border border-hairline bg-surface p-3 text-xs break-all whitespace-pre-wrap"
                      data-raw
                      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                      tabIndex={0}
                    >
                      <RawPrefix prefix={prefix} />
                      {'\n'}
                      {json}
                    </pre>
                  </CollapsiblePanel>
                </Collapsible>
              </Enter>
            </div>

            <div className="flex-1" />
            <StepBar at={400} note={<BrowserOnlyNote />}>
              <Button variant="secondary" size="lg" onClick={onBack}>
                {flowCopy.back.text}
              </Button>
              <Button variant="accent" size="lg" onClick={start}>
                {onNext ? flowCopy.next.text : flowCopy.dataStart.text}
              </Button>
            </StepBar>
          </div>
        )}
      </Presence>
    </div>
  )
}

/** `SC42.1` with the 42 faintly brighter: a clue, never explained. */
function RawPrefix({ prefix }: { prefix: string }) {
  const at = prefix.indexOf('42')
  if (at < 0) return <span className="text-cream-muted">{prefix}</span>
  return (
    <span className="text-cream-muted">
      {prefix.slice(0, at)}
      <span className="text-cream">42</span>
      {prefix.slice(at + 2)}
    </span>
  )
}

function GroupView({ group }: { group: DataGroup }) {
  const id = `data-${group.module}`
  return (
    <div aria-labelledby={id} data-group={group.module} data-legible>
      <div className="flex items-baseline justify-between gap-3 border-b border-cream-line pb-1">
        <h2 id={id} className="text-lg font-bold text-cream">
          {flowCopy[group.title].text}
        </h2>
        {group.range && (
          <span className="text-xs text-cream-muted tabular-nums">{group.range}</span>
        )}
      </div>
      <dl className="mt-2 flex flex-col gap-2">
        {group.fields.map((f, i) => (
          <div key={`${f.label}-${i}`} className="flex flex-col gap-1">
            <dt className="text-sm text-cream-muted">{flowCopy[f.label].text}</dt>
            <dd className="text-base text-cream">
              <Value value={f.value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Value({ value }: { value: FieldValue }) {
  switch (value.kind) {
    case 'number':
      return <span className="font-bold tabular-nums">{value.text}</span>
    case 'list':
      if (value.items.length === 0) return <span className="text-cream-muted">0</span>
      return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {value.items.map((item, i) => (
            <li key={`${item.name}-${i}`} className="text-sm">
              {item.name} <span className="font-bold tabular-nums">{item.value}</span>
            </li>
          ))}
        </ul>
      )
    case 'quotes':
      return (
        <ul className="flex flex-col gap-1">
          {value.items.map((q, i) => (
            // Untrusted text: React escapes it; length is capped by the codec's schema.
            <li key={i} className="text-sm break-words">
              {q}
            </li>
          ))}
        </ul>
      )
    case 'histogram':
      return <Histogram counts={value.counts} />
  }
}

/** 24 hourly bars, heights as scaleY (transform only). */
function Histogram({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts)
  return (
    <div className="flex h-10 items-end gap-px" role="img" aria-label={counts.join(' ')}>
      {counts.map((n, i) => (
        <Bar key={i} ratio={n / max} />
      ))}
    </div>
  )
}

function Bar({ ratio }: { ratio: number }) {
  const scaleY = useMotionValue(Math.max(ratio, 0.04))
  return <m.span className="h-full flex-1 origin-bottom bg-celestial" style={{ scaleY }} />
}
