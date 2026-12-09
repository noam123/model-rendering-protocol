# MRP Relay Publication Responsibility

**Status:** Implemented for retained app-scoped composition and delivery.  
**Global feature:** [Local Automation MCP Flow](../README.md).

`@mrp/relay` accepts fragment ingress under `(appId, sceneId, fragmentId)`, authenticates the
producer, composes independent fragments, retains last-known state, and broadcasts canonical
keyframes to WebSocket consumers. Routes are defined in `packages/mrp-relay/src/server.ts`;
composition and retained state live in `src/relay/composite-scene-manager.ts`.

The package is started through `src/main.ts`, which reads relay configuration from the process
environment. Local `npm start --workspace @mrp/relay` execution loads
`packages/mrp-relay/.env` through Node's `--env-file` option; deployments inject the same
variables through their runtime environment. The package intentionally exposes no standalone
`mrp-relay` binary.

Two apps may reuse scene and fragment IDs without sharing state. Status-only failures retain
last-known data, reconnecting consumers receive an authoritative keyframe, and one producer
cannot replace another producer's fragment. Relay tests cover authorization, ingress,
composition, isolation, inventory, deletion, durable restart, status-only retention, and
multi-scene replay. Interaction routing to producer runtimes remains deferred.
