# MRP Relay Interaction Responsibility

**Status:** Consumer keyframe handling exists; producer routing is deferred.  
**Global feature:** [Producer-Authoritative Interactions](../README.md).

`@mrp/relay` will validate interaction authorization, target ownership, declared action,
payload shape, base sequence, and correlation ID before routing neutral intent to the producer
that owns the fragment. Current WebSocket handling in `packages/mrp-relay/src/server.ts` serves
consumer keyframe requests but does not yet provide producer callbacks or queues.

The relay must not call ADO, Teams, or another domain API. Unknown ownership, stale sequence,
unsupported action, or unavailable producer must produce explicit rejection. Future tests must
cover routing isolation, replay/idempotency boundaries, stale events, and authoritative
publication after accepted results.
