---
title: "Producer-Authoritative Interactions"
description: "How MRP carries neutral UI intent while producer automations own domain behavior and side effects."
---

# Producer-Authoritative Interactions

> Component records: [`mrp-core`](./mrp-core/),
> [`mrp-automation-adapter`](./mrp-automation-adapter/),
> [`github-copilot`](./github-copilot/),
> [`mrp-relay`](./mrp-relay/),
> [`mrp-producer-sdk`](./mrp-producer-sdk/), and [`electron-sdk`](./electron-sdk/).

**Status:** First Play vertical slice implemented in core, automation adapter, relay, and
Electron SDK. A temporary GitHub Copilot agent controller extension proved same-visible-session
attachment and a real native saved-workflow launch. App-profile version 2, the production
agent controller extension/WebSocket bridge, typed command execution, correlated receipts,
bounded execution-session monitoring, relay lifecycle fan-out, and independent Desktop
execution/publication indicators are implemented. Packaged multi-app runtime discovery and
the initial live Play roundtrip are accepted. Configured startup attachment after Copilot recycles
an activated extension process is implemented and awaiting live acceptance. Automated
installation, cold-start activation, controller rotation, managed configuration, and general
producer actions remain planned.
**Owner boundary:** MRP owns interaction declaration, transport, correlation, validation,
adapter routing, proposal review, and authoritative rendering. The automation host owns saved
automation definitions and execution. The producer automation owns every domain command,
destination, message template, permission check, external side effect, and resulting state
publication.

## Purpose

Interactive MRP scenes must let users act on rendered data without teaching MRP about ADO,
Teams, or any other domain system. Elements already carry neutral interaction descriptors,
and interaction events already identify the scene, element, action, base sequence, payload,
and event correlation ID (`packages/mrp-core/src/types/primitive-types.ts:12`,
`packages/mrp-core/src/types/message-types.ts`). Fragment-level interaction declarations,
fragment targets, and the constrained Play action are implemented in
`packages/mrp-core/src/types/scene-fragment-types.ts`,
`packages/mrp-core/src/types/message-types.ts`, and
`packages/mrp-core/src/types/interaction-types.ts:35`.

The producer therefore acts as the controller and model/data owner. MRP carries intent to
that controller and renders the controller's next authoritative publication; it never
implements the business command. The diagram shows the GitHub Copilot App strategy. It is one
host-specific route, not the required topology for every automation host.

```mermaid
flowchart LR
  user["User"] --> consumer["MRP consumer"]
  consumer -->|"neutral interaction_event"| relay["MRP relay"]
  relay -->|"route by fragment ownership"| adapter["Automation adapter runtime"]
  adapter <-->|"GitHub Copilot strategy: authenticated app-agent controller WebSocket"| extension["GitHub Copilot agent controller extension"]
  extension <-->|"SDK stdio"| host["App-scoped Copilot agent controller session"]
  host -->|"native run_workflow"| automation["Producer automation execution"]
  automation -->|"producer-owned domain tool"| domain["ADO, Teams, or other source"]
  adapter -->|"event_result"| relay
  automation -->|"authoritative fragment"| relay
  relay --> consumer

  style user fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style consumer fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style relay fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style adapter fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style host fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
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

Automation lifecycle uses the well-known `mrp.automation.run` action. It starts the owning
producer's existing saved automation and is never a generic command or prompt-execution
surface. Persistent producer configuration remains namespaced, for example
`workflow.my-work-items-summary.set-sort`.

## Interaction Sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant C as Electron consumer
  participant R as MRP relay
  participant A as Automation adapter
  participant E as Controller extension
  participant H as App-scoped Copilot agent controller session
  participant P as Producer automation

  U->>C: Click Play on Work Items
  C->>R: interaction_event(mrp.automation.run, fragmentId, baseSequence, eventId)
  R->>R: Validate ownership, declaration, allow-list, payload, auth, and sequence
  R->>A: Route by appId and owning producerId
  A->>A: Resolve app-scoped binding and deduplicate eventId
  A->>E: Typed run command over authenticated WebSocket
  E->>H: Restricted session.sendAndWait turn
  H->>P: Native run_workflow(automationId)
  P-->>H: Run ID and execution session ID
  H-->>E: Structured launch receipt
  E-->>A: Correlated response
  A-->>R: event_result accepted
  R-->>C: Run accepted
  loop Bounded execution monitoring
    E->>H: Exact get_session(executionSessionId)
    H-->>E: Execution session state
    E-->>R: run_status
    R-->>C: automation_run_status
  end
  P->>R: Publish status or next authoritative fragment
  R-->>C: Broadcast canonical update
```

