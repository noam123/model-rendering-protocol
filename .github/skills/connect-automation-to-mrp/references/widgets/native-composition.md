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

If native composition still cannot preserve the required semantics, stop and offer either:

1. a degraded supported composition; or
2. design of a reusable grounded element.

A registered namespaced `x-*` extension may be considered only when its schema, capability, and
renderer are already explicitly defined. The skill must not invent an extension during setup.
