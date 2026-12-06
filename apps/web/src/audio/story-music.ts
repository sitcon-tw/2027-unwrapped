/**
 * The stories' background music: "A Fresh Beginning" (Torus), played with Web Audio.
 *
 * The deck keeps a virtual playhead (`position()`) that runs on performance.now() whether or not
 * sound can be heard yet. The real source follows it whenever it can play (the context is
 * running and the track is decoded), so a late unlock or a slow decode still comes in on the
 * beat the story is at, instead of starting the track from the top.
 *
 * Track timing, measured on the file (librosa onset grid, 118.0 BPM, one bar = 2.0339 s):
 * - 0 → 3.815 s: the intro, a pad swell with a riser into the drop;
 * - 3.815 s: the band's first downbeat (kick, crash and bass together). The act 1 card
 *   (EXPLORE) appears here: the track plays on through the drop in one source (no gap), the
 *   intro is kept on the story clock while it is a soft pad (`alignIntro`), and the card checks
 *   the drop when it shows (`drop`): a frame or two late is left alone, an early card cuts the
 *   riser's end and starts the hit at once (see stories/engine/music-cue.ts);
 * - 119.752 s: the outro's first downbeat, 57 bars after the drop. The loop goes back to the
 *   drop from here, so a long playthrough never reaches the outro or the fade;
 * - 120 → 136.543 s: the quiet outro, looped before the recap (`playAmbient`, on /start), so the
 *   flow already sounds like the stories; it fades out under the prologue's silence when the
 *   stories take over. The pair was set by ear on this same file in Stemora, for a seamless loop.
 */
import trackUrl from '@/assets/audio/a-fresh-beginning.mp3'
import { readItem, STORAGE_KEYS, writeItem } from '@/data/storage'

export const TRACK = {
  /** The intro ends: the band's first downbeat (s). */
  dropS: 3.815,
  /** The outro's first downbeat (s): the loop's end. */
  loopEndS: 119.752,
  /** The quiet outro looped before the recap (s): a seamless pair, set by ear in Stemora. */
  ambientStartS: 120,
  ambientEndS: 136.54336277442135,
} as const

/** Output level: the track is mastered loud (about -13 LUFS); this sits it under the stories. */
const GAIN = 0.5
/**
 * Every volume change is an equal-power glide (`glide`): loudness moves evenly, with no jump at
 * either end. Lengths (s):
 */
/** Seeks, pauses, resumes and the intro's trims: a crossfade, short enough to keep the beat. */
const XFADE_S = 0.25
/**
 * The card may show this much after the music's drop (s) and the music is left alone: the hit
 * leads the card by a frame or two at most, which no one hears, and a jump would.
 */
const DROP_LATE_S = 0.12
/** Into the drop: 2ms keeps the hit's attack and still avoids a click. */
const DROP_IN_S = 0.002
const CUT_S = 0.012
/** Closing the player, or leaving the flow. */
export const CLOSE_FADE_S = 1.5
/** The quiet loop swells in, and hands over to the stories under the prologue's silence. */
const AMBIENT_IN_S = 3
const AMBIENT_OUT_S = 2.5
/** Pausing the quiet loop (a hidden tab). */
const AMBIENT_HOLD_S = 0.8
/** The mute toggle. */
const MUTE_S = 0.6
/** Points in a glide's curve. */
const GLIDE_STEPS = 64

/** What the deck plays: the band (looping), the intro (the same, before the act 1 card), the quiet outro loop. */
type Mode = 'band' | 'intro' | 'ambient'

/** A track position (s) in the loop: past its end, it wraps back to the drop. */
export function wrapPosition(position: number): number {
  if (position < TRACK.loopEndS) return position
  const loop = TRACK.loopEndS - TRACK.dropS
  return TRACK.dropS + ((position - TRACK.dropS) % loop)
}

/** A position (s) in the quiet outro loop. */
function wrapAmbient(position: number): number {
  const loop = TRACK.ambientEndS - TRACK.ambientStartS
  if (position < TRACK.ambientStartS) return TRACK.ambientStartS
  return TRACK.ambientStartS + ((position - TRACK.ambientStartS) % loop)
}

/**
 * Move `param` from where it is now to `to` over `seconds`, on an equal-power curve (a sine
 * quarter going up, a cosine quarter going down), so the change sounds even all the way and
 * crossfades keep their sum of power. Very short glides (clicks only) are linear.
 */
