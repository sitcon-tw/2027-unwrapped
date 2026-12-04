/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BASE_PATH?: string
  readonly VITE_API_BASE?: string
  /** '1' registers /lab in a non-dev build (Playwright e2e only; never in production). */
  readonly VITE_LAB?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** True in `vite dev`, or in a build with VITE_LAB=1. Replaced by a literal at build time. */
declare const __LAB__: boolean
