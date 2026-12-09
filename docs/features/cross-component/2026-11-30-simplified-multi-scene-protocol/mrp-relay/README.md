# mrp-relay Ownership

**Status:** Implemented with durable local snapshots.

`@mrp/relay` composes producer fragments directly into independent labeled scenes and exposes
one app-scoped WebSocket filtered by the consumer's configured scene allowlist.

Inputs are validated fragment updates, app-scoped socket subscriptions, keyframe requests,
and administrative deletion requests. Outputs are complete scene keyframes, delivery receipts,
inventory, and version-checked deletion receipts.

The relay rejects scene-shell drift, producer takeover, element collisions, invalid or duplicate
subscriptions, app-scope mismatches, unsubscribed scene requests, and stale deletion versions.
Status-only failures retain last-known elements and apply the fragment status consistently.

Automated coverage verifies composition, timestamps, status recovery, empty scene shells,
cross-app isolation, authentication, initial multi-scene replay, and scene-specific replay.

The relay persists the latest canonical app state through `RelayStateStore`; the packaged CLI
uses strict atomic JSON snapshots by default and reconstructs fresh replay keyframes at startup.
See the [global record](../) and
[durable storage record](../../../components/mrp-relay/2026-11-12-durable-relay-storage.md).
