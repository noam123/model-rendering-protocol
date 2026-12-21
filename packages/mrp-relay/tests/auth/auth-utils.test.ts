import assert from "node:assert/strict";
import test from "node:test";
import { parseProducerApiKeys, validateProducerApiKey } from "../../src/auth/auth-utils.js";

test("parses producer-scoped credentials without changing producer identifiers", () => {
  const configuration = parseProducerApiKeys(
    JSON.stringify({
      "workflow.pull-requests": "pull-request-key",
      "workflow.work-items": ["current-key", "rotating-key"],
    }),
  );

  assert.deepEqual(configuration, {
    "workflow.pull-requests": ["pull-request-key"],
    "workflow.work-items": ["current-key", "rotating-key"],
  });
  assert.equal(validateProducerApiKey("pull-request-key", "workflow.pull-requests", configuration), true);
  assert.equal(validateProducerApiKey("pull-request-key", "workflow.work-items", configuration), false);
});

test("rejects malformed producer credential configuration", () => {
  assert.throws(() => parseProducerApiKeys("not-json"), /invalid MRP_PRODUCER_API_KEYS: expected a JSON object/);
  assert.throws(() => parseProducerApiKeys(JSON.stringify({ "workflow.empty": "" })));
});
