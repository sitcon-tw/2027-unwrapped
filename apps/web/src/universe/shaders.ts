/**
 * GLSL ES 3.00 sources. Three passes:
 *
 * 1. HALFTONE (internal resolution, into a texture): splits the frame into a
 *    screen-space grid, evaluates the density field once per cell (nebula
 *    blobs, planet discs with a horizon arc, black-hole ring and accretion
 *    disc, orbit bands) and draws one SDF mark per cell: hollow ring in the
 *    dark, solid dot in the middle, leaf in the light. A soft nebula glow
 *    sits underneath.
 * 2. COMPOSITE (full resolution): upscales pass 1 and draws the crisp
 *    overlay: dashed orbits, `+` / `○` star marks, star-map lines and the
 *    042° label.
 * 3. PARTICLES (full resolution): one instanced point per commit.
 *
 * Coordinates: world units are half the short side; camera = centre, zoom,
 * roll. The quiet mask (mask.ts) is a texture with rows top-down: R = legibility
 * (DOM text and controls), G = story dim (setDimRects).
 */

import { BOKEH_PER_NEBULA } from './layout'
import { MAX_NEBULAE, ORBIT_ECCENTRICITY, ORBIT_SPACING } from './state'

const BOKEH_SLOTS = MAX_NEBULAE * BOKEH_PER_NEBULA

export const FULLSCREEN_VS = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const COMMON = /* glsl */ `
uniform vec2 uRes;
uniform vec4 uCam;       // centre.xy, zoom, roll
uniform sampler2D uMask; // quiet mask: R legibility, G story dim (rows top-down)

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

vec2 toWorld(vec2 px) {
  vec2 v = (px - 0.5 * uRes) / (0.5 * min(uRes.x, uRes.y));
  return rot(uCam.w) * v / uCam.z + uCam.xy;
}

vec2 maskAt(vec2 uv) { return texture(uMask, vec2(uv.x, 1.0 - uv.y)).rg; }
// How much to silence at uv (GL orientation): the legibility channel fully, the story dim
// scaled by k (the factor each pass has always used for it).
float quietAt(vec2 uv, float k) { vec2 m = maskAt(uv); return max(m.r, k * m.g); }
`

// Orbit geometry (state.ts orbitPlanePoint): ellipses sharing a focus at the orbit centre.
const ORBIT = /* glsl */ `
const float ORBIT_SPACING = ${ORBIT_SPACING.toFixed(4)};
const float ORBIT_ECC = ${ORBIT_ECCENTRICITY.toFixed(4)};
// Plane point p (focus at the origin, major axis on x) in orbit i's unit-circle frame; z = a.
vec3 orbitLocal(vec2 p, float i, float base) {
  float a = base * (1.0 + ORBIT_SPACING * i);
  float e = ORBIT_ECC * i;
  return vec3(p.x / a + e, p.y / (a * sqrt(1.0 - e * e)), a);
}
`

