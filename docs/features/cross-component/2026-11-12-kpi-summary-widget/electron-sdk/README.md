# KPI Summary Widget — electron-sdk

**Status:** Implemented.

**Global feature:** [KPI Summary Widget](../README.md).

`@mrp/electron-sdk` advertises `kpi-summary`, dispatches the element to
`KpiSummaryWidget`, resolves children by slot name, and renders the primary metric with
subordinate subtitle and description positions plus an optional alert. Producer-declared
error styling is preserved; see [semantic alert emphasis](../../2026-12-16-semantic-alert-emphasis/).

The widget does not rely on child array order and does not accept producer layout metadata.
Schema validation guarantees the primary child before rendering; the renderer still returns
no widget if an invalid unvalidated object bypasses that boundary.

Standalone KPI summaries retain the large hero presentation. When the same widget is rendered
inside a consumer-local fragment card, scoped responsive sizing removes the full-height minimum
and reduces metric and spacing scales so the primary, subtitle, and description remain visible
together before the fragment's detail elements.

Tests cover full and primary-only composites, units, semantic labels, and slot placement.
Manual Cockpit validation covers fragment-card supporting-slot visibility. Additional
narrow-width visual acceptance and non-Electron renderers remain deferred.
