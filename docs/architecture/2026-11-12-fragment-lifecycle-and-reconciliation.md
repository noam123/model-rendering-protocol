---
title: "Fragment Lifecycle and Reconciliation"
description: "Design for hiding, restoring, reconciling, and administratively deleting retained MRP fragments."
---

# Fragment Lifecycle and Reconciliation

## Overview

MRP intentionally retains the last valid fragment when a producer stops publishing. This
supports stale-data recovery, but silence alone cannot distinguish a disabled automation,
a deleted automation, a temporary outage, or a disconnected runner. The current relay
stores fragments in a scene-owned map and only exposes an upsert operation
(`packages/mrp-relay/src/relay/composite-scene-manager.ts:25-29`,
`packages/mrp-relay/src/relay/composite-scene-manager.ts:146-194`). Consequently, deleting
an automation outside MRP leaves its last fragment in the composed scene.

Lifecycle management requires a management plane separate from ordinary publication:

- **Hide** is a reversible, consumer-local preference.
- **Lifecycle classification** records whether a retained fragment is active, disabled, or
  orphaned.
- **Remove from scene** is an administrator-authorized canonical deletion affecting every
  consumer.
- **Reconciliation** compares an automation platform's desired state with relay-retained
  fragment state.

The [minimal lifecycle slice](../features/cross-component/2026-11-12-minimal-lifecycle-slice/)
implements and has locally validated consumer-safe fragment descriptors, metadata inventory,
version-checked deletion, and Electron hide/restore/remove behavior. Lifecycle classification,
explicit platform ownership, automated reconciliation, the
[grace policy](../features/cross-component/2026-11-12-grace-policy/), and
[durable relay storage](../features/components/mrp-relay/2026-11-12-durable-relay-storage.md)
remain planned rather than implemented.

## Architecture

The automation platform owns reconciliation because it is the source of truth for
automation existence and enabled state. The relay remains platform-neutral and exposes
only generic inventory and lifecycle operations.

```mermaid
%%{init: {"theme":"dark","themeVariables":{"primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#161b22"}}}%%
flowchart LR
  subgraph agency["Automation platform control plane"]
    registry["Automation registry"]
    reconciler["Agency-MRP reconciler"]
  end

  subgraph mrp["MRP management and rendering plane"]
    admin["MRP administrative API"]
    relay["MRP relay"]
    electron["Electron consumer"]
  end

  registry -->|"desired producer state"| reconciler
  reconciler -->|"inventory and lifecycle updates"| admin
  admin --> relay
  relay -->|"canonical keyframes"| electron
  electron -->|"local hide preferences"| electron

  style registry fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style reconciler fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style admin fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style relay fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style electron fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style agency fill:#161b22,stroke:#30363d,color:#e6edf3
  style mrp fill:#161b22,stroke:#30363d,color:#e6edf3
```

The relay runtime already centralizes the composite manager, consumer registry, and tool
handlers, making it the correct implementation boundary for inventory, lifecycle mutation,
recomposition, and broadcast (`packages/mrp-relay/src/runtime.ts:11-17`,
`packages/mrp-relay/src/types/runtime-types.ts:7-13`). Platform-specific automation discovery
must not be added to that runtime.

## Responsibility Boundaries

| Component              | Responsibility                                                            | Must not do                                              |
| ---------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| Automation platform    | Report configured automations and their explicit MRP ownership metadata   | Mutate relay storage directly                            |
| Platform reconciler    | Compare desired and retained state; classify fragments                    | Infer ownership from display names or delete immediately |
| MRP administrative API | Return metadata inventory; authorize lifecycle changes and deletion       | Query Agency or another domain platform                  |
| MRP relay              | Retain fragments, apply lifecycle changes, recompose, and broadcast       | Decide that producer silence means deletion              |
| Electron consumer      | Hide/show fragments locally and request confirmed administrative deletion | Treat local hide as canonical deletion                   |
| Producer               | Publish already-collected state under a stable producer identity          | Delete fragments owned by another producer               |

