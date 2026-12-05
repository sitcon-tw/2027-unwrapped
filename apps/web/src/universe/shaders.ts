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
 * Pass 0: the density field, one texel per halftone cell. RGB = hue × density
 * (premultiplied), A = density 0..1 (already compressed and dimmed). Mipmapped
 * afterwards so pass 1 can read a blurred copy for the glow.
 */
export const FIELD_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
${NOISE}
uniform float uCell;
uniform float uVortex;     // integrated swirl phase (radians)
uniform vec2 uNoise;
uniform vec4 uNeb[6];      // x, y, radius, intensity
uniform vec3 uNebCol[6];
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
const vec3 CREAM = vec3(1.0, 0.953, 0.890);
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

  // Nebulae: gaussian blobs broken up by noise.
  float detail = 0.4 + 1.1 * fbm(w * 2.4 + uNoise);
  float neb = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 n = uNeb[i];
    vec2 q = w - n.xy;
    float g = n.w * exp(-dot(q, q) / (n.z * n.z)) * detail;
    neb += g;
    c += uNebCol[i] * g;
  }
  d = neb;

  // Orbit bands, brighter where they cross a nebula.
  vec2 oq = rot(-uOrbitShape.y) * (w - uOrbit.xy);
  oq.y /= max(uOrbitShape.x, 0.12);
  float lq = length(oq);
  for (int i = 0; i < 6; i++) {
    float a = clamp(uOrbit.w - float(i), 0.0, 1.0);
    if (a <= 0.0) break;
    float e = lq - uOrbit.z * (1.0 + 0.42 * float(i));
    float g = a * 0.28 * exp(-e * e / 0.0015) * (1.0 + 1.6 * neb);
    d += g;
    c += mix(uSecondary, CREAM, clamp(neb * 0.5, 0.0, 0.6)) * g;
  }

  for (int i = 0; i < 10; i++) {
    if (i >= uPlanetCount) break;
    vec4 p = uPlanet[i];
    if (p.z <= 0.0) continue;
    float em = uPlanetEmph[i];
    vec2 q = (w - p.xy) / p.z;
    float r = length(q);
    // How much of this point faces the light (up and a little left).
    float lit = clamp(q.y / max(r, 1e-3) * 0.75 + 0.45, 0.0, 1.0);
    if (r < 1.0) {
      // The planet sits in front: it hides what is behind it.
      d *= 0.12;
      c *= 0.12;
      vec3 n = vec3(q, sqrt(1.0 - r * r));
      float lam = max(dot(n, normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
      float body = (0.08 + 0.7 * pow(lam, 1.3)) * mix(0.5, 1.0, p.w);
      body *= 0.55 + 0.9 * fbm(q * 4.0 + uNoise.yx);
      // Horizon: a hot band just inside the limb on the lit side.
      float limb = exp(-(1.0 - r) / 0.06) * 2.2 * lit;
      d += (body + limb) * em;
      c += (mix(uPlanetCol[i], uPrimary, 0.3) * body + mix(uPlanetCol[i], CREAM, 0.75) * limb) * em;
    } else {
      float atmo = exp(-(r - 1.0) / 0.05) * 0.9 * lit * em;
      d += atmo;
      c += mix(uPlanetCol[i], CREAM, 0.3) * atmo;
    }
  }

  if (uBH.z > 0.0) {
    vec2 q = w - uBH.xy;
    float r = length(vec2(q.x, q.y / BH_ASPECT)) / uBH.z;
    // The inner rim of the accretion disc: white-hot at the edge, falling off outwards.
    float hot = r >= 1.0 ? exp(-(r - 1.0) / 0.14) * 2.6 : 0.0;
    vec2 qd = rot(-uOrbitShape.y) * q;
    qd.y /= 0.62;
    float rd = length(qd) / uBH.z;
    float ang = atan(qd.y, qd.x);
    float swirl = 0.5 + 0.5 * sin(ang * 3.0 + rd * 4.5 - uVortex + 3.0 * fbm(qd * 3.0 + uNoise));
    float disk = exp(-pow((rd - 1.6) / 0.7, 2.0)) * (0.25 + 0.75 * swirl);
    d += hot + disk;
    c += mix(uAccent, CREAM, 0.85) * hot + mix(uPrimary, uAccent, swirl) * disk;
    d *= bhMask(w);
  }

  vec3 hue = c / max(d, 1e-4);
  // Compress the raw sum so overlapping sources saturate softly instead of clipping.
  float dens = (1.0 - exp(-1.1 * d)) * (1.0 - quietAt(gl_FragCoord.xy * uCell / uRes, 0.85));
  outColor = vec4(hue * dens, dens);
}
`

/**
 * Pass 1: one mark per cell over a glow (internal resolution). Marks: hollow
 * ring (mid), filled dot (bright), big dot or leaf (peaks). Colour ramps
 * navy → hue → light hue → Starlight Cream with density.
 */
export const HALFTONE_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
${NOISE}
uniform sampler2D uField;
uniform float uCell;
uniform float uSeedHash;
uniform float uGlow;
uniform vec3 uBase;
const vec3 CREAM = vec3(1.0, 0.953, 0.890);
out vec4 outColor;

vec3 ramp(vec3 hue, float d) {
  vec3 c = mix(hue * 0.45 + uBase * 0.25, hue, smoothstep(0.1, 0.5, d));
  c = mix(c, mix(hue, CREAM, 0.5), smoothstep(0.5, 0.8, d));
  return mix(c, CREAM, smoothstep(0.8, 0.96, d));
}

vec3 hueOf(vec4 t) { return t.rgb / max(t.a, 1e-3); }

float sdVesica(vec2 p, float r, float d) {
  p = abs(p);
  float b = sqrt(r * r - d * d);
  return ((p.y - b) * d > p.x * b) ? length(p - vec2(0.0, b)) : length(p - vec2(-d, 0.0)) - r;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 cf = px / uCell;
  ivec2 ci = ivec2(floor(cf));
  vec4 t = texelFetch(uField, ci, 0);
  float d = t.a;

  // Glow: the same field blurred (mip levels), in the field's own hue.
  vec2 uv = cf / vec2(textureSize(uField, 0));
  vec4 g1 = textureLod(uField, uv, 1.3);
  vec4 g2 = textureLod(uField, uv, 2.8);
  vec3 glow = ramp(hueOf(g1), g1.a) * g1.a * g1.a * 0.55 + ramp(hueOf(g2), g2.a) * g2.a * 0.4;
  // Under text the glow goes too: the page reads on the quiet floor (uBase * 0.28, token ink).
  vec3 bg = uBase * 0.28 + glow * uGlow * (1.0 - maskAt(px / uRes).r);

  vec2 l = cf - vec2(ci) - 0.5;
  float h = hash21(vec2(ci) + uSeedHash);
  float sd = 1.0;
  if (d > 0.1 && h < 0.15 + d * 3.0) {
    if (d < 0.45) {
      float k = (d - 0.1) / 0.35;
      sd = abs(length(l) - mix(0.17, 0.27, k)) - mix(0.045, 0.065, k);
    } else if (d < 0.85) {
      sd = length(l) - mix(0.22, 0.38, (d - 0.45) / 0.4);
    } else if (fract(h * 7.31) < 0.22) {
      vec2 lr = rot(0.785398) * l;
      sd = sdVesica(lr, 0.48, 0.3);
    } else {
      sd = length(l) - 0.42;
    }
  }
  float a = clamp(0.5 - sd * uCell, 0.0, 1.0);
  outColor = vec4(mix(bg, ramp(hueOf(t), d), a), 1.0);
}
`

export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON}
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
uniform vec3 uMarkPt;      // tick px.xy, alpha
out vec4 outColor;

