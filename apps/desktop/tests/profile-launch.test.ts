import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { AppProfileManager } from "@mrp/app-manager";
import {
  prepareProfileUserDataDirectory,
  resolveDesktopLaunchConfiguration,
  resolveRequestedAppId,
} from "../src/profile-launch-utils.js";

test("resolves a profile into isolated Desktop runtime options", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-desktop-profile-"));
  try {
    const manager = new AppProfileManager({ mrpHome });
    await manager.createAppProfile({
      appId: "dev-cockpit",
      displayName: "Dev Cockpit",
      relayUrl: "http://127.0.0.1:47821",
      sceneId: "scene.automation-cockpit",
      initialSize: "large",
      themeId: "electron.slate",
    });
    await manager.updateAppProfile({
      appId: "dev-cockpit",
      sceneIds: ["scene.automation-cockpit", "scene.work-items"],
      primarySceneId: "scene.automation-cockpit",
    });

    const configuration = await resolveDesktopLaunchConfiguration({
      argv: ["electron", ".", "--app-id", "dev-cockpit"],
      environment: {
        MRP_SHOW_ON_LAUNCH: "true",
        MRP_DISABLE_AUTO_HIDE: "false",
        MRP_ADMIN_API_KEY: "admin-key",
      },
      profileResolver: manager,
    });

    const profileDirectory = path.join(mrpHome, "apps", "dev-cockpit");
    assert.deepEqual(configuration, {
      appId: "dev-cockpit",
      applicationName: "Dev Cockpit",
      connection: {
        relayUrl: "http://127.0.0.1:47821",
        appId: "dev-cockpit",
        primarySceneId: "scene.automation-cockpit",
        sceneIds: ["scene.automation-cockpit", "scene.work-items"],
        adminApiKey: "admin-key",
      },
      appearance: {
        allowIconCustomization: true,
        settingsFilePath: path.join(profileDirectory, "appearance", "preferences.json"),
        managedAssetsDirectory: path.join(profileDirectory, "appearance"),
        themeId: "electron.slate",
      },
      window: {
        showOnLaunch: true,
        disableAutoHide: false,
        initialSize: "large",
      },
      userDataDirectory: path.join(profileDirectory, "state", "electron"),
    });
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("preserves environment launch behavior when no profile is selected", async () => {
  const configuration = await resolveDesktopLaunchConfiguration({
    argv: ["electron", "."],
    environment: {
      MRP_RELAY_URL: "http://127.0.0.1:47821",
      MRP_SCENE_ID: "scene.legacy",
      MRP_WIDGET_SIZE: "small",
    },
  });

  assert.equal(configuration.appId, undefined);
  assert.equal(configuration.applicationName, "MRP Desktop");
  assert.deepEqual(configuration.connection, {
    relayUrl: "http://127.0.0.1:47821",
    appId: "mrp-desktop",
    primarySceneId: "scene.legacy",
    sceneIds: ["scene.legacy"],
  });
  assert.equal(configuration.window.initialSize, "small");
  assert.equal(configuration.userDataDirectory, undefined);
});

test("prefers the command-line app ID and validates its value", () => {
  assert.equal(resolveRequestedAppId(["electron", ".", "--app-id=dev-cockpit"], { MRP_APP_ID: "other" }), "dev-cockpit");
  assert.throws(() => resolveRequestedAppId(["electron", ".", "--app-id"], {}), /requires an app profile ID/);
});

test("requires explicit secret injection for credential references", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-desktop-profile-"));
  try {
    const manager = new AppProfileManager({ mrpHome });
    await manager.createAppProfile({
      appId: "secure",
      displayName: "Secure",
      credentialRef: "os-credential://mrp/secure/relay",
    });

    await assert.rejects(
      () =>
        resolveDesktopLaunchConfiguration({
          argv: ["electron", ".", "--app-id", "secure"],
          environment: {},
          profileResolver: manager,
        }),
      /credential-store resolution is not available yet/,
    );
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("creates a private user-data directory and rejects a symlinked target", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mrp-desktop-state-"));
  try {
    const userDataDirectory = path.join(directory, "state", "electron");
    prepareProfileUserDataDirectory(userDataDirectory);

    const outsideDirectory = path.join(directory, "outside");
    const linkedDirectory = path.join(directory, "linked");
    await mkdir(outsideDirectory);
    await symlink(outsideDirectory, linkedDirectory);
    assert.throws(() => prepareProfileUserDataDirectory(linkedDirectory), /is not a safe directory/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
