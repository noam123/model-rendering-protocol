# Electron SDK: Personal Task Queue

**Status:** Historical overlay-only baseline; current dashboard layout persistence is prior
art, not a task queue. The contracts below describe that separate baseline only.

For the current [Attention Scheduler direction](../../../../architecture/2026-11-23-attention-context-scheduler.md),
render authoritative scheduler state and send priority/order/defer/focus intents through a
validated durable roundtrip; do not keep a competing final-order overlay. Render master/detail
with Recommended now and Priority order, persistent Current focus and Next up/After this step,
and Sources. Inspection does not set focus; the next step may stay in the same task.
The selected-task header/Next up show the same generated resume brief as compact views.
Pending/rejected changes must not appear saved. Local geometry remains presentation-only.
These scheduler controls remain unimplemented and depend on the
[application roadmap](../../../../planning/2026-11-26-attention-scheduler-roadmap.md).

## Responsibility and Contract

Render producer task recommendations with source links and explanations, and maintain a
separate client-owned queue with explicit user ordering, pins, dismissals, snoozes, and ideas.
Inputs are validated recommendation data received through MRP and versioned personal state
loaded through a host persistence interface. Outputs are local state updates and rendered UI,
not domain queries or producer mutations.

Depends on the existing scene/fragment boundary and the host's profile-scoped persistence.
The exact recommendation representation and host interface remain to be designed; no
unsupported primitive or new IPC contract is advertised yet.

## Design and Existing Evidence

`packages/renderer-sdks/electron/src/renderer/fragment-grid-layout-utils.ts` and its
`fragment-grid-layout.test.ts` provide prior art for reconciling local overrides with changing
producer defaults. Their absent-card removal policy must not be copied to retained tasks:
missing evidence does not imply completion or deletion.
`packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx` owns the current composition
surface. Existing Markdown rendering is in `src/renderer/widgets/TextWidget.tsx` within the
same package; it does not implement structured task controls.

Reconcile by stable task identity, preserve user decisions, and show new suggestions for
placement. Explicitly accepting a recommendation changes only the local overlay.
Do not silently reorder the personal queue on refresh or overwrite producer data.

## Invariants, Failure, and Configuration

- No ADO, Teams, GitHub, or automation artifact filesystem reads from the renderer.
- No domain `mrp.reorder` event or producer wakeup for personal ordering.
- Preserve local ideas and kept tasks when producer entries disappear.
- Surface stale evidence and failed local saves; do not claim persistence after failure.
- Scope state to the configured app, scene, and fragment, with task IDs inside that namespace.

The feature requires an enabled queue surface and a safe host persistence interface; their
concrete API and state schema are deferred. Existing dashboard customization remains unchanged.

## Validation and Deferred Work

Planned automated cases cover recommendation changes without user-order changes, stable-ID
matching, separately presented new tasks, absent kept tasks, client-only ideas, malformed
state, explicit acceptance, and failed saves. Manual acceptance covers accessible reordering,
source links, stale indicators, refresh, and relaunch with the Desktop persistence owner.
No task-specific coverage exists yet.

Implement only after choosing the representation, identity rules, and persistence contract.
Cross-device sync, feedback to the orchestrator, and domain actions are deferred.
See the [global feature record](../) and
[shared architecture](../../../../architecture/2026-11-12-automation-artifacts-and-personal-task-state.md).
