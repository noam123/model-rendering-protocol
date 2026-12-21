import assert from "node:assert/strict";
import test from "node:test";
import type { SceneFragmentDescriptor, SceneLayout } from "@mrp/core";
import {
  createDefaultFragmentGridLayout,
  gridColumnsForWidth,
  parseFragmentGridLayout,
  reconcileFragmentGridLayout,
  resolveGridCollisions,
  toCanonicalGridPlacement,
  toDisplayGridPlacement,
} from "../../src/renderer/fragment-grid-layout-utils.js";

const fragments: SceneFragmentDescriptor[] = [
  {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work Items",
    elementIds: ["work-items.summary"],
    version: 1,
    lastPublishedAt: "2026-08-04T10:00:00.000Z",
  },
  {
    fragmentId: "pull-requests",
    producerId: "workflow.pull-requests",
    label: "Pull Requests",
    elementIds: ["pull-requests.summary"],
    version: 1,
    lastPublishedAt: "2026-08-04T10:00:00.000Z",
  },
];

const sceneLayout: SceneLayout = {
  type: "grid",
  columns: 2,
};

test("maps producer defaults onto the canonical twelve-column grid", () => {
  assert.deepEqual(createDefaultFragmentGridLayout(fragments, sceneLayout), [
    { fragmentId: "work-items", x: 0, y: 0, width: 6, height: 5 },
    { fragmentId: "pull-requests", x: 6, y: 0, width: 6, height: 5 },
  ]);
});

test("uses producer defaults when no consumer override exists", () => {
  const defaults = createDefaultFragmentGridLayout(fragments, sceneLayout);
  assert.deepEqual(reconcileFragmentGridLayout([], defaults), defaults);
});

test("keeps saved cards and appends newly published fragments", () => {
  const reconciled = reconcileFragmentGridLayout(
    [{ fragmentId: "work-items", x: 6, y: 2, width: 6, height: 4 }],
    createDefaultFragmentGridLayout(fragments, sceneLayout),
  );
  assert.deepEqual(reconciled, [
    { fragmentId: "work-items", x: 6, y: 2, width: 6, height: 4 },
    { fragmentId: "pull-requests", x: 0, y: 6, width: 6, height: 5 },
  ]);
});

test("does not reserve space for removed saved fragments", () => {
  const defaults = createDefaultFragmentGridLayout(fragments, sceneLayout);
  assert.deepEqual(
    reconcileFragmentGridLayout([{ fragmentId: "removed", x: 0, y: 40, width: 12, height: 5 }], defaults),
    defaults,
  );
});

test("pushes colliding cards below a moved card", () => {
  assert.deepEqual(
    resolveGridCollisions(
      [
        { fragmentId: "work-items", x: 0, y: 0, width: 6, height: 5 },
        { fragmentId: "pull-requests", x: 0, y: 0, width: 6, height: 3 },
      ],
      "pull-requests",
    ),
    [
      { fragmentId: "work-items", x: 0, y: 3, width: 6, height: 5 },
      { fragmentId: "pull-requests", x: 0, y: 0, width: 6, height: 3 },
    ],
  );
});

test("reflows without changing canonical wide-screen units", () => {
  const canonical = {
    fragmentId: "work-items",
    x: 6,
    y: 1,
    width: 6,
    height: 5,
  };
  const medium = toDisplayGridPlacement(canonical, 6, 0);
  assert.deepEqual(medium, {
    fragmentId: "work-items",
    x: 3,
    y: 1,
    width: 3,
    height: 5,
  });

  assert.deepEqual(toCanonicalGridPlacement(medium, 6), canonical);
  assert.deepEqual(toDisplayGridPlacement(canonical, 1, 8), {
    fragmentId: "work-items",
    x: 0,
    y: 8,
    width: 1,
    height: 5,
  });
});

test("keeps adjacent canonical cards adjacent at the medium breakpoint", () => {
  const left = toDisplayGridPlacement({ fragmentId: "left", x: 0, y: 0, width: 5, height: 3 }, 6, 0);
  const right = toDisplayGridPlacement({ fragmentId: "right", x: 5, y: 0, width: 7, height: 3 }, 6, 0);
  assert.equal(left.x + left.width, right.x);
});

test("parses valid placements and ignores malformed storage", () => {
  assert.deepEqual(
    parseFragmentGridLayout(
      JSON.stringify([
        { fragmentId: "work-items", x: 0, y: 0, width: 6, height: 5 },
        { fragmentId: "bad", x: "0", y: 0, width: 6, height: 5 },
      ]),
    ),
    [{ fragmentId: "work-items", x: 0, y: 0, width: 6, height: 5 }],
  );
  assert.deepEqual(parseFragmentGridLayout("{not-json"), []);
  assert.deepEqual(parseFragmentGridLayout(JSON.stringify({})), []);
});

test("selects responsive grid columns from the available width", () => {
  assert.equal(gridColumnsForWidth(559), 1);
  assert.equal(gridColumnsForWidth(560), 6);
  assert.equal(gridColumnsForWidth(899), 6);
  assert.equal(gridColumnsForWidth(900), 12);
});
