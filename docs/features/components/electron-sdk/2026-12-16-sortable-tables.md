# Sortable Tables

**Status:** Implemented in `electron-sdk`.

**Owner boundary:** The Electron renderer owns table presentation and local sort preferences.
Producers retain semantic column types, row values, and default row ordering. The protocol,
relay, automations, and upstream data are unchanged.

## User-Visible Behavior and Scope

Every native table header is a keyboard-accessible sort button with an `aria-sort` state and
direction indicator. Repeated activation cycles ascending, descending, and producer order;
selecting another column starts ascending. A new producer frame respects the current
selection. Removing the selected column falls back to producer order.

Numbers, booleans, timestamps, natural text, and visible link labels use their declared column
types. Missing or invalid values stay last in both directions. Equal values retain producer
order. Rendering does not mutate producer rows or reorder an upstream backlog.

## Architecture and Safety

[`TableWidget.tsx`](../../../../packages/renderer-sdks/electron/src/renderer/widgets/TableWidget.tsx)
owns selection and accessible headers.
[`table-widget-utils.ts`](../../../../packages/renderer-sdks/electron/src/renderer/widgets/table-widget-utils.ts)
owns stable comparison, preference validation, and storage.
[`mrp-renderer.tsx`](../../../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)
supplies app/scene/table identity and remounts tables when that identity changes.

Preferences use `mrp.tableSort.` plus the JSON tuple `[appId, sceneId, elementId]` in the
profile's existing `localStorage`. They are not scene state, do not emit interactions, and do
not wake producers or cause source calls. Malformed or obsolete preferences are ignored with
a warning. Storage writes that fail leave sorting usable in memory and show a visible notice.
Resetting to producer order removes the override. Tables without app/scene identity still
sort in memory but do not persist.

## Configuration and Operations

No producer changes or new configuration are needed. Rebuild the Electron SDK and reload
Desktop to load the renderer. Profile isolation follows the existing consumer-local layout
model; preference synchronization across profiles or devices is not implemented.

## Validation and Deferred Work

Focused tests cover typed comparison, timezone-aware timestamp order, stable ties, missing
and invalid values, immutable inputs, the three-state cycle, storage identity and validation,
and accessible headers with unchanged safe-link handling. Browser interaction checks cover
sorting, restoration on reload, scene isolation, producer-order reset, and storage failures.

Multi-column sorting, server-side pagination/sorting, and upstream backlog mutation are
explicitly deferred. Keep this presentation-only ownership aligned with
[consumer-local dashboard layout](../../cross-component/2026-11-12-consumer-local-dashboard-layout/)
and [producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/).
