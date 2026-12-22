# Native Composition Descriptor

## Descriptor Kind

Composition descriptor producing multiple validated native MRP elements.

## Intent

Use Native Composition only when no single grounded descriptor accurately represents the user's
requested information hierarchy. It is an authoring fallback, not a `custom` protocol element.

## Rules

- Compose only primitives advertised by the selected consumer.
- Use only data the automation already collects.
- Prefer grounded descriptors before composition.
- Preserve semantic element order; reuse the target scene's layout rather than inventing pixel
  geometry.
- Show the complete element plan and role-to-source mappings for confirmation.
- Persist the confirmed composition so runtime publication is deterministic.

Example:

```text
Overview
- metric-group: completion rate, blocked count
- text: current warnings
- table: prioritized details
```

The resulting payload contains ordinary `metric-group`, `metric`, `text`, and `table` elements.
It never contains `{ "type": "custom" }`.

## Table with Per-Row History

For confirmed tabular details with a trend below each entity, compose a native `table` with
`rows[].details.elements` containing [Line Chart](./line-chart.md) elements. Check `supportedPrimitives`
for `table` and `chart`, the exact temporal-line/quantitative entry in `supportedCharts`, and
`"chart"` in `supportedTableRowDetails`. A text detail also needs `text` and `"text"` support.
Confirm the source fields, units, time window, coverage, extrema choice, and unavailable-data
fallback before changing an automation. Only already-collected observations may populate it.

Mocked service measurements for fragment `service-report`:

```json
{
  "id": "service-report.services",
  "type": "table",
  "columns": [
    { "id": "name", "label": "Service", "type": "string" },
    { "id": "latestLatency", "label": "Latest latency (ms)", "type": "number" }
  ],
  "rows": [
    {
      "id": "service-a",
      "name": "Service A",
      "latestLatency": 90,
      "details": {
        "elements": [
          {
            "id": "service-report.history.service-a",
            "type": "chart",
            "chartType": "line",
            "axes": {
              "x": { "type": "temporal", "label": "Observation date (UTC)" },
              "y": { "type": "quantitative", "label": "Latency (ms)" }
            },
            "series": [
              {
                "id": "service-a",
                "label": "Service A latency",
                "points": [
                  { "t": "2026-03-31", "v": 120 },
                  { "t": "2026-04-02", "v": 90 }
                ]
              }
            ],
            "highlightExtrema": true
          }
        ]
      }
    },
    {
      "id": "service-b",
      "name": "Service B",
      "latestLatency": null,
      "details": {
        "elements": [
          {
            "id": "service-report.history.service-b",
            "type": "text",
            "content": "Service B latency history unavailable: observations were not retained."
          }
        ]
      }
    }
  ]
}
```

Map `rows[].id` from the existing stable entity identifier and put its history directly in
that row's `details.elements` array. The array can contain multiple chart/text elements in
confirmed producer order; an empty array adds no detail row. `details` is reserved for this
validated container, not ordinary cell text. There is no separate row-reference array.
Use unique, stable nested element IDs prefixed by `<fragmentId>.`, not row positions.
Map the chart dates/values from that entity's existing observations and preserve their
precision. The table's latest value uses the confirmed latest observation, not an invented
aggregate. Missing history uses scoped text and unavailable derived values, never synthetic
samples. If row details are unsupported, confirm a supported alternative rather than
silently dropping them. The consumer keeps details attached when sorting and owns row width,
axis ticks, and scrolling; no producer geometry or tick fields are added. Verify the tool
schema and deployed consumer understand `rows[].details.elements`; the obsolete table-level
`rowDetails` shape is not supported or automatically migrated.

## Semantic Emphasis

Follow the [alert-policy confirmation](../../SKILL.md#required-design-clarification) before
mapping a business condition to presentation. The producer evaluates the confirmed condition
from its existing data. It may mark a native table row with `style: "error"` or populate the
KPI Summary's optional `alert` text slot with `style: "error"`. Do not send CSS, color values,
date rules, or executable predicates. The renderer must not infer business conditions from
column names, labels, or cell contents.

Offer None for the composition; when alerts are requested, confirm which elements or rows
represent each condition rather than assuming every element needs one.

If native composition still cannot preserve the required semantics, stop and offer either:

1. a degraded supported composition; or
2. design of a reusable grounded element.

A registered namespaced `x-*` extension may be considered only when its schema, capability, and
renderer are already explicitly defined. The skill must not invent an extension during setup.
