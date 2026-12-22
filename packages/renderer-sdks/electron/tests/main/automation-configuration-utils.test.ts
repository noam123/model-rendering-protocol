import assert from "node:assert/strict";
import test from "node:test";
import { requestAutomationConfigurationReload } from "../../src/main/automation-configuration-utils.js";

test("reloads app-scoped automation configuration through the relay", async () => {
  let requestedUrl = "";
  let requestedAuthorization = "";
  const result = await requestAutomationConfigurationReload(
    {
      appId: "dev-cockpit",
      relayUrl: "http://127.0.0.1:47821",
      primarySceneId: "scene.automation-cockpit",
      sceneIds: ["scene.automation-cockpit"],
      apiKey: "consumer-key",
    },
    "workflow.flight-control",
    async (input, init) => {
      requestedUrl = input.toString();
      requestedAuthorization = new Headers(init?.headers).get("authorization") ?? "";
      return new Response(JSON.stringify({ status: "reloaded", bindingCount: 5, bindingConfigured: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  );

  assert.deepEqual(result, { status: "accepted", bindingCount: 5, bindingConfigured: true });
  assert.equal(
    requestedUrl,
    "http://127.0.0.1:47821/v1/apps/dev-cockpit/automation-bindings/reload?producerId=workflow.flight-control",
  );
  assert.equal(requestedAuthorization, "Bearer consumer-key");
});
