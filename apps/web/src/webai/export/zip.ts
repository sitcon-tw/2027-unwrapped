// A minimal zip reader on web platform APIs only: the End of Central Directory and the central
// directory are read with Blob.slice, and an entry is inflated as a stream through
// DecompressionStream('deflate-raw'). Nothing but the entries asked for is ever read, so a
// multi-hundred-megabyte export full of images costs only its directory and one JSON file.
//
// Supported: stored (0) and deflated (8) entries, zip64 (sizes and offsets past 4 GiB), data
// descriptors (sizes come from the central directory). Not supported, reported as unreadable:
// encryption, other compression methods, archives split over several disks.

/** Why a zip could not be read. */
export class ZipError extends Error {
  override name = 'ZipError'
  readonly reason: 'unreadable' | 'too-large'
  constructor(reason: 'unreadable' | 'too-large', detail: string) {
    super(`zip: ${detail}`)
    this.reason = reason
  }
}

export interface ZipEntry {
  /** Path inside the archive, `/`-separated. */
  name: string
  /** 0 stored, 8 deflated. */
  method: number
  flags: number
  compressedSize: number
  size: number
  /** Offset of the entry's local header. */
  localOffset: number
}

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_EOCD = 0x06054b50
const SIG_ZIP64_LOCATOR = 0x07064b50
const SIG_ZIP64_EOCD = 0x06064b50
const EOCD_SIZE = 22
const MAX_COMMENT = 0xffff
const U16_MAX = 0xffff
const U32_MAX = 0xffffffff
const ZIP64_EXTRA = 0x0001

const unreadable = (detail: string) => new ZipError('unreadable', detail)

/** Bytes `[start, end)` of a blob. */
export async function readBytes(
  blob: Blob,
  start: number,
  end: number,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer())
}

