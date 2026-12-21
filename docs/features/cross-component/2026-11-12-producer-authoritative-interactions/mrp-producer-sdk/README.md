# Producer SDK Interaction Responsibility

**Status:** Publication implemented; generic event/result helpers are deferred. Automation-host
strategy ownership is intentionally outside the producer SDK.
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/producer-sdk` may provide transport-neutral helpers for validated interaction events,
`eventId` correlation, accepted/rejected results, status-only publication, and later
authoritative fragment publication. Existing publication behavior is in
`packages/mrp-producer-sdk/src/client.ts`.

The SDK must not implement domain commands or choose destinations. Producers retain permission
checks, credentials, idempotency storage, and side-effect policy. Future validation must prove
that duplicate event IDs do not duplicate external effects and that acceptance is reported only
after the relevant boundary succeeds.

Automation lifecycle and authoring strategies do not belong in this SDK. The relay automation
adapter owns `producerId` bindings, host selection, and `mrp.automation.run`; future adapter
work owns authoring proposal generation and expected-revision apply. A run result is accepted
when the host accepts the saved automation run; a domain mutation remains accepted only after
its producer mutation succeeds.

See
[Automation Adapter and Managed Configuration](../../../../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).
