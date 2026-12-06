# Story engine

`StoryPlayer` plays a list of `StoryDefinition`s (see `packages/model/src/types.ts`). It owns time,
navigation, gestures, keys, history, focus and announcements. A story only renders.

## What a story gets (`StoryProps`)

- `progress`: a 0..1 MotionValue driven by the engine's clock. Bind every animation to it (the
  primitives in `src/motion` do), so pausing freezes the frame. Never keep your own clock for
  on-screen motion.
- `paused`: the player is paused (button, space, long press, hidden tab, focused input).
- `active`: this story is the one on screen. See below.
- `direction`, `reducedMotion`, `services`, `vm`.
- `onInteractiveDone()`: interactive stories (`duration: 'interactive'`) call it when the user has
  answered. Progress holds at 0.5 until then (the main phase), then plays the reveal phase
  (0.5 → 1 over the reveal length) and the player moves on. See `timeline.ts`.
- `advanceNow()` (optional, see below): finish now and go straight to the next story.

## Interactive timeline: `interactive` and `advanceNow`

An interactive story has two phases on its `progress`:

| phase  | progress                                                      | length     | default                                                |
| ------ | ------------------------------------------------------------- | ---------- | ------------------------------------------------------ |
| main   | 0 → 0.5, then holds until answered                            | `introMs`  | 2000 (`interactiveTimeline.introMs`)                   |
| reveal | 0.5 → 1 after `onInteractiveDone()`, then the player advances | `revealMs` | 4400 (`interactiveTimeline.revealMs`: 400 hold + 4000) |

A story sets its own lengths on its definition; omitted fields keep the defaults:

```ts
export const verdictStory: StoryDefinition = {
  id: 'agent-verdict',
  duration: 'interactive',
  interactive: { introMs: 4400 }, // storyboard 3.2: 120 / 2400 / 3000 / 3200 / 4400
  // …
}
```

The player puts the lengths into the story's `TimelineSpec`, so `Reveal`, `KineticText`,
`useLocalProgress` and `progressWindow(spec, …)` map milliseconds with them automatically. Code
that builds its own spec (tests, `progressWindow` constants) must pass the same lengths:
`{ kind: 'interactive', introMs: 4400 }`. `interactiveLengths(spec)` returns them with the
defaults filled in. The lengths are static per definition; a reveal that depends on runtime state
can end early with `advanceNow()` or hold with `hold()`.

`StoryProps.advanceNow()` finishes the story and moves to the next one with the normal page
transition, skipping what is left of the timeline (the reveal included). Use it when the answer
leaves nothing to reveal, so the user never stares at an unchanged page: "skip", "decline" (2.6),
"take my cards" / "not now" (3.3).

- Only the story on screen can advance; calls from a pre-mounted or leaving story are ignored.
- Calling it twice advances once.
- It works on timed stories too (it ends them early).
- It is optional: outside the player (lab pages, card export) it may be absent. Fall back with
  `(advanceNow ?? onInteractiveDone)()`.

```tsx
function Twin({ advanceNow, onInteractiveDone, services }: StoryProps) {
  const decline = () => {
    services.declineTwin()
    ;(advanceNow ?? onInteractiveDone)()
  }
  // …
}
```

## Per-story share

The player shows a 44px share button at the bottom right of `Z4` once the story's progress reaches
0.7 (`SHARE_AT`), on stories that define `shareFrame(vm)`. Stories do nothing for it:

1. When a story becomes active, the player renders `shareFrame(vm)` with C6a's story template
   (9:16) in an idle slot (`story-share.ts`); leaving the story cancels it. The button appears
   only once the PNG is ready.
2. The tap pauses the clock (`'share'` reason), calls `navigator.share({ files: [png], url })`
   synchronously (iOS refuses it after an await), and counts `share_click` with
   `card = story-<id>`. The URL is the landing page with `utm_source=unwrapped`,
   `utm_medium=card`, `utm_content=story-<id>` (`storyShareUrl`), never any personal data.
3. Without file sharing it downloads the PNG; on iOS it shows a long-press save sheet instead.
4. Playback resumes when the share sheet (or the save sheet) closes. A user pause stays.

### When a story may be shared: `shareable` and `setShareFrame`

