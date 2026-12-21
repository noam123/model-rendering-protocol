# Dismissible Warning Banners

**Status:** Implemented in `electron-sdk`.

**Owner boundary:** The Electron renderer owns temporary warning visibility. Producers and
the relay remain authoritative for status, report content, and fragment revisions. No
protocol, profile, automation, storage, or producer changes are required.

## User-Visible Behavior and Scope

Operational banners with `state: "degraded"` have a visible close button with a descriptive
accessible label, keyboard activation, and a focus outline. Closing a warning hides only
that warning from this app's current renderer session. It does not remove a widget or
report, clear an upstream failure, or change ordinary text primitives.

The relay copies fragment-level status onto owned elements. Dismissing identical copies of
that same fragment warning hides them together. Other apps, scenes, fragments, and
independently reported element warnings remain unaffected. Scene warnings are separate
from widget warnings. Active `error` and `loading` banners remain visible and non-dismissible;
staleness text, diagnostic detail, alert roles, and retained data are otherwise unchanged.

A changed warning or fragment revision appears again. A warning that recovers or disappears
loses its dismissal, so a later identical recurrence is visible. Tab switching alone does
not reset a dismissal. Reloading the renderer clears all dismissals.

## Architecture and Safety

[`status-banner-utils.ts`](../../../../packages/renderer-sdks/electron/src/renderer/status-banner-utils.ts)
builds identities from app, scene, semantic owner, fragment revision when present, and all
operational-status fields. Matching a fragment descriptor's status groups relay-generated
copies; independent element statuses retain their element identity.

[`MrpRenderer`](../../../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)
holds dismissed identities in memory and prunes them against active warnings across all
loaded scenes. It supplies close callbacks only for degraded states. Button clicks do not
activate surrounding navigable cards. There are no localStorage writes, IPC calls, network
requests, or mutations to scene state.
[`styles.css`](../../../../packages/renderer-sdks/electron/src/renderer/styles.css)
uses existing theme tokens and reserves space for the close control while long warning
messages wrap on narrow layouts.

## Configuration and Operations

No new configuration or dependencies are needed. Rebuild the Electron SDK and reload
Desktop to activate the control; dismissing a warning in the updated app requires neither
a publication nor a restart.

## Validation and Deferred Work

Focused tests cover copied-warning grouping, app/scene/fragment/element isolation, all
status identity fields, revision changes, recovery/removal and recurrence, and unchanged
error/loading/text rendering. Isolated renderer interaction checks exercise mouse/keyboard
close, tab scope, unrelated warnings, new revisions, recovery, clickable cards, themes,
and narrow sizing without a live relay.

Persistent suppression, dismissing critical errors/loading states, changing producer alert
rules, removing report text, and reducing relay-generated duplicate status messages are
deferred. Keep local visibility distinct from
[fragment hide/removal](../../cross-component/2026-11-12-minimal-lifecycle-slice/electron-sdk/)
and [producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/).
