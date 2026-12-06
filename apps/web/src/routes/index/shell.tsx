// The home shell (P3, home LCP). Under a slow network the app's JavaScript arrives well after its
// CSS, and the home page used to paint nothing until then (LCP ~4.3 s on slow 4G with a 4x CPU
// slowdown). At build time (vite.config.ts) this module renders the real home view into
// index.html, so the page paints as soon as the CSS is in. Its enters are CSS animations with the
// motion tokens' durations, easings and offsets, i.e. the same motion Motion plays on the page.
// The page then mounts under it and takes over once both are still (shell-handoff.ts).
//
// Build only: never import this from app code (it pulls in react-dom/server).

import { flowCopy } from '@unwrapped/content/copy/flow'
import type { CSSProperties, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { VARIABLE_FAMILY } from '@/cards/compositor/fonts'
import { FlowFrame } from '@/flow/ui'
import { duration, ease, offset, scale } from '@/styles/motion'

import { HOME_LINK_CLASS, HomeView } from './home-view'
import { SHELL_ID } from './shell-handoff'
import { WORDMARK_SIZES } from './wordmark'

const noop = () => {}

/** flow/ui's Enter as a plain element: the shell's CSS animates it (see shellCss). */
function ShellEnter({
  at,
  hero = false,
  className,
  children,
}: {
  at: number
  hero?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={className}
      data-shell-enter={hero ? 'hero' : ''}
      // The wordmark waits, unpainted, for its fit and its face (shellFitScript). In the markup:
      // the parser may paint the shell before the script after it has run.
      data-shell-wait={hero ? '' : undefined}
      style={{ '--shell-at': `${at}ms` } as CSSProperties}
    >
      {children}
    </div>
  )
}

/** Attributes the page's scripts and tests look for; the shell must not answer to them. */
const PAGE_ONLY_ATTRS = /\s(?:data-route|data-legible-scope|data-legible|data-flow-steps)="[^"]*"/g

/** The home view as static markup, inside the page's frame. */
export function shellMarkup(): string {
  const html = renderToStaticMarkup(
    <FlowFrame route="index">
      <HomeView
        Enter={ShellEnter}
        onStart={noop}
        onNoAgent={noop}
        onQuiz={noop}
        links={
          <>
            <button type="button" className={HOME_LINK_CLASS} tabIndex={-1}>
              {flowCopy.homePrivacy.text}
            </button>
            <button type="button" className={HOME_LINK_CLASS} tabIndex={-1}>
              {flowCopy.homeMusicCredit.text}
            </button>
          </>
        }
      />
    </FlowFrame>,
  )
  return html.replace(PAGE_ONLY_ATTRS, '')
}

const bezier = (b: readonly number[]) => `cubic-bezier(${b.join(',')})`

/**
 * The shell's CSS: fixed over the page until the hand-over (pointer events pass through to the
 * page below), and Enter's motion as keyframes. Reduced motion drops the transforms, as Motion
 * does under MotionConfig reducedMotion="always".
 */
export function shellCss(): string {
  const e = bezier(ease.enter)
  return [
    `#${SHELL_ID}{position:fixed;inset:0;z-index:1;overflow:hidden;pointer-events:none}`,
    `[data-no-shell] #${SHELL_ID}{display:none}`,
    `@keyframes shell-rise{from{opacity:0;transform:translateY(${offset.enterY}px)}}`,
    `@keyframes shell-hero{from{opacity:0;transform:scale(${scale.heroFrom})}}`,
    `@keyframes shell-fade{from{opacity:0}}`,
    `#${SHELL_ID} [data-shell-enter]{animation:shell-rise ${duration.enter}ms ${e} var(--shell-at) backwards}`,
    `#${SHELL_ID} [data-shell-enter=hero]{animation-name:shell-hero;animation-duration:${duration.enterHero}ms}`,
    `@media (prefers-reduced-motion:reduce){#${SHELL_ID} [data-shell-enter]{animation-name:shell-fade}}`,
    // Waiting for the wordmark's face (shellFitScript): not painted, not started.
    `#${SHELL_ID} [data-shell-wait]{animation:none;opacity:0}`,
  ].join('')
}

/**
 * Runs in <head> before anything paints: the shell is the home page's, so any other route (the
 * same index.html serves every path) hides it.
 */
export function shellHeadScript(base: string): string {
  const home = JSON.stringify(base.replace(/\/+$/, ''))
  return `if(location.pathname.replace(/\\/+$/,'')!==${home})document.documentElement.setAttribute('data-no-shell','')`
}

/** Longest the shell's wordmark waits for its face before entering in a fallback. */
export const SHELL_FONT_WAIT_MS = 2000

/**
 * Runs right after the shell's markup, before its first paint:
 * - Wordmark's fit (wordmark.tsx, fitSize), on its layout width as the page measures it, and
 *   again when web fonts finish loading, as the page's ResizeObserver does;
 * - the wordmark (the LCP element) enters once its face is ready, at most SHELL_FONT_WAIT_MS
 *   late: painted first in a fallback face, it would change size when the face arrives and the
 *   page's wordmark would count as a later, larger LCP. Its face is the last @font-face of the
 *   family whose unicode-range covers every letter (the one the browser draws it with; the
 *   family's other slices may cover them too, so document.fonts.load would wait for those as
 *   well). That face is preloaded (vite.config.ts), so this usually costs nothing.
 */
export function shellFitScript(): string {
  const sizes = JSON.stringify(WORDMARK_SIZES.map((s) => [s.cls, s.rem]))
  return `(function(){var S=${sizes},F=${JSON.stringify(VARIABLE_FAMILY)},h=document.querySelector('#${SHELL_ID} h1[data-wordmark]');if(!h)return;var at=0,e=h.parentElement,t=h.textContent||'';function fit(){var m=h.offsetWidth,a=e.clientWidth,r=S[at][1],i=-1;if(m<=0)return;for(var k=0;k<S.length;k++)if(m*S[k][1]/r<=a){i=k;break}if(i<0)i=S.length-1;if(i===at)return;h.classList.remove(S[at][0]);h.classList.add(S[i][0]);h.setAttribute('data-wordmark',S[i][0]);at=i}function go(){if(!e.hasAttribute('data-shell-wait'))return;fit();e.removeAttribute('data-shell-wait');if(performance.mark)performance.mark('shell:wordmark')}function cov(u,c){return u.split(',').some(function(p){p=p.trim().slice(2);var lo,hi;if(p.indexOf('?')>=0){lo=parseInt(p.split('?').join('0'),16);hi=parseInt(p.split('?').join('F'),16)}else{var m=p.split('-');lo=parseInt(m[0],16);hi=m[1]?parseInt(m[1],16):lo}return c>=lo&&c<=hi})}fit();if(!document.fonts){go();return}document.fonts.addEventListener('loadingdone',fit);var face=null;document.fonts.forEach(function(f){if(f.family.replace(/["']/g,'')!==F)return;for(var i=0;i<t.length;i++)if(!cov(f.unicodeRange,t.charCodeAt(i)))return;face=f});if(!face||face.status==='loaded'){go();return}face.load().then(go,go);setTimeout(go,${SHELL_FONT_WAIT_MS})})()`
}

/** Everything vite.config.ts puts into index.html. */
export function renderHomeShell(base: string) {
  return {
    html: `<div id="${SHELL_ID}" aria-hidden="true" inert>${shellMarkup()}</div>`,
    css: shellCss(),
    headScript: shellHeadScript(base),
    fitScript: shellFitScript(),
  }
}
