# Media lifecycle (M4)

`presets.ts` owns the `data-enc-play` vocabulary (`videoPlayPolicies`: `visible`, `enter`, `manual`) and its parser.

`controller.ts` (`createMediaController`) gates playback of `video[data-enc-play]` artwork inside one reader: videos play muted only while intersecting the viewport, their stage slot is visible, the tab is visible and motion is not reduced, and pause automatically otherwise. Recommend `muted loop playsinline data-enc-play="visible"` with a poster for animated panels. Native `loop` controls repetition; layout syncs preserve ongoing playback, and visibility pauses resume without rewinding.

The optional `enter` policy also pauses and resumes with visibility, but does not restart a video after native completion during that binding. Native looping remains honored under either automatic policy. `manual` videos are never touched. Browser play denial is swallowed so the poster frame stays visible, and audible autoplay never happens (`muted` is forced). The host supplies motion and hidden-stage state, so the effects controller remains the single motion owner; `destroy()` pauses reader-started playback and releases observers and listeners. [Browser regression tests](../../../../tests/integration/effects.spec.ts) cover looping playback, layout syncs, visibility, reduced motion, completion and teardown.

Future work: static-still fallbacks for animated `<picture>`/GIF panels under reduced motion. See [tech-design.md milestone 4](../../../../tech-design.md).
