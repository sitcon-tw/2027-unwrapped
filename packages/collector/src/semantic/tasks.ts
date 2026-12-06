// Writes the semantic task files (~/.sitcon-unwrapped/tasks/<task>.json) and the private answer
// key finalize needs (semantic-key.json: item ids, canary answers, local hours, the masked
// one-line quotes of anger items and the timestamps of sampled sessions). Both are temporary:
// finalize, the next collect and `unwrapped clean` delete them.

import { randomBytes, randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import codes from '@unwrapped/codec/dict/codes.json' with { type: 'json' }

import type { AgentSession } from '../agents/types'
import type { HumanMessageRef } from '../modules/types'
import { SEMANTIC_KEY_FILE } from '../paths'
import { localTime } from '../time'
import { AXIS_CODES, axisOf } from './axes'
import canaries from './canaries.generated.json' with { type: 'json' }
import { maskMessage, quoteMessage, repoMatcher, truncate } from './mask'
import {
  pick,
  selectAnger,
  selectQuestions,
  selectSessions,
  selectVerdictSamples,
  shuffle,
  summarize,
  type Rng,
  type Skeleton,
} from './select'

export const KEY_FILE = SEMANTIC_KEY_FILE
export const KEY_VERSION = 1

/** Canaries mixed into each task. */
export const CANARY_COUNT = { anger: 10, sessions: 5, questions: 10, sentences: 5, profiles: 4 }

export type LabelTask = 'anger' | 'sessions' | 'questions'
export const LABEL_TASKS: readonly LabelTask[] = ['anger', 'sessions', 'questions']

/** codes.json section per task. */
export const TASK_SECTION = { anger: 'anger', sessions: 'collab', questions: 'question' } as const

export function taskCodes(task: LabelTask): string[] {
  return (codes[TASK_SECTION[task]].entries as { code: string; deprecated?: boolean }[])
    .filter((e) => !e.deprecated)
    .map((e) => e.code)
}

export const RUBRIC = {
  anger: 'anger.md',
  sessions: 'collab.md',
  questions: 'questions.md',
  verdict: 'verdict.md',
  axes: 'persona-axes.md',
} as const

/**
 * Absolute path of a rubric inside the installed package: `rubrics/` next to the bundle
 * (dist/rubrics, copied by tsup), or the source tree's packages/content/data/rubrics when running
 * from source (tests).
 */
export function rubricPath(file: string): string {
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, 'rubrics', file),
    join(here, '..', '..', '..', 'content', 'data', 'rubrics', file),
  ]
  return candidates.find((c) => existsSync(c)) ?? (candidates[0] as string)
}

// ------------------------------------------------------------------------------- key file

export interface ItemKey {
  /** Known answer for a canary. */
  canary?: string
  /** Local hour (0..23) of a real anger item. */
  hour?: number
  /** Masked one-line quote of a real anger item (semantic angerQuote candidate). */
  quote?: string
  /** Real session item: `[at, offset, minutes, humanMessages, interrupts]` (collabExamples). */
  session?: [number, number, number, number, number]
}

export interface SemanticKeyFile {
  v: typeof KEY_VERSION
  anger: Record<string, ItemKey>
  sessions: Record<string, ItemKey>
  questions: Record<string, ItemKey>
  verdict: {
    profiles: Record<string, string>
    sentences: Record<string, 'PASS' | 'REJECT'>
  }
  /** Real items per task: [anger, sessions, questions]. */
  samples: [number, number, number]
}

// ------------------------------------------------------------------------------ task files

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

function newId(used: Set<string>): string {
  for (;;) {
    const b = randomBytes(8)
    let s = ''
    for (const x of b) s += ALPHABET[x % ALPHABET.length]
    if (!used.has(s)) {
      used.add(s)
      return s
    }
  }
}

const cryptoRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32

const PLACEHOLDERS =
  '⟦code⟧ = code block, ⟦log⟧ = pasted log, ⟦secret⟧ = suspected secret or personal data, ⟦path⟧ = path, URL or repo name. Never guess what they hide.'

const COMMON_RULES = [
  'Read the rubric first and follow it exactly.',
  'Output only the codes the rubric allows. Do not quote the messages, do not explain, and do not put any secret, name, path or personal data in the labels file.',
  'Every id in items needs exactly one label. Some items are canaries with known answers; finalize refuses the labels when too many are wrong.',
  'Write the labels file as UTF-8 JSON, then run finalize.',
]

