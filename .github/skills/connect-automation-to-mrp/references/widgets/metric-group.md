# Metric Group Descriptor

## Descriptor Kind

Grounded element descriptor producing one `metric-group` element.

## Intent

Use Metric Group for a small ordered set of numeric metrics with equal semantic importance. The
producer supplies peer metrics and their order. The consumer chooses the responsive grid or wrap.

## Select When

- No metric is semantically dominant.
- Each value has a short label and numeric value.
- The values belong together as one concise overview.
- Every metric can be populated from already-collected data.
- The selected consumer advertises `metric-group`.

Do not use Metric Group to approximate KPI Summary, tables, prose, or charts. Do not invent rows,
columns, spans, breakpoints, or coordinates.

## Data Roles

| Role      | Requirement                                  |
| --------- | -------------------------------------------- |
| `label`   | Required non-empty group label               |
| `metrics` | At least one ordered native `metric` element |

Each child metric follows the native metric value contract in `@mrp/core`. Operational metadata,
status, and interactions apply to the group rather than individual nested metrics.

## Payload

```json
{
  "id": "flight-control.environments",
  "type": "metric-group",
  "label": "Environment status",
  "metrics": [
    {
      "id": "flight-control.environments.production",
      "type": "metric",
      "label": "Production",
      "value": 92,
      "unit": "%"
    },
    {
      "id": "flight-control.environments.staging",
      "type": "metric",
      "label": "Staging",
      "value": 81,
      "unit": "%"
    }
  ]
}
```

## Capability and Confirmation

If `metric-group` is unsupported, emit the metrics as separate supported `metric` elements using
the scene layout already owned by the target app. Confirm metric order and source fields before
changing the automation.
