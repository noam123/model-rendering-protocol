# MRP Relay Lifecycle Responsibility

**Status:** Implemented and locally accepted for inventory and explicit deletion.
**Global feature:** [Minimal Fragment Lifecycle Slice](../README.md).

## Responsibility and Endpoints

`@mrp/relay` owns canonical fragment inventory, administrator-authorized deletion, optimistic
concurrency, recomposition, and keyframe broadcast. The composite state transition is
implemented by `packages/mrp-relay/src/relay/composite-scene-manager.ts`; HTTP authorization
and routes are wired in `packages/mrp-relay/src/server.ts` and `src/auth/auth-utils.ts`.

Inventory returns descriptors only. Deletion requires a matching `If-Match` version and an
administrator credential distinct from producer/consumer credentials. A successful deletion
retains an empty scene shell when necessary and broadcasts the new canonical keyframe.

## Safety and Validation

Stale versions fail rather than racing publication. Local consumer hide is invisible to the
relay, and an active producer may recreate a removed fragment. Composite-manager and server
tests cover inventory, empty scenes, authorization, stale versions, deletion, and broadcast.
Durable state and automatic reconciliation remain deferred.

Local runtime acceptance published two synthetic fragments, confirmed both through the
metadata-only inventory route, and then removed one through the Desktop confirmation flow.
The follow-up inventory contained only the retained fragment, confirming canonical deletion
and independent fragment preservation.