- `StoryDefinition.shareable?(vm)` (absent = true) gates the visit's starting frame: false means
  no PNG and no share button (and the lab's `sharePng` throws "no share frame"). `shareFrame(vm)`
  itself stays non-null.
- `StoryProps.setShareFrame?(spec | null)` replaces the frame for the rest of the visit when the
  story's live state changes what may be shared. Each call cancels the pending render and makes
  the PNG again ahead of time (latest wins), so the tap still shares synchronously; `null` hides
  the button. Only the story on screen can set it (calls from a pre-mounted or leaving story are
  ignored), every visit starts again from `shareable`/`shareFrame(vm)`, and it is absent outside
  the player. The engine never reads a story's store: the story tells it.

```tsx
// 2.6: A and B have nothing to share; a match made during the visit is the moment to share.
export const universeTwinStory: StoryDefinition = {
  shareable: () => store.getState().twin.state.status === 'matched',
  shareFrame, // the matched frame
  // …
}
function UniverseTwin({ active, vm, services, setShareFrame }: StoryProps) {
  useEffect(() => {
    if (active) setShareFrame?.(twinShareFrame(vm, services.twin)) // null unless matched
  }, [active, vm, services.twin, setShareFrame])
}
```

3.2 uses the same call after the pick, so the shared card carries the chosen verdict.

### Private repos: `shareFrame(vm, { revealPrivate })`

With the OAuth `repo` scope, repos in the view-model may be private (`isPrivate` on
`TopProjectVM`, `RepoJourneyVM` and `TimeMachineVM.topRepos`). The story shows them on screen
with their names and no private label (only the user sees it); a share image draws them only
when the user asks:

- Without `opts.revealPrivate`, a frame draws public repos in place of private ones: 1.5 the top
  public repo with its own numbers (`TopProjectVM.publicAlt`), 1.6 the top public repos
  (`AnswerJourneysVM.publicRepos`), 1.9 each year's top public repo (`topRepos[].publicAlt`), via
  `publicFirst` (`stories/common`). A private repo with no public stand-in reads
  `act1.privateRepo` (`sharedRepoName`); a repo nothing could name (local git only) reads
  `act1.unnamedRepo`, on screen too.
- The player offers the switch `cards.sharePrivateRepos` under the share button only when
  `shareFrame(vm, { revealPrivate: true })` differs from `shareFrame(vm)` (`sharesPrivateNames`),
  and never on a live frame. It is off by default and kept in the player's memory only (never
  stored), so it carries to the next story that offers it.
- Flipping it makes the other PNG at once (each version once per visit); until it is ready the
  share button is disabled, so the image never goes out with the other setting.

## `active`: when a story may have side effects

The player mounts the next story ahead of time, invisibly and `inert`, so its fonts, images and code
are warm when it is shown. A story that is leaving also stays mounted while its exit plays. Both get
`active = false`; only the story on screen gets `active = true`.

Start effects only while `active` is true, and stop them when it turns false:

- network requests and backend calls (e.g. `services.joinTwin`, `services.refreshTwin`);
- analytics events;
- moving focus (e.g. into an interactive story's first option);
- timers or intervals outside `progress` (anything that is not bound to the engine's clock).

Rendering and `progress`-bound animation need no guard. `paused` is not a substitute: the
pre-mounted story is also paused, but so is the on-screen one during a long press.

```tsx
function MyStory({ active, services }: StoryProps) {
  useEffect(() => {
    if (!active) return
    void services.refreshTwin()
  }, [active, services])
  // …
}
```

## Other rules the player relies on

- `available(vm)` false → the story is skipped (no page, no progress segment).
- `prepare(vm)` is awaited for at most 300ms before the switch; load fonts and decode images there.
- A story that throws is logged and skipped; the player keeps going.
- Taps on the story's own controls (`button`, `[role=radio]`, `[data-no-tap]`, …) never navigate.
  While an interactive story waits for an answer, only the left third taps back.

## `hold`: a story pausing its own clock

`StoryProps.hold?.(true)` holds the player's clock; `hold(false)` lets it run again. Use it when
something the user triggered must finish before the story may end (story 3.4: the 42 egg pauses
the credits and resumes 3s after it ends). While held, `progress` is frozen, so whatever plays
meanwhile runs on its own timers, started only while `active`.

- Only the story on screen can hold; calls from a pre-mounted or leaving story are ignored.
- The player releases the hold when the story stops being current and when it unmounts, so a
  forgotten `hold(true)` can never leave the player stuck.
- It is one pause reason among others (pause button, long press, hidden tab, focused input):
  the clock runs only when no reason is set, so releasing a hold never resumes a user pause.
- It is optional: outside the player (lab pages, card export) it may be absent.
