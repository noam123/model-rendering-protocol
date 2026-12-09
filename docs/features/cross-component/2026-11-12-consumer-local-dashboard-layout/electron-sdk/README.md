# Electron SDK Layout Responsibility

**Status:** Implemented; manual interaction acceptance remains pending.  
**Global feature:** [Consumer-Local Dashboard Layout](../README.md).

## Responsibility and Design

`@mrp/electron-sdk` owns the opt-in `layoutCustomization` capability, canonical fragment-card
placement, responsive conversion, drag and resize behavior, keyboard controls, collision
resolution, reset, and preference persistence. The pure layout algorithms and parsers live in
`packages/renderer-sdks/electron/src/renderer/fragment-grid-layout-utils.ts`; the dashboard wires
them to rendered fragment ownership in `src/renderer/mrp-renderer.tsx`.

Placements are canonical 12-column logical coordinates keyed by fragment ID. Medium and narrow
rendering derive display coordinates without overwriting saved canonical values. Reconciliation
retains existing fragments, drops absent ones, and places new fragments from producer defaults
or below occupied space.

The customizable fragment-card grid is restricted to the app profile's `primarySceneId`.
Profile-ordered detail scenes render their retained elements directly, preserving the accepted
overview-scene/detail-scene boundary. Scene selection itself is rendered as a vertically
scrollable left rail, independently of the primary-scene card grid and its persisted
placements.

## Safety and Validation

Layout edits never emit protocol interactions or mutate relay state. Malformed storage falls
back to producer defaults, and the feature is disabled unless the host opts in. Automated tests
in `fragment-grid-layout.test.ts` cover normalization, reconciliation, collision handling,
breakpoints, and malformed values. Renderer tests cover primary-scene-only customization.
Manual validation covers pointer and keyboard operation, reset, persistence, responsive
reflow, and detail-scene tabs.
