import { cssBezier, distance, duration, ease, popScale } from './motion'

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
    ' * Regenerate: UPDATE_MOTION_CSS=1 pnpm --filter web test -- motion */',
    '',
    '@theme static {',
  ]
  for (const [name, ms] of Object.entries(duration)) {
    lines.push(`  --duration-${kebab(name)}: ${ms}ms;`)
  }
  // Tailwind reads `duration-*` utilities from this namespace.
  for (const name of Object.keys(duration)) {
    lines.push(`  --transition-duration-${kebab(name)}: var(--duration-${kebab(name)});`)
  }
  for (const [name, curve] of Object.entries(ease)) {
    lines.push(`  --ease-${kebab(name)}: ${cssBezier(curve)};`)
  }
  lines.push('}', '')
  // Distances are not Tailwind namespaces; they feed the motion utilities and
  // collapse to zero under reduced motion (crossfade only).
  lines.push(':root {')
  lines.push(`  --motion-rise: ${distance.rise}px;`)
  lines.push(`  --motion-nudge: ${distance.nudge}px;`)
  lines.push(`  --motion-pop-scale: ${popScale};`)
  lines.push('}', '')
  lines.push('@media (prefers-reduced-motion: reduce) {')
  lines.push('  :root {')
  lines.push('    --motion-rise: 0px;')
  lines.push('    --motion-nudge: 0px;')
  lines.push('    --motion-pop-scale: 1;')
  lines.push('  }')
  lines.push('}', '')
  lines.push('/* Forced by the reduced-motion provider (lab toggle, tests). */')
  lines.push('[data-reduced-motion] {')
  lines.push('  --motion-rise: 0px;')
  lines.push('  --motion-nudge: 0px;')
  lines.push('  --motion-pop-scale: 1;')
  lines.push('}', '')
  return lines.join('\n')
}
