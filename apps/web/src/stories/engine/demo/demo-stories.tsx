/**
 * Three demo stories for /lab/stories: two timed act-1 stories and one
 * interactive act-2 story, so a full play-through crosses an act change.
 * Lab-only: never part of the real registry (stories/registry.ts). English
 * strings are fine here (lab, not product copy).
 */
import type {
  StoryDefinition,
  StoryProps,
  UniverseScene,
  ViColor,
  ViewModel,
} from '@unwrapped/model'

import { CountUp, countUpEnds, GuessThenReveal, KineticText, Reveal, Stagger } from '@/motion'
import { storyFrame } from '@/stories/common/share'
import { duration, stagger, timing } from '@/styles/motion'

import { demoViewModel } from './demo-vm'

function demoScene(vm: ViewModel, primary: ViColor, secondary: ViColor): UniverseScene {
  return {
    camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
    nebula: [{ center: { x: 0.2, y: 0.3 }, radius: 0.8, intensity: 0.6, color: primary }],
    planets: [{ center: { x: 0, y: -0.6 }, radius: 0.5, halftone: 0.6, color: secondary }],
    orbits: { count: 3, tilt: 18 },
    blackHole: { center: { x: 0, y: 0 }, radius: 0 },
    particles: 1337,
    palette: { base: 'navy', primary, secondary, accent: 'cream' },
    seed: vm.meta.seed,
    mark042: { orbit: 1, angle: 42 },
  }
}

/** Load the display face before the first frame so no glyph pops in mid-animation. */
async function loadFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  await document.fonts.load('900 1em "Noto Sans TC Variable"')
}

const kicker = 'text-lg font-bold text-cream-muted'
const page = 'flex h-full flex-col gap-6 px-8 pt-28 pb-24'

// ── 1. A year of answers (timed, act 1) ─────────────────────────────────────

const YEAR_HERO_AT = 360

function YearInAnswers({ vm }: StoryProps) {
  const section = vm['year-in-answers']
  if (!section.ok) return null
  const { commits, activeDays } = section.value
  const ends = countUpEnds(commits, YEAR_HERO_AT)
  return (
    <div className={page}>
      <h2 className={kicker}>
        <KineticText text={'A year of\nanswers'} granularity="grapheme" />
      </h2>
      <p className="flex items-baseline gap-3">
        <Reveal inline at={YEAR_HERO_AT} variant="hero" className="text-6xl font-black text-orbit">
          <CountUp value={commits} at={YEAR_HERO_AT} />
        </Reveal>
        <Reveal inline at={ends.label} className="text-xl font-bold">
          commits
        </Reveal>
      </p>
      <Reveal at={ends.label + stagger.item} className="text-lg">
        <CountUp value={activeDays ?? 0} at={ends.label + stagger.item} /> active days
      </Reveal>
    </div>
  )
}

// ── 2. Your universe (timed, act 1) ─────────────────────────────────────────

function UniverseComposition({ vm }: StoryProps) {
  const section = vm['universe-composition']
  if (!section.ok) return null
  const [top, ...rest] = section.value.planets
  if (!top) return null
  const ends = countUpEnds(Math.round(top.share / 10), timing.firstEnter + duration.enter)
  return (
    <div className={page}>
      <h2 className={kicker}>
        <KineticText text={`Your universe:\n${section.value.languageCount} languages`} />
      </h2>
      <Reveal at={timing.firstEnter + duration.enter} variant="hero" className="flex flex-col">
        <span className="text-4xl font-black text-orbit">{top.name}</span>
        <span className="text-6xl font-black">
          <CountUp value={Math.round(top.share / 10)} at={timing.firstEnter + duration.enter} />%
        </span>
      </Reveal>
      <Stagger at={ends.label} className="flex flex-col gap-1 text-lg" itemClassName="flex gap-3">
        {rest.map((planet) => (
          <span key={planet.languageId} className="flex w-full justify-between">
            <span>{planet.name}</span>
            <span className="text-cream-muted tabular-nums">{Math.round(planet.share / 10)}%</span>
          </span>
        ))}
      </Stagger>
      {/* Latin kinetic text (V1 item 3): lines may break only between words. */}
      <p className="text-3xl font-black" data-kinetic-latin>
        <KineticText
          text="So long, and thanks for all the commits."
          granularity="grapheme"
          at={ends.label + stagger.item}
        />
      </p>
    </div>
  )
}

// ── 3. Guess your top complaint (interactive, act 2) ────────────────────────

const ANGER_LABELS: Record<string, string> = {
  I_DIDNT_ASK: 'I did not ask you to change that',
  STILL_BROKEN: 'Still broken',
  SAME_MISTAKE: 'Same mistake again',
  MISUNDERSTOOD: 'You did not get what I meant',
}

function AngerGuess(props: StoryProps) {
  const { vm } = props
  const section = vm['anger-reasons']
  if (!section.ok) return null
  const [top] = section.value.reasons
  if (!top) return null
  const options = [...section.value.reasons]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((r) => ({ id: r.code, label: ANGER_LABELS[r.code] ?? r.code }))
  return (
    <div className={page}>
      <h2 className={kicker}>
        <KineticText text={'What do you tell\nyour agent most?'} />
      </h2>
      <GuessThenReveal
        label="What do you tell your agent most?"
        options={options}
        answerId={top.code}
        onDone={() => props.onInteractiveDone()}
        at={timing.firstEnter + duration.enter}
      >
        {() => (
          <p className="flex items-baseline gap-2 text-lavender">
            <span className="text-5xl font-black">
              <CountUp value={Math.round(top.share / 10)} at={0} phase="reveal" />%
            </span>
            <span className="text-lg font-bold text-cream">of your complaints</span>
          </p>
        )}
      </GuessThenReveal>
    </div>
  )
}

// ── Definitions ─────────────────────────────────────────────────────────────

export const demoStories: readonly StoryDefinition[] = [
  {
    id: 'year-in-answers',
    act: 1,
    duration: 7000,
    available: (vm) => vm['year-in-answers'].ok,
    scene: (vm) => demoScene(vm, 'orbit', 'celestial'),
    prepare: loadFonts,
    Component: YearInAnswers,
    shareFrame: (vm) => {
      const s = vm['year-in-answers']
      return storyFrame('year-in-answers', 1, demoScene(vm, 'orbit', 'celestial'), {
        kicker: 'A year of answers',
        hero: s.ok ? String(s.value.commits) : '',
        heroUnit: 'commits',
      })
    },
    announce: (vm) => {
      const s = vm['year-in-answers']
      return s.ok ? `${s.value.commits} commits` : ''
    },
  },
  {
    id: 'universe-composition',
    act: 1,
    duration: 7000,
    available: (vm) => vm['universe-composition'].ok,
    scene: (vm) => demoScene(vm, 'orbit', 'celestial'),
    prepare: loadFonts,
    Component: UniverseComposition,
    announce: (vm) => {
      const s = vm['universe-composition']
      const top = s.ok ? s.value.planets[0] : undefined
      return top ? `${top.name} ${Math.round(top.share / 10)}%` : ''
    },
  },
  {
    id: 'anger-reasons',
    act: 2,
    duration: 'interactive',
    available: (vm) => vm['anger-reasons'].ok,
    scene: (vm) => demoScene(vm, 'lavender', 'celestial'),
    prepare: loadFonts,
    Component: AngerGuess,
    announce: () => 'What do you tell your agent most?',
  },
]

export { demoViewModel }
