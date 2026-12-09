# Consumer-Local Dashboard Layout

> Component records: [`electron-sdk`](./electron-sdk/) and
> [`desktop-app`](./desktop-app/).

**Status:** Implemented for the MRP Desktop overview. Manual runtime acceptance remains
pending.

**Owner boundary:** `@mrp/electron-sdk` owns reusable fragment-card layout, responsive
adaptation, movement, resizing, reset, and preference persistence. MRP Desktop enables the
capability and supplies profile-isolated Electron state. Producers own semantic scene layout
defaults. The relay and protocol do not own consumer layout preferences.

## User-Visible and Protocol Behavior

The app profile's primary overview scene renders one card per producer fragment. On medium and
wide viewports, users can drag a card by its header handle and resize it from its lower-right
corner. Arrow keys provide equivalent movement and resizing when a handle is focused.
**Reset layout** removes the local override and restores the current producer defaults.
Non-primary detail scenes render their producer-authored elements directly and never inherit
overview-card customization.

The grid uses canonical logical units rather than stored pixels:

| Viewport             | Display columns | Editing  |
| -------------------- | --------------: | -------- |
| Wide (`>= 900px`)    |              12 | Enabled  |
| Medium (`560-899px`) |               6 | Enabled  |
| Narrow (`< 560px`)   |               1 | Disabled |

The logical row unit is 48 pixels in the Electron renderer. Medium rendering scales the
canonical 12-column placement into six display columns. Narrow rendering stacks cards
full-width without changing the saved canonical placement. Detail views retain the
producer-authored layout and do not expose card movement or resizing.

Layout edits are presentation preferences only. They do not publish an MRP frame, emit an
`interaction_event`, wake an automation, or mutate retained relay state. This differs from a
domain interaction such as work-item priority reordering, which remains producer-authoritative
and must result in authoritative published state.

The historical overlay-only [personal task queue](../2026-11-12-personal-task-queue/) describes another local-only
override: the user's order of suggested tasks. It is not ADO backlog reordering and does not
use a producer interaction. Unlike absent overview card placements, retained personal tasks
must not be removed merely because they disappear from a producer snapshot.

That separate baseline is not [Attention Scheduler](../../../architecture/2026-11-23-attention-context-scheduler.md):
its personal priority/order/deferral changes persist in scheduler-owned state through a
validated interaction and authoritative presenter publication. Geometry stays local.
Do not reuse local card ordering as scheduler priority or absent-card cleanup as task deletion.

## Implemented Scope

- Opt-in `layoutCustomization.enabled` on `ElectronMrpConsumerApplication`.
- MRP Desktop enables the option by default.
- One overview card per visible `SceneFragmentDescriptor` in the profile's primary scene.
- Direct producer-authored rendering for detail scenes listed after the primary scene.
- Canonical `{x, y, width, height}` placement keyed by fragment ID.
- Native pointer drag and resize controls with collision resolution that keeps the edited card
  in place and pushes colliding cards downward.
- Keyboard movement and resizing using arrow keys on the corresponding handles.
- Responsive 12-, 6-, and 1-column rendering.
- App-and-scene-scoped `localStorage` persistence within the active Electron profile.
- Reconciliation that keeps overrides for retained fragments, removes absent fragments, and
  places newly published fragments using producer defaults when possible or below occupied
  cards when necessary.
- Reset to producer defaults and a dismissible first-use hint.
- Safe fallback rendering for visible elements that do not have fragment ownership metadata.

## Explicitly Deferred Scope

- Customizing producer detail-view layouts.
- Synchronizing layout preferences across devices or profiles.
- Relay-hosted or protocol-visible personal layouts.
- Upward compaction, overlap, arbitrary layering, freeform pixel coordinates, or nested card
  layout editing.
- Touch-specific affordances, undo/redo history, named layouts, shared layout templates, and
  profile-management UI for clearing preferences.
- Web and mobile implementations before their renderer SDKs exist.

## Architecture Decisions and Safety Constraints

Producer `scene.layout` remains the semantic fallback and controls initial relative importance,
size, and ordering. A consumer override has precedence only for the aggregate overview card
shell. It never changes producer element content or internal card structure.

The canonical grid is fixed at 12 columns so preferences survive window resizing. Stored values
are normalized and clamped to the canonical bounds; card height has a two-row minimum. A moved
or resized card wins a collision and other cards move downward. The current algorithm does not
compact cards upward because preserving user placement is safer than continuously rearranging
unrelated cards.

Persistence is keyed by `(appId, sceneId)` and each placement is keyed by `fragmentId`. This
provides the effective `(appId, sceneId, fragmentId)` preference identity while allowing one
atomic scene-layout value. MRP Desktop profile launches isolate `localStorage` through the
profile-specific Electron `userData` directory at
`~/.mrp/apps/<appId>/state/electron`. Malformed or unavailable storage falls back to producer
defaults without blocking rendering.

The capability is opt-in at the reusable SDK boundary. Custom Electron products may leave it
disabled or provide a different product policy without forking renderer internals.

## Configuration and Operational Requirements

An Electron host enables the capability when constructing the application:

```ts
new ElectronMrpConsumerApplication({
  layoutCustomization: { enabled: true },
});
```

No producer, relay, app-profile schema, credential, or network configuration is required.
Profile-specific Electron `userData` isolation must remain active so two app profiles cannot
share layout preferences accidentally.

Setup should not ask users for raw grid coordinates or layout dimensions. A new scene starts
from its responsive producer-default overview. The user customizes the arrangement visually
after cards appear.

## Validation Coverage

Automated Electron SDK coverage verifies producer-default mapping, empty-override behavior,
saved-layout reconciliation with new fragments, collision resolution, canonical-to-responsive
conversion, breakpoint selection, malformed persisted data rejection, valid placement parsing,
and primary-scene-only customization. SDK build/type validation also covers option propagation
to renderer state, and MRP Desktop type validation covers host enablement.

Manual acceptance should confirm pointer movement, resizing, keyboard controls, reset,
profile-local persistence across relaunch, responsive reflow without canonical overwrite,
unowned-element fallback, and unchanged detail views.

## Follow-Up

- Complete manual MRP Desktop acceptance before declaring the interaction polish finished.
- Keep SDK and app ownership aligned with
  [Renderer SDK and Desktop App Separation](../2026-11-12-renderer-sdk-and-desktop-app/).
- Keep storage isolation aligned with [Consumer App Profiles](../2026-11-12-consumer-app-profiles/).
- Keep producer semantics and local presentation boundaries aligned with the
  [MRP Protocol Specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md).
- Keep shared-data mutations distinct through
  [Producer-Authoritative Interactions](../2026-11-12-producer-authoritative-interactions/).
