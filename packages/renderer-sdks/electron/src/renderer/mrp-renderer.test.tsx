import assert from "node:assert/strict";
import test from "node:test";
import type { SceneElement, SceneFragmentDescriptor } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { MrpRenderer, filterHiddenFragmentElements, isCustomizableOverviewScene } from "./mrp-renderer.js";

const elements: SceneElement[] = [
  { id: "teams.summary", type: "text", content: "Teams" },
  { id: "teams.detail", type: "text", content: "Teams detail" },
  { id: "flights.summary", type: "text", content: "Flights" },
];

const fragments: SceneFragmentDescriptor[] = [
  {
    fragmentId: "teams",
    producerId: "workflow.teams",
    label: "Teams",
    elementIds: ["teams.summary", "teams.detail"],
    version: 1,
    lastPublishedAt: "2026-07-30T10:00:00.000Z",
  },
  {
    fragmentId: "flights",
    producerId: "workflow.flights",
    label: "Flights",
    elementIds: ["flights.summary"],
    version: 1,
    lastPublishedAt: "2026-07-30T10:00:00.000Z",
  },
];

test("filters every element owned by a hidden fragment", () => {
  assert.deepEqual(
    filterHiddenFragmentElements(elements, fragments, new Set(["teams"])).map((element) => element.id),
    ["flights.summary"],
  );
});

test("enables consumer-local cards only for the primary overview scene", () => {
  assert.equal(isCustomizableOverviewScene(true, "scene.overview", "scene.overview", 2), true);
  assert.equal(isCustomizableOverviewScene(true, "scene.work-items", "scene.overview", 1), false);
  assert.equal(isCustomizableOverviewScene(false, "scene.overview", "scene.overview", 2), false);
});

test("renders labeled scene tabs in app-profile order", () => {
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview", "scene.work-items"]}
      scenes={[
        {
          sceneId: "scene.work-items",
          label: "Work Items",
          updatedAt: "2026-11-30T08:00:00.000Z",
          sequence: 2,
          elements: [],
          layout: { type: "stack" },
        },
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-11-30T08:00:00.000Z",
          sequence: 1,
          elements: [],
          layout: { type: "grid", columns: 2 },
        },
      ]}
    />,
  );

  assert.ok(markup.indexOf("Overview") < markup.indexOf("Work Items"));
  assert.match(markup, /aria-label="App scenes"/);
  assert.match(markup, /class="mrp-scene-pane"/);
});
