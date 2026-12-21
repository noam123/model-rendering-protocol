# MRP Relay App-Scoping Responsibility

**Status:** Implemented for app-scoped resources.
**Global feature:** [Consumer App Profiles](../README.md).

`@mrp/relay` scopes fragment ingress, consumer registration, retained scenes, inventory,
deletion, replay, and receipts by `(appId, sceneId)`. Routes and identity checks live in
`packages/mrp-relay/src/server.ts`; state ownership lives in
`src/relay/composite-scene-manager.ts` and `src/relay/consumer-registry.ts`.

The relay does not read app profile manifests. It receives stable protocol IDs and enforces
isolation. Reusing a scene and fragment ID under another app must create independent state and
consumer delivery. Relay tests cover cross-app isolation, identity mismatch, authorization,
replay, and deletion. Hosted tenant controls remain deferred.

Schema version 2 does not move profile parsing into the relay core. The packaged relay
composition root enumerates valid profiles through `@mrp/app-manager` and injects sanitized,
app-scoped controller and binding configuration into the embedded
`@mrp/automation-adapter`. A failed automation runtime is isolated to its owning app. Relay
`snapshot.json` continues to store only producer-authored canonical scene state and cannot
grant lifecycle authority.
