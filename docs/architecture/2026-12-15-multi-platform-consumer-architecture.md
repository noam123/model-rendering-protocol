---
title: "Multi-Platform Consumer Architecture"
description: "Shared MRP consumer behavior, framework renderer bindings, host adapters, and the relationship to producer-authoritative interactions."
---

# Multi-Platform Consumer Architecture

**Status:** Accepted direction; implementation is planned.

## Decision

MRP will support multiple rendering frameworks and host surfaces without creating a second
consumer protocol. All consumers use the same scene, capability, recovery, and interaction
contracts from `@mrp/core`.

No separate `@mrp/consumer-core` package is planned. `@mrp/core` already owns protocol types,
scene-state transitions, sequence recovery, and reusable transport primitives. Shared consumer
behavior that has no UI or host dependency belongs there.

Presentation logic remains separate from protocol/runtime logic:

- `@mrp/core` owns platform-neutral contracts, replica behavior, capability types, interaction
  envelopes, correlation, and transport interfaces;
- planned `@mrp/renderer-core` owns renderer-neutral presentation models, semantic widget
  mapping, layout, themes, and consumer-local presentation rules;
- framework bindings such as planned React and Angular packages render those models using
  framework-native components; and
- host adapters connect a renderer to Electron, browser HTTP/WebSocket, MCP Apps, Copilot
  canvas, or another supported container.

These are workspaces in the same repository, not independent repositories.

## Layered Model

```mermaid
flowchart TB
  protocol["@mrp/core<br/>protocol, replica, recovery, interactions"]
  presentation["@mrp/renderer-core<br/>semantic presentation and layout"]
  react["@mrp/react"]
  angular["@mrp/angular"]
  native["Future native bindings"]
  electron["Electron host adapter"]
  browser["Browser transport"]
  mcpapps["MCP Apps host adapter"]
  canvas["Copilot canvas host adapter"]

  protocol --> presentation
  presentation --> react
  presentation --> angular
  protocol --> native
  react --> electron
  react --> browser
  react --> mcpapps
  react --> canvas
  angular --> browser
```

`@mrp/renderer-core` must not duplicate scene validation, sequencing, recovery, authorization,
or interaction routing from `@mrp/core`. Framework bindings must not implement independent
protocol state machines.

## Renderer Bindings Versus Host Adapters

A renderer binding answers **how MRP semantics become platform UI**:

- React components and hooks;
- Angular components and services;
- optional Web Components for framework-neutral browser embedding; and
- future native mappings such as Flutter, SwiftUI, or Jetpack Compose.

A host adapter answers **where that renderer runs and how it reaches MRP**:

- Electron main/preload/IPC;
- browser HTTP and WebSocket;
- MCP Apps JSON-RPC over `postMessage`;
- Copilot canvas host messaging; or
- a future native transport.

Electron is currently both concerns in one package. The extraction should preserve behavior
while moving shared React presentation out of Electron-specific lifecycle code.

## MCP Apps Boundary

MCP Apps is a supported host adapter and distribution surface, not the MRP interaction
protocol and not a source of producer-supplied HTML.

MRP should provide one trusted first-party MCP App renderer. Independent automations continue
to publish validated semantic fragments; they do not supply iframe code. The MCP App renders
the same canonical MRP scene as Electron, React web, or Angular consumers.

The initial portable adapter should use app-only MCP tools to read an authorized scene and
submit interactions through the host. A later live mode may connect to the relay through
declared CSP `connectDomains` using a short-lived, read-scoped consumer credential. Direct
iframe connectivity must not expose producer or administrator credentials.

## Interaction Relationship

Multi-platform rendering and producer-authoritative interactions are related but separate
efforts:

- the interaction effort defines and implements the one authoritative path from consumer
  intent through relay ownership validation to the producer and canonical republication;
- each host adapter implements only the first hop that submits the same
  `interaction_event`; and
- every renderer waits for `event_result` and the producer's authoritative frame rather than
  treating local optimistic state as canonical.

```mermaid
flowchart LR
  ui["Any renderer binding"] --> adapter["Host adapter"]
  adapter -->|"interaction_event"| relay["MRP relay"]
  relay -->|"route by fragment ownership"| automationAdapter["Automation adapter runtime"]
  automationAdapter -->|"host strategy"| host["Automation host"]
  host --> producer["Owning producer"]
  producer --> domain["Producer-owned domain state"]
  automationAdapter -->|"event_result"| relay
  producer -->|"authoritative fragment"| relay
  relay --> adapter

  style ui fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style adapter fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style relay fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style automationAdapter fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style host fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style producer fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style domain fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

MCP Apps may carry the first hop through an app-only `tools/call`; Electron may use its preload
bridge; web clients may use WebSocket or HTTP. The relay and producer path stays identical.
The first shared lifecycle action is `mrp.automation.run`. Persistent automation changes use
typed producer-specific actions and a proposal/apply flow; no renderer sends arbitrary prompt
text. See
[Automation Adapter and Managed Configuration](./2026-12-16-automation-adapter-and-managed-configuration.md).

## Capability and Conformance Requirements

Each consumer advertises only the primitives, interactions, display features, and extensions
it actually implements. The relay must eventually reject or adapt unsupported scenes
deterministically.

Versioned conformance fixtures must cover:

- identical scene results across renderer bindings;
- sequence-gap and keyframe recovery;
- unsupported primitive and capability behavior;
- interaction event construction and correlation;
- host-adapter reconnect behavior; and
- authoritative state after accepted and rejected interactions.

Framework-specific visual tests supplement these fixtures but do not replace them.

## Delivery Sequence

1. Keep shared protocol and consumer runtime behavior in `@mrp/core`.
2. Extract browser-portable presentation behavior into `@mrp/renderer-core`.
3. Extract the current Electron React widgets into a planned `@mrp/react` binding.
4. Make `@mrp/electron-sdk` consume the shared packages and retain only Electron lifecycle and
   host integration.
5. Add browser transport and a React web reference client.
6. Add the MCP Apps adapter as the second distribution surface.
7. Add Angular components against the same renderer models and conformance fixtures.
8. Add Copilot canvas and future native bindings without changing producer publication.
9. Complete the shared producer-authoritative interaction route for all consumers.

## Related Records

- [MCP and MRP boundary](./2026-11-12-mcp-and-mrp.md)
- [Automation adapter and managed configuration](./2026-12-16-automation-adapter-and-managed-configuration.md)
- [Component map and automation flow](./2026-11-12-component-map-and-automation-flow.md)
- [Protocol specification v0.2](./2026-11-30-mrp-spec-v0.2.md)
- [Producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [Renderer SDK and Desktop app separation](../features/cross-component/2026-11-12-renderer-sdk-and-desktop-app/)
- [Road map](../planning/2026-11-12-road-map.md)
