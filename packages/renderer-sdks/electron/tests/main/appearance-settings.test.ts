import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readAppearancePreferences, writeAppearancePreferences } from "../../src/main/appearance-settings-utils.js";

test("persists and reads appearance preferences", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-appearance-"));
  const settingsPath = path.join(directory, "appearance.json");
  try {
    const preferences = {
      dockIconPath: path.join(directory, "dock.png"),
      trayIconPath: path.join(directory, "tray.png"),
    };
    writeAppearancePreferences(settingsPath, preferences);

    assert.deepEqual(readAppearancePreferences(settingsPath), preferences);
    assert.equal(JSON.parse(readFileSync(settingsPath, "utf8")).dockIconPath, preferences.dockIconPath);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("ignores invalid appearance settings with a warning", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-appearance-"));
  const settingsPath = path.join(directory, "appearance.json");
  const warnings: string[] = [];
  try {
    writeFileSync(settingsPath, "[]", "utf8");
    assert.deepEqual(
      readAppearancePreferences(settingsPath, (message) => warnings.push(message)),
      {},
    );
    assert.equal(warnings.length, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
