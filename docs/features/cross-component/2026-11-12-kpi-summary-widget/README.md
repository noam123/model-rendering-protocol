# KPI Summary Widget

> Component records: [`mrp-core`](./mrp-core/) and [`electron-sdk`](./electron-sdk/).

**Status:** Implemented as a slot-addressed composite in MRP v0.2. Repository descriptors and
tests include optional alerts. The confirmed Work Items producer mapping is tracked in
[Semantic alert emphasis](../2026-12-16-semantic-alert-emphasis/); real producer execution
and live acceptance remain separate from library validation.

**Owner boundary:** `@mrp/core` owns the portable element contract and validation.
`@mrp/electron-sdk` owns accessible native rendering. The authoring skill maps
already-collected automation data into confirmed slots. Producers own values and freshness.

## User-Visible and Protocol Behavior

A KPI Summary renders one dominant metric with optional subordinate text:

| Slot          | Cardinality | Child    |
| ------------- | ----------: | -------- |
| `primary`     | Exactly one | `metric` |
| `subtitle`    | Zero or one | `text`   |
| `description` | Zero or one | `text`   |
| `alert`       | Zero or one | `text`   |

Slots are named and order-independent. The Electron widget owns their fixed visual placement;
producers provide no coordinates, spans, typography, or nested layout.

For Work Items, the intended mapping is:

| Slot          | Automation value                                |
| ------------- | ----------------------------------------------- |
| `primary`     | Active plus In Progress count, labeled `Active` |
| `subtitle`    | New work-item count                             |
| `description` | Current sprint date range                       |
| `alert`       | Confirmed overdue count or unavailable-data message |

## Ownership

| Owner                             | Responsibility                                                      |
| --------------------------------- | ------------------------------------------------------------------- |
| [`mrp-core`](./mrp-core/)         | Child-slot types, leaf child schemas, cardinality validation        |
| [`electron-sdk`](./electron-sdk/) | Capability advertisement, slot resolution, semantic markup, styling |
| `connect-automation-to-mrp` skill | Selection, confirmation, and deterministic slot mapping             |
| Producer automation               | Already-collected metric and text content                           |

## Implemented Scope

- Dedicated `kpi-summary` composite.
- Required primary metric.
- Optional subtitle, description, and alert text. See
  [Semantic alert emphasis](../2026-12-16-semantic-alert-emphasis/) for producer-owned
  conditions and native error coloring.
- Rejection of duplicate, missing, wrong-type, and flat v0.1 fields.
- Electron renderer that resolves by slot name instead of child order.
- Compact fragment-card rendering that keeps the primary metric and supporting slots visible
  together while preserving the larger standalone KPI presentation.
- Updated descriptor example and mapping instructions.

## Safety and Failure Behavior

`SceneElementSchema` is authoritative; the descriptor is not another runtime schema.
Text children remain plain or Markdown text elements and introduce no executable surface.
Leaf elements reject children. Generic unrestricted recursive composites remain deferred.

## Configuration and Validation

No new relay or profile configuration is required. Consumers advertise `kpi-summary`.
Core tests cover valid order-independent slots and invalid cardinality and legacy payloads.
Electron tests cover complete and primary-only rendering plus capability advertisement.
Manual Cockpit validation covers supporting-slot visibility inside a consumer-local dashboard
card.

## Deferred Scope

- Further producer-specific changes and real automation execution.
- Additional narrow-width visual acceptance against the Cockpit design.
- Other renderer implementations.
- Additional composite widgets without a concrete use case.

## Related Records

- [MRP v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md)
- [Simplified scene model](../../../architecture/2026-11-30-simplified-scene-and-composite-element-model.md)
- [Simplified multi-scene protocol](../2026-11-30-simplified-multi-scene-protocol/)
