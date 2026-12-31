# Effects runtime (M4)

`presets.ts` owns the public vocabulary and parsers: `effectPresets` (`data-enc-effect` reveals/impacts), `effectTriggers`, `atmospherePresets` (`.enc-effect--*` overlay classes tuned via `--enc-atmosphere-*` tokens), `motionPreferences` and `computeParallaxShift`. Video play policies live in `../media/presets.ts`.

`controller.ts` (`enhanceEffects`) binds the runtime for one reader root: arms and activates `[data-enc-effect]` reveals via `IntersectionObserver` (plus stage and manual triggers), pauses offscreen or tab-hidden `.enc-effect` atmosphere overlays, and updates `[data-enc-parallax]` layers on coalesced animation frames while visible. Motion preference (`auto` / `reduced`) is owned here, synced to `data-enc-motion` on the reader root, and re-scans on OS `prefers-reduced-motion` changes. Visible-only video playback is delegated to `createMediaController` in `../media/controller.ts`.

Atmosphere visibility is retained across tab changes so visible overlays resume immediately on return. Eligible parallax layers receive `data-enc-parallax-active` to enable `will-change` only while their host is near the viewport, their stage is visible, the tab is visible and motion is enabled. Offscreen, hidden-stage, tab-hidden, reduced-motion and teardown paths release that state.

Everything degrades to the static authored document without JavaScript, keeps content visible under reduced motion, and `destroy()` removes all observers, listeners and element state. See [tech-design.md milestone 4](../../../../tech-design.md).
