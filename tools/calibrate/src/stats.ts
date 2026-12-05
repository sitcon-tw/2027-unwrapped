// Small descriptive statistics. Pure.

export const mean = (xs: readonly number[]): number =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN

/** Sample standard deviation (n - 1). NaN below two values. */
export function sd(xs: readonly number[]): number {
  if (xs.length < 2) return NaN
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

/** Linear-interpolated quantile (type 7, the R and NumPy default). NaN on empty input. */
export function quantile(xs: readonly number[], q: number): number {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const h = (s.length - 1) * q
  const lo = Math.floor(h)
  const hi = Math.ceil(h)
  return s[lo]! + (h - lo) * (s[hi]! - s[lo]!)
}

export const median = (xs: readonly number[]): number => quantile(xs, 0.5)

export interface Summary {
  n: number
  min: number
  p10: number
  p25: number
  median: number
  p75: number
  p90: number
  max: number
  mean: number
  sd: number
}

export function summarize(xs: readonly number[]): Summary {
  return {
    n: xs.length,
    min: xs.length ? Math.min(...xs) : NaN,
    p10: quantile(xs, 0.1),
    p25: quantile(xs, 0.25),
    median: median(xs),
    p75: quantile(xs, 0.75),
    p90: quantile(xs, 0.9),
    max: xs.length ? Math.max(...xs) : NaN,
    mean: mean(xs),
    sd: sd(xs),
  }
}

/** Seeded PRNG (mulberry32) and a Box-Muller standard normal on top of it. */
export function rng(seed: number): { uniform: () => number; gauss: () => number } {
  let a = seed >>> 0
  const uniform = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const gauss = (): number =>
    Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform())
  return { uniform, gauss }
}

/**
 * Split `total` into integer parts proportional to `weights` (largest remainder). All-zero
 * weights spread evenly.
 */
export function apportion(weights: readonly number[], total: number): number[] {
  const w = weights.some((x) => x > 0) ? weights.map((x) => Math.max(0, x)) : weights.map(() => 1)
  const sum = w.reduce((a, b) => a + b, 0)
  const exact = w.map((x) => (x / sum) * total)
  const out = exact.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0])
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k]![1]]!++
  return out
}
