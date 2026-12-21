---
title: "MRP Component Map and Automation-to-Rendering Flow"
description: "Repository ownership, component responsibilities, and a worked Teams automation publication and rendering flow."
---

# MRP Component Map and Automation-to-Rendering Flow

## Overview and Repository Notation

MRP separates **acquiring and interpreting information** from **delivering and rendering
its visual state**. An automation owns source access and report generation; MRP accepts
that report's semantic representation and delivers it to a generic consumer.

There are two different clients in this document:

- **Automation client/host:** the agent environment that schedules an automation, invokes
  source tools, and acts as an MCP client.
- **Rendering client:** MRP Desktop, or another application using a renderer SDK.

All implemented MRP workspaces currently belong to **one repository,
`noam123/model-rendering-protocol`**,
not eight independent repositories. In diagrams, `mrp: <path>` means a package or app within
that repository. `External` means outside this workspace: no particular automation-host,
source-connector, or custom consumer repository is assumed.
The workspace roots are declared in [package.json:6](../../package.json#L6).

**Status:** the publication path below describes the current implementation. The controller
extension and app-profile version 2 nodes are accepted planned components backed by a
successful agent-controller-session proof, not packaged runtime claims. The Teams example is an
illustrative integration, not a claim that a specific automation has been configured.

## Component Overview

Solid arrows are calls, configuration reads, or delivered state. Dotted arrows from core
indicate shared library dependencies, not another network hop.

```mermaid
flowchart TB
  subgraph external["External client and source ownership - outside noam123/model-rendering-protocol"]
    automation["Automation host / MCP client<br>Schedule, collect, summarize, map report"]
    sources["Teams / ADO / GitHub connectors<br>Source access and source credentials"]
    author["Setup agent<br>Select app and configure additive output"]
    automation -->|"Domain tools only"| sources
  end

  subgraph control["Local profile control - noam123/model-rendering-protocol"]
    profileMcp["mrp: packages/mrp-app-manager-mcp-service<br>Local stdio profile tools"]
    manager["mrp: packages/mrp-app-manager<br>Validate and atomically persist profiles"]
    profiles["Local filesystem - not a repo<br>~/.mrp/apps/app-id/app.json<br>v1 implemented; automation v2 planned"]
    profileMcp --> manager --> profiles
  end

  subgraph publication["Publication and relay - noam123/model-rendering-protocol"]
    mcp["mrp: packages/mrp-mcp-service<br>Publication-only MCP adapter"]
    sdk["mrp: packages/mrp-producer-sdk<br>Validate, authenticate, retry HTTP publication"]
    automationAdapter["mrp: packages/mrp-automation-adapter<br>Route producer intent to automation hosts"]
    controllerExtension["mrp: packages/agent-controller-extensions/github-copilot<br>Attach implemented; WebSocket bridge planned"]
    relay["mrp: packages/mrp-relay<br>Own fragments, compose scenes, retain and broadcast"]
    mcp --> sdk -->|"HTTP PUT"| relay
    relay -->|"In-process local mode"| automationAdapter
    automationAdapter <-->|"Authenticated loopback WebSocket"| controllerExtension
  end

  copilotController["External GitHub Copilot App agent controller session<br>One per configured Copilot host connection"]
  controllerExtension <-->|"SDK JSON-RPC over stdio"| copilotController
  copilotController -->|"native run_workflow"| automation

  subgraph consumer["Rendering client - noam123/model-rendering-protocol"]
    desktop["mrp: apps/desktop<br>Resolve profile, isolate state, host Electron"]
    electron["mrp: packages/renderer-sdks/electron<br>Connect, replicate scene, bridge IPC, render widgets"]
    desktop -->|"Hosts SDK"| electron
  end

  core["mrp: packages/mrp-core<br>Protocol types, schemas, SceneState, reconnect utilities"]
  author -->|"Local stdio"| profileMcp
  author -->|"One-time automation configuration"| automation
  automation -->|"MCP publication tool"| mcp
  profiles -->|"Local profile read via app manager"| desktop
  relay -->|"App/scene WebSocket frames"| electron
  core -.-> sdk
  core -.-> relay
  core -.-> electron

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style external fill:#161b22,stroke:#30363d,color:#e6edf3
  style control fill:#161b22,stroke:#30363d,color:#e6edf3
  style publication fill:#161b22,stroke:#30363d,color:#e6edf3
  style consumer fill:#161b22,stroke:#30363d,color:#e6edf3
  linkStyle default stroke:#8b949e
```

### Package Responsibilities and Boundaries

All paths in this table are within `noam123/model-rendering-protocol`.

| Component / workspace path                                                                                                                                           | Owns                                                                                                                                                        | Does not own                                                                 | Implementation entry                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`@mrp/core`](../../packages/mrp-core/README.md), `packages/mrp-core`                                                                                                | Protocol contracts, publication schemas, scene replica rules, reconnect/sequence utilities                                                                  | Domain collection, running a relay, platform UI                              | `UpsertSceneFragmentInputSchema` ([scene-fragment-types.ts](../../packages/mrp-core/src/types/scene-fragment-types.ts)); `MrpWebSocketClient` ([ws-client.ts](../../packages/mrp-core/src/transport/ws-client.ts))                                                                                           |
| [`@mrp/producer-sdk`](../../packages/mrp-producer-sdk/README.md), `packages/mrp-producer-sdk`                                                                        | Typed publication, bearer header, timeouts, bounded retries, receipt parsing                                                                                | Source queries or MCP tool discovery                                         | `MrpProducerClient.upsertSceneFragment` ([client.ts:143](../../packages/mrp-producer-sdk/src/client.ts#L143))                                                                                                                                                                                                |
| [`@mrp/automation-adapter`](../../packages/mrp-automation-adapter/README.md), `packages/mrp-automation-adapter`                                                      | Producer bindings, action allow-lists, event deduplication, host strategy selection, saved automation lifecycle routing                                     | Scene ownership, consumer transport, producer domain APIs                    | `AutomationAdapter` ([automation-adapter.ts](../../packages/mrp-automation-adapter/src/automation-adapter.ts)); `GitHubCopilotAutomationStrategy` ([github-copilot-automation-strategy.ts](../../packages/mrp-automation-adapter/src/automation-hosts/github-copilot/github-copilot-automation-strategy.ts)) |
| [`@mrp/github-copilot-agent-controller`](../../packages/agent-controller-extensions/github-copilot/README.md), `packages/agent-controller-extensions/github-copilot` | Request-driven Copilot activation, agent-controller-session identity verification, authenticated adapter WebSocket commands, and restricted workflow launch | Automation prompts, domain collection, publication, relay scene authority    | Generated `dist/extension.json` and bundled `dist/extension.mjs`; attach handler in `src/github-copilot-agent-controller-attach-handler.mjs`                                                                                                                                                                 |
| [`@mrp/mcp-service`](../../packages/mrp-mcp-service/README.md), `packages/mrp-mcp-service`                                                                           | Advertise `mrp_upsert_scene_fragment` over stdio or Streamable HTTP; delegate to producer SDK                                                               | Profile management, source access, scene retention                           | `createMrpMcpService`, `registerPublicationTool` ([server.ts:33](../../packages/mrp-mcp-service/src/server.ts#L33), [server.ts:123](../../packages/mrp-mcp-service/src/server.ts#L123))                                                                                                                      |
| [`@mrp/relay`](../../packages/mrp-relay/README.md), `packages/mrp-relay`                                                                                             | Resource authorization, fragment ownership, scene composition, current in-memory keyframe, consumer registration and delivery                               | Scheduling, summarization, source credentials, durable history               | `startMrpRelayServer` ([server.ts:75](../../packages/mrp-relay/src/server.ts#L75)); `CompositeSceneManager` ([composite-scene-manager.ts:143](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L143))                                                                                           |
| [`@mrp/app-manager`](../../packages/mrp-app-manager/README.md), `packages/mrp-app-manager`                                                                           | Local app manifests and managed state/appearance directories; planned v2 controller and binding configuration                                               | Relay canonical state or automation outputs                                  | `AppProfileManager.resolveAppProfile` ([app-profile-manager.ts:150](../../packages/mrp-app-manager/src/app-profile-manager.ts#L150))                                                                                                                                                                         |
| [`@mrp/app-manager-mcp-service`](../../packages/mrp-app-manager-mcp-service/README.md), `packages/mrp-app-manager-mcp-service`                                       | Local stdio app CRUD plus `mrp_upsert_automation_host` and `mrp_upsert_automation_binding`                                                                  | Remote profile HTTP API, host provisioning/repair, or publication            | `registerAppManagerTools` ([server-utils.ts](../../packages/mrp-app-manager-mcp-service/src/server-utils.ts))                                                                                                                                                                                                |
| [`@mrp/electron-sdk`](../../packages/renderer-sdks/electron/README.md), `packages/renderer-sdks/electron`                                                            | Main-process connection and replica, preload bridge, React widgets, local display preferences                                                               | Source queries, task-priority reasoning, producer-authoritative domain edits | `connectRelay` ([mrp-consumer-application.ts](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts)); `MrpRenderer` ([mrp-renderer.tsx](../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx))                                                                          |
| [`@mrp/desktop-app`](../../apps/desktop/README.md), `apps/desktop`                                                                                                   | Generic app identity, profile resolution, Electron state isolation, assets and SDK lifecycle                                                                | Reimplementing renderer/transport or source-specific products                | Desktop bootstrap ([main.ts](../../apps/desktop/src/main.ts)); `resolveDesktopLaunchConfiguration` ([profile-launch-utils.ts](../../apps/desktop/src/profile-launch-utils.ts))                                                                                                                               |

These are not all separate processes. Core, producer SDK, and automation adapter are
libraries; the local relay imports the automation adapter in-process. App manager is a
library used by the local profile service and Desktop. The planned Copilot controller
extension is a Copilot-launched Node.js child process, one active instance per app controller
session. The publication MCP service and relay are separate runnable services. Desktop hosts
the Electron SDK across its main, preload, and renderer contexts. A non-MCP producer can call
the producer SDK directly, bypassing only the MCP adapter, not relay validation.

## Setup Plane Versus Per-Run Data Plane

Profile authoring is a setup operation, **not an extra hop on every publication**.

| Stage                                      | Owner / repository                                                                                                                     | Output                                                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Select or create the destination app       | External setup agent using `mrp: packages/mrp-app-manager-mcp-service` and `packages/mrp-app-manager`                                  | Local `app.json`, app ID, primary scene ID, window/appearance defaults                                                                        |
| Provision app automation control           | External setup agent, app manager, host-specific strategy setup, and planned GitHub Copilot agent controller extension when applicable | `app.json` v2 host connections, host-specific credentials, app-scoped bindings, and Copilot extension pairing only for Copilot hosts          |
| Configure the automation's additive output | External automation host, guided by `mrp: .github/skills/connect-automation-to-mrp`                                                    | Stable app/scene/fragment/producer IDs and agreed scene shell in the automation configuration; existing prompt behavior and outputs preserved |
| Register publication transport             | External automation host and `mrp: packages/mrp-mcp-service`                                                                           | Discoverable publication tool; relay URL and secrets in connector configuration, not the report or prompt                                     |
| Launch the rendering client                | `mrp: apps/desktop` using app manager and Electron SDK                                                                                 | App-specific Electron `userData`, credentials injected at launch, one connection for the profile's ordered scenes                             |

The integration skill is an authoring guide, not invoked by an automation run or loaded by
the relay/renderer. See the [integration guide](../setup/2026-11-12-automation-integration-guide.md#who-uses-the-integration-skill).
For lifecycle interactions, the same setup flow selects a host-specific strategy and persists
the app's host connections and bindings in `app.json` version 2. GitHub Copilot App setup
installs or verifies its request-driven extension and creates or repairs one controller
session per configured Copilot host connection. Claude, Codex, and other hosts require their
own strategies and may use direct lifecycle APIs instead of an extension or controller
session. One MRP app may bind producers from multiple configured hosts.
The local profile service is stdio-only
([server.ts:29](../../packages/mrp-app-manager-mcp-service/src/server.ts#L29));
Desktop resolves the profile before constructing the SDK
([main.ts:14](../../apps/desktop/src/main.ts#L14)).

## Worked Flow: Teams Channel Summary to a Scrollable Report

Assume the setup has selected app `personal-dashboard`, scene `scene.personal-dashboard`,
and fragment `teams-deep-work`, owned by producer `automation.deep-work`.
These are **example IDs**, not discovered app or automation settings.
The producer reuses the scene's agreed overview/layout configuration on every run.

The automation first produces its normal report from Teams data. It then maps the same
in-memory result into a compact overview element plus a Markdown detail element. On the
next run, it replaces the same fragment's elements: scrolling is through the **latest
report**, not an accumulated timeline of earlier runs.

```mermaid
flowchart TB
  subgraph producer["1-4: External automation client / host repository"]
    trigger["1. Scheduled automation starts"]
    collect["2. Invoke existing Teams connector<br>Read the configured channel and time window"]
    report["3. Summarize and produce existing outputs<br>No extra source scan just for MRP"]
    map["4. Map same result to semantic elements<br>Stable app, scene, fragment, producer IDs"]
    trigger --> collect --> report --> map
  end

  subgraph ingress["5-6: noam123/model-rendering-protocol producer boundary"]
    tool["5. mrp: packages/mrp-mcp-service<br>Validate tool arguments; publication only"]
    publish["6. mrp: packages/mrp-producer-sdk<br>HTTP PUT with credentials and bounded retries"]
    tool --> publish
  end

  subgraph server["7-8: noam123/model-rendering-protocol relay"]
    validate["7. mrp: packages/mrp-relay/src/server.ts<br>Authorize; validate schema and URL/body IDs"]
    compose["8. mrp: packages/mrp-relay/src/relay<br>Check owner; replace fragment; compose full keyframe"]
    retained["Persist latest canonical app snapshot<br>Rebuild keyframes for reconnect"]
    validate --> compose --> retained
  end

  subgraph client["9-11: noam123/model-rendering-protocol rendering client"]
    host["mrp: apps/desktop<br>Already launched from local app profile"]
    receive["9. mrp: packages/renderer-sdks/electron/src/main<br>Receive WebSocket frame; apply core SceneState"]
    bridge["10. mrp: packages/renderer-sdks/electron/src/preload<br>Expose state updates through typed IPC bridge"]
    render["11. mrp: packages/renderer-sdks/electron/src/renderer<br>Select view; render overview or latest Markdown report"]
    host -->|"Hosts connection and UI"| receive
    receive --> bridge --> render
  end

  map -->|"Native MCP tool call"| tool
  publish -->|"PUT app/scene/fragment resource"| validate
  compose -->|"Broadcast keyframe to matching app/scene sockets"| receive
  compose --> receipt["Receipt returns through SDK and MCP<br>App, scene, fragment, sequence, delivered count"]
  retained -.->|"Replay on subsequent connection"| receive
  shared["mrp: packages/mrp-core<br>Shared schemas, frame types, SceneState, reconnect"]
  shared -.-> publish
  shared -.-> receive

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style producer fill:#161b22,stroke:#30363d,color:#e6edf3
  style ingress fill:#161b22,stroke:#30363d,color:#e6edf3
  style server fill:#161b22,stroke:#30363d,color:#e6edf3
  style client fill:#161b22,stroke:#30363d,color:#e6edf3
  linkStyle default stroke:#8b949e
```

### What Crosses Each Boundary

| Step                    | Contract and transformation                                                                                                                                                                               | Source                                                                                                                                                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-4: Collect and map    | External automation owns time window, Teams credentials, summary wording, links, and normal report delivery. MRP receives already-computed state, not instructions to query Teams.                        | [Additive integration contract](../setup/2026-11-12-automation-integration-guide.md#responsibility-flow)                                                                                                                                                   |
| 5: MCP call             | `mrp_upsert_scene_fragment` takes `scene` configuration and a producer-owned `fragment`; returns a structured receipt or explicit tool error.                                                             | `registerPublicationTool` ([server.ts:123](../../packages/mrp-mcp-service/src/server.ts#L123))                                                                                                                                                             |
| 6: HTTP publication     | SDK validates the shared schema, adds the configured bearer credential, and sends `PUT /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}`.                                                         | `MrpProducerClient.publish` ([client.ts:172](../../packages/mrp-producer-sdk/src/client.ts#L172))                                                                                                                                                          |
| 7: Ingress              | Relay checks authorization when configured, validates the payload, and rejects mismatched path/body IDs.                                                                                                  | `startMrpRelayServer` ([server.ts:191](../../packages/mrp-relay/src/server.ts#L191))                                                                                                                                                                       |
| 8: Composition          | The same fragment ID retains its owner; supplied elements replace its current elements. Other fragments remain. Composition checks element uniqueness and produces a scene-local sequenced full keyframe. | `upsertFragment`, `createFrame` ([composite-scene-manager.ts:153](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L153), [composite-scene-manager.ts:287](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L287))               |
| 9: Delivery and replica | One app connection receives only its subscribed scenes. SDK main process applies each frame to the matching `SceneState`; the renderer does not connect to domain sources.                                | `ConsumerRegistry.broadcast` ([consumer-registry.ts:30](../../packages/mrp-relay/src/relay/consumer-registry.ts#L30)); `connectRelay` ([mrp-consumer-application.ts:540](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts#L540)) |
| 10: IPC                 | Main emits `IPC_LIVE_STATE_UPDATE`; preload exposes initial state and subscriptions as `window.mrp`.                                                                                                      | [mrp-consumer-application.ts:570](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts#L570), [preload/index.ts:28](../../packages/renderer-sdks/electron/src/preload/index.ts#L28)                                                  |
| 11: Rendering           | `MrpRenderer` selects the active profile-ordered scene tab and renders native widgets. An explicit `text/markdown` text element uses GFM rendering with raw HTML skipped.                                 | `MrpRenderer` ([mrp-renderer.tsx](../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)); `TextWidget` ([TextWidget.tsx:5](../../packages/renderer-sdks/electron/src/renderer/widgets/TextWidget.tsx#L5))                                   |

Element IDs must be unique across the composed scene. If the app needs both an overview and a
detailed report, publish them as independent labeled scenes and place them in the app profile's
ordered `sceneIds`. This example needs neither a dedicated Feed primitive nor historical post
storage.

The consumer currently advertises `metric`, `metric-group`, `kpi-summary`, `text`, and
`table`. Producers should choose supported representations during setup rather than assume
every core primitive has a renderer. The Electron client sends capabilities on connection,
but the current relay WebSocket handler does **not** implement per-consumer capability
negotiation or frame adaptation
([capabilities.ts:4](../../packages/renderer-sdks/electron/src/shared/capabilities.ts#L4),
[mrp-consumer-application.ts:557](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts#L557),
[server.ts:250](../../packages/mrp-relay/src/server.ts#L250)).

## State, Authority, and Failure Semantics

| Concern                    | Current behavior and owner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routing identity           | Relay resources use `(appId, sceneId, fragmentId)`; consumer registration uses `(appId, sceneId)`. A scene ID reused under another app does not join the scenes ([server.ts:191](../../packages/mrp-relay/src/server.ts#L191), [consumer-registry.ts:4](../../packages/mrp-relay/src/relay/consumer-registry.ts#L4)).                                                                                                                                                                                                                                                                                                                                                 |
| Fragment ownership         | A different `producerId` cannot replace an existing fragment. This is a consistency check, not credential-to-producer identity authorization; current relay credentials are shared key sets ([composite-scene-manager.ts:153](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L153), [server.ts:75](../../packages/mrp-relay/src/server.ts#L75)).                                                                                                                                                                                                                                                                                                       |
| Publication failure        | SDK uses bounded retries for retryable failures; the MCP adapter returns an explicit `isError` result. Automation-level handling should preserve existing destinations and surface the failed additive output ([client.ts:143](../../packages/mrp-producer-sdk/src/client.ts#L143), [server.ts:140](../../packages/mrp-mcp-service/src/server.ts#L140)).                                                                                                                                                                                                                                                                                                              |
| Source failure             | Producer can publish status without elements to preserve last-known content and freshness. MRP cannot infer source health from producer silence ([composite-scene-manager.ts:165](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L165)); see [lifecycle design](./2026-11-12-fragment-lifecycle-and-reconciliation.md).                                                                                                                                                                                                                                                                                                                                |
| Consumer offline           | Publication can return `delivered: 0` while retaining the latest scene. On connection the relay replays its current keyframe. The count measures socket sends, not rendering or user acknowledgement ([consumer-registry.ts:30](../../packages/mrp-relay/src/relay/consumer-registry.ts#L30), [server.ts:286](../../packages/mrp-relay/src/server.ts#L286)).                                                                                                                                                                                                                                                                                                          |
| Sequence gap / apply error | Core suppresses a gapped delta and requests a keyframe; SDK also requests recovery after an apply failure. The fragment-publication path currently emits full keyframes, although consumers also handle deltas ([ws-client.ts:130](../../packages/mrp-core/src/transport/ws-client.ts#L130), [mrp-consumer-application.ts:540](../../packages/renderer-sdks/electron/src/main/mrp-consumer-application.ts#L540)).                                                                                                                                                                                                                                                     |
| Relay restart              | The packaged relay restores the latest canonical app, scene, and fragment state from per-app snapshots before listening. It reconstructs fresh transport keyframes rather than persisting frame history or sequence numbers ([composite-scene-manager.ts:247](../../packages/mrp-relay/src/relay/composite-scene-manager.ts#L247), [json-snapshot-relay-state-store.ts:94](../../packages/mrp-relay/src/storage/json-snapshot-relay-state-store.ts#L94)).                                                                                                                                                                                                             |
| App-private state          | App manager resolves `app.json`, `appearance/`, and `state/`; Desktop isolates Electron data at `state/electron`. Local display choices do not rewrite the producer's report ([app-profile-manager.ts](../../packages/mrp-app-manager/src/app-profile-manager.ts), [profile-launch-utils.ts](../../apps/desktop/src/profile-launch-utils.ts)).                                                                                                                                                                                                                                                                                                                        |
| Credentials                | Source credentials stay outside MRP. `@mrp/credential-store` resolves local `os-credential://` references through macOS Keychain, Windows Credential Manager, or Linux Secret Service. GitHub Copilot attach uses this resolver; Desktop relay launch still injects consumer/admin credentials from the environment ([profile-launch-utils.ts](../../apps/desktop/src/profile-launch-utils.ts)). Local agent-controller pairing and outbound cloud relay authentication are separate trust boundaries. Cloud strategies should prefer workload identity or mTLS; see [publication configuration](../../packages/mrp-mcp-service/README.md#configuration-and-running). |

## Planned Extensions, Not Current Runtime Hops

| Extension                                      | Architecture boundary                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web/mobile or product-specific clients         | Future consumers use the same scene and interaction contracts from `@mrp/core`. Planned renderer bindings and host adapters separate React, Angular, Electron, browser, MCP Apps, Copilot canvas, and later native targets without changing producer publication. See [multi-platform consumer architecture](./2026-12-15-multi-platform-consumer-architecture.md).                                                                  |
| Database-backed relay storage                  | The implemented `RelayStateStore` boundary currently has JSON snapshot and in-memory adapters. SQLite or hosted adapters can replace JSON without changing publication or consumer contracts. See [durable relay storage](../features/components/mrp-relay/2026-11-12-durable-relay-storage.md).                                                                                                                                     |
| Producer-authoritative actions                 | Implemented Play path: consumer intent -> relay validation -> `@mrp/automation-adapter` -> injected host client -> authoritative republication. Packaged host binding/client configuration and managed persistent changes remain deferred. See [interaction design](../features/cross-component/2026-11-12-producer-authoritative-interactions/) and [adapter design](./2026-12-16-automation-adapter-and-managed-configuration.md). |
| Historical task-orchestrator artifact exchange | Overlay-only baseline: source automations replace `$MRP_HOME/automations/outputs/<automation-id>/latest.md`; an orchestrator reads these and publishes suggestions. These files are not input to current generic MRP services or renderer.                                                                                                                                                                                           |
| Historical personal overlay                    | The separate overlay-only baseline places order/ideas under `$MRP_HOME/apps/<app-id>/state/widgets/<scene-id>/<fragment-id>/state.json`. This is not implemented or the current scheduler store.                                                                                                                                                                                                                                     |
| Attention Scheduler                            | Optional first-party monorepo module outside core/relay; reporting agents supply semantic context, fast hooks supply verified lifecycle facts, model-free rules persist state/overrides, and one deterministic presenter publishes the scheduler fragment. No caller-model-forwarded scheduler UI.                                                                                                                                   |

The historical rows retain the [artifact/overlay baseline](./2026-11-12-automation-artifacts-and-personal-task-state.md),
not the current scheduler authority split. See the
[Attention Scheduler design](./2026-11-23-attention-context-scheduler.md) and
[application roadmap](../planning/2026-11-26-attention-scheduler-roadmap.md).
None of these task pipelines is implemented; local presentation preferences stay separate.

## References and Navigation

- [MCP and MRP architecture boundary](./2026-11-12-mcp-and-mrp.md): protocol roles and domain authority.
- [Automation adapter and managed configuration](./2026-12-16-automation-adapter-and-managed-configuration.md): Play actions, host strategies, managed prompt configuration, and approval.
- [Protocol specification v0.2](./2026-11-30-mrp-spec-v0.2.md): implemented message contracts and transport behavior.
- [Automation integration guide](../setup/2026-11-12-automation-integration-guide.md): connector setup and preservation-safe integration.
- [Local quick start](../setup/2026-11-12-quick-start.md): run the publication, relay, and Desktop processes.
- [Local automation MCP flow](../features/cross-component/2026-11-12-local-automation-mcp-flow/): implementation ownership and validation coverage.
- [Workspace READMEs](../../README.md#workspace-components): component-specific design and development commands.
