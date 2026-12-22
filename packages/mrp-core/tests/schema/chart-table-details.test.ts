import assert from "node:assert/strict";
import test from "node:test";
import { SceneElementSchema, type ChartElement, type TableElement } from "../../src/types/primitive-types.js";
import { UpsertSceneFragmentInputSchema } from "../../src/types/scene-fragment-types.js";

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
    {
      id: "example",
      yearlyLow: 42.5,
      details: {
        elements: [chart, { id: "report.history.note", type: "text", content: "Supplied close observations." }],
      },
    },
    {
      id: "missing",
      yearlyLow: null,
      details: { elements: [{ id: "report.history.missing", type: "text", content: "History unavailable" }] },
    },
  ],
};

test("retains chart markers and per-row chart/text details through publication validation", () => {
  const input = {
    scene: { appId: "example", sceneId: "scene.details", label: "Details", layout: { type: "stack" } },
    fragment: { fragmentId: "report", producerId: "example", label: "Report", elements: [table, chart] },
  };
  assert.deepEqual(UpsertSceneFragmentInputSchema.parse(input), input);
  const ordinaryTable = { ...table, rows: [{ yearlyLow: null, source: { href: "https://example.com" } }] };
  assert.deepEqual(SceneElementSchema.parse(ordinaryTable), ordinaryTable);
  const idlessTable = { ...table, rows: [{ yearlyLow: 42.5, details: { elements: [chart] } }] };
  assert.deepEqual(SceneElementSchema.parse(idlessTable), idlessTable);
  const emptyDetails = { ...table, columns: [], rows: [{ details: { elements: [] } }] };
  assert.deepEqual(SceneElementSchema.parse(emptyDetails), emptyDetails);
  for (const chartType of ["bar", "area", "pie", "scatter"]) {
    assert.equal(SceneElementSchema.safeParse({ ...chart, chartType }).success, true);
  }
});

test("rejects duplicate detail ids within a row, across rows, and against the containing table", () => {
  for (const invalid of [
    { ...table, rows: [{ details: { elements: [chart, chart] } }] },
    { ...table, rows: [{ details: { elements: [chart] } }, { details: { elements: [chart] } }] },
    { ...table, rows: [{ details: { elements: [{ ...chart, id: table.id }] } }] },
  ]) {
    assert.equal(SceneElementSchema.safeParse(invalid).success, false);
  }
});

test("validates reserved row details and rejects the obsolete table-level representation", () => {
  for (const invalid of [
    { ...table, columns: [] },
    { ...table, rowDetails: [{ rowId: "example", element: chart }] },
    ...[null, "Unvalidated cell", {}, { elements: chart }, { elements: [chart], pixelWidth: 100 }].map((details) => ({
      ...table,
      rows: [{ details }],
    })),
    ...[
      { id: "report.other", type: "metric", label: "Value", value: 1 },
      { ...chart, inventedHistory: true },
      table,
    ].map((element) => ({ ...table, rows: [{ details: { elements: [element] } }] })),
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
      rows: [{ details: { elements: [{ ...chart, highlightExtrema: "yes" }] } }],
    }).success,
    false,
  );
});
