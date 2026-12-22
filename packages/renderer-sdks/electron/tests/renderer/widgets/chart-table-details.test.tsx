import assert from "node:assert/strict";
import test from "node:test";
import type { ChartElement, TableElement } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { LineChartWidget } from "../../../src/renderer/widgets/line-chart-widget.js";
import { createTemporalTicks, prepareLineChart } from "../../../src/renderer/widgets/line-chart-utils.js";
import { TableWidget } from "../../../src/renderer/widgets/TableWidget.js";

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

test("labels calendar-quarter boundaries at proportional instants without synthesizing price samples", () => {
  const points = [
    { t: "2025-12-18", v: 10 },
    { t: "2026-12-18", v: 20 },
  ];
  const minimumTime = Date.parse(points[0]!.t);
  const maximumTime = Date.parse(points[1]!.t);
  const ticks = createTemporalTicks(minimumTime, maximumTime, 78, 1182);
  assert.deepEqual(
    ticks.map((tick) => tick.label),
    ["2025-12-18", "2026-01-01", "2026-04-01", "2026-07-01", "2026-10-01", "2026-12-18"],
  );
  for (const tick of ticks) {
    assert.equal(tick.position, 78 + ((tick.time - minimumTime) / (maximumTime - minimumTime)) * 1104);
  }
  const markup = renderToStaticMarkup(
    <LineChartWidget element={{ ...chart, series: [{ id: "annual", label: "Annual", points }] }} />,
  );
  for (const tick of ticks) assert.ok(markup.includes(tick.label));
  assert.equal(markup.match(/<polyline[^>]*points="([^"]+)"/)![1]!.split(" ").length, 2);
});

test("staggers colliding quarter and endpoint labels on narrow plots, including short and leap-year ranges", () => {
  const ticks = createTemporalTicks(Date.parse("2025-12-18"), Date.parse("2026-12-18"), 78, 402);
  assert.equal(ticks.length, 6);
  assert.ok(ticks.some((tick) => tick.row > 0));
  for (const row of new Set(ticks.map((tick) => tick.row))) {
    const rowTicks = ticks.filter((tick) => tick.row === row);
    let previousEnd = -Infinity;
    for (const tick of rowTicks) {
      const labelLeft = tick.labelPosition - (tick.textAnchor === "start" ? 0 : tick.textAnchor === "end" ? 76 : 38);
      assert.ok(labelLeft >= previousEnd + 8);
      assert.ok(labelLeft >= 78 && labelLeft + 76 <= 402);
      previousEnd = labelLeft + 76;
    }
  }
  const short = createTemporalTicks(Date.parse("2026-03-31"), Date.parse("2026-04-02"), 78, 402);
  assert.deepEqual(
    short.map((tick) => tick.label),
    ["2026-03-31", "2026-04-01", "2026-04-02"],
  );
  const leap = createTemporalTicks(Date.parse("2024-01-01"), Date.parse("2024-07-01"), 78, 402);
  assert.deepEqual(
    leap.map((tick) => tick.label),
    ["2024-01-01", "2024-04-01", "2024-07-01"],
  );
  assert.equal((leap[1]!.position - 78) / 324, 91 / 182);
  const instant = Date.parse("2026-04-01T10:00:00Z");
  assert.deepEqual(
    createTemporalTicks(instant, instant, 78, 402).map((tick) => tick.label),
    ["2026-04-01"],
  );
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

test("renders ordered row-owned chart/text elements in full-width details without changing cells", () => {
  const table: TableElement = {
    id: "report.table",
    type: "table",
    columns: [
      { id: "ticker", label: "Source", type: "link" },
      { id: "low", label: "Low (USD)", type: "number" },
    ],
    rows: [
      {
        id: "first",
        ticker: { href: "https://example.com", label: "EXAMPLE" },
        low: 10,
        details: {
          elements: [
            chart,
            {
              id: "report.note",
              type: "text",
              content: "Observations verified.",
              status: { state: "degraded", message: "Partial coverage", detail: "Some dates unavailable" },
              metadata: { dataAsOf: "2026-12-18T16:00:00Z" },
            },
            { ...chart, id: "report.comparison", series: [{ ...chart.series[0]!, label: "Comparison trend" }] },
          ],
        },
      },
      {
        ticker: "MISSING",
        low: null,
        details: {
          elements: [{ id: "report.missing", type: "text", content: "History unavailable: source failed" }],
        },
      },
    ],
  };
  const markup = renderToStaticMarkup(<TableWidget element={table} />);
  assert.match(markup, /href="https:\/\/example.com\/"/);
  assert.match(markup, /<td>10<\/td>/);
  assert.equal([...markup.matchAll(/<tr/g)].length, 5);
  assert.equal([...markup.matchAll(/colSpan="2"/g)].length, 2);
  assert.equal([...markup.matchAll(/<svg/g)].length, 2);
  assert.ok(markup.indexOf("EXAMPLE") < markup.indexOf("<svg"));
  assert.ok(markup.indexOf("<svg") < markup.indexOf("Observations verified."));
  assert.ok(markup.indexOf("Observations verified.") < markup.indexOf("Comparison trend"));
  assert.ok(markup.indexOf("Comparison trend") < markup.indexOf("MISSING"));
  assert.ok(markup.indexOf("MISSING") < markup.indexOf("History unavailable"));
  assert.match(markup, /Partial coverage: Some dates unavailable/);
  assert.match(markup, /Data as of 2026-12-18T16:00:00Z/);
  const ordinary = { ...table, rows: table.rows.map(({ details, ...row }) => row) };
  assert.equal([...renderToStaticMarkup(<TableWidget element={ordinary} />).matchAll(/<tr/g)].length, 3);
  assert.doesNotMatch(renderToStaticMarkup(<TableWidget element={ordinary} />), /mrp-table-with-details/);
  const empty = { ...table, rows: [{ ticker: "EMPTY", details: { elements: [] } }] };
  assert.doesNotMatch(renderToStaticMarkup(<TableWidget element={empty} />), /mrp-table-detail|mrp-table-with-details/);
  assert.match(
    renderToStaticMarkup(<TableWidget element={{ ...table, rows: [{ details: { elements: [chart, chart] } }] }} />),
    /role="alert"/,
  );
});

test("keeps details attached to sorted rows while preserving producer error emphasis and original order", () => {
  const table: TableElement = {
    id: "report.sorted",
    type: "table",
    columns: [{ id: "value", label: "Value", type: "number" }],
    rows: [
      {
        id: "high",
        value: 30,
        style: "error",
        details: {
          elements: [
            { ...chart, id: "report.high", series: [{ ...chart.series[0]!, label: "High row chart" }] },
            { id: "report.high.note", type: "text", content: "High row explanation" },
          ],
        },
      },
      {
        id: "low",
        value: 10,
        details: { elements: [{ id: "report.low", type: "text", content: "Low row details" }] },
      },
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
      assert.match(rows[ascending ? 3 : 1]!, /High row explanation/);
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
