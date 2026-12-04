import {
  cssBezier,
  cssSpring,
  duration,
  ease,
  offset,
  scale,
  spring,
  springSettleMs,
  stagger,
  timing,
} from './motion'

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}

/**
 * Renders `motion.css` from the TS tokens so CSS transitions and Motion
 * animations share one set of numbers.
 */
export function renderMotionCss(): string {
  const lines: string[] = [
    '/* GENERATED from motion.ts by motion.test.ts. Do not edit by hand.',
    ' * Values: docs/design/motion-grammar.md.',
    ' * Regenerate: UPDATE_MOTION_CSS=1 pnpm --filter web test -- motion */',
    '',
    '@theme static {',
  ]
  for (const [name, ms] of Object.entries(duration)) {
    lines.push(`  --duration-${kebab(name)}: ${ms}ms;`)
  }
  // Springs as CSS: settle time + a linear() curve sampled from the spring.
  for (const [name, token] of Object.entries(spring)) {
    lines.push(`  --duration-spring-${kebab(name)}: ${springSettleMs(token)}ms;`)
  }
  // Tailwind reads `duration-*` utilities from this namespace.
  for (const name of Object.keys(duration)) {
    lines.push(`  --transition-duration-${kebab(name)}: var(--duration-${kebab(name)});`)
  }
  for (const [name, curve] of Object.entries(ease)) {
    lines.push(`  --ease-${kebab(name)}: ${cssBezier(curve)};`)
  }
  for (const [name, token] of Object.entries(spring)) {
    lines.push(`  --ease-spring-${kebab(name)}: ${cssSpring(token)};`)
  }
  lines.push('}', '')

  // Offsets, scales and staggers are not Tailwind namespaces; plain vars.
  lines.push(':root {')
  for (const [name, px] of Object.entries(offset)) {
    lines.push(`  --offset-${kebab(name)}: ${px}px;`)
  }
  for (const [name, value] of Object.entries(scale)) {
    lines.push(`  --scale-${kebab(name)}: ${value};`)
  }
  for (const [name, ms] of Object.entries(stagger)) {
    lines.push(`  --stagger-${kebab(name)}: ${ms}ms;`)
  }
  for (const [name, ms] of Object.entries(timing)) {
    lines.push(`  --timing-${kebab(name)}: ${ms}ms;`)
  }
  lines.push('')
  // What the motion-* utilities in theme.css read. Reduced motion swaps them.
  lines.push('  --motion-ui-in: var(--duration-ui);')
  lines.push('  --motion-ui-out: var(--duration-exit-fast);')
  lines.push('  --motion-ease-in: var(--ease-enter);')
  lines.push('  --motion-ease-out: var(--ease-exit);')
  lines.push('  --motion-enter-y: var(--offset-enter-y);')
  lines.push('  --motion-hero-from: var(--scale-hero-from);')
  lines.push('  --motion-press-scale: var(--scale-press);')
  lines.push('  --motion-sheet-in: var(--duration-spring-soft);')
  lines.push('  --motion-sheet-ease: var(--ease-spring-soft);')
  lines.push('}', '')

  // §11: opacity crossfade only, no travel, no scaling, no overshoot.
  const reduced = [
    '--motion-ui-in: var(--duration-crossfade);',
    '--motion-ui-out: var(--duration-crossfade);',
    '--motion-ease-in: var(--ease-linear);',
    '--motion-ease-out: var(--ease-linear);',
    '--motion-enter-y: 0px;',
    '--motion-hero-from: 1;',
    '--motion-press-scale: 1;',
    '--motion-sheet-in: var(--duration-crossfade);',
    '--motion-sheet-ease: var(--ease-linear);',
  ]
  lines.push('@media (prefers-reduced-motion: reduce) {')
  lines.push('  :root {')
  for (const line of reduced) lines.push(`    ${line}`)
  lines.push('  }')
  lines.push('}', '')
  lines.push('/* Forced by the reduced-motion provider (lab toggle, tests). */')
  lines.push('[data-reduced-motion] {')
  for (const line of reduced) lines.push(`  ${line}`)
  lines.push('}', '')
  return lines.join('\n')
}
