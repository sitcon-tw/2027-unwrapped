// Semantic module (payload key 4). collect writes the task files for the user's agent;
// finalize validates labels/<task>.json and computes the module. See PROMPT.md for the step the
// prompt gives the agent, and tasks.ts / validate.ts for the formats.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import agents from '@unwrapped/codec/dict/agents.json' with { type: 'json' }
import codes from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import { SemanticKey, type SemanticModule } from '@unwrapped/codec/node'

import type { FinalizeContext, FinalizeOutcome, PluggableModule } from '../modules/registry'
import type { CollectContext, ModuleResult, PreviewLine } from '../modules/types'
import { buildTasks, KEY_FILE, KEY_VERSION, writeTasks, type SemanticKeyFile } from './tasks'
import { validateLabels } from './validate'

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as unknown
  } catch {
    return undefined
  }
}

const codeName = (section: 'anger' | 'collab' | 'question', id: number | undefined): string =>
  id === undefined
    ? '-'
    : ((codes[section].entries as { id: number; code: string }[]).find((e) => e.id === id)?.code ??
      String(id))

function preview(m: SemanticModule): PreviewLine[] {
  const s = m[SemanticKey.samples]
  return [
    { label: 'samples', value: `${s[0]} frustrated / ${s[1]} sessions / ${s[2]} questions` },
    { label: 'canary accuracy', value: `${Math.round(m[SemanticKey.canary] / 10)}%` },
    { label: 'top anger reason', value: codeName('anger', m[SemanticKey.anger][0]?.[0]) },
    { label: 'top collaboration', value: codeName('collab', m[SemanticKey.collab][0]?.[0]) },
    { label: 'top question type', value: codeName('question', m[SemanticKey.questions][0]?.[0]) },
    ...m[SemanticKey.verdicts].map((v, i) => ({ label: `verdict ${i + 1}`, value: v })),
  ]
}

export const semanticModule: PluggableModule = {
  name: 'semantic',
  cleanup: [KEY_FILE],

  async collect(ctx: CollectContext): Promise<ModuleResult> {
    const out = join(ctx.home, '.sitcon-unwrapped')
    const tasksDir = join(out, 'tasks')
    const built = buildTasks({
      messages: ctx.shared.humanMessages,
      sessions: ctx.shared.sessions,
      year: ctx.year,
      repoNames: ctx.shared.repoNames,
      labelsDir: join(out, 'labels'),
    })
    if (!built)
      return {
        data: null,
        dataRange: [],
        preview: [{ label: 'tasks', value: 'none (no typed messages)' }],
      }
    await writeTasks(built, tasksDir, out)
    return {
      data: null,
      dataRange: [],
      preview: [
        { label: 'tasks', value: `${Object.keys(built.files).length} files in ${tasksDir}` },
      ],
    }
  },

  async finalize(fctx: FinalizeContext): Promise<FinalizeOutcome> {
    const key = (await readJson(join(fctx.outDir, KEY_FILE))) as SemanticKeyFile | undefined
    if (!key || key.v !== KEY_VERSION) return { issues: [], data: null } // collect wrote no tasks
    const labels = Object.fromEntries(
      await Promise.all(
        (['anger', 'sessions', 'questions', 'verdict'] as const).map(
          async (t) => [t, await readJson(join(fctx.labelsDir, `${t}.json`))] as const,
        ),
      ),
    )
    const r = validateLabels({
      key,
      labels,
      repoNames: fctx.local.repoNames,
      verdictFile: join(fctx.labelsDir, 'verdict.json'),
    })
    if (!r.ok) return { issues: r.issues }
    if (fctx.agent === 0) {
      // finalize ran outside the agent: take the agent the labels name, if any
      const named = (labels.verdict as { agent?: unknown } | undefined)?.agent
      const id = agents.entries.find((e) => e.key === named && e.id !== 0)?.id
      if (id === undefined)
        return {
          issues: [
            'semantic labels need the agent that wrote them: run finalize from the agent, or add "agent": "<agents.json key>" (for example "claude-code") to labels/verdict.json',
          ],
        }
      fctx.setAgent(id)
    }
    if (!fctx.payload[2]) return { issues: [], data: null }
    return { issues: [], data: r.data, preview: preview(r.data) }
  },
}
