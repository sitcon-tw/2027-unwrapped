declare const __COLLECTOR_VERSION__: string | undefined

export const COLLECTOR_NAME = 'unwrapped'
/** Injected from package.json by tsup and vitest (define), so the bundle does not carry package.json. */
export const COLLECTOR_VERSION: string =
  typeof __COLLECTOR_VERSION__ === 'string' ? __COLLECTOR_VERSION__ : '0.0.0-dev'
