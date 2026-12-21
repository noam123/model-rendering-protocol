# MRP Producer SDK Responsibility

**Status:** Implemented.
**Global feature:** [Durable Pending Fragment Refresh](../README.md).

`PublicationOutbox` in
[`packages/mrp-producer-sdk/src/publication-outbox.ts`](../../../../../packages/mrp-producer-sdk/src/publication-outbox.ts)
owns the `$MRP_HOME/publication-outbox` filesystem contract. Its envelope schema and types live
in [`pending-publication-types.ts`](../../../../../packages/mrp-producer-sdk/src/types/pending-publication-types.ts).
`MrpProducerClient` validates the exact `UpsertSceneFragmentInput`, retains it before delivery,
and removes only the matching publication after success.

Each fragment path stores one `pending.json`. Temporary-file rename provides atomic
replacement, fragment-local locking coordinates MCP and relay processes, private file and
directory modes protect local data, and publication IDs protect newer output from older
in-flight completion. The payload contains no credentials, prompts, transcripts, or history.

Tests in `publication-outbox.test.ts` and `client.test.ts` cover latest replacement, exact
deletion, successful cleanup, retained retryable failure, and the older/newer in-flight race.
Remote replication, retention history, and automation execution remain deferred.
