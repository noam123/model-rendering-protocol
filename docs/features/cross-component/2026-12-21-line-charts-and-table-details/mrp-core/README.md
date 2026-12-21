# Core Chart and Table Detail Contracts

**Status:** Implemented. Owner: `mrp-core`; [global behavior and example](../).

## Inputs, Outputs, and Design

`src/types/primitive-types.ts` adds optional `ChartElement.highlightExtrema` and
`TableElement.rowDetails: Array<{rowId, element: ChartElement | TextElement}>`.
`ChartElementSchema` and `TableElementSchema` are exported and used by the existing
`SceneElementSchema` and fragment publication schema. Nested fields survive publication,
state validation, and MCP schema generation without a new transport.
The `@mrp/core/primitives` export provides these same contracts without pulling the
Node-only crypto/transport barrel into a browser bundle.

Tables with details require at least one column, one unambiguous referenced row per detail,
unique detail row references, and distinct nested element ids. Chart numeric points are
finite. Nested content is limited to the supported chart/text union; unknown nested fields
are rejected rather than silently stripped. Existing table rows/cells and generic chart-type
enumerations are retained.

`src/types/message-types.ts` adds optional `CapabilitiesMessage.supportedCharts` combinations
(`chartType`, `xAxisType`, `yAxisType`) and `supportedTableRowDetails` primitive names.
These describe actual consumer support, not a requirement for an online consumer before
publication.

## Boundaries and Operations

Core owns schema shape and references, not chart drawing, extrema calculations, source
collection, trading calendars, or financial price basis. Nested elements are content of the
table, not separately addressable scene elements; replace their containing table for updates.
Use stable detail element ids within the producer's existing fragment namespace.

No new runtime dependencies or configuration. Rebuild downstream workspaces and refresh MCP
discovery when deploying. Legacy consumers must not be assumed to support the new optional
fields.

## Validation and Deferred Work

`src/tests/chart-table-details.test.ts` validates full publication roundtrips for chart/text
details and extrema flags, backwards-compatible ordinary tables and generic chart kinds,
orphaned/ambiguous/duplicate references, nested element ids/types, and invalid numeric/marker
fields. Renderer validity and supported combinations are covered by the
[Electron owner](../electron-sdk/).

Other detail primitives and nested-element delta addressing are deferred. See the
[protocol](../../../../architecture/2026-11-30-mrp-spec-v0.2.md) and [global record](../).
