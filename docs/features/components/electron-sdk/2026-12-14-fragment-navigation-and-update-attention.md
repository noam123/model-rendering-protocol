# Fragment Navigation and Update Attention

**Status:** Implemented in `electron-sdk`; runtime visual acceptance remains pending.

**Owner boundary:** `@mrp/electron-sdk` owns local scene navigation, unseen-update state, and
the visual treatment. Producers continue to own fragment content, `producerId`, and versioning.
The relay and protocol remain unchanged.

## User-Visible Behavior

An overview widget becomes keyboard- and pointer-clickable when its fragment's `producerId`
matches fragments in exactly one configured non-primary scene. Activating the widget switches
to that scene. Embedded controls and links keep their own behavior and do not trigger scene
navigation.

When a previously observed fragment version increases, the renderer marks that producer's
overview widget and affected scene tab with bold/accent styling and a non-numeric dot. The dot
means only that the latest retained state has not been acknowledged in the current app session;
it is not a count or history. Clicking the linked widget or a scene tab clears the treatment for
the producers represented by that destination.

Standard widgets place the new-update dot and management buttons in a normal-flow
toolbar above their content. Overview cards keep their title, update dot, and actions in
the card header. Neither presentation overlays these controls on table headings or widget
text; long card titles truncate while actions and the update dot retain their own space.
The management action opens the existing Hide/Remove dialog. It is not a Refresh button and
does not start the producer automation. The producer Play control is a separate
`mrp.automation.run` interaction implemented by
[Producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/);
it appears independently when the fragment declares that action.

The master navigation and detail pane share one density-dependent page inset. Sidebar
sticky positioning and viewport height use that same inset, keeping their top edges aligned
in compact, comfortable, and spacious layouts rather than pinning compact navigation lower.

## Implemented and Deferred Scope

Implemented scope includes unique producer-to-detail-scene resolution, pointer and
Enter/Space activation, unchanged nested links and controls, session-local unseen state, and
shared acknowledgement across overview and detail fragments from the same producer.

Deferred scope includes durable read state across application restarts, update history,
numeric counts, timestamps in the indicator, cross-device synchronization, and navigation when
one producer intentionally owns multiple detail scenes. Ambiguous producer matches remain
non-clickable rather than guessing.

## Architecture and Safety

Navigation uses the existing `producerId` ownership contract instead of fragment labels,
element IDs, or scene-name conventions. A widget links only when the configured scene cache has
one unambiguous non-primary match. This keeps local navigation out of protocol state and avoids
publishing interactions or mutating retained relay data.

[`mrp-renderer.tsx`](../../../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)
keeps fragment controls outside rendered element content.
[`styles.css`](../../../../packages/renderer-sdks/electron/src/renderer/styles.css)
uses normal-flow headers, bounded flex card bodies, and a shared `--mrp-page-inset` for
page padding and sticky navigation. These are consumer-only presentation changes.

The renderer establishes fragment versions as observed state and only highlights later version
increases. A fragment first arriving in the local scene cache is not reported as an unseen
update, preventing startup replay from presenting every retained widget as new.

## Configuration and Operations

No new configuration is required. App profiles must subscribe to the intended detail scene,
and overview/detail publications must use the same stable `producerId`. Existing scene ordering,
primary-scene selection, authentication, and relay operation are unchanged.
After rebuilding the Electron SDK in the checkout used to launch the app, reload the renderer
or fully quit and reopen MRP Desktop to load the updated markup and stylesheet. Relay/MCP
restarts and producer reruns are not required for these presentation-only corrections.

## Validation

Automated Electron SDK tests cover unique and ambiguous producer matching, version-increase
detection, first-observation behavior, scene producer collection, and clickable overview
markup. Build, typecheck, and Electron SDK tests validate the renderer integration.
Regression coverage verifies that owned-table management actions precede the table in a
dedicated toolbar and that unowned widgets do not acquire an empty toolbar.
It also verifies that widgets do not render a Refresh button and that Play appears only for
fragments declaring `mrp.automation.run`.
An isolated browser fixture importing this checkout's renderer verifies non-overlapping
controls, truncated long titles, bounded scrolling, and management-dialog activation at
360, 720, and 1400 pixels. All three densities have matching navigation/detail top edges,
with density-aware sticky offsets and sidebar heights checked while scrolling.

Manual acceptance should confirm the dot and emphasis after a live update, clearing through
both widget and tab activation, keyboard navigation, hover/focus treatment, and unchanged
behavior for embedded links, management controls, drag handles, and ambiguous producers.

## Follow-Up

- Complete live Dev Cockpit visual and interaction acceptance.
- Keep scene ownership aligned with
  [Simplified multi-scene protocol](../../cross-component/2026-11-30-simplified-multi-scene-protocol/).
- Keep overview card behavior aligned with
  [Consumer-local dashboard layout](../../cross-component/2026-11-12-consumer-local-dashboard-layout/).
- Keep Play isolated to the fragment-level `mrp.automation.run` contract in
  [Producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/),
  not by restoring the removed Refresh control.
