---
title: "@mrp/core"
description: "Shared MRP contracts, validation, scene state, and transport utilities."
---

# @mrp/core

## Purpose

The shared protocol foundation keeps producers, relays, and consumers consistent without
embedding source-system logic or UI. It is a library, not a standalone service. Its public
exports include types, fragment validation, scene-state transitions, a reconnecting WebSocket
client, and HMAC utilities ([src/index.ts:1](./src/index.ts#L1)).

## High-Level Design

```mermaid
flowchart LR
  core["Core contracts and utilities"] --> producer["Producer SDK"]
  core --> relay["Relay"]
  core --> consumer["Consumer SDK"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Area                | Responsibility and entry point                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fragment validation | `UpsertSceneFragmentInputSchema` validates app/scene identity, scene shell, elements, freshness, and status ([src/types/scene-fragment-types.ts](./src/types/scene-fragment-types.ts)).                                                                          |
| Scene replica       | `SceneState` applies keyframes and deltas while checking app, scene, keyframe baseline, and sequence invariants ([src/state/scene-state.ts:21](./src/state/scene-state.ts#L21)).                                                                                 |
| Delta operations    | `applyDeltaOps` returns a new element map and supports create, update, delete, append, and clear; updates cannot change IDs or types ([src/state/delta-apply-utils.ts](./src/state/delta-apply-utils.ts)).                                                       |
| Transport helper    | `MrpWebSocketClient` uses an injected socket factory, reconnects with bounded exponential delay, tracks each scene independently, and requests scene-specific keyframes after sequence gaps ([src/transport/ws-client.ts:29](./src/transport/ws-client.ts#L29)). |
| Signing             | `signHmac` and `verifyHmac` use canonical JSON and HMAC-SHA256 with constant-time signature comparison ([src/crypto/hmac-utils.ts](./src/crypto/hmac-utils.ts)).                                                                                                 |

## Data Flow

The transport suppresses a gapped delta and requests recovery rather than forwarding an
unusable update. `SceneState` independently enforces replica invariants; applications decide
what to render or broadcast after applying a frame.
([src/transport/ws-client.ts:144](./src/transport/ws-client.ts#L144),
[src/state/scene-state.ts:49](./src/state/scene-state.ts#L49))

```mermaid
flowchart LR
  socket["Injected WebSocket"] --> sequence["Track frame sequence"]
  sequence --> state["Apply keyframe or delta"]
  sequence --> recovery["Request keyframe on gap"]
  recovery --> socket
  state --> snapshot["Scene snapshot for caller"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

## Boundaries and Current Scope

Core supplies reusable transport behavior; the host still creates sockets, credentials, and
application lifecycles. HMAC helpers do not automatically sign or authenticate every frame.
There is no domain collection, automation execution, rendering, or durable storage in this
package's public surface ([src/index.ts:1](./src/index.ts#L1)).

Protocol support is not the same as consumer implementation: consult the consumer's advertised
capabilities before publishing a primitive or interaction. See the
[protocol specification v0.2](../../docs/architecture/2026-11-30-mrp-spec-v0.2.md) and
[producer-authoritative interaction design](../../docs/features/cross-component/2026-11-12-producer-authoritative-interactions/).

## Development

From the repository root, after dependency installation:

```bash
npm run build --workspace @mrp/core
npm run test --workspace @mrp/core
npm run typecheck --workspace @mrp/core
```

Scripts are defined in [package.json:18](./package.json#L18). Existing tests cover scene
state, schema validation, and WebSocket gap/reconnect behavior, including
[tests/transport/ws-client.test.ts:60](./tests/transport/ws-client.test.ts#L60).

## Related Documentation

- [Monorepo and package map](../../README.md)
- [Architecture boundary](../../docs/architecture/2026-11-12-mcp-and-mrp.md)
- [Fragment lifecycle design](../../docs/architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md)
