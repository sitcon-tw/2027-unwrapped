# tools/halftone

Generates the E1 illustrations (brief: `docs/design/illustration-briefs.md`) from simple
vector shapes plus a density description. No asset is hand-drawn: change a scene, rerun.

```sh
node tools/halftone/generate.mjs           # write apps/web/src/assets/illustrations/*.{svg,json}
node tools/halftone/generate.mjs --check   # fail if the committed output is stale or an SVG is over 40 KB
node tools/halftone/generate.mjs --only cheese
node tools/halftone/sheet.mjs              # evidence/E1/sheet.html + sheet.png (needs Playwright Chromium)
```

No dependencies beyond Node 24 (the sheet uses the repo's `playwright`). Output is
deterministic: every random choice comes from a seeded hash of the cell.

## Input: scenes

`scenes/places.mjs` (8 places), `scenes/objects.mjs` (cheese, babel fish, 6 relation badges,
4 Leak stamps). A scene is:

| Field                            | Meaning                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `width`, `height`, `cells`       | canvas px; grid spacing = `width / cells` (72 for places and cheese, 40 for badges)                          |
| `shapes[]`                       | painted in order, the last shape containing a cell owns it                                                   |
| `shape.d` / `shape.line`         | an SVG path (`M L H V C S Q T Z`; helpers `rect`, `ellipse`, `roundRect`, `poly`) or a polyline with a width |
| `shape.layer`                    | `bg`, `subject`, `detail` or `glow`                                                                          |
| `shape.b`                        | brightness 0–1: a number, `['linear', x1, y1, x2, y2, b1, b2]` or `['radial', cx, cy, r, b0, b1]`            |
| `shape.density`                  | probability a cell is drawn at all (sparse regions)                                                          |
| `shape.noise`, `shape.angle`     | per-cell jitter; leaf direction in degrees (default: along the nearest outline)                              |
| `shape.color`                    | a VI colour name, or a ramp `[[name, fromBrightness], …]`                                                    |
| `shape.glyphs`                   | draw the outline band as ASCII glyphs (babel fish)                                                           |
| `shape.holes`                    | cheese holes on this face: inside cells become rings when open, the rim is pushed out                        |
| `lights[]`, `nebula`, `vignette` | additive light pools, low-frequency drift, soft circular edge fade                                           |
| `digits[]`                       | dot-matrix numbers (the hidden 42s); the grid under them is cleared                                          |
| `vectors[]`                      | thin strokes drawn as real lines (dashed orbits, connections)                                                |

Brightness → mark (brief §0): `< 0.3` hollow ring (Ø 0.35 grid), `< 0.75` solid dot (Ø 0.4–0.85,
6 steps), else a leaf (1.1 × 0.55). Only the six VI colours exist in `lib/halftone.mjs`.

## Output

- `<name>.svg`: groups `<g data-layer="bg|subject|detail|glow">` for staged reveals; cheese holes are
  `<g data-hole="n">` with `data-hole-state="closed"` (visible) and `"open"` (`opacity="0"`). Animate
  opacity on those groups. Marks are encoded compactly: dots are zero-length round-capped strokes,
  rings and leaves are SVG markers on move-to vertices, all inside a `scale(spacing)` group, so
  ids are prefixed `ht-<name>-` and do not collide when several SVGs are inlined.
  Illustrations are decorative: the root is `aria-hidden="true" focusable="false"` with no
  `<title>`; the story's on-screen text and announce carry the meaning.
- `<name>.json`: the same marks in px for the share-card canvas; draw with `drawHalftone()` from
  `apps/web/src/assets/illustrations/draw.ts` (`openHoles` selects how many cheese holes are open).
