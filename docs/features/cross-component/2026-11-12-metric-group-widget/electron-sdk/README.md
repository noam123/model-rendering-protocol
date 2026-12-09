# Electron SDK Metric Group Responsibility

**Status:** Implemented; manual visual acceptance remains pending.  
**Global feature:** [Metric Group Widget](../README.md).

## Responsibility and Interfaces

`@mrp/electron-sdk` advertises `metric-group` in
`packages/renderer-sdks/electron/src/shared/capabilities.ts`. Dashboard dispatch sends validated
groups to `src/renderer/widgets/MetricGroupWidget.tsx`.

The widget renders a labeled region and ordered list of native metric widgets. CSS owns an
auto-fit responsive grid and visual peer treatment.

## Invariants and Failure Behavior

- Child order and equal visual weight are preserved.
- The renderer does not infer a dominant child.
- Columns and wrapping respond to available width without producer hints.
- Values remain React text; no executable content is introduced.
- Capability advertisement and dispatch change together.

## Configuration and Validation

No SDK configuration is required. `MetricGroupWidget.test.tsx` verifies accessible labeling,
order, and the absence of producer layout metadata. `capabilities.test.ts` pins advertisement.
Manual wide and narrow review remains pending.
