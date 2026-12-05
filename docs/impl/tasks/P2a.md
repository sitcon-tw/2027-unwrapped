# P2a Story and UI polish: fixes that don't depend on P1

> Rules:
> - Heavy JS only via `scripts/heavy.sh`. For speed, run TARGETED tests and e2e only (the files you touch). Don't run the full e2e suite; D2 runs it once.
> - Run the whole repo lint, typecheck and unit tests once, at the end.

## Read first

- `docs/impl/README.md`
- `docs/verification/V1-report.md` (items 2, 4, 8, 9, 10 and the D-* table)
- the V1 section of `docs/impl/decision-log.md`
- `apps/web/src/stories/engine/README.md`

## Paths you own (for this task)

- `apps/web/src/stories/act2/**`
- `apps/web/src/stories/act3/01-three-whys/**`
- `apps/web/src/routes/{index,cards,groups,wall}/**`
- `apps/web/src/cards/templates/**` (group card only)
- `docs/design/storyboard.md` (ratification notes only)

Do NOT touch:
- `stories/engine` and `motion` (P1 is changing them)
- 2.6 skip, 3.2 lead-in and 3.3 advance timing (P2b handles those after P1)

## Fixes

1. **V1-2: home wordmark is clipped.** The 504 px wordmark is cut off at 375 and 393 px, and the page scrolls sideways.
   - Fit it with Headline, or step the size by width.
   - Add a test proving no horizontal overflow at 375, 393 and 430 px.
2. **V1-4: 2.4 shows the wrong line.** The "safe, but we saw your effort" line must appear only when every key found is an official example key (`onlyExampleKeys`). It must never sit next to a rotate-now stamp. Apply the same rule to the share frame.
3. **V1-8: story 3.1.**
   - The third beat exits when the three-number row appears, so the same sentence never shows twice.
   - The cheese gets a dim rect behind it (`useUniverse().setDimRects`), and the black hole shifts so the cheese reads clearly as cheese.
   - Check the frames at p50 and p90.
4. **V1-9: contrast on 2.0, 2.1, 2.5 and 2.6.**
   - Stronger dimming under text, including the light axis labels (Feeling, Judging, etc.).
   - Assert ≥ 4.5:1 by pixel sampling, the way C6a and C7 do.
5. **V1-10: button colours.** The card-page share and download buttons and the 2.6 join button use `accent`. Signal Pink stays only on SITCON calls to action and questions.
6. **Group card k-anonymity follow-up (D3-10).** The API now merges buckets with fewer than 3 people into "other" and rounds commits to 2 significant figures. The group card must render the persona "other" bucket and question code 0 correctly, using the `codes.json` labels. Add a test.
7. **`/wall` and 503.** The API now returns 503 with Retry-After when the stream caps are hit. EventSource does not retry on a non-200 response, so the wall must detect the closed stream and reconnect with backoff (respecting Retry-After when it's known, otherwise 2 s, 4 s, 8 s … capped at 30 s), then resync. Add a test.
8. **Font.** Command names in 1.7 and 2.6 use Noto Sans, not monospace; PLAN.md says Noto Sans everywhere. Keep tabular numerals where numbers align.
9. **Storyboard ratification.** In `docs/design/storyboard.md`, mark V1's D-5, D-7, D-8, D-9 and D-14 as accepted deviations, one line each, pointing to V1.

## Definition of done

- Targeted unit and e2e tests pass.
- Stills at p50 and p90 for the touched stories, plus home screenshots at 375, 393 and 430 px, saved in `evidence/P2a/`.
- Whole-repo lint, typecheck and tests pass once via `heavy.sh`.

Report with `worker_done`.