const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), u.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  return 0.5 * vnoise(p) + 0.3 * vnoise(p * 2.13 + 7.1) + 0.2 * vnoise(p * 4.37 + 1.7);
}
`

/**
 * Mark kinds, after the key visual's layers. The field pass stores one per cell in the two
 * low bits of its alpha (density in the upper six), so the halftone pass knows which marks
 * to draw without a second render target. Mipmaps blur the bits away, harmlessly: the glow
 * only reads density.
 */
const KINDS = /* glsl */ `
const float KIND_CLOUD = 0.0;  // galaxy and base-grid layers: ring → dot → quarter leaf
const float KIND_DISC = 1.0;   // black-hole layer, accretion disc: ring → dot → triangle leaf
const float KIND_RIM = 2.0;    // the hole's inner rim: a dark checker of dots and rings
const float KIND_BODY = 3.0;   // bodies layer: dots and rings only, a crisp lit limb
// Key-visual inks (sampled from the vector source, 2026-11-13 final).
const vec3 INDIGO = vec3(0.271, 0.365, 0.659);  // #455da8, the mid dots
const vec3 VIOLET = vec3(0.431, 0.380, 0.659);  // #6e61a8, the hollow rings
const vec3 BLUSH = vec3(0.965, 0.902, 0.941);   // #f6e6f0, the hottest leaves
const vec3 CREAM = vec3(1.0, 0.953, 0.890);
`

/**
 * Pass 0: the field, one texel per halftone cell. RGB = hue × density (premultiplied),
 * A = density in 6 bits + mark kind in 2 (see KINDS). Mipmapped afterwards so pass 1 can
 * read a blurred copy for the glow.
 *
 * Light is the key visual's 光 layer: bokeh discs (a flat plate with a hot core) in the
 * nebula colours. In the key visual that layer is overlaid on a dot grid, so light only
 * shows where there are marks; here the light sets each cell's density and hue, and a
 * cloud texture (wisps, voids) modulates it so it reads as matter, not as a gradient.
 */
export const FIELD_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
${NOISE}
${ORBIT}
${KINDS}
uniform float uCell;
uniform float uVortex;     // integrated swirl phase (radians)
uniform vec2 uNoise;
uniform vec4 uBokeh[${BOKEH_SLOTS}];   // x, y, radius, intensity (world units)
uniform vec3 uBokehCol[${BOKEH_SLOTS}];
uniform int uBokehCount;
uniform vec4 uPlanet[10];   // x, y, radius, halftone (MAX_PLANETS slots)
uniform vec3 uPlanetCol[10];
uniform float uPlanetEmph[10]; // per planet: 1 = normal, FOCUS_DIM = out of focus
uniform int uPlanetCount;  // slots in use: the loop stops there, so cost tracks real planets
uniform vec3 uBH;          // x, y, radius
uniform vec4 uOrbit;       // centre.xy, base radius, count
uniform vec2 uOrbitShape;  // cos(tilt), roll
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
// The hole is a little wider than tall, as in the key visual.
const float BH_ASPECT = 0.8;
out vec4 outColor;

float bhMask(vec2 w) {
  if (uBH.z <= 0.0) return 1.0;
  vec2 q = w - uBH.xy;
  return smoothstep(0.95, 1.01, length(vec2(q.x, q.y / BH_ASPECT)) / uBH.z);
}

void main() {
  vec2 w = toWorld(gl_FragCoord.xy * uCell);
  float d = 0.0;
  vec3 c = vec3(0.0);
  float kind = KIND_CLOUD;
  float kindW = 0.0;

  // Light: bokeh plates with hot cores.
  float light = 0.0;
  vec3 lc = vec3(0.0);
  for (int i = 0; i < ${BOKEH_SLOTS}; i++) {
    if (i >= uBokehCount) break;
    vec4 b = uBokeh[i];
    if (b.z <= 0.0 || b.w <= 0.0) continue;
    vec2 q = (w - b.xy) / b.z;
    float r2 = dot(q, q);
    if (r2 > 2.6) continue;
    float r = sqrt(r2);
    float plate = smoothstep(1.0, 0.78, r);
    float core = exp(-r2 * 3.2);
    float halo = exp(-r2 * 0.9) * 0.18;
    float v = b.w * (0.42 * plate + 0.5 * core + halo);
    light += v;
    lc += uBokehCol[i] * v;
  }

  // Matter: the cloud texture the light falls on. Ridged wisps, dark voids, fine grain.
  float tex = fbm(w * 3.1 + uNoise);
  float ridge = 1.0 - abs(2.0 * fbm(w * 1.6 + uNoise.yx + 3.7) - 1.0);
  float voids = smoothstep(0.6, 0.74, fbm(w * 4.6 + uNoise * 1.3 + 11.0));
  float r4 = ridge * ridge;
  float matter = (0.22 + 0.95 * smoothstep(0.38, 0.82, tex) + 0.6 * r4 * r4)
    * (1.0 - 0.92 * voids);
  d = light * matter;
  c = lc * matter;

  // Orbit bands: a faint string of brighter cells along each orbit, outer ones fainter.
  vec2 oq = rot(-uOrbitShape.y) * (w - uOrbit.xy);
  oq.y /= max(uOrbitShape.x, 0.12);
  for (int i = 0; i < 6; i++) {
    float a = clamp(uOrbit.w - float(i), 0.0, 1.0);
    if (a <= 0.0) break;
    vec3 ol = orbitLocal(oq, float(i), uOrbit.z);
    float e = (length(ol.xy) - 1.0) * ol.z;
    float g = a * 0.22 * exp(-e * e / 0.0012) * (0.4 + 1.6 * min(light, 1.0)) / (1.0 + 0.5 * float(i));
    d += g;
    c += mix(uSecondary, CREAM, 0.35) * g;
  }

  for (int i = 0; i < 10; i++) {
    if (i >= uPlanetCount) break;
    vec4 p = uPlanet[i];
    if (p.z <= 0.0) continue;
    float em = uPlanetEmph[i];
    vec2 q = (w - p.xy) / p.z;
    float r = length(q);
    // How much of this point faces the light (up and a little left).
    float lit = clamp(dot(q / max(r, 1e-3), normalize(vec2(-0.45, 0.9))) * 0.8 + 0.4, 0.0, 1.0);
    if (r < 1.0) {
      // The planet sits in front: it hides what is behind it.
      d *= 0.05;
      c *= 0.05;
      vec3 n = vec3(q, sqrt(1.0 - r * r));
      float lam = max(dot(n, normalize(vec3(-0.35, 0.75, 0.55))), 0.0);
      // Maria and craters, as in the key visual's moon: dark indigo seas in a lit crust.
      vec2 sq = q * 2.6 + uNoise.yx + float(i) * 3.1;
      float sea = smoothstep(0.5, 0.64, fbm(sq));
      float crater = smoothstep(0.72, 0.78, vnoise(q * 9.0 + uNoise + float(i)));
      float body = (0.12 + 0.62 * pow(lam, 1.2)) * mix(0.55, 1.0, p.w) * (1.0 - 0.6 * sea) * (1.0 - 0.5 * crater);
      // The lit limb: a band of near-touching cream dots along the bright side,
      // and a thin rim of dots all round.
      float limb = exp(-(1.0 - r) / 0.09) * 2.6 * lit + exp(-(1.0 - r) / 0.02) * 0.55;
      vec3 bodyCol = mix(INDIGO, uPlanetCol[i], 0.45);
      bodyCol = mix(bodyCol, VIOLET * 0.6, sea);
      d += (body + limb) * em;
      c += (bodyCol * body + mix(uPlanetCol[i], BLUSH, 0.8) * limb) * em;
      kind = KIND_BODY;
      kindW = 99.0;
    } else {
      float atmo = exp(-(r - 1.0) / 0.04) * 0.6 * lit * em;
      d += atmo;
      c += mix(uPlanetCol[i], CREAM, 0.4) * atmo;
    }
  }

  if (uBH.z > 0.0) {
    vec2 q = w - uBH.xy;
    float r = length(vec2(q.x, q.y / BH_ASPECT)) / uBH.z;
    vec2 qd = rot(-uOrbitShape.y) * q;
    qd.y /= 0.62;
    float rd = length(qd) / uBH.z;
    float ang = atan(qd.y, qd.x);
    // Two logarithmic arms wound round the hole, as in the key visual's vortex, torn by voids.
    float arm = 0.5 + 0.5 * cos(2.0 * ang - 2.8 * log(max(rd, 0.3)) - uVortex
      + 1.8 * fbm(qd * 2.4 + uNoise));
    arm *= arm;
    float holes = smoothstep(0.6, 0.72, vnoise(vec2(ang * 2.2 - uVortex * 0.5, rd * 5.0) + uNoise));
    float env = smoothstep(0.9, 1.2, rd) * exp(-pow(max(rd - 1.3, 0.0) / 1.6, 1.5));
    float disk = env * (0.1 + 0.95 * arm) * (1.0 - 0.9 * holes) * 0.85;
    // The white-hot ring right at the edge of the hole.
    float hot = r >= 1.0 ? exp(-(r - 1.0) / 0.08) * 3.2 : 0.0;
    // One side of the vortex leans to the scene's accent (pink), the other to its blues.
    float side = 0.5 + 0.5 * sin(ang + 0.9);
    vec3 diskCol = mix(mix(uSecondary, INDIGO, 0.25), mix(uAccent, uPrimary, 0.45), side);
    diskCol = mix(diskCol, BLUSH, 0.55 * (1.0 - smoothstep(1.05, 1.9, rd)));
    if (r < 1.0) {
      d = 0.0;
      c = vec3(0.0);
    }
    d += hot + disk;
    c += mix(uAccent, BLUSH, 0.85) * hot + diskCol * disk;
    if (hot + disk > 0.3 && rd < 2.2) {
      kind = KIND_DISC;
      kindW = hot + disk;
    }
    if (r > 0.8 && r < 1.0) {
      // The dark checker rim just inside the hole, faintly lit by the ring.
      float rl = (0.42 + 0.25 * arm) * smoothstep(0.8, 0.86, r);
      d = rl;
      c = mix(INDIGO, VIOLET, side) * rl;
      kind = KIND_RIM;
    }
    float hole = smoothstep(0.8, 0.79, r);
    d *= 1.0 - hole;
    c *= 1.0 - hole;
  }

  vec3 hue = c / max(d, 1e-4);
  // Compress the raw sum so overlapping sources saturate softly instead of clipping.
  float dens = (1.0 - exp(-1.15 * d)) * (1.0 - quietAt(gl_FragCoord.xy * uCell / uRes, 0.85));
  float packed = (floor(clamp(dens, 0.0, 1.0) * 63.0 + 0.5) * 4.0 + kind) / 255.0;
  outColor = vec4(hue * dens, packed);
}
`

