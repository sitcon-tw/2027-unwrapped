// Roo Code adapter (VS Code extension rooveterinaryinc.roo-cline).
//
// Reads <VS Code-family>/User/globalStorage/rooveterinaryinc.roo-cline/tasks/<taskId>/ in every
// fork and OS location (Code, Insiders, VSCodium, Cursor, Windsurf, ..., remote servers), with
// the Cline-style reader in cline.ts: ui_messages.json for events, history_item.json (or the
// tasks/_index.json index) for cwd (`workspace`), mode and the parent link. Roo has no say
// 'task': the first prompt is the first message (a say 'text'); follow-ups are say
// 'user_feedback'. Subtasks (parentTaskId set) are human: false. Plan: mode 'architect' (or
// 'plan'). Models: Roo keeps them only as <model> tags inside the environment details of
// api_conversation_history.json, so that file is scanned for those tags alone (nothing else in it
// is parsed or kept); reply N gets the Nth tag.
//
// Never read: tool inputs and results, task titles/prompts in the index, checkpoints, images.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import {
  clineReviver,
  globalStorageDirs,
  historyItems,
  readTaskRoots,
  type TaskInfo,
} from './cline'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { readJson, rec, Seen, str, type Rec } from './util'

/** Task info from history_item.json, else the tasks index entry. */
export async function rooTaskInfo(
  dir: string,
  id: string,
  index: Map<string, Rec>,
): Promise<TaskInfo> {
  const h = rec(await readJson(join(dir, 'history_item.json'), clineReviver)) ?? index.get(id)
  if (!h) return {}
  const mode = str(h.mode)
  return {
    cwd: str(h.workspace) || str(h.cwdOnTaskInitialization),
    human: !str(h.parentTaskId),
    plan: mode === 'architect' || mode === 'plan',
  }
}

export async function rooIndex(tasksRoot: string): Promise<Map<string, Rec>> {
  const m = await historyItems(join(tasksRoot, '_index.json'))
  if (m.size) return m
  return historyItems(join(tasksRoot, '..', 'state', 'taskHistory.json'))
}

export async function readRooFamily(
  ctx: CollectContext,
  extension: string,
  agent: number,
  label: string,
  skip?: (id: string) => boolean,
): Promise<AgentSourceData> {
  const out: AgentSession[] = []
  try {
    await readTaskRoots(
      ctx,
      globalStorageDirs(ctx, extension).map((d) => join(d, 'tasks')),
      new Seen(),
      { agent, modelTags: true, label, index: rooIndex, info: rooTaskInfo, skip },
      out,
    )
  } catch {
    ctx.warn('other', `${label} sessions could not be read`)
  }
  return { sessions: out, history: [] }
}

export const rooCode: AgentAdapter = {
  agent: AGENT.rooCode,
  read: (ctx) => readRooFamily(ctx, 'rooveterinaryinc.roo-cline', AGENT.rooCode, 'Roo Code'),
}
