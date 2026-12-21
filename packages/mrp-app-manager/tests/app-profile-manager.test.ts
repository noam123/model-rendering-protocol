import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { AppManagerError, AppProfileManager } from "../src/index.js";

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
    assert.equal(manifest.schemaVersion, 2);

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

test("reads version 1 without rewriting and upgrades it on explicit update", async () => {
  await withManager(async (manager, directory) => {
    const profileDirectory = path.join(directory, "apps", "legacy");
    await mkdir(path.join(profileDirectory, "appearance"), { recursive: true });
    await mkdir(path.join(profileDirectory, "state"), { recursive: true });
    const manifestPath = path.join(profileDirectory, "app.json");
    const legacyManifest = {
      schemaVersion: 1,
      appId: "legacy",
      displayName: "Legacy",
      consumerTarget: "mrp-desktop",
      connection: { relayUrl: "http://127.0.0.1:47821" },
      scenes: {
        primarySceneId: "scene.legacy",
        sceneIds: ["scene.legacy"],
      },
      window: { initialSize: "medium" },
      appearance: {},
      createdAt: "2026-08-03T12:00:00.000Z",
      updatedAt: "2026-08-03T12:00:00.000Z",
    };
    const serializedLegacyManifest = `${JSON.stringify(legacyManifest, null, 2)}\n`;
    await writeFile(manifestPath, serializedLegacyManifest, "utf8");

    const loaded = await manager.getAppProfile("legacy");
    assert.equal(loaded.schemaVersion, 2);
    assert.equal(loaded.automation, undefined);
    assert.equal(await readFile(manifestPath, "utf8"), serializedLegacyManifest);

    await manager.updateAppProfile({ appId: "legacy", displayName: "Migrated" });
    const persisted = JSON.parse(await readFile(manifestPath, "utf8")) as {
      schemaVersion: number;
      displayName: string;
      automation?: unknown;
    };
    assert.equal(persisted.schemaVersion, 2);
    assert.equal(persisted.displayName, "Migrated");
    assert.equal(persisted.automation, undefined);
  });
});

test("upserts automation hosts and bindings with trusted host references", async () => {
  await withManager(async (manager) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });

    const withHost = await manager.upsertAutomationHost({
      appId: "work",
      host: {
        hostId: "copilot-primary",
        type: "github-copilot-app",
        agentController: {
          agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
          extensionId: "mrp-github-copilot-agent-controller",
          credentialRef: "os-credential://mrp/work/copilot-primary",
        },
      },
    });
    assert.equal(withHost.automation?.hosts[0]?.hostId, "copilot-primary");
    assert.deepEqual(withHost.automation?.bindings, []);

    await assert.rejects(
      () =>
        manager.upsertAutomationBinding({
          appId: "work",
          binding: {
            producerId: "workflow.missing",
            hostId: "missing-host",
            automationId: "missing",
            allowedActions: ["mrp.automation.run"],
          },
        }),
      (error: unknown) => error instanceof AppManagerError && error.code === "automation_host_not_configured",
    );

    const withBinding = await manager.upsertAutomationBinding({
      appId: "work",
      binding: {
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "work-items-v1",
        allowedActions: ["mrp.automation.run"],
      },
    });
    assert.equal(withBinding.automation?.bindings[0]?.automationId, "work-items-v1");

    const replacedBinding = await manager.upsertAutomationBinding({
      appId: "work",
      binding: {
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "work-items-v2",
        allowedActions: ["mrp.automation.run", "workflow.work-items.set-sort"],
      },
    });
    assert.equal(replacedBinding.automation?.bindings.length, 1);
    assert.equal(replacedBinding.automation?.bindings[0]?.automationId, "work-items-v2");

    const replacedHost = await manager.upsertAutomationHost({
      appId: "work",
      host: {
        hostId: "copilot-primary",
        type: "github-copilot-app",
        agentController: {
          agentControllerSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
          extensionId: "mrp-github-copilot-agent-controller",
          credentialRef: "os-credential://mrp/work/copilot-primary",
        },
      },
    });
    assert.equal(replacedHost.automation?.hosts.length, 1);
    assert.equal(
      replacedHost.automation?.hosts[0]?.agentController.agentControllerSessionId,
      "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
    );
    assert.equal(replacedHost.automation?.bindings[0]?.automationId, "work-items-v2");
  });
});

test("persists legacy GitHub Copilot identifiers using their current names", async () => {
  await withManager(async (manager, directory) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });

    const profile = await manager.upsertAutomationHost({
      appId: "work",
      host: {
        hostId: "copilot-primary",
        type: "github-copilot-app",
        controller: {
          sessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
          extensionId: "mrp-github-copilot-controller-extension",
          credentialRef: "os-credential://mrp/work/copilot-primary",
        },
      },
    });

    assert.equal(profile.automation?.hosts[0]?.type, "github-copilot-app");
    assert.equal(profile.automation?.hosts[0]?.agentController.extensionId, "mrp-github-copilot-agent-controller");

    const persisted = JSON.parse(await readFile(path.join(directory, "apps", "work", "app.json"), "utf8")) as {
      automation: {
        hosts: Array<{
          type: string;
          agentController: { extensionId: string };
        }>;
      };
    };
    assert.equal(persisted.automation.hosts[0]?.type, "github-copilot-app");
    assert.equal(persisted.automation.hosts[0]?.agentController.extensionId, "mrp-github-copilot-agent-controller");
  });
});

test("serializes concurrent automation host and binding updates without losing either", async () => {
  await withManager(async (manager) => {
    await manager.createAppProfile({ appId: "work", displayName: "Work" });
    await manager.upsertAutomationHost({
      appId: "work",
      host: {
        hostId: "copilot-primary",
        type: "github-copilot-app",
        agentController: {
          agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
          extensionId: "mrp-github-copilot-agent-controller",
          credentialRef: "os-credential://mrp/work/copilot-primary",
        },
      },
    });

    await Promise.all([
      manager.upsertAutomationHost({
        appId: "work",
        host: {
          hostId: "copilot-primary",
          type: "github-copilot-app",
          agentController: {
            agentControllerSessionId: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
            extensionId: "mrp-github-copilot-agent-controller",
            credentialRef: "os-credential://mrp/work/copilot-primary",
          },
        },
      }),
      manager.upsertAutomationBinding({
        appId: "work",
        binding: {
          producerId: "workflow.work-items",
          hostId: "copilot-primary",
          automationId: "work-items",
          allowedActions: ["mrp.automation.run"],
        },
      }),
    ]);

    const profile = await manager.getAppProfile("work");
    assert.equal(
      profile.automation?.hosts[0]?.agentController.agentControllerSessionId,
      "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
    );
    assert.equal(profile.automation?.bindings[0]?.automationId, "work-items");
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
      credentialRef: "os-credential://mrp/keychain-secret/relay",
    });
    assert.equal(profile.connection.credentialRef, "os-credential://mrp/keychain-secret/relay");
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
