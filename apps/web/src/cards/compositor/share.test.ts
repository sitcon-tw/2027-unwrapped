import { afterEach, beforeAll, describe, expect, it, type Mock, vi } from 'vitest'

import { prepareShare, saveNow, shareNow, type ShareEnv } from './share'

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) Version/15.0 Mobile/15E148 Safari/604.1'
const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36'

beforeAll(() => {
  // jsdom has no object URLs.
  Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} })
})
afterEach(() => vi.restoreAllMocks())

const png = () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })

function env(
  ua: string,
  opts: { share?: boolean; canShare?: boolean },
): ShareEnv & { share: Mock<() => Promise<void>> } {
  const share = vi.fn<() => Promise<void>>(() => Promise.resolve())
  return {
    share,
    navigator: {
      userAgent: ua,
      maxTouchPoints: 5,
      ...(opts.share ? { share } : {}),
      ...(opts.canShare !== undefined ? { canShare: () => opts.canShare! } : {}),
    },
  }
}

describe('prepareShare', () => {
  it('wraps the blob in a PNG File', () => {
    const p = prepareShare(png(), 'card.png', env(ANDROID, { share: true, canShare: true }))
    expect(p.file).toBeInstanceOf(File)
    expect(p.file.name).toBe('card.png')
    expect(p.file.type).toBe('image/png')
    expect(p.route).toBe('share')
  })

  it('falls back to download when canShare is false', () => {
    expect(prepareShare(png(), 'c.png', env(DESKTOP, { share: true, canShare: false })).route).toBe(
      'download',
    )
  })

  it('falls back to download when the API is missing', () => {
    expect(prepareShare(png(), 'c.png', env(DESKTOP, {})).route).toBe('download')
  })

  it('on iOS without file share, shows the image for long-press', () => {
    expect(prepareShare(png(), 'c.png', env(IPHONE, { share: true, canShare: false })).route).toBe(
      'long-press',
    )
  })

  it('treats a throwing canShare as false', () => {
    const e = env(ANDROID, { share: true })
    e.navigator!.canShare = () => {
      throw new TypeError('nope')
    }
    expect(prepareShare(png(), 'c.png', e).route).toBe('download')
  })
})

describe('shareNow', () => {
  it('calls navigator.share synchronously with the file', () => {
    const e = env(ANDROID, { share: true, canShare: true })
    const p = prepareShare(png(), 'c.png', e)
    void shareNow(p, e)
    // No await between the call and this check: the sheet opened in the same task.
    expect(e.share).toHaveBeenCalledWith({ files: [p.file] })
  })

  it('downloads through an <a download> when canShare is false', async () => {
    const e = env(DESKTOP, { share: true, canShare: false })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const p = prepareShare(png(), 'c.png', e)
    expect(await shareNow(p, e)).toEqual({ kind: 'downloaded' })
    expect(e.share).not.toHaveBeenCalled()
    expect(click).toHaveBeenCalledOnce()
  })

  it('reports a cancelled sheet without downloading', async () => {
    const e = env(ANDROID, { share: true, canShare: true })
    e.share.mockImplementation(() => Promise.reject(new DOMException('x', 'AbortError')))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await shareNow(prepareShare(png(), 'c.png', e), e)).toEqual({ kind: 'cancelled' })
    expect(click).not.toHaveBeenCalled()
  })

  it('downloads when share() is refused for another reason', async () => {
    const e = env(ANDROID, { share: true, canShare: true })
    e.share.mockImplementation(() => Promise.reject(new DOMException('x', 'NotAllowedError')))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await shareNow(prepareShare(png(), 'c.png', e), e)).toEqual({ kind: 'downloaded' })
  })

  it('returns the image URL for long-press on iOS', async () => {
    const e = env(IPHONE, {})
    const p = prepareShare(png(), 'c.png', e)
    expect(await shareNow(p, e)).toEqual({ kind: 'show-image', url: p.url })
  })

  it('saves through the share sheet on iOS (a download would land in Files, not Photos)', async () => {
    const e = env(IPHONE, { share: true, canShare: true })
    const p = prepareShare(png(), 'c.png', e)
    const saving = saveNow(p, e)
    expect(e.navigator!.share).toHaveBeenCalledExactlyOnceWith({ files: [p.file] })
    expect(await saving).toEqual({ kind: 'shared' })
    const bare = env(IPHONE, {})
    const q = prepareShare(png(), 'c.png', bare)
    expect(await saveNow(q, bare)).toEqual({ kind: 'show-image', url: q.url })
  })

  it('saves as a plain download elsewhere, even where files can be shared', async () => {
    const e = env(ANDROID, { share: true, canShare: true })
    expect(await saveNow(prepareShare(png(), 'c.png', e), e)).toEqual({ kind: 'downloaded' })
    expect(e.navigator!.share).not.toHaveBeenCalled()
  })
})
