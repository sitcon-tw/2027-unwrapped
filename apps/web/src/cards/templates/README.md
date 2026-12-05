# Card templates (C6a)

A, B, C, Leak, the group card and the story share frame, in 9:16 (1080×1920) and 4:5 (1080×1350), drawn by the compositor (`../compositor`). `specs.ts` turns the ViewModel into plain card data; templates only lay out.

## User text is never cut

The user's own text is fitted by `fit.ts`: the size steps down 2 px at a time until the text wraps into the lines its box allows, measured with the same font, `wrapText` and letter-spacing measurer the compositor draws with. An ellipsis appears only for text beyond its contract, which should not happen.

| Text                    | Contract                  | Sizes (9:16) | Sizes (4:5) | Lines                          |
| ----------------------- | ------------------------- | ------------ | ----------- | ------------------------------ |
| C question (own / quiz) | ≤ 80 graphemes            | 60 → **30**  | 60 → **28** | as many as the box holds (≤ 8) |
| C verdict               | ≤ 40 graphemes            | 54 → **30**  | 54 → **28** | as many as the box holds (≤ 8) |
| A celebrity name        | table names ≤ 9 graphemes | 96 → **56**  | 84 → **50** | ≤ 2                            |

Bold numbers are the minimum readable sizes, in card px. On a phone at 375 px wide, 30 card px is about 10 CSS px, the smallest that still reads at arm's length in an IG story.

Other strings come from the copy deck and have their own length limits. Numbers shrink to fit their column (`fitSize`).

## Pill contrast

Every outline pill (tag, relationship, leak level, story badge) sits on a solid Navy pill of the same shape (`backedPill` in `frame.ts`), whatever the universe draws behind it. The e2e test `fit and contrast` samples the rendered pixels inside each pill and requires at least 4.5:1 against the label colour, on every card, fixture and format. The lowest pair is Orbit Blue on Navy, at about 4.57:1.

## 042°

The universe draws the mark on an orbit. `mark.ts` picks the orbit and angle per card and size, so the mark lands inside the frame, on the right and clear of the brand row and the footer.

## Story frame art

A story passes `illustration: { name, openHoles? }` to `storyFrame()` (`stories/common/share.ts`). The frame draws it with E1's `drawHalftone` in a fixed square slot (`artSlot` in `story-frame.ts`), centred under the kicker:

| Format | Slot (card px)     | Hero top               |
| ------ | ------------------ | ---------------------- |
| 9:16   | 420 × 420 at y 440 | 890 (slot bottom + 30) |
| 4:5    | 290 × 290 at y 268 | 576 (slot bottom + 18) |

Z1 holds at most two kicker lines and ends above the slot; the hero, badge and support all start below it, and support moves down if the hero block reaches into Z3. A unit test checks that no text node intersects the slot in either format. The point list is loaded by the template's `prepare` (awaited by the compositor); a failed load fails the render, never a frame without its art.
