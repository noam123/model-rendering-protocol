import assert from "node:assert/strict";
import test from "node:test";
import type { SceneFragmentDeliveryReceipt, UpsertSceneFragmentInput } from "@mrp/core";
import WebSocket from "ws";
import { RelayStateStorageError } from "../src/errors/storage/relay-state-storage-error.js";
import { createMrpServerRuntime } from "../src/runtime.js";
import { startMrpRelayServer } from "../src/server.js";
import { InMemoryRelayStateStore } from "../src/storage/in-memory-relay-state-store.js";
import type { StoredRelayApp } from "../src/types/relay-state-types.js";

const fragmentInput: UpsertSceneFragmentInput = {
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

function relayHttpUrl(host: string, port: number): string {
  return `http://${host}:${port}`;
}

function relayWsUrl(host: string, port: number, appId: string, sceneId: string): string {
  return `ws://${host}:${port}/v1/apps/${encodeURIComponent(appId)}` + `?sceneId=${encodeURIComponent(sceneId)}`;
}

function authorization(apiKey: string): string {
  return "Bearer " + apiKey;
}

async function waitForWebSocketClose(socket: WebSocket): Promise<void> {
  await new Promise<void>((resolve) => {
    socket.once("close", () => resolve());
  });
}

async function nextWebSocketMessage(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    socket.once("message", (buffer) => {
      resolve(JSON.parse(buffer.toString()) as Record<string, unknown>);
    });
    socket.once("error", reject);
  });
}

async function nextWebSocketMessages(socket: WebSocket, count: number): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const messages: Record<string, unknown>[] = [];
    const onMessage = (buffer: WebSocket.RawData): void => {
      messages.push(JSON.parse(buffer.toString()) as Record<string, unknown>);
      if (messages.length === count) {
        socket.off("message", onMessage);
        socket.off("error", onError);
        resolve(messages);
      }
    };
    const onError = (error: Error): void => {
      socket.off("message", onMessage);
      reject(error);
    };
    socket.on("message", onMessage);
    socket.once("error", onError);
  });
}

async function expectNoWebSocketMessage(socket: WebSocket, durationMs = 100): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const onMessage = (): void => {
      clearTimeout(timer);
      reject(new Error("unexpected websocket message"));
    };
    const timer = setTimeout(() => {
      socket.off("message", onMessage);
      resolve();
    }, durationMs);
    socket.once("message", onMessage);
  });
}

test("requires API key for /tools when keys are configured", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["test-key"],
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });

  try {
    const url = `${relayHttpUrl(relay.host, relay.port)}/tools/mrp_start_session`;
    const body = JSON.stringify({
      sessionId: "session-1",
      producerId: "producer-1",
      appId: "dev-cockpit",
      sceneId: "scene-1",
    });
    const unauthorizedResponse = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(unauthorizedResponse.status, 401);

    const authorizedResponse = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: authorization("test-key"),
      },
      body,
    });
    assert.equal(authorizedResponse.status, 200);
  } finally {
    await relay.close();
  }
});

