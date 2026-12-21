import assert from "node:assert/strict";
import test from "node:test";
import type { CompositeSceneConfiguration, SceneFragmentUpdate } from "@mrp/core";
import { InMemoryRelayStateStore } from "../../src/storage/in-memory-relay-state-store.js";
import { CompositeSceneManager } from "../../src/relay/composite-scene-manager.js";

const configuration: CompositeSceneConfiguration = {
  appId: "dev-cockpit",
  sceneId: "scene.automations",
  label: "Automations",
  layout: { type: "grid", columns: 2, gap: "medium" },
};

function fragment(fragmentId: string, producerId: string, content: string): SceneFragmentUpdate {
  return {
    fragmentId,
    producerId,
    label: fragmentId,
    elements: [
      { id: `${fragmentId}.summary`, type: "text", content },
      {
        id: `${fragmentId}.detail`,
        type: "text",
        content: `${content} details`,
      },
    ],
  };
}

function createManager(): CompositeSceneManager {
  return new CompositeSceneManager(new InMemoryRelayStateStore());
}

test("composes ordered fragments directly into one labeled scene", async () => {
  const manager = createManager();
  await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Teams summary"));
  const frame = await manager.upsertFragment(configuration, fragment("flights", "producer.flights", "Flight summary"));

  assert.equal(frame.scene.label, "Automations");
  assert.deepEqual(frame.scene.layout, configuration.layout);
  assert.match(frame.scene.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(
    frame.scene.elements.map((element) => element.id),
    ["teams.summary", "teams.detail", "flights.summary", "flights.detail"],
  );
  assert.equal(manager.getLatestFrame(configuration.appId, configuration.sceneId), frame);
});

test("propagates fragment data timestamps to every element and descriptor", async () => {
  const manager = createManager();
  const frame = await manager.upsertFragment(configuration, {
    ...fragment("flights", "producer.flights", "Flights"),
    dataAsOf: "2026-07-21T06:00:00Z",
  });

  assert.deepEqual(
    frame.scene.elements.map((element) => element.metadata?.dataAsOf),
    ["2026-07-21T06:00:00Z", "2026-07-21T06:00:00Z"],
  );
  assert.equal(frame.scene.fragments?.[0]?.dataAsOf, "2026-07-21T06:00:00Z");
});

test("retains last-known data and applies fragment errors to all elements", async () => {
  const manager = createManager();
  await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Initial"));
  const errorFrame = await manager.upsertFragment(configuration, {
    fragmentId: "teams",
    producerId: "producer.teams",
    label: "teams",
    status: {
      state: "error",
      message: "Temporarily unavailable",
      code: "rate_limited",
    },
  });

  assert.deepEqual(
    errorFrame.scene.elements.map((element) => element.status?.state),
    ["error", "error"],
  );
  assert.equal(
    errorFrame.scene.fragments?.[0]?.status?.lastSuccessfulAt,
    errorFrame.scene.elements[0]?.status?.lastSuccessfulAt,
  );
  const retainedElement = errorFrame.scene.elements[0];
  assert.equal(retainedElement?.type, "text");
  if (retainedElement?.type !== "text") {
    assert.fail("expected retained text element");
  }
  assert.equal(retainedElement.content, "Initial");

  const recoveredFrame = await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Recovered"));
  assert.equal(recoveredFrame.scene.elements[0]?.status, undefined);
});

test("rejects producer takeover, element collisions, and scene reconfiguration", async () => {
  const manager = createManager();
  await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Teams"));

  await assert.rejects(
    () => manager.upsertFragment(configuration, fragment("teams", "producer.other", "Replacement")),
    /owned by producer/,
  );
  await assert.rejects(
    () =>
      manager.upsertFragment(configuration, {
        fragmentId: "flights",
        producerId: "producer.flights",
        label: "flights",
        elements: [{ id: "teams.summary", type: "text", content: "Collision" }],
      }),
    /owned by both/,
  );
  await assert.rejects(
    () =>
      manager.upsertFragment({ ...configuration, label: "Changed" }, fragment("flights", "producer.flights", "Flights")),
    /configuration does not match/,
  );
});

test("lists metadata and atomically deletes a version-matched fragment", async () => {
  const manager = createManager();
  await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Teams"));
  await manager.upsertFragment(configuration, fragment("flights", "producer.flights", "Flights"));

  const inventory = manager.listFragments({
    appId: configuration.appId,
    sceneId: configuration.sceneId,
  });
  assert.equal(inventory.length, 2);
  assert.deepEqual(inventory[0]?.elementIds, ["flights.summary", "flights.detail"]);
  assert.equal(inventory[1]?.version, 1);

  await assert.rejects(
    () => manager.deleteFragment(configuration.appId, configuration.sceneId, "teams", 2),
    /version conflict/,
  );

  const frame = await manager.deleteFragment(configuration.appId, configuration.sceneId, "teams", 1);
  assert.deepEqual(
    frame?.scene.fragments?.map((entry) => entry.fragmentId),
    ["flights"],
  );
  assert.deepEqual(
    frame?.scene.elements.map((element) => element.id),
    ["flights.summary", "flights.detail"],
  );
});

test("retains an empty labeled scene shell after deleting the final fragment", async () => {
  const manager = createManager();
  await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Teams"));

  const frame = await manager.deleteFragment(configuration.appId, configuration.sceneId, "teams", 1);

  assert.equal(frame?.scene.label, configuration.label);
  assert.deepEqual(frame?.scene.layout, configuration.layout);
  assert.deepEqual(frame?.scene.elements, []);
  assert.deepEqual(frame?.scene.fragments, []);
});

test("isolates identical scene and fragment ids across apps", async () => {
  const manager = createManager();
  const otherConfiguration = { ...configuration, appId: "other-cockpit" };

  const devFrame = await manager.upsertFragment(configuration, fragment("teams", "producer.teams", "Dev"));
  const otherFrame = await manager.upsertFragment(otherConfiguration, fragment("teams", "producer.teams", "Other"));

  assert.notEqual(devFrame, otherFrame);
  assert.equal(manager.getLatestFrame(configuration.appId, configuration.sceneId), devFrame);
  assert.equal(manager.getLatestFrame(otherConfiguration.appId, otherConfiguration.sceneId), otherFrame);
});