`event_result: accepted` for `mrp.automation.run` means the automation host accepted the run
request, not that the automation completed. Execution status is observed separately and does
not prove domain success. Publication remains pending until the same fragment advances beyond
the version captured when Play was submitted. The existing app-scoped consumer WebSocket
carries the interaction, result, and canonical frame. Local deployments call an embedded
adapter runtime in the relay process; separated local/cloud deployments use the same contract
over an outbound adapter WebSocket.

The same routing path may later handle reordering: `mrp.reorder` carries stable ordered IDs,
while the producer decides how to validate and persist their priority. Reorder is not the first
acceptance scenario for regenerating work-item automations that own no durable order. It is
appropriate only when the producer can persist the change to owned state or its source.

This domain reordering is separate from the historical overlay-only
[personal task queue](../2026-11-12-personal-task-queue/). An orchestrator supplies recommended tasks
and ranks; the user owns a client-local final-order overlay. Changing that personal order
does not emit a domain `mrp.reorder`, wake the automation, or change source priority.
Producer authority still governs the published recommendations and any actual domain edits.

## Managed Automation Configuration

Consumer-local sorting changes only the current view. Persistent sorting is a producer
configuration change and uses a typed namespaced action such as
`workflow.my-work-items-summary.set-sort`; no generic `mrp.modify` action accepts raw prompt
text.

New automation setup asks about managed sorting only when the automation emits meaningfully
ordered data, valid fields can be enumerated, and the user wants future MRP app changes to
alter future runs. The user-facing question is:

> **Should changes made in the MRP app update this automation's saved behavior for future
> runs?**

The help text explains that a change such as Priority to Target Date proposes an update to
the saved automation prompt and that the exact change requires review and approval.

New managed automations receive a versioned `[MRP_MANAGED_CONFIG_V1]` block containing the
initial sort field, direction, allowed fields, schema version, and producer identity. Existing
automations without the block use a one-time host-authoring proposal that adds the instruction
and managed block. After migration, changes patch only the managed JSON and do not require an
authoring-model turn.

Persistent updates are always two phase: propose a complete definition and exact diff, then
apply that reviewed proposal with an expected automation revision. Applying an approved
proposal must not invoke the authoring model again. See
[Automation Adapter and Managed Configuration](../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).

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
- The action MUST be declared by the fragment or element and allowed by the producer binding.
- The producer MUST validate payload, permissions, current state, and destination policy.
- `eventId` SHOULD be the producer's idempotency key for external side effects.
- `mrp.automation.run` MUST accept only constrained lifecycle metadata and never arbitrary
  prompts, shell commands, tool instructions, or destinations.
- A domain mutation producer MUST return `accepted` only after the requested mutation
  succeeds. A run adapter returns `accepted` when the host accepts the run request.
- Persistent automation changes MUST use typed actions, exact proposal diffs, explicit
  approval, and expected-revision compare-and-set.
- After acceptance, the producer SHOULD publish canonical state; consumers must not treat
  optimistic UI state as authoritative, matching the
  [protocol rule](../../../architecture/2026-11-30-mrp-spec-v0.2.md).
- Secrets, destination identifiers, and domain tool instructions MUST remain outside scene
  payloads unless they are intentionally user-visible data.

## Implemented and Deferred Scope

