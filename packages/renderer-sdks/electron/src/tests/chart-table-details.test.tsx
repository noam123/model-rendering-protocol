import assert from "node:assert/strict";
import test from "node:test";
import type { ChartElement, TableElement } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { LineChartWidget } from "../renderer/widgets/line-chart-widget.js";
import { prepareLineChart } from "../renderer/widgets/line-chart-utils.js";
import { TableWidget } from "../renderer/widgets/TableWidget.js";

const chart: ChartElement = {
  id: "report.history",
  type: "chart",
  chartType: "line",
  axes: { x: { type: "temporal", label: "Date" }, y: { type: "quantitative", label: "Daily close (USD)" } },
  series: [
    {
      id: "example",
      label: "Example daily close",
      points: [
        { t: "2026-12-18", v: 30 },
        { t: "2026-01-02", v: 10 },
        { t: "2026-06-05", v: 30 },
      ],
    },
  ],
  highlightExtrema: true,
};

test("sorts dates without mutating input and marks true low/high using earliest tied date", () => {
  const original = JSON.stringify(chart);
  const prepared = prepareLineChart(chart);
  assert.equal(prepared.series[0]!.minimum.t, "2026-01-02");
  assert.equal(prepared.series[0]!.maximum.t, "2026-06-05");
  assert.equal(JSON.stringify(chart), original);
  const markup = renderToStaticMarkup(<LineChartWidget element={chart} />);
  assert.match(markup, /Low: 2026-01-02 · 10/);
  assert.match(markup, /High: 2026-06-05 · 30/);
  assert.match(markup, /<circle class="mrp-line-chart__minimum"/);
  assert.match(markup, /<rect class="mrp-line-chart__maximum"/);
  assert.match(markup, /role="img"/);
});

test("renders all daily points and every series, including flat, negative and single-point data", () => {
  const daily = Array.from({ length: 366 }, (_, index) => ({
    t: new Date(Date.UTC(2025, 11, 18 + index)).toISOString().slice(0, 10),
    v: index - 200,
  }));
  const element = {
    ...chart,
    series: [
      { id: "daily", label: "Daily", points: daily },
      {
        id: "flat",
        label: "Flat",
        points: [
          { t: "2026-01-01", v: -10 },
          { t: "2026-12-18", v: -10 },
        ],
      },
      { id: "single", label: "Single", points: [{ t: "2026-01-01", v: 0 }] },
    ],
  };
  const markup = renderToStaticMarkup(<LineChartWidget element={element} />);
  assert.equal([...markup.matchAll(/<polyline/g)].length, 3);
  const coordinates = markup.match(/<polyline[^>]*points="([^"]+)"/)![1]!;
  assert.equal(coordinates.split(" ").length, daily.length);
  assert.doesNotMatch(markup, /NaN|Infinity/);
  for (const points of [element.series[1]!.points, element.series[2]!.points]) {
    const flat = renderToStaticMarkup(
      <LineChartWidget element={{ ...chart, series: [{ id: "flat", label: "Flat", points }] }} />,
    );
    assert.doesNotMatch(flat, /NaN|Infinity/);
  }
  const extreme = renderToStaticMarkup(
    <LineChartWidget
      element={{
        ...chart,
        series: [
          {
            id: "extreme",
            label: "Extreme",
            points: [
              { t: "2026-01-01", v: -1e308 },
              { t: "2026-12-18", v: 1e308 },
            ],
          },
        ],
      }}
    />,
  );
  assert.doesNotMatch(extreme, /NaN|Infinity/);
  const unmarked = renderToStaticMarkup(<LineChartWidget element={{ ...chart, highlightExtrema: false }} />);
  assert.doesNotMatch(unmarked, /mrp-line-chart__minimum|mrp-line-chart__maximum|Low:|High:/);
});

