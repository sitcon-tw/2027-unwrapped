import type {
  CardSpec,
  StoryDefinition,
  StoryId,
  StoryProps,
  StoryServices,
} from '@unwrapped/model'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'
import type { ShareEnv } from '@/cards/compositor'

import { demoViewModel } from './demo/demo-vm'
import { StoryPlayer } from './story-player'
import { type StoryShareOptions, storyShareCard, storyShareUrl } from './story-share'

/** The render gets the visit's abort signal (P3: a story that is gone stops its card). */
const SIGNAL = { signal: expect.any(AbortSignal) as AbortSignal }

const track = vi.hoisted(() => vi.fn(() => true))
vi.mock('@/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/analytics')>()),
  track,
}))

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1'
const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36'

// ── Deterministic frames (as in story-player.test.tsx) ─────────────────────
let now = 0
let queue: FrameRequestCallback[] = []

function frames(ms: number, hz = 120) {
  const step = 1000 / hz
  const end = now + ms
  while (now < end) {
    now += step
    const run = queue
    queue = []
    act(() => run.forEach((cb) => cb(now)))
  }
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  })
}

beforeAll(() => {
  // jsdom has no object URLs.
  Object.assign(URL, { createObjectURL: () => 'blob:story', revokeObjectURL: () => {} })
})

