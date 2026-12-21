# `@mrp/automation-adapter`

Reusable automation-host adapter for producer-authoritative MRP interactions.

The package maps stable producer bindings to host strategies, validates supported action
payloads, deduplicates interaction events, invokes saved automation lifecycle APIs, and
returns sanitized protocol results.

The package also exports strict version 1 GitHub Copilot agent controller command and receipt
schemas. The command carries only connection-bound identity, correlation, expiry, and a
typed saved-automation launch. Receipt variants distinguish accepted launches,
deterministic rejection, and sanitized host failure. They never carry credentials,
arbitrary prompts, or tool instructions.

The package now also exports a numeric-loopback agent-controller WebSocket server that can
own a dedicated listener or accept a connection routed by the relay's stable app/host path.
Both modes require `/v1/apps/<appId>/automation-hosts/<hostId>/agent-controller`; the
pre-release unscoped route is not accepted. Each
connection receives a short-lived random challenge bound to app, host, and controller-session
identity. The controller proves possession of the resolved 32-byte pairing secret with
HMAC-SHA-256; the secret itself never crosses the socket. The server rejects malformed,
expired, mismatched, or invalid proofs and reports only bounded in-memory health. Its
generic `sendCommand()` operation keeps the authenticated socket and pending receipt state
inside the server, correlates typed expiring commands, and rejects timeout, disconnect,
replacement, or invalid-response paths without exposing raw transport detail.

`AgentControllerCommandExecutor` owns the typed command-factory map and creates a fresh
command instance for every execution. `GitHubCopilotAutomationCommand` translates one
saved-automation request into the restricted `run_automation` wire command and maps its
accepted receipt back to bounded launch identifiers. Adding another controller operation
requires a command class and factory registration rather than another business method on the
WebSocket server.

The production binding source is app-profile version 2 configuration keyed by
`(appId, producerId)`, with strategy lookup keyed by `(appId, hostId)`. For GitHub Copilot
App, the accepted strategy sends typed commands
over an authenticated loopback WebSocket to an app-scoped agent controller extension. That
extension owns SDK `joinSession()` and the restricted agent controller turn that invokes native
`run_workflow`; this package does not embed the Copilot SDK or recreate automation prompts.

Local relay deployments import the package and instantiate it in-process. A future standalone
adapter service will host the same package behind a separately designed authenticated
transport; that service is not implemented yet.

The local GitHub Copilot agent-controller pairing uses an OS credential reference and
numeric-loopback WebSocket. A cloud relay connection is a separate outbound trust boundary;
cloud-hosted strategies should prefer workload identity or mTLS and never reuse the local
pairing secret.

`GitHubCopilotAutomationStrategy` delegates `runAutomation()` to the command executor.
Packaged relay orchestration instantiates the app-scoped server, executor, GitHub Copilot
command factory, and producer bindings for every successfully discovered app profile.

The package does not own scene authorization, fragment ownership, sequence validation,
consumer transport, automation definitions, or producer domain APIs.
