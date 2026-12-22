# Electron Line Charts and Table Detail Rows

**Status:** Implemented. Owner: `electron-sdk`; [global behavior and wire example](../).

## Inputs, Outputs, and Design

`src/renderer/widgets/line-chart-utils.ts` validates the supported temporal-line/quantitative
combination, nonempty series, finite values and unique ISO timestamps; it sorts copies and
computes each series' low/high with earliest-date ties. Expected data errors have a specific
validation-error type; unrelated programming failures are not swallowed.

`src/renderer/widgets/line-chart-widget.tsx` draws every point in an SVG line chart. Dates
scale by timestamp and all series share the numeric scale. Constant/single-point data is
centered; low/high use circle/square markers and visible date/value legend entries when
`highlightExtrema` is true. Accessible names, text labels, native tooltips and theme tokens
avoid dependence on color alone. Narrow views scroll the plot horizontally rather than
discarding points or labels.
The plot observes its available container width and uses matching SVG coordinates with a
fixed vertical plotting range, rather than centering a fixed-aspect drawing inside a wide
row. Text and markers remain unscaled. UTC calendar-quarter boundaries (January 1, April 1,
July 1, October 1) and range endpoints are positioned by elapsed time, without adding data
points. Labels use additional non-overlapping rows when adjacent dates are too close.

`src/renderer/widgets/TableWidget.tsx` retains ordinary rows/cells/links and inserts a
full-column detail row immediately below each owning row. It validates `row.details.elements`
and renders each chart/text element in producer order using the shared chart and safe text
widgets, with nested operational status and data timestamp when supplied. Multiple elements
share the full-width detail cell; no row-ID lookup is needed. Empty arrays add no detail row.
Tables with details have a
keyboard-focusable horizontal scroller and a consumer-owned minimum width per column;
ordinary tables retain their existing layout.
Consumer-local sorting moves each row together with its detail; producer-declared error
emphasis and the existing sort preference behavior remain unchanged.
`src/renderer/mrp-renderer.tsx` dispatches standalone charts through the same widget.

`src/shared/capabilities.ts` advertises only temporal line charts with quantitative values,
and chart/text row details. Other protocol chart kinds remain explicit unsupported messages,
not empty UI. Invalid or absent series also shows an explicit error, never a zero-valued
placeholder. Chart rendering never requests domain data or interprets a stock-selection rule.

## Configuration, Validation, and Deferred Work

Rebuild core then Electron; no added packages or profile configuration. Existing themes and
responsive scene layouts apply. Rows/details are always visible, not expandable controls.

`tests/renderer/widgets/chart-table-details.test.tsx` covers extrema/ties, input immutability, complete
daily series, flat/negative/single-point values, invalid/unsupported data, unchanged cell/link
rendering and row order, ordered multi-element details, ID-less rows, empty details, nested
status/timestamps, and full-column spans. `src/tests/chart-dispatch.test.tsx`
covers standalone renderer dispatch and explicitly unsupported chart types. Existing capability
tests include the newly dispatched primitive.
Sorted-detail coverage exercises ascending, descending and restored producer order while
retaining row error emphasis and leaving the input unchanged.
Axis coverage includes non-observation quarter dates, exact endpoints, short/single-point
ranges, leap-year spacing and narrow-width label staggering. Wide/narrow unpublished report
fixtures verify container-width plots, readable text and horizontal overflow behavior.

Deferred: non-line charts, ordinal/quantitative x axes, external chart libraries, pointer
crosshairs, chart editing, and any data acquisition. Deployment is distinct from live report
publication; local fixtures do not authorize a real profile or report update. The previous
table-level detail container is rejected explicitly; upgrade producers, retained payloads,
publication services and consumers together before activation. See
[SDK architecture](../../../../../packages/renderer-sdks/electron/README.md) and the
[global record](../).