The current producer client only validates and sends fragment upserts to the native
fragment resource (`packages/mrp-producer-sdk/src/client.ts:141-188`). Administrative
inventory and deletion should use a separate client/tool surface and credentials.

## Lifecycle Model

```mermaid
%%{init: {"theme":"dark","themeVariables":{"primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#161b22"}}}%%
stateDiagram-v2
  [*] --> Active
  Active --> Disabled: matching automation disabled
  Disabled --> Active: matching automation enabled
  Active --> Orphaned: automation no longer found
  Disabled --> Orphaned: automation no longer found
  Orphaned --> Active: matching automation restored
  Orphaned --> Deleted: confirmed administrator removal
  Active --> Deleted: confirmed administrator removal
  Disabled --> Deleted: confirmed administrator removal
  Deleted --> [*]
```

`Deleted` is not a retained lifecycle state: the relay removes the fragment and broadcasts
a newly composed keyframe. `Unmanaged` is a reconciler result, not a stored state; it means
the reconciler cannot establish platform ownership and therefore must make no mutation.

### Ownership Metadata

Stable `producerId` remains the ownership key used to prevent producer takeover
(`packages/mrp-relay/src/relay/composite-scene-manager.ts:150-156`). Reconciliation also
needs an explicit platform namespace, proposed as `ownerSystem`, such as `agency`.
Display names and producer-ID prefixes are not authoritative ownership evidence.

Existing fragments without `ownerSystem` require an explicit administrative mapping or
republish before automatic reconciliation can manage them.

## Administrative API

Administrative endpoints require `MRP_ADMIN_API_KEYS`, distinct from normal producer
publication and consumer read credentials.

| Method and path                                                            | Purpose                                                        |
| -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `GET /v1/apps/{appId}/fragments?sceneId={sceneId}`                         | Implemented: return fragment metadata without element payloads |
| `DELETE /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}`          | Implemented: version-checked canonical removal                 |
| `PATCH /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}/lifecycle` | Deferred: set `active`, `disabled`, or `orphaned`              |

Inventory entries should include:

```json
{
  "appId": "dev-cockpit",
  "sceneId": "scene.automation-cockpit",
  "fragmentId": "teams-monitor",
  "producerId": "workflow.teams-monitor",
  "ownerSystem": "agency",
  "label": "Teams Monitor",
  "lifecycleState": "orphaned",
  "lastPublishedAt": "2026-07-20T09:09:44Z",
  "orphanedAt": "2026-07-30T10:00:00Z",
  "version": 7
}
```

Mutations should accept an expected `version` or `If-Match` value so reconciliation cannot
overwrite a concurrent producer publication. The existing relay authenticates publication
before dispatching its upsert handler (`packages/mrp-relay/src/server.ts:93-128`); the
administrative routes need a separately scoped authorization check.

## Hide and Restore

Electron stores hidden fragment IDs by `sceneId + fragmentId` in local consumer preferences.
A **Hidden widgets** management surface should list canonical fragments that are hidden on
that device and provide **Show again**.

Canonical keyframes include fragment-to-element descriptors so the consumer can hide all
overview and detail content belonging to one fragment without relying on naming
conventions. The Electron main process keeps administrator credentials out of renderer
JavaScript and performs confirmed deletion over IPC.

Recommended UI actions:

| Action                | Scope                                   | Reversible | Confirmation |
| --------------------- | --------------------------------------- | ---------: | -----------: |
| **Hide for me**       | Current consumer profile                |        Yes |           No |
| **Show again**        | Current consumer profile                |        N/A |           No |
| **Remove from scene** | Canonical relay state and all consumers |         No |          Yes |

Recommended removal dialog:

> **Remove “Teams Monitor” from Cockpit?**
> This removes its widget and detail tab from the shared scene for all viewers. It may
> return if its producer publishes again.

## Reconciliation Data Flow

