import type { StoryDefinition, StoryId } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { glide, StoryMusic, TRACK, wrapPosition } from '@/audio/story-music'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { stories } from '@/stories/registry'

import { CARD_COMMIT_LAG_S, musicCue } from './music-cue'
import { buildPlaylist, type PlayerItem } from './playlist'

function story(id: StoryId, act: 0 | 1, duration: StoryDefinition['duration']): StoryDefinition {
  return {
    id,
    act,
    duration,
    available: () => true,
    scene: () => {
      throw new Error('unused')
    },
    prepare: () => Promise.resolve(),
    Component: () => null,
    announce: () => id,
  }
}

const playlist = (list: StoryDefinition[]): PlayerItem[] =>
  buildPlaylist(list, fixtureViewModel('full'))

describe('musicCue', () => {
  it('lands the drop on the act 1 card in the real playlist (the 5s prologue starts it 1.185s early)', () => {
    const items = buildPlaylist(stories, fixtureViewModel('full'))
    const card = items.findIndex((i) => i.kind === 'act' && i.act === 1)
    expect(items[0]?.key).toBe('prologue-computing')
    expect(musicCue(items, 0)).toBeCloseTo(TRACK.dropS - 5 - CARD_COMMIT_LAG_S, 6)
    expect(musicCue(items, card)).toBe(TRACK.dropS)
    expect(musicCue(items, card + 1)).toBeNull()
  })

  it('counts down every timed item before the card', () => {
    const items = playlist([
      story('prologue-computing', 0, 2000),
      story('first-answer', 0, 1000),
      story('year-in-answers', 1, 6000),
    ])
    expect(musicCue(items, 0)).toBeCloseTo(TRACK.dropS - 3 - CARD_COMMIT_LAG_S, 6)
    expect(musicCue(items, 1)).toBeCloseTo(TRACK.dropS - 1 - CARD_COMMIT_LAG_S, 6)
  })

  it('leaves an interactive lead-in to the card', () => {
    const items = playlist([
      story('prologue-computing', 0, 'interactive'),
      story('year-in-answers', 1, 6000),
    ])
    expect(musicCue(items, 0)).toBeNull()
    expect(musicCue(items, 1)).toBe(TRACK.dropS)
  })
})

describe('StoryMusic playhead', () => {
  it('wraps past the outro back to the drop', () => {
    const loop = TRACK.loopEndS - TRACK.dropS
    expect(wrapPosition(50)).toBe(50)
    expect(wrapPosition(TRACK.loopEndS)).toBeCloseTo(TRACK.dropS, 6)
    expect(wrapPosition(TRACK.loopEndS + 2 * loop + 1)).toBeCloseTo(TRACK.dropS + 1, 6)
  })

  it('runs without audio, freezes while held, and trims the intro only past the tolerance', () => {
    let now = 0
    const music = new StoryMusic('unused.mp3', () => now)
    expect(music.position()).toBeNull()

    music.playIntro(-1.185)
    now = 1000
    expect(music.position()).toBeCloseTo(-0.185, 6)

    music.hold(true)
    now = 4000
    expect(music.position()).toBeCloseTo(-0.185, 6)
    music.hold(false)
    now = 5185
    expect(music.position()).toBeCloseTo(1, 6)

    music.alignIntro(1.03)
    expect(music.position()).toBeCloseTo(1, 6)
    music.alignIntro(1.2)
    expect(music.position()).toBeCloseTo(1.2, 6)
    // Measured at an earlier frame timestamp: the restart accounts for the time since.
    music.alignIntro(0.5, 0.05, now - 100)
    expect(music.position()).toBeCloseTo(0.6, 6)
  })

  it('plays through the drop; the card leaves a near drop alone and starts an early one', () => {
    let now = 0
    const music = new StoryMusic('unused.mp3', () => now)
    // The card a frame late: the music plays on, untouched.
    music.playIntro(TRACK.dropS - 0.5)
    now = 530
    expect(music.position()).toBeCloseTo(TRACK.dropS + 0.03, 6)
    music.drop()
    expect(music.position()).toBeCloseTo(TRACK.dropS + 0.03, 6)

    // The card early: the hit starts now.
    music.playIntro(TRACK.dropS - 0.5)
    now += 400
    music.drop()
    expect(music.position()).toBe(TRACK.dropS)

    // Far past it (a stalled page): back to the downbeat.
    music.playIntro(TRACK.dropS - 0.5)
    now += 1000
    music.drop()
    expect(music.position()).toBe(TRACK.dropS)

    now += 250
    music.ensurePlaying(0)
    expect(music.position()).toBeCloseTo(TRACK.dropS + 0.25, 6)
    music.stop()
    expect(music.position()).toBeNull()
  })

  it('loops the quiet outro before the recap, and hands over to the stories', () => {
    let now = 0
    const music = new StoryMusic('unused.mp3', () => now)
    music.playAmbient()
    const loop = TRACK.ambientEndS - TRACK.ambientStartS
    now = (loop + 1) * 1000
    expect(music.position()).toBeCloseTo(TRACK.ambientStartS + 1, 6)
    // Already looping: a second call changes nothing.
    music.playAmbient()
    expect(music.position()).toBeCloseTo(TRACK.ambientStartS + 1, 6)

    // The prologue takes over: the intro, then the band; stopAmbient leaves them alone.
    music.playIntro(-1.185)
    expect(music.position()).toBeCloseTo(-1.185, 6)
    music.stopAmbient()
    expect(music.position()).toBeCloseTo(-1.185, 6)

    music.playAmbient()
    music.ensurePlaying(TRACK.dropS)
    expect(music.position()).toBeCloseTo(TRACK.dropS, 6)
    music.playAmbient()
    music.stopAmbient()
    expect(music.position()).toBeNull()
  })
})

describe('glide', () => {
  function param(value: number) {
    const calls: { curve?: number[]; at?: number; seconds?: number; ramp?: number }[] = []
    const p = {
      value,
      cancelScheduledValues: () => p,
      setValueAtTime: () => p,
      linearRampToValueAtTime: (to: number) => (calls.push({ ramp: to }), p),
      setValueCurveAtTime: (curve: Float32Array, at: number, seconds: number) => (
        calls.push({ curve: [...curve], at, seconds }),
        p
      ),
    }
    return { p: p as unknown as AudioParam, calls }
  }

  it('fades on an equal-power curve from where the param is to the target', () => {
    const up = param(0)
    glide(up.p, 1, 3, 10)
    const rise = up.calls[0]?.curve ?? []
    expect(rise[0]).toBe(0)
    expect(rise.at(-1)).toBeCloseTo(1, 6)
    // A sine quarter: past half power at the midpoint, rising all the way.
    expect(rise[32]).toBeGreaterThan(0.7)
    expect(rise.every((v, i) => i === 0 || v >= (rise[i - 1] ?? 0))).toBe(true)

    const down = param(0.5)
    glide(down.p, 0, 2.5, 10)
    const fall = down.calls[0]?.curve ?? []
    expect(fall[0]).toBeCloseTo(0.5, 6)
    expect(fall.at(-1)).toBeCloseTo(0, 6)
    expect(down.calls[0]?.seconds).toBe(2.5)
  })

  it('ramps linearly for click-length fades', () => {
    const short = param(1)
    glide(short.p, 0, 0.002, 0)
    expect(short.calls).toEqual([{ ramp: 0 }])
  })
})
