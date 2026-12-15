---
title: "MCP and MRP Architecture Boundary"
description: "Protocol roles, package boundaries, and producer versus consumer authority."
---

# MCP and MRP Architecture Boundary

For the detailed repository/component map, setup-versus-runtime split, and a worked
Teams-summary flow through MCP, HTTP publication, relay composition, IPC, and rendering,
see [Component Map and Automation-to-Rendering Flow](./2026-11-12-component-map-and-automation-flow.md).

MRP may use MCP for producer tool discovery and invocation, but MRP is not an MCP
extension or an MCP-only service. MCP is one producer-side control-plane adapter. MRP is
the rendering, state, composition, delivery, and interaction protocol that begins after
a producer has already acquired and computed its data.

## Responsibilities

| Concern          | MCP                            | MRP                                                           |
| ---------------- | ------------------------------ | ------------------------------------------------------------- |
| Primary purpose  | Give a model tools and context | Drive persistent interactive consumer UI                      |
| Main abstraction | Tool, resource, prompt         | Scene, frame, element, view                                   |
| Typical lifetime | Request and response           | Retained and sequenced scene state                            |
| Updates          | Tool results                   | Keyframes and deltas                                          |
| Composition      | Host/model orchestration       | Producer-owned fragments in one scene                         |
| Consumer         | Model or agent host            | Electron, web, mobile, or another rendering SDK               |
| User interaction | Model invokes a tool           | Target: consumer intent returns to the authoritative producer |
| Presentation     | Primarily host-defined         | Negotiated layout and presentation intent                     |
| Recovery         | Transport-dependent            | Keyframe replay and sequence-gap recovery                     |

If MRP only exposed `mrp_upsert_scene_fragment` and returned a tool result, it would be
an ordinary MCP server. MRP is differentiated by what happens beyond that call:

- the relay retains canonical scene state independently of the producer invocation;
- independently owned fragments are composed transactionally;
- consumers advertise capabilities and render supported generic primitives natively;
- keyframes, deltas, sequence recovery, and reconnect replay form a rendering stream;
- the interaction design calls for routing intent to the owning producer and a newly
  published authoritative frame after acceptance (this roundtrip is not implemented yet).

Current relay retention persists latest canonical app snapshots across restarts. Consumers
advertise capabilities, but relay-side capability negotiation and per-consumer adaptation are
not implemented. The detailed flow document distinguishes these boundaries.

## Layered Architecture

```mermaid
flowchart LR
  subgraph producers["Producer environments"]
    model["Automation model"]
    app["Application or job"]
  end

  subgraph adapters["Producer adapters"]
    mcp["MRP MCP service"]
    sdk["MRP producer SDK"]
  end

  subgraph localControl["Local consumer control"]
    author["Authoring model"]
    localMcp["MRP app manager MCP service<br>local stdio"]
    profiles["MRP app manager<br>~/.mrp/apps"]
    author -->|"mrp_list_apps / mrp_create_app"| localMcp
    localMcp --> profiles
  end

  relay["MRP relay"]
  electron["Electron consumer SDK"]
  web["Web consumer SDK - planned"]

  model -->|"native MCP tool call"| mcp
  mcp --> sdk
  app --> sdk
  sdk -->|"authenticated MRP publication"| relay
  relay -->|"MRP scene stream"| electron
  relay -.->|"Planned MRP scene stream"| web
  electron -.->|"Planned producer interaction intent"| relay
  web -.->|"Planned interaction intent"| relay
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style producers fill:#161b22,stroke:#30363d,color:#e6edf3
  style adapters fill:#161b22,stroke:#30363d,color:#e6edf3
  style localControl fill:#161b22,stroke:#30363d,color:#e6edf3
  linkStyle default stroke:#8b949e
```

The producer SDK and MCP service contain no domain collection logic. They receive only
already-collected state, validate it, and transport it to the relay.

## Domain Interaction Ownership

MRP interaction metadata describes a generic control and transports the resulting intent.
It does not define the domain operation behind that control. The producer automation owns:

- domain action semantics and namespaced action identifiers;
- external destinations, message templates, and credentials;
- authorization, payload validation, and idempotent execution; and
- the authoritative publication that follows an accepted interaction.

For example, a PR automation may render active pull requests with a **Publish to Teams**
row action. MRP carries the selected PR ID to the owning producer. The producer—not the
consumer, relay, MCP service, or producer SDK—selects its configured channel, constructs the
review nudge, invokes Teams, reports the result, and republishes state. This preserves the
boundary that MRP makes no domain-source or domain-side-effect calls.

