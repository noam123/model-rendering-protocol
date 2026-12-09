# Metric Group Widget

> Component records: [`mrp-core`](./mrp-core/) and [`electron-sdk`](./electron-sdk/).

**Status:** Implemented in the protocol, Electron SDK, and authoring descriptor. Manual visual
acceptance remains pending.

**Owner boundary:** `@mrp/core` owns the portable `metric-group` contract and validation.
`@mrp/electron-sdk` advertises support and owns accessible responsive arrangement. The
`connect-automation-to-mrp` skill owns authoring-time matching and deterministic field mapping.

## User-Visible and Protocol Behavior

A Metric Group presents a small ordered set of numeric metrics as semantic peers. No child is
dominant. Producers provide the group label, child metric data, and order; consumers determine
columns, wrapping, spacing, and breakpoints.

## Ownership

| Owner                             | Responsibility                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------ |
| [`mrp-core`](./mrp-core/)         | Element type, nested metric contract, union membership, Zod validation         |
| [`electron-sdk`](./electron-sdk/) | Capability advertisement, dispatch, accessible markup, responsive grid         |
| `connect-automation-to-mrp` skill | Grounded matching, confirmation, deterministic prompt mapping                  |
| Producer automation               | Already-collected numeric values, labels, units, thresholds, trends, and order |

## End-to-End Flow

```mermaid
flowchart LR
  intent["Equal-weight metric intent"] --> descriptor["Metric Group descriptor"]
  result["Existing automation result"] --> descriptor
  descriptor --> mapping["Confirmed ordered field mapping"]
  mapping --> producer["Producer run"]
  producer --> core["@mrp/core validation"]
  core --> relay["MRP relay"]
  relay --> consumer["Responsive native renderer"]
```

## Implemented Scope

- Required non-empty group label.
- One or more ordered native nested metrics, with operational state owned by the group.
- General `SceneElementSchema` validation.
- Electron capability advertisement, dispatch, and responsive auto-fit grid.
- Progressive authoring descriptor and native-composition fallback.

## Explicitly Deferred Scope

- Manual visual acceptance with real automation data.
- Non-Electron renderers.
- Group-level interaction behavior.
- Producer-controlled columns, coordinates, spans, and breakpoints.
- Machine-readable descriptor catalogue tooling.

## Architecture and Safety Decisions

Metric Group is distinct from KPI Summary: all child metrics are peers, while KPI Summary has one
dominant value and subordinate facts. The protocol intentionally omits layout fields so setup
does not calculate responsive geometry. Metric order is meaningful and preserved.

The native-composition fallback is an authoring descriptor, not a generic protocol element.
Setup may combine only consumer-advertised native primitives. It must not invent a `custom`
payload or an unregistered `x-*` extension.

## Configuration and Operations

No relay or app configuration changes are required. Consumers advertise `metric-group` in
`supportedPrimitives`. Unsupported consumers receive separate native metrics through an
authoring-time composition.

## Validation Coverage

- Core tests accept ordered peer metrics and reject empty groups.
- Electron tests verify accessible group labeling, child order, and absence of layout metadata.
- Capability tests pin `metric-group` advertisement.
- Manual responsive review remains pending.

## Follow-Up

- Use the descriptor with the first concrete equal-weight automation overview.
- See [KPI Summary Widget](../2026-11-12-kpi-summary-widget/),
  [MRP Protocol Specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md), and
  [Automation Integration Guide](../../../setup/2026-11-12-automation-integration-guide.md).
