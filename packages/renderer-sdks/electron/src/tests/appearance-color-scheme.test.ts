import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  isAppearanceColorScheme,
  readAppearancePreferences,
  writeAppearancePreferences,
} from "../main/appearance-settings-utils.js";

test("persists every supported color mode alongside both icon preferences", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-color-mode-"));
  const settingsPath = path.join(directory, "preferences.json");
  try {
    for (const colorScheme of ["light", "dark", "system", "high-contrast"] as const) {
      const preferences = { colorScheme, dockIconPath: "dock.png", trayIconPath: "tray.png" };
      assert.equal(isAppearanceColorScheme(colorScheme), true);
      writeAppearancePreferences(settingsPath, preferences);
      assert.deepEqual(readAppearancePreferences(settingsPath), preferences);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects malformed color modes without losing valid legacy icon settings or rewriting disk", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-color-mode-"));
  const settingsPath = path.join(directory, "preferences.json");
  try {
    const warnings: string[] = [];
    writeFileSync(settingsPath, JSON.stringify({ dockIconPath: "dock.png", trayIconPath: "tray.png" }));
    assert.deepEqual(
      readAppearancePreferences(settingsPath, (message) => warnings.push(message)),
      {
        dockIconPath: "dock.png",
        trayIconPath: "tray.png",
      },
    );
    assert.equal(warnings.length, 0);

    for (const colorScheme of [null, "", "Dark", "automatic", 1, [], {}, { value: "dark" }]) {
      assert.equal(isAppearanceColorScheme(colorScheme), false);
      const serialized = JSON.stringify({ dockIconPath: "dock.png", colorScheme });
      writeFileSync(settingsPath, serialized);
      assert.deepEqual(
        readAppearancePreferences(settingsPath, (message) => warnings.push(message)),
        {
          dockIconPath: "dock.png",
        },
      );
      assert.equal(readFileSync(settingsPath, "utf8"), serialized);
    }
    assert.equal(warnings.length, 8);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("reports corrupt or unreadable preferences but treats a new profile as having no override", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-color-mode-"));
  const settingsPath = path.join(directory, "preferences.json");
  const warnings: string[] = [];
  try {
    assert.deepEqual(
      readAppearancePreferences(settingsPath, (message) => warnings.push(message)),
      {},
    );
    assert.equal(warnings.length, 0);
    writeFileSync(settingsPath, "{");
    assert.deepEqual(
      readAppearancePreferences(settingsPath, (message) => warnings.push(message)),
      {},
    );
    assert.deepEqual(
      readAppearancePreferences(directory, (message) => warnings.push(message)),
      {},
    );
    assert.equal(warnings.length, 2);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("propagates save failures without replacing previously saved preferences", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-color-mode-"));
  const settingsPath = path.join(directory, "preferences.json");
  try {
    writeAppearancePreferences(settingsPath, { colorScheme: "dark", dockIconPath: "dock.png" });
    assert.throws(() => writeAppearancePreferences(path.join(settingsPath, "child.json"), { colorScheme: "light" }));
    assert.deepEqual(readAppearancePreferences(settingsPath), { colorScheme: "dark", dockIconPath: "dock.png" });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
