# P2b Story timing fixes on the P1 API (1.7, 2.6, 3.2, 3.3), CJK line breaking

> Rules (memory is tight on this machine):
> - EVERY eslint, typecheck, vitest, Playwright, vite build and node script that loads the app goes through `scripts/heavy.sh`, including targeted runs on one file.
> - Playwright `--workers=1` with your own `PW_PORT`. No dev or preview servers left running. Never `pkill -f`; kill by PID.
> - Run TARGETED tests while working. Run the whole-repo lint, typecheck and unit tests once, at the end.

## Read first

- `docs/impl/README.md`
- `docs/verification/V1-report.md`: item 3; table rows 5, 6 and 7; X-2, X-4, X-5, X-6, X-10 and D-16
- `apps/web/src/stories/engine/README.md` (P1 documented the new API there)

## P1 API (merged on main)

```ts
// StoryDefinition
interactive?: { introMs?: number; revealMs?: number } // defaults 2000 / 4400
// StoryProps
advanceNow?: () => void // finish now and go to the next story; call (advanceNow ?? onInteractiveDone)()
```

- Any `shareFrame` gets the per-story share button.
- A state that must not be shared should make `shareFrame` return nothing for that view model.

## Paths you own

- `apps/web/src/stories/act1/07-command-playlist/**`
- `apps/web/src/stories/act3/02-verdict/**`
- `apps/web/src/stories/act3/03-bring-question/**`
- `apps/web/src/stories/act3/04-credits/**` (X-2 check only)
- `apps/web/src/stories/act2/06-twin/**`, but ONLY after I tell you P2a has merged (P2a owns `act2/**` until then). Do 2.6 last: when I say so, run `git merge main` first.
- `apps/web/src/motion/kinetic-text.tsx` (D-16 only)
- `docs/design/storyboard.md`: timing notes for these stories, plus the save sheet entry below

## Fixes

1. **3.2 (V1-7, X-6).**
   - Set `interactive: { introMs: 4400 }` and restore the storyboard timeline 120 / 2400 / 3000 / 3200 / 4400 in `model.ts`.
   - The lead-in line 答案，你今年拿了 N 個 must be readable for its full beat.
   - Tests that read the engine default must read the story's value instead.
2. **3.3 (V1-6, X-5).** After 拿走我的卡 or 先不寫, call `(advanceNow ?? onInteractiveDone)()`, so there is no 4.4 s of nothing.
   - If something has to finish first (for example a submit), show clear feedback while it runs, then advance.
3. **1.7 (X-10).** Set `interactive: { revealMs: 6000 }`. 1.7 builds `progressWindow({ kind: 'interactive' }, …)` itself, so pass the same lengths in there.
4. **2.6 (V1-5, X-4, X-10), after P2a merges.**
   - Decline (先不要) calls `advanceNow`.
   - Reveal B lasts 5 s and C lasts 7 s. Use 7 s as the static `revealMs` and end B early with `advanceNow` at 5 s.
   - The A and B states must not be shareable, so `shareFrame` returns nothing for them.
5. **D-16: CJK line breaking in KineticText.** Per-character inline-blocks split words and leave punctuation at the start of a line. The `3.2.png` evidence shows 為什 / 麼.
   - Keep the per-grapheme animation, but group the characters so the browser's line breaking still applies.
   - Kinsoku: no closing punctuation at the start of a line and no opening punctuation at the end. Do not split Latin words; P1 already fixed that, so keep it.
   - Add unit tests on the grouping and a Playwright check on 3.2 and 3.4 at 375 px.
6. **X-2.** Confirm the 3.4 credits line no longer breaks letters apart. P1's Latin fix should cover it; add a still to prove it.
7. **Storyboard.**
   - Add the long-press save sheet that P1 added (a portal outside the player, with 2 copy keys) with its "why", and the timing notes for the stories above.
   - Mark which V1 rows are now closed.

## Definition of done

- Targeted unit tests pass, plus a Playwright check on each touched story.
- Interaction-to-advance takes < 500 ms after decline, take-cards and not-now.
- 3.2's lead-in stays visible ≥ 2 s.
- Stills at p50 and p90 for each touched story, and a short recording of 3.2 and 3.3, all in `evidence/P2b/`.
- Whole-repo lint, typecheck and unit tests pass once via `heavy.sh`.

Report with `worker_done`.
