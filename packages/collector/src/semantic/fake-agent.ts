// A stand-in for the user's agent in tests: reads every task file, opens the rubric it names,
// answers canaries from the rubric's canary table and labels real items with the rubric's
// priority rules (a crude keyword version), then writes labels/<task>.json.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

type Rec = Record<string, unknown>

export interface FakeAgentOptions {
  /** Answer every canary wrong (to exercise the quality gate). */
  wrongCanaries?: boolean
  /** Replace the verdict sentences. */
  verdicts?: string[]
}

function canaryBlock(rubric: string): Rec[] {
  const md = readFileSync(rubric, 'utf8')
  const m = /```json canaries\n([\s\S]*?)\n```/.exec(md)
  if (!m?.[1]) throw new Error(`rubric without canaries: ${rubric}`)
  return JSON.parse(m[1]) as Rec[]
}

const ANGER: [RegExp, string][] = [
  [/不存在|你編的|哪來的/, 'MADE_IT_UP'],
  [/你剛剛不是|上一輪說|一下說/, 'CONTRADICT'],
  [/我說過|講了不准|規則寫/, 'IGNORED_RULES'],
  [/沒叫你|誰叫你|不要亂加/, 'I_DIDNT_ASK'],
  [/TODO|刪掉讓它過|敷衍/, 'LAZY'],
  [/也是這樣錯|第.次了|又漏/, 'SAME_MISTAKE'],
  [/還是壞|又壞了|你說修好/, 'STILL_BROKEN'],
  [/不是這個意思|沒看懂/, 'MISUNDERSTOOD'],
  [/不要問|直接做/, 'JUST_DO_IT'],
  [/講重點|不用解釋|太長/, 'TOO_WORDY'],
  [/太慢|好慢/, 'TOO_SLOW'],
]

const QUESTION: [RegExp, string][] = [
  [/不要用.*改成|別開.*好嗎|為什麼不/, 'OVERRIDE'],
  [/你確定|真的有|不會.*壞/, 'CONFIRM'],
  [/為什麼|為何|\bwhy\b/i, 'WHY'],
  [/還是|哪個比較|差多少/, 'COMPARE'],
  [/怎麼|\bhow\b/i, 'HOW'],
  [/在哪/, 'WHERE'],
  [/什麼|在幹嘛/, 'WHAT'],
]

function collab(item: Rec): string {
  const first = String(item.firstMessage)
  const tools = (item.tools as string[]).reduce((s, t) => s + Number(t.split('×')[1]), 0)
  if (first.includes('⟦log⟧') || /救命|掛了|壞掉/.test(first)) return 'FIREFIGHTER'
  if (item.planMode === true || /先別寫|規劃|先討論/.test(first)) return 'PLANNER'
  if ((item.interrupts as number) >= 2) return 'SUPERVISOR'
  if ((item.turns as number) <= 3 && tools >= 5) return 'OUTSOURCE'
  return 'PAIR'
}

const first = (rules: [RegExp, string][], text: string, fallback: string) =>
  rules.find(([re]) => re.test(text))?.[1] ?? fallback

function wrong(code: string, codes: string[]): string {
  return codes.find((c) => c !== code) ?? code
}

/** Label every task in <home>/.sitcon-unwrapped/tasks. Returns the label objects written. */
export function runFakeAgent(home: string, opts: FakeAgentOptions = {}): Record<string, Rec> {
  const dir = join(home, '.sitcon-unwrapped', 'tasks')
  const out: Record<string, Rec> = {}
  for (const f of readdirSync(dir).sort()) {
    const task = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Rec
    const output = task.output as { file: string; codes?: string[] }
    const name = String(task.task)
    const labels: Rec = {}
    if (name === 'verdict') {
      const sentences = new Map(
        canaryBlock(String(task.rubric)).map((c) => [String(c.text), String(c.verdict)]),
      )
      const profiles = new Map(
        canaryBlock(String(task.axesRubric)).map((c) => [String(c.text), String(c.code)]),
      )
      labels.verdicts = opts.verdicts ?? [
        '你的問題總在深夜變多，像星星一樣。',
        '你常先列計畫，再放手讓我做。',
        '你很愛問為什麼，明年也繼續問吧？',
      ]
      labels.axes = { feeling: 'F_LEAN_F', judging: 'J_MIXED' }
      labels.sentences = Object.fromEntries(
        (task.sentences as Rec[]).map((s) => {
          const v = sentences.get(String(s.text)) ?? 'PASS'
          return [s.id, opts.wrongCanaries ? (v === 'PASS' ? 'REJECT' : 'PASS') : v]
        }),
      )
      labels.profiles = Object.fromEntries(
        (task.profiles as Rec[]).map((p) => {
          const c = profiles.get(String(p.text)) ?? `${p.axis === 'feeling' ? 'F' : 'J'}_MIXED`
          const [lo, hi] =
            p.axis === 'feeling' ? ['F_STRONG_M', 'F_STRONG_F'] : ['J_STRONG_I', 'J_STRONG_J']
          return [p.id, opts.wrongCanaries ? (c === lo ? hi : lo) : c]
        }),
      )
    } else {
      const codes = output.codes ?? []
      const known = new Map(
        canaryBlock(String(task.rubric)).map((c) => [
          String(name === 'sessions' ? c.firstMessage : c.text),
          String(c.code),
        ]),
      )
      for (const item of task.items as Rec[]) {
        const text = String(name === 'sessions' ? item.firstMessage : item.text)
        const canary = known.get(text)
        let code: string
        if (canary !== undefined) code = opts.wrongCanaries ? wrong(canary, codes) : canary
        else if (name === 'anger') code = first(ANGER, text, 'OTHER')
        else if (name === 'questions') code = first(QUESTION, text, 'OTHER')
        else code = collab(item)
        labels[String(item.id)] = code
      }
    }
    mkdirSync(dirname(output.file), { recursive: true })
    writeFileSync(output.file, JSON.stringify(labels, null, 2) + '\n')
    out[name] = labels
  }
  return out
}