export function glide(param: AudioParam, to: number, seconds: number, t: number): void {
  const from = param.value
  param.cancelScheduledValues(t)
  param.setValueAtTime(from, t)
  if (seconds < 0.02 || from === to) {
    param.linearRampToValueAtTime(to, t + Math.max(seconds, 0.001))
    return
  }
  const up = to > from
  const curve = new Float32Array(GLIDE_STEPS)
  for (let i = 0; i < GLIDE_STEPS; i++) {
    const x = i / (GLIDE_STEPS - 1)
    const shape = up ? Math.sin((x * Math.PI) / 2) : 1 - Math.cos((x * Math.PI) / 2)
    curve[i] = from + (to - from) * shape
  }
  try {
    // Just after the hold above: a curve may not overlap another event.
    param.setValueCurveAtTime(curve, t + 0.001, seconds)
  } catch {
    param.linearRampToValueAtTime(to, t + seconds)
  }
}

function fadeIn(gain: GainNode, t: number, seconds: number): void {
  gain.gain.value = 0
  glide(gain.gain, 1, seconds, t)
}

type AudioContextCtor = typeof AudioContext

function audioContextCtor(): AudioContextCtor | null {
  const g = globalThis as typeof globalThis & { webkitAudioContext?: AudioContextCtor }
  return g.AudioContext ?? g.webkitAudioContext ?? null
}