function labelsSchema(task: LabelTask, ids: string[]): object {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    description: 'One code per item id.',
    required: ids,
    additionalProperties: false,
    properties: Object.fromEntries(ids.map((id) => [id, { enum: taskCodes(task) }])),
  }
}

interface MessageItem {
  id: string
  text: string
}
interface SessionItem extends Skeleton {
  id: string
  firstMessage: string
  samples: string[]
}

export interface Built {
  files: Record<string, object>
  key: SemanticKeyFile
}

export interface BuildInput {
  messages: readonly HumanMessageRef[]
  sessions: readonly AgentSession[]
  year: number
  repoNames: Iterable<string>
  labelsDir: string
  rng?: Rng
}

/** Build every task file and the key. Returns undefined when there are no typed messages. */
export function buildTasks(input: BuildInput): Built | undefined {
  const rng = input.rng ?? cryptoRng
  const msgs = input.messages.filter((m) => localTime(m.at, m.offset).year === input.year)
  if (msgs.length === 0) return undefined
  const repos = repoMatcher(input.repoNames)
  const mask = (t: string) => maskMessage(t, repos)
  const used = new Set<string>()
  const key: SemanticKeyFile = {
    v: KEY_VERSION,
    anger: {},
    sessions: {},
    questions: {},
    verdict: { profiles: {}, sentences: {} },
    samples: [0, 0, 0],
  }
  const files: Record<string, object> = {}
  const labelsFile = (t: string) => join(input.labelsDir, `${t}.json`)

  // anger
  {
    const items: MessageItem[] = []
    for (const m of selectAnger(msgs, rng)) {
      const id = newId(used)
      items.push({ id, text: mask(m.text) })
      const quote = quoteMessage(m.text, repos)
      key.anger[id] = { hour: localTime(m.at, m.offset).hour, ...(quote ? { quote } : {}) }
    }
    key.samples[0] = items.length
    for (const c of pick(canaries.anger, CANARY_COUNT.anger, rng)) {
      const id = newId(used)
      items.push({ id, text: truncate(c.text) })
      key.anger[id] = { canary: c.code }
    }
    files.anger = messageTask('anger', items, labelsFile('anger'))
  }
  // questions
  {
    const items: MessageItem[] = []
    for (const m of selectQuestions(msgs, rng)) {
      const id = newId(used)
      items.push({ id, text: mask(m.text) })
      key.questions[id] = {}
    }
    key.samples[2] = items.length
    for (const c of pick(canaries.questions, CANARY_COUNT.questions, rng)) {
      const id = newId(used)
      items.push({ id, text: truncate(c.text) })
      key.questions[id] = { canary: c.code }
    }
    files.questions = messageTask('questions', items, labelsFile('questions'))
  }
  // sessions
  {
    const items: SessionItem[] = []
    for (const s of selectSessions(input.sessions, input.year, rng)) {
      const id = newId(used)
      items.push({
        id,
        ...s.skeleton,
        firstMessage: mask(s.first),
        samples: s.samples.map(mask),
      })
      key.sessions[id] = { session: s.meta }
    }
    key.samples[1] = items.length
    for (const c of pick(canaries.sessions, CANARY_COUNT.sessions, rng)) {
      const id = newId(used)
      items.push({ id, ...c.skeleton, firstMessage: c.firstMessage, samples: c.samples })
      key.sessions[id] = { canary: c.code }
    }
    files.sessions = sessionTask(shuffle(items, rng), labelsFile('sessions'))
  }
  // verdict (+ F/J axes)
  {
    const sentences = pick(canaries.verdict, CANARY_COUNT.sentences, rng).map((c) => {
      const id = newId(used)
      key.verdict.sentences[id] = c.verdict as 'PASS' | 'REJECT'
      return { id, text: c.text }
    })
    // half the profiles per axis
    const byAxis = (axis: 'feeling' | 'judging') =>
      pick(
        canaries.axes.filter((c) => axisOf(c.code) === axis),
        CANARY_COUNT.profiles / 2,
        rng,
      )
    const profiles = shuffle([...byAxis('feeling'), ...byAxis('judging')], rng).map((c) => {
      const id = newId(used)
      key.verdict.profiles[id] = c.code
      return { id, axis: axisOf(c.code), text: c.text }
    })
    files.verdict = verdictTask(
      summarize(msgs, input.sessions, input.year),
      selectVerdictSamples(msgs, rng).map((m) => mask(m.text)),
      sentences,
      profiles,
      labelsFile('verdict'),
    )
  }
  // shuffle message items so canaries are not at the end
  for (const t of ['anger', 'questions'] as const) {
    const f = files[t] as { items: MessageItem[] }
    f.items = shuffle(f.items, rng)
  }
  return { files, key }
}

