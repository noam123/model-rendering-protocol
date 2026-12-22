# GitHub Copilot Agent Controller Interaction Responsibility

**Status:** Production package, request-driven activation metadata, attach bootstrap and local
credential resolution, agent controller session verification, authenticated loopback
WebSocket client, stable relay-owned endpoint reconnect, configured startup attachment after
extension-process recycling, typed lifecycle command dispatch, restricted `run_workflow`
execution, and correlated receipts implemented and live accepted through later producer
publication. Bounded execution-session monitoring, buffered run-status delivery, and
process-recycling startup attachment is awaiting live acceptance.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/github-copilot-agent-controller` owns the GitHub Copilot App side of
producer-authoritative lifecycle routing. It is one concrete host strategy bridge, not the
universal automation-host integration. Claude, Codex, and other hosts require their own
strategies and may use direct lifecycle APIs without an extension or agent controller session.

The extension code is installed once in a user's Copilot extension namespace. Packaged relay
startup now creates one authenticated server and host strategy for each configured host
across every successfully discovered app profile. Each configured
Copilot host connection in an MRP app owns a separate agent controller session, extension process
instance, authenticated WebSocket, and credential reference.

## Public Inputs, Outputs, and Dependencies

The implemented attach tool receives the app ID, host ID, and agent controller session ID and
the stable relay-owned adapter endpoint and opaque credential reference. It accepts the
app-and-host-scoped numeric-loopback
`/v1/apps/<appId>/automation-hosts/<hostId>/agent-controller` WebSocket path only, plus an
`os-credential://mrp/<appId>/<hostId>` reference bound to the same app and host. It returns a
sanitized identity receipt that omits both bootstrap values. `@mrp/automation-adapter` owns
the strict shared version 1 wire schemas used by both transport endpoints. A run command
contains connection-bound app, host, and agent controller identity, separate command and
interaction correlation IDs, an expiry deadline, producer identity, automation ID, and
constrained manual-run metadata. Correlated receipt variants report an accepted launch,
deterministic rejection, or sanitized host failure.

The extension depends on the Copilot extension SDK for `joinSession()` and
`session.sendAndWait()`. Copilot launches the extension as a Node.js child process and
connects it to the owning session through JSON-RPC over stdio. The extension does not depend
on the producer's domain connectors or the MRP publication service.

## Design and Lifecycle

The build produces:

```text
packages/agent-controller-extensions/github-copilot/dist/
  extension.json
  extension.mjs
  extension.mjs.map
```

`extension.json` declares request-driven activation for a narrow setup/health tool such as
`mrp_github_copilot_agent_controller_attach`. Ordinary Copilot sessions may discover that
tool's metadata, but the extension process does not start unless the tool is admitted. Future
app setup creates or repairs one visible agent controller session, invokes the attach tool,
verifies that the requested, invoking, and SDK-joined session IDs match, and persists the
host connection through `@mrp/app-manager`.

The implemented extension entry module:

1. calls `joinSession()` and records the exact owning session ID;
2. registers the same attach declaration used to generate `extension.json`; and
3. rejects malformed or mismatched agent controller session attachment; and
4. performs startup attachment for the one existing validated profile host mapped to the joined session after
   Copilot recycles the extension process.

Configured startup attachment reads profiles through `AppProfileManager`, filters by exact
GitHub Copilot extension and controller-session identity, and fails closed when more than one
host matches. It does not create, update, or rotate profile configuration and does not launch
an automation.

Attach resolves the local pairing reference through `@mrp/credential-store` and fails with a
sanitized deterministic code when the credential is missing, invalid, or unavailable. It
does not return or log the secret. The client validates the adapter's short-lived,
connection-bound challenge, sends an HMAC-SHA-256 proof, waits for a matching acceptance, and
maintains capped-backoff reconnect and health state for the controller process lifetime.
The pre-release unscoped `/agent-controller` endpoint is rejected by discovery metadata,
bootstrap parsing, and connection validation.
After authentication, the client validates
typed commands, serializes control turns through the joined session, and returns sanitized
correlated responses. SDK pre/post-tool hooks allow exactly one matching `run_workflow`
invocation and deny unrelated tools, mismatched workflow IDs, extra arguments, and repeated
invocations. After launch, lifecycle tracking is publication-driven. The controller emits
`running`, performs no periodic
model-mediated inspection, and reports `timed_out` if no matching publication arrives within
30 minutes. The extension buffers at most 100 validated run-status
envelopes while disconnected and flushes them after authentication.

Real execution cancellation remains deferred because the current GitHub Copilot
`run_workflow` host creates an independent workflow session and exposes no supported
workflow-cancel operation to the controller.