beforeEach(() => {
  now = 0
  queue = []
  track.mockClear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  window.history.replaceState(null, '')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const services: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'not-joined' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

const FRAME = { kind: 'story', scene: {}, data: {} } as unknown as CardSpec<'story'>

function story(id: StoryId, share: boolean): StoryDefinition {
  return {
    id,
    act: 1,
    duration: 6000,
    available: () => true,
    scene: () => {
      throw new Error('no universe in this test')
    },
    prepare: () => Promise.resolve(),
    Component: ({ active }: StoryProps) => <p data-active={String(active)}>{id}</p>,
    announce: () => id,
    ...(share ? { shareFrame: () => FRAME } : {}),
  }
}

function deferred() {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function setup(opts: { ua: string; share?: boolean; list?: StoryDefinition[] }) {
  const sheet = deferred()
  const share = vi.fn<(data: ShareData) => Promise<void>>(() => sheet.promise)
  const env: ShareEnv = {
    navigator: {
      userAgent: opts.ua,
      maxTouchPoints: 5,
      ...(opts.share ? { share, canShare: () => true } : {}),
    },
  }
  const renderPng = vi.fn<
    (spec: CardSpec<'story'>, opts?: { signal?: AbortSignal }) => Promise<Blob>
  >(() => Promise.resolve(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })))
  const idle = (cb: () => void) => {
    cb()
    return () => {}
  }
  const shareOptions: StoryShareOptions = { render: renderPng, idle, env }
  const list = opts.list ?? [story('first-answer', true), story('tech-age', false)]
  const utils = render(
    <ReducedMotionProvider>
      <StoryPlayer
        stories={list}
        vm={demoViewModel}
        services={services}
        onClose={() => {}}
        shareOptions={shareOptions}
      />
    </ReducedMotionProvider>,
  )
  const root = () => utils.container.ownerDocument.querySelector('[data-story-player]')!
  const button = () => root().querySelector<HTMLButtonElement>('[data-player-share]')
  return { ...utils, root, button, share, sheet, renderPng }
}

/** Past the act card, onto the first story. */
async function toFirstStory() {
  frames(1650)
  await settle()
}

describe('storyShareUrl', () => {
  it('is the landing page tagged with the story, and nothing else', () => {
    expect(storyShareUrl('time-machine', 'https://sitcon.org/2027/unwrapped/')).toBe(
      'https://sitcon.org/2027/unwrapped/?utm_source=unwrapped&utm_medium=card&utm_content=story-time-machine',
    )
    expect(storyShareCard('credits')).toBe('story-credits')
  })
})

describe('StoryPlayer share button', () => {
  it('pregenerates the PNG only while the story is on screen', async () => {
    const p = setup({ ua: ANDROID, share: true })
    await settle()
    // On the act card the first story is only pre-mounted: nothing rendered yet.
    expect(p.renderPng).not.toHaveBeenCalled()
    await toFirstStory()
    expect(p.renderPng).toHaveBeenCalledTimes(1)
    expect(p.renderPng).toHaveBeenCalledWith(FRAME, SIGNAL)
  })

  it('stops the card of a story that is gone (P3: no late step in the next switch)', async () => {
    const p = setup({ ua: ANDROID, share: true })
    await toFirstStory()
    const { signal } = p.renderPng.mock.calls[0]![1]!
    expect(signal!.aborted).toBe(false)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(p.root().getAttribute('data-item')).toBe('tech-age')
    expect(signal!.aborted).toBe(true)
  })

  it('fades in at 70% progress, only on stories with a share frame', async () => {
    const p = setup({ ua: ANDROID, share: true })
    await toFirstStory()
    frames(4000) // 4.0s of 6s
    await settle()
    expect(p.button()).toBeNull()
    frames(300) // past 4.2s = 0.7
    await settle()
    expect(p.button()).not.toBeNull()
    expect(p.button()?.getAttribute('aria-label')).toBeTruthy()
    // tech-age has no shareFrame: no button even at the end.
    frames(2000)
    await settle()
    expect(p.root().getAttribute('data-item')).toBe('tech-age')
    frames(5500)
    await settle()
    expect(p.button()).toBeNull()
  })

  it('shares the PNG with the story URL in the tap, pauses, then resumes', async () => {
    const p = setup({ ua: ANDROID, share: true })
    await toFirstStory()
    frames(4300)
    await settle()
    fireEvent.click(p.button()!)
    // Called synchronously inside the click, before any await.
    expect(p.share).toHaveBeenCalledTimes(1)
    const data = p.share.mock.calls[0]![0]
    expect(data.files?.[0]).toBeInstanceOf(File)
    expect(data.url).toBe(storyShareUrl('first-answer'))
    expect(new URL(data.url!).searchParams.get('utm_content')).toBe('story-first-answer')
    expect(track).toHaveBeenCalledWith({ name: 'share_click', card: 'story-first-answer' })

    // Paused while the sheet is open: the story does not move on.
    expect(p.root().hasAttribute('data-paused')).toBe(true)
    frames(5000)
    await settle()
    expect(p.root().getAttribute('data-item')).toBe('first-answer')

    // Sheet closed (cancelled counts too): playback resumes.
    p.sheet.reject(new DOMException('closed', 'AbortError'))
    await settle()
    expect(p.root().hasAttribute('data-paused')).toBe(false)
    frames(2000)
    await settle()
    expect(p.root().getAttribute('data-item')).toBe('tech-age')
  })

  it('falls back to a download where file sharing is missing', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const p = setup({ ua: DESKTOP })
    await toFirstStory()
    frames(4300)
    await settle()
    expect(p.button()?.getAttribute('data-player-share')).toBe('download')
    fireEvent.click(p.button()!)
    expect(click).toHaveBeenCalledTimes(1)
    expect(track).toHaveBeenCalledWith({ name: 'share_click', card: 'story-first-answer' })
    await settle()
    expect(p.root().hasAttribute('data-paused')).toBe(false)
  })

  it('shows a long-press save sheet on iOS without file sharing, paused until closed', async () => {
    const p = setup({ ua: IPHONE })
    await toFirstStory()
    frames(4300)
    await settle()
    expect(p.button()?.getAttribute('data-player-share')).toBe('long-press')
    fireEvent.click(p.button()!)
    await settle()
    const sheet = document.querySelector('[data-player-save-sheet]')
    expect(sheet).not.toBeNull()
    expect(sheet?.querySelector('img')?.getAttribute('src')).toBe('blob:story')
    expect(p.root().hasAttribute('data-paused')).toBe(true)
    frames(5000)
    await settle()
    expect(p.root().getAttribute('data-item')).toBe('first-answer')
    fireEvent.click(document.querySelector('[data-player-save-close]')!)
    await settle()
    expect(document.querySelector('[data-player-save-sheet]')).toBeNull()
    expect(p.root().hasAttribute('data-paused')).toBe(false)
  })

  it('never resumes a pause the user made', async () => {
    const p = setup({ ua: ANDROID, share: true })
    await toFirstStory()
    frames(4300)
    await settle()
    fireEvent.click(p.button()!)
    fireEvent.click(screen.getByRole('button', { name: flowCopy.pause.text }))
    p.sheet.resolve()
    await settle()
    expect(p.root().hasAttribute('data-paused')).toBe(true)
  })

  describe('shareable(vm) and live frames (setShareFrame)', () => {
    const LIVE = {
      kind: 'story',
      scene: {},
      data: { hero: 'live' },
    } as unknown as CardSpec<'story'>

    /** A story whose own buttons set or clear its live share frame. */
    function liveStory(shareable: boolean): StoryDefinition {
      return {
        ...story('first-answer', true),
        shareable: () => shareable,
        Component: ({ setShareFrame }: StoryProps) => (
          <div>
            <button type="button" data-set-live onClick={() => setShareFrame?.(LIVE)}>
              set
            </button>
            <button type="button" data-clear-live onClick={() => setShareFrame?.(null)}>
              clear
            </button>
          </div>
        ),
      }
    }
    const click = (selector: string) => fireEvent.click(document.querySelector(selector)!)

    it('shareable(vm) false: nothing rendered, no button', async () => {
      const p = setup({ ua: ANDROID, share: true, list: [liveStory(false)] })
      await toFirstStory()
      frames(4300)
      await settle()
      expect(p.renderPng).not.toHaveBeenCalled()
      expect(p.button()).toBeNull()
    })

    it('not shareable at first, then a live frame: the PNG is made and the button shows', async () => {
      const p = setup({
        ua: ANDROID,
        share: true,
        list: [liveStory(false), story('tech-age', false)],
      })
      await toFirstStory()
      frames(4300)
      await settle()
      expect(p.button()).toBeNull()
      click('[data-set-live]')
      await settle()
      expect(p.renderPng).toHaveBeenCalledExactlyOnceWith(LIVE, SIGNAL)
      expect(p.button()).not.toBeNull()
      fireEvent.click(p.button()!)
      expect(p.share).toHaveBeenCalledTimes(1)
    })

    it('a live null hides the button; a later frame brings it back (latest wins)', async () => {
      const p = setup({ ua: ANDROID, share: true, list: [liveStory(true)] })
      await toFirstStory()
      frames(4300)
      await settle()
      expect(p.renderPng).toHaveBeenLastCalledWith(FRAME, SIGNAL)
      expect(p.button()).not.toBeNull()
      click('[data-clear-live]')
      await settle()
      expect(p.button()).toBeNull()
      click('[data-set-live]')
      await settle()
      expect(p.renderPng).toHaveBeenLastCalledWith(LIVE, SIGNAL)
      expect(p.button()).not.toBeNull()
    })

    it('a live frame lasts one visit: coming back starts from shareFrame(vm) again', async () => {
      const p = setup({
        ua: ANDROID,
        share: true,
        list: [liveStory(true), story('tech-age', false)],
      })
      await toFirstStory()
      click('[data-clear-live]')
      await settle()
      frames(6200)
      await settle()
      expect(p.root().getAttribute('data-item')).toBe('tech-age')
      p.renderPng.mockClear()
      fireEvent.keyDown(window, { key: 'ArrowLeft' })
      frames(500)
      await settle()
      expect(p.root().getAttribute('data-item')).toBe('first-answer')
      expect(p.renderPng).toHaveBeenCalledExactlyOnceWith(FRAME, SIGNAL)
    })
  })

  describe('private repo names in the share image (the switch under the share button)', () => {
    const HIDDEN = {
      kind: 'story',
      scene: {},
      data: { hero: 'private' },
    } as unknown as CardSpec<'story'>
    const REVEALED = {
      kind: 'story',
      scene: {},
      data: { hero: 'acme/secret-sauce' },
    } as unknown as CardSpec<'story'>

    /** A story whose frame names a private repo: drawn only with `revealPrivate`. */
    function privateStory(id: StoryId): StoryDefinition {
      return {
        ...story(id, true),
        shareFrame: (_vm, opts) => (opts?.revealPrivate ? REVEALED : HIDDEN),
      }
    }
    /** PNG bytes per frame, so a test can tell which one was shared. */
    const png = (spec: CardSpec<'story'>) =>
      new Blob([new Uint8Array(spec === REVEALED ? 8 : 4)], { type: 'image/png' })
    const toggle = () => screen.queryByRole('checkbox', { name: cardsCopy.sharePrivateRepos.text })
    const sharedSize = (p: ReturnType<typeof setup>, call = 0) =>
      p.share.mock.calls[call]![0].files?.[0]?.size

    it('hidden by default: the switch is off and the shared PNG has no private name', async () => {
      const p = setup({ ua: ANDROID, share: true, list: [privateStory('top-project')] })
      p.renderPng.mockImplementation((spec) => Promise.resolve(png(spec)))
      await toFirstStory()
      frames(4300)
      await settle()
      expect(p.renderPng).toHaveBeenCalledExactlyOnceWith(HIDDEN, SIGNAL)
      expect(toggle()?.getAttribute('aria-checked')).toBe('false')
      fireEvent.click(p.button()!)
      expect(sharedSize(p)).toBe(4)
    })

    it('revealed when toggled: the button waits for the new PNG, then shares it', async () => {
      const p = setup({ ua: ANDROID, share: true, list: [privateStory('top-project')] })
      const revealed = deferred()
      p.renderPng.mockImplementation((spec) =>
        spec === REVEALED ? revealed.promise.then(() => png(spec)) : Promise.resolve(png(spec)),
      )
      await toFirstStory()
      frames(4300)
      await settle()
      fireEvent.click(toggle()!)
      await settle()
      expect(toggle()?.getAttribute('aria-checked')).toBe('true')
      expect(p.renderPng).toHaveBeenLastCalledWith(REVEALED, SIGNAL)
      // The PNG without names must not go out once the user asked for them, nor the reverse.
      expect(p.button()?.disabled).toBe(true)
      fireEvent.click(p.button()!)
      expect(p.share).not.toHaveBeenCalled()
      revealed.resolve()
      await settle()
      expect(p.button()?.disabled).toBe(false)
      fireEvent.click(p.button()!)
      expect(sharedSize(p)).toBe(8)
    })

    it('makes each version once per visit: switching back off is instant', async () => {
      const p = setup({ ua: ANDROID, share: true, list: [privateStory('top-project')] })
      p.renderPng.mockImplementation((spec) => Promise.resolve(png(spec)))
      await toFirstStory()
      frames(4300)
      await settle()
      fireEvent.click(toggle()!)
      await settle()
      fireEvent.click(toggle()!)
      await settle()
      expect(p.renderPng).toHaveBeenCalledTimes(2)
      expect(toggle()?.getAttribute('aria-checked')).toBe('false')
      expect(p.button()?.disabled).toBe(false)
      fireEvent.click(p.button()!)
      expect(sharedSize(p)).toBe(4)
    })

    it('no switch when the image names no private repo', async () => {
      const p = setup({ ua: ANDROID, share: true })
      await toFirstStory()
      frames(4300)
      await settle()
      expect(p.button()).not.toBeNull()
      expect(toggle()).toBeNull()
      expect(document.querySelector('[data-player-share-private]')).toBeNull()
      expect(p.renderPng).toHaveBeenCalledTimes(1)
    })

    it('no switch on a live frame: the story fixed what it shares', async () => {
      const LIVE = {
        kind: 'story',
        scene: {},
        data: { hero: 'live' },
      } as unknown as CardSpec<'story'>
      const live: StoryDefinition = {
        ...privateStory('top-project'),
        Component: ({ setShareFrame }: StoryProps) => (
          <button type="button" data-set-live onClick={() => setShareFrame?.(LIVE)}>
            set
          </button>
        ),
      }
      const p = setup({ ua: ANDROID, share: true, list: [live] })
      await toFirstStory()
      frames(4300)
      await settle()
      expect(toggle()).not.toBeNull()
      fireEvent.click(document.querySelector('[data-set-live]')!)
      await settle()
      expect(p.renderPng).toHaveBeenLastCalledWith(LIVE, SIGNAL)
      expect(p.button()).not.toBeNull()
      expect(toggle()).toBeNull()
    })

    it('the choice is never stored; it lasts for this player, into the next story', async () => {
      const p = setup({
        ua: ANDROID,
        share: true,
        list: [privateStory('top-project'), privateStory('answer-journeys')],
      })
      p.renderPng.mockImplementation((spec) => Promise.resolve(png(spec)))
      await toFirstStory()
      frames(4300)
      await settle()
      fireEvent.click(toggle()!)
      await settle()
      expect(localStorage.length + sessionStorage.length).toBe(0)
      p.renderPng.mockClear()
      frames(2000)
      await settle()
      expect(p.root().getAttribute('data-item')).toBe('answer-journeys')
      frames(4300)
      await settle()
      expect(toggle()?.getAttribute('aria-checked')).toBe('true')
      expect(p.renderPng).toHaveBeenCalledExactlyOnceWith(REVEALED, SIGNAL)
    })
  })
})
