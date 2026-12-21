import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readWindowSize, resolveInitialWindowBounds, writeWindowSize } from "../../src/main/window-state-utils.js";

test("persists and restores a profile-local window size", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-window-state-"));
  const statePath = path.join(directory, "window-state.json");
  try {
    writeWindowSize(statePath, { width: 1080, height: 760 });
    assert.deepEqual(readWindowSize(statePath), { width: 1080, height: 760 });
    assert.deepEqual(resolveInitialWindowBounds("small", readWindowSize(statePath), { width: 1440, height: 900 }), {
      width: 1080,
      height: 760,
      fullScreen: false,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("ignores invalid state and clamps restored size to the current display", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mrp-window-state-"));
  const statePath = path.join(directory, "window-state.json");
  const warnings: string[] = [];
  try {
    writeFileSync(statePath, JSON.stringify({ width: 100, height: "large" }), "utf8");
    assert.equal(
      readWindowSize(statePath, (message) => warnings.push(message)),
      undefined,
    );
    assert.equal(warnings.length, 1);
    assert.deepEqual(resolveInitialWindowBounds("medium", { width: 1800, height: 1200 }, { width: 1280, height: 800 }), {
      width: 1280,
      height: 800,
      fullScreen: false,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
