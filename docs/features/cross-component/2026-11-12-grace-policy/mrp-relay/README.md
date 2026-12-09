# MRP Relay Grace-Policy Responsibility

**Status:** Planned; the relay currently supports inventory and explicit deletion only.
**Global feature:** [Fragment Lifecycle Grace Policy](../README.md).

## Responsibility

`@mrp/relay` will own canonical lifecycle evidence, deterministic grace-policy evaluation,
restoration, version-safe administrative mutation, recovery, and receipts. External
reconcilers submit evidence; the relay never queries an automation platform.

Likely integration points are
`packages/mrp-relay/src/relay/composite-scene-manager.ts` for canonical transitions and
recomposition, `src/server.ts` for separately authorized administrative operations, and the
future durable-state adapter for transactional recovery.

## Inputs, Outputs, and Dependencies

- **Input:** validated lifecycle observations and expected fragment versions.
- **Output:** accepted/rejected transition receipts, current lifecycle metadata, deletion
  eligibility, and recomposed scene keyframes after explicit deletion.
- **Dependencies:** core lifecycle contracts, administrator authorization, explicit
  owner-system mappings, and durable relay storage.

The relay must never treat publication age or producer silence as proof of orphaning. External
reconciliation supplies observations; relay policy evaluates stored evidence and preserves an
auditable transition history.

## Policy and Safety Invariants

- Registry failure or incomplete comparison causes no lifecycle mutation.
- The first valid mismatch records orphaning evidence without deleting content.
- Matching enabled or disabled observations restore the corresponding canonical state.
- Every mutation checks the current fragment version.
- Eligibility and deletion remain separate operations.
- Producer publication may update content and invalidate a pending management decision.
- Lifecycle metadata must survive restart before elapsed-time policy can be trusted.

## Configuration and Operational Requirements

Future relay configuration must define duration, observation-count, approval, reason-code,
audit-retention, and recovery policies. Administrator credentials remain separate from
producer/consumer credentials. Non-loopback deployments require the same authenticated
transport and TLS boundary as other administrative routes.

## Validation

Current tests cover the prerequisite inventory, authorization, optimistic concurrency,
deletion, recomposition, and broadcast behavior. Future tests must cover repeated
observations, elapsed grace, active/disabled restoration, approval, unmanaged no-ops,
concurrent publication, restart recovery, transaction failure, and audit receipts.

## Deferred Work

Implementation depends on
[Durable Relay Storage](../../../components/mrp-relay/2026-11-12-durable-relay-storage.md),
core lifecycle contracts, and an external Agency reconciler. Automatic deletion remains
disabled until product policy and administrator UX are explicitly approved.
