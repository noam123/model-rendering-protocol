# MRP Core Metric Group Responsibility

**Status:** Implemented.  
**Global feature:** [Metric Group Widget](../README.md).

## Responsibility and Interfaces

`@mrp/core` defines `MetricGroupElement` in
`packages/mrp-core/src/types/primitive-types.ts`. It structurally extends `BaseElement`, uses the
`metric-group` discriminant, contains ordered `MetricGroupMetric` children, and participates in
the `SceneElement` union. Nested metrics reuse native metric value semantics while excluding
top-level metadata, status, and interactions.

`MetricGroupElementSchema` in `packages/mrp-core/src/types/primitive-types.ts` validates direct
use and the general scene-element publication path.

## Inputs, Outputs, and Dependencies

Input is a non-empty group label and at least one valid native metric. Output is a validated
`SceneElement` accepted by the existing producer, MCP, and relay boundaries. The implementation
uses only the existing Zod dependency.

## Invariants and Failure Behavior

- Child metrics are semantic peers.
- Producer order is preserved.
- No group layout geometry is accepted.
- Empty labels, empty groups, and invalid child metrics fail schema validation.
- Group metadata, status, and interactions on nested metrics are rejected rather than ignored.
- Core performs no rendering, descriptor matching, or source collection.

## Configuration and Validation

No runtime configuration is required. `scene-fragment.test.ts` covers valid ordered groups,
general union acceptance, and empty-group rejection. Group-level interactions and additional
group semantics remain deferred.