float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
float cover(float sd) { return clamp(0.5 - sd, 0.0, 1.0); }

void main() {
  vec2 px = gl_FragCoord.xy;
  vec3 col = texture(uScene, px / uRes).rgb;
  float fade = 1.0 - quietAt(px / uRes, 0.75);
  vec2 w = toWorld(px);
  float unit = 0.5 * min(uRes.x, uRes.y) * uCam.z;

  // Dashed orbits. Every orbit shares the same transform and gradient, so the
  // per-orbit work is one subtraction; the dash (atan) only runs next to a line.
  float line = 0.0;
  vec2 q = rot(-uOrbitShape.y) * (w - uOrbit.xy);
  q.y /= max(uOrbitShape.x, 0.12);
  float lq = length(q);
  float grad = max(fwidth(lq), 1e-6);
  float near = 1e9;
  float nearR = 1.0;
  float nearA = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = clamp(uOrbit.w - float(i), 0.0, 1.0);
    if (a <= 0.0) break;
    float r = uOrbit.z * (1.0 + 0.42 * float(i));
    float dpx = abs(lq - r) / grad;
    if (dpx < near) {
      near = dpx;
      nearR = r;
      nearA = a;
    }
  }
  if (near < 0.5 * uPx + 1.0) {
    float s = atan(q.y, q.x) * nearR * unit / uPx + uTime * 2.0;
    float dash = step(0.42, fract(s / 9.0));
    line = cover(near - 0.5 * uPx) * dash * nearA * 0.42;
  }

  // Star-map lines.
  for (int i = 0; i < 6; i++) {
    if (i >= uLineCount) break;
    float d = sdSeg(px, uLines[i].xy, uLines[i].zw);
    line = max(line, cover(d - 0.35 * uPx) * 0.16 * uLineAlpha[i]);
  }

  // Star marks: + and ○, plus small sparks.
  float mark = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uStarCount) break;
    vec4 st = uStars[i];
    vec2 p = px - st.xy;
    float k = st.z;
    float sz = st.w;
    float reach = sz + 2.0 * uPx;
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
      sd = length(p) - sz * 0.5;
      alpha = 0.55 * (0.7 + 0.3 * sin(uTime * 1.7 + float(i) * 2.3));
    }
    mark = max(mark, cover(sd) * alpha * uStarAlpha[i]);
  }

  // The 042° label and its tick on the orbit.
  float label = 0.0;
  if (uMarkPt.z > 0.0) {
    if (px.x >= uMarkRect.x && px.x <= uMarkRect.z && px.y >= uMarkRect.y && px.y <= uMarkRect.w) {
      vec2 uv = (px - uMarkRect.xy) / (uMarkRect.zw - uMarkRect.xy);
      label = texture(uLabel, vec2(uv.x, 1.0 - uv.y)).a * 0.6 * uMarkPt.z;
    }
    label = max(label, cover(length(px - uMarkPt.xy) - 1.6 * uPx) * 0.8 * uMarkPt.z);
  }

  float over = max(max(line, mark), label) * fade;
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
