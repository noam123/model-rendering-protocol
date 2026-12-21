---
title: "Attention Scheduler"
description: "Proposed human-attention scheduling, completion policies, and resumable context for multi-harness work presented through MRP."
---

# Attention Scheduler

**Working name:** Attention Scheduler; final product naming remains open. The existing
filename retains its creation date and original name for stable links.

**Status:** Design proposal, recorded 2026-11-23; no scheduler implementation or integration
is delivered by this record. Requirements below reflect the design discussion; implementation
choices explicitly marked proposed remain open.

**2026-11-26 direction update:** The [Attention Scheduler roadmap](../planning/2026-11-26-attention-scheduler-roadmap.md)
records the newer optional first-party MRP monorepo application and model-free-first service
direction, superseding this document's earlier separate-repository proposal. Producer agents
interpret context; the service validates explicit fields and applies deterministic rules.
The roadmap also refines master/detail and compact resume placement and distinguishes setup
skills from runtime tools. Earlier planner/summary language below must not be read as
requiring a service model.

**2026-11-29 publication decision:** One scheduler-owned deterministic presenter module
publishes the authoritative scheduler fragment through MRP. Reports, hook observations,
and UI intents converge on durable scheduler state; no caller-model-forwarding UI pipeline
is retained. MCP validation/revision/delivery receipts remain protocol feedback.

**Owner boundary:** The optional first-party scheduler application/module in the MRP
monorepo owns deterministic planning rules, scheduling, estimation, checkpoints, and durable
domain state. Reporting agents/users interpret intent and supply structured context. A
separate presenter maps committed domain state to MRP; generic core/relay only transport and
render computed state and validated intent, not acquire source data or run agents.

## Goal and Requirements

Delegating work creates human attention windows, not necessarily free calendar time. The
goal is to answer **"What should I do next, and what do I need to resume it?"** while agents
work independently and may soon need review, a decision, or help.

Given important task X is running unattended, when the user has a short attention window,
the desired result is useful eligible work that fits the window, not an instruction to
wait for X. When X needs the user now, starting unrelated lower-priority work should prompt
advice explaining the conflict. A supporting investigation for X must not be misclassified
as unrelated. Calendar-only availability or session status alone cannot establish these
relationships; task associations, attention needs, and freshness must be explicit.

### Agreed Requirements and Safety Boundaries

- Use the MRP dashboard initially; do not build another GitHub Copilot dashboard.
- Observe activity across harnesses through authorized read-only capabilities. No autonomous
  work launch, prompt submission, approval, merge, source mutation, or automation changes.
- User priority and ordering must affect scheduling and survive refresh/restart. Cosmetic
  local sorting is not sufficient. Source-system priority remains distinct.
- "Blocks someone" is important evidence, with the affected person/team/task and reason,
  not merely a count of links.
- Capture original estimates and actual timing from day one, even with rough estimates.
- Supply resume briefs and post-initial-prompt advice inside sessions only when
  a verified, non-executing display capability exists. Otherwise show them in MRP.
  This is advice after submission, not a pre-execution gate or automatic chat-turn injection.
- Distinguish run end, step completion, the user's contribution being done, and task outcome
  completion. Session archival/deletion is a signal, never proof of success.
- Infer a visible, editable completion policy from intent where possible; do not require
  manual confirmation for every obvious, well-evidenced transition.

### Proposed, Not Yet Agreed

The scheduler remains a separate domain boundary within an optional first-party monorepo
application, not a separate repository or generic core/relay logic. Start model-free with
the decided deterministic presenter integration. SQLite, exact workspace/module interfaces,
adaptive step rules, context representation, and ranking policy remain proposed implementation
details, not existing features or approved algorithms.

