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
  (0.5 → 1 over `interactiveTimeline.revealMs`) and the player moves on. See `timeline.ts`.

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
