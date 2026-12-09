# Producer SDK Interaction Responsibility

**Status:** Publication implemented; interaction helpers deferred.  
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/producer-sdk` will provide producer-side helpers for receiving validated interaction
events, correlating `eventId`, returning accepted or rejected results, and publishing the
authoritative fragment after successful domain work. Existing publication behavior is in
`packages/mrp-producer-sdk/src/client.ts`.

The SDK must not implement domain commands or choose destinations. Producers retain permission
checks, credentials, idempotency storage, and side-effect policy. Future validation must prove
that duplicate event IDs do not duplicate external effects and that acceptance is reported only
after the producer's mutation succeeds.