const u16 = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8)
const u32 = (b: Uint8Array, at: number): number =>
  (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0
function u64(b: Uint8Array, at: number): number {
  const hi = u32(b, at + 4)
  // Past 2^53 a JavaScript number can't hold an offset exactly; no real file gets there.
  if (hi > 0x1fffff) throw unreadable('64-bit field out of range')
  return hi * 2 ** 32 + u32(b, at)
}

/** True when the bytes start like a zip archive (a local header, or the EOCD of an empty one). */
export function looksLikeZip(head: Uint8Array): boolean {
  return head.length >= 4 && (u32(head, 0) === SIG_LOCAL || u32(head, 0) === SIG_EOCD)
}

interface Directory {
  entries: number
  size: number
  offset: number
}

async function findDirectory(file: Blob): Promise<Directory> {
  const size = file.size
  const tailStart = Math.max(0, size - EOCD_SIZE - MAX_COMMENT)
  const tail = await readBytes(file, tailStart, size)
  let p = -1
  for (let i = tail.length - EOCD_SIZE; i >= 0; i--) {
    // The record must end exactly where its comment says the file ends.
    if (u32(tail, i) === SIG_EOCD && i + EOCD_SIZE + u16(tail, i + 20) === tail.length) {
      p = i
      break
    }
  }
  if (p < 0) throw unreadable('no end of central directory')
  const dir: Directory = {
    entries: u16(tail, p + 10),
    size: u32(tail, p + 12),
    offset: u32(tail, p + 16),
  }
  const zip64 = dir.entries === U16_MAX || dir.size === U32_MAX || dir.offset === U32_MAX
  if (!zip64) {
    if (u16(tail, p + 4) !== 0 || u16(tail, p + 6) !== 0) throw unreadable('multi-disk archive')
    return dir
  }
  const locatorAt = tailStart + p - 20
  if (locatorAt < 0) throw unreadable('no zip64 locator')
  const locator = await readBytes(file, locatorAt, locatorAt + 20)
  if (u32(locator, 0) !== SIG_ZIP64_LOCATOR) throw unreadable('no zip64 locator')
  if (u32(locator, 16) > 1) throw unreadable('multi-disk archive')
  const recordAt = u64(locator, 8)
  const record = await readBytes(file, recordAt, recordAt + 56)
  if (record.length < 56 || u32(record, 0) !== SIG_ZIP64_EOCD)
    throw unreadable('no zip64 end of central directory')
  return { entries: u64(record, 32), size: u64(record, 40), offset: u64(record, 48) }
}

/** Every entry in the central directory. Directory entries included (their names end in `/`). */
export async function readZipDirectory(file: Blob, maxDirectoryBytes: number): Promise<ZipEntry[]> {
  const dir = await findDirectory(file)
  if (dir.size > maxDirectoryBytes) throw new ZipError('too-large', 'central directory too large')
  if (dir.offset + dir.size > file.size) throw unreadable('central directory past the end')
  const cd = await readBytes(file, dir.offset, dir.offset + dir.size)
  const names = new TextDecoder()
  const out: ZipEntry[] = []
  let at = 0
  while (at + 46 <= cd.length && u32(cd, at) === SIG_CENTRAL) {
    const nameLen = u16(cd, at + 28)
    const extraLen = u16(cd, at + 30)
    const commentLen = u16(cd, at + 32)
    const end = at + 46 + nameLen + extraLen + commentLen
    if (end > cd.length) throw unreadable('truncated central directory')
    const entry: ZipEntry = {
      name: names.decode(cd.subarray(at + 46, at + 46 + nameLen)),
      method: u16(cd, at + 10),
      flags: u16(cd, at + 8),
      compressedSize: u32(cd, at + 20),
      size: u32(cd, at + 24),
      localOffset: u32(cd, at + 42),
    }
    // Zip64 extra field: the 64-bit values, in this order, of the fields that are all ones.
    const extra = cd.subarray(at + 46 + nameLen, at + 46 + nameLen + extraLen)
    for (let e = 0; e + 4 <= extra.length;) {
      const id = u16(extra, e)
      const len = u16(extra, e + 2)
      if (id === ZIP64_EXTRA) {
        let f = e + 4
        const take = (): number => {
          if (f + 8 > e + 4 + len) throw unreadable('short zip64 extra field')
          const v = u64(extra, f)
          f += 8
          return v
        }
        if (entry.size === U32_MAX) entry.size = take()
        if (entry.compressedSize === U32_MAX) entry.compressedSize = take()
        if (entry.localOffset === U32_MAX) entry.localOffset = take()
      }
      e += 4 + len
    }
    out.push(entry)
    at = end
  }
  // The entry count is not checked: some writers wrap it at 65,535 without switching to zip64.
  if (out.length === 0 && dir.entries > 0) throw unreadable('empty central directory')
  return out
}

/**
 * The entry's uncompressed bytes as a stream. `onRaw` sees the compressed bytes as they are read
 * (progress). Inflation errors surface as stream errors.
 */
export async function openEntry(
  file: Blob,
  entry: ZipEntry,
  onRaw: (bytes: number) => void = () => undefined,
): Promise<ReadableStream<Uint8Array>> {
  if (entry.flags & 1) throw unreadable('encrypted entry')
  if (entry.method !== 0 && entry.method !== 8)
    throw unreadable(`compression method ${entry.method}`)
  const header = await readBytes(file, entry.localOffset, entry.localOffset + 30)
  if (header.length < 30 || u32(header, 0) !== SIG_LOCAL) throw unreadable('bad local header')
  const start = entry.localOffset + 30 + u16(header, 26) + u16(header, 28)
  const end = start + entry.compressedSize
  if (end > file.size) throw unreadable('entry past the end')
  const raw = counted(blobStream(file.slice(start, end)), onRaw)
  return entry.method === 0 ? raw : raw.pipeThrough(new DecompressionStream('deflate-raw'))
}

/** Size of the slices read where Blob has no stream(). */
const SLICE_BYTES = 4 * 1024 * 1024

/** `blob.stream()`, or a stream of slices where Blob has no stream() (jsdom). */
export function blobStream(blob: Blob): ReadableStream<Uint8Array<ArrayBuffer>> {
  if (typeof (blob as Partial<Blob>).stream === 'function') return blob.stream()
  let at = 0
  return new ReadableStream({
    async pull(controller) {
      if (at >= blob.size) return controller.close()
      const end = Math.min(blob.size, at + SLICE_BYTES)
      controller.enqueue(await readBytes(blob, at, end))
      at = end
    },
  })
}

/** The same stream, telling `onBytes` how many bytes pass (progress). */
export function counted(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  onBytes: (bytes: number) => void,
): ReadableStream<Uint8Array<ArrayBuffer>> {
  return stream.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller) {
        onBytes(chunk.length)
        controller.enqueue(chunk)
      },
    }),
  )
}
