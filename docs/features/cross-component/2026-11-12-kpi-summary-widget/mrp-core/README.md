# KPI Summary Widget — mrp-core

**Status:** Implemented.

**Global feature:** [KPI Summary Widget](../README.md).

`@mrp/core` defines `KpiSummaryElement.children` as named `primary`, `subtitle`,
`description`, and `alert` slots. The primary child is a metric; optional children are text elements.

The Zod schema requires exactly one primary slot, permits at most one optional slot of each
kind, rejects wrong child types, and uses strict objects to reject the old flat
`label`/`value`/`unit`/`supportingFacts` contract. Leaf element schemas remain child-free.

Inputs are producer-authored semantic metric and text elements. Outputs are validated
`SceneElement` values consumed by producer, MCP, relay, and renderer boundaries. The core does
not collect data or choose typography.

Automated tests cover order-independent valid children, missing primary, duplicate optional
slots, and flat v0.1 rejection. Generic recursive composite validation remains deferred.