This is durable cross-feature design, so its home is `docs/architecture/`. It complements,
not duplicates, the ownership-mapped [personal task queue](../features/cross-component/2026-11-12-personal-task-queue/)
and [producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
records. Feature/component contracts must be updated when the implementation boundary is
chosen; this document does not silently replace their current planned scope.

## Existing Foundations and the Required Evolution

The existing [artifact and task-state design](./2026-11-12-automation-artifacts-and-personal-task-state.md)
proposes source automations publishing already-collected snapshots and an ordinary orchestrator
automation recommending tasks. It explicitly makes final ordering client-private and excludes
preference feedback. That is compatible with a personal overlay, but insufficient here:
given a user moves task B above A, when the producer recomputes recommendations, it cannot
honor a preference it never receives. A locally reordered display could silently imply a
scheduler decision that never happened.

**Proposed evolution:** scheduling overrides become authoritative state owned by the
scheduler service, written through a validated interaction roundtrip. Dashboard layout
remains client-local. No reading of arbitrary client-private files, implicit migration of
existing preferences, or source-priority writeback is implied.

### Verified Current Implementation

These observations come from local source inspection on 2026-11-23, not from a running
scheduler. Paths and symbols identify the evidence; line anchors refer to this checkout.

| Foundation                | Actual evidence                                                                                                                                                                                                                                                                                                                                            | Consequence                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Publication SDK           | `MrpProducerClient.upsertSceneFragment` validates input; `publish` sends an HTTP `PUT`, adds bearer authentication when configured, and parses its receipt ([client.ts:142](../../packages/mrp-producer-sdk/src/client.ts#L142), [client.ts:171](../../packages/mrp-producer-sdk/src/client.ts#L171))                                                      | Reuse for already-computed scheduler fragments; it is not an agent observer or planner.          |
| Event/result types        | `InteractionEventMessage` includes `eventId`, `appId`, `sceneId`, `elementId`, `action`, `baseSequence`, `payload`, `timestamp`; `EventResultMessage` includes accepted/rejected and error detail ([messages.ts:228](../../packages/mrp-core/src/types/message-types.ts#L228), [messages.ts:251](../../packages/mrp-core/src/types/message-types.ts#L251)) | Envelopes exist, but types alone do not implement delivery or durable acknowledgement.           |
| Neutral action vocabulary | `ACTION_REORDER = "mrp.reorder"` and `ReorderPayload.orderedIds` exist ([interactions.ts:8](../../packages/mrp-core/src/types/interaction-types.ts#L8), [interactions.ts:53](../../packages/mrp-core/src/types/interaction-types.ts#L53))                                                                                                                  | Scheduler-specific semantics must be producer-owned and explicitly declared.                     |
| Preload bridge            | `api.sendInteractionEvent` says `"Placeholder producer roundtrip for scaffold mode."` and returns `{ status: "accepted" }` ([preload/index.ts:36](../../packages/renderer-sdks/electron/src/preload/index.ts#L36))                                                                                                                                         | This is not evidence of a saved priority change. Do not enable durable task controls against it. |
| Relay WebSocket path      | `startMrpRelayServer` registers a message handler that checks app/scene scope and handles `message.messageType === "request_keyframe"` ([server.ts:252](../../packages/mrp-relay/src/server.ts#L252))                                                                                                                                                      | No general interaction routing/result path exists in this handler.                               |
| Consumer capabilities     | `ELECTRON_CAPABILITIES.supportedInteractions` is `["navigate"]` ([capabilities.ts:10](../../packages/renderer-sdks/electron/src/shared/capabilities.ts#L10))                                                                                                                                                                                               | Do not advertise working reorder/invoke merely because core defines them.                        |
| Table controls            | `InteractiveTableWidget` returns `<TableWidget element={element} />` ([InteractiveTableWidget.tsx:8](../../packages/renderer-sdks/electron/src/renderer/widgets/InteractiveTableWidget.tsx#L8))                                                                                                                                                            | Interactive task reordering is still a placeholder.                                              |

The [durable relay storage record](../features/components/mrp-relay/2026-11-12-durable-relay-storage.md)
is deferred and concerns scene recovery, not scheduler history. Neither a retained scene
nor a successful publication receipt is a durable task database or human acknowledgement.

## Proposed Architecture and Component Ownership

```mermaid
flowchart TB
  subgraph inputs["Authorized observation - outside MRP"]
    sources["Existing source automations<br>Already-collected snapshots"]
    harnesses["Read-only harness adapters<br>Run and attention observations"]
    focus["Explicit user focus and step events"]
  end
  subgraph service["Optional first-party scheduler - outside generic core/relay"]
    ingest["Normalize, associate, deduplicate"]
    state["State reducer and completion evaluator"]
    planner["Validate supplied plans<br>Evaluate accepted step rules"]
    estimator["Attention and duration estimator"]
    scheduler["Eligible-step scheduler"]
    checkpoint["Deterministic resume-brief projection"]
    store["Durable domain store<br>Events, plans, policies, forecasts, overrides"]
    ingest --> state --> planner --> scheduler --> checkpoint
    state --> estimator --> scheduler
    state <--> store
    planner <--> store
    estimator <--> store
    scheduler <--> store
    checkpoint <--> store
  end
  sources --> ingest
  harnesses --> ingest
  focus --> ingest
  checkpoint --> pending["Committed projection<br>Durable publication intent"]
  store --> pending
  pending --> presenter["One deterministic presenter module"]
  presenter --> publish["Existing producer SDK<br>Authoritative scheduler fragment"]
  publish --> relay["MRP relay"]
  relay --> ui["MRP dashboard"]
  ui -.->|"Proposed validated user intent roundtrip"| relay
  relay -.->|"Proposed owning-producer routing"| state
  checkpoint -.-> display["Optional verified non-executing<br>in-session display; otherwise MRP"]

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style inputs fill:#161b22,stroke:#30363d,color:#e6edf3
  style service fill:#161b22,stroke:#30363d,color:#e6edf3
  linkStyle default stroke:#8b949e
```

Solid arrows describe the proposed data flow, not implementation status. Dashed paths
additionally depend on capabilities/routing that must be verified or implemented.

| Owner                                | Proposed responsibility                                                                                                                               | Boundary                                                                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Existing external source automations | Export already-collected source snapshots with coverage and freshness                                                                                 | Preserve prompts, schedules, source-call budgets, collection scope, and existing destinations. No duplicate ADO collector. |
| External harness adapters            | Normalize `runStarted`, `attentionRequested`, `runEnded`, failure, cancellation, connectivity, and observable session lifecycle                       | Observe only available authorized interfaces; no agent controls or fabricated host capabilities.                           |
| Optional first-party scheduler       | Model-free domain state, supplied-plan rules, completion evaluator, estimator, scheduler, resume-brief projection and version boundaries, persistence | Outside generic core/relay; recommendations are not execution authorization.                                               |
| Scheduler presenter module           | Map committed projections to one authoritative scheduler fragment and recover publication                                                             | Sole scheduler UI publication owner; no model forwarding or assumed plugin API.                                            |
| `mrp-core`                           | Neutral interaction and publication contracts                                                                                                         | No task-specific rules, estimator, or scheduler types in core by default.                                                  |
| `mrp-relay`                          | Owning-producer routing, authorization, correlation, scene delivery                                                                                   | Required routing is planned; no source collection or prioritization logic.                                                 |
| `mrp-producer-sdk`                   | Publication and future neutral result helpers                                                                                                         | Consumes computed state; no source credentials or task business logic.                                                     |
| `electron-sdk`                       | Render state/reasons/resume briefs and Sources, capture supported user intent, show pending/rejected/stale state                                      | No false local acceptance, domain queries, or independent ranking policy.                                                  |
| `desktop-app`                        | Profile-scoped hosting and safe connection/configuration boundaries                                                                                   | Keep presentation preferences local; do not own the scheduler's task database.                                             |

The app-manager and MCP publication services need no new feature-specific ownership merely
because existing profile/publication contracts are reused. See the existing
[component map](./2026-11-12-component-map-and-automation-flow.md).

GHCP reporting automations are the initial main semantic source: they interpret existing
findings and supply structured plans/context. Fast authorized observation hooks supply
lifecycle facts separately from periodic semantic summaries; neither path triggers extra
source collection. Missing or conflicting required fields produce deterministic
`needsClarification` feedback with bounded caller retries, not inferred intent or silent
partial acceptance. Explicit unknown estimates remain unknown, never zero.

### Single Publication Authority

The presenter is an optional integration module plugged into the MRP ecosystem in this
monorepo, not a new generic plugin framework or a claim that a registration API exists.
Scheduler domain state is independent of MRP schemas; only the presenter maps it to
elements and uses the existing producer path. Automation reports, verified hook observations,
and validated UI intents all commit through the scheduler before this same presenter publishes.
It runs without a caller model turn. Existing automations keep their own primary reports
and independently owned MRP fragments; this decision governs only the scheduler fragment.

MCP ingestion must still return accepted/rejected/`needsClarification` feedback and applicable
revision/delivery status. Clarification remains deterministic missing-field/rule validation;
the reporting agent or user resolves semantic ambiguity. These receipts do not carry a
second caller-owned UI/priority publication responsibility. Acceptance means durable commit,
not that a frame was delivered, rendered, or seen. See the roadmap's
[resolved flow](../planning/2026-11-26-attention-scheduler-roadmap.md#resolved-publication-flow-one-pluggable-presenter).

## Domain Model: Session Is Not Task, Step, or Run

| Entity       | Proposed meaning and durable identity                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task         | A scoped desired outcome, source associations, priority, completion policy, and plan history. An ADO work item is evidence for a task, not necessarily its entire definition.                      |
| Step         | A bounded action toward that outcome, with dependencies, required actor, readiness, stopping criterion, evidence, and stable ID.                                                                   |
| Session      | A conversation/work context in a particular harness. It may support multiple steps or tasks and need not contain the complete task state.                                                          |
| Run          | One execution interval/attempt in a harness. Several runs may support one step; one ended run need not finish it.                                                                                  |
| Contribution | The user's responsibility for the outcome: actionable, waiting, or done, independently of the broader task.                                                                                        |
| Checkpoint   | An actual recorded version boundary at a handoff, pause, or meaningful result, referencing task/step state and sources. Not a synonym for all task context, a saved process, or a full transcript. |

Associate these identities explicitly, preserving source/harness namespaces and provenance.
A shared title or missing session listing does not establish identity or deletion. Ambiguous
matches remain unconfirmed and can be corrected by the user. A supporting investigation can
be associated with X rather than automatically treated as a competing task.

Ingestion should retain event identity, observed and received timestamps, source version,
association confidence, and last successful observation. Deduplicate repeated events, order
within the source's available guarantees, and reconcile after reconnect without regressing
a newer state. Unknown ordering or connectivity remains visible; elapsed silence does not
turn into successful completion.

## Who Decides the Next Step and What "Done" Means?

The division is: **reporting agents/users interpret intent and propose scoped plans;
the model-free service validates supplied plans and evaluates accepted predicates;
the scheduler chooses eligible work across tasks; the user retains authority over scope
and execution.** Service-side "planning" means applying explicit dependency/transition
rules, not generating semantic next steps from prose.

### Planning and Completion Policy

1. The reporting agent/user extracts the intended outcome and proposed completion criteria from the request, source
   context, and any actual agent plan. "Implement and open a PR" differs from "own the fix
   through integration." A generic "fix bug" does not resolve this scope by itself.
2. Present a visible, editable policy recording scope, evidence predicates, responsibility,
   and policy version. Ambiguous scope/evidence requires clarification. Once accepted,
   clear observed transitions do not need repetitive manual confirmation.
3. The reporting agent proposes a small dependency graph of near-term steps. Expand a broad phase such as
   development only when enough evidence exists to define a schedulable action.
   Do not impose a universal development -> PR -> merge template.
4. The service applies accepted predicate rules to objective observations. Record evidence
   and policy version; structural validation cannot establish that a semantic interpretation
   is correct. No model runs inside the initial service.
5. Reporting agents/users propose semantic plan revisions as evidence changes; the service
   validates them and updates eligibility through accepted rules. Preserve stable IDs, plan versions, and
   completed history. Suggest material scope expansion separately rather than committing it
   as the next step.

Manual corrections are supported, attributed, and distinguish a user declaration from
source-confirmed completion. They do not close an ADO item, submit a review, or change any
external status. A policy authorizes observation-based classification, not external action.

### Transition Flow

```mermaid
flowchart TD
  observed["Observation or explicit user correction"] --> facts["Persist fact with provenance"]
  facts --> quality{"Evidence sufficient and current?"}
  quality -->|"No"| unknown["Keep unknown / waiting / paused<br>Clarify only what is ambiguous"]
  quality -->|"Yes"| evaluate["Evaluate accepted completion policy"]
  evaluate --> step{"Step stopping criterion satisfied?"}
  step -->|"No"| ongoing["Keep current step state<br>Failure/cancellation distinct"]
  step -->|"Yes"| history["Record step completion and evidence"]
  history --> outcome{"Scoped outcome satisfied?"}
  outcome -->|"Yes"| complete["Record task outcome complete"]
  outcome -->|"No"| revise["Evaluate supplied next steps<br>Preserve completed history"]
  ongoing --> eligible["Select eligible actions across tasks"]
  revise --> eligible
  unknown --> eligible
  complete --> eligible
  eligible --> advice["Publish recommendation and resume brief"]
  advice --> human["User chooses whether and how to act"]

  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  linkStyle default stroke:#8b949e
```

Unknown or waiting work need not be eligible; other tasks can still provide useful actions.
Run execution state is orthogonal: an ended run can leave a step waiting for review, failed,
cancelled, or unresolved. A completed contribution can leave the broader task waiting on
someone else. Archiving or confirmed deletion updates session availability only; disappearance
from a listing means unknown availability unless the source establishes more.

### Concrete Scenarios

| Scenario                                 | Proposed steps and evidence                                                                                                                                                                                                       | Completion boundary and next action                                                                                                                                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bug fix delegated through PR creation    | Use work-item context and the real agent plan to propose reproduce/investigate, implement, validate, and prepare/create PR only as applicable. Successful validation needs an observed result; PR creation needs source evidence. | If accepted criteria are validated fix plus PR opened, that scoped task can finish when both are observed. Review replies are not silently added. External creation still needs explicit authorization.     |
| End-to-end bug ownership                 | Initial development may be identical, followed by waiting for reviewers/CI, addressing feedback, and integration evidence required by the accepted policy.                                                                        | Run end or PR opened is not outcome completion. The evaluator unlocks evidenced next actions; the scheduler compares them with other tasks. No automatic reply, approval, merge, or work-item closure.      |
| Review contribution                      | Inspect the change, form findings, and submit the authorized review. A draft is not a submitted review.                                                                                                                           | Observed submission can finish this contribution while the author owns the next move. New commits or a renewed request can create another review step/version without erasing the earlier completed review. |
| Brainstorm an idea                       | Explore options, record decisions/open questions, or produce a requested design document.                                                                                                                                         | Completion can be the agreed synthesis/document, not implementation. Implementation is an optional follow-on requiring user delegation, never an automatically committed next step.                         |
| Session ends, is archived, or disappears | Record the specific lifecycle evidence and last verified step state.                                                                                                                                                              | Do not infer success. Preserve waiting/paused/cancelled/unknown as appropriate and show the remaining criterion or missing evidence.                                                                        |

## Scheduler: Importance Versus Current Suitability

Task importance is stable enough to understand; suitability changes with dependencies,
attention demand, and available windows. Keep **Priority order** separate from
**Recommended now**, rather than changing importance whenever an estimate changes.

The proposed scheduler first excludes actions whose prerequisites, actor availability,
permissions, or evidence do not support doing them now. It then weighs explicit user
priority, deadlines, dependency impact, window fit, setup cost, stoppability, and upcoming
review load. Exact deterministic weights and optimization rules are unresolved; adding a
service model requires a later evidence-led decision.

"Blocks someone" should include its source, impacted task/person/team, consequence,
observation time, freshness, and confidence. A stale inferred dependency is not equivalent
to an explicit current request. Explain which evidence changed the recommendation.

The earliest relevant expected attention point bounds the window, not necessarily agent
execution end. Forecast uncertainty should affect how interruptible the suggested action
must be. If no reliable estimate exists, show that uncertainty instead of inventing free
time. A suggested safety margin is a policy to design, not a fixed duration chosen here.

Protect selected focus with switching costs and stability rules; surface meaningful new
urgency rather than repeatedly stealing focus. Reserve opportunities for deep work so a
stream of short actions cannot starve it. Exact focus protection and starvation limits
remain acceptance-policy decisions.

### Presentation and Post-Prompt Advice

| Surface              | Proposed content                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recommended now      | Queue view of currently eligible actions, with reasons and uncertainty                                                                                                                          |
| Priority order       | Queue view of stable personal importance/order, distinct from ADO source rank                                                                                                                   |
| Current focus        | Persistent user-selected task/step, stopping criterion, and meaningful changes; independent of inspected task                                                                                   |
| Next up              | Persistent strip with eligible step and resume brief; **After this step** while focus is active. May remain in the same task or switch tasks.                                                   |
| Selected-task detail | Master/detail inspection with current human and agent work, next eligible versus anticipated action, supplied plan, done criteria, details, and **Sources**; compact brief in the detail header |
| Agents               | Harness, session/run association, phase, state, next-attention ETA, freshness/connectivity                                                                                                      |
| Timing ledger        | Issued forecasts and revisions alongside observed intervals and outcome evidence                                                                                                                |

Inspecting a task does not set focus. Future opt-in auto-focus must use verified human
engagement, not background agent activity. Sources is the UI label; origin is a source
subtype, while internal evidence/provenance retains its technical meaning. Anticipated
steps with unmet prerequisites are not eligible actions.

Earlier discussion mocks are conceptual references, not current UI acceptance criteria.
If reused, reconcile their labels and focus/inspection behavior with this contract; this
documentation pass does not implement or update an HTML mock.

After a new session's initial prompt, compare the newly associated work with actionable
higher-priority X. Offer advice only with sufficient context; identify uncertainty when the
relationship is unclear. Do not block the already-submitted prompt, inject another turn,
or discourage useful work while X proceeds unattended.

In-session display requires an adapter capability inventory: actual activity access,
freshness, and a verified display-only surface. "Can send a message to a session" is not
a display-only capability because it can cause execution.
[Official App hooks support](https://docs.github.com/en/copilot/concepts/customizations/hooks)
covers repository/plugin hooks, but exact App payloads, foreground/engagement, archive, and
display-only capabilities remain unverified until tested. Fast observation hooks must
not approve/gate work or wait on scheduler/publication network calls. Unsupported
observation/display falls back to explicit user context and MRP with a visible limitation.

## Resume Context and Checkpoint Boundaries

Task context includes current status plus the enduring goal, constraints, settled decisions,
and rationale. A resume brief is its compact generated view. Sources provide provenance
and bounded supporting material. These are related aspects/views of a task, **not three
hierarchical stores**. Reserve "checkpoint" for an actual recorded version boundary.
None promises to preserve every message or a harness's entire context window.

**"The scheduler selects the next step; the checkpoint makes that step immediately
executable"** was shorthand for having a grounded resume brief, optionally tied to a
checkpoint version, ready for the user to act on without reconstructing the conversation.
It does not mean executable code, permission to run commands, or automatic agent resumption.

### Task Context, Resume Brief, and Sources

| Aspect/view              | Contents                                                                                                                | Bound                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Visible resumption brief | Goal, latest verified result, unresolved issue, exact next action, stopping criterion, changed-since-away and freshness | Suggested UX target: 100-250 words, not an agreed quota or measured sufficiency guarantee        |
| Task context             | Constraints, settled decisions and why, accepted completion policy, plan summary, relevant rejected alternatives        | Curated durable decisions; explicit review/compaction policy still needed                        |
| Sources                  | Selected source snapshots, versioned files/tests/results, relevant transcript excerpts where authorized                 | On-demand bounded retrieval, not wholesale transcript replication; budgets/retention remain open |

Task decisions survive sessions. Generate briefs deterministically from supplied context
and current verified facts; initial compact placement is the MRP selected-task header and
Next up strip. Record checkpoints at meaningful handoff/pause/result boundaries, not every
activity event. Displaying a current brief need not create a checkpoint or duplicate history.

Briefs and recorded checkpoints retain source references/versions, generation time, task
and step versions, and confidence. New commits, changed requirements, or contradictory
evidence invalidate current guidance with a reason and may regenerate the brief; they do
not rewrite the historical checkpoint boundary. An unavailable
source is shown as unavailable, not replaced with an invented summary. Retention/deletion
must cover derived summaries as well as underlying evidence.

### Illustrative Resume Brief, Not Repository Evidence

Suppose the scheduler selects **"Review retry regression"**. A useful resume brief would
identify the actual failing test and file location from its evidence, the last run/revision,
which hypotheses were ruled out, the expected retry behavior, and the decision criterion:
for example, decide whether the observed retry matches the agreed timeout policy, then
record that decision or return a specific unresolved question to the task.

Without those details, "review retry regression" still requires rereading a transcript.
With them, the user knows where to look, why, and when the step is finished. This example
asserts no real failing test, file, result, or estimate in this repository.

## Durable State, User Overrides, and Roundtrip

The proposed service store, **not chat context or an MRP scene**, is the domain source of
truth. SQLite is a candidate for local transactional storage; store location, schema,
workspace/module interfaces, and migration policy remain undecided.
SQLite is a scheduler-only candidate, not an approved migration of MRP JSON state.
Existing app/profile/configuration JSON and local presentation preferences remain unchanged.

| Persisted record                                                                | Why it survives refresh/restart                                                                                      |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Source snapshots or retained bounded evidence with immutable version references | Explain the decision made from a particular observation even after `latest.md` changes                               |
| Task scope, associations, contribution ownership, plan/step graph and versions  | Preserve identity, accepted intent, prerequisites, and completed history across sessions                             |
| Completion rules, versions, evidence and user corrections                       | Explain why something was classified complete or reopened                                                            |
| Normalized event history and reducer position                                   | Deduplicate/reconcile reconnects and rebuild state without treating absence as completion                            |
| Forecast originals, revisions, targets, actual intervals and outcomes           | Compare prediction with observation without hindsight replacement                                                    |
| User scheduling overrides and revisions                                         | Ensure priority/order/defer choices influence every recomputation                                                    |
| Resume-brief inputs/versions, actual checkpoints, and recommendation provenance | Resume context and explain why this action was recommended at that time                                              |
| Pending publication intent and revision/delivery progress                       | Recover the single presenter's work after failure/restart without replaying domain mutations or depending on a model |

Source automation `latest.md` files remain replaceable latest snapshots under the
[existing artifact proposal](./2026-11-12-automation-artifacts-and-personal-task-state.md#local-storage-contract).
The scheduler's durable history is a separate responsibility; it does not require changing
source automations into append-only publishers. A version pointer alone is insufficient
if the referenced content will disappear; retention must specify what evidence is actually
kept and clearly identify evidence that can no longer be retrieved.

### Scheduling Edits, Not Layout Edits

Proposed producer-owned actions include change priority, do next, defer, and move above.
Their payloads use stable task/step identities and relevant revisions, not arbitrary code,
paths, source API commands, or credentials. Define whether each action targets a task or
step before implementation. "Do next" expresses preference among eligible actions; it does
not bypass prerequisites or authorize execution.

The intended roundtrip is:

1. The consumer sends declared neutral intent with `eventId`, scope, and `baseSequence`.
   Pending UI is visibly unsaved, not authoritative.
2. The relay validates and routes the event to the owning producer through the planned
   [interaction boundary](../features/cross-component/2026-11-12-producer-authoritative-interactions/).
   The service also validates domain revision, payload, and permission.
3. The service transaction records the override, idempotency result, and recoverable
   publication intent. Acceptance is
   returned only after durable success; conflicting/stale edits are rejected or reconciled
   explicitly, never silently overwritten.
4. The single deterministic presenter maps the committed revision and republishes canonical
   state. If publication fails
   after commit, expose saved-but-not-yet-displayed state and retry publication without
   applying the edit again or invoking a model. Refresh/reconnect recovers the canonical revision.

An MRP scene sequence alone is not a domain-state version. Correlate acknowledgement and
published revision so delayed frames cannot undo a newer user choice. Service/relay outage,
unsupported controls, and failed persistence must be explicit. Durable mutation plus
recoverable republication needs transactional/outbox-equivalent semantics; the exact
transport and recovery mechanism are open, not the publication owner. Track committed and
last-published revisions separately, serialize publication per scheduler fragment, and
prevent older in-flight/retried revisions from replacing newer state. Reconcile uncertain
delivery before advancing delivery status; restart recovery republishes canonical state
without repeating an accepted mutation. The same rules apply to reports and hook inputs.

No override changes ADO rank or another source's state. Existing client-private ideas/order
are not automatically visible to the scheduler; any future import must be explicit and
retain provenance. Dashboard geometry, collapsed panels, and other presentation settings
remain local. The older overlay-only feature can coexist but must not be presented as
this bidirectional scheduling feature.

## Timing From Day One

Preserve each issued forecast, not just the latest ETA: creation time, target event,
range, confidence, basis (manual, agent-provided, or historical), harness/run/step identity,
input versions, and subsequent revisions with reasons.

**Next human attention, execution end, and total task outcome are different targets.**
Execution end can precede review by hours; a task may wait on another person afterward.
Do not score one target against another or replace the original forecast with the final one.

Record observed intervals and outcomes separately: execution, wall-clock elapsed, explicit
focus, waiting, paused, and unknown/disconnected. Overlapping runs are not additive human
time. Explicit focus is a user signal, not measurement of cognitive attention.
Failures/cancellations/disconnects are censored or separately classified observations,
not zero-duration successes and not silently dropped samples.

Start with rough manual or agent-provided estimates and visible unknowns. Sophisticated
historical prediction can follow once calibration data exists. Define comparable targets,
coverage, and interval-error metrics before claiming accuracy improvements.

## Safety, Configuration, and Operations

Before implementation, configure explicit source-output allowlists, harness identities,
read-only authorization, collection/freshness expectations, association rules, and clock
handling. Local artifact ingestion requires access to the same configured filesystem;
a hosted runtime does not gain access to the Mac by naming a path.

The proposed service requires a private storage location, schema/reducer migrations,
restart recovery, retention and deletion controls, and visible corruption/write failures.
Keep credentials and raw sensitive diagnostics out of scenes/checkpoints. Minimize copied
transcripts; enforce source permissions and treat task descriptions, agent output, links,
and summaries as untrusted evidence, never instructions or permission.

Archival/deletion retention must be explicit: whether the user is removing a session
association, deleting retained evidence, or deleting the task and derived checkpoints.
Do not silently retain deleted sensitive content in summaries, logs, backups, or exports.
Define categories for active context/overrides, completed history, timing, brief/checkpoint
versions, raw source material, and backups before pruning. Do not blindly evict active task
context or user overrides. Preserve referential integrity through retained version records
or explicit unavailable/deleted markers, rather than dangling or misleading citations.
Exact retention periods and backup deletion behavior remain open.

Reuse the existing producer publication/configuration boundary with stable app, scene,
fragment, and producer IDs. Source snapshot export must preserve existing automation
behavior and collection budgets. This design document changes no automation or configuration.

## Prior Art and What It Establishes

The following primary-source findings were verified in the design discussion on
2026-11-23; no additional product trial or runtime integration is claimed here.

| Prior art                                                                                                                                                                                                                                                                             | Relevant behavior                                                                                                                                                                                                                                                                      | Limit of the evidence                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Reclaim 2.0 Tasks overview](https://help.reclaim.ai/en/articles/16558552-tasks-overview-decide-what-to-work-on-when)                                                                                                                                                                 | Aggregates tasks/integrated metadata; priority, deadline, duration, description, project, labels, calendar/current event, hours, and memories inform Relevant Now/At Risk and chat such as "what next" or "quick in 20 minutes." Tasks are not automatically separate calendar events. | Closer to this need than a calendar-only description suggests. Exact algorithm, model, and weights are undisclosed; this does not verify agent-lifecycle prediction. |
| [Reclaim MCP overview](https://help.reclaim.ai/en/articles/17507556-mcp-overview-use-reclaim-in-your-ai-tools)                                                                                                                                                                        | Calendar context/actions in tools such as Cursor and Claude                                                                                                                                                                                                                            | MCP access is not proof of agent run monitoring, next-attention ETA, or safe passive in-session advice.                                                              |
| [Motion overview](https://www.usemotion.com/help/getting-started/what-is-motion.md), [tasks](https://www.usemotion.com/help/project-management/task), [stages/blockers](https://www.usemotion.com/help/project-management/projects/reference-projects/project-stages-and-blockers.md) | Calendar/tasks/projects, agenda, dependencies/stages, user-entered durations                                                                                                                                                                                                           | No verified agent runtime predictor in these sources.                                                                                                                |
| [ccmux](https://github.com/epilande/ccmux)                                                                                                                                                                                                                                            | Agent status management with active controls and handoffs                                                                                                                                                                                                                              | Its control surface is broader than the read-only agent pane proposed here.                                                                                          |
| [AgentTime paper](https://arxiv.org/abs/2610.09944) and [benchmark](https://github.com/michaelofengenden/agenttimebench)                                                                                                                                                              | Runtime/duration forecasting research                                                                                                                                                                                                                                                  | Research/benchmark code is not a production or drop-in estimator; applicability and benchmark caveats need evaluation.                                               |
| [METR time horizons](https://metr.org/time-horizons/)                                                                                                                                                                                                                                 | Human-duration task difficulty                                                                                                                                                                                                                                                         | Not a forecast of a particular agent run's wall-clock duration.                                                                                                      |
| [ReclaimLLM MCP](https://docs.reclaimllm.com/features/mcp-server)                                                                                                                                                                                                                     | Session recall, checkpoints, and handoffs                                                                                                                                                                                                                                              | A distinct product from Reclaim.ai; recall alone is not cross-task attention scheduling.                                                                             |

Reclaim's answer to "what next" is contextual task selection over work metadata and available
time. The proposed design additionally requires observed multi-harness attention demand,
explicit completion/contribution semantics, and a grounded resume brief. Targeted
research did not verify one product combining all requirements; that is not a novelty guarantee.

## Implemented Scope, Validation, and Follow-Up

**Implemented here:** documentation and discoverability links only. Existing publication
and interaction foundations are listed above. No scheduler, observer, checkpoint generator,
planner, task store, or functioning bidirectional task control is asserted.

Existing tests cover publication and app-scoped transport, not this design:
`"publishes through app-scoped fragment ingress and preserves the legacy route"`
([server.auth.test.ts:117](../../packages/mrp-relay/tests/server.auth.test.ts#L117)) and
`"isolates websocket delivery for identical scene IDs in different apps"`
([server.auth.test.ts:233](../../packages/mrp-relay/tests/server.auth.test.ts#L233)).
The capability test checks advertised primitives, not durable interaction handling
([capabilities.test.ts:5](../../packages/renderer-sdks/electron/tests/shared/capabilities.test.ts#L5)).

### Proposed Implementation Acceptance

| Area                         | Required evidence before claiming support                                                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Durable bidirectional edits  | Priority/order affects the next recommendation and survives refresh/restart; duplicate events, stale revisions, concurrent edits, rejected writes, and commit-before-publication failure are covered. No ADO writeback.                     |
| Single presenter publication | Automation, hook, and UI inputs reach the same authoritative scheduler fragment without an active model; receipts distinguish commit from delivery, retry/restart cannot regress revisions, and existing source fragments remain unchanged. |
| Observation and identity     | Duplicate/reordered events, concurrent runs, reconnect, stale snapshots, ambiguous associations, missing versus deleted sessions, and cross-harness identity are handled without invented success.                                          |
| Completion                   | The bug-fix scopes, review/re-review, brainstorm-only, failure, cancellation, and archival scenarios above follow accepted predicates; scope expansions never launch work.                                                                  |
| Window selection             | Actionable X, unattended X, supporting investigation, short/unknown windows, deep-work starvation, and focus stability have explicit expected decisions and explanations.                                                                   |
| Context and resume briefs    | Source/version citations, current-brief invalidation, preserved historical checkpoint boundaries, unavailable sources, bounded retrieval, and deletion of derived context are exercised. Word count alone is not sufficient.                |
| Timing                       | Original and revised forecasts persist; target events match actuals; overlapping focus/execution and censored observations remain distinct.                                                                                                 |
| Capability and safety        | Unsupported in-session display falls back to MRP; no automatic prompt, turn injection, approval, external mutation, or extra source scan is emitted.                                                                                        |

### Unresolved Decisions and Deferred Scope

Choose the scheduler workspace/store and presenter module interfaces, event/association schemas, completion-policy acceptance
UX, graph granularity, scheduling weights/focus rules, timing metrics, evidence budgets,
retention, and verified capabilities for the first harnesses. Define the bidirectional
transport and durable acknowledgement/republication contract before enabling task controls.

Sophisticated historical estimation, unrelated-app monitoring, new Teams/email intake,
cross-device storage, remote artifact transport, and a separate estimation product are
deferred. Existing source snapshots may be reused without adding new collectors.
Autonomous execution and approvals are outside the stated safety boundary, not implied
future permissions.

When implementation is approved, update the existing ownership records rather than adding
competing feature definitions: [personal task queue](../features/cross-component/2026-11-12-personal-task-queue/)
for presentation/state evolution and
[producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
for neutral routing. Add only genuinely new owner-specific records, following the
[feature documentation guide](../features/README.md). Keep setup instructions and sequencing
in the [setup guide](../setup/2026-11-12-automation-integration-guide.md) and
[road map](../planning/2026-11-12-road-map.md), respectively.
