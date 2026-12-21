# Semantic Alert Emphasis

**Status:** Implemented in `mrp-core` and `electron-sdk`.

**Owner boundary:** Producers evaluate domain conditions. Core validates portable semantic
intent; Electron maps it to theme colors. Neither MRP nor its setup skill collects upstream
domain data or evaluates business rules at render time.

| Owner | Record |
| ----- | ------ |
| `mrp-core` | [Protocol and validation](./mrp-core/) |
| `electron-sdk` | [Native presentation](./electron-sdk/) |

## User-Visible and Protocol Behavior

A table row may declare `style: "error"`. Its cells and links use the consumer's error color
and its row uses the error surface. Unmarked rows remain unchanged, regardless of labels or
dates. Arbitrary styling and other row style values are rejected.

A KPI Summary has an optional, order-independent `alert` text slot, with at most one alert.
The alert renders separately from subtitle and description. Producer-supplied text
`style: "error"` is honored in the alert and existing supporting slots. Missing optional slots
preserve the existing layout. Error emphasis is not operational `status`.

The authoring skill confirms whether alerts are wanted, trigger boundaries and source fields,
timing, supported severity and placement, recovery, and unavailable-data behavior. Normal,
triggered, recovered, and unavailable examples belong to design confirmation, not runtime
renderer configuration. It also confirms precedence or a combined message for overlapping
rules and the affected elements in compositions. Choosing no business alerts does not suppress
delivery failures. The same confirmation applies to non-automation producers, with the
confirmed mapping stored in producer-owned code or configuration.

## Implemented Scope and Safety

This feature includes validated semantic fields, native themed presentation, producer-owned
rules, and setup guidance. It adds no source calls, consumer date inference, raw CSS, executable
conditions, automatic history, or arbitrary row severity palette.

The confirmed Work Items producer uses one `Target date` column (`targetDate`) sourced only
from `Microsoft.VSTS.Scheduling.DueDate`, retains numeric Priority, and orders producer rows
by priority then deadline. Only unfinished items with verified past deadlines are marked.
Date-only deadlines expire after their whole day in `Asia/Jerusalem`. Missing values stay
blank; absent field coverage or malformed values must not produce a false zero or fabricated
overdue emphasis. These are producer rules, not protocol or renderer defaults.

## Configuration and Operations

Update all participating core validators and Electron renderer builds before publishing the
new alert slot. Restart already-running MCP publication and relay processes and reload the
updated Desktop app; these processes may otherwise retain older schemas. No new profile or
relay configuration is needed. A prompt change affects subsequent publications; retained
snapshots are not edited or fabricated to make a condition appear.

## Validation and Follow-Up

Core tests cover preservation, slot cardinality and type checks, and invalid row style
rejection. Electron tests cover optional alerts, semantic-only coloring, unmarked text/rows,
and styled supporting text. Browser checks cover actual theme colors, linked error rows,
sorting without losing emphasis, and normal-state recovery. The authoring skill's
[design clarification scenarios](../../../../.github/skills/connect-automation-to-mrp/2026-12-13-design-clarification-scenarios.md)
define stub-tool acceptance cases for None, overlapping rules, and non-automation producers;
they are not evidence of automated agent execution.

Deferred work includes other renderer implementations and any future separately justified
semantic row severity. Related contracts:
[KPI Summary](../2026-11-12-kpi-summary-widget/),
[sortable tables](../../components/electron-sdk/2026-12-16-sortable-tables.md),
and [producer-authoritative interactions](../2026-11-12-producer-authoritative-interactions/).