See [Producer-Authoritative Interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
for the accepted design and current implementation gaps.

In the historical overlay-only baseline, client-local task ordering is distinct from a domain mutation: the task
orchestrator publishes suggestions, while the app owns a separate final-order overlay and
local ideas. Local ordering neither wakes the producer nor writes ADO priority.
Source automation Markdown snapshots are consumed by the orchestrator, not by MRP services
or the renderer; the orchestrator does not read client-private state. See
[Automation Artifacts and Personal Task State](./2026-11-12-automation-artifacts-and-personal-task-state.md)
for the planned output paths, freshness contract, and authority split.

The current [Attention Scheduler direction](./2026-11-23-attention-context-scheduler.md)
supersedes that authority split for scheduled work. An optional first-party monorepo module,
outside generic core/relay, owns durable task state and personal priority/order/deferral.
One deterministic presenter publishes after commits from reports, verified hooks, or UI
intents without a model turn. MCP validation/clarification/revision/delivery receipts are
not a second publication route. Personal scheduling edits are domain mutations within the
scheduler, not ADO writes; layout remains client-local. Existing producers keep independent
reports/fragments. No model, source collector, or task database is added to generic MRP.

## Package Boundaries

The package structure is implemented except where marked planned. All current packages
are workspaces of `noam123/model-rendering-protocol`, not independent repositories:

| Package                        | Responsibility                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `@mrp/core`                    | Protocol types and validation contracts, state transitions, and transport primitives                  |
| `@mrp/app-manager`             | Versioned local consumer profile validation and atomic persistence under `~/.mrp/apps`                |
| `@mrp/app-manager-mcp-service` | Local stdio MCP facade for consumer profile list, inspect, create, and update operations              |
| `@mrp/producer-sdk`            | Typed relay publication, auth, retries, and receipts                                                  |
| `@mrp/mcp-service`             | Producer publication over stdio or Streamable HTTP                                                    |
| `@mrp/relay`                   | Scene composition, retained state, authorization, and consumer delivery                               |
| `@mrp/electron-sdk`            | Electron-native rendering and interaction capture                                                     |
| `@mrp/desktop-app`             | Generic first-party Electron container with neutral MRP identity and environment-driven configuration |
| `@mrp/renderer-core` (planned) | Renderer-neutral semantic presentation, layout, themes, and local presentation rules                  |
| `@mrp/react` (planned)         | React components and hooks over shared renderer models                                                |
| `@mrp/angular` (planned)       | Angular components and services over shared renderer models                                           |
| `@mrp/web-sdk` (planned)       | Browser transport, connection recovery, and interaction submission                                    |
| `@mrp/mcp-app` (planned)       | MCP Apps host adapter for rendering canonical MRP scenes inside compliant hosts                       |

The publication MCP service, app-manager MCP service, and relay are physically separate
processes and packages. Producer MCP transport behavior belongs in `@mrp/mcp-service`;
profile MCP transport behavior belongs in `@mrp/app-manager-mcp-service`; retained scene
state, composition, authorization, and consumer delivery belong only in `@mrp/relay`.

Local app profiles use a dedicated MCP service with a strict transport boundary.
`@mrp/app-manager-mcp-service` advertises `mrp_list_apps`, `mrp_get_app`,
`mrp_create_app`, and `mrp_update_app` over local stdio and executes them through
`@mrp/app-manager` on the user's machine. `@mrp/mcp-service` always advertises publication
only, whether it runs over stdio or Streamable HTTP. A host registers the local profile
service alongside either a local stdio or remote HTTP publication service.

Renderer SDK implementations live under `packages/renderer-sdks/`, grouped by target
platform. The Electron implementation is at `packages/renderer-sdks/electron` while its
published package identity remains `@mrp/electron-sdk`. Its browser-portable rendering
behavior is planned to move behind shared renderer models and framework bindings. Shared
protocol, scene replica, recovery, capability, and interaction behavior remains in
`@mrp/core`; no separate consumer-core repository or package is planned. Generic first-party
hosts live under `apps/`; `apps/desktop` consumes the Electron SDK and provides the out-of-box
MRP Desktop experience. See the
[multi-platform consumer architecture](./2026-12-15-multi-platform-consumer-architecture.md).

This separation does not change protocol roles. A renderer SDK may render scenes, capture
interactions, and provide platform lifecycle primitives, but it must not acquire producer or
relay authority. An official app may supply generic identity, packaging, defaults, and
configuration. Consumer-specific products, branding, data fixtures, and behavior belong in
their own repositories and consume the SDK rather than persisting in MRP.

## Native MCP Connector Flow

```mermaid
sequenceDiagram
  autonumber
  participant H as Automation host
  participant C as MRP MCP service
  participant S as Producer SDK
  participant R as MRP relay
  participant U as Consumer

  H->>C: Initialize over stdio or authenticated Streamable HTTP
  C-->>H: Advertise mrp_upsert_scene_fragment schema
  H->>C: Call tool with already-collected fragment
  C->>S: Validate and publish
  S->>R: PUT /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}
  R->>R: Validate ownership, compose, retain
  R-->>U: WS /v1/apps/{appId}/scenes/{sceneId}
  R-->>S: Delivery receipt
  S-->>C: Typed receipt
  C-->>H: Structured tool result
```

The host discovers the tool through normal MCP initialization. Workflow prompts neither
install the connector nor contain relay URLs or credentials. Each publication identifies
both `scene.appId` and `scene.sceneId`. App identity is protocol routing data, while the local
app profile remains authoring/runtime configuration.

Relay resources are keyed by `(appId, sceneId, fragmentId)`. Retained state, producer
ownership, consumer registration, receipts, inventory, deletion, replay, and interactions
MUST use the same app-and-scene boundary, including future interaction routing. Reusing a
scene ID under another app does not join the scenes. The temporary
`/tools/mrp_upsert_scene_fragment` compatibility endpoint accepts
the same schema and therefore also requires `scene.appId`.

## Fragment Lifecycle Management

Ordinary producer publication cannot determine whether a silent producer is disabled,
deleted, unreachable, or temporarily failing. Platform-specific reconciliation therefore
belongs in the automation platform integration layer. The relay now exposes generic,
metadata-only inventory and administrator-authorized deletion as a minimal management
slice; lifecycle classification and automated reconciliation remain deferred.

Consumer-local **Hide for me** is reversible and does not mutate canonical scene state.
**Remove from scene** deletes the canonical fragment after confirmation, recomposes the
scene, and broadcasts a new keyframe. See
[`2026-11-12-fragment-lifecycle-and-reconciliation.md`](./2026-11-12-fragment-lifecycle-and-reconciliation.md)
for the complete architecture and
[`../features/cross-component/2026-11-12-minimal-lifecycle-slice/`](../features/cross-component/2026-11-12-minimal-lifecycle-slice/)
for the implemented boundary.
