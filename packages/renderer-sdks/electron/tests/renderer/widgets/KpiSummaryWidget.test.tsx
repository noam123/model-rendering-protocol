import assert from "node:assert/strict";
import test from "node:test";
import type { KpiSummaryElement } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { KpiSummaryWidget } from "../../../src/renderer/widgets/KpiSummaryWidget.js";

function render(element: KpiSummaryElement): string {
  return renderToStaticMarkup(<KpiSummaryWidget element={element} />);
}

test("renders a primary KPI and named supporting slots", () => {
  const markup = render({
    id: "work-items.summary",
    type: "kpi-summary",
    children: [
      {
        slot: "description",
        element: {
          id: "work-items.sprint",
          type: "text",
          content: "Sprint: 4/8 - 18/8",
        },
      },
      {
        slot: "primary",
        element: {
          id: "work-items.active",
          type: "metric",
          label: "Active",
          value: 3,
        },
      },
      {
        slot: "subtitle",
        element: {
          id: "work-items.new",
          type: "text",
          content: "2 new work items",
        },
      },
    ],
  });

  assert.match(markup, /aria-label="Active"/);
  assert.match(markup, /mrp-kpi-summary__value">3<\/strong>/);
  assert.match(markup, /<p class="mrp-kpi-summary__label">Active<\/p>/);
  assert.match(markup, /<dd>2 new work items<\/dd>/);
  assert.match(markup, /<dd>Sprint: 4\/8 - 18\/8<\/dd>/);
  assert.ok(markup.indexOf("2 new work items") < markup.indexOf("Sprint:"));
});

test("omits the supporting-facts region when facts are absent", () => {
  const markup = render({
    id: "availability.summary",
    type: "kpi-summary",
    children: [
      {
        slot: "primary",
        element: {
          id: "availability.value",
          type: "metric",
          label: "Availability",
          value: 99.9,
          unit: "%",
        },
      },
    ],
  });

  assert.match(markup, /99\.9<span class="mrp-kpi-summary__unit"> %<\/span>/);
  assert.doesNotMatch(markup, /<dl/);
  assert.doesNotMatch(markup, /mrp-kpi-summary__alert/);
});

test("renders producer-declared error emphasis without inferring an error from alert text", () => {
  for (const emphasized of [true, false]) {
    const markup = render({
      id: "service.summary",
      type: "kpi-summary",
      children: [
        {
          slot: "alert",
          element: {
            id: "service.alert",
            type: "text",
            content: emphasized ? "One service needs attention" : "Status unavailable",
            ...(emphasized ? { style: "error" as const } : {}),
          },
        },
        { slot: "primary", element: { id: "service.count", type: "metric", label: "Services", value: 4 } },
      ],
    });
    assert.match(markup, /mrp-kpi-summary__alert/);
    if (emphasized) {
      assert.match(markup, /mrp-text--error">One service needs attention/);
    } else {
      assert.doesNotMatch(markup, /mrp-text--error/);
      assert.match(markup, /Status unavailable/);
    }
  }
});

test("honors existing semantic error styles on supporting KPI text", () => {
  const markup = render({
    id: "service.summary",
    type: "kpi-summary",
    children: [
      { slot: "primary", element: { id: "service.count", type: "metric", label: "Services", value: 4 } },
      { slot: "subtitle", element: { id: "service.note", type: "text", content: "Needs attention", style: "error" } },
    ],
  });
  assert.match(markup, /<dd class="mrp-text--error">Needs attention<\/dd>/);
});
