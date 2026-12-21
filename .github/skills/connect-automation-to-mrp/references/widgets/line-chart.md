# Line Chart Descriptor

## Descriptor Kind

Grounded element descriptor producing one `chart` element.

## Intent

Use Line Chart to show how one or more already-collected numeric series change over time.
Use [Native Composition](./native-composition.md#table-with-per-row-history) when each entity
also needs a table row with its own always-visible history underneath.

## Select When

- The primary question concerns a trend over a confirmed time window.
- Actual dated observations already exist in the automation's primary results.
- Every series uses the same measure, units, and compatible observation basis.
- The selected consumer advertises `chart` in `supportedPrimitives` and includes
  `{chartType: "line", xAxisType: "temporal", yAxisType: "quantitative"}` in `supportedCharts`.

The protocol recognizes other chart and axis kinds; that does not prove consumer support.
Do not approximate a trend with an unrelated primitive or infer history from a current value.

## Data Roles

| Role               | Requirement                                                                 |
| ------------------ | --------------------------------------------------------------------------- |
| `axes.x`           | `type: "temporal"`; optional meaningful date/time label                     |
| `axes.y`           | `type: "quantitative"`; label stating the measure and units                 |
| `series`           | At least one series with a stable unique `id`, label, and nonempty `points` |
| `points[].t`       | Actual ISO calendar date or ISO timestamp with an explicit timezone         |
| `points[].v`       | Actual finite numeric observation, in the confirmed units                   |
| `highlightExtrema` | Optional boolean; when true, mark each supplied series' minimum and maximum |

Confirm the exact source-field mapping, units/conversions, observation basis, requested time
window and timezone, actual coverage, series labels, and whether extrema are wanted. Each
series must have unique observation instants. Preserve supplied observations and precision;
do not fabricate, interpolate, pad missing periods, or insert samples at quarter boundaries.
Unavailable history is not an empty series, zero, or a flat line.

## Payload

Mocked service-latency observations, not live measurements:

```json
{
  "id": "service-report.latency-trend",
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
```

For fragment `service-report`, a confirmed mapping could be:

```text
series[].id <- existing service identifier
series[].label <- existing service name + " latency"
points[].t <- existing observations[].observedAt within the confirmed window
points[].v <- existing observations[].latencyMs
axes.y.label <- "Latency (ms)"
highlightExtrema <- confirmed minimum/maximum presentation choice
fragment.dataAsOf <- existing collection timestamp
```

All element IDs, including nested chart/text elements, start with `<fragmentId>.` and remain
stable across runs. Series IDs identify the same source entity/measure across updates.
Extrema describe only actual supplied observations, not a population-wide or complete-window
minimum/maximum unless the producer has verified that coverage. Ties use the earliest
timestamp. Operational failures retain last-known data under the skill's failure policy.

## Capability and Confirmation

At setup, verify the selected consumer's declared chart shape and the publication tool's
schema, including `highlightExtrema` when used. Per-row charts additionally require `table`
and `chart` primitives and `"chart"` in `supportedTableRowDetails`; text details require
`text` and `"text"` in that declaration. A fresh tool schema does not upgrade an older running
relay or consumer. Do not send undeclared fields or treat a successful receipt as proof of
rendering. Reuse verified target capabilities for retained/offline publication; do not make
every automation run depend on a connected consumer or a live capability-discovery call.

When history is missing or invalid, use the confirmed, entity-scoped explanatory `text`
fallback if supported. For a table, use a text detail only when supported; otherwise offer a
separate supported text element identifying the affected row. Mark unavailable derived
numeric cells `null`, not zero. If charts or any feasible fallback are unsupported, explain
the limitation and obtain confirmation of an alternative before changing the mapping.

MRP neither collects history nor causes domain-source calls to fill gaps. Satisfy the
[design confirmation gate](../../SKILL.md#required-design-clarification) before automation
changes or preview publication. The consumer owns full-width sizing, axis padding, quarter
date ticks, label collision handling, and responsive scrolling. Do not send pixel geometry,
producer-selected ticks, or new protocol fields.
