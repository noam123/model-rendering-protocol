# MRP Automation Adapter Interaction Responsibility

**Status:** Reusable in-process Play adapter, versioned Copilot controller wire schemas,
authenticated numeric-loopback agent-controller server, and correlated command transport
implemented. App-scoped binding and host-instance routing plus packaged multi-app runtime
startup are implemented and live accepted through the production Copilot bridge. Managed
configuration and standalone remote transport remain deferred.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/automation-adapter` owns the host-neutral boundary between a validated
producer-authoritative interaction and a saved automation host lifecycle API. Its public
inputs are producer bindings, host strategies, and relay-resolved interaction requests. Its
output is a sanitized MRP `event_result`.

The package implements:

- binding lookup from `(appId, producerId)` to host instance and automation ID;
- atomic replacement of one app's validated binding set without disturbing other apps or
  controller strategies;
- binding action allow-list enforcement;
- strict `mrp.automation.run` payload validation;
- interaction-identity deduplication and conflicting `eventId` rejection;
- host strategy selection by `(appId, hostId)`;
- accepted run receipts and sanitized host-unavailable failures;
- a distinct `automation_binding_unavailable` result for recoverable configuration failures;
- a GitHub Copilot strategy over a typed command executor and per-execution command factory;
- a typed GitHub Copilot command that translates only the saved-automation launch operation;
- strict version 1 Copilot authentication, command, and correlated receipt schemas;
- strict version 1 run-status schemas carrying scene, fragment, target version, run,
  execution-session, execution state, and observation time;
- an HMAC-authenticated loopback WebSocket server with short-lived challenges, one active
  authenticated connection, in-memory health, bounded command expiry, correlated receipt
  resolution, validated run-status subscriptions, generic `sendCommand()` transport,
  disconnect/invalid-response cleanup, and
  support for either a dedicated listener or a relay-routed stable controller socket.

Implementation entry points are
`packages/mrp-automation-adapter/src/automation-adapter.ts`,
`src/agent-controller/agent-controller-command-executor.ts`,
`src/automation-hosts/github-copilot/github-copilot-automation-command.ts`,
`src/automation-hosts/github-copilot/github-copilot-automation-strategy.ts`,
`src/automation-hosts/github-copilot/github-copilot-agent-controller-protocol.ts`,
`src/automation-hosts/github-copilot/github-copilot-agent-controller-wire.ts`,
`src/automation-hosts/github-copilot/github-copilot-agent-controller-server.ts`,
`src/types/automation-adapter-types.ts`,
`src/types/github-copilot-agent-controller-types.ts`, and
`src/types/github-copilot-agent-controller-schemas.ts`. Unit tests cover successful routing,
concurrent deduplication, conflicting replay, app isolation, multiple same-type host
instances, duplicate scoped registrations, unbound producers, malformed payloads, strict
protocol versions, rejected arbitrary instructions, sanitized receipt variants, successful
HMAC authentication, invalid proof rejection, command acceptance, timeout, and invalid
receipt handling. Relay integration tests additionally cover authentication through the
stable app-and-host controller route.

The package does not validate app subscriptions, scene ownership, fragment declarations, or
scene sequence; `@mrp/relay` performs those checks before invoking it. It does not call ADO,
Teams, or another producer data source, and it never accepts arbitrary prompts, commands,
tool instructions, or destinations.

For local mode, `@mrp/relay` imports and instantiates this package in-process. Its
`AutomationRuntimeManager` mounts one numeric-loopback app-and-host controller route for each
configured host connection on the relay's fixed listener and composes a fresh executor,
command factory, and strategy. The same server class retains dedicated-listener support for
isolated tests and future split-process deployments, but that listener now uses the same
app-and-host-scoped route as the relay. The unscoped pre-release `/agent-controller` route is
not part of the production or standalone contract.
The extension, not this library, owns SDK `joinSession()` and the restricted agent controller
turn that invokes native `run_workflow`.

The version 1 command separates `commandId` transport correlation from the original MRP
`eventId`, carries an expiry deadline, repeats the connection-bound app, host, and controller
session identity, captures scene/fragment/target-version publication context, and permits only
`run_automation`. Receipt variants are `accepted`,
`rejected`, or `failed`, with bounded identifiers, deterministic codes, and optional
sanitized detail. Endpoint and credential bootstrap are transport concerns and are not part
of these envelopes.

The Copilot bridge is only one `AutomationHostStrategy`. Claude, Codex, and every additional
automation host require their own strategy using that host's supported lifecycle API, SDK, or
bridge. They are not required to create a Copilot-style extension or agent controller session.

App-profile version 2 provides multiple host connections, bindings that reference a
`hostId`, workflow IDs, and action allow-lists. The Copilot host variant provides its
agent controller session, extension identity, and credential reference. Relay snapshots remain
producer-authored rendering state and are never binding configuration. Cloud or split-host
mode will wrap the same library in a standalone authenticated transport; that executable and
transport remain deferred. Direct Claude and Codex strategies also remain deferred.

The 2026-12-21 live acceptance exercised this package without a test double: the relay
resolved the app-scoped binding for `workflow.my-work-items-summary`, selected
`copilot-primary`, validated the strict manual payload, sent one typed command, correlated
the host receipt to the original interaction event, and returned accepted before the later
producer publication advanced the fragment.

See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
and the
[live Play acceptance procedure](../../../../setup/2026-12-21-github-copilot-play-acceptance.md).