/**
 * Pass 1: one mark per cell over a faint glow (internal resolution), shaped by the cell's
 * kind and brightness as in the key visual: hollow rings in the dark, filled dots in the
 * middle, quarter leaves (cloud) or triangles (black-hole disc) in the light.
 */
export const HALFTONE_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
${NOISE}
${KINDS}
uniform sampler2D uField;
uniform float uCell;
uniform float uSeedHash;
uniform float uGlow;
uniform vec3 uBase;        // the quiet floor (token ink)
out vec4 outColor;

// Mark colour: dim cells sink to indigo/violet, bright ones rise through the hue to blush
// and cream, the way the key visual's overlaid light lifts its marks.
vec3 ramp(vec3 hue, float d) {
  vec3 dim = mix(VIOLET, hue, 0.3) * 0.6;
  vec3 mid = mix(hue, INDIGO, 0.3) * 1.1;
  vec3 c = mix(dim, mid, smoothstep(0.12, 0.5, d));
  c = mix(c, mix(hue, BLUSH, 0.55), smoothstep(0.5, 0.8, d));
  return mix(c, CREAM, smoothstep(0.82, 0.98, d));
}

vec3 hueOf(vec4 t) { return t.rgb / max(t.a, 1e-3); }

// Quarter disc with its square corner at c (the key visual's leaf).
float sdLeaf(vec2 l, vec2 c, float r) {
  return max(length(l - c) - r, max(l.x - c.x, l.y - c.y));
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 cf = px / uCell;
  ivec2 ci = ivec2(floor(cf));
  vec4 t = texelFetch(uField, ci, 0);
  float v = floor(t.a * 255.0 + 0.5);
  float kind = mod(v, 4.0);
  float d = floor(v / 4.0) / 63.0;
  vec3 hue = t.rgb / max(d, 1e-3);

  // Glow: the field blurred (mip levels), kept low: the key visual's light lives in the marks.
  vec2 uv = cf / vec2(textureSize(uField, 0));
  vec4 g1 = textureLod(uField, uv, 2.0);
  vec4 g2 = textureLod(uField, uv, 3.4);
  vec3 glow = hueOf(g1) * g1.a * g1.a * 0.22 + hueOf(g2) * g2.a * 0.16;
  float loud = 1.0 - maskAt(px / uRes).r;
  vec3 bg = uBase + glow * uGlow * loud;

  vec2 l = cf - vec2(ci) - 0.5;
  float h = hash21(vec2(ci) + uSeedHash);
  // Per cell, a lean toward lavender, signal pink or celestial: a cloud reads as many inks.
  float hj = fract(h * 13.17);
  vec3 jit = hj < 0.4 ? vec3(0.773, 0.710, 1.0) : hj < 0.6 ? vec3(1.0, 0.510, 0.753) : vec3(0.639, 0.835, 1.0);
  hue = mix(hue, jit, 0.2 * smoothstep(0.15, 0.6, d) * (1.0 - smoothstep(0.85, 1.0, d)));

  float sd = 1e3;
  float alpha = 1.0;
  // Each cell's own brightness wobble: neighbours differ in size, shape and ink, so a lit
  // cloud is a weave of rings, dots and leaves rather than a smooth gradient.
  float dj = clamp(d * (0.72 + 0.56 * fract(h * 31.7)), 0.0, 1.0);
  float pick = fract(h * 5.13);
  vec3 ink = ramp(hue, dj);
  if (kind == KIND_RIM) {
    // Checker: dark dots and rings alternate, as inside the key visual's hole.
    bool even = mod(float(ci.x + ci.y), 2.0) < 1.0;
    sd = even ? length(l * vec2(1.0, 1.15)) - 0.3 : abs(length(l) - 0.28) - 0.07;
    ink = hue * (0.5 + 0.6 * d);
  } else if (d < 0.06) {
    // Empty space is a sparse, very faint grain (the key visual's base grid at 40%).
    if (h < 0.34) {
      sd = length(l) - 0.12;
      ink = VIOLET;
      alpha = 0.28 * loud;
    }
  } else if (h < 0.12 + d * 2.4) {
    if (dj < 0.34 || (kind != KIND_BODY && pick > 0.9)) {
      // Hollow rings: the dark of a cloud, and a few strays in its light.
      float k = clamp((dj - 0.06) / 0.3, 0.0, 1.0);
      sd = abs(length(l) - mix(0.19, 0.31, k)) - mix(0.05, 0.08, k);
    } else if (dj < 0.68 || kind == KIND_BODY || pick < 0.4) {
      sd = length(l) - mix(0.17, kind == KIND_BODY ? 0.46 : 0.4, smoothstep(0.34, 0.95, dj));
    } else if (kind == KIND_DISC) {
      // Triangle leaf, corner down-left, as in the key visual's disc.
      sd = sdLeaf(-l, vec2(0.34), 0.7);
    } else {
      sd = sdLeaf(l, vec2(0.32), 0.66);
    }
  }
  float a = clamp(0.5 - sd * uCell, 0.0, 1.0) * alpha;
  outColor = vec4(mix(bg, ink, a), 1.0);
}
`

export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
${ORBIT}
uniform sampler2D uScene;
uniform sampler2D uLabel;
uniform float uPx;         // device px per CSS px at a 390px-wide frame
uniform float uTime;
uniform vec4 uOrbit;
uniform vec2 uOrbitShape;
uniform vec3 uLineCol;
uniform vec4 uStars[16];   // px.x, px.y, kind (0 plus, 1 ring, 2 spark), size px
uniform float uStarAlpha[16]; // 0 where a star would touch the content (ornaments.ts)
uniform int uStarCount;
uniform vec4 uLines[6];    // px a.xy, b.xy
uniform float uLineAlpha[6];
uniform int uLineCount;
uniform vec4 uMarkRect;    // label rect in px: x0, y0, x1, y1
uniform vec3 uMarkPt;      // mark node px.xy, alpha
uniform vec4 uLeader;      // leader line from the mark node to the label, px
uniform vec4 uNodes[12];   // nodes riding the orbits: px.xy, radius px, alpha
uniform int uNodeCount;
uniform vec3 uInk;         // the dark a hollow node and the label halo knock out to
uniform vec3 uLabelCol;
out vec4 outColor;

float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
float cover(float sd) { return clamp(0.5 - sd, 0.0, 1.0); }
// Four-point flare (the key visual's ✦): two thin rhombi.
float sdRhombus(vec2 p, vec2 b) {
  p = abs(p);
  float h = clamp((-2.0 * dot(p, b) + dot(b, b)) / dot(b, b), -1.0, 1.0);
  float d = length(p - 0.5 * b * vec2(1.0 - h, 1.0 + h));
  return d * sign(p.x * b.y + p.y * b.x - b.x * b.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec3 col = texture(uScene, px / uRes).rgb;
  float fade = 1.0 - quietAt(px / uRes, 0.75);
  vec2 w = toWorld(px);
  float unit = 0.5 * min(uRes.x, uRes.y) * uCam.z;

  // Faint panel grid, as in the key visual: hairlines every half world unit.
  vec2 gw = w * 2.0;
  vec2 gd = abs(fract(gw + 0.5) - 0.5) / max(fwidth(gw), vec2(1e-6));
  float grid = cover(min(gd.x, gd.y) - 0.5) * 0.05;

  // Dashed orbits: hairline, short dashes, fainter outwards. The dash (atan) only runs
  // next to a line.
  float line = 0.0;
  vec2 q = rot(-uOrbitShape.y) * (w - uOrbit.xy);
  q.y /= max(uOrbitShape.x, 0.12);
  for (int i = 0; i < 6; i++) {
    float a = clamp(uOrbit.w - float(i), 0.0, 1.0);
    if (a <= 0.0) break;
    vec3 ol = orbitLocal(q, float(i), uOrbit.z);
    float lq = length(ol.xy);
    float dpx = abs(lq - 1.0) / max(fwidth(lq), 1e-6);
    if (dpx < 0.5 * uPx + 1.0) {
      float s = atan(ol.y, ol.x) * ol.z * unit / uPx + uTime * (1.6 - 0.2 * float(i));
      float dash = step(0.6, fract(s / 15.0));
      line = max(line, cover(dpx - 0.4 * uPx) * dash * a * (0.42 - 0.04 * float(i)));
    }
  }

  // Star-map lines.
  for (int i = 0; i < 6; i++) {
    if (i >= uLineCount) break;
    float d = sdSeg(px, uLines[i].xy, uLines[i].zw);
    line = max(line, cover(d - 0.35 * uPx) * 0.16 * uLineAlpha[i]);
  }

  // Star marks: + and ○, and four-point flares.
  float mark = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uStarCount) break;
    vec4 st = uStars[i];
    vec2 p = px - st.xy;
    float k = st.z;
    float sz = st.w;
    float reach = (k > 1.5 ? 2.6 * sz : sz) + 2.0 * uPx;
    if (uStarAlpha[i] <= 0.0 || dot(p, p) > reach * reach) continue;
    float sd;
    float alpha;
    if (k < 0.5) {
      float th = 0.45 * uPx;
      sd = min(sdBox(p, vec2(sz, th)), sdBox(p, vec2(th, sz)));
      alpha = 0.7;
    } else if (k < 1.5) {
      sd = abs(length(p) - sz) - 0.55 * uPx;
      alpha = 0.75;
    } else {
      float tw = 0.75 + 0.25 * sin(uTime * 1.7 + float(i) * 2.3);
      float len = 2.6 * sz * tw;
      float th = 0.22 * sz + 0.35 * uPx;
      sd = min(sdRhombus(p, vec2(len, th)), sdRhombus(p, vec2(th, len)));
      sd = min(sd, length(p) - 0.45 * sz);
      alpha = 0.85 * tw;
    }
    mark = max(mark, cover(sd) * alpha * uStarAlpha[i]);
  }

  // Nodes riding the orbits: hollow rings with a dark core, as in the key visual.
  float knock = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i >= uNodeCount) break;
    vec4 nd = uNodes[i];
    vec2 p = px - nd.xy;
    float reach = nd.z + 2.0 * uPx;
    if (nd.w <= 0.0 || dot(p, p) > reach * reach) continue;
    float r = length(p);
    knock = max(knock, cover(r - nd.z) * nd.w);
    mark = max(mark, cover(abs(r - nd.z) - 0.65 * uPx) * 0.9 * nd.w);
  }

  // The 042° label: its own node, a hairline leader and small lavender type over a halo.
  float label = 0.0;
  float halo = 0.0;
  if (uMarkPt.z > 0.0) {
    if (px.x >= uMarkRect.x && px.x <= uMarkRect.z && px.y >= uMarkRect.y && px.y <= uMarkRect.w) {
      vec2 uv = (px - uMarkRect.xy) / (uMarkRect.zw - uMarkRect.xy);
      vec4 tx = texture(uLabel, vec2(uv.x, 1.0 - uv.y));
      label = tx.r * uMarkPt.z;
      halo = tx.g * uMarkPt.z;
    }
    float nr = 4.2 * uPx;
    float r = length(px - uMarkPt.xy);
    knock = max(knock, cover(r - nr) * uMarkPt.z);
    mark = max(mark, cover(abs(r - nr) - 0.75 * uPx) * uMarkPt.z);
    mark = max(mark, cover(r - 1.1 * uPx) * uMarkPt.z);
    float ld = sdSeg(px, uLeader.xy, uLeader.zw);
    line = max(line, cover(ld - 0.35 * uPx) * 0.5 * uMarkPt.z);
  }

  col = mix(col, uInk, max(knock * 0.9, halo * 0.75) * fade);
  col = mix(col, uLabelCol, label * 0.85 * fade);
  float over = max(max(line, mark), grid) * fade;
  outColor = vec4(mix(col, uLineCol, over), 1.0);
}
`