| Scope                                                   | Status                                                                                                                                                                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core interaction descriptors and event/result envelopes | Implemented                                                                                                                                                                                                                 |
| Producer-authoritative protocol rule                    | Implemented in specification                                                                                                                                                                                                |
| Navigation interaction rendering                        | Implemented for the current Electron navigation contract                                                                                                                                                                    |
| Fragment-level `mrp.automation.run` declaration         | Implemented with strict optional manual-reason payload validation                                                                                                                                                           |
| Relay routing to the owning automation adapter          | Implemented for declared Play actions over the existing consumer WebSocket                                                                                                                                                  |
| Reusable `@mrp/automation-adapter` runtime              | Implemented and imported by the relay for local in-process composition                                                                                                                                                      |
| Local embedded adapter composition                      | Implemented, including all-profile discovery, credential resolution, per-host server startup, per-app failure isolation, strategy composition, rollback, and shutdown                                                       |
| GitHub Copilot agent-controller-session proof           | Proven with a temporary extension: same visible session, `sendAndWait`, native tool, and real launch                                                                                                                        |
| Production GitHub Copilot agent controller extension    | Package, request-driven declaration, attach identity, credential resolution, HMAC pairing, stable relay endpoint, restart reconnect, typed command dispatch, restricted `run_workflow`, and correlated receipts implemented |
| App-profile version 2 host configuration and bindings   | Multi-host schema, v1 migration, locked upserts, and local MCP exposure implemented                                                                                                                                         |
| Live binding configuration refresh                      | The relay reloads validated app-scoped bindings before each new automation interaction; Electron exposes a non-executing reload fallback for explicit configuration failures                                                |
| GitHub Copilot host strategy and controller client      | Implemented and instantiated by packaged multi-app relay orchestration                                                                                                                                                      |
| Electron Play control and result correlation            | Implemented; Play is declaration-gated, shows sending/accepted phases, and waits 125 seconds for the controller's correlated result contract                                                                                |
| App-scoped controller health visibility                 | Implemented as sanitized relay status consumed by Electron; secrets, session identity, endpoints, and raw errors remain hidden                                                                                              |
| Execution lifecycle monitoring                          | GitHub Copilot is publication-driven: one launch turn emits running, no periodic session inspection occurs, and a 30-minute missing-publication timeout remains bounded                                                     |
| Scene-tab execution visibility                          | Electron shows a busy indicator on the scene tab corresponding to an MRP-observed active automation run                                                                                                                     |
| Scheduler-originated execution observation              | Deferred until an automation host exposes a reliable automation-to-active-run feed; MRP does not infer activity from unrelated sessions                                                                                     |
| Publication lifecycle correlation                       | Awaiting until a matching newer fragment arrives; producer error/degraded publications remain explicit, and the bounded timeout becomes `Update not received`                                                               |
| Live packaged Play roundtrip                            | Accepted with request-driven activation, real platform credential resolution, authenticated pairing, native saved-automation launch, correlated acceptance, and later producer publication                                  |
| Separated outbound-WebSocket adapter transport          | Accepted design; deferred                                                                                                                                                                                                   |
| Managed configuration block and migration               | Authoring guidance implemented; runtime proposal/migration behavior deferred                                                                                                                                                |
| Two-phase proposal and revision-checked apply           | Accepted design; deferred                                                                                                                                                                                                   |
| Drag/drop table reordering                              | Deferred until a producer with durable ordering is selected                                                                                                                                                                 |
| Neutral row-action presentation metadata                | Deferred schema design                                                                                                                                                                                                      |
| PR-to-Teams producer automation behavior                | Defined by that producer, not by MRP                                                                                                                                                                                        |

The Electron consumer now advertises `navigate` and `invoke`, but only renders the implemented
fragment Play contract for invocation. `reorder` and general producer invoke controls remain
capability- and schema-gated
(`packages/renderer-sdks/electron/src/shared/capabilities.ts`,
`packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx:607`). The relay routes
validated `interaction_event` messages and returns correlated results
(`packages/mrp-relay/src/server.ts:256`).

## Configuration and Operations

Each interactive producer requires:

- a stable `producerId`, fragment ID, element IDs, and namespaced domain action;
- an app-profile version 2 binding keyed by `(appId, producerId)` with `hostId`, automation
  identifier, and allowed actions;
- a configured host entry for that `hostId`; for GitHub Copilot App this includes an
  app-scoped agent controller session and credential reference;
- producer-side domain credentials and destination configuration;
- idempotent handling keyed by `eventId`; and
- an authoritative fragment publication after accepted mutations.

The routing contract supports multiple apps and producers through `(appId, producerId)`
bindings and `(appId, hostId)` strategies. Packaged startup discovers every valid local app
profile and composes every successfully configured runtime. Invalid profiles and per-app host
failures are surfaced explicitly without coupling unrelated apps or disabling core relay
service. For local deployment, the adapter is embedded in the relay process so the user
starts no additional adapter service. The GitHub Copilot agent controller extension opens an authenticated
loopback WebSocket to the adapter and attaches over SDK stdio to the exact agent controller session
stored in the Copilot host entry. Claude, Codex, and other hosts require separate strategies;
they may use direct lifecycle APIs and need no extension or agent controller session. The stable
lifecycle authority is the trusted app-profile host entry and binding, not the
producer-authored relay snapshot or the transient execution session that published the latest
fragment.

For model-driven scheduled automations, the host strategy invokes supported automation
lifecycle or authoring APIs. It does not instantiate a raw LLM client or recreate the
automation from prompt text. A host authoring model is used only for the one-time migration
of a legacy prompt that lacks a managed configuration block; later managed changes are
deterministic.

