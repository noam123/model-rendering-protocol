---
title: "@mrp/relay"
description: "App-scoped scene composition, durable retained state, and consumer delivery."
---

# @mrp/relay

## Purpose

Keeps independent producers from overwriting one another and lets consumers reconnect to
the latest scene. The relay accepts already-computed visual state over HTTP, composes
producer-owned fragments, and broadcasts MRP frames over app-scoped WebSockets
([src/server.ts](./src/server.ts),
[src/tools/relay-tool-handler-utils.ts](./src/tools/relay-tool-handler-utils.ts)).
It does not collect domain data or run automation reasoning.

## High-Level Design

```mermaid
flowchart LR
  producer["Producer SDK / MCP adapter"] --> http["Relay HTTP ingress"]
  http --> compose["Composite scene manager"]
  compose --> store["RelayStateStore"]
  store --> snapshot["Atomic app snapshot"]
  compose --> latest["Latest live keyframe"]
  compose --> registry["App-scoped consumer registry"]
  latest --> reconnect["Reconnect replay"]
  registry --> clients["WebSocket consumers"]
  reconnect --> clients
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Component                 | Responsibility                                                                                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createMrpServerRuntime`  | Wires sessions, consumers, composites, handlers, and setup helpers ([src/runtime.ts:11](./src/runtime.ts#L11)).                                                                                                                               |
| `CompositeSceneManager`   | Enforces fragment ownership, a stable shared scene shell, unique element IDs, and transactional composition ([src/relay/composite-scene-manager.ts:143](./src/relay/composite-scene-manager.ts#L143)).                                        |
| `RelayStateStore`         | Storage DAL implemented by explicit in-memory and atomic JSON adapters ([src/types/relay-state-types.ts](./src/types/relay-state-types.ts)).                                                                                                  |
| `ConsumerRegistry`        | Registers app consumers with subscribed scene sets and broadcasts only matching frames ([src/relay/consumer-registry.ts:4](./src/relay/consumer-registry.ts#L4)).                                                                             |
| `createRelayToolHandlers` | Builds runtime-bound handlers that validate tool input, coordinate session/composite operations, broadcast results, and return sequence/delivery metadata ([src/tools/relay-tool-handler-utils.ts](./src/tools/relay-tool-handler-utils.ts)). |
| `startMrpRelayServer`     | HTTP routes, credentials, WebSocket upgrade, and keyframe replay ([src/server.ts:73](./src/server.ts#L73)).                                                                                                                                   |

## Public Routes and Data Flow

| Route                                                             | Behavior                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /health`                                                     | Health response.                                                                        |
| `PUT /v1/apps/<appId>/scenes/<sceneId>/fragments/<fragmentId>`    | Validated publication; URL IDs must match the body.                                     |
| `WS /v1/apps/<appId>?sceneId=<scene-a>&sceneId=<scene-b>`         | Ordered multi-scene subscription, initial replay, and scene-specific keyframe requests. |
| `GET /v1/apps/<appId>/fragments`                                  | Administrator-only inventory; optional `sceneId` query.                                 |
| `DELETE /v1/apps/<appId>/scenes/<sceneId>/fragments/<fragmentId>` | Administrator-only deletion; optional `If-Match` version check.                         |
| `POST /tools/<handler>`                                           | Legacy JSON handler ingress, not an MCP server transport.                               |

Routes and authorization are implemented in [src/server.ts:91](./src/server.ts#L91).
Publication composes each fragment directly into its independent labeled scene. Status-only
updates retain last-known elements, and a later successful data update clears the failure
([src/relay/composite-scene-manager.ts:165](./src/relay/composite-scene-manager.ts#L165),
[src/relay/composite-scene-manager.ts:287](./src/relay/composite-scene-manager.ts#L287)).

```mermaid
flowchart LR
  put["Validate and authorize PUT"] --> ownership["Check ownership and scene shell"]
  ownership --> compose["Build candidate scene"]
  compose --> commit["fsync and atomically commit app snapshot"]
  commit --> live["Install live state"]
  live --> fanout["Broadcast to subscribed app consumers"]
  fanout --> receipt["Return sequence and delivered count"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

The delivered count reports sends to currently connected sockets, not proof that a user saw
the content ([src/relay/consumer-registry.ts:30](./src/relay/consumer-registry.ts#L30)).

## Configuration and Running

CLI settings are read in [src/main.ts:3](./src/main.ts#L3):

| Environment              | Default / purpose                                                               |
| ------------------------ | ------------------------------------------------------------------------------- |
| `MRP_RELAY_HOST`         | `127.0.0.1`                                                                     |
| `MRP_RELAY_PORT`         | `47821`                                                                         |
| `MRP_RELAY_STORAGE_MODE` | `durable`; set `ephemeral` only for disposable runs.                            |
| `MRP_HOME`               | `~/.mrp`; durable snapshots use `relay/apps/<app-id>/snapshot.json`.            |
| `MRP_API_KEYS`           | Optional comma-separated consumer and legacy compatibility keys.                |
| `MRP_PRODUCER_API_KEYS`  | Optional JSON object mapping each producer ID to one key or a key array.        |
| `MRP_ADMIN_API_KEYS`     | Separate comma-separated administrator keys; empty disables inventory/deletion. |

After building core and the relay, start from the repository root:

```bash
node packages/mrp-relay/dist/main.js
```

The workspace `npm start` script instead reads a package-local `.env`; use
[.env.example](./.env.example) as its configuration template
([package.json:19](./package.json#L19)).
No-auth operation is for local development. Do not expose it remotely without authentication
and HTTPS/WSS termination. When `MRP_PRODUCER_API_KEYS` is configured, native fragment
publication and `mrp_upsert_scene_fragment` require a key explicitly assigned to the payload's
`producerId`; a broad `MRP_API_KEYS` credential cannot bypass that binding. Tenant isolation,
short-lived credentials, and consumer scoping remain future hardening.

## Development and Limitations

```bash
npm run build --workspace @mrp/relay
npm run test --workspace @mrp/relay
npm run typecheck --workspace @mrp/relay
```

Tests cover publication, producer-identity credential binding, app isolation, one-socket
multi-scene delivery, WebSocket authentication, administrator separation, atomic failure,
restart recovery, Play interaction routing, adapter rejection, correlated results, and later
authoritative publication
([tests/server.auth.test.ts:117](./tests/server.auth.test.ts#L117),
[tests/server.interaction.test.ts](./tests/server.interaction.test.ts)).

The packaged CLI persists latest canonical state by default. Programmatic runtimes require an
explicit store, preventing accidental fallback to ephemeral state. Corrupt durable state fails startup explicitly.
WebSocket handling tracks independent scene sequences and supports scene-specific keyframe
recovery. Fragment-level `mrp.automation.run` routing is implemented for injected adapter
bindings and strategies. The packaged CLI discovers every valid app-profile version 2,
resolves each configured pairing credential, starts one production Copilot controller server
per host on a stable app-and-host path under the relay listener, and composes app-scoped
bindings and host-instance strategies. An attached controller reconnects after relay restart
without another session turn. Startup failures are isolated per app; successful runtimes
remain available and core relay service still starts.
`GET /v1/apps/<appId>/automation-hosts` exposes only sanitized host ID, bounded connection
state, and optional authentication time for authenticated app consumers.
The emitted bootstrap summary contains only non-secret attachment values.
The [2026-12-21 live acceptance](../../docs/setup/2026-12-21-github-copilot-play-acceptance.md)
verified this packaged path through real extension activation, saved-automation launch, and
later authoritative publication.

## Related Documentation

- [Durable relay storage](../../docs/features/components/mrp-relay/2026-11-12-durable-relay-storage.md)
- [Scoped producer credentials](../../docs/features/components/mrp-relay/2026-12-09-scoped-producer-credentials.md)
- [Producer-authoritative interactions](../../docs/features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [Local automation flow](../../docs/features/cross-component/2026-11-12-local-automation-mcp-flow/)
- [Simplified multi-scene protocol](../../docs/features/cross-component/2026-11-30-simplified-multi-scene-protocol/)
- [Architecture boundary](../../docs/architecture/2026-11-12-mcp-and-mrp.md)
