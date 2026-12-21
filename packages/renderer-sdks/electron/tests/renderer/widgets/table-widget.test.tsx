import assert from "node:assert/strict";
import test from "node:test";
import type { TableColumn, TableElement, TableRow } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { TableWidget } from "../../../src/renderer/widgets/TableWidget.js";
import {
  nextTableSortPreference,
  parseTableSortPreference,
  sortTableRows,
  tableSortStorageKey,
} from "../../../src/renderer/widgets/table-widget-utils.js";

function sortedIds(rows: TableRow[], type: TableColumn["type"], direction: "ascending" | "descending" = "ascending") {
  return sortTableRows(rows, [{ id: "value", label: "Value", type }], { columnId: "value", direction }).map(
    (row) => row.id,
  );
}

test("sorts typed values and visible link labels rather than display strings or URLs", () => {
  const cases: { type: TableColumn["type"]; values: unknown[] }[] = [
    { type: "number", values: [10, 2] },
    { type: "string", values: ["Item 10", "Item 2"] },
    { type: "boolean", values: [true, false] },
    { type: "datetime", values: ["2026-12-16T08:30:00Z", "2026-12-16T10:00:00+02:00"] },
    {
      type: "link",
      values: [
        { href: "https://a.test", label: "Zebra" },
        { href: "https://z.test", label: "Alpha" },
      ],
    },
  ];
  for (const { type, values } of cases) {
    const rows = values.map((value, index) => ({ id: String(index), value }));
    assert.deepEqual(sortedIds(rows, type), ["1", "0"], type);
    assert.deepEqual(sortedIds(rows, type, "descending"), ["0", "1"], type);
  }
});

test("keeps missing and invalid typed values last in both directions", () => {
  for (const [type, invalid] of [
    ["number", "2"],
    ["datetime", "not a date"],
    ["boolean", 1],
    ["link", {}],
  ] as const) {
    const valid =
      type === "number"
        ? 2
        : type === "datetime"
          ? "2026-12-16"
          : type === "boolean"
            ? true
            : { href: "https://a.test" };
    const rows = [
      { id: "missing", value: null },
      { id: "invalid", value: invalid },
      { id: "valid", value: valid },
    ];
    assert.deepEqual(sortedIds(rows, type), ["valid", "missing", "invalid"]);
    assert.deepEqual(sortedIds(rows, type, "descending"), ["valid", "missing", "invalid"]);
  }
});

test("preserves producer tie order without mutating input, and restores exact producer order", () => {
  const rows = [
    { id: "a", value: 2 },
    { id: "b", value: 1 },
    { id: "c", value: 2 },
  ];
  const columns: TableColumn[] = [{ id: "value", label: "Value", type: "number" }];
  assert.deepEqual(sortedIds(rows, "number"), ["b", "a", "c"]);
  assert.deepEqual(sortedIds(rows, "number", "descending"), ["a", "c", "b"]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["a", "b", "c"],
  );
  assert.equal(sortTableRows(rows, columns, null), rows);
  assert.equal(sortTableRows(rows, columns, { columnId: "removed", direction: "ascending" }), rows);
});

test("cycles ascending, descending, producer order and starts a newly selected column ascending", () => {
  const ascending = nextTableSortPreference(null, "priority");
  assert.deepEqual(ascending, { columnId: "priority", direction: "ascending" });
  const descending = nextTableSortPreference(ascending, "priority");
  assert.deepEqual(descending, { columnId: "priority", direction: "descending" });
  assert.equal(nextTableSortPreference(descending, "priority"), null);
  assert.deepEqual(nextTableSortPreference(descending, "status"), { columnId: "status", direction: "ascending" });
});

test("isolates persisted preferences by app, scene, and element without delimiter collisions", () => {
  const scopes = [
    ["app", "scene", "table"],
    ["other", "scene", "table"],
    ["app", "other", "table"],
    ["app", "scene", "other"],
    ["a.b", "c", "d"],
    ["a", "b.c", "d"],
  ] as const;
  assert.equal(
    new Set(scopes.map(([app, scene, element]) => tableSortStorageKey(app, scene, element))).size,
    scopes.length,
  );
  assert.equal(tableSortStorageKey(null, "scene", "table"), null);
  const columns: TableColumn[] = [{ id: "priority", label: "Priority", type: "number" }];
  assert.deepEqual(parseTableSortPreference('{"columnId":"priority","direction":"descending"}', columns), {
    columnId: "priority",
    direction: "descending",
  });
  assert.equal(parseTableSortPreference('{"columnId":"removed","direction":"ascending"}', columns), null);
  assert.equal(parseTableSortPreference('{"columnId":"priority","direction":"invalid"}', columns), null);
  assert.equal(parseTableSortPreference("{broken", columns), null);
});

test("renders accessible sortable headers while preserving safe link behavior", () => {
  const element: TableElement = {
    id: "items",
    type: "table",
    columns: [{ id: "item", label: "Item", type: "link" }],
    rows: [
      { id: "safe", item: { href: "https://example.test/1", label: "Safe item" } },
      { id: "unsafe", item: { href: "javascript:alert(1)", label: "Unsafe item" } },
    ],
  };
  const markup = renderToStaticMarkup(<TableWidget element={element} />);
  assert.match(markup, /aria-sort="none"/);
  assert.match(markup, /aria-label="Sort by Item"/);
  assert.match(markup, /href="https:\/\/example.test\/1"/);
  assert.match(markup, /Unsafe item/);
  assert.doesNotMatch(markup, /href="javascript:/);
});

test("emphasizes only producer-marked rows, including their links", () => {
  const markup = renderToStaticMarkup(
    <TableWidget
      element={{
        id: "service.table",
        type: "table",
        columns: [{ id: "item", label: "Item", type: "link" }],
        rows: [
          { id: "one", item: { href: "https://example.test/1", label: "Needs attention" }, style: "error" },
          { id: "two", item: { href: "https://example.test/2", label: "Past due is just text" } },
        ],
      }}
    />,
  );
  assert.equal((markup.match(/class="mrp-table-row--error"/g) ?? []).length, 1);
  assert.match(markup, /class="mrp-table-row--error"><td><a href="https:\/\/example.test\/1"/);
  assert.match(markup, /<tr><td><a href="https:\/\/example.test\/2"/);
});
