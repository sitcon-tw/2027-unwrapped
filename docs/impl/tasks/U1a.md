# U1a Legibility system: the universe quiets itself under text

> Rules:
> - Heavy JS only via `scripts/heavy.sh`. Playwright with `--workers=1` and your own `PW_PORT`. Never `pkill -f` (it matches your own command line); kill by PID.
> - Run TARGETED tests while working. Run the whole-repo lint, typecheck and unit tests once, at the end.

## Why

The user's first real test on a laptop: "The readabilities are REALLY, REALLY bad." Read `docs/impl/feedback/2026-12-05/README.md` and look at both images in that folder before you start. The core problem is not one colour. The bright halftone field (rings, dots, orbits, planet glow, constellation ornaments) sits right behind text and controls, and nothing guarantees it doesn't. This task builds that guarantee as a system, so no screen can forget it.

## Read first

- `docs/impl/README.md`
- `docs/impl/feedback/2026-12-05/README.md` and its images
- PLAN-impl §2.3 (one universe; "the picture under text dims itself, so no boxes are drawn on top")
- `apps/web/src/universe/**` (renderer, shaders `dimMask`, host `setDimRects`, `MAX_DIM_RECTS = 4`, layout, presets)
- `apps/web/src/flow/ui.tsx` (FlowFrame, Enter, StepDots, useFlowScene) and `apps/web/src/flow/scenes.ts`
- `apps/web/src/stories/common/use-dim.ts` (stories use `setDimRects` with zone fractions)
- `apps/web/e2e/c7-wall-legibility.spec.ts`: an existing pixel-sampling approach; reuse its helpers rather than starting over

## Paths you own

- `apps/web/src/universe/**`
- `apps/web/src/flow/ui.tsx`, `apps/web/src/flow/scenes.ts`
- `apps/web/src/ui/**`: the Button `ghost` and `secondary` variants and anything else needed for affordance on the universe; keep the public API stable
- `apps/web/src/styles/theme.css`: legibility tokens only (scrim, surface and hairline)
- `apps/web/e2e/legibility.spec.ts` (new) and `apps/web/e2e/helpers/legibility*.ts` (new)
- `docs/design/legibility.md` (new)

Do NOT touch:
- `routes/index/**`, `stories/act2/**`, `stories/act3/01-three-whys/**`, `routes/{cards,groups,wall}/**` (P2a owns these right now)
- `stories/engine/**`, `motion/**` (P1)
- `flow/{modules,prompt,paste,data}-step.tsx`, `routes/{start,auth}/**`, `packages/content/copy/flow.ts` (U1b, running in parallel with you)

## The bar

1. **Contrast is measured, not assumed.**
   - Body text needs a worst-case local contrast of ≥ 4.5:1. Large text, control boundaries and icons need ≥ 3:1.
   - Measure against the background actually rendered under each box, taking the minimum over the box, not the mean.
   - Also cap the texture: the background luminance standard deviation under a text box must stay below a threshold you set and justify in `legibility.md`. Halftone rings are high-frequency noise even when they are dim.
2. **The picture dims itself; no boxes on top.** Build a quiet mask driven by the DOM:
   - Any element with `data-legible` registers its rect. Use ResizeObserver, plus scroll and resize events, and coalesce updates to animation frames.
   - FlowFrame also registers its own text and control blocks automatically, so a page cannot forget.
   - Pad and feather the rects (≥ 16 px soft edge). Under the mask, halftone density, orbits, planets and ornaments fall to a level that meets the bar.
   - Recommended approach: render the rects into a small mask texture (R8, about 1/8 resolution, blurred) that the shaders sample. Only redraw it when rects change. That removes the 4-rect limit and gives soft edges for free.
   - The mask follows page enter and exit: tween about 200–300 ms, so it never hard-cuts.
   - `setDimRects` keeps working unchanged, because stories call it. Implement it on top of the new mask.
   - `data-legible` is the contract U1b codes against right now. Do not rename it.
3. **Composition: the bright picture goes where the words aren't.**
   - Home: aim the galaxy core at the empty band between the title block and the CTA cluster. Measure that band; don't hard-code it. It must work at 375×812 and at desktop sizes.
   - Form steps (modules, prompt, paste, data view, auth, settings, privacy, me): keep them calm. The galaxy retreats (lower intensity, farther zoom, pushed below the action bar or out to the side) so forms sit on dark. It reaches full brightness only when the stories begin, which is the payoff.
   - Do not change story scenes.
4. **Ornaments stay out of the column.**
   - Constellation circles, crosses, lines and the 042° label must never intersect the content column or any registered rect, at any width from 320 to 1920.
   - On narrow screens, move them to the margins or drop them.
5. **The action bar.** Add `ActionBar` to `flow/ui.tsx`: a sticky bottom bar for the flow steps.
   - It gets a quiet zone plus a token gradient scrim into `ink` behind it.
   - The scroll content gets bottom padding equal to the bar's height, so nothing readable scrolls under it.
   - An optional `aside` slot (for example "21 個 story") sits on its own line or column and never collides with the buttons at any width.
   - Proposed API: `<ActionBar aside?>{buttons}</ActionBar>`, with the primary button last. Tell me the final API in your report. U1b will switch to it after I merge you.
6. **Secondary actions need an affordance.**
   - Ghost and secondary buttons on the universe get a visible surface (ink fill at high opacity plus a hairline border token) and ≥ 44 px targets.
   - Accent stays for the primary action; Signal Pink stays for SITCON calls to action.
7. **Desktop.** The flow is a centred vertical container. Every content element stays inside it.
   - The wordmark overflow is V1-2, which P2a is fixing in `routes/index`. Don't edit that route.
   - After P2a merges I'll extend your ownership to `routes/index` if anything is left.

## Audit test (the evidence that matters)

`apps/web/e2e/legibility.spec.ts`:

- **Coverage:** home; `/start` modules, prompt (agent and no-agent) and paste steps; the data view; `/auth`, `/settings`, `/privacy` and `/me`.
- **Sizes:** 375×812, 393×852, 430×932 and 1440×900. Scroll the long forms through at least three positions.
- **Method:**
  - Take one screenshot with the foreground hidden, to get the pure background. Use an injected style that hides the FlowFrame's contents, not the universe.
  - Take a second, normal screenshot.
  - For every visible text node and control box, compute the worst-case contrast against its actual text colour, plus the texture standard deviation. Assert the bar from section 1.
- **Output:** write `evidence/U1a/legibility.json` and a contact sheet of before and after screenshots, using `main` before your change as "before".
- **Modes:** the WebGL universe must really render in the test (see how C6a and C7 did it). Also run the reduced-motion mode and the no-WebGL2 static fallback.

## Definition of done

- The audit passes on all the routes and sizes above.
- Unit tests for the mask: rect registry, padding and merge, the texture update only firing when rects change, and the `setDimRects` compatibility.
- No frame-time regression: compare with the existing universe-perf spec.
- `docs/design/legibility.md` covers the rules, thresholds, API (`data-legible`, `ActionBar`) and how stories can adopt them later.
- Before and after screenshots of home, modules and prompt at 393×852 and 1440×900 in `evidence/U1a/`.
- Whole-repo lint, typecheck and unit tests pass once via `heavy.sh`.

Report with `worker_done`, with the evidence paths.
