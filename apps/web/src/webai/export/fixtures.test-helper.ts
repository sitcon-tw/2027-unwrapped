// Synthetic chat exports for the tests: a small zip writer (stored and deflated entries, zip64
// records on request) and builders shaped like the ChatGPT and Claude.ai conversations.json.

import { crc32 } from '@unwrapped/codec'

// ---------------------------------------------------------------- zip

export interface ZipInput {
  name: string
  data: string | Uint8Array
  /** Default deflate. */
  method?: 'store' | 'deflate'
}

const bytes = (d: string | Uint8Array): Uint8Array =>
  typeof d === 'string' ? new TextEncoder().encode(d) : d

export async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  // Response rather than Blob.stream(): jsdom's Blob has no stream().
  const stream = new Response(data as Uint8Array<ArrayBuffer>).body!.pipeThrough(
    new CompressionStream('deflate-raw'),
  )
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

class Writer {
  private chunks: Uint8Array[] = []
  length = 0
  private push(b: Uint8Array) {
    this.chunks.push(b)
    this.length += b.length
  }
  u16(v: number) {
    this.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff]))
  }
  u32(v: number) {
    const b = new Uint8Array(4)
    new DataView(b.buffer).setUint32(0, v >>> 0, true)
    this.push(b)
  }
  u64(v: number) {
    this.u32(v % 2 ** 32)
    this.u32(Math.floor(v / 2 ** 32))
  }
  raw(b: Uint8Array) {
    this.push(b)
  }
  blob(): Blob {
    return new Blob(this.chunks as Uint8Array<ArrayBuffer>[])
  }
}

/**
 * A zip archive. With `zip64`, every size and offset is written as all ones and carried in zip64
 * extra fields, with a zip64 end of central directory record and locator, as streaming writers
 * do for big exports.
 */
export async function makeZip(files: ZipInput[], opts: { zip64?: boolean } = {}): Promise<Blob> {
  const z64 = opts.zip64 === true
  const w = new Writer()
  const central: {
    name: Uint8Array
    method: number
    crc: number
    size: number
    csize: number
    offset: number
  }[] = []
  for (const f of files) {
    const name = new TextEncoder().encode(f.name)
    const data = bytes(f.data)
    const method = f.method === 'store' ? 0 : 8
    const body = method === 0 ? data : await deflateRaw(data)
    const offset = w.length
    w.u32(0x04034b50)
    w.u16(z64 ? 45 : 20)
    w.u16(0x0800) // UTF-8 names
    w.u16(method)
    w.u16(0)
    w.u16(0)
    w.u32(crc32(data))
    w.u32(z64 ? 0xffffffff : body.length)
    w.u32(z64 ? 0xffffffff : data.length)
    w.u16(name.length)
    w.u16(z64 ? 20 : 0)
    w.raw(name)
    if (z64) {
      w.u16(0x0001)
      w.u16(16)
      w.u64(data.length)
      w.u64(body.length)
    }
    w.raw(body)
    central.push({ name, method, crc: crc32(data), size: data.length, csize: body.length, offset })
  }
  const cdStart = w.length
  for (const c of central) {
    w.u32(0x02014b50)
    w.u16(z64 ? 45 : 20)
    w.u16(z64 ? 45 : 20)
    w.u16(0x0800)
    w.u16(c.method)
    w.u16(0)
    w.u16(0)
    w.u32(c.crc)
    w.u32(z64 ? 0xffffffff : c.csize)
    w.u32(z64 ? 0xffffffff : c.size)
    w.u16(c.name.length)
    w.u16(z64 ? 28 : 0)
    w.u16(0)
    w.u16(0)
    w.u16(0)
    w.u32(0)
    w.u32(z64 ? 0xffffffff : c.offset)
    w.raw(c.name)
    if (z64) {
      w.u16(0x0001)
      w.u16(24)
      w.u64(c.size)
      w.u64(c.csize)
      w.u64(c.offset)
    }
  }
  const cdSize = w.length - cdStart
  if (z64) {
    const recordAt = w.length
    w.u32(0x06064b50)
    w.u64(44)
    w.u16(45)
    w.u16(45)
    w.u32(0)
    w.u32(0)
    w.u64(central.length)
    w.u64(central.length)
    w.u64(cdSize)
    w.u64(cdStart)
    w.u32(0x07064b50)
    w.u32(0)
    w.u64(recordAt)
    w.u32(1)
  }
  w.u32(0x06054b50)
  w.u16(0)
  w.u16(0)
  w.u16(z64 ? 0xffff : central.length)
  w.u16(z64 ? 0xffff : central.length)
  w.u32(z64 ? 0xffffffff : cdSize)
  w.u32(z64 ? 0xffffffff : cdStart)
  w.u16(0)
  return w.blob()
}