```mermaid
%%{init: {"theme":"dark","themeVariables":{"primaryColor":"#2d333b","primaryBorderColor":"#6d5dfc","primaryTextColor":"#e6edf3","lineColor":"#8b949e","secondaryColor":"#161b22","tertiaryColor":"#161b22","actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","signalColor":"#8b949e","signalTextColor":"#e6edf3"}}}%%
sequenceDiagram
  autonumber
  participant J as Agency reconciliation job
  participant A as Agency automation registry
  participant M as MRP administrative tools
  participant R as MRP relay
  participant U as Administrator

  J->>A: List configured automations
  A-->>J: IDs, enabled state, explicit producer metadata
  J->>M: mrp_list_scene_fragments(ownerSystem=agency)
  M->>R: GET metadata inventory
  R-->>M: Retained fragment metadata
  M-->>J: Inventory
  J->>J: Compare producer IDs
  J->>M: Mark newly unmatched fragments orphaned
  M->>R: PATCH lifecycle with expected version
  R-->>M: Updated lifecycle receipt
  J-->>U: Report orphaned and unmanaged fragments
  U->>M: Confirm delete
  M->>R: DELETE fragment with expected version
  R->>R: Recompose scene
  R-->>U: Broadcast updated canonical keyframe
```

The first mismatch should mark a fragment orphaned rather than delete it. A grace period
or explicit approval protects against temporary automation-registry failures. Silence or
an old `lastPublishedAt` value must never be treated as deletion evidence because retained
last-known data is intentional.

## Reconciler Automation Prompt

```text
RUNTIME GUARDRAIL

This is an administrative reconciliation workflow. Perform the task directly. Do not
create, update, enable, disable, trigger, or delete any automation. Do not create sessions
or sub-automations.

PURPOSE

Reconcile Agency-managed automations with fragments retained by the MRP relay.

1. List all configured automations, including enabled and disabled automations.
2. Read only an explicitly declared MRP producer ID and owner system from each automation.
   Never infer ownership from display names.
3. Call mrp_list_scene_fragments with ownerSystem agency. Do not request fragment payloads.
4. Classify matching enabled automations as active, matching disabled automations as
   disabled, unmatched Agency fragments as orphaned, and uncertain ownership as unmanaged.
5. Call mrp_set_scene_fragment_lifecycle only when the retained state differs.
6. When marking orphaned, use reason automation_not_found, the observation timestamp, and
   source agency-reconciler.
7. Never call mrp_delete_scene_fragment. Deletion requires explicit user confirmation.

Report automation and fragment counts, classifications, newly orphaned fragments, and
sanitized lifecycle-update failures. Do not expose credentials, workflow prompts, fragment
contents, stack traces, or internal diagnostics.
```

## Implementation Sequence

1. **Implemented:** add consumer descriptors and inventory types without coupling them to Agency.
2. **Implemented:** add metadata inventory and transactional fragment removal.
3. **Implemented:** add separately authorized inventory and deletion HTTP routes.
4. **Implemented:** add Electron hide preferences, hidden-widget management, and confirmed removal UI.
5. **Planned:** add durable relay storage so lifecycle evidence and grace clocks survive
   restart.
6. **Planned:** add lifecycle state, explicit ownership, and MCP administrative tools.
7. **Planned:** add the Agency reconciliation job and
   [grace policy](../features/cross-component/2026-11-12-grace-policy/).

## References

- `packages/mrp-core/src/types/scene-fragment-types.ts` — current shared publication contract.
- `packages/mrp-core/src/types/scene-fragment-types.ts` — current fragment types and colocated validation schema.
- `packages/mrp-producer-sdk/src/client.ts` — current producer publication path.
- `packages/mrp-relay/src/relay/composite-scene-manager.ts` — retained fragment composition.
- `packages/mrp-relay/src/server.ts` — current native ingress and authorization path.
- `packages/mrp-relay/src/runtime.ts` — relay service composition.
- `packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx` — current view and widget rendering.
