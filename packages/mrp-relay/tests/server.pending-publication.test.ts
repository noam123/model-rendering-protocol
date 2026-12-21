import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { PublicationOutbox, type UpsertSceneFragmentInput } from "@mrp/producer-sdk";
import { createMrpServerRuntime } from "../src/runtime.js";
import { startMrpRelayServer } from "../src/server.js";
import { InMemoryRelayStateStore } from "../src/storage/in-memory-relay-state-store.js";
import { JsonSnapshotRelayStateStore } from "../src/storage/json-snapshot-relay-state-store.js";

const input: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.overview",
    label: "Overview",
    layout: { type: "stack" },
  },
  fragment: {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work items",
    elements: [{ id: "work-items.summary", type: "text", content: "Three active items" }],
  },
};

function refreshUrl(host: string, port: number): string {
  return (
    `http://${host}:${port}/v1/apps/${input.scene.appId}/scenes/${input.scene.sceneId}` +
    `/fragments/${input.fragment.fragmentId}/refresh`
  );
}

test("drains pending publications through canonical relay processing on startup", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-relay-pending-"));
  const publicationOutbox = new PublicationOutbox({ mrpHome });
  await publicationOutbox.retainLatest(input);
  const stateStore = new JsonSnapshotRelayStateStore({ mrpHome });
  const runtime = createMrpServerRuntime({
    stateStore,
    publicationOutbox,
  });
  const relay = await startMrpRelayServer({ host: "127.0.0.1", port: 0, runtime });
  try {
    assert.equal(runtime.composites.getLatestFrame(input.scene.appId, input.scene.sceneId)?.scene.elements.length, 1);
    assert.equal(
      await publicationOutbox.get(input.scene.appId, input.scene.sceneId, input.fragment.fragmentId),
      undefined,
    );
    const storedApps = await new JsonSnapshotRelayStateStore({ mrpHome }).loadApps();
    assert.equal(storedApps[0]?.scenes[0]?.fragments[0]?.fragmentId, input.fragment.fragmentId);
  } finally {
    await relay.close();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("refreshes only the requested pending fragment and returns the exact missing response", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-relay-pending-"));
  const publicationOutbox = new PublicationOutbox({ mrpHome });
  const runtime = createMrpServerRuntime({
    stateStore: new InMemoryRelayStateStore(),
    publicationOutbox,
  });
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["consumer-key"],
    runtime,
  });
  const headers = { authorization: "Bearer consumer-key" };
  try {
    const unauthorizedResponse = await fetch(refreshUrl(relay.host, relay.port), { method: "POST" });
    assert.equal(unauthorizedResponse.status, 401);

    const missingResponse = await fetch(refreshUrl(relay.host, relay.port), { method: "POST", headers });
    assert.equal(missingResponse.status, 404);
    assert.deepEqual(await missingResponse.json(), { error: "pending_publication_not_found" });

    await publicationOutbox.retainLatest(input);
    const refreshedResponse = await fetch(refreshUrl(relay.host, relay.port), { method: "POST", headers });
    assert.equal(refreshedResponse.status, 200);
    assert.deepEqual(await publicationOutbox.list(), []);
    assert.equal(runtime.composites.getLatestFrame(input.scene.appId, input.scene.sceneId)?.scene.elements.length, 1);
  } finally {
    await relay.close();
    await rm(mrpHome, { recursive: true, force: true });
  }
});
