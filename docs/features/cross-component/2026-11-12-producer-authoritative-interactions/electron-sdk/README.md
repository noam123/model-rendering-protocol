# Electron SDK Interaction Responsibility

**Status:** Navigation and fragment Play are implemented; proposal review,
persistent-setting controls, general invoke controls, and reorder remain deferred.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/electron-sdk` renders only implemented interactions advertised by negotiated
capabilities, captures neutral user intent, sends interaction events, correlates results, and
waits for producer-authoritative state.
Capabilities are defined in
`packages/renderer-sdks/electron/src/shared/capabilities.ts`. The renderer gates Play on the
fragment declaration in `src/renderer/mrp-renderer.tsx:607`, preload forwards the request
through IPC in `src/preload/index.ts:38`, and the main process owns generated event IDs,
timeouts, disconnect rejection, WebSocket submission, and `event_result` correlation in
`src/main/mrp-consumer-application.ts:687`.

The consumer does not receive producer credentials, resolve domain destinations, or treat run
acceptance as canonical data. The Play button disables while its request is pending, replaces
the Play glyph with a reduced-motion-safe spinner and `Sending run request`, then briefly shows
`Run accepted` after the correlated receipt. Authenticated `automation_run_status` messages
then render one linear lifecycle label: request submission, execution state, Awaiting update,
and Update received. A new local submission takes precedence over the previous run's terminal
publication label, so clicking Play immediately replaces stale `Update received` feedback with
`Sending run request`. Active execution and publication phases retain one compact spinner
rather than rendering separate execution and publication rows.

During execution and publication waiting, Play is replaced by a disabled busy indicator while
the lifecycle label reports the current phase. The corresponding scene-navigation tab shows
the same reduced-motion-safe busy indicator, including while another tab is active. When Play
is invoked from an overview card, the indicator follows the card's unique producer-owned
detail scene rather than the overview source scene; ambiguous or absent detail ownership falls
back to the source scene. The accepted launch result seeds `running` locally, so both busy
surfaces appear immediately even if the controller's first lifecycle broadcast races the
accepted receipt. A newer
authoritative fragment publication immediately shows `Update received` and restores Play; a
missing publication eventually reports the bounded lifecycle timeout as `Update not
received`. A received fragment with producer status `error` or `degraded` is terminal but is
labeled `Producer reported error` or `Update degraded` rather than success.
Run state is producer-scoped within the app. Overview and detail fragments owned by the same
producer show the same lifecycle label and keep both Play controls disabled until that run
becomes terminal, regardless of which representation started it.
When the producer supplies a machine-readable status code, the status banner shows it after
the human-readable detail for diagnosis and support correlation.
The 125-second result
timeout covers the controller's 120-second command contract plus transport allowance.
Rejection details use a
theme-aware error surface and include an accessible dismiss control so a transient relay
failure does not permanently occupy the widget. Stable binding/configuration failures also
offer **Reload Automation Configuration**. The action reloads validated relay bindings,
dismisses the error on success, and never retries Play or starts an automation. A later relay
frame is the only authoritative content update.

The first producer roundtrip is a fragment-level Play control for `mrp.automation.run`. The
control appears only when the fragment declares the action. Run acceptance means the host
accepted the run request. A completed execution remains publication-pending until a frame
contains the same fragment with `version > targetVersion`; execution idleness alone never
claims domain success.

The main process tracks relay connection state and polls the relay's authenticated,
app-scoped automation-host status endpoint every five seconds. The renderer uses the
relay-supplied host display name instead of embedding host-specific branding, and displays
that name or its disconnected state beside the settings button at the bottom of the
navigation. The status dot is green only for an authenticated controller and red for
disconnected or unavailable states. The renderer receives only sanitized host ID, display
name, bounded health state, and optional authentication time.

Overview card move and resize gestures suppress the synthetic click that follows pointer
release, so editing card geometry does not open the fragment's detail tab. Ordinary card
clicks and keyboard activation remain unchanged.

Sorting must distinguish:

- current-view sorting, stored only as a consumer-local preference; and
- persistent automation sorting, which sends a typed namespaced action and displays the
  resulting complete prompt/configuration proposal and exact diff.

The persistent flow uses the user-facing question and explanation defined in
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).
The UI must require explicit approval before applying a proposal, identify stale revisions,
and never send arbitrary prompt text in an interaction payload.

Renderer tests prove declaration-gated Play rendering, immediate submission feedback after a
previous terminal publication, scene-tab busy visibility, independent execution/publication
lifecycle rendering, sanitized controller status, and dismissible error feedback with binding-reload recovery
(`packages/renderer-sdks/electron/tests/renderer/mrp-renderer.test.tsx`). Typecheck, build,
and the complete Electron SDK suite cover the integrated renderer surface. Main-process
correlation tests cover accepted results, duplicate result suppression, timeout, and
disconnect rejection in `tests/main/interaction-result-tracker.test.ts`.
