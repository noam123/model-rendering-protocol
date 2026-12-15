---
title: "Producer-Authoritative Interactions"
description: "How MRP carries neutral UI intent while producer automations own domain behavior and side effects."
---

# Producer-Authoritative Interactions

> Component records: [`mrp-core`](./mrp-core/), [`mrp-relay`](./mrp-relay/),
> [`mrp-producer-sdk`](./mrp-producer-sdk/), and [`electron-sdk`](./electron-sdk/).

**Status:** Protocol design accepted; end-to-end runtime routing is planned.  
**Owner boundary:** MRP owns interaction declaration, transport, correlation, validation,
and authoritative rendering. The producer automation owns every domain command, destination,
message template, permission check, external side effect, and resulting state publication.

## Purpose

Interactive MRP scenes must let users act on rendered data without teaching MRP about ADO,
Teams, or any other domain system. Elements already carry neutral interaction descriptors,
and interaction events already identify the scene, element, action, base sequence, payload,
and event correlation ID (`packages/mrp-core/src/types/primitive-types.ts:12`,
`packages/mrp-core/src/types/message-types.ts:225`).

The producer therefore acts as the controller and model/data owner. MRP carries intent to
that controller and renders the controller's next authoritative publication; it never
implements the business command.

```mermaid
flowchart LR
  user["User"] --> consumer["MRP consumer"]
  consumer -->|"neutral interaction_event"| relay["MRP relay"]
  relay -->|"route by fragment ownership"| adapter["Producer adapter"]
  adapter --> automation["Producer automation"]
  automation -->|"producer-owned domain tool"| domain["ADO, Teams, or other source"]
  automation -->|"event_result and authoritative fragment"| relay
  relay --> consumer

  style user fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style consumer fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style relay fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style adapter fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style automation fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style domain fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

## Producer-Owned Definition

The automation authoring prompt may define behavior such as:

> Publish active pull requests to MRP as a list. For each row, expose a **Publish to
> Teams** action. When invoked for PR `X`, send the producer-defined
> `Please review PR: X` nudge to the producer-configured channel.

The fragment declares generic interaction metadata and a producer-namespaced action.
A row-level action needs neutral presentation metadata such as `label`, `scope`, and
`idField`; this is a planned schema extension because the current descriptor carries only
`type`, `action`, `scope`, and `idField` (`packages/mrp-core/src/types/primitive-types.ts:13`).

```json
{
  "type": "invoke",
  "action": "daily-pr-notifier.publish-review-nudge",
  "scope": "row",
  "label": "Publish to Teams",
  "idField": "id"
}
```

The event payload contains the stable item identity, not the Teams channel, message
template, credentials, or tool instructions. Those remain in the producer automation's
configuration and authorization boundary.

“Neutral” describes the MRP envelope and relay behavior, not a requirement that every action
name be domain-free. `interaction_event` is the generic event shape, and descriptor types such
as `invoke`, `reorder`, and `select` are use-case-neutral. A namespaced action such as
`daily-pr-notifier.publish-review-nudge` is intentionally producer-specific; the relay treats
it as an opaque command identifier and does not understand “PR,” “Teams,” or “review.”

## Interaction Sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant C as Electron consumer
  participant R as MRP relay
  participant P as PR notifier producer
  participant T as Producer-owned Teams tool

  U->>C: Click Publish to Teams for PR X
  C->>R: interaction_event(action, elementId, PR ID, baseSequence, eventId)
  R->>R: Validate ownership, action, payload, auth, and sequence
  R->>P: Route neutral intent
  P->>P: Resolve producer-owned channel and message template
  P->>T: Send Please review PR X
  T-->>P: Delivery result
  P-->>R: event_result accepted or rejected
  P->>R: Publish authoritative fragment state
  R-->>C: Broadcast canonical update
```

The same path handles reordering: `mrp.reorder` carries stable ordered IDs, while the
work-item producer decides how to validate and persist their priority. The protocol already
defines `mrp.reorder` and `mrp.invoke`, plus accepted/rejected results and stale-sequence
handling (`packages/mrp-core/src/types/interaction-types.ts:8`,
`packages/mrp-core/src/types/message-types.ts:240`).

This domain reordering is separate from the historical overlay-only
[personal task queue](../2026-11-12-personal-task-queue/). An orchestrator supplies recommended tasks
and ranks; the user owns a client-local final-order overlay. Changing that personal order
does not emit a domain `mrp.reorder`, wake the automation, or change source priority.
Producer authority still governs the published recommendations and any actual domain edits.

