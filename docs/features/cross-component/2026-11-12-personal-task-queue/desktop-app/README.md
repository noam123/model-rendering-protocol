# Desktop App: Personal Task Queue

**Status:** Historical overlay-only baseline; profile-specific `state/electron` isolation
exists, but the widget-state directory/read-write boundary below does not. Its contracts
describe the private-overlay capability, not Attention Scheduler storage.

The current [Attention Scheduler direction](../../../../architecture/2026-11-23-attention-context-scheduler.md)
places task/context state and scheduling overrides in the optional first-party scheduler
module, not this generic launcher or private widget JSON. SQLite is a candidate only for
that domain store; existing profile/configuration JSON and Electron state remain unchanged.
Desktop hosts presentation and connection boundaries, not ranking or a second publisher.
See the [application roadmap](../../../../planning/2026-11-26-attention-scheduler-roadmap.md).

## Responsibility and Contract

Provide safe host-side loading and persistence of versioned personal widget state at:

```text
$MRP_HOME/apps/<app-id>/state/widgets/<scene-id>/<fragment-id>/state.json
```

Inputs are resolved profile identity, validated scene/fragment identity, and structured state
requests from the reusable SDK. Outputs are validated stored state or explicit save/load
errors. The renderer does not supply raw paths or obtain arbitrary filesystem access.
The exact host/SDK interface remains implementation work.

## Design and Existing Evidence

`apps/desktop/src/profile-launch-utils.ts` resolves profiles through `AppProfileManager`, forwards
app and scene identity, and selects `paths.stateDirectory/electron` for current Electron
user data. `packages/mrp-app-manager/src/app-profile-manager.ts` already resolves the
profile's `stateDirectory`; reuse that resolved root rather than constructing one from
display names. `apps/desktop/tests/profile-launch.test.ts` is existing launch/isolation coverage,
not widget-state coverage.

Resolve widget storage in the host, enforce containment and safe identifier mapping, reject
symlink escapes, and use atomic replacement with serialized writes and a versioned schema.
Define multi-window/concurrent-writer handling before enabling writes; a user decision must
not be silently lost or reported saved before successful persistence.

## Invariants and Runtime Requirements

`MRP_HOME` defaults to `~/.mrp`. Preserve existing `state/electron` storage; do not migrate
unrelated consumer preferences as part of this feature.
State is private to the app, scene, and fragment and includes durable user decisions, not
just a recoverable cache. Failed or malformed state reads must be visible and must not
silently overwrite the file with defaults.

The Desktop host does not collect source data, execute prioritization, write automation
outputs, or expose local task state to the orchestrator. Automation filesystem access is
configured separately in the automation runtime.

## Validation and Deferred Work

Planned coverage includes custom `MRP_HOME`, profile/scene/fragment isolation, safe ID-to-path
mapping, traversal and symlink rejection, atomic writes, concurrent-save behavior, schema
validation, explicit storage failures, and relaunch persistence. No widget-state tests exist
yet. Manual acceptance includes two app profiles without shared task preferences.

Defer shared artifact-store services, hosted-runner access, cross-app synchronization, and
preference feedback. See the [global record](../),
[consumer app profiles](../../2026-11-12-consumer-app-profiles/), and
[shared architecture](../../../../architecture/2026-11-12-automation-artifacts-and-personal-task-state.md).