export const PARTICLE_VS = /* glsl */ `#version 300 es
precision highp float;
in vec4 aP;               // radius 0..1, angle, jitter 0..1, brightness 0..1
uniform vec2 uRes;
uniform vec4 uCam;
uniform vec4 uOrbit;
uniform vec2 uOrbitShape;
uniform vec3 uBH;
uniform float uTime;
uniform float uLit;       // particle instances drawn (float)
uniform float uLitRatio;  // fraction lit, centre outwards
uniform float uAgg;       // aggregation: commits per instance beyond the cap, log2
uniform float uSize;      // base point size in px
uniform vec3 uPrimary;
uniform vec3 uAccent;
out vec3 vCol;
out float vAlpha;
const vec3 CREAM = vec3(1.0, 0.953, 0.890);

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main() {
  // Rank 0..1 by distance from the centre (aP.x = u^1.6, so u = aP.x^(1/1.6)):
  // lighting a ratio lights the disc from the centre outwards.
  float rank = pow(aP.x, 0.625);
  float lit = clamp(uLit - float(gl_InstanceID), 0.0, 1.0)
    * clamp((uLitRatio * 1.04 - rank) / 0.04, 0.0, 1.0);
  float r = uOrbit.z * (0.2 + 2.6 * aP.x);
  float ang = aP.y + uTime * 0.04 / (0.35 + aP.x);
  vec2 local = vec2(cos(ang), sin(ang)) * r;
  local += vec2(-sin(ang), cos(ang)) * (aP.z - 0.5) * 0.18 * uOrbit.z;
  local.y *= max(uOrbitShape.x, 0.12);
  vec2 w = uOrbit.xy + rot(uOrbitShape.y) * local;
  vec2 bq = w - uBH.xy;
  float hide = uBH.z > 0.0 ? smoothstep(1.0, 1.25, length(vec2(bq.x, bq.y / 0.8)) / uBH.z) : 1.0;

  vec2 v = rot(-uCam.w) * (w - uCam.xy) * uCam.z;
  vec2 px = 0.5 * uRes + v * 0.5 * min(uRes.x, uRes.y);
  gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uSize * (0.6 + 0.9 * aP.w) * (1.0 + 0.35 * uAgg);

  bool accent = fract(aP.w * 97.13 + aP.z * 13.7) < 0.08;
  vCol = accent ? uAccent : mix(uPrimary, CREAM, aP.w * 0.65);
  float twinkle = 0.8 + 0.2 * sin(uTime * 2.1 + aP.y * 23.0);
  vAlpha = lit * hide * (0.3 + 0.7 * aP.w) * twinkle;
  if (vAlpha <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`

export const PARTICLE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform sampler2D uMask;
in vec3 vCol;
in float vAlpha;
out vec4 outColor;

float quietAt(vec2 uv, float k) {
  vec2 m = texture(uMask, vec2(uv.x, 1.0 - uv.y)).rg;
  return max(m.r, k * m.g);
}

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.55, 1.0, d)) * vAlpha * (1.0 - quietAt(gl_FragCoord.xy / uRes, 0.8));
  outColor = vec4(vCol * a, a);
}
`