The current [Attention Scheduler direction](../../../architecture/2026-11-23-attention-context-scheduler.md)
requires user scheduling overrides to reach durable scheduler-owned state through this
boundary. They are neither the historical client-private overlay nor edits to ADO priority.
One scheduler-owned deterministic presenter republishes committed revisions without waking
a model; reports, hooks, and UI intents use the same publication authority. Acceptance
confirms commit, not delivery/rendering. Recoverable publication intent, ordered retries,
and committed versus published revisions prevent lost updates and stale rollback.
MCP ingestion retains validation/clarification receipts, not a caller-forwarded UI pipeline.
The current explicit rejection does not satisfy this design, but it no longer reports success
without a producer result.

## Safety Constraints

- MRP MUST NOT call Teams, ADO, or any producer domain API.
- The relay MUST route an event only to the producer that owns the target fragment/element.
- The producer MUST validate payload, permissions, current state, and destination policy.
- `eventId` SHOULD be the producer's idempotency key for external side effects.
- A producer MUST return `accepted` only after the requested domain mutation succeeds.
- After acceptance, the producer SHOULD publish canonical state; consumers must not treat
  optimistic UI state as authoritative, matching the
  [protocol rule](../../../architecture/2026-11-30-mrp-spec-v0.2.md).
- Secrets, destination identifiers, and domain tool instructions MUST remain outside scene
  payloads unless they are intentionally user-visible data.

## Implemented and Deferred Scope

| Scope                                                   | Status                                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Core interaction descriptors and event/result envelopes | Implemented                                                                                                                     |
| Producer-authoritative protocol rule                    | Implemented in specification                                                                                                    |
| Navigation interaction rendering                        | Partial                                                                                                                         |
| Relay routing to the owning producer                    | Deferred                                                                                                                        |
| Drag/drop table reordering                              | Deferred; current widget is a placeholder (`packages/renderer-sdks/electron/src/renderer/widgets/InteractiveTableWidget.tsx:4`) |
| Real producer result roundtrip                          | Deferred; preload now rejects explicitly instead of returning false scaffold acceptance (`packages/renderer-sdks/electron/src/preload/index.ts`) |
| Neutral row-action presentation metadata                | Deferred schema design                                                                                                          |
| PR-to-Teams producer automation behavior                | Defined by that producer, not by MRP                                                                                            |

The Electron consumer currently advertises only `navigate`, so `reorder` and `invoke` must
not be emitted until those capabilities and controls are implemented
(`packages/renderer-sdks/electron/src/shared/capabilities.ts:4`). The relay currently handles
consumer keyframe requests but does not route interaction events
(`packages/mrp-relay/src/server.ts:234`).

## Configuration and Operations

Each interactive producer requires:

- a stable `producerId`, fragment ID, element IDs, and namespaced domain action;
- a producer interaction endpoint, callback, or queue that the relay can address;
- producer-side domain credentials and destination configuration;
- idempotent handling keyed by `eventId`; and
- an authoritative fragment publication after accepted mutations.

For model-driven scheduled automations, the platform adapter must wake or resume the
producer with the validated interaction event. Whether the model or deterministic
application code executes the command is producer-owned; MRP observes only the result and
subsequent publication.

For a GitHub Copilot app automation, the relay would not send the event directly to an
arbitrary chat. It would route the validated event to a registered GitHub Copilot platform
adapter for the owning `producerId`. That adapter decides whether to start a fresh automation
run or resume a dedicated producer session and supplies the event as trusted runtime input.
The stable binding is producer registration, not the transient session that happened to
publish the latest fragment. The adapter, producer wake/resume contract, and session lifecycle
are still deferred; the current runtime does not yet deliver interaction events to Copilot
automation sessions.

This model-driven example is not an instruction to wake an agent for scheduler edits.
Attention Scheduler handles them in its model-free domain module and deterministic presenter;
its read-only observation policy grants no external execution or approval permissions.

## Validation Coverage

End-to-end acceptance requires:

1. A reorder interaction that persists priority in the work-item producer and republishes
   the canonical order.
2. A producer-namespaced PR action that sends exactly one configured Teams nudge for one
   `eventId`.
3. Rejection tests for stale sequence, unknown item, unauthorized action, and unavailable
   producer.
4. Proof that neither the relay nor consumer receives producer credentials or calls domain
   APIs.

## Follow-up Work

- Define neutral row-action presentation metadata in the core schema.
- Add producer registration and bidirectional interaction routing to the relay.
- Implement Electron `reorder` and `invoke` controls only after capability negotiation.
- Add producer SDK helpers for event correlation, idempotency, and result publication.

## References

- [MRP protocol specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md)
- [MCP and MRP boundary](../../../architecture/2026-11-12-mcp-and-mrp.md)
- [Local automation MCP flow](../2026-11-12-local-automation-mcp-flow/)
- [Road map](../../../planning/2026-11-12-road-map.md)
