import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { CompositeSceneConfiguration, SceneFragmentUpdate } from "@mrp/core";
import { RelayStateStorageError } from "../../src/errors/storage/relay-state-storage-error.js";
import { CompositeSceneManager } from "../../src/relay/composite-scene-manager.js";
import type { StoredRelayApp } from "../../src/types/relay-state-types.js";
import { createConfiguredRelayStateStore } from "../../src/storage/config.js";
import { InMemoryRelayStateStore } from "../../src/storage/in-memory-relay-state-store.js";
import { JsonSnapshotRelayStateStore } from "../../src/storage/json-snapshot-relay-state-store.js";
import { replaceWindowsSnapshot } from "../../src/storage/windows-snapshot-replace.js";

const configuration: CompositeSceneConfiguration = {
  appId: "dev-cockpit",
  sceneId: "scene.work-items",
  label: "Work Items",
  layout: { type: "grid", columns: 2, gap: "medium" },
};

const fragment: SceneFragmentUpdate = {
  fragmentId: "work-items",
  producerId: "workflow.work-items",
  label: "Work items",
  dataAsOf: "2026-12-01T08:00:00.000Z",
  elements: [
    {
      id: "work-items.summary",
      type: "text",
      content: "Three active work items",
    },
  ],
};

test(
  "Windows write-through replacement preserves the previous snapshot on native failure",
  {
    skip: process.platform !== "win32",
  },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "mrp-windows-snapshot-"));
    try {
      const destination = path.join(directory, "snapshot.json");
      const source = path.join(directory, "candidate with ' quote.json");
      await writeFile(destination, "previous");
      await writeFile(source, "replacement");
      await replaceWindowsSnapshot(source, destination);
      assert.equal(await readFile(destination, "utf8"), "replacement");
      await assert.rejects(replaceWindowsSnapshot(source, destination));
      assert.equal(await readFile(destination, "utf8"), "replacement");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
);

