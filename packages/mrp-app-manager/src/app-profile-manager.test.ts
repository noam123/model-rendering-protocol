import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { AppManagerError, AppProfileManager } from "./index.js";

async function withManager(action: (manager: AppProfileManager, directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mrp-app-manager-"));
  const manager = new AppProfileManager({
    mrpHome: directory,
    now: () => new Date("2026-08-03T12:00:00.000Z"),
    lockRetryDelayMs: 1,
  });
  try {
    await action(manager, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("creates, lists, reads, and updates an isolated profile", async () => {
  await withManager(async (manager, directory) => {
    const created = await manager.createAppProfile({
      displayName: "Developer Cockpit",
      purpose: "Engineering automation",
      relayUrl: "https://relay.example.test",
      sceneId: "scene.engineering",
    });

    assert.equal(created.appId, "developer-cockpit");
    assert.equal(created.window.initialSize, "medium");
    assert.equal(created.connection.relayUrl, "https://relay.example.test");
    assert.equal(created.scenes.primarySceneId, "scene.engineering");

    const listed = await manager.listAppProfiles();
    assert.deepEqual(listed, [
      {
        status: "ready",
        app: {
          appId: "developer-cockpit",
          displayName: "Developer Cockpit",
          consumerTarget: "mrp-desktop",
          relayUrl: "https://relay.example.test",
          primarySceneId: "scene.engineering",
          sceneIds: ["scene.engineering"],
          initialSize: "medium",
        },
      },
    ]);

    await manager.updateAppProfile({
      appId: "developer-cockpit",
      displayName: "Engineering Cockpit",
      sceneIds: ["scene.engineering", "scene.incidents"],
      primarySceneId: "scene.incidents",
      initialSize: "large",
      themeId: "slate",
    });
    const updated = await manager.getAppProfile("developer-cockpit");
    assert.equal(updated.displayName, "Engineering Cockpit");
    assert.equal(updated.scenes.primarySceneId, "scene.incidents");
    assert.equal(updated.window.initialSize, "large");
    assert.equal(updated.appearance.themeId, "slate");

    const manifest = JSON.parse(
      await readFile(path.join(directory, "apps", "developer-cockpit", "app.json"), "utf8"),
    ) as { schemaVersion: number };
    assert.equal(manifest.schemaVersion, 1);

    const resolved = await manager.resolveAppProfile("developer-cockpit");
    assert.equal(resolved.profile.appId, "developer-cockpit");
    assert.deepEqual(resolved.paths, {
      appDirectory: path.join(directory, "apps", "developer-cockpit"),
      manifestPath: path.join(directory, "apps", "developer-cockpit", "app.json"),
      appearanceDirectory: path.join(directory, "apps", "developer-cockpit", "appearance"),
      stateDirectory: path.join(directory, "apps", "developer-cockpit", "state"),
    });
  });
});

test("rejects traversal IDs and duplicate profiles", async () => {
  await withManager(async (manager) => {
    await assert.rejects(
      () =>
        manager.createAppProfile({
          appId: "../escape",
          displayName: "Escape",
        }),
      (error: unknown) => error instanceof AppManagerError && error.code === "invalid_profile",
    );

    await manager.createAppProfile({ appId: "work", displayName: "Work" });
    await assert.rejects(
      () => manager.createAppProfile({ appId: "work", displayName: "Work Again" }),
      (error: unknown) => error instanceof AppManagerError && error.code === "app_exists",
    );
    await assert.rejects(
      () => manager.getAppProfile("../../outside"),
      (error: unknown) => error instanceof AppManagerError && error.code === "invalid_app_id",
    );
  });
});

test("accepts credential references but rejects plaintext credential values", async () => {
  await withManager(async (manager) => {
    await assert.rejects(
      () =>
        manager.createAppProfile({
          appId: "plain-secret",
          displayName: "Plain Secret",
          credentialRef: "super-secret-value",
        }),
      (error: unknown) => error instanceof AppManagerError && error.code === "invalid_profile",
    );
    await assert.rejects(
      () =>
        manager.createAppProfile({
          appId: "url-secret",
          displayName: "URL Secret",
          relayUrl: "https://user:password@relay.example.test",
        }),
      (error: unknown) => error instanceof AppManagerError && error.code === "invalid_profile",
    );

    const profile = await manager.createAppProfile({
      appId: "keychain-secret",
      displayName: "Keychain Secret",
      credentialRef: "keychain://mrp/keychain-secret/relay",
    });
    assert.equal(profile.connection.credentialRef, "keychain://mrp/keychain-secret/relay");
  });
});

test("reports malformed manifests without hiding valid profiles", async () => {
  await withManager(async (manager, directory) => {
    await manager.createAppProfile({ appId: "valid", displayName: "Valid" });
    const invalidDirectory = path.join(directory, "apps", "broken");
    await mkdir(invalidDirectory, { recursive: true });
    await writeFile(path.join(invalidDirectory, "app.json"), "{not-json", "utf8");

    const listed = await manager.listAppProfiles();
    assert.equal(listed.length, 2);
    assert.deepEqual(listed[0], {
      status: "invalid",
      appId: "broken",
      code: "invalid_manifest",
      message: "App profile 'broken' has an invalid manifest",
    });
    assert.equal(listed[1]?.status, "ready");
  });
});

test("serializes concurrent updates without losing independent changes", async () => {
  await withManager(async (manager) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });
    await Promise.all([
      manager.updateAppProfile({ appId: "work", displayName: "Work Cockpit" }),
      manager.updateAppProfile({ appId: "work", initialSize: "large" }),
    ]);

    const profile = await manager.getAppProfile("work");
    assert.equal(profile.displayName, "Work Cockpit");
    assert.equal(profile.window.initialSize, "large");
  });
});

test("rejects a primary scene that is absent from the subscription list", async () => {
  await withManager(async (manager) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });
    await assert.rejects(
      () =>
        manager.updateAppProfile({
          appId: "work",
          sceneIds: ["scene.work"],
          primarySceneId: "scene.other",
        }),
      (error: unknown) => error instanceof AppManagerError && error.code === "invalid_profile",
    );
  });
});

test("rejects profile state and appearance symlinks during runtime resolution", async () => {
  await withManager(async (manager, directory) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });
    const profileDirectory = path.join(directory, "apps", "work");
    const outsideDirectory = path.join(directory, "outside");
    await mkdir(outsideDirectory);
    await rm(path.join(profileDirectory, "appearance"), { recursive: true });
    await symlink(outsideDirectory, path.join(profileDirectory, "appearance"));

    await assert.rejects(
      () => manager.resolveAppProfile("work"),
      (error: unknown) =>
        error instanceof AppManagerError &&
        error.code === "invalid_manifest" &&
        /invalid appearance directory/.test(error.message),
    );
  });
});
