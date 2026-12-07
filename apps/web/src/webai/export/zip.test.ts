// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { makeZip } from './fixtures.test-helper'
import { looksLikeZip, openEntry, readBytes, readZipDirectory, ZipError } from './zip'

const MAX_DIR = 1 << 20

async function text(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream as ReadableStream<Uint8Array<ArrayBuffer>>).text()
}

async function patched(blob: Blob, edit: (b: Uint8Array) => void): Promise<Blob> {
  const b = await readBytes(blob, 0, blob.size)
  edit(b)
  return new Blob([b])
}

const big = 'conversation '.repeat(5000)

describe('zip reader', () => {
  for (const zip64 of [false, true]) {
    it(`reads stored and deflated entries${zip64 ? ' through zip64 records' : ''}`, async () => {
      const blob = await makeZip(
        [
          { name: 'user.json', data: '{"id":"u"}', method: 'store' },
          { name: 'dalle-generations/', data: '', method: 'store' },
          { name: 'conversations.json', data: big },
          { name: 'chat.html', data: '<html></html>', method: 'store' },
        ],
        { zip64 },
      )
      const head = await readBytes(blob, 0, 4)
      expect(looksLikeZip(head)).toBe(true)
      const entries = await readZipDirectory(blob, MAX_DIR)
      expect(entries.map((e) => [e.name, e.method, e.size])).toEqual([
        ['user.json', 0, 10],
        ['dalle-generations/', 0, 0],
        ['conversations.json', 8, big.length],
        ['chat.html', 0, 13],
      ])
      expect(entries[2]!.compressedSize).toBeLessThan(big.length)
      let raw = 0
      expect(await text(await openEntry(blob, entries[2]!, (n) => (raw += n)))).toBe(big)
      expect(raw).toBe(entries[2]!.compressedSize)
      expect(await text(await openEntry(blob, entries[0]!))).toBe('{"id":"u"}')
    })
  }

  it('finds the end record behind an archive comment', async () => {
    const blob = await makeZip([{ name: 'a.json', data: '[]' }])
    const b = await readBytes(blob, 0, blob.size)
    const comment = new TextEncoder().encode('exported')
    const out = new Uint8Array(b.length + comment.length)
    out.set(b)
    out.set(comment, b.length)
    out[b.length - 2] = comment.length // comment length field of the end record
    const entries = await readZipDirectory(new Blob([out]), MAX_DIR)
    expect(entries.map((e) => e.name)).toEqual(['a.json'])
  })

  it('refuses what it cannot read', async () => {
    const reason = (p: Promise<unknown>) =>
      p.then(
        () => 'read',
        (e: unknown) => (e instanceof ZipError ? e.reason : 'other'),
      )
    // Not a zip at all, and a zip cut short.
    expect(await reason(readZipDirectory(new Blob(['[1, 2, 3]']), MAX_DIR))).toBe('unreadable')
    const blob = await makeZip([{ name: 'conversations.json', data: big }])
    expect(await reason(readZipDirectory(blob.slice(0, blob.size - 30), MAX_DIR))).toBe(
      'unreadable',
    )
    // A central directory larger than allowed.
    expect(await reason(readZipDirectory(blob, 10))).toBe('too-large')
    // An unknown compression method (12, bzip2) and an encrypted entry.
    const [entry] = await readZipDirectory(blob, MAX_DIR)
    expect(await reason(openEntry(blob, { ...entry!, method: 12 }))).toBe('unreadable')
    expect(await reason(openEntry(blob, { ...entry!, flags: 1 }))).toBe('unreadable')
    // A deflate stream cut short fails while reading.
    const cut = await openEntry(blob, { ...entry!, compressedSize: entry!.compressedSize - 10 })
    await expect(text(cut)).rejects.toThrow()
    // So does a local header that is not one.
    const moved = await patched(blob, (b) => b.fill(0, 0, 4))
    expect(await reason(openEntry(moved, entry!))).toBe('unreadable')
  })
})
