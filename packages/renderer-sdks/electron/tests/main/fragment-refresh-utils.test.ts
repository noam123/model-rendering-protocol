import assert from "node:assert/strict";
import test from "node:test";
import type { ElectronMrpConsumerConnectionOptions } from "../../src/types/mrp-consumer-application-types.js";
import { requestFragmentRefresh } from "../../src/main/fragment-refresh-utils.js";

const connection: ElectronMrpConsumerConnectionOptions = {
  relayUrl: "https://relay.example.test",
  appId: "dev-cockpit",
  primarySceneId: "scene.overview",
  sceneIds: ["scene.overview"],
  apiKey: "secret",
};

const request = {
  appId: "dev-cockpit",
  sceneId: "scene.overview",
  fragmentId: "work-items",
};

test("accepts a successful fragment refresh", async () => {
  const result = await requestFragmentRefresh(connection, request, async (_url, init) => {
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer secret");
    return Response.json({ sequence: 12 });
  });

  assert.deepEqual(result, { status: "accepted" });
});

test("identifies only the expected pending-publication 404", async () => {
  const expected = await requestFragmentRefresh(connection, request, async () =>
    Response.json({ error: "pending_publication_not_found" }, { status: 404 }),
  );
  const unexpected = await requestFragmentRefresh(connection, request, async () =>
    Response.json({ error: "not_found" }, { status: 404 }),
  );

  assert.deepEqual(expected, {
    status: "rejected",
    errorCode: "pending_publication_not_found",
  });
  assert.deepEqual(unexpected, {
    status: "rejected",
    detail:
      "The relay does not expose fragment refresh at this address. Restart the updated relay, or check the relay URL.",
  });
});

test("surfaces non-404 relay failures", async () => {
  const result = await requestFragmentRefresh(connection, request, async () =>
    Response.json({ error: "storage_unavailable" }, { status: 503 }),
  );

  assert.deepEqual(result, {
    status: "rejected",
    detail: "The relay rejected the fragment refresh request (HTTP 503).",
  });
});

test("reports rejected credentials without treating them as missing pending data", async () => {
  for (const status of [401, 403]) {
    const result = await requestFragmentRefresh(connection, request, async () =>
      Response.json({ error: "unauthorized" }, { status }),
    );
    assert.deepEqual(result, {
      status: "rejected",
      detail: "The relay denied fragment refresh. Check the app's relay API key and permissions.",
    });
  }
});

test("preserves HTTP failures when the relay response is not JSON", async () => {
  const result = await requestFragmentRefresh(
    connection,
    request,
    async () => new Response("Gateway failure", { status: 502 }),
  );
  assert.deepEqual(result, {
    status: "rejected",
    detail: "The relay rejected the fragment refresh request (HTTP 502).",
  });
});
