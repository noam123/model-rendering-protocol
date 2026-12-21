import assert from "node:assert/strict";
import test from "node:test";
import { applyThemeOverride } from "../../src/main/style-overrides-utils.js";

test("applies a consumer theme without replacing other style intent", () => {
  assert.deepEqual(
    applyThemeOverride({ density: "compact", accent: "blue", theme: "producer-theme" }, "electron.slate"),
    { density: "compact", accent: "blue", theme: "electron.slate" },
  );
});

test("preserves producer style when no consumer override is configured", () => {
  const style = { density: "comfortable" } as const;
  assert.equal(applyThemeOverride(style, undefined), style);
});
