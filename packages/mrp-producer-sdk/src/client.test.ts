import assert from "node:assert/strict";
import test from "node:test";
import { MrpProducerClient } from "./client.js";
import { MrpProducerError } from "./errors/producer/mrp-producer-error.js";
import type { UpsertSceneFragmentInput } from "@mrp/core";

const input: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.automations",
    label: "Automations",
    layout: { type: "grid", columns: 2 },
  },
  fragment: {
    fragmentId: "pull-requests",
    producerId: "workflow.pull-requests",
    label: "Pull requests",
    elements: [
      {
        id: "pull-requests.summary",
        type: "text",
        content: "One active pull request",
      },
    ],
  },
};

test("publishes a validated fragment with bearer authentication", async () => {
  let requestUrl: string | URL | Request | undefined;
  let request: RequestInit | undefined;
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test/",
    apiKey: "secret",
    maxAttempts: 1,
    fetch: async (url, init) => {
      requestUrl = url;
      request = init;
      return Response.json({
        appId: "dev-cockpit",
        sceneId: "scene.automations",
        fragmentId: "pull-requests",
        sequence: 7,
        delivered: 2,
      });
    },
  });

  const receipt = await client.upsertSceneFragment(input);

  assert.equal(receipt.sequence, 7);
  assert.equal(
    requestUrl?.toString(),
    "https://relay.example.test/v1/apps/dev-cockpit/scenes/scene.automations/fragments/pull-requests",
  );
  assert.equal(request?.method, "PUT");
  assert.equal((request?.headers as Record<string, string>).authorization, "Bearer secret");
});

test("retries a temporary relay failure", async () => {
  let attempts = 0;
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 2,
    retryDelayMs: 0,
    fetch: async () => {
      attempts += 1;
      return attempts === 1
        ? Response.json({ error: "unavailable" }, { status: 503 })
        : Response.json({
            appId: "dev-cockpit",
            sceneId: "scene.automations",
            fragmentId: "pull-requests",
            sequence: 8,
            delivered: 1,
          });
    },
  });

  const receipt = await client.upsertSceneFragment(input);

  assert.equal(attempts, 2);
  assert.equal(receipt.sequence, 8);
});

test("does not retry authentication failures or expose relay details", async () => {
  let attempts = 0;
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    apiKey: "wrong",
    maxAttempts: 3,
    fetch: async () => {
      attempts += 1;
      return Response.json({ error: "unauthorized", detail: "internal authentication diagnostic" }, { status: 401 });
    },
  });

  await assert.rejects(
    () => client.upsertSceneFragment(input),
    (error: unknown) => {
      assert.ok(error instanceof MrpProducerError);
      assert.equal(error.code, "authentication_failed");
      assert.doesNotMatch(error.message, /internal authentication diagnostic/);
      return true;
    },
  );
  assert.equal(attempts, 1);
});

test("includes sanitized invalid-request detail", async () => {
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    fetch: async () =>
      Response.json(
        {
          error: "invalid_request",
          detail: "composite scene configuration does not match\nAuthorization: Bearer sensitive-value",
        },
        { status: 400 },
      ),
  });

  await assert.rejects(
    () => client.upsertSceneFragment(input),
    (error: unknown) => {
      assert.ok(error instanceof MrpProducerError);
      assert.equal(error.code, "invalid_request");
      assert.match(error.message, /composite scene configuration does not match/);
      assert.doesNotMatch(error.message, /Bearer-sensitive-value/);
      assert.match(error.message, /Authorization=\[redacted\]/);
      return true;
    },
  );
});

test("ignores malformed and oversized invalid-request details safely", async () => {
  const malformedClient = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    fetch: async () => Response.json({ error: "invalid_request", detail: { internal: true } }, { status: 400 }),
  });

  await assert.rejects(
    () => malformedClient.upsertSceneFragment(input),
    (error: unknown) => {
      assert.ok(error instanceof MrpProducerError);
      assert.equal(error.message, "MRP relay rejected the fragment publication");
      return true;
    },
  );

  const oversizedClient = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    fetch: async () =>
      Response.json({ error: "invalid_request", detail: `scene mismatch ${"x".repeat(500)}` }, { status: 400 }),
  });

  await assert.rejects(
    () => oversizedClient.upsertSceneFragment(input),
    (error: unknown) => {
      assert.ok(error instanceof MrpProducerError);
      assert.equal(error.message.length, "MRP relay rejected the fragment publication: ".length + 300);
      return true;
    },
  );
});
