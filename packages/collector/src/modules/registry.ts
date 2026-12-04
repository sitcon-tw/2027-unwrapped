// Module registry and the hook points B5 plugs into.
//
// collect runs the adapters in COLLECT_ORDER (agent before git, so transcript working
// directories feed repo discovery; semantic and leaks last, so they can use ctx.shared).
// finalize calls each enabled module's `finalize` hook as step 1 (validation): B5 registers
// `semantic` and `leaks` here with a collect step that writes task files and a finalize step
// that validates labels and returns the module data.

import type { Payload } from '@unwrapped/codec/node'

import { agentModule } from '../agents'
import { gitModule } from '../git'
import { leaksModule } from '../leaks'
import { semanticModule } from '../semantic'
import { shellModule } from '../shell'
import type { CollectContext, ModuleAdapter, ModuleName, ModuleResult, PreviewLine } from './types'

/** What a finalize hook gets: the state saved by collect, and where task files live. */
export interface FinalizeContext {
  home: string
  /** ~/.sitcon-unwrapped */
  outDir: string
  /** ~/.sitcon-unwrapped/tasks */
  tasksDir: string
  /** ~/.sitcon-unwrapped/labels */
  labelsDir: string
  /** Results saved by collect, by module. */
  collected: Partial<Record<ModuleName, ModuleResult>>
  /** Private hand-off saved by collect (never in the payload). */
  local: LocalState
  /** Payload modules built so far (deterministic modules first). */
  payload: Partial<Payload>
  /** agents.json id of the agent running finalize (detected from the environment). */
  agent: number
  /** Set this to override meta 1 (the agent that did the semantic step). */
  setAgent(id: number): void
}

/** Collector-private data kept in state.json between collect and finalize. */
export interface LocalState {
  /** Repo names for B5's verdict check. */
  repoNames: string[]
}

export interface FinalizeOutcome {
  /** Problems that make finalize refuse to encode. Plain sentences, no paths. */
  issues: string[]
  /** Module data to put in the payload; null leaves the module out. Undefined keeps collect's data. */
  data?: unknown
  preview?: PreviewLine[]
}

export interface PluggableModule extends ModuleAdapter {
  /** finalize step 1. Absent: the collected data is used as is. */
  finalize?(fctx: FinalizeContext): Promise<FinalizeOutcome>
  /** Files to delete after a successful finalize (task files), besides tasks/ and labels/. */
  cleanup?: string[]
}

/** Every module this build knows. semantic and leaks are added by B5. */
export const MODULES: Partial<Record<ModuleName, PluggableModule>> = {
  agent: agentModule,
  git: gitModule,
  shell: shellModule,
  semantic: semanticModule,
  leaks: leaksModule,
}

/** Register a module (B5: `registerModule(semanticModule)`). */
export function registerModule(m: PluggableModule): void {
  MODULES[m.name] = m
}

export const COLLECT_ORDER: readonly ModuleName[] = ['agent', 'git', 'shell', 'leaks', 'semantic']

export type { CollectContext }
