import assert from "node:assert/strict";
import { test } from "node:test";

import { RELAY_STATE_SCHEMA_VERSION } from "../src/index.js";

test("exports the relay state schema version from the package surface", () => {
  assert.equal(RELAY_STATE_SCHEMA_VERSION, 1);
});
