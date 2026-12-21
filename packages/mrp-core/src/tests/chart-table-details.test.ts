import assert from "node:assert/strict";
import test from "node:test";
import { SceneElementSchema, type ChartElement, type TableElement } from "../types/primitive-types.js";
import { UpsertSceneFragmentInputSchema } from "../types/scene-fragment-types.js";

const chart: ChartElement = {
  id: "report.history.example",
  type: "chart",
  chartType: "line",
  axes: { x: { type: "temporal" }, y: { type: "quantitative", label: "Value (USD)" } },
  series: [{ id: "example", label: "Example", points: [{ t: "2026-12-18", v: 42.5 }] }],
  highlightExtrema: true,
};

const table: TableElement = {
  id: "report.table",
  type: "table",
  columns: [{ id: "yearlyLow", label: "Year low (USD)", type: "number" }],
  rows: [
    { id: "example", yearlyLow: 42.5 },
    { id: "missing", yearlyLow: null },
  ],
  rowDetails: [
    { rowId: "example", element: chart },
    { rowId: "missing", element: { id: "report.history.missing", type: "text", content: "History unavailable" } },
  ],
};

test("retains chart markers and per-row chart/text details through publication validation", () => {
  const input = {
    scene: { appId: "example", sceneId: "scene.details", label: "Details", layout: { type: "stack" } },
    fragment: { fragmentId: "report", producerId: "example", label: "Report", elements: [table, chart] },
  };
  assert.deepEqual(UpsertSceneFragmentInputSchema.parse(input), input);
  const legacyTable = { ...table, rowDetails: undefined };
  assert.deepEqual(SceneElementSchema.parse(legacyTable), legacyTable);
  for (const chartType of ["bar", "area", "pie", "scatter"]) {
    assert.equal(SceneElementSchema.safeParse({ ...chart, chartType }).success, true);
  }
});

test("rejects orphaned, ambiguous or duplicate detail row references and duplicate element ids", () => {
  for (const invalid of [
    { ...table, rowDetails: [{ rowId: "unknown", element: chart }] },
    { ...table, rows: [{ id: "example" }, { id: "example" }] },
    { ...table, rowDetails: [table.rowDetails![0], table.rowDetails![0]] },
    {
      ...table,
      rowDetails: [
        { rowId: "example", element: chart },
        { rowId: "missing", element: chart },
      ],
    },
    { ...table, columns: [] },
    { ...table, rowDetails: [{ rowId: "example", element: { ...chart, id: table.id } }] },
    {
      ...table,
      rowDetails: [{ rowId: "example", element: { id: "report.other", type: "metric", label: "Value", value: 1 } }],
    },
  ]) {
    assert.equal(SceneElementSchema.safeParse(invalid).success, false);
  }
});

test("rejects non-finite chart values and malformed detail/marker fields", () => {
  assert.equal(SceneElementSchema.safeParse({ ...chart, highlightExtrema: "yes" }).success, false);
  for (const value of [Infinity, -Infinity, NaN]) {
    assert.equal(
      SceneElementSchema.safeParse({
        ...chart,
        series: [{ id: "value", label: "", points: [{ t: "2026-12-18", v: value }] }],
      }).success,
      false,
    );
  }
  assert.equal(
    SceneElementSchema.safeParse({
      ...table,
      rowDetails: [{ rowId: "example", element: { ...chart, inventedHistory: true } }],
    }).success,
    false,
  );
});
