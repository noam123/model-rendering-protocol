# MRP Relay Responsibility

**Status:** Implemented.
**Global feature:** [Durable Pending Fragment Refresh](../README.md).

The relay injects the shared `PublicationOutbox` in
[`packages/mrp-relay/src/main.ts`](../../../../../packages/mrp-relay/src/main.ts).
[`PendingPublicationProcessor`](../../../../../packages/mrp-relay/src/relay/pending-publication-processor.ts)
drains pending payloads at startup and processes explicit fragment refreshes. Both operations
call the existing `mrpUpsertSceneFragment` handler, preserving schema validation, fragment
ownership, serialized composition, durable snapshot commit, and broadcast.

[`server.ts`](../../../../../packages/mrp-relay/src/server.ts) exposes the fragment-scoped POST
endpoint. Missing pending data is the exact expected 404
`pending_publication_not_found`; storage, validation, ownership, and composition failures
retain the pending file and use existing visible relay error handling. Configured broad relay
API keys protect explicit refresh requests.

Startup recovery commits canonical state without requiring an online Electron app. WebSocket
keyframes and reconnect replay are unchanged. Tests in `server.pending-publication.test.ts`
cover startup drain, refresh authentication and success, exact deletion, and missing-pending
behavior. Starting automations and interaction routing remain outside this component's scope.
