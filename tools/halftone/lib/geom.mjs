// Vector input: SVG path strings, flattened to polygons for hit testing.
// Supported commands: M L H V C S Q T Z (absolute and relative). Arcs are not
// supported; use the helpers below (ellipse, rect, …) which emit cubics.

/** @param {string} d */
function tokenize(d) {
  /** @type {(string|number)[]} */
  const out = []
  const re = /([MLHVCSQTZmlhvcsqtz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g
  let m
  while ((m = re.exec(d))) out.push(m[1] ?? Number(m[2]))
  return out
}

const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 }

/**
 * Flatten an SVG path to polygons (array of rings of [x, y]).
 * @param {string} d
 * @returns {number[][][]}
 */
export function flatten(d) {
  const t = tokenize(d)
  /** @type {number[][][]} */
  const rings = []
  /** @type {number[][]} */
  let ring = []
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0
  let cx = 0,
    cy = 0 // last control point (for S/T)
  let prev = ''
  let i = 0
  let cmd = ''
  const STEPS = 12
  const push = (/** @type {number} */ px, /** @type {number} */ py) => ring.push([px, py])
  const close = () => {
    if (ring.length > 2) rings.push(ring)
    ring = []
  }
  while (i < t.length) {
    if (typeof t[i] === 'string') cmd = /** @type {string} */ (t[i++])
    const up = cmd.toUpperCase()
    const rel = cmd !== up
    const n = ARITY[/** @type {keyof typeof ARITY} */ (up)]
    if (n === undefined) throw new Error(`Unsupported path command ${cmd}`)
    const a = /** @type {number[]} */ (t.slice(i, i + n))
    i += n
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    switch (up) {
      case 'M':
        close()
        x = a[0] + ox
        y = a[1] + oy
        sx = x
        sy = y
        push(x, y)
        cmd = rel ? 'l' : 'L'
        break
      case 'L':
        x = a[0] + ox
        y = a[1] + oy
        push(x, y)
        break
      case 'H':
        x = a[0] + (rel ? x : 0)
        push(x, y)
        break
      case 'V':
        y = a[0] + (rel ? y : 0)
        push(x, y)
        break
      case 'C':
      case 'S': {
        let x1, y1, x2, y2, ex, ey
        if (up === 'C') {
          ;[x1, y1, x2, y2, ex, ey] = [
            a[0] + ox,
            a[1] + oy,
            a[2] + ox,
            a[3] + oy,
            a[4] + ox,
            a[5] + oy,
          ]
        } else {
          const refl = prev === 'C' || prev === 'S'
          x1 = refl ? 2 * x - cx : x
          y1 = refl ? 2 * y - cy : y
          ;[x2, y2, ex, ey] = [a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]
        }
        for (let s = 1; s <= STEPS; s++) {
          const u = s / STEPS,
            v = 1 - u
          push(
            v * v * v * x + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * ex,
            v * v * v * y + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * ey,
          )
        }
        cx = x2
        cy = y2
        x = ex
        y = ey
        break
      }
      case 'Q':
      case 'T': {
        let x1, y1, ex, ey
        if (up === 'Q') {
          ;[x1, y1, ex, ey] = [a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]
        } else {
          const refl = prev === 'Q' || prev === 'T'
          x1 = refl ? 2 * x - cx : x
          y1 = refl ? 2 * y - cy : y
          ;[ex, ey] = [a[0] + ox, a[1] + oy]
        }
        for (let s = 1; s <= STEPS; s++) {
          const u = s / STEPS,
            v = 1 - u
          push(v * v * x + 2 * v * u * x1 + u * u * ex, v * v * y + 2 * v * u * y1 + u * u * ey)
        }
        cx = x1
        cy = y1
        x = ex
        y = ey
        break
      }
      case 'Z':
        x = sx
        y = sy
        close()
        break
    }
    prev = up
  }
  close()
  return rings
}

/** Even-odd point-in-polygon over all rings. */
export function inside(
  /** @type {number[][][]} */ rings,
  /** @type {number} */ px,
  /** @type {number} */ py,
) {
  let c = false
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i],
        [xj, yj] = r[j]
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c
    }
  }
  return c
}

