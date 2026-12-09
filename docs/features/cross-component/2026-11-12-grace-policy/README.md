# Fragment Lifecycle Grace Policy

> Component records: [`mrp-core`](./mrp-core/) and [`mrp-relay`](./mrp-relay/).

**Status:** Planned; no lifecycle classification or grace evaluation is implemented.

## Owner Boundary

| Owner                          | Responsibility                                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [`mrp-core`](./mrp-core/)      | Transport-neutral lifecycle states, observation evidence, eligibility results, and legal transitions       |
| [`mrp-relay`](./mrp-relay/)    | Canonical lifecycle state, policy evaluation, version-safe mutation, recovery, and administrative receipts |
| Automation-platform reconciler | Compare an explicit automation registry with MRP inventory and submit observations                         |
| Administrator                  | Approve canonical deletion when policy or product rules require confirmation                               |

## Purpose

Prevent temporary automation-registry failures or configuration drift from causing
premature canonical fragment deletion while preserving retained last-known data.

## User-Visible and Protocol Behavior

- Lifecycle classification is management-plane metadata, not a new scene element or producer
  publication field.
- A first valid mismatch observation may transition an explicitly managed fragment from
  `active` or `disabled` to `orphaned`; it never deletes the fragment.
- The canonical record retains the first orphaned timestamp, latest observation timestamp,
  observation count, source, reason, owner system, producer identity, and fragment version.
- Deletion eligibility is a decision distinct from deletion. Policy may require elapsed time,
  repeated independent observations, explicit administrator approval, or a combination.
- A matching automation observation restores an orphaned fragment to `active` or `disabled`
  according to the platform's explicit enabled state.
- Consumers continue rendering retained data with its existing freshness and operational
  status until canonical deletion occurs.
- Never use producer silence or stale publication time as deletion evidence.

## Implemented Scope

- Metadata-only fragment inventory and version-checked canonical deletion.
- Consumer-local hide and restore, separate from canonical lifecycle.
- Explicit architecture ownership for platform reconciliation versus relay policy.

## Deferred Scope

- `active`, `disabled`, and `orphaned` fields in core contracts and retained relay state.
- Explicit `ownerSystem` publication/administrative mapping.
- Lifecycle observation and policy-evaluation administrative endpoints.
- Agency-owned reconciliation and administrator review surfaces.
- Audit history, configurable policy defaults, and durable recovery.

## Data Flow

```text
automation registry
  -> platform reconciler comparison
  -> versioned lifecycle observation
  -> relay validation and canonical transition
  -> grace eligibility evaluation
  -> administrator-approved or policy-authorized deletion
  -> recomposed scene keyframe
```

The reconciler reports evidence; it does not mutate relay storage or delete fragments
directly. The relay evaluates policy against canonical evidence but does not query an
automation platform.

## Architecture and Safety Decisions

- Ownership must be explicit. Display names, fragment prefixes, publication age, and producer
  silence are not ownership evidence.
- `Deleted` is not a stored lifecycle state. Successful deletion removes the fragment and
  emits a new canonical keyframe.
- Every observation and deletion uses an expected fragment version. A concurrent publication
  invalidates stale management decisions.
- Registry unavailability produces no orphaning observations.
- Unknown or conflicting ownership is classified as unmanaged and causes no mutation.
- An active producer may recreate a deleted fragment on a later publication; reconciliation
  and deletion do not revoke producer credentials.

## Configuration and Operational Requirements

The eventual relay policy must define:

- minimum orphaned duration;
- minimum valid observation count;
- whether administrator approval is mandatory;
- accepted observation sources and reason codes;
- restoration behavior for enabled and disabled automations; and
- retention of lifecycle evidence and audit records.

- Explicit platform ownership metadata.
- Stored lifecycle state.
- Agency-owned reconciliation.
- [Durable relay storage](../../components/mrp-relay/2026-11-12-durable-relay-storage.md).

Administrator operations require credentials distinct from producer publication credentials.
The platform reconciler must tolerate inventory or registry failure without manufacturing a
complete comparison.

## Validation Coverage

Current automated coverage proves inventory isolation, administrator authorization,
version-conflict rejection, canonical deletion, and keyframe broadcast. Future grace-policy
coverage must include:

- first mismatch without deletion;
- repeated observations and elapsed-time eligibility;
- restoration before and after eligibility;
- disabled-versus-orphaned classification;
- registry failure and unmanaged ownership no-ops;
- stale observation and deletion versions;
- restart recovery without resetting the grace clock; and
- explicit approval and audit-receipt behavior.

## Follow-Up

1. Implement durable relay storage before relying on elapsed grace across restarts.
2. Add explicit owner-system and lifecycle evidence contracts.
3. Add separately authorized lifecycle observation and eligibility operations.
4. Implement an Agency-owned reconciler without adding Agency APIs to MRP.
5. Define product defaults and administrator review UX before enabling automatic deletion.

See
[Fragment lifecycle and reconciliation](../../../architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md).
