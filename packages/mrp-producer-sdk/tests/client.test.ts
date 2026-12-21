import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { MrpProducerClient } from "../src/client.js";
import { MrpProducerError } from "../src/errors/producer/mrp-producer-error.js";
import { PublicationOutbox } from "../src/publication-outbox.js";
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

test("removes the exact pending publication after successful delivery", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-producer-client-"));
  const publicationOutbox = new PublicationOutbox({ mrpHome });
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    publicationOutbox,
    fetch: async () =>
      Response.json({
        appId: input.scene.appId,
        sceneId: input.scene.sceneId,
        fragmentId: input.fragment.fragmentId,
        sequence: 9,
        delivered: 0,
      }),
  });
  try {
    await client.upsertSceneFragment(input);
    assert.equal(
      await publicationOutbox.get(input.scene.appId, input.scene.sceneId, input.fragment.fragmentId),
      undefined,
    );
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("retains a pending publication after retryable relay failure", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-producer-client-"));
  const publicationOutbox = new PublicationOutbox({ mrpHome });
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    publicationOutbox,
    fetch: async () => Response.json({ error: "unavailable" }, { status: 503 }),
  });
  try {
    await assert.rejects(() => client.upsertSceneFragment(input), MrpProducerError);
    assert.deepEqual(
      (await publicationOutbox.get(input.scene.appId, input.scene.sceneId, input.fragment.fragmentId))?.input,
      input,
    );
  } finally {
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("an older in-flight success does not remove a newer failed publication", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-producer-client-"));
  const publicationOutbox = new PublicationOutbox({ mrpHome });
  let releaseOldPublication: (() => void) | undefined;
  let signalOldPublicationStarted: (() => void) | undefined;
  const oldPublicationStarted = new Promise<void>((resolve) => {
    signalOldPublicationStarted = resolve;
  });
  const client = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    publicationOutbox,
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as UpsertSceneFragmentInput;
      const content = body.fragment.elements?.[0];
      if (content?.type === "text" && content.content === "Old") {
        signalOldPublicationStarted?.();
        await new Promise<void>((resolve) => {
          releaseOldPublication = resolve;
        });
        return Response.json({
          appId: input.scene.appId,
          sceneId: input.scene.sceneId,
          fragmentId: input.fragment.fragmentId,
          sequence: 10,
          delivered: 0,
        });
      }
      return Response.json({ error: "unavailable" }, { status: 503 });
    },
  });
  const oldInput: UpsertSceneFragmentInput = {
    ...input,
    fragment: {
      ...input.fragment,
      elements: [{ id: "pull-requests.summary", type: "text", content: "Old" }],
    },
  };
  const newInput: UpsertSceneFragmentInput = {
    ...input,
    fragment: {
      ...input.fragment,
      elements: [{ id: "pull-requests.summary", type: "text", content: "New" }],
    },
  };

  try {
    const oldDelivery = client.upsertSceneFragment(oldInput);
    await oldPublicationStarted;
    await assert.rejects(() => client.upsertSceneFragment(newInput), MrpProducerError);
    releaseOldPublication?.();
    await oldDelivery;

    assert.deepEqual(
      (await publicationOutbox.get(input.scene.appId, input.scene.sceneId, input.fragment.fragmentId))?.input,
      newInput,
    );
  } finally {
    releaseOldPublication?.();
    await rm(mrpHome, { recursive: true, force: true });
  }
});