This model-driven example is not an instruction to wake an agent for scheduler edits.
Attention Scheduler handles them in its model-free domain module and deterministic presenter;
its read-only observation policy grants no external execution or approval permissions.

## Validation Coverage

Automated coverage now proves:

1. A fragment-level Play action starts only its bound saved automation through
   `mrp.automation.run`.
2. The consumer receives run acceptance, then a later authoritative producer publication.
3. Adapter deduplication reuses results only for the same app, scene, target, action,
   base sequence, and payload; conflicting reuse of an `eventId` is rejected.
4. Stale sequences, unknown targets, undeclared actions, unbound producers, malformed
   payloads, and unavailable hosts are rejected.
5. Play is rendered only for a fragment that declares `mrp.automation.run`.
6. Packaged runtime composition loads a temporary real app profile, resolves a fake
   credential, starts the real loopback controller server, authenticates it, routes Play,
   correlates the accepted receipt, and shuts down cleanly.
7. Identical producer and host identifiers remain isolated across apps, multiple Copilot host
   instances route independently, partial multi-host startup rolls back prior servers, and
   one app's startup failure does not disable a healthy app runtime.
8. The 2026-12-21 live acceptance installed the production extension, activated its attach
   tool on demand, resolved the app/host-scoped macOS Keychain secret, authenticated the
   packaged relay connection, launched the bound Work Items automation exactly once, returned
   correlated acceptance for event `5be9bdc8-6843-4f5d-ae2f-86f960706988`, and observed
   fragment version 19 with `dataAsOf` advanced from `2026-12-21T07:16:15.023Z` to
   `2026-12-21T08:17:52.913Z`. That publication exposed an automation-specific omission:
   it replaced the seeded Play declaration. The saved workflow now has an additive,
   prefix-preserving interaction appendix and the live fragment was restored without another
   domain run. The next normal run must confirm that the corrected producer publication
   retains Play.
9. Interaction failures render on the consumer's theme-aware error surface with an
   accessible dismiss control while retaining producer-authoritative content.
10. The controller endpoint remains stable across relay restarts, and an already attached
    extension reconnects after the previous bounded retry window without another session turn.
11. The consumer timeout exceeds the controller's 120-second command lifetime, preventing
    valid delayed launch receipts from becoming false producer-unavailable errors.
12. The production extension and adapter accept only the scoped
    `/v1/apps/<appId>/automation-hosts/<hostId>/agent-controller` route.
13. Strict run-status schemas, authenticated controller delivery, relay scene fan-out,
    bounded monitoring timeout, and independent execution/publication rendering are covered
    by package tests.
14. Binding changes made after relay startup are loaded before routing the next interaction,
    while configuration failures return stable error codes and a renderer-only reload action
    that never starts an automation.

Remaining acceptance must prove:

1. Live extension-process recycling performs startup attachment only for the existing configured app/controller
   session without launching an automation; controller-session replacement repair remains
   bounded to an explicitly validated replacement.
2. Multiple real app profiles can be discovered and hosted together without cross-app or
   cross-producer execution.
3. New and legacy managed-configuration flows preserve the automation definition and apply
   only reviewed, revision-matched changes.
4. Neither relay nor consumer receives host credentials or calls producer domain APIs.
5. Live acceptance must still exercise the new execution transition and matching publication
   transition; automated tests do not replace that production observation.

## Follow-up Work

- Define proposal and apply message contracts for two-phase automation changes.
- Add host-specific provisioning and repair orchestration above the local persistence tools.
- Automate extension installation plus trusted pairing-secret creation and rotation.
- Implement Electron proposal review and persistent-setting controls only after proposal/apply
  capability negotiation.
- Keep the implemented managed-configuration authoring guidance aligned with the eventual
  adapter capability and proposal/apply schemas.
- Defer reorder acceptance until a producer with durable order is selected.
- Follow the
  [GitHub Copilot Play acceptance procedure](../../../setup/2026-12-21-github-copilot-play-acceptance.md)
  when repeating the production bridge validation.

## References

- [MRP protocol specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md)
- [MCP and MRP boundary](../../../architecture/2026-11-12-mcp-and-mrp.md)
- [Automation adapter and managed configuration](../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
- [Local automation MCP flow](../2026-11-12-local-automation-mcp-flow/)
- [Road map](../../../planning/2026-11-12-road-map.md)
