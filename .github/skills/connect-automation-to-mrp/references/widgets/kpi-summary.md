# KPI Summary Descriptor

## Descriptor Kind

Grounded element descriptor producing one `kpi-summary` element.

## Intent

Use KPI Summary when one value is semantically dominant and named supporting slots give
subordinate context. Typical requests include one large active count with new-item and sprint
details underneath. Match the information hierarchy rather than requiring special keywords.

## Select When

- One value answers the user's primary question.
- Supporting values are meaningful only as context for that primary value.
- Every role can be populated from data the automation already collects.
- The selected consumer advertises `kpi-summary`.

Do not select it for equal-weight values, long prose, trends, or tabular detail. Use
[Metric Group](./metric-group.md) for peer metrics and
[Native Composition](./native-composition.md) when no single grounded descriptor represents the
requested hierarchy.

## Data Roles

| Role          | Requirement                                                                              |
| ------------- | ---------------------------------------------------------------------------------------- |
| `primary`     | Exactly one metric child containing the dominant label, numeric value, and optional unit |
| `subtitle`    | Optional text child containing short supporting context                                  |
| `description` | Optional text child containing additional context                                        |
| `alert`       | Optional text child containing a producer-evaluated condition or unavailable-data message |

## Payload

```json
{
  "id": "work-items.summary",
  "type": "kpi-summary",
  "children": [
    {
      "slot": "primary",
      "element": {
        "id": "work-items.active",
        "type": "metric",
        "label": "Active",
        "value": 3
      }
    },
    {
      "slot": "subtitle",
      "element": {
        "id": "work-items.new",
        "type": "text",
        "content": "2 new work items"
      }
    },
    {
      "slot": "description",
      "element": {
        "id": "work-items.sprint",
        "type": "text",
        "content": "Sprint: 4/8 - 18/8"
      }
    }
  ]
}
```

The descriptor never selects typography, coordinates, columns, spans, or responsive behavior.
An alert may declare text `style: "error"` when the producer has confirmed the agreed error
condition. The consumer maps that intent to its theme. An unavailable observation is not a
confirmed error or a zero; use the confirmed unavailable-data message and semantic treatment.
The [alert-policy questions](../../SKILL.md#required-design-clarification) determine triggers,
timing, placement, clearing, and missing-data behavior before an automation is changed.

## Capability and Confirmation

If `kpi-summary` is unsupported, offer a supported native composition rather than publishing an
unsupported or invented element. Before modifying an automation, show and confirm the exact
role-to-source mapping. For Work Items:

```text
primary.value <- count(state in Active, In Progress)
primary.label <- "Active"
subtitle.content <- count(state == New) + " new work items"
description.content <- "Sprint: " + sprintStart + " - " + sprintEnd
alert.content <- overdueCount + " items passed their due date" when overdueCount > 0
alert.style <- "error" when overdueCount > 0
```

The alert is illustrative and requires a confirmed policy and sufficient already-collected
data. Follow that policy for cleared or unavailable data; do not infer a healthy count or
add an alert when the user chose None. Keep source fields, state mappings, timing rules, and
calculations in the producer's prompt or configuration, not this reusable descriptor.
Include meaningful text so emphasis does not rely on color alone.

Do not add a source call to populate a role. Use `Unavailable` for an approved optional string
role when the already-collected value is absent.