// ---------------------------------------------------------------- ChatGPT

export interface GptMessage {
  id: string
  /** Parent node id; the first message hangs off the root. */
  parent?: string
  role: 'user' | 'assistant' | 'tool' | 'system'
  /** Epoch seconds (a float in real exports); null as for system messages. */
  at: number | null
  text?: string
  /** Overrides `text`: the raw parts. */
  parts?: unknown[]
  contentType?: string
  model?: string
  /** Tool name (author.name) for role tool. */
  name?: string
  recipient?: string
  metadata?: Record<string, unknown>
}

/** A conversation as in conversations.json: a node tree under a message-less root. */
export function gptConversation(c: {
  id: string
  createTime: number
  messages: GptMessage[]
  /** Leaf of the branch last seen; default: the last message. */
  current?: string | null
  defaultModel?: string
}): Record<string, unknown> {
  const ROOT = 'client-created-root'
  const mapping: Record<
    string,
    { id: string; message: unknown; parent: string | null; children: string[] }
  > = {
    [ROOT]: { id: ROOT, message: null, parent: null, children: [] },
  }
  let prev = ROOT
  for (const m of c.messages) {
    const parent = m.parent ?? prev
    mapping[m.id] = {
      id: m.id,
      parent,
      children: [],
      message: {
        id: m.id,
        author: { role: m.role, name: m.name ?? null, metadata: {} },
        create_time: m.at === null ? null : m.at + 0.123,
        update_time: null,
        content: { content_type: m.contentType ?? 'text', parts: m.parts ?? [m.text ?? ''] },
        status: 'finished_successfully',
        end_turn: m.role === 'assistant' ? true : null,
        weight: 1,
        metadata: { ...(m.model ? { model_slug: m.model } : {}), ...m.metadata },
        recipient: m.recipient ?? 'all',
        channel: null,
      },
    }
    mapping[parent]!.children.push(m.id)
    prev = m.id
  }
  return {
    title: `Conversation ${c.id}`,
    create_time: c.createTime + 0.5,
    update_time: c.createTime + 3600.5,
    mapping,
    moderation_results: [],
    current_node: c.current === undefined ? prev : c.current,
    plugin_ids: null,
    conversation_id: c.id,
    conversation_template_id: null,
    gizmo_id: null,
    is_archived: false,
    safe_urls: [],
    default_model_slug: c.defaultModel ?? null,
    id: c.id,
  }
}

/** The hidden system message and custom instructions every ChatGPT conversation opens with. */
export function gptPreamble(at: number): GptMessage[] {
  return [
    {
      id: 'sys',
      role: 'system',
      at: null,
      text: '',
      metadata: { is_visually_hidden_from_conversation: true },
    },
    {
      id: 'ctx',
      role: 'user',
      at,
      contentType: 'user_editable_context',
      parts: undefined,
      text: 'custom instructions: answer briefly',
      metadata: { is_visually_hidden_from_conversation: true, is_user_system_message: true },
    },
  ]
}

// ---------------------------------------------------------------- Claude.ai

export interface ClaudeMessage {
  sender: 'human' | 'assistant'
  /** ISO time as the export writes it (microseconds, Z). */
  at: string
  text?: string
  content?: unknown[]
  uuid?: string
  parent?: string
}

export function claudeConversation(c: {
  uuid: string
  createdAt: string
  messages: ClaudeMessage[]
  leaf?: string
}): Record<string, unknown> {
  return {
    uuid: c.uuid,
    name: `Conversation ${c.uuid}`,
    created_at: c.createdAt,
    updated_at: c.createdAt,
    account: { uuid: 'account' },
    ...(c.leaf ? { current_leaf_message_uuid: c.leaf } : {}),
    chat_messages: c.messages.map((m, i) => ({
      uuid: m.uuid ?? `${c.uuid}-m${i}`,
      text: m.text ?? '',
      content: m.content ?? [
        {
          start_timestamp: m.at,
          stop_timestamp: m.at,
          type: 'text',
          text: m.text ?? '',
          citations: [],
        },
      ],
      sender: m.sender,
      created_at: m.at,
      updated_at: m.at,
      attachments: [],
      files: [],
      ...(m.parent ? { parent_message_uuid: m.parent } : {}),
    })),
  }
}

/** `2026-03-02T09:00:00.123456Z` for an epoch second. */
export function iso(epoch: number): string {
  return new Date(epoch * 1000).toISOString().replace(/\.(\d{3})Z$/, '.$1456Z')
}
