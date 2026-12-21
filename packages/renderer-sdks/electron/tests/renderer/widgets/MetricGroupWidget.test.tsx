import assert from "node:assert/strict";
import test from "node:test";
import type { MetricGroupElement } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { MetricGroupWidget } from "../../../src/renderer/widgets/MetricGroupWidget.js";

function render(element: MetricGroupElement): string {
  return renderToStaticMarkup(<MetricGroupWidget element={element} />);
}

test("renders peer metrics in producer order without layout metadata", () => {
  const markup = render({
    id: "flight-control.environments",
    type: "metric-group",
    label: "Environment status",
    metrics: [
      {
        id: "flight-control.environments.production",
        type: "metric",
        label: "Production",
        value: 92,
        unit: "%",
      },
      {
        id: "flight-control.environments.staging",
        type: "metric",
        label: "Staging",
        value: 81,
        unit: "%",
      },
    ],
  });

  assert.match(markup, /aria-labelledby="flight-control\.environments-label"/);
  assert.match(markup, />Environment status<\/h2>/);
  assert.ok(markup.indexOf("Production") < markup.indexOf("Staging"));
  assert.doesNotMatch(markup, /columns|span|row/);
});
