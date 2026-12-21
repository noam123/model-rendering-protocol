import assert from "node:assert/strict";
import test from "node:test";
import { ELECTRON_CAPABILITIES } from "../../src/shared/capabilities.js";

test("advertises every primitive rendered by the Electron MRP consumer", () => {
  assert.deepEqual(ELECTRON_CAPABILITIES.supportedPrimitives, [
    "metric",
    "metric-group",
    "kpi-summary",
    "text",
    "table",
    "chart",
  ]);
});
