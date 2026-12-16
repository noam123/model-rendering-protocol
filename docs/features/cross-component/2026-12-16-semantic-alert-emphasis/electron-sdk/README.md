# Semantic Alert Emphasis — electron-sdk

**Status:** Implemented. **Global contract:** [Semantic Alert Emphasis](../README.md).

Electron consumes validated rows and named KPI children.
[`TableWidget.tsx`](../../../../../packages/renderer-sdks/electron/src/renderer/widgets/TableWidget.tsx)
marks only explicitly styled error rows; local sorting retains row values and emphasis.
[`KpiSummaryWidget.tsx`](../../../../../packages/renderer-sdks/electron/src/renderer/widgets/KpiSummaryWidget.tsx)
renders the optional alert and honors supporting text's error style.
[`styles.css`](../../../../../packages/renderer-sdks/electron/src/renderer/styles.css)
maps intent to `--mrp-error` and `--mrp-error-surface`, including links inside error rows.

There are no column-name conventions, deadline comparisons, source calls, or business
conditions in the renderer. Unknown/unavailable observations have no inferred red treatment.
Normal producer updates clear emphasis by omitting the semantic style.

Rebuild the SDK and reopen Desktop to load the presentation. Unit tests cover optional
alerts, supporting text, marked rows, and unchanged unmarked rows. Browser validation covers
computed colors and preservation through sorting and recovery. Non-Electron consumers and
additional row severity values remain deferred.