test("publishes through app-scoped fragment ingress and preserves the legacy route", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["test-key"],
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });

  const nativeUrl =
    `${relayHttpUrl(relay.host, relay.port)}/v1/apps/` +
    `${encodeURIComponent(fragmentInput.scene.appId)}/scenes/` +
    `${encodeURIComponent(fragmentInput.scene.sceneId)}/fragments/` +
    encodeURIComponent(fragmentInput.fragment.fragmentId);
  const headers = {
    "content-type": "application/json",
    authorization: authorization("test-key"),
  };

  try {
    const unauthorizedResponse = await fetch(nativeUrl, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(unauthorizedResponse.status, 401);

    const nativeResponse = await fetch(nativeUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(nativeResponse.status, 200);
    const nativeReceipt = (await nativeResponse.json()) as SceneFragmentDeliveryReceipt;
    assert.equal(nativeReceipt.appId, fragmentInput.scene.appId);
    assert.equal(nativeReceipt.sceneId, fragmentInput.scene.sceneId);
    assert.equal(nativeReceipt.fragmentId, fragmentInput.fragment.fragmentId);
    assert.ok(nativeReceipt.sequence > 0);

    const legacyResponse = await fetch(`${relayHttpUrl(relay.host, relay.port)}/tools/mrp_upsert_scene_fragment`, {
      method: "POST",
      headers,
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(legacyResponse.status, 200);
    const legacyPayload = (await legacyResponse.json()) as {
      result: SceneFragmentDeliveryReceipt;
    };
    assert.ok(legacyPayload.result.sequence > nativeReceipt.sequence);

    const mismatchResponse = await fetch(
      `${relayHttpUrl(relay.host, relay.port)}/v1/apps/wrong-app/scenes/` + "wrong-scene/fragments/pull-requests",
      {
        method: "PUT",
        headers,
        body: JSON.stringify(fragmentInput),
      },
    );
    assert.equal(mismatchResponse.status, 400);
    assert.equal(
      relay.runtime.composites.getLatestFrame(fragmentInput.scene.appId, fragmentInput.scene.sceneId)?.sequence,
      legacyPayload.result.sequence,
    );
  } finally {
    await relay.close();
  }
});

test("binds publication credentials to the claimed producer identity", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["consumer-key"],
    producerApiKeys: {
      "workflow.pull-requests": ["pull-request-key"],
      "workflow.work-items": ["work-item-key"],
    },
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });
  const nativeUrl =
    `${relayHttpUrl(relay.host, relay.port)}/v1/apps/` +
    `${encodeURIComponent(fragmentInput.scene.appId)}/scenes/` +
    `${encodeURIComponent(fragmentInput.scene.sceneId)}/fragments/` +
    encodeURIComponent(fragmentInput.fragment.fragmentId);

  try {
    const wrongProducerResponse = await fetch(nativeUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: authorization("work-item-key"),
      },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(wrongProducerResponse.status, 401);
    assert.deepEqual(await wrongProducerResponse.json(), { error: "unauthorized_producer" });
    assert.equal(
      relay.runtime.composites.getLatestFrame(fragmentInput.scene.appId, fragmentInput.scene.sceneId),
      undefined,
    );

    const broadKeyResponse = await fetch(nativeUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: authorization("consumer-key"),
      },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(broadKeyResponse.status, 401);

    const authorizedResponse = await fetch(nativeUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: authorization("pull-request-key"),
      },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(authorizedResponse.status, 200);

    const legacyResponse = await fetch(`${relayHttpUrl(relay.host, relay.port)}/tools/mrp_upsert_scene_fragment`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: authorization("pull-request-key"),
      },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(legacyResponse.status, 200);
  } finally {
    await relay.close();
  }
});

test("returns an explicit storage error without broadcasting an uncommitted frame", async () => {
  class FailingStore extends InMemoryRelayStateStore {
    public override async commitApp(_app: StoredRelayApp): Promise<void> {
      throw new RelayStateStorageError("injected durable commit failure");
    }
  }

  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    runtime: createMrpServerRuntime({ stateStore: new FailingStore() }),
  });
  const socket = new WebSocket(
    relayWsUrl(relay.host, relay.port, fragmentInput.scene.appId, fragmentInput.scene.sceneId),
  );

  try {
    assert.equal((await nextWebSocketMessage(socket)).messageType, "ack");
    const silence = expectNoWebSocketMessage(socket);
    const response = await fetch(
      `${relayHttpUrl(relay.host, relay.port)}/v1/apps/` +
        `${fragmentInput.scene.appId}/scenes/${fragmentInput.scene.sceneId}/fragments/` +
        fragmentInput.fragment.fragmentId,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(fragmentInput),
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "storage_unavailable",
      detail: "injected durable commit failure",
    });
    await silence;
    assert.equal(
      relay.runtime.composites.getLatestFrame(fragmentInput.scene.appId, fragmentInput.scene.sceneId),
      undefined,
    );
  } finally {
    const close = waitForWebSocketClose(socket);
    socket.close();
    await close;
    await relay.close();
  }
});

