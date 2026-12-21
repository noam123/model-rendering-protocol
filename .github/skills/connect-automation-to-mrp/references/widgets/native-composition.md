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
