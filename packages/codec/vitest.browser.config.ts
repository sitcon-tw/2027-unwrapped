import { playwright } from '@vitest/browser-playwright'
import type { BrowserCommand } from 'vitest/node'
import { defineProject } from 'vitest/config'

import type * as NodeCodec from './src/node'
import type { Payload } from './src/schema'

// Server-side commands let the browser tests hand strings to the Node codec and back, so the
// round trip really crosses zlib <-> Compression Streams. The codec is loaded through Vite's
// module runner rather than imported here, so the config itself stays plain.
const nodeCodec = (ctx: Parameters<BrowserCommand>[0]): Promise<typeof NodeCodec> =>
  ctx.project.import<typeof NodeCodec>(new URL('./src/node.ts', import.meta.url).pathname)
const sc42NodeEncode: BrowserCommand<[payload: Payload]> = async (ctx, payload) =>
  (await nodeCodec(ctx)).encodeSync(payload)
const sc42NodeDecode: BrowserCommand<[text: string]> = async (ctx, text) =>
  (await nodeCodec(ctx)).decodeSync(text)

export default defineProject({
  test: {
    name: 'codec-browser',
    include: ['src/**/*.browser.test.ts', 'test/**/*.browser.test.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: 'chromium' }],
      commands: { sc42NodeEncode, sc42NodeDecode },
    },
  },
})
