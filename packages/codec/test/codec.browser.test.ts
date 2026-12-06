// Runs in Chromium (Vitest browser mode + Playwright): the browser entry decodes the Node-made
// golden vectors, and browser-made strings decode in Node, so both directions agree.

import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

import { decode, encode, frame, inflateRawWeb, LIMITS, toBase64Url } from '../src/browser'
import type { Payload } from '../src/schema'
import full from './vectors/full.json'
import noAgent from './vectors/no-agent.json'
import noGithub from './vectors/no-github.json'
import githubOnly from './vectors/github-only.json'
import sparse from './vectors/sparse.json'

interface Vec {
  role: string
  string: string | null
  payload: unknown
}
const VECTORS = [full, noAgent, noGithub, githubOnly, sparse] as Vec[]

describe('browser entry', () => {
  it('runs on real Compression Streams', () => {
    expect(typeof DecompressionStream).toBe('function')
    expect(
      typeof process === 'undefined' || !('versions' in process && process.versions.node),
    ).toBe(true)
  })

  for (const v of VECTORS) {
    it(`${v.role}: decodes the Node-encoded golden vector`, async () => {
      if (v.string === null) {
        expect(v.payload).toBeNull()
        expect(await decode('')).toEqual({ ok: false, error: { kind: 'not_found' } })
        return
      }
      expect(await decode(v.string)).toEqual({
        ok: true,
        version: 1,
        framed: v.string,
        payload: v.payload,
      })
    })

    it.runIf(v.string !== null)(
      `${v.role}: browser encode -> Node decode, Node encode -> browser decode`,
      async () => {
        const p = v.payload as Payload
        const web = await encode(p)
        expect(await commands.sc42NodeDecode(web)).toEqual({
          ok: true,
          version: 1,
          framed: web,
          payload: p,
        })
        const node = await commands.sc42NodeEncode(p)
        expect(node).toBe(v.string)
        expect(await decode(node)).toEqual({ ok: true, version: 1, framed: node, payload: p })
      },
    )
  }

  it('stops a compression bomb while streaming', async () => {
    const zeros = new Uint8Array(5 * 1024 * 1024)
    const stream = new Blob([zeros]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    const bomb = new Uint8Array(await new Response(stream).arrayBuffer())
    const s = frame(1, toBase64Url(bomb))
    expect(s.length).toBeLessThan(LIMITS.maxFramedChars)
    expect(await decode(s)).toEqual({ ok: false, error: { kind: 'decompress_limit' } })
  })

  it('allows exactly 64 KB and refuses one byte more', async () => {
    const deflate = async (n: number): Promise<Uint8Array> =>
      new Uint8Array(
        await new Response(
          new Blob([new Uint8Array(n)]).stream().pipeThrough(new CompressionStream('deflate-raw')),
        ).arrayBuffer(),
      )
    expect((await inflateRawWeb(await deflate(LIMITS.maxInflatedBytes))).ok).toBe(true)
    expect(await inflateRawWeb(await deflate(LIMITS.maxInflatedBytes + 1))).toEqual({
      ok: false,
      reason: 'limit',
    })
  })

  it('reports a broken deflate stream', async () => {
    expect(
      await decode(frame(1, toBase64Url(new Uint8Array([0xff, 0xff, 0xff, 0xff])))),
    ).toMatchObject({
      ok: false,
      error: { kind: 'cbor_invalid' },
    })
  })

  it('catches a one-character change', async () => {
    const s = full.string
    const i = 700
    const bad = s.slice(0, i) + (s[i] === 'x' ? 'y' : 'x') + s.slice(i + 1)
    expect(await decode(bad)).toEqual({ ok: false, error: { kind: 'crc_mismatch' } })
  })

  it('accepts a Markdown paste with line breaks and zero-width characters', async () => {
    const s = full.string
    const wrapped = (s.match(/.{1,70}/g) ?? []).join('\u200B\n> ')
    const r = await decode(`> Here you go:\n> \`\`\`\n> ${wrapped}\n> \`\`\``)
    expect(r).toEqual({ ok: true, version: 1, framed: s, payload: full.payload })
  })

  it('rejects an overlong string', async () => {
    const s = frame(1, 'A'.repeat(LIMITS.maxFramedChars))
    expect(await decode(s)).toEqual({ ok: false, error: { kind: 'too_long', length: s.length } })
  })
})
