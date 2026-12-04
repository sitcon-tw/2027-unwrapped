import { join } from 'node:path'

export interface OutPaths {
  dir: string
  state: string
  sc42: string
  tasks: string
  labels: string
}

/** Everything the collector writes lives in ~/.sitcon-unwrapped. */
export function outPaths(home: string): OutPaths {
  const dir = join(home, '.sitcon-unwrapped')
  return {
    dir,
    state: join(dir, 'state.json'),
    sc42: join(dir, 'sc42.txt'),
    tasks: join(dir, 'tasks'),
    labels: join(dir, 'labels'),
  }
}
