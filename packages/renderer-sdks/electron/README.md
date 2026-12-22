---
title: "@mrp/electron-sdk"
description: "Reusable Electron host lifecycle, relay consumption, and semantic MRP rendering."
---

# @mrp/electron-sdk

## Purpose

Provides a reusable desktop consumer so host apps do not reimplement MRP transport,
scene replicas, MRP scene composition, or window/tray lifecycle. Hosts supply identity,
connection, appearance, and window options to `ElectronMrpConsumerApplication`
([src/main/mrp-consumer-application.ts:42](./src/main/mrp-consumer-application.ts#L42)).
The first-party launcher lives separately in [apps/desktop](../../../apps/desktop/README.md).

## High-Level Design

```mermaid
flowchart LR
  host["Electron host app"] --> main["SDK main process"]
  relay["MRP relay"] --> main
  main --> preload["Typed preload bridge"]
  preload --> renderer["React MRP renderer and widgets"]
  renderer --> preload
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Layer                 | Responsibility                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main                  | `ElectronMrpConsumerApplication` owns IPC, window, tray, appearance, relay connection, and administrator deletion ([src/main/mrp-consumer-application.ts:83](./src/main/mrp-consumer-application.ts#L83)).          |
| Socket adapter        | `NodeWebSocketAdapter` connects using `ws` and optional bearer headers ([src/main/node-websocket-adapter.ts:5](./src/main/node-websocket-adapter.ts#L5)).                                                           |
| Preload               | Exposes a constrained `window.mrp` API through `contextBridge` ([src/preload/index.ts:28](./src/preload/index.ts#L28)).                                                                                             |
| Renderer              | `MrpRenderer` renders profile-ordered labeled scene tabs, dispatches primitives, displays status, and manages scene-local hide/layout overrides ([src/renderer/mrp-renderer.tsx](./src/renderer/mrp-renderer.tsx)). |
| Capability descriptor | `ELECTRON_CAPABILITIES` declares actual primitive and interaction support ([src/shared/capabilities.ts:4](./src/shared/capabilities.ts#L4)).                                                                        |

## Frame and Rendering Flow

```mermaid
flowchart LR
  ws["Relay WebSocket"] --> client["Reconnect and sequence tracking"]
  client --> replica["App/scene-checked SceneState"]
  replica --> cache["Cache scenes by scene ID"]
  cache --> ipc["App state over IPC"]
  ipc --> tabs["Select profile-ordered scene tab"]
  tabs --> widgets["Apply local layout and render widgets"]
  replica --> recovery["Request keyframe on apply error"]
  recovery --> ws
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

`connectRelay` keeps transport and credentials in the main process, opens one app-scoped
connection, applies frames to the matching scene replica, and forwards all scene snapshots to
the renderer
([src/main/mrp-consumer-application.ts:540](./src/main/mrp-consumer-application.ts#L540)).
The BrowserWindow uses context isolation with Node integration disabled
([src/main/mrp-consumer-application.ts:393](./src/main/mrp-consumer-application.ts#L393)).

Supported primitives are `metric`, `metric-group`, `kpi-summary`, `text`, `table`, and `chart`.
Charts currently support temporal line series with quantitative values only; optional
`highlightExtrema` marks low/high dates and values. Tables accept always-visible chart/text
`rows[].details.elements` containing ordered chart/text elements, rendered beneath their
owning row without reference lookups. The obsolete table-level detail container is rejected.
Unsupported chart kinds and unavailable/invalid series produce explicit messages rather than disappearing. See
[line charts and table row details](../../../docs/features/cross-component/2026-12-21-line-charts-and-table-details/).
Text supports plain content and explicit Markdown; `TextWidget` uses GFM with raw HTML skipped
([src/shared/capabilities.ts:8](./src/shared/capabilities.ts#L8),
[src/renderer/widgets/TextWidget.tsx:5](./src/renderer/widgets/TextWidget.tsx#L5)).
The preload bridge submits declared interaction events through the main-process relay
connection. Fragment-level Play is rendered only when the fragment declares
`mrp.automation.run`; the main process correlates `event_result`, a controller-aligned
125-second timeout, send-failure, and disconnect outcomes. While pending, the renderer shows
`Sending run request`; accepted launch briefly shows `Run accepted` and does not optimistically
replace fragment state. The navigation displays sanitized relay/controller connectivity from
the relay's app-scoped host-status endpoint while waiting for later producer-authoritative
publication.

## Hosting and Local State

The package exports its host class, option types, capabilities, and theme registry
([src/index.ts:1](./src/index.ts#L1)). The host calls `start()` after Electron readiness,
`activate()` on activation, and `stop()` before shutdown.

| Host options                  | Purpose                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `connection`                  | Relay URL, app ID, primary scene ID, ordered scene IDs, and optional consumer and administrator credentials. |
| `applicationName`, `icons`    | Host-owned identity and default icons.                                                                       |
| `window`                      | Initial size, show-on-launch, and auto-hide behavior.                                                        |
| `appearance`                  | Optional local color mode/custom icons, managed settings paths, and independent theme ID override.           |
| `layoutCustomization.enabled` | Opt into consumer-local scene card movement/resizing.                                                        |

Options are defined in [src/main/mrp-consumer-application.ts:42](./src/main/mrp-consumer-application.ts#L42).

The existing `appearance.allowIconCustomization` opt-in enables Appearance settings.
Its Light / Dark / System / High contrast selector saves an app-local color override only
after a successful write, applies to all scenes, and preserves icon preferences. Without
an override, scene color schemes remain authoritative. System follows the OS dynamically;
Restore icon defaults does not reset color mode. Load/save failures are visible.
See [consumer-local color mode](../../../docs/features/components/electron-sdk/2026-12-21-local-color-mode.md)
for persistence, IPC, isolation, and validation details.

Degraded operational warnings have a renderer-local close button. Identical copies of a
fragment warning dismiss together; unrelated warnings, errors/loading states, and report
text are preserved. Changed warnings, new fragment revisions, and recovery followed by
recurrence appear again. Nothing is written to the relay or saved preferences. See
[dismissible warning banners](../../../docs/features/components/electron-sdk/2026-12-21-dismissible-warning-banners.md).
Hidden fragments and scene placements use app-and-scene-scoped renderer `localStorage`
([src/renderer/mrp-renderer.tsx:35](./src/renderer/mrp-renderer.tsx#L35)).
The host must isolate Electron `userData` between profiles. The SDK itself does not
discover or create app profiles.

Local hide/layout changes are distinct from administrator deletion: deletion goes through
main-process HTTP with the administrator credential and expected fragment version
([src/main/mrp-consumer-application.ts:588](./src/main/mrp-consumer-application.ts#L588)).

## Development and Limitations

After building core, run from the repository root:

```bash
npm run build --workspace @mrp/electron-sdk
npm run test --workspace @mrp/electron-sdk
npm run typecheck --workspace @mrp/electron-sdk
```

Build compiles TypeScript, bundles the React renderer and preload separately, and copies
renderer HTML ([package.json:16](./package.json#L16)).
Layout tests cover defaults, reconciliation, and responsive placement
([tests/renderer/fragment-grid-layout.test.ts:42](./tests/renderer/fragment-grid-layout.test.ts#L42)).

This is not a standalone launcher or a domain-aware task manager. The historical overlay-only
personal task queue/files and general producer interactions remain unimplemented; only the
constrained fragment Play lifecycle control is currently rendered.
[Attention Scheduler](../../../docs/architecture/2026-11-23-attention-context-scheduler.md)
instead owns task state and scheduling overrides in an optional first-party module with
one deterministic presenter. The SDK renders authoritative state and captures intents,
not priorities or a second publisher. Source writeback is excluded from scheduler scope;
generic producer-authorized source actions remain a separate interaction capability.

## Related Documentation

- [SDK/host separation](../../../docs/features/cross-component/2026-11-12-renderer-sdk-and-desktop-app/)
- [Consumer-local layout](../../../docs/features/cross-component/2026-11-12-consumer-local-dashboard-layout/)
- [Producer interactions](../../../docs/features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [Personal task queue plan](../../../docs/features/cross-component/2026-11-12-personal-task-queue/)
