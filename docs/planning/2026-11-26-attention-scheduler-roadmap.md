---
title: "Attention Scheduler Roadmap"
description: "A staged, model-free-first optional application roadmap, separate from generic MRP milestones."
---

# Attention Scheduler Roadmap

**Status:** Proposed milestones, 2026-11-26; documentation only. No scheduler workspace,
runtime tool, hook, source integration, or automation configuration is created here.

**Publication decision, 2026-11-29:** Use one scheduler-owned MRP publication flow through
an optional deterministic presenter module. Caller-model forwarding is not a second
scheduler UI pipeline. The integration is decided; its implementation remains planned.

**Working name:** **Attention Scheduler**, pending user choice. Attention includes deciding,
reviewing, waiting for agents, and resuming work; **Focus Scheduler** sounds narrower, as if
the product mainly schedules uninterrupted focus blocks. Use **Current focus** for the
user's active work and **resume brief** for compact context. Naming is not a settled decision.

**Owner boundary:** An optional first-party application/workspace in the MRP monorepo,
outside generic core/relay. Domain independence does not require a separate repository.
The exact workspace name/path remains open; the repository already declares `apps/*` and
`packages/*` workspaces ([package.json:6](../../package.json#L6)). Ordinary MRP consumers must
not need to launch the scheduler, configure a model, or initialize its database.

This roadmap refines the [architecture record](../architecture/2026-11-23-attention-context-scheduler.md).
Its newer model-free-first and monorepo decisions supersede that record's earlier external
application-repository proposal. It does not enlarge the generic
[MRP roadmap](./2026-11-12-road-map.md) into an entire task-management product.

## Decisions, Proposals, and Open Choices

| Category                  | Direction                                                                                                                                                                                                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current requirements      | Start without a model inside the scheduler; consider one only after measured need. Keep task context, timing history, and authoritative user scheduling overrides durable. Use existing source findings without expanding collection budgets. No autonomous work, prompts, approvals, or source writeback. |
| Current product direction | Optional first-party monorepo app with one scheduler-owned deterministic MRP presenter module; master/detail in MRP, Recommended now and Priority order queue views, persistent Current focus and Next up strip. Inspecting a task is not focus.                                                           |
| Proposed implementation   | Typed report ingestion through a scheduler MCP tool; deterministic validators, state reducer, completion rules, ranking, and resume-brief templates. SQLite for scheduler domain state only. Separate presenter adapter for MRP.                                                                           |
| Unresolved                | Product name, exact schema/tool/workspace names, ranking weights, presenter registration and recovery details, retention durations, and initial harness event/display coverage. Proposed milestone ordering is not a delivery-date commitment.                                                             |

## Model-Free Service, Model-Assisted Reporting

The existing producer agent, such as a GHCP automation, interprets its already-collected
findings and reports explicit structured task context. The scheduler does **not** infer
arbitrary intent from prose. It validates fields and supported rules, commits accepted
state, computes deterministic recommendations, and supplies a versioned domain projection
to its presenter, independent of MRP primitives. Ingestion returns validation and
revision/delivery-status receipts, not priorities for the caller to republish.
Existing human/agent plans can be supplied as steps; missing plans do not
cause the service to invent development -> PR -> merge work.

GHCP automations are the initial main semantic source. Fast authorized hooks report
lifecycle facts separately from periodic summaries; they do not replace semantic reporting
or expand source-call budgets.

For example, a missing completion rule is detectable by schema validation; an unsupported
predicate or conflicting task revision is detectable by application rules. Unknown duration
is an explicit state, not a value the service can magically estimate from a description.
It can accept an explicitly unknown estimate under a documented policy without treating it
as zero; it must request clarification when a required scheduling decision needs that value.

An illustrative application result, **not a registered tool or MCP-standard response**:

```json
{
  "status": "needsClarification",
  "committed": false,
  "issues": [
    {
      "field": "completionRule",
      "code": "required",
      "message": "Supply the intended completion boundary and a supported predicate."
    }
  ]
}
```

This response is produced by deterministic validation, not semantic understanding. The
calling agent resolves it from authorized context or asks the user, then resubmits a
versioned/idempotent report. Specify a bounded retry policy; repeated ambiguity stops with a
visible unresolved result. No fabricated intent, silent partial acceptance, or model inside
the MCP server is required. A semantic misunderstanding that passes structural validation
may still require user correction; visible scope and completion criteria remain essential.

### Setup Skills Versus Runtime Tools

`mrp_upsert_scene_fragment` **is a runtime MCP tool**. `registerPublicationTool` registers it
and forwards validated input to the producer SDK
([server.ts:120](../../packages/mrp-mcp-service/src/server.ts#L120)).
It publishes already-computed scene data; it does not rank tasks or collect source data.

The existing [connect-automation-to-mrp skill](../../.github/skills/connect-automation-to-mrp/SKILL.md#who-uses-this-skill)
is setup-only. Propose a separate scheduler setup skill and runtime report tool with distinct
responsibilities, surfaced as one coherent onboarding experience. After setup, automations
call registered tools, not skills. Do not install/configure either through this roadmap.
Keep existing outputs, source-call budgets, prompts, and schedules intact.

## Resolved Publication Flow: One Pluggable Presenter

Automations, verified hook observations, and validated UI intents update durable scheduler
state. One scheduler-owned deterministic presenter maps the committed domain projection
to the authoritative scheduler fragment and publishes through the existing MRP producer
path. No model turn is needed to refresh it. Caller-model forwarding and mixed publication
are no longer alternatives for scheduler UI.

Keep the presenter an optional first-party integration module in the monorepo. The domain
does not depend on MRP element schemas; the adapter owns that mapping and transport.
"Pluggable" describes this integration boundary, not an existing plugin API, dynamic
extension loader, or a request for a generic plugin framework. Registration and lifecycle
details remain implementation design.

MCP ingestion still returns `accepted`, `rejected`, or application-defined
`needsClarification`, with applicable revision and delivery status. These are essential
protocol feedback, not another priority/UI publication pipeline. `accepted` means durable
state commit; it does not claim publication, rendering, or user acknowledgement.
Rejected or unresolved input does not silently mutate task state. Existing automations'
separate primary reports and their own MRP fragments remain unchanged.

Commit state and recoverable publication intent atomically (outbox-equivalent semantics).
Publish from committed revisions only; distinguish committed revision from last published
revision. Failed delivery remains visibly pending/failed and retries without repeating the
domain mutation or asking a model to forward it. Serialize publication per scheduler
fragment and prevent older in-flight/retried revisions from replacing newer state;
correlate domain revision, event ID, and scene sequence. After uncertain delivery or restart,
reconcile/replay canonical state rather than reporting success prematurely. Exact ordering
and recovery mechanics must be specified and validated before controls go live.

```mermaid
flowchart LR
  agent["Existing producer agent<br>Interpret collected findings"] --> tool["Proposed report MCP tool<br>Validate explicit fields"]
  hook["Verified read-only observations"] --> domain
  intent["Validated UI intents"] --> domain
  tool --> domain["Model-free domain<br>Validate, persist, compute"]
  domain <--> store["Scheduler-only durable store"]
  store --> bridge["One deterministic presenter module<br>Committed projection and recoverable publication"]
  bridge --> sdk["Existing producer SDK"]
  sdk --> relay["Generic MRP relay and consumer"]
  domain --> receipt["Validation / revision / delivery receipt"]
  receipt --> agent

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  linkStyle default stroke:#8b949e
```

Arrows describe the decided design, not implemented integrations. The receipt arrow is
protocol feedback, not a scheduler UI publishing route. Domain inputs/projections contain
task data; only the presenter maps that data to MRP elements.

## Presentation and Context Contract

The initial surface is **MRP master/detail**, not another GHCP dashboard.

| Location                 | Contents and semantics                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queue: Recommended now   | Eligible actions ordered for the current attention window, with reasons and uncertainty                                                                  |
| Queue: Priority order    | Stable personal importance/order, independent of momentary suitability; source ADO rank stays separate                                                   |
| Persistent Current focus | Explicitly selected human work; selecting a row for inspection does not change focus                                                                     |
| Persistent Next up strip | Recommended step and compact resume context; label **After this step** while focus is active. The next step may remain in the same task or switch tasks. |
| Selected-task header     | Compact resume brief from the same task/step state, not another independently maintained summary                                                         |
| Selected-task detail     | Current human and agent work, next eligible versus anticipated action, plan, done criteria, details, and **Sources**                                     |

Use **Sources** as the UI label; origin is one source subtype. Preserve underlying provenance,
timestamps, confidence, and source versions even if internal validation uses the term evidence.
An anticipated action with unmet prerequisites must not appear as eligible work.

Compact rendering initially means the selected-task header and Next up strip in MRP.
Later it may appear inside the destination session, but only through an actually verified
display-only capability. A canvas or hook does not automatically provide session notes.
No automatic chat turn, prompt submission, or pre-execution blocking gate is permitted.

Task context, generated brief, and Sources are related aspects/views, not hierarchical
stores. They are represented in the scheduler domain store with explicit relationships:

| Aspect/view                                     | Persistence and derivation                                                                                                                                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task context                                    | Durable goals, constraints, decisions/why, accepted completion policy, plan versions, human/agent associations                                                                                                          |
| Generated resume brief                          | Versioned deterministic projection of supplied context and current step facts; retain input references and invalidate after changes. Any prose interpretation comes from the reporting agent/user, not a service model. |
| Source references and bounded retained material | Stable source identities/versions and optionally retained permitted excerpts/snapshots. A pointer does not guarantee the source will remain available.                                                                  |

Use "checkpoint" only for an actual version boundary at a handoff, pause, or meaningful
result. The current task context or its compact rendering is not itself a checkpoint.

SQLite is proposed for this scheduler store, **not a broad migration of MRP JSON state**.
Latest source snapshots, consumer presentation preferences, relay state, and scheduler
history remain different stores/owners. Define retention categories before pruning:
active context, completed-task history, timing events/forecasts, derived briefs, raw retained
source material, and backups. Durations are open; deletion must address derived copies,
and unavailable source content must be visible rather than silently reconstructed.
Do not blindly evict active context or overrides. Maintain referential integrity with
retained version metadata or explicit unavailable/deleted markers. Existing profile and
configuration JSON remain unchanged; no global storage migration is approved.

## Phased Milestones and Acceptance

All AS milestones below are **proposed/not implemented**. AS1 is the first usable slice;
timing history cannot be deferred to a later analytics milestone.

| Milestone                                               | Dependencies                                                              | Scope and concrete acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AS0 — Contracts and capability inventory                | None                                                                      | Choose versioned task/step/report/receipt identities, supported completion predicates, and explicit unknowns. Specify the single presenter module boundary, commit/publication acknowledgements, and revision/recovery contract. Verify one harness's actual payloads and display capabilities. Define retention categories and the policy required before pruning. Document owner boundaries and future feature records; no invented hook fields or automatic execution.                                                                                                            |
| AS1 — Durable model-free queue                          | AS0; M2 local publication acceptance for MRP delivery                     | Ingest structured reports from one existing source/harness; persist task context, rules, user declarations, sources, estimates and timing events. Deterministically compute priority/eligibility and templated resume briefs. The single presenter publishes a read-only MRP queue without a model turn. Duplicate reports are idempotent; invalid rules/conflicting revisions are visible; unknown timing is not zero. Restart preserves state/original forecasts and recovers pending publication without reverting to older revisions. Receipts distinguish saved from published. |
| AS2 — Focus and authoritative controls                  | AS1; M4 interaction roundtrip or separately reviewed equivalent transport | Deliver master/detail, both queue views, Current focus, Next up/After this step, full task detail, and compact header. Priority/order/deferral and explicit focus edits commit to scheduler state and affect recommendations after refresh/restart. Inspecting a task never starts focus. Rejected/stale writes stay unsaved; duplicate events do not repeat changes; source ADO rank is untouched.                                                                                                                                                                                  |
| AS3 — Live single-harness attention loop                | AS1 and AS2; verified AS0 observation contract and presenter recovery     | Normalize run/attention/failure/cancellation/connectivity events through the same durable state and presenter path as reports and UI edits. Refresh without an active model. Update eligible versus anticipated steps, completion rules, attention windows, timing intervals, and brief invalidation. Show post-prompt advice in MRP without blocking or injecting turns. Reconnect/reordering/missing sessions preserve uncertainty; useful supporting work is not discouraged while an agent runs unattended.                                                                      |
| AS4 — Human-engagement focus and optional session brief | AS3; separately verified engagement/display signals                       | Explore opt-in auto-focus from human engagement, never agent background activity or merely inspecting a task. Preserve manual correction and focus stability. Enable in-session compact display only with demonstrated non-executing semantics; otherwise retain MRP fallback. These two capabilities can ship independently if only one is supported.                                                                                                                                                                                                                               |
| AS5 — Multiple harnesses and calibration                | AS3; a second authorized adapter contract                                 | Add namespaced identities and explicit task associations across harnesses. Deduplicate overlapping signals, handle partial connectivity, and compare issued next-attention/execution/outcome forecasts with corresponding actuals. Protect deep work and avoid overlapping runs becoming additive human time. AS4 is not a prerequisite.                                                                                                                                                                                                                                             |
| AS6 — Evidence-led optional intelligence                | AS5 and measured baseline limitations; explicit future decision           | Measure deterministic coverage, clarification burden, and recommendation/brief failures. Continue without a service model if sufficient. Only if evidence warrants it, design a bounded optional model proposal with cost/privacy/fallback evaluation; this milestone does not authorize adding one.                                                                                                                                                                                                                                                                                 |

```mermaid
flowchart TD
  as0["AS0 Contracts and inventory"] --> as1["AS1 Durable model-free queue<br>Timing history starts here"]
  m2["MRP M2 local publication"] --> as1
  as1 --> as2["AS2 Focus and authoritative controls"]
  m4["MRP M4 real interaction roundtrip"] --> as2
  as2 --> as3["AS3 Live single-harness attention"]
  as3 --> as4["AS4 Human engagement / optional session brief"]
  as3 --> as5["AS5 Multiple harnesses and calibration"]
  as5 --> as6["AS6 Optional intelligence decision"]

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  linkStyle default stroke:#8b949e
```

M3 integrations and M10 source-artifact contracts supply reusable inputs, not mandatory
completion gates for every scheduler milestone. Initial reports can use the existing
caller's already-collected context without waiting for all source integrations.

### Cross-Milestone Scenario Gates

Preserve the architecture record's scoped bug-fix, review/re-review, brainstorm, and
archival scenarios. An ended run is not a completed step; a submitted review may finish
the user's contribution without finishing the author's task. Brainstorming does not create
an implementation commitment. Missing sessions are not confirmed deletion or success.

Record original forecasts, revisions, target events, ranges/confidence/basis, and observed
execution/focus/waiting/paused/unknown intervals from AS1. AS3 supplies richer live data,
not a replacement history. Failures and censored runs remain in the ledger.

Test "X needs me now" separately from "X is running unattended"; test supporting
investigations, stale sources, focus protection, dependency impact, and unknown windows.
No recommendation, completion inference, hook, or brief grants authority to launch work,
approve tools, submit prompts, merge, or change source status.

## Relationship to Generic MRP Milestones

The [current MRP milestone list](./2026-11-12-road-map.md#milestones) describes infrastructure
and existing integrations. Its numbering is not a requirement to complete every lower
number before starting an optional application.

| Existing milestone (exact name)                    | Scheduler relationship                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M2 — Local MVP Behavior                            | Foundational publication, freshness/reconnect, app-scoped delivery, and real interactions. AS1 needs the publication path, AS2 needs the authoritative edit path.                                                                                                               |
| M3 — Automation Cockpit Integrations               | Reuse existing ADO/PR/other findings without extra collectors. Not a task-ranking engine and not a gate requiring every integration.                                                                                                                                            |
| M4 — Producer-Authoritative Interactions           | Foundation for persisted scheduler priority/order/deferral edits. Its ADO reorder scenario changes source state; scheduler personal preferences explicitly do not.                                                                                                              |
| M6 — Durable Relay State                           | Scene/keyframe recovery only. Not the task-context, timing, completion, or override database; AS1 domain persistence cannot wait for it or be replaced by it.                                                                                                                   |
| M9 — Copilot App Canvas Consumer                   | Optional alternative MRP rendering client. Not proof of per-session display-only notes, foreground tracking, or automatic focus. Initial MRP Desktop presentation does not depend on it.                                                                                        |
| M10 — Automation Artifacts and Personal Task Queue | Reuse source snapshot identities, freshness, and preservation constraints. Its ordinary orchestrator and client-private final queue deliberately differ from this model-free service and authoritative bidirectional overrides. Do not implement both as competing authorities. |

The generic roadmap's milestone scope does **not** currently schedule the complete Attention
Scheduler. A discoverability link is not a new generic MVP requirement. Before AS2,
reconcile affected [personal-task ownership records](../features/cross-component/2026-11-12-personal-task-queue/)
and [interaction contracts](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
with the chosen application implementation; preserve the old overlay-only design as an
explicit alternative rather than silently treating it as scheduler persistence.

## Verified Foundations and Operational Gates

Source inspection on 2026-11-26 establishes foundations, not scheduler support:

- `registerPublicationTool` exposes `mrp_upsert_scene_fragment`
  ([server.ts:120](../../packages/mrp-mcp-service/src/server.ts#L120)).
- `api.sendInteractionEvent` rejects explicitly because producer routing is not implemented
  ([preload/index.ts:35](../../packages/renderer-sdks/electron/src/preload/index.ts#L35)).
- `ELECTRON_CAPABILITIES.supportedInteractions` is still `["navigate"]`
  ([capabilities.ts:10](../../packages/renderer-sdks/electron/src/shared/capabilities.ts#L10)).
- The relay consumer message handler serves `request_keyframe`, not general owning-producer
  interaction routing ([server.ts:252](../../packages/mrp-relay/src/server.ts#L252)).

The [official hooks documentation](https://docs.github.com/en/copilot/concepts/customizations/hooks),
read 2026-11-26, confirms App support for repository and plugin hooks. It explicitly warns
that the listed CLI/cloud events and payloads do not necessarily work unchanged elsewhere.
Exact App event payloads, foreground/engagement, archive, and display-only signals remain
to verify. Hooks run commands and can block execution: any future observation hook must
only record bounded sanitized observations, never gate/approve work, and must avoid waiting
for scheduler or publication network calls. Hook availability does not establish a passive
in-session rendering API.

AS0 must specify private store location, authorization, safe source access, migrations,
retention/deletion and visible errors. Before AS2/AS3, specify atomic commit versus
publication failure recovery, stale-frame rejection, and saved-but-not-yet-rendered states.
No runtime validation of these proposed features is claimed by this documentation change.

## Next Design Decisions

Select the working name; define report/receipt schemas and supported
completion predicates; verify the first harness; choose the optional app workspace and
scheduler-only store; specify the decided presenter module's lifecycle and recovery;
then write owner-mapped feature contracts as implementation begins.
Use the existing [integration preservation guide](../setup/2026-11-12-automation-integration-guide.md)
for future setup work. New source collection, broad MRP persistence migration, autonomous
execution, and model integration are not part of the first usable slice.
