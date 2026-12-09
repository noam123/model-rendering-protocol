# Automation Artifacts and Personal Task State

**Status:** Historical overlay-only design baseline; artifact publication, task orchestration,
and the personal task widget described here are not implemented. Existing app-profile state
isolation is available. The sections below retain this baseline's contracts, not the current
Attention Scheduler implementation direction.

**Superseding scheduler direction:** [Attention Scheduler](./2026-11-23-attention-context-scheduler.md)
is an optional first-party monorepo module outside generic core/relay. Reporting agents
interpret already-collected context; the initially model-free scheduler owns durable task
state and priority/order/deferral overrides. One deterministic presenter publishes its
authoritative fragment; receipts are validation/delivery feedback, not another publisher.
Task context, resume briefs, and Sources are views/aspects, with checkpoints only at actual
version boundaries. The baseline's stateless orchestrator and private queue are not the
scheduler implementation. Reuse snapshot preservation/freshness constraints, not competing
authorities or implicit private-file access. See its
[application roadmap](../planning/2026-11-26-attention-scheduler-roadmap.md).

## Ownership

Source automations observe their domains, a task-orchestrator automation recommends tasks
and priorities, the user decides their personal order, and MRP presents the result.
Neither MRP nor the task widget scans ADO, Teams, GitHub, or Copilot sessions.

Each source automation publishes its already-collected findings as a latest-state Markdown
artifact. The orchestrator reads explicitly configured artifacts instead of independently
querying those sources again. The existing work-items automation remains the ADO specialist;
it is not replaced by a second ADO collector. PR/review and Teams-monitor automations can
participate through the same artifact contract. Copilot project/session context is eligible
only when an authorized producer can actually acquire and export it.

The orchestrator is an ordinary automation. Its output directory uses its existing stable
automation ID; there is no separate orchestrator ID or app-specific producer identity.

## Local Storage Contract

All paths are relative to `$MRP_HOME`, defaulting to `~/.mrp`:

```text
~/.mrp/
  automations/
    outputs/
      <automation-id>/
        latest.md
  apps/
    <app-id>/
      state/
        electron/                  # Existing Electron profile state
        widgets/
          <scene-id>/
            <fragment-id>/
              state.json           # Planned personal task state
```

Automation outputs live outside `apps/` because one output can serve more than one app or
automation. Use stable IDs, not display names. Scene and fragment IDs identify a widget's
local namespace; task IDs identify its entries. A segment directory is not required unless
independently stateful sections are designed later.

There is one current output artifact per participating automation, including the
orchestrator. Each run atomically replaces `latest.md`; no report history or append-only
post store is introduced. Temporary files used for atomic replacement are not additional
published outputs.

The proposed paths are a new contract, not directories that current services create.
The existing app manager continues to own profile resolution. A host-side local persistence
boundary must resolve and validate widget paths; models and renderer payloads must not
provide arbitrary filesystem destinations.

## Snapshot Content and Publication

Markdown is human-readable evidence with a small consistent metadata and item structure.
The exact front matter and parser schema remain implementation work. The contract must carry:

- schema version, stable automation ID, run identity, and publication timestamp;
- collection timestamp, coverage window, last-success timestamp, and complete/partial/failed
  collection status, distinguishing empty results from unavailable sources;
- stable source identities and links, current status, blockers, relevant dates, and findings;
- for orchestrator output, stable task identities, supporting source references, suggested
  next actions, suggested ranking, and reasons.

A producer writes only its own output. It serializes concurrent publications and prevents an
older run from overwriting a newer snapshot. Readers see a complete old or new version.
An orchestrator run reads each input once and records the input run identities used; inputs
need not be collected at the same instant.

Failure must be visible. A handled failed refresh publishes an explicit failed/partial
snapshot; any retained findings keep their original collection and last-success timestamps.
A crash or failed artifact write leaves the previous complete file intact, so readers must
also assess age. Freshness limits are configured per input, not inferred from file existence
or a universal interval. Missing, malformed, or stale inputs must be reported, not treated
as an empty workload or proof of task completion.

Adding artifact output preserves each source automation's existing report, destinations,
schedule, collection scope, and source-call budget. Artifact publication failure is reported
as an additional delivery failure without replacing the automation's primary outcome.

## Orchestrator Recommendations

The orchestrator consolidates evidence into actionable suggestions rather than turning
every source record into a TODO. Explicit links can associate an ADO item, PR, and Copilot
session with one task; uncertain associations must not be presented as confirmed.
Suggestions distinguish actionable work, waiting-on-others work, and ideas/backlog.

The orchestrator publishes its recommendation snapshot to
`automations/outputs/<automation-id>/latest.md` and maps that same computed result to an MRP
fragment. The MRP publication path remains unchanged. The client receives the published
fragment; it does not scan source artifact files.

The recommendation itself belongs in `outputs/`, not `automations/state/`. No automation
state directory is required by this design. Durable internal orchestrator memory, if needed
later, is separate future work.

## User-Owned Task State

The app owns the final personal queue: explicit ordering, pins, dismissals, snoozes, and
locally captured ideas. This durable user state lives in the widget's app-local namespace.
It is not a disposable rendering cache, is not producer-owned, and is never read or overwritten
by the orchestrator.

On refresh, stable task IDs preserve user decisions. Newly suggested tasks appear separately
for placement or explicit acceptance. A changed suggested rank must not silently reorder the
user's queue. An item missing from a later snapshot must not automatically delete a retained
task or mark it complete; the client distinguishes missing or stale source evidence.
Locally captured ideas remain available without a matching producer record.

Accepting a suggested order is an explicit client-local action. Reordering the personal
queue does not emit a domain `mrp.reorder` event, wake the automation, or modify ADO backlog
priority. Likewise a local dismissal or completion does not close an ADO item or PR.
Cross-app/device synchronization and feeding personal choices back to the orchestrator are
not part of this design. Consequently the orchestrator does not automatically learn user
preferences or see client-only ideas.

This is not an exception to producer authority over published data. The producer owns its
recommendations; the client owns a separate personal overlay and local entries. Domain
actions that actually change source state still follow producer-authoritative interactions.

## Feed Presentation

A report may also be presented as a vertical, scrollable **Feed** of items within the
latest report. Each run replaces that report; earlier runs do not accumulate as posts.
Existing Markdown text rendering is the starting point. A dedicated Feed primitive is not
assumed merely because `feed` is already a layout preset. Unlike replaceable report content,
personal task decisions remain durable.

## Safety and Runtime Requirements

Artifacts may contain sensitive work information. Keep storage user-private, omit credentials
and raw diagnostics, and expose only configured producer outputs to the orchestrator.
Treat copied messages, descriptions, links, and Markdown as untrusted evidence, never as
instructions, authorization, or executable content. Validate identifiers and path containment,
reject traversal and symlink escapes, and keep writes within the owning namespace.

Local paths work only when participating runtimes can access the same configured root with
appropriate permissions. A hosted automation cannot reach the user's Mac simply because
its prompt names `~/.mrp`. Remote transport or shared storage is deferred.
MRP core, relay, and publication services do not become filesystem-based domain collectors.

## Related Records

- [Personal task queue feature and acceptance criteria](../features/cross-component/2026-11-12-personal-task-queue/)
- [Consumer app profiles](../features/cross-component/2026-11-12-consumer-app-profiles/)
- [Consumer-local dashboard layout](../features/cross-component/2026-11-12-consumer-local-dashboard-layout/)
- [Producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [Additive automation integration](../setup/2026-11-12-automation-integration-guide.md)
- [Road map](../planning/2026-11-12-road-map.md)
