import type { DecodeResult } from '../src/core'
import type { Payload } from '../src/schema'

declare module 'vitest/browser' {
  interface BrowserCommands {
    sc42NodeEncode: (payload: Payload) => Promise<string>
    sc42NodeDecode: (text: string) => Promise<DecodeResult>
  }
}