function messageTask(task: 'anger' | 'questions', items: MessageItem[], out: string): object {
  const ids = items.map((i) => i.id)
  return {
    task,
    rubric: rubricPath(RUBRIC[task]),
    instructions: [...COMMON_RULES, `Placeholders: ${PLACEHOLDERS}`],
    output: {
      file: out,
      format: '{ "<id>": "<CODE>", ... } with one entry per item id.',
      codes: taskCodes(task),
      schema: labelsSchema(task, ids),
    },
    items,
  }
}

function sessionTask(items: SessionItem[], out: string): object {
  const ids = items.map((i) => i.id)
  return {
    task: 'sessions',
    rubric: rubricPath(RUBRIC.sessions),
    instructions: [
      ...COMMON_RULES,
      'Each item is one session: turns, interrupts, planMode and tools are its skeleton; firstMessage and samples are typed messages in time order.',
      `Placeholders: ${PLACEHOLDERS}`,
    ],
    output: {
      file: out,
      format: '{ "<id>": "<CODE>", ... } with one entry per session id.',
      codes: taskCodes('sessions'),
      schema: labelsSchema('sessions', ids),
    },
    items,
  }
}

function verdictTask(
  summary: object,
  samples: string[],
  sentences: { id: string; text: string }[],
  profiles: { id: string; axis: string; text: string }[],
  out: string,
): object {
  const axisEnum = (axis: 'feeling' | 'judging') => ({ enum: AXIS_CODES[axis] })
  return {
    task: 'verdict',
    rubric: rubricPath(RUBRIC.verdict),
    axesRubric: rubricPath(RUBRIC.axes),
    instructions: [
      'Read both rubrics first (verdict.md for the three sentences, persona-axes.md for the two axes).',
      'verdicts: exactly 3 sentences about the user, in Traditional Chinese, each one sentence of at most 40 graphemes. No repo, project, product, company or person names, no handles, no URLs, paths, emails, command flags or secrets, no quotes of the messages.',
      'axes: one F-axis code (feeling) and one J-axis code (judging) for the user, from summary and samples.',
      'sentences: judge each one PASS or REJECT with the verdict.md hard and soft rules.',
      'profiles: give each profile one code on its axis (feeling -> F_*, judging -> J_*).',
      'Do not quote the messages and do not put any secret, name, path or personal data in the labels file.',
      `Placeholders: ${PLACEHOLDERS}`,
    ],
    output: {
      file: out,
      format:
        '{ "verdicts": ["…", "…", "…"], "axes": { "feeling": "F_…", "judging": "J_…" }, "sentences": { "<id>": "PASS" | "REJECT" }, "profiles": { "<id>": "<code>" } }',
      schema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        required: ['verdicts', 'axes', 'sentences', 'profiles'],
        additionalProperties: false,
        properties: {
          verdicts: {
            type: 'array',
            minItems: 3,
            maxItems: 3,
            items: { type: 'string', minLength: 1, maxLength: 200 },
          },
          axes: {
            type: 'object',
            required: ['feeling', 'judging'],
            additionalProperties: false,
            properties: { feeling: axisEnum('feeling'), judging: axisEnum('judging') },
          },
          sentences: {
            type: 'object',
            required: sentences.map((s) => s.id),
            additionalProperties: false,
            properties: Object.fromEntries(
              sentences.map((s) => [s.id, { enum: ['PASS', 'REJECT'] }]),
            ),
          },
          agent: {
            description:
              'Optional agents.json key of the agent that wrote these labels (for example "claude-code"); needed only when finalize runs outside the agent.',
            type: 'string',
          },
          profiles: {
            type: 'object',
            required: profiles.map((p) => p.id),
            additionalProperties: false,
            properties: Object.fromEntries(
              profiles.map((p) => [p.id, axisEnum(p.axis as 'feeling' | 'judging')]),
            ),
          },
        },
      },
    },
    summary,
    samples,
    sentences,
    profiles,
  }
}

/** Write task files (0600) into tasksDir and the key into outDir. */
export async function writeTasks(built: Built, tasksDir: string, outDir: string): Promise<void> {
  await mkdir(tasksDir, { recursive: true, mode: 0o700 })
  for (const [name, body] of Object.entries(built.files))
    await writeFile(join(tasksDir, `${name}.json`), JSON.stringify(body, null, 2) + '\n', {
      mode: 0o600,
    })
  await writeFile(join(outDir, KEY_FILE), JSON.stringify(built.key), { mode: 0o600 })
}