export class StoryMusic {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private buffer: AudioBuffer | null = null
  private loading: Promise<void> | null = null
  private source: { node: AudioBufferSourceNode; gain: GainNode } | null = null
  /** Track position (s) at `since` (performance.now, ms). Null: the music is stopped. */
  private cue: { position: number; since: number } | null = null
  /** `intro` is the band before the act 1 card: `alignIntro` may trim it, `drop` checks it. */
  private mode: Mode = 'band'
  /** The mode of the source now sounding (the hand-over from `ambient` is a slow fade). */
  private sourceMode: Mode = 'band'
  private held = false
  private muted = readItem('local', STORAGE_KEYS.music) === 'off'
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly url: string = trackUrl,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /**
   * Create and resume the audio context. Call it from a user gesture (iOS only lets a gesture
   * start audio); outside one it still works once the page has had a gesture (Chrome, Firefox).
   * Also starts loading the track.
   */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = audioContextCtor()
      if (!Ctor) return
      try {
        this.ctx = new Ctor()
      } catch {
        return
      }
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : GAIN
      this.master.connect(this.ctx.destination)
      this.ctx.addEventListener('statechange', () => {
        // Suspended or interrupted (iOS: a call): drop the source; it restarts on the virtual
        // playhead once the context runs again.
        if (this.ctx?.state === 'running') this.startIfIdle()
        else this.stopSource(0)
        this.notify()
      })
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
    void this.preload()
  }

  /** Fetch and decode the track (once). Needs `unlock()` first. */
  preload(): Promise<void> {
    const ctx = this.ctx
    if (!ctx) return Promise.resolve()
    this.loading ??= fetch(this.url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.arrayBuffer()
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        this.buffer = buffer
        this.startIfIdle()
      })
      .catch((error: unknown) => {
        console.warn('[story-music] could not load the track', error)
        this.loading = null
      })
    return this.loading
  }

  /**
   * Where the track is (s) at `at` (performance.now ms, default now), or null when stopped.
   * Negative: still in the silence before it.
   */
  position(at = this.now()): number | null {
    if (!this.cue) return null
    if (this.held) return this.cue.position
    const position = this.cue.position + (at - this.cue.since) / 1000
    if (this.mode === 'ambient') return wrapAmbient(position)
    return wrapPosition(position)
  }

  /** Play from `position` (s) and run on. Negative: that much silence first. */
  playFrom(position: number): void {
    this.mode = 'band'
    this.cue = { position, since: this.now() }
    this.startSource()
  }

  /** Play from `position` (s; negative: silence first) toward the act 1 card's drop. */
  playIntro(position: number): void {
    this.mode = 'intro'
    this.cue = { position, since: this.now() }
    this.startSource()
  }

  /**
   * Keep the intro within `toleranceS` of `position` at time `at` (performance.now ms); restart
   * it there if not. Starts it when the music is stopped.
   */
  alignIntro(position: number, toleranceS = 0.05, at = this.now()): void {
    const current = this.position(at)
    if (current === null || this.mode !== 'intro' || Math.abs(current - position) > toleranceS) {
      this.playIntro(position + (this.now() - at) / 1000)
    }
  }

  /**
   * The act 1 card shows: the drop is now. Music up to `DROP_LATE_S` past it plays on untouched
   * (no gap, no jump); music not there yet skips the riser's end and starts the hit; anything
   * else (stopped, the quiet loop, far off) starts on the downbeat.
   */
  drop(): void {
    const position = this.position()
    if (
      this.mode === 'intro' &&
      position !== null &&
      position >= TRACK.dropS &&
      position - TRACK.dropS <= DROP_LATE_S
    ) {
      this.mode = 'band'
      return
    }
    this.playFrom(TRACK.dropS)
  }

  /** Start from `position` unless the band is already going. */
  ensurePlaying(position: number): void {
    if (this.cue === null || this.mode === 'ambient') this.playFrom(position)
  }

  /** Loop the quiet outro (before the recap). Nothing changes if it is already looping. */
  playAmbient(): void {
    if (this.cue !== null && this.mode === 'ambient') return
    this.mode = 'ambient'
    this.cue = { position: TRACK.ambientStartS, since: this.now() }
    this.startSource()
  }

  /** Stop the quiet loop, fading out over `fadeS`; the band and the intro are left alone. */
  stopAmbient(fadeS = CLOSE_FADE_S): void {
    if (this.mode === 'ambient') this.stop(fadeS)
  }

  /** Freeze the playhead (pause) or let it run again. */
  hold(on: boolean): void {
    if (on === this.held) return
    if (on) {
      if (this.cue) this.cue = { position: this.position() ?? 0, since: this.now() }
      this.held = true
      this.stopSource(this.sourceMode === 'ambient' ? AMBIENT_HOLD_S : XFADE_S)
    } else {
      this.held = false
      if (this.cue) this.cue = { position: this.cue.position, since: this.now() }
      this.startSource()
    }
  }

  /** Stop, fading out over `fadeS`. */
  stop(fadeS = CLOSE_FADE_S): void {
    this.cue = null
    this.mode = 'band'
    this.stopSource(fadeS)
  }

  isMuted(): boolean {
    return this.muted
  }

  /**
   * Whether the browser lets the page play sound yet: the context exists and runs. Before the
   * first gesture it does not (autoplay policy), and nothing can be heard whatever the setting.
   */
  isUnlocked(): boolean {
    return this.ctx?.state === 'running'
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return
    this.muted = muted
    writeItem('local', STORAGE_KEYS.music, muted ? 'off' : null)
    if (this.ctx && this.master) {
      glide(this.master.gain, muted ? 0 : GAIN, MUTE_S, this.ctx.currentTime)
    }
    this.notify()
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  /** For useSyncExternalStore: the mute setting or the unlock changed. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private startIfIdle(): void {
    if (!this.source) this.startSource()
  }

  private startSource(): void {
    const position = this.position()
    // The drop itself starts on its first sample, so the hit keeps its attack.
    const onDrop =
      this.mode === 'band' && position !== null && Math.abs(position - TRACK.dropS) < 0.01
    // Out of the quiet loop the hand-over is slow, and so is the band's into it (leaving the
    // stories or the cards for home); into the drop a cut (an early card: the last of the riser
    // goes, the hit comes now); anything else a short crossfade.
    this.stopSource(
      this.sourceMode === 'ambient' && this.mode !== 'ambient'
        ? AMBIENT_OUT_S
        : this.sourceMode !== 'ambient' && this.mode === 'ambient'
          ? CLOSE_FADE_S
          : onDrop
            ? CUT_S
            : XFADE_S,
    )
    const { ctx, master, buffer } = this
    if (!ctx || !master || !buffer || this.held || ctx.state !== 'running') return
    if (position === null) return
    // Anywhere but the drop, what starts now is heard after the output latency: start that much
    // further in.
    const latency = onDrop ? 0 : ctx.outputLatency || ctx.baseLatency || 0
    const at = onDrop ? TRACK.dropS : position + latency
    const t = ctx.currentTime
    const node = ctx.createBufferSource()
    node.buffer = buffer
    const gain = ctx.createGain()
    node.connect(gain).connect(master)
    if (this.mode === 'ambient') {
      node.loop = true
      node.loopStart = TRACK.ambientStartS
      node.loopEnd = TRACK.ambientEndS
      fadeIn(gain, t, AMBIENT_IN_S)
      node.start(t, wrapAmbient(at))
    } else {
      node.loop = true
      node.loopStart = TRACK.dropS
      node.loopEnd = TRACK.loopEndS
      if (at < 0) {
        node.start(t - at, 0)
      } else {
        fadeIn(gain, t, onDrop ? DROP_IN_S : XFADE_S)
        node.start(t, wrapPosition(at))
      }
    }
    this.source = { node, gain }
    this.sourceMode = this.mode
  }

  private stopSource(fadeS: number): void {
    const source = this.source
    const ctx = this.ctx
    this.source = null
    if (!source || !ctx) return
    const t = ctx.currentTime
    try {
      glide(source.gain.gain, 0, fadeS, t)
      source.node.stop(t + fadeS + 0.02)
    } catch {
      // Never started (scheduled in the future) or already stopped.
      try {
        source.node.stop()
      } catch {
        // Already stopped.
      }
    }
    source.node.addEventListener('ended', () => source.gain.disconnect())
  }
}

/** The app's one music deck. */
export const storyMusic = new StoryMusic()
