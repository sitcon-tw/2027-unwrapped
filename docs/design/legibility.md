# Legibility: the universe quiets itself under text

U1a, after the first laptop test (`docs/impl/feedback/2026-12-05/`): "The readabilities are REALLY, REALLY bad." The bright halftone field sat right behind text and controls, and nothing stopped it. This document is the guarantee, as a system: what the rules are, how they are enforced, and how a page (or a story, later) takes part.

PLAN-impl §2.3 still holds: one universe, and **the picture under text dims itself, so no boxes are drawn on top.**

## 1. The bar

Measured on the pixels actually rendered, never assumed from tokens.

| What | Minimum | How it is measured |
| --- | --- | --- |
| Body text | 4.5:1 | Worst pixel under each text line (not the mean), with the text colour composited over that pixel when it is translucent (`cream-muted` is 72% cream). |
| Large text (≥ 24 px, or ≥ 18.66 px bold) | 3:1 | Same. |
| Control boundaries, icons | 3:1 | Along each side (the middle of a pill's straight run, near mid-height on its round ends): the most distinct pixel within 3 px inside the edge (border or fill) against what surrounds the control, 3 px outside it. Controls drawn as text only (a disclosure row) have no boundary; their label is audited as text. |
| Texture under a text line | std of L\* ≤ 4 | Standard deviation of CIE lightness (0–100) of the background under the line. |

Why a texture cap: halftone rings are high-frequency noise. A dim ring field can pass a contrast test against light text and still be tiring to read, because every glyph edge competes with a ring edge. The threshold of **4 L\*** sits between the two regimes the audit sees: the quiet floor and its soft glow vary by well under 2 L\* across a line, while even the dimmest hollow rings of the halftone swing by 8 L\* or more between ring and gap. So the cap rejects any visible halftone mark under text and accepts the smooth gradients of the glow. (Numbers from `evidence/U1a/legibility.json`, `totals.worstTexture`.)

## 2. The quiet mask

The universe renders a small two-channel texture (about one texel per 4 CSS px) and every pass samples it.

- **R, legibility.** Rects of text and controls from the DOM. Each rect is padded by **12 px** at full strength, then feathered over **24 px** (`MASK_PAD`, `MASK_FEATHER` in `universe/mask.ts`). Where R = 1, halftone density, glow, orbits, star marks, the 042° label and commit particles are all silenced: text reads on the universe's quiet floor, the colour token **`ink`** (#06030e, the key visual's violet-black space, exactly what the shader draws there: `INK` in `universe/gl-core.ts`).
- **G, story dim.** `setDimRects()` frame fractions. They are rasterized with the same falloff (±3.5% of the frame) and strengths the old four-rect uniform used, and each pass applies them with its old factor (field 0.85, overlay 0.75, particles 0.8). Stories look as before, and the four-rect limit is gone.

The texture is rebuilt only when its inputs change: inputs are keyed to the texel, so scroll jitter below 2 px does not rebuild it (`MaskSource`). A rebuild only touches the texels each rect covers.

**Enter and exit.** A zone fades in over **250 ms** when its element appears, and out over **200 ms** at its last place when it leaves (exit faster than enter, as the motion grammar says). Foreground enters take longer, so the quiet zone is always there before the words. Under reduced motion the zones snap, and a page change crossfades its still like any reduced-motion scene change.

**No-WebGL2 fallback.** The Canvas2D still samples the same mask, and drops star marks in the column and quiet zones.

## 3. API

### `data-legible`

Put it on any element that holds text or is a control and sits on the universe. Its box (padded and feathered) becomes a quiet zone. A value sets the strength, `data-legible="0.6"`; empty means 1.

```tsx
<p data-legible className="text-cream-muted">…</p>
```

