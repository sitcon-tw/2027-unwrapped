# Deploying this build

This directory is a finished static site built by `.github/workflows/web-deploy.yml`.

| File                    | Purpose                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `assets/` | The app. `assets/` names are content-hashed, so they can be cached forever.                                                                                                                                       |
| `config.json`           | Read by the app at startup: `apiBase`, `allowedBackends`, `gtmId`, `cfpUrl`, `ticketsUrl`, `contactEmail`. Edit it on the host to change any of these without a rebuild. Serve it with `Cache-Control: no-cache`. |
| `_headers`              | CSP and security headers, in Cloudflare Pages / Netlify format.                                                                                                                                                   |
| `_redirects`            | SPA fallback: every unknown path is answered with `index.html` and status 200.                                                                                                                                    |

## Deep links

The app routes on the client (`/start`, `/story`, `/cards`, `/quiz`, `/me`, `/wall`, `/auth/github`, ...). A
request for any such path must return `index.html` with status 200, never a 404 page or a
redirect to `/`, or reloads and shared links break. `/auth/github` matters most: GitHub sends
the user back to `https://<host><base>auth/github?code=...&state=...`, and if that 404s the
sign-in fails.

- **Cloudflare Pages / Netlify**: `_redirects` does it. Cloudflare Pages also falls back to
  `index.html` on its own when the site has no top-level `404.html`.
- **GitHub Pages** (backup host): it ignores `_redirects` and `_headers`. Copy `index.html` to
  `404.html` (GitHub serves it, with status 404, for unknown paths; the app still boots and
  routes). Set CSP through a `<meta http-equiv>` only if needed; the other headers cannot be set.
- **nginx**: `try_files $uri $uri/ <base>index.html;` inside the `location <base>` block, and
  copy the `_headers` values into `add_header ... always;` lines.
- **Caddy**: `try_files {path} <base>index.html` and `header` lines from `_headers`.

Existing files (assets, `config.json`) must be served before the fallback.

## Base path

The build is for one base path, the `VITE_BASE_PATH` it was built with (shown in the run
summary). Serving it under another path breaks asset URLs: rebuild instead.

## Headers

`_headers` was generated for the API origin of this environment. If the API moves, rebuild,
or edit `connect-src` and `img-src` in `_headers` together with `apiBase` in `config.json`.
