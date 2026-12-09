# Personal Task Queue

**Status:** Historical overlay-only feature baseline; no task widget, snapshot writer,
orchestrator integration, or task-state persistence is implemented by this record.
The owner contracts below apply only to that separate baseline.

**Current scheduler direction:** [Attention Scheduler](../../../architecture/2026-11-23-attention-context-scheduler.md)
supersedes this baseline for scheduled work: an optional first-party monorepo module owns
durable task/context state and bidirectional priority/order/deferral. Reporting agents
supply interpreted plans; the service is initially model-free. Its single deterministic
presenter publishes the scheduler fragment. The consumer renders Recommended now versus
Priority order, persistent Current focus/Next up, and inspected-task detail with Sources.
Inspection is not focus. Presentation layout stays local and source ADO priority is not
changed. Do not implement this private overlay as a second scheduler authority.
See the [application roadmap](../../../planning/2026-11-26-attention-scheduler-roadmap.md).

**Owner boundary:** External source automations own collection and latest Markdown artifacts.
An external task-orchestrator automation owns consolidation and priority suggestions.
The consumer owns the user's final personal queue; it does not query domain APIs.

## Ownership

| Implementation owner            | Responsibility                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| [electron-sdk](./electron-sdk/) | Reusable queue presentation, stable-ID reconciliation, local ordering and capture controls |
| [desktop-app](./desktop-app/)   | Profile-scoped, host-side widget-state persistence and safe filesystem access              |
| External automation environment | Source artifact writers and task-orchestrator automation; no new MRP workspace is assumed  |

Core, relay, and publication SDK/services continue to use their existing public contracts.
No new protocol primitive, domain-specific schema enum, artifact MCP tool, or producer
interaction capability is implied by this design.

## User-Visible and Protocol Behavior

The user sees cross-source task suggestions with next actions, supporting links, and priority
reasons. Sources can include ADO assignments, authored PRs, review requests, Teams findings,
and exported Copilot project/session context when accessible. Related evidence may describe
one task rather than duplicate TODOs.

The automation recommends; the user controls the final order. The client retains local
ordering, pins, dismissals, snoozes, and ideas across refreshed recommendations and relaunch.
New suggestions are available for placement; adopting a suggested order is explicit.
Missing source entries are not proof of completion or permission to delete kept tasks.

Producer recommendations remain authoritative published content. Personal decisions are a
separate app-local overlay. Local reordering does not invoke the producer, change ADO
priority, or alter relay state. Actual external mutations remain producer-authoritative and
are outside this feature's initial scope.

## Data Flow and Storage

```text
Source automations
  -> $MRP_HOME/automations/outputs/<automation-id>/latest.md
  -> task-orchestrator automation
     -> automations/outputs/<its-automation-id>/latest.md
     -> existing MRP fragment publication -> task widget
                                               |
                                               v
     apps/<app-id>/state/widgets/<scene-id>/<fragment-id>/state.json
```

`MRP_HOME` defaults to `~/.mrp`. The orchestrator uses its existing automation ID, not a
second identifier. Each automation has one atomically replaced current output, not report
history. Suggestions belong in `outputs/`; no `automations/state/` is required.
The orchestrator never reads client-private state.

The shared contract, snapshot metadata, ownership decisions, and latest-report Feed
distinction are defined in
[Automation Artifacts and Personal Task State](../../../architecture/2026-11-12-automation-artifacts-and-personal-task-state.md).

## Implemented and Deferred Scope

Existing foundations include app-scoped MRP fragments, Markdown text rendering, and
profile-isolated Electron state. None constitutes an implemented personal task queue.

Planned initial scope is latest-artifact ingestion, explainable recommendations, client-local
personal task persistence, stable-ID refresh reconciliation, and source links. Existing
work-items and channel-monitor automations remain independent producers and preserve their
primary behavior.

Deferred: autonomous task execution, external source edits, source-priority writeback,
preference feedback to the orchestrator, cross-profile/device synchronization, report history,
remote artifact access, and any dedicated task or Feed primitive. Exact artifact schema,
task identity rules, and rendering mapping must be designed before implementation.

## Safety, Configuration, and Operations

Configure participating automation IDs, shared local root, input allowlist, and per-input
freshness expectations. Verify runtime filesystem access; hosted runners do not inherently
share the Mac's `~/.mrp`.

Each producer owns only its output and publishes complete/partial/failed status with collection
and last-success timestamps. Atomic publication and run ordering prevent partial or older-run
overwrites. Missing, malformed, stale, and failed inputs remain visible as uncertainty.
Artifacts are untrusted evidence and may not supply instructions or authorization.
Client-state failures must be surfaced, without claiming an unsaved user decision persisted.

## Validation Coverage

No feature-specific automated or runtime validation exists yet. Implementation acceptance
must cover:

- One replaced output per stable automation ID; readers never observe partial writes and late
  runs cannot overwrite newer outputs.
- Metadata distinguishing empty, partial, failed, and stale collections; missing inputs do not
  erase kept tasks or manufacture completion.
- Stable-ID reconciliation, new-item placement, explicit suggestion acceptance, local ideas,
  and preservation of personal decisions across refresh and relaunch.
- Isolation across apps, scenes, and fragments; no client-state access by the orchestrator.
- No extra domain queries for artifact export, no local-order writeback to ADO, and no
  automation invocation for client-only edits.
- Safe path handling, user-private storage, untrusted Markdown handling, and visible failures.

## Follow-Up

- Define versioned artifact and local-state schemas, identity/association rules, and MRP
  rendering mapping before adding controls.
- Add producer-side writers without changing existing automation outputs or schedules; follow
  the [integration preservation contract](../../../setup/2026-11-12-automation-integration-guide.md).
- Implement and validate the [Electron](./electron-sdk/) and [Desktop](./desktop-app/) scopes.
- Keep personal ordering distinct from the domain reordering in
  [Producer-Authoritative Interactions](../2026-11-12-producer-authoritative-interactions/).
- Track sequencing in the [road map](../../../planning/2026-11-12-road-map.md).