Do not fight the background with opaque cards. Small fills that belong to a control (a button's surface) are fine.

### `data-legible-scope`

On a content column. Inside it, every element that holds text directly and every control (`button`, `a[href]`, `input`, `textarea`, `select`, `label`, ARIA switches, checkboxes, radios, tabs, sliders) is a quiet zone automatically, so a page cannot forget one. Ornaments also keep out of the scope's content box. `FlowFrame` sets it; `/me` sets it on its `<main>`.

The registry (`universe/legible.ts`) watches the document: a MutationObserver (children, text, and the `style`, `class`, `hidden`, `open` attributes), a ResizeObserver on every target, scroll (capture) and resize. All of it is coalesced to one measurement per animation frame, and the renderer only hears about it when a box appeared, left, moved or resized by a pixel.

### `ActionBar`

```tsx
import { ActionBar } from '@/flow/ui'

<ActionBar aside={<p role="status" aria-live="polite">{count}</p>}>
  <Button variant="ghost" onClick={onBack}>{flowCopy.back.text}</Button>
  <Button variant="accent" size="lg" onClick={onNext}>{flowCopy.next.text}</Button>
</ActionBar>
```

- `children`: the buttons, **primary last**. The last child is wrapped to take the remaining width; the others keep their own width.
- `aside` (optional): a count or hint. It gets its own line above the buttons, so it never collides with them at any width.
- `className` (optional): spacing tweaks only.
- Behaviour: `position: sticky; bottom: 0` as the last element of the step. On a short page it sits at the foot of the column (after the step's `flex-1` spacer); on a long one it sticks to the bottom of the screen, and at the end of the scroll it sits after the last row, so the last row is never covered. Its bottom padding includes the safe area.
- It is a quiet zone (`data-legible`) in two layers:
  - `data-action-bar-scrim`: a 32 px fade into `ink` (`bg-linear-to-t from-ink to-transparent`), `aria-hidden`. Content scrolling under the bar dissolves here instead of being cut off.
  - `data-action-bar-body`: a solid `bg-ink` box holding the aside (`data-action-bar-aside`) and the buttons. Every word and control of the bar sits on solid ink, so nothing scrolling behind can show through it. (U2a: the first version was one gradient, solid only in its bottom 70%, and the aside line sat partly over the fade, where a row scrolling behind showed through it.)
- Its edges sit inside the bar's own quiet zone, so no box shows. `src/flow/ui.test.tsx` pins this structure.

### Buttons and fields on the universe

Every action needs an affordance. `secondary` and `ghost` now have a **surface**: an `ink` fill at 88% (`bg-surface`) and a **hairline** border (`border-hairline`, cream at 56%: about 5:1 on ink, and still ≥ 3:1 where a 1 px border falls between device pixels on a 1× screen and is drawn at half strength). `ghost` keeps a muted label until hovered. Sizes are unchanged (`md` is 44 px tall). `accent` (Orbit Blue) stays for the main action; `primary` (Signal Pink) stays for SITCON calls to action. Inputs, switches and radio cards use the same surface and hairline.

Tokens (theme.css, legibility only): `ink`, `surface`, `surface-raised`, `hairline`.

## 4. Composition: the bright picture goes where the words aren't

`FlowFrame` measures its layout and composes the scene its page asks for (`useFlowScene`) before it reaches the universe (`universe/compose.ts`). Story scenes are never composed.

- **Home (`index`): gap.** The galaxy core is placed in the centre of the largest empty band between content blocks, measured from the column's text and control boxes (never hard-coded), and zoomed to fit the band's height. Re-measured on resize, after fonts load, and once the enters have landed. If the band is thinner than 20% of the viewport, home falls back to calm.
- **Form steps (`start`: modules, prompt, paste, data; `auth`, `settings`, `privacy`): calm.** Nebulae at 50% brightness, the camera 20% farther out. On a desktop with a side margin of at least 280 px (and 22% of the width), the galaxy moves out into the wider margin; on a phone its core sits below the bottom edge, so only its rim shows, behind the action bar. Full brightness returns when the stories begin.
- `/me` does not set a scene; it keeps the one it was reached with, and its content is a legibility scope.
- Other routes with a FlowFrame (quiz, groups, admin) keep their scenes as given, but get the quiet mask.

The first frame (`HOST_FIRST_SCENE`) is unchanged; home then glides into its composed frame over `duration.scene`.

## 5. Ornaments stay out of the column

Constellation `+` and `○` marks, star-map lines and the 042° label (with its tick) fade out over 250 ms whenever they would touch the content column (the scope's content box, as a band over the whole viewport height, plus 8 px clearance) or any quiet zone. A line also goes when either of its stars goes. On a phone the column is nearly the full width, so only marks that fit in the side margins survive; on a desktop they stay in the margins. This is geometry, not a mask: an ornament is either clear of the content or not drawn.

## 6. Audit

`apps/web/e2e/legibility.spec.ts`, Chromium (real WebGL2 through SwiftShader):

- Pages: home; `/start` modules, prompt, prompt (no agent), paste, data view; `/auth/github` (failed), `/settings`, `/privacy`, `/me`.
- Sizes: 375×812, 393×852, 430×932 (DPR 2) and 1440×900 (DPR 1). Long pages at the top, the middle and the end.
- Modes: normal (WebGL2, asserted through `canvas[data-universe-mode]`), reduced motion, and no WebGL2 (the Canvas2D fallback), the last two at 393×852 and 1440×900.
- Method: four captures per state, all with the universe really rendering:
  - **bare**: the column's contents hidden (`visibility: hidden`, so every box and therefore the mask stays) except the action bar's scrim: the pure background. Its texture under each line is reported as `universeTexture`.
  - **textless**: every glyph transparent, fills and borders kept: what each line of text actually sits on (the universe's quiet zone, a button surface, the prompt box). Contrast and texture are measured here.
  - **nocontrols**: only the controls hidden: what surrounds each control, for its boundary.
  - **normal**: the page as seen: the controls' borders and fills.
- Text lines clipped away by a scrolling box are not measured. A line painted over by another element is a **collision**, not a contrast case: asserted when the ActionBar's buttons or aside are involved, and listed in the report otherwise (the inline bars from before the ActionBar).
- **Hidden under the bar.** Page text behind the ActionBar is hidden, neither measured nor a collision, only where it really is: inside the scrim's fade, or under the bar's box while that box is opaque (its computed background alpha is 1). Text painted over by anything else, including bar text over a see-through bar, is still a collision. The bar's own text and controls are measured as usual, against its solid ink, and anything above the scrim is checked normally. A page control with an edge in the fade or under the box is not judged for its boundary, for the same reason.
- Controls are judged only when fully in view: not past the viewport's top or bottom, and not clipped on any side by a scrolling box (the agent picker's chip cut off at the row's edge).
- The audit discovers text and controls on whatever a URL shows, so it keeps working as the entry steps change; each row records the `data-step` it saw.
- Output: `evidence/U1a/legibility.json`, per-state screenshots in `evidence/U1a/after/`, the same for `main` in `evidence/U1a/before/`, and `evidence/U1a/contact-sheet.png`.

## 7. For stories, later

Stories still call `setDimRects()` with zone fractions (`stories/common/use-dim.ts`); nothing changes for them. When a story wants the same guarantee as the flow:

1. Put `data-legible` on its text blocks (headline, number, caption). The mask follows them as they move, including Motion transforms, and fades with their enter and exit.
2. Drop the matching `useTextDim` zone, or keep it for a softer wash around the text: both channels combine.
3. If the story frame should keep ornaments off its text column, mark the stage with `data-legible-scope` (this also quiets every text node in it automatically).
4. Run the audit helpers (`apps/web/e2e/helpers/legibility.ts`) on the story's frozen frames in `/lab/stories`.

Story scenes themselves are not composed; a story that wants the galaxy beside its words still frames it in its scene.
