import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { UpsertSceneFragmentInput } from "@mrp/core";
import { PublicationOutbox } from "../src/publication-outbox.js";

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
    elements: [{ id: "work-items.summary", type: "text", content: "Old" }],
  },
};

test("atomically retains only the latest publication for a fragment", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-publication-outbox-"));
  const outbox = new PublicationOutbox({ mrpHome });
  try {
    const oldPending = await outbox.retainLatest(input);
    const newPending = await outbox.retainLatest({
      ...input,
      fragment: {
        ...input.fragment,
        elements: [{ id: "work-items.summary", type: "text", content: "New" }],
      },
    });

    assert.notEqual(newPending.publicationId, oldPending.publicationId);
    assert.deepEqual(await outbox.list(), [newPending]);
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("rejects invalid publication input before creating pending data", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-publication-outbox-"));
  const outbox = new PublicationOutbox({ mrpHome });
  try {
    await assert.rejects(() =>
      outbox.retainLatest({
        ...input,
        scene: {
          ...input.scene,
          appId: "",
        },
      }),
    );
    assert.deepEqual(await outbox.list(), []);
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("successful completion removes only the exact delivered publication", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-publication-outbox-"));
  const outbox = new PublicationOutbox({ mrpHome });
  try {
    const oldPending = await outbox.retainLatest(input);
    const newPending = await outbox.retainLatest({
      ...input,
      fragment: {
        ...input.fragment,
        dataAsOf: "2026-12-16T07:00:00.000Z",
      },
    });

    assert.equal(await outbox.removeDelivered(oldPending), false);
    assert.deepEqual(await outbox.get("dev-cockpit", "scene.overview", "work-items"), newPending);
    assert.equal(await outbox.removeDelivered(newPending), true);
    assert.equal(await outbox.get("dev-cockpit", "scene.overview", "work-items"), undefined);
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});
