import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, runnerImport } from 'vite'

const src = fileURLToPath(new URL('./src', import.meta.url))

/**
 * Pre-renders the home view into index.html (P3, home LCP): src/routes/index/shell.tsx, loaded
 * with Vite's module runner at build time. Build only; `vite dev` serves the plain page.
 */
function homeShell(): Plugin {
  let base = '/'
  return {
    name: 'unwrapped:home-shell',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    async transformIndexHtml(html, ctx) {
      const { module } = await runnerImport<typeof import('./src/routes/index/shell')>(
        `${src}/routes/index/shell.tsx`,
        {
          configFile: false,
          logLevel: 'error',
          resolve: { alias: { '@': src } },
          define: { __LAB__: 'false' },
        },
      )
      const shell = module.renderHomeShell(base)
      // The wordmark's face (the LCP element): the latin slice of the variable font. Its
      // @font-face rule is inlined (the app loads the other 107 later, main.tsx) and the file is
      // fetched with the CSS, so the shell paints the wordmark in its own face. Painted first in a
      // fallback, the page's wordmark would differ in size at the hand-over and count as a later
      // LCP.
      const bundle = ctx.bundle ?? {}
      const latin = Object.keys(bundle).find((f) =>
        /noto-sans-tc-latin-wght-normal-[\w-]+\.woff2$/.test(f),
      )
      let latinFace = ''
      for (const out of Object.values(bundle)) {
        if (out.type !== 'asset' || !out.fileName.endsWith('.css')) continue
        const css =
          typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source)
        latinFace =
          /@font-face\s*\{[^}]*noto-sans-tc-latin-wght-normal-[^}]*\}/.exec(css)?.[0] ?? ''
        if (latinFace) break
      }
      if (!latin || !latinFace) this.error('home shell: no latin face of the variable font')
      return html
        .replace('<head>', `<head>\n    <script>${shell.headScript}</script>`)
        .replace(
          '<title>',
          `<link rel="preload" as="font" type="font/woff2" crossorigin fetchpriority="high" href="${base}${latin}">\n    <title>`,
        )
        .replace('</head>', `    <style>${latinFace}${shell.css}</style>\n  </head>`)
        .replace(
          '<div id="root"></div>',
          `${shell.html}\n    <script>${shell.fitScript}</script>\n    <div id="root"></div>`,
        )
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // /lab is a dev review board. It exists in `vite dev`, or in a build only when
  // VITE_LAB=1 (Playwright e2e). A literal define lets the bundler drop it.
  const lab = command === 'serve' || env.VITE_LAB === '1'
  return {
    base: env.VITE_BASE_PATH || '/',
    define: { __LAB__: JSON.stringify(lab) },
    plugins: [react(), tailwindcss(), homeShell()],
    // The offscreen universe worker (src/universe/offscreen.worker.ts) is a module worker.
    worker: { format: 'es' as const },
    resolve: {
      alias: {
        '@': src,
      },
    },
  }
})
