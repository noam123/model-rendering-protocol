# MRP Core Grace-Policy Responsibility

**Status:** Planned; no lifecycle evidence contract is implemented.
**Global feature:** [Fragment Lifecycle Grace Policy](../README.md).

## Responsibility

`@mrp/core` will define transport-neutral contracts for:

- lifecycle states `active`, `disabled`, and `orphaned`;
- explicit owner-system identity;
- versioned lifecycle observations and reason codes;
- retained evidence such as first/latest observation times and observation count;
- eligibility results that do not themselves delete a fragment; and
- legal restoration and classification transitions.

These contracts belong with fragment and canonical-state types in
`packages/mrp-core/src/types/scene-fragment-types.ts` and `src/types/state-types.ts`. Validation belongs in
the matching core schemas.

## Inputs, Outputs, and Dependencies

- **Input:** platform-neutral observations carrying app, scene, fragment, producer, owner,
  desired classification, evidence, and expected version.
- **Output:** validated lifecycle state and deterministic transition/eligibility results.
- **Dependencies:** explicit ownership design and durable relay recovery semantics.

Core must not encode Agency APIs, timers, storage engines, or administrator approval UX.

## Invariants and Failure Behavior

- Producer silence, freshness, and operational error state never imply orphaning.
- `Deleted` is not a lifecycle enum value because deletion removes canonical state.
- Ownership and producer identity cannot change through a lifecycle observation.
- Observation timestamps and versions must be explicit and valid.
- Contradictory, incomplete, unmanaged, or stale evidence is rejected rather than normalized
  into a successful transition.

## Configuration and Runtime Requirements

Core contains no policy defaults or clocks. It validates policy inputs and outputs supplied by
the relay but remains independent of environment variables, credentials, and persistence.

## Validation

Future tests must cover every legal and illegal state transition, ownership preservation,
disabled restoration, repeated observation accumulation, stale expected versions, malformed
evidence, and serialization through canonical scene snapshots.

## Deferred Work

No implementation begins until explicit ownership fields and durable relay-state recovery are
specified. See [Durable Relay Storage](../../../components/mrp-relay/2026-11-12-durable-relay-storage.md)
and the [lifecycle architecture](../../../../architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md).
