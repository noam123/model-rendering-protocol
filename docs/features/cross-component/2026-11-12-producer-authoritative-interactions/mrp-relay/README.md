# MRP Relay Interaction Responsibility

**Status:** Relay-side Play validation, app-scoped adapter composition, selected-profile
loading, credential resolution, and concrete controller runtime startup implemented. Live
extension activation and packaged Play through later authoritative publication are accepted.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/relay` validates fragment or element ownership, declared action,
producer-binding allow-list, payload shape, base sequence, and correlation ID before routing
neutral intent to the automation adapter for the producer that owns the target. WebSocket
routing is implemented in `packages/mrp-relay/src/server.ts:256`, target ownership resolution
is implemented in `src/relay/composite-scene-manager.ts:103`, and fragment declarations are
retained by the composite scene.

The relay composes `@mrp/automation-adapter` in-process so local users start no additional
service (`packages/mrp-relay/src/runtime.ts`). The relay owns app/scene scope, interaction
target ownership, declaration, and base-sequence validation; the imported adapter owns
binding lookup, action allow-lists, typed Play payload validation, deduplication, host
selection, and sanitized results. Packaged startup lists every local profile through
`@mrp/app-manager`, resolves each configured host credential through
`@mrp/credential-store`, and instantiates app-scoped Copilot controller strategies. Invalid
profiles and one app's host startup failures are logged and skipped without disabling
another app or core relay publication and delivery.

Before routing each new automation interaction, the relay reloads that app's validated
binding set through `AppProfileManager` and atomically replaces only that app's adapter
bindings. Controller servers and host strategies remain connected. Consumers may also call
the scoped `POST /v1/apps/<appId>/automation-bindings/reload` fallback; it reloads
configuration only and never starts an automation.

The adapter maps `(appId, producerId)` to host ID, automation identifier, and allowed
actions, then selects the strategy by `(appId, hostId)`. This prevents identical producer or
host identifiers in different apps from sharing lifecycle authority and permits multiple
Copilot accounts in one app. `AutomationRuntimeManager` loads app-profile version 2,
validates the 43-character pairing secret, mounts one stable controller route per host on the
relay listener, and
constructs the executor, `run_automation` command factory, and strategy
(`packages/mrp-relay/src/automation/automation-runtime-manager.ts`).

The relay also owns `GET /v1/apps/<appId>/automation-hosts`, an authenticated read-only
projection of its configured controller routes. The response is limited to host ID,
runtime-owned display name, bounded health state, and optional authentication timestamp.
Consumers therefore do not embed host-specific branding. The endpoint never exposes pairing
material, controller session identity, endpoint internals, raw errors, or command/run
payloads.

Each configured controller route also exposes an in-process run-status subscription. The
relay validates the strict controller status, converts it to the core
`automation_run_status` message, and broadcasts it only to consumers subscribed to that
status's app and scene. It does not persist lifecycle observations; fragment state remains
the durable producer-authoritative record.

Startup is transactional: if a later host fails, previously opened controller servers are
stopped. Relay shutdown closes the relay before stopping all controller runtimes. Bootstrap
logging includes only non-secret app, host, controller, extension, endpoint, credential
reference, and health values.

The relay snapshot persists producer-authored scene state and declared interactions. It does
not persist agent controller sessions, workflow bindings, allow-lists, or agent controller credentials.
The relay therefore requires both the fragment declaration from canonical state and the
trusted app-profile binding before routing Play.

The relay must not call ADO, Teams, or another domain API. Unknown ownership, stale sequence,
unsupported action, conflicting replay, or unavailable producer produces explicit rejection.
Adapter unit tests cover scoped binding lookup, multiple host instances, payload rejection,
atomic app-scoped binding replacement, deduplication, and conflicting replay isolation.
Relay runtime tests cover real temporary profile loading, real loopback server authentication
and command correlation, credential validation, and partial-start rollback. Relay WebSocket
integration tests cover stale events, live binding reload, the explicit reload endpoint,
`mrp.automation.run`, authenticated execution-status fan-out, and later authoritative publication
(`packages/mrp-automation-adapter/tests/automation-adapter.test.ts`,
`tests/automation/automation-runtime-manager.test.ts`,
`tests/server.interaction.test.ts`). The 2026-12-21 live acceptance also proved that the
packaged relay loaded the real `dev-cockpit` profile, authenticated the installed production
extension, routed the authoritative `workflow.my-work-items-summary` fragment to its saved
automation, returned a correlated accepted result, and broadcast fragment version 19 after
the automation's normal publication. Proposal routing, expected-revision apply, automated
repair remains deferred.

See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
and the
[live Play acceptance procedure](../../../../setup/2026-12-21-github-copilot-play-acceptance.md).