Connecting another Copilot automation to the same host connection adds a binding to the
profile; it does not install another extension package or create another agent controller. A
different Copilot account or host instance receives another `hostId` and agent controller.
Each automation launch still creates a fresh host execution session.

## Invariants and Safety Boundaries

- The extension MUST reject app or agent controller session mismatches.
- The WebSocket MUST authenticate with an opaque credential resolved outside profile JSON.
- Local credential references MUST use `os-credential://mrp/<appId>/<hostId>` and resolve
  through macOS Keychain, Windows Credential Manager, or Linux Secret Service.
- Cloud relay authentication MUST remain separate from the local pairing secret. Cloud-hosted
  agent strategies SHOULD prefer workload identity or mTLS.
- Commands MUST be typed lifecycle operations, never arbitrary prompts, shell commands, tool
  instructions, destinations, or automation definitions.
- The extension MUST invoke only the automation ID selected by the trusted app binding.
- The extension MUST NOT call ADO, Teams, another domain source, or
  `mrp_upsert_scene_fragment`.
- The agent controller session is a control-plane session. Automation execution sessions
  retain their own configured model, workspace, tools, permissions, and publication behavior.
- The controller MUST NOT inspect, list, mutate, or message the returned execution session.
- `timed_out` means the publication window ended. It does not prove execution failure.
- The controller path is derived from the relay origin plus app and host identity. Ports,
  process IDs, plaintext tokens, connection state, and run IDs MUST NOT be written to
  `app.json`.

## Configuration and Operations

App-profile version 2 stores this strategy as a `github-copilot-app` host entry with a stable
`hostId`, current agent controller session ID, extension ID, and opaque credential reference.
Automation bindings reference that `hostId`. The physical agent controller session may be
rotated after failure or corruption; repair atomically updates the profile only after the
replacement extension reports a matching session and completes a health check.

The controller should run as a non-coordinating background chat. The SDK has no silent-message
option, so periodic execution inspection is intentionally disabled; only the user-triggered
launch creates a controller turn.

When the relay observes a newer authoritative publication for the exact app, scene, fragment,
producer, and target version, it sends a typed `stop_monitoring` command. The extension records
that execution-session ID locally and cancels its bounded publication timeout without issuing
another model-mediated turn. This ends MRP monitoring without claiming that the underlying
automation session is idle.

The generic extension package is installed once per local Copilot profile. Runtime isolation
is per configured Copilot host connection because Copilot starts a distinct extension process
in each connection's agent controller session and the adapter authenticates a distinct
WebSocket pairing.

## Validation

The 2026-12-17 proof verified:

- the extension's `joinSession()` ID equaled the visible agent controller session ID;
- `session.sendAndWait()` produced a turn in that same visible chat;
- the agent controller session exposed native `run_workflow`; and
- one real saved Work Items workflow launch returned a run ID and a distinct execution
  session ID.

The temporary proof used authenticated loopback HTTP and was removed afterward. Package tests
now cover attach identity success and mismatch behavior, numeric-loopback endpoint
restrictions, app/host-bound credential references, credential-resolution outcomes,
undeclared-field rejection, receipt sanitization, generated discovery metadata, command
dispatch, exact-tool authorization, invalid controller responses, host failures, and the
bundled `sendAndWait`/`run_workflow` path.

The 2026-12-21 production acceptance additionally verified request-driven discovery from the
user extension namespace, real macOS Keychain resolution, nonce/HMAC pairing with the
packaged relay, exact controller-session attachment, one native Work Items automation launch,
and later authoritative fragment publication. The accepted launch returned run
`0e6ffc19-f1c9-4b50-bcd6-5856155c1d08` and execution session
`ca3c6d42-5f95-4f39-8321-543917841d90`. The extension process made no domain-source or MRP
publication calls.

Packaged relay integration covers temporary app-profile loading, stable route composition,
real loopback authentication, command correlation, accepted routing, shutdown, and automatic
reconnection after a listener restart. Automated coverage also proves strict lifecycle
status parsing, adapter subscriptions, reconnect-capable status sending, completed and
timed-out monitor states, relay consumer fan-out, configured process-recycling startup attachment,
inactive unmatched sessions, and ambiguous-match rejection. Remaining live validation covers
duplicate event correlation across process recovery, live process recycling, cold-start
activation, and agent controller replacement repair.

## Deferred Work

- Add app-manager setup and repair operations.
- Automate installation and pairing-secret provisioning currently performed manually.

See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
and the
[live Play acceptance procedure](../../../../setup/2026-12-21-github-copilot-play-acceptance.md).