test("requires API key for app-scoped websocket when keys are configured", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["test-key"],
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });

  try {
    const unauthorizedStatus = await new Promise<number>((resolve, reject) => {
      const socket = new WebSocket(relayWsUrl(relay.host, relay.port, "dev-cockpit", "scene-1"));
      socket.once("open", () => {
        socket.close();
        reject(new Error("expected websocket authentication to fail"));
      });
      socket.once("unexpected-response", (_request, response) => {
        resolve(response.statusCode ?? 0);
      });
      socket.once("error", () => {
        resolve(0);
      });
    });
    assert.equal(unauthorizedStatus, 401);

    const authorizedSocket = new WebSocket(
      `${relayWsUrl(relay.host, relay.port, "dev-cockpit", "scene-1")}` + "&apiKey=test-key",
    );
    const rawAck = await new Promise<string>((resolve, reject) => {
      authorizedSocket.once("message", (buffer) => resolve(buffer.toString()));
      authorizedSocket.once("error", (error) => reject(error));
    });
    const ack = JSON.parse(rawAck) as { messageType?: string; status?: string };
    assert.equal(ack.messageType, "ack");
    assert.equal(ack.status, "accepted");

    authorizedSocket.close();
    await waitForWebSocketClose(authorizedSocket);
  } finally {
    await relay.close();
  }
});

test("streams all subscribed scenes over one app websocket", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });
  const overviewInput: UpsertSceneFragmentInput = {
    ...fragmentInput,
    scene: {
      ...fragmentInput.scene,
      sceneId: "scene.overview",
      label: "Overview",
    },
  };
  const detailsInput: UpsertSceneFragmentInput = {
    ...fragmentInput,
    scene: {
      ...fragmentInput.scene,
      sceneId: "scene.details",
      label: "Details",
    },
    fragment: {
      ...fragmentInput.fragment,
      fragmentId: "details",
      elements: [
        {
          id: "details.table",
          type: "text",
          content: "Details",
        },
      ],
    },
  };
  await relay.runtime.handlers.mrpUpsertSceneFragment(overviewInput);
  await relay.runtime.handlers.mrpUpsertSceneFragment(detailsInput);

  try {
    const socket = new WebSocket(
      `ws://${relay.host}:${relay.port}/v1/apps/dev-cockpit` + "?sceneId=scene.overview&sceneId=scene.details",
    );
    const [ack, overview, details] = await nextWebSocketMessages(socket, 3);
    assert.equal(ack?.messageType, "ack");
    assert.deepEqual([overview?.sceneId, details?.sceneId], ["scene.overview", "scene.details"]);

    const keyframe = nextWebSocketMessage(socket);
    socket.send(
      JSON.stringify({
        messageType: "request_keyframe",
        appId: "dev-cockpit",
        sceneId: "scene.details",
        reason: "error",
      }),
    );
    assert.equal((await keyframe).sceneId, "scene.details");

    const close = waitForWebSocketClose(socket);
    socket.close();
    await close;
  } finally {
    await relay.close();
  }
});

test("isolates websocket delivery for identical scene IDs in different apps", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });
  const otherAppId = "other-cockpit";

  try {
    const selectedAppConsumer = new WebSocket(
      relayWsUrl(relay.host, relay.port, fragmentInput.scene.appId, fragmentInput.scene.sceneId),
    );
    const otherAppConsumer = new WebSocket(relayWsUrl(relay.host, relay.port, otherAppId, fragmentInput.scene.sceneId));
    assert.equal((await nextWebSocketMessage(selectedAppConsumer)).messageType, "ack");
    assert.equal((await nextWebSocketMessage(otherAppConsumer)).messageType, "ack");

    const selectedAppFrame = nextWebSocketMessage(selectedAppConsumer);
    const otherAppSilence = expectNoWebSocketMessage(otherAppConsumer);
    const response = await fetch(
      `${relayHttpUrl(relay.host, relay.port)}/v1/apps/` +
        `${encodeURIComponent(fragmentInput.scene.appId)}/scenes/` +
        `${encodeURIComponent(fragmentInput.scene.sceneId)}/fragments/` +
        encodeURIComponent(fragmentInput.fragment.fragmentId),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(fragmentInput),
      },
    );
    assert.equal(response.status, 200);
    assert.equal((await selectedAppFrame).appId, fragmentInput.scene.appId);
    await otherAppSilence;
    assert.equal(relay.runtime.composites.getLatestFrame(otherAppId, fragmentInput.scene.sceneId), undefined);

    const selectedClose = waitForWebSocketClose(selectedAppConsumer);
    const otherClose = waitForWebSocketClose(otherAppConsumer);
    selectedAppConsumer.close();
    otherAppConsumer.close();
    await Promise.all([selectedClose, otherClose]);
  } finally {
    await relay.close();
  }
});

