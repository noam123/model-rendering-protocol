import assert from "node:assert/strict";
import test from "node:test";
import type { SceneFragmentDescriptor } from "@mrp/core";
import type { MrpConsumerSceneState } from "../../src/types/mrp-consumer-types.js";
import {
  collectUpdatedProducerIds,
  producerIdsForScene,
  resolveFragmentSceneId,
} from "../../src/renderer/fragment-navigation-utils.js";

const overviewFragment: SceneFragmentDescriptor = {
  fragmentId: "work-items-summary",
  producerId: "workflow.work-items",
  label: "Work Items",
  elementIds: ["work-items.count"],
  version: 3,
  lastPublishedAt: "2026-12-14T10:00:00.000Z",
};

function createScene(sceneId: string, fragments: SceneFragmentDescriptor[] = []): MrpConsumerSceneState {
  return {
    sceneId,
    label: sceneId,
    updatedAt: "2026-12-14T10:00:00.000Z",
    sequence: 1,
    elements: [],
    fragments,
  };
}

test("links an overview fragment to the unique detail scene owned by the same producer", () => {
  const detailFragment = { ...overviewFragment, fragmentId: "work-items-detail" };
  assert.equal(
    resolveFragmentSceneId(
      overviewFragment,
      [createScene("scene.overview", [overviewFragment]), createScene("scene.work-items", [detailFragment])],
      "scene.overview",
    ),
    "scene.work-items",
  );
});

test("does not link a fragment when producer ownership is missing or ambiguous", () => {
  const matchingFragment = { ...overviewFragment, fragmentId: "detail" };
  assert.equal(
    resolveFragmentSceneId(
      overviewFragment,
      [
        createScene("scene.overview", [overviewFragment]),
        createScene("scene.first", [matchingFragment]),
        createScene("scene.second", [matchingFragment]),
      ],
      "scene.overview",
    ),
    null,
  );
  assert.equal(
    resolveFragmentSceneId(
      overviewFragment,
      [createScene("scene.overview", [overviewFragment]), createScene("scene.other")],
      "scene.overview",
    ),
    null,
  );
});

test("reports only version increases for previously observed fragments", () => {
  const previousVersions = new Map([
    [JSON.stringify(["scene.overview", "work-items-summary"]), 2],
    [JSON.stringify(["scene.other", "other"]), 5],
  ]);
  const result = collectUpdatedProducerIds(previousVersions, [
    createScene("scene.overview", [overviewFragment]),
    createScene("scene.new", [{ ...overviewFragment, fragmentId: "new", producerId: "workflow.new" }]),
  ]);

  assert.deepEqual([...result.updatedProducerIds], ["workflow.work-items"]);
  assert.equal(result.currentVersions.get(JSON.stringify(["scene.overview", "work-items-summary"])), 3);
});

test("returns every producer represented in a scene", () => {
  const scene = createScene("scene.work-items", [
    overviewFragment,
    { ...overviewFragment, fragmentId: "builds", producerId: "workflow.builds" },
  ]);
  assert.deepEqual([...producerIdsForScene(scene)], ["workflow.work-items", "workflow.builds"]);
});
