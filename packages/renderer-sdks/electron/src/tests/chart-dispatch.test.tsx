import assert from "node:assert/strict";
import test from "node:test";
import type { ChartElement } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { MrpRenderer } from "../renderer/mrp-renderer.js";
import { ELECTRON_CAPABILITIES } from "../shared/capabilities.js";

test("dispatches standalone charts and displays unadvertised chart types explicitly", () => {
  const chart: ChartElement = {
    id: "report.history",
    type: "chart",
    chartType: "line",
    axes: { x: { type: "temporal" }, y: { type: "quantitative" } },
    series: [{ id: "example", label: "Example", points: [{ t: "2026-12-18", v: 42 }] }],
  };
  for (const element of [chart, { ...chart, chartType: "bar" as const }]) {
    const markup = renderToStaticMarkup(
      <MrpRenderer
        appId="example"
        primarySceneId="details"
        sceneIds={["details"]}
        scenes={[
          {
            sceneId: "details",
            label: "Details",
            updatedAt: null,
            sequence: 1,
            elements: [element],
            layout: { type: "stack" },
          },
        ]}
      />,
    );
    if (element.chartType === "line") assert.match(markup, /Example line chart/);
    else assert.match(markup, /Unsupported chart/);
  }
  assert.ok(ELECTRON_CAPABILITIES.supportedPrimitives.includes("chart"));
  assert.deepEqual(ELECTRON_CAPABILITIES.supportedCharts, [
    { chartType: "line", xAxisType: "temporal", yAxisType: "quantitative" },
  ]);
});
