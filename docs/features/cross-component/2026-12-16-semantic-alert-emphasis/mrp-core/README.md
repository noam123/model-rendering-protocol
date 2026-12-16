# Semantic Alert Emphasis — mrp-core

**Status:** Implemented. **Global contract:** [Semantic Alert Emphasis](../README.md).

Core owns the optional `TableRow.style: "error"` field and optional KPI `alert` text child in
[`primitive-types.ts`](../../../../../packages/mrp-core/src/types/primitive-types.ts).
Schemas preserve those values at MCP, producer, relay, persistence, and consumer boundaries.
Exactly one primary metric and at most one of each supporting/alert text slot are allowed.

Invalid row severity, raw style objects, duplicate alert slots, and metric children in an
alert slot are rejected. Existing unmarked tables and KPI payloads remain valid. Text's
existing semantic style field is reused rather than introducing a color/CSS contract.
Operational status, deadline calculations, unavailable-data classification, and all other
business decisions remain outside core.

No new configuration is needed, but running validators must be restarted after rebuilding.
Focused tests in `schema/scene-fragment.test.ts` cover field preservation and rejection.
Additional severity values and executable conditions are explicitly deferred.