test("uses separate administrator auth for fragment inventory and deletion", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    apiKeys: ["producer-key"],
    adminApiKeys: ["admin-key"],
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });
  const baseUrl = relayHttpUrl(relay.host, relay.port);
  const fragmentUrl =
    `${baseUrl}/v1/apps/${encodeURIComponent(fragmentInput.scene.appId)}` +
    `/scenes/${encodeURIComponent(fragmentInput.scene.sceneId)}/fragments/` +
    encodeURIComponent(fragmentInput.fragment.fragmentId);

  try {
    const consumer = new WebSocket(
      `${relayWsUrl(relay.host, relay.port, fragmentInput.scene.appId, fragmentInput.scene.sceneId)}` +
        "&apiKey=producer-key",
    );
    assert.equal((await nextWebSocketMessage(consumer)).messageType, "ack");

    const publicationFramePromise = nextWebSocketMessage(consumer);
    const publishResponse = await fetch(fragmentUrl, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: authorization("producer-key"),
      },
      body: JSON.stringify(fragmentInput),
    });
    assert.equal(publishResponse.status, 200);
    assert.equal((await publicationFramePromise).frameType, "key");

    const inventoryUrl =
      `${baseUrl}/v1/apps/${encodeURIComponent(fragmentInput.scene.appId)}` +
      `/fragments?sceneId=${encodeURIComponent(fragmentInput.scene.sceneId)}`;
    const producerInventoryResponse = await fetch(inventoryUrl, {
      headers: { authorization: authorization("producer-key") },
    });
    assert.equal(producerInventoryResponse.status, 401);

    const inventoryResponse = await fetch(inventoryUrl, {
      headers: { authorization: authorization("admin-key") },
    });
    assert.equal(inventoryResponse.status, 200);
    const inventory = (await inventoryResponse.json()) as {
      fragments: Array<{ fragmentId: string; version: number; elementIds: string[] }>;
    };
    assert.deepEqual(inventory.fragments, [
      {
        appId: fragmentInput.scene.appId,
        sceneId: fragmentInput.scene.sceneId,
        fragmentId: fragmentInput.fragment.fragmentId,
        producerId: fragmentInput.fragment.producerId,
        label: fragmentInput.fragment.label,
        elementIds: ["pull-requests.summary"],
        version: 1,
        lastPublishedAt: relay.runtime.composites.listFragments({
          appId: fragmentInput.scene.appId,
          sceneId: fragmentInput.scene.sceneId,
        })[0]?.lastPublishedAt,
        lastSuccessfulAt: relay.runtime.composites.listFragments({
          appId: fragmentInput.scene.appId,
          sceneId: fragmentInput.scene.sceneId,
        })[0]?.lastSuccessfulAt,
      },
    ]);

    const invalidDeleteResponse = await fetch(fragmentUrl, {
      method: "DELETE",
      headers: {
        authorization: authorization("admin-key"),
        "if-match": '"invalid"',
      },
    });
    assert.equal(invalidDeleteResponse.status, 400);

    const staleDeleteResponse = await fetch(fragmentUrl, {
      method: "DELETE",
      headers: {
        authorization: authorization("admin-key"),
        "if-match": '"2"',
      },
    });
    assert.equal(staleDeleteResponse.status, 409);

    const deletionFramePromise = nextWebSocketMessage(consumer);
    const deleteResponse = await fetch(fragmentUrl, {
      method: "DELETE",
      headers: {
        authorization: authorization("admin-key"),
        "if-match": '"1"',
      },
    });
    assert.equal(deleteResponse.status, 200);
    const deletionFrame = await deletionFramePromise;
    assert.equal(deletionFrame.frameType, "key");
    assert.deepEqual((deletionFrame.scene as { elements: unknown[] }).elements, []);
    assert.deepEqual(relay.runtime.composites.listFragments(), []);
    assert.deepEqual(
      relay.runtime.composites.getLatestFrame(fragmentInput.scene.appId, fragmentInput.scene.sceneId)?.scene.elements,
      [],
    );
    const closePromise = waitForWebSocketClose(consumer);
    consumer.close();
    await closePromise;
  } finally {
    await relay.close();
  }
});

test("disables administrator routes when no admin keys are configured", async () => {
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });

  try {
    const response = await fetch(`${relayHttpUrl(relay.host, relay.port)}/v1/apps/dev-cockpit/fragments`);
    assert.equal(response.status, 503);
  } finally {
    await relay.close();
  }
});
