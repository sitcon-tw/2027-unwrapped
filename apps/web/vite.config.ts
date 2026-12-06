import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // /lab is a dev review board. It exists in `vite dev`, or in a build only when
  // VITE_LAB=1 (Playwright e2e). A literal define lets the bundler drop it.
  const lab = command === 'serve' || env.VITE_LAB === '1'
  return {
    base: env.VITE_BASE_PATH || '/',
    define: { __LAB__: JSON.stringify(lab) },
    plugins: [react(), tailwindcss()],
    // The offscreen universe worker (src/universe/offscreen.worker.ts) is a module worker.
    worker: { format: 'es' as const },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