test("persists only the latest canonical state and restores it after restart", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-relay-state-"));
  try {
    const manager = new CompositeSceneManager(new JsonSnapshotRelayStateStore({ mrpHome }));
    await manager.upsertFragment(configuration, fragment);
    await manager.upsertFragment(
      {
        ...configuration,
        sceneId: "scene.overview",
        label: "Overview",
      },
      {
        fragmentId: "overview",
        producerId: "workflow.overview",
        label: "Overview",
        elements: [
          {
            id: "overview.summary",
            type: "text",
            content: "Overview remains independent",
          },
        ],
      },
    );
    const failedFrame = await manager.upsertFragment(configuration, {
      fragmentId: fragment.fragmentId,
      producerId: fragment.producerId,
      label: fragment.label,
      status: {
        state: "error",
        message: "Source temporarily unavailable",
        observedAt: "2026-12-01T09:00:00.000Z",
      },
    });

    const snapshotPath = path.join(mrpHome, "relay", "apps", configuration.appId, "snapshot.json");
    const snapshot = JSON.parse(await readFile(snapshotPath, "utf8")) as {
      scenes: Array<{
        sceneId: string;
        updatedAt: string;
        fragments: Array<{
          version: number;
          elements: unknown[];
          status?: { state?: string };
        }>;
      }>;
      sequence?: number;
      frames?: unknown[];
    };
    assert.equal(snapshot.scenes.length, 2);
    const workItemsScene = snapshot.scenes.find((scene) => scene.sceneId === configuration.sceneId);
    assert.equal(workItemsScene?.fragments.length, 1);
    assert.equal(workItemsScene?.fragments[0]?.version, 2);
    assert.equal(workItemsScene?.fragments[0]?.elements.length, 1);
    assert.equal(workItemsScene?.fragments[0]?.status?.state, "error");
    assert.equal(snapshot.sequence, undefined);
    assert.equal(snapshot.frames, undefined);

    const restored = new CompositeSceneManager(new JsonSnapshotRelayStateStore({ mrpHome }));
    await restored.initialize();
    const restoredFrame = restored.getLatestFrame(configuration.appId, configuration.sceneId);
    assert.equal(restoredFrame?.scene.updatedAt, workItemsScene?.updatedAt);
    assert.equal(restoredFrame?.scene.elements[0]?.status?.state, "error");
    assert.equal(restoredFrame?.scene.fragments?.[0]?.version, failedFrame.scene.fragments?.[0]?.version);
    const restoredElement = restoredFrame?.scene.elements[0];
    assert.equal(restoredElement?.type, "text");
    if (restoredElement?.type !== "text") {
      assert.fail("expected restored text element");
    }
    assert.equal(restoredElement.content, "Three active work items");
    assert.equal(
      restored.getLatestFrame(configuration.appId, "scene.overview")?.scene.elements[0]?.id,
      "overview.summary",
    );

    const deleted = await restored.deleteFragment(configuration.appId, configuration.sceneId, fragment.fragmentId, 2);
    assert.deepEqual(deleted?.scene.fragments, []);

    const afterDeleteRestart = new CompositeSceneManager(new JsonSnapshotRelayStateStore({ mrpHome }));
    await afterDeleteRestart.initialize();
    assert.deepEqual(afterDeleteRestart.getLatestFrame(configuration.appId, configuration.sceneId)?.scene.fragments, []);
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("does not publish a candidate state when durable commit fails", async () => {
  class FailingStore extends InMemoryRelayStateStore {
    public failCommits = false;

    public override async commitApp(app: StoredRelayApp): Promise<void> {
      if (this.failCommits) {
        throw new RelayStateStorageError("injected commit failure");
      }
      await super.commitApp(app);
    }
  }

  const store = new FailingStore();
  const manager = new CompositeSceneManager(store);
  const committed = await manager.upsertFragment(configuration, fragment);
  store.failCommits = true;

  await assert.rejects(
    manager.upsertFragment(configuration, {
      ...fragment,
      elements: [
        {
          id: "work-items.summary",
          type: "text",
          content: "Uncommitted replacement",
        },
      ],
    }),
    /injected commit failure/,
  );

  assert.equal(manager.getLatestFrame(configuration.appId, configuration.sceneId), committed);
  assert.equal(
    manager.listFragments({
      appId: configuration.appId,
      sceneId: configuration.sceneId,
    })[0]?.version,
    1,
  );
});

test("retains an uncertain committed candidate for retry and recovery", async () => {
  class UncertainStore extends InMemoryRelayStateStore {
    public uncertain = false;

    public override async commitApp(app: StoredRelayApp): Promise<void> {
      await super.commitApp(app);
      if (this.uncertain) {
        throw new RelayStateStorageError("injected uncertain commit", {
          commitOutcome: "uncertain",
        });
      }
    }
  }

  const store = new UncertainStore();
  const manager = new CompositeSceneManager(store);
  await manager.upsertFragment(configuration, fragment);
  store.uncertain = true;

  await assert.rejects(
    manager.upsertFragment(configuration, {
      ...fragment,
      elements: [
        {
          id: "work-items.summary",
          type: "text",
          content: "Committed without an acknowledgement",
        },
      ],
    }),
    /injected uncertain commit/,
  );

  assert.equal(manager.getLatestFrame(configuration.appId, configuration.sceneId)?.scene.fragments?.[0]?.version, 2);
  store.uncertain = false;
  const restored = new CompositeSceneManager(store);
  await restored.initialize();
  const element = restored.getLatestFrame(configuration.appId, configuration.sceneId)?.scene.elements[0];
  assert.equal(element?.type, "text");
  if (element?.type !== "text") {
    assert.fail("expected restored text element");
  }
  assert.equal(element.content, "Committed without an acknowledgement");
});

test("fails recovery explicitly for a corrupt snapshot", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-relay-state-"));
  try {
    const appDirectory = path.join(mrpHome, "relay", "apps", configuration.appId);
    await mkdir(appDirectory, { recursive: true });
    await writeFile(path.join(appDirectory, "snapshot.json"), "{not-json", "utf8");

    const manager = new CompositeSceneManager(new JsonSnapshotRelayStateStore({ mrpHome }));
    await assert.rejects(manager.initialize(), RelayStateStorageError);
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("uses durable CLI storage by default with an explicit ephemeral override", () => {
  const durable = createConfiguredRelayStateStore({
    MRP_HOME: "/tmp/mrp-relay-config-test",
  });
  assert.equal(durable.mode, "durable");
  assert.ok(durable.store instanceof JsonSnapshotRelayStateStore);

  const ephemeral = createConfiguredRelayStateStore({
    MRP_RELAY_STORAGE_MODE: "ephemeral",
  });
  assert.equal(ephemeral.mode, "ephemeral");
  assert.ok(ephemeral.store instanceof InMemoryRelayStateStore);

  assert.throws(
    () =>
      createConfiguredRelayStateStore({
        MRP_RELAY_STORAGE_MODE: "automatic",
      }),
    /invalid MRP_RELAY_STORAGE_MODE/,
  );
});
