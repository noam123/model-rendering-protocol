# Line Charts and Row-Owned Table Details

**Status:** Implemented local renderer and v0.2 row-owned detail contract.

## Ownership and Behavior

| Owner                           | Responsibility                                                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [mrp-core](./mrp-core/)         | Chart extrema flag, typed row-owned detail content, nested validation, capability declarations.                        |
| [electron-sdk](./electron-sdk/) | Temporal line rendering, extrema markers, full-width table detail rows, explicit unsupported/unavailable presentation. |

Producers supply already-collected time series. Each table row may own an ordered array of
always-visible chart/text elements immediately below it. Existing table cells, row order, links, and
tables without details behave as before. Standalone charts use the same renderer.
Consumer-local sorting keeps each detail immediately beneath its owning row and preserves
producer-declared row emphasis.
Charts fill the available detail-row width with fixed-size, legible text and bounded vertical
plot height. Their UTC x axes retain the start/end dates and label each calendar-quarter
boundary within the data extent, even on dates without observations. Nearby labels stagger
onto additional lines; narrow containers retain horizontal scrolling. These axis ticks do
not add or interpolate price samples and require no producer or protocol configuration.

The renderer never fetches domain data or chooses a financial analysis window. For a
trailing-year stock report, the primary research selects the trailing 12 calendar months
ending at the latest completed trading close, supplies split-adjusted daily closing prices,
and computes matching annual low/high columns. Intraday and dividend-total-return prices
are not interchangeable with that producer-owned definition.

## Wire Contract

`TableRow.details` is optional and contains `{elements: [...]}`, with ordered `chart` and
`text` elements. The reserved `details` field is validated explicitly rather than treated
as an arbitrary cell. Multiple elements may belong to one row; no separate `rowId` lookup or
row identifier is required for association. Stable row IDs remain recommended for updates.
Nested element IDs must be unique across the table's detail arrays and distinct from the
table ID. Nonempty details require at least one column. An empty array adds no detail row.
The detail spans all table columns. Missing history should use an explanatory text detail and
unavailable (`null`) numeric cells, not zeroes or invented chart points.

Mocked example (three illustrative points, not market data):

```json
{
  "id": "report.table",
  "type": "table",
  "columns": [
    { "id": "name", "label": "Name", "type": "string" },
    { "id": "yearlyLow", "label": "Year low (USD)", "type": "number" },
    { "id": "yearlyHigh", "label": "Year high (USD)", "type": "number" }
  ],
  "rows": [
    {
      "id": "example",
      "name": "Example",
      "yearlyLow": 10,
      "yearlyHigh": 30,
      "details": {
        "elements": [
          {
            "id": "report.history.example",
            "type": "chart",
            "chartType": "line",
            "axes": {
              "x": { "type": "temporal", "label": "Date" },
              "y": { "type": "quantitative", "label": "Split-adjusted close (USD)" }
            },
            "series": [
              {
                "id": "example",
                "label": "Example daily close",
                "points": [
                  { "t": "2026-01-02", "v": 10 },
                  { "t": "2026-06-05", "v": 30 },
                  { "t": "2026-12-18", "v": 20 }
                ]
              }
            ],
            "highlightExtrema": true
          },
          {
            "id": "report.history.example.note",
            "type": "text",
            "content": "Illustrative observations only."
          }
        ]
      }
    }
  ]
}
```

`highlightExtrema` is optional and defaults to no markers. When true, the consumer marks the
minimum and maximum actual supplied point in **each** series, including date and value in
tooltips and a visible legend. Ties use the earliest timestamp; constant/single-point series
may have coincident low/high markers. Consumers sort copied points chronologically without
mutating producer data or sampling points away.

```mermaid
flowchart LR
  research["Primary research: existing daily history"] --> table["Row cells + details.elements"]
  table --> schema["MRP schema validation"]
  schema --> transport["Existing fragment / relay / scene state"]
  transport --> row["Data row"]
  row --> detail["Full-column detail: SVG line + low/high date/value"]
```

## Safety, Configuration, and Limits

No new dependencies, endpoints, credentials, profile settings, source calls, or renderer
network requests are required. Nested content is data, never HTML or executable chart code.
Element/fragment ownership and scene shells remain unchanged.

Electron advertises `chart` plus
`supportedCharts: [{chartType: "line", xAxisType: "temporal", yAxisType: "quantitative"}]`
and `supportedTableRowDetails: ["chart", "text"]`. The protocol still recognizes bar, area,
pie, scatter and other axis kinds; Electron displays an explicit unsupported message for
those combinations rather than advertising or silently discarding them.

Supported charts require nonempty, uniquely identified series with finite numeric values and
unique ISO dates or timezone-bearing timestamps per series. Empty, malformed, or duplicate-date
data produces a visible error; no synthetic history or probability is inferred. Calendar dates
remain exact; timezone-bearing timestamps scale by instant with UTC axis dates and original
timestamps in marker labels. Domain coverage/completeness remains producer-owned.

Rebuild core and Electron to deploy. Rebuild the publication service and start a fresh MCP
session to discover new fields; an already-loaded tool schema may be stale. Offline retained
publication does not require a live capability query. Producers must not send undeclared
fields to an old tool schema; report chart support unavailable until refreshed.

This replaces the earlier table-level `rowDetails: [{rowId, element}]` shape; it is not an
alias or automatic migration. Tables reject undeclared top-level fields, including that old
container, rather than silently dropping charts. Migrate producer payloads and retained
snapshots before activating updated services. Capability primitive names alone do not
distinguish these shapes: verify both the publication schema and deployed consumer support
for `rows[].details.elements`. This source change does not rewrite a live report or automation.

## Validation and Deferred Work

Core tests cover roundtrip retention, ordered multi-element arrays, rows without IDs,
duplicate nested IDs, reserved-field validation, rejection of the obsolete container, nested types and
finite values. Renderer tests cover unsorted/tied extrema, all daily points, multiple/flat/
negative/single-point series, explicit unsupported/unavailable messages, table ordering and
spanning, unchanged cells, and standalone dispatch. Generated JSON Schema exposes
`rows[].details.elements` and nested chart fields without publication; fresh MCP discovery
remains a deployment check.
Quarter-axis coverage checks calendar spacing, leap years, endpoint deduplication, narrow
label collisions and preservation of supplied samples; unpublished wide/narrow fixtures
verify full-width plotting and readable dates.

Deferred: other chart types/axis combinations, interactive point inspection beyond native
tooltips, chart editing, historical data acquisition, source auditing, and automated financial
analysis. Existing consumers without row-detail support need a separately confirmed fallback.

## Related Documents

- [Protocol v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md)
- [Scene and composite model](../../../architecture/2026-11-30-simplified-scene-and-composite-element-model.md)
- [Automation integration](../../../setup/2026-11-12-automation-integration-guide.md)
