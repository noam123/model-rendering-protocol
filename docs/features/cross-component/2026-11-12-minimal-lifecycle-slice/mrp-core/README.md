# MRP Core Lifecycle Responsibility

**Status:** Implemented for the minimal lifecycle slice.  
**Global feature:** [Minimal Fragment Lifecycle Slice](../README.md).

## Responsibility and Contracts

`@mrp/core` defines the consumer-safe fragment descriptors retained in canonical scene state:
fragment identity, producer identity, owned elements, overview elements, version, and
publication time. Scene snapshot and composition contracts are implemented in
`packages/mrp-core/src/types/state-types.ts`, `src/types/scene-fragment-types.ts`, and
`src/state/scene-state.ts`.

Core remains transport- and storage-agnostic. It provides types, validation, and deterministic
state behavior used by the relay and consumers; it does not authorize deletion, persist hidden
preferences, or decide when an automation is obsolete.

## Invariants and Validation

Fragment ownership metadata must be sufficient to filter a complete fragment without exposing
element payloads through inventory. Producer silence never becomes lifecycle evidence. Core
tests in `tests/state/scene-state.test.ts` verify snapshot behavior and descriptor retention.
Explicit `active`, `disabled`, and `orphaned` state remains deferred.