test("shows explicit errors for unsupported chart/axis types and unavailable or invalid data", () => {
  const invalidCharts: ChartElement[] = [
    ...(["bar", "area", "pie", "scatter"] as const).map((chartType) => ({ ...chart, chartType })),
    { ...chart, axes: { ...chart.axes, x: { type: "ordinal" } } },
    { ...chart, axes: { ...chart.axes, y: { type: "temporal" } } },
    { ...chart, series: [] },
    { ...chart, series: [{ ...chart.series[0]!, points: [] }] },
    { ...chart, series: [chart.series[0]!, chart.series[0]!] },
    ...["2026-02-30", "not a date", "2026-12-18T10:00:00"].map((date) => ({
      ...chart,
      series: [{ id: "bad", label: "", points: [{ t: date, v: 1 }] }],
    })),
    { ...chart, series: [{ id: "bad", label: "", points: [{ t: "2026-01-01", v: Infinity }] }] },
    {
      ...chart,
      series: [
        {
          id: "bad",
          label: "",
          points: [
            { t: "2026-01-01", v: 1 },
            { t: "2026-01-01T00:00:00Z", v: 2 },
          ],
        },
      ],
    },
  ];
  for (const element of invalidCharts) {
    const markup = renderToStaticMarkup(<LineChartWidget element={element} />);
    assert.match(markup, /role="alert"/);
    assert.doesNotMatch(markup, /<svg/);
  }
});

test("inserts full-width chart/text rows immediately below their parent rows without changing cells", () => {
  const table: TableElement = {
    id: "report.table",
    type: "table",
    columns: [
      { id: "ticker", label: "Source", type: "link" },
      { id: "low", label: "Low (USD)", type: "number" },
    ],
    rows: [
      { id: "first", ticker: { href: "https://example.com", label: "EXAMPLE" }, low: 10 },
      { id: "second", ticker: "MISSING", low: null },
    ],
    rowDetails: [
      { rowId: "first", element: chart },
      {
        rowId: "second",
        element: { id: "report.missing", type: "text", content: "History unavailable: source failed" },
      },
    ],
  };
  const markup = renderToStaticMarkup(<TableWidget element={table} />);
  assert.match(markup, /href="https:\/\/example.com\/"/);
  assert.match(markup, /<td>10<\/td>/);
  assert.equal([...markup.matchAll(/<tr/g)].length, 5);
  assert.equal([...markup.matchAll(/colSpan="2"/g)].length, 2);
  assert.ok(markup.indexOf("EXAMPLE") < markup.indexOf("<svg"));
  assert.ok(markup.indexOf("<svg") < markup.indexOf("MISSING"));
  assert.ok(markup.indexOf("MISSING") < markup.indexOf("History unavailable"));
  const { rowDetails, ...ordinary } = table;
  assert.equal([...renderToStaticMarkup(<TableWidget element={ordinary} />).matchAll(/<tr/g)].length, 3);
  assert.match(
    renderToStaticMarkup(<TableWidget element={{ ...table, rowDetails: [{ rowId: "absent", element: chart }] }} />),
    /role="alert"/,
  );
});

test("keeps details attached to sorted rows while preserving producer error emphasis and original order", () => {
  const table: TableElement = {
    id: "report.sorted",
    type: "table",
    columns: [{ id: "value", label: "Value", type: "number" }],
    rows: [
      { id: "high", value: 30, style: "error" },
      { id: "low", value: 10 },
    ],
    rowDetails: [
      {
        rowId: "high",
        element: { ...chart, id: "report.high", series: [{ ...chart.series[0]!, label: "High row chart" }] },
      },
      { rowId: "low", element: { id: "report.low", type: "text", content: "Low row details" } },
    ],
  };
  const original = JSON.stringify(table);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    for (const direction of ["ascending", "descending", null]) {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: {
          localStorage: {
            getItem: () => (direction ? JSON.stringify({ columnId: "value", direction }) : null),
          },
        },
      });
      const markup = renderToStaticMarkup(<TableWidget element={table} preferenceKey="fixture.sorted" />);
      const rows = [...markup.matchAll(/<tr(?: class="[^"]*")?>([\s\S]*?)<\/tr>/g)].slice(1).map((match) => match[1]!);
      assert.equal(rows.length, 4);
      const ascending = direction === "ascending";
      assert.match(rows[0]!, ascending ? /<td>10<\/td>/ : /<td>30<\/td>/);
      assert.match(rows[1]!, ascending ? /Low row details/ : /High row chart/);
      assert.match(rows[2]!, ascending ? /<td>30<\/td>/ : /<td>10<\/td>/);
      assert.match(rows[3]!, ascending ? /High row chart/ : /Low row details/);
      assert.match(markup, /<tr class="mrp-table-row--error"><td>30<\/td>/);
      assert.match(markup, new RegExp(`aria-sort="${direction ?? "none"}"`));
    }
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
  assert.equal(JSON.stringify(table), original);
});