/**
 * Distance to the nearest edge and that edge's direction (radians).
 * @returns {{ dist: number, angle: number }}
 */
export function nearestEdge(
  /** @type {number[][][]} */ rings,
  /** @type {number} */ px,
  /** @type {number} */ py,
) {
  let best = Infinity,
    angle = 0
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j],
        [bx, by] = r[i]
      const dx = bx - ax,
        dy = by - ay
      const len2 = dx * dx + dy * dy || 1e-9
      const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
      const qx = ax + u * dx - px,
        qy = ay + u * dy - py
      const dd = qx * qx + qy * qy
      if (dd < best) {
        best = dd
        angle = Math.atan2(dy, dx)
      }
    }
  }
  return { dist: Math.sqrt(best), angle }
}

/** Distance from a point to an open polyline. */
export function polylineDist(
  /** @type {number[][]} */ pts,
  /** @type {number} */ px,
  /** @type {number} */ py,
) {
  let best = Infinity,
    angle = 0
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1],
      [bx, by] = pts[i]
    const dx = bx - ax,
      dy = by - ay
    const len2 = dx * dx + dy * dy || 1e-9
    const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
    const qx = ax + u * dx - px,
      qy = ay + u * dy - py
    const dd = qx * qx + qy * qy
    if (dd < best) {
      best = dd
      angle = Math.atan2(dy, dx)
    }
  }
  return { dist: Math.sqrt(best), angle }
}

// ---- Shape helpers (return SVG path strings) ----

const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10

export function rect(
  /** @type {number} */ x,
  /** @type {number} */ y,
  /** @type {number} */ w,
  /** @type {number} */ h,
) {
  return `M${r1(x)} ${r1(y)}H${r1(x + w)}V${r1(y + h)}H${r1(x)}Z`
}

export function poly(/** @type {number[][]} */ pts) {
  return 'M' + pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z'
}

/** Ellipse as four cubics, optionally rotated (degrees). */
export function ellipse(
  /** @type {number} */ cx,
  /** @type {number} */ cy,
  /** @type {number} */ rx,
  /** @type {number} */ ry = rx,
  rot = 0,
) {
  const k = 0.5523
  const t = (rot * Math.PI) / 180
  const c = Math.cos(t),
    s = Math.sin(t)
  const P = (/** @type {number} */ x, /** @type {number} */ y) =>
    `${r1(cx + x * c - y * s)} ${r1(cy + x * s + y * c)}`
  return (
    `M${P(rx, 0)}` +
    `C${P(rx, ry * k)} ${P(rx * k, ry)} ${P(0, ry)}` +
    `C${P(-rx * k, ry)} ${P(-rx, ry * k)} ${P(-rx, 0)}` +
    `C${P(-rx, -ry * k)} ${P(-rx * k, -ry)} ${P(0, -ry)}` +
    `C${P(rx * k, -ry)} ${P(rx, -ry * k)} ${P(rx, 0)}Z`
  )
}

export function roundRect(
  /** @type {number} */ x,
  /** @type {number} */ y,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {number} */ r,
) {
  r = Math.min(r, w / 2, h / 2)
  const k = r * 0.4477
  return (
    `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}C${r1(x + w - k)} ${r1(y)} ${r1(x + w)} ${r1(y + k)} ${r1(x + w)} ${r1(y + r)}` +
    `V${r1(y + h - r)}C${r1(x + w)} ${r1(y + h - k)} ${r1(x + w - k)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)}` +
    `H${r1(x + r)}C${r1(x + k)} ${r1(y + h)} ${r1(x)} ${r1(y + h - k)} ${r1(x)} ${r1(y + h - r)}` +
    `V${r1(y + r)}C${r1(x)} ${r1(y + k)} ${r1(x + k)} ${r1(y)} ${r1(x + r)} ${r1(y)}Z`
  )
}

/** Concatenate several paths into one (even-odd combined). */
export function join(/** @type {string[]} */ ...ds) {
  return ds.join('')
}
