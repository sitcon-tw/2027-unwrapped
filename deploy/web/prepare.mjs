#!/usr/bin/env node
// Turns a `vite build` output into a deployable static site: writes _headers (CSP and other
// security headers) and config.json into the dist directory. _headers is read by Cloudflare
// Pages (and Netlify); for other hosts see deploy/README.md#frontend.
//
// No _redirects: Cloudflare Pages serves the root index.html for any path with no asset as long
// as there is no top-level 404.html, and its _redirects rules run even when an asset exists,
// so a catch-all `/* /index.html 200` would answer the JS bundles and config.json with HTML.
//
//   node deploy/web/prepare.mjs <dist dir>
//
// Environment (all optional except API_ORIGIN in production builds):
//   API_ORIGIN        https origin of the API, e.g. https://api-unwrapped.sitcon.party
//   ALLOWED_BACKENDS  extra API origins users may pick in /settings, comma separated
//   BASE_PATH         the VITE_BASE_PATH the build used (default /)
//   GTM_ID            GTM container id; empty keeps analytics off and GTM out of the CSP
//   META_PIXEL        `true` when the GTM container fires the Meta Pixel template: allows
//                     connect.facebook.net (script) and www.facebook.com (img, connect). Needs
//                     GTM_ID. The template's optional jsDelivr/unpkg loader stays blocked.
//   CFP_URL, TICKETS_URL, CONTACT_EMAIL   config.json fields (defaults in the app)

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { inlineScriptSources } from './inline-scripts.mjs'

const dist = process.argv[2]
if (!dist || !existsSync(join(dist, 'index.html'))) {
  console.error('usage: prepare.mjs <dist dir containing index.html>')
  process.exit(2)
}

const env = (k) => (process.env[k] ?? '').trim()

/** An origin (scheme://host[:port]) from a URL string, https only unless localhost. */
function origin(value, name) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} is not a URL: ${value}`)
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
    throw new Error(`${name} must be https: ${value}`)
  if (url.username || url.password) throw new Error(`${name} must not carry credentials`)
  return url.origin
}

let basePath = env('BASE_PATH') || '/'
if (!basePath.startsWith('/')) basePath = '/' + basePath
if (!basePath.endsWith('/')) basePath += '/'

const apiOrigin = env('API_ORIGIN') ? origin(env('API_ORIGIN'), 'API_ORIGIN') : null
const extraBackends = env('ALLOWED_BACKENDS')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => origin(s, 'ALLOWED_BACKENDS'))
const backends = [...new Set([apiOrigin, ...extraBackends].filter(Boolean))]

const gtmId = env('GTM_ID')
if (gtmId && !/^GTM-[A-Z0-9]{4,12}$/.test(gtmId)) throw new Error(`GTM_ID looks wrong: ${gtmId}`)
const metaPixelRaw = env('META_PIXEL').toLowerCase()
if (!['', 'true', 'false'].includes(metaPixelRaw))
  throw new Error(`META_PIXEL must be true or false: ${metaPixelRaw}`)
const metaPixel = metaPixelRaw === 'true'
if (metaPixel && !gtmId) throw new Error('META_PIXEL needs GTM_ID: the Pixel is fired by GTM')

// --- config.json: read by the app at startup, editable on the host without a rebuild.
const configPath = join(dist, 'config.json')
const base = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : {}
const config = {
  ...base,
  apiBase: apiOrigin,
  allowedBackends: backends,
  gtmId: gtmId || null,
}
for (const [key, name] of [
  ['cfpUrl', 'CFP_URL'],
  ['ticketsUrl', 'TICKETS_URL'],
  ['contactEmail', 'CONTACT_EMAIL'],
])
  if (env(name)) config[key] = env(name)
writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n')

// --- _headers
const gtm = gtmId ? ['https://www.googletagmanager.com'] : []
const gtmConnect = gtmId
  ? [
      'https://www.google-analytics.com',
      'https://*.google-analytics.com',
      'https://*.analytics.google.com',
    ]
  : []
// Meta Pixel through GTM (opt-in): fbevents.js, and its /tr hits as image or beacon.
const pixelScript = metaPixel ? ['https://connect.facebook.net'] : []
const pixelHits = metaPixel ? ['https://www.facebook.com'] : []
// Inline scripts of the built index.html (the home shell's, P3) run by hash, not 'unsafe-inline':
// the hash of each, exactly as served. One that cannot be hashed fails the build.
let inlineScripts
try {
  inlineScripts = inlineScriptSources(readFileSync(join(dist, 'index.html'), 'utf8'))
} catch (error) {
  console.error(`cannot hash the inline scripts of ${join(dist, 'index.html')}: ${error.message}`)
  process.exit(1)
}

const csp = [
  "default-src 'self'",
  // Vite's own scripts are external modules; the inline ones are listed by hash. GTM (opt-in)
  // adds its loader host.
  ["script-src 'self'", ...inlineScripts, ...gtm, ...pixelScript].join(' '),
  // Motion and data-driven layout set style attributes; no external stylesheets.
  "style-src 'self' 'unsafe-inline'",
  // Card export draws GitHub avatars and API-rendered images onto canvas; blob:/data: for exports.
  [
    'img-src',
    "'self'",
    'data:',
    'blob:',
    'https://avatars.githubusercontent.com',
    ...backends,
    ...gtm,
    ...pixelHits,
  ].join(' '),
  "font-src 'self' data:",
  [
    'connect-src',
    "'self'",
    ...backends,
    'https://api.github.com',
    'https://avatars.githubusercontent.com',
    ...gtmConnect,
    ...pixelHits,
  ].join(' '),
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ')

const permissions = [
  'accelerometer=()',
  'autoplay=()',
  'camera=()',
  'display-capture=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'usb=()',
].join(', ')

const headers = `# Generated by deploy/web/prepare.mjs. Edit the generator, not this file.
${basePath}*
  Content-Security-Policy: ${csp}
  Referrer-Policy: no-referrer
  Permissions-Policy: ${permissions}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000

${basePath}assets/*
  Cache-Control: public, max-age=31536000, immutable

${basePath}config.json
  Cache-Control: no-cache

${basePath}index.html
  Cache-Control: no-cache
`
// Cloudflare Pages reads at most 2000 characters per _headers line.
const longest = Math.max(...headers.split('\n').map((line) => line.length))
if (longest > 2000) {
  console.error(`_headers has a line of ${longest} characters; Cloudflare Pages allows 2000`)
  process.exit(1)
}
// Referrer-Policy is no-referrer on purpose: index.html starts at no-referrer so the first
// requests of /auth/github never carry ?code= (D3-8), and the app relaxes it per page at runtime.
writeFileSync(join(dist, '_headers'), headers)

// --- SPA fallback: Cloudflare Pages does it on its own, but only without a top-level 404.html.
if (existsSync(join(dist, '404.html'))) {
  console.error('dist/404.html exists: it would turn off the SPA fallback on Cloudflare Pages')
  process.exit(1)
}
if (existsSync(join(dist, '_redirects'))) {
  console.error('dist/_redirects exists: Cloudflare Pages applies it even to real assets')
  process.exit(1)
}

console.log(`prepared ${dist}`)
console.log(`  base path   ${basePath}`)
console.log(
  `  api         ${apiOrigin ?? '(none: backend features off unless chosen in /settings)'}`,
)
console.log(`  backends    ${backends.join(', ') || '(none)'}`)
console.log(`  gtm         ${gtmId || 'off'}`)
console.log(`  inline js   ${inlineScripts.length} script(s) allowed by hash`)
