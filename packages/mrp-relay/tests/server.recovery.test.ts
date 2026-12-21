import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { KeyFrame, SceneFragmentDeliveryReceipt, UpsertSceneFragmentInput } from "@mrp/core";
import WebSocket from "ws";
import { createMrpServerRuntime } from "../src/runtime.js";
import { startMrpRelayServer } from "../src/server.js";
import { JsonSnapshotRelayStateStore } from "../src/storage/json-snapshot-relay-state-store.js";

const overviewInput: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.automation-cockpit",
    label: "Cockpit",
    layout: { type: "grid", columns: 2, gap: "medium", overflow: "scroll" },
  },
  fragment: {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work Items",
    dataAsOf: "2026-12-07T08:00:00.000Z",
    elements: [
      {
        id: "work-items.summary",
        type: "text",
        content: "Two active work items",
      },
    ],
  },
};

const detailInput: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.work-items",
    label: "Work Items",
    layout: { type: "stack", columns: 1, gap: "medium", overflow: "scroll" },
  },
  fragment: {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work Items",
    dataAsOf: "2026-12-07T08:00:00.000Z",
    elements: [
      {
        id: "work-items.table",
        type: "table",
        columns: [{ id: "status", label: "Status", type: "string" }],
        rows: [{ id: "123", status: "Active" }],
      },
    ],
  },
};

function relayHttpUrl(host: string, port: number): string {
  return `http://${host}:${port}`;
}

function fragmentUrl(host: string, port: number, input: UpsertSceneFragmentInput): string {
  return (
    `${relayHttpUrl(host, port)}/v1/apps/${encodeURIComponent(input.scene.appId)}` +
    `/scenes/${encodeURIComponent(input.scene.sceneId)}` +
    `/fragments/${encodeURIComponent(input.fragment.fragmentId)}`
  );
}

function relayWsUrl(host: string, port: number): string {
  const url = new URL(`ws://${host}:${port}/v1/apps/dev-cockpit`);
  url.searchParams.append("sceneId", overviewInput.scene.sceneId);
  url.searchParams.append("sceneId", detailInput.scene.sceneId);
  return url.toString();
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

async function publish(
  host: string,
  port: number,
  input: UpsertSceneFragmentInput,
): Promise<SceneFragmentDeliveryReceipt> {
  const response = await fetch(fragmentUrl(host, port, input), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.equal(response.status, 200);
  return (await response.json()) as SceneFragmentDeliveryReceipt;
}

test("retains status-only last-known data and replays split scenes after relay restart", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-relay-recovery-"));
  let relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    runtime: createMrpServerRuntime({
      stateStore: new JsonSnapshotRelayStateStore({ mrpHome }),
    }),
  });
  let socket = new WebSocket(relayWsUrl(relay.host, relay.port));

  try {
    assert.equal((await nextWebSocketMessages(socket, 1))[0]?.messageType, "ack");

    const overviewFrame = nextWebSocketMessages(socket, 1);
    await publish(relay.host, relay.port, overviewInput);
    assert.equal((await overviewFrame)[0]?.sceneId, overviewInput.scene.sceneId);

    const detailFrame = nextWebSocketMessages(socket, 1);
    await publish(relay.host, relay.port, detailInput);
    assert.equal((await detailFrame)[0]?.sceneId, detailInput.scene.sceneId);

    const statusFramePromise = nextWebSocketMessages(socket, 1);
    await publish(relay.host, relay.port, {
      scene: overviewInput.scene,
      fragment: {
        fragmentId: overviewInput.fragment.fragmentId,
        producerId: overviewInput.fragment.producerId,
        label: overviewInput.fragment.label,
        status: {
          state: "error",
          message: "ADO is temporarily unavailable",
          observedAt: "2026-12-07T08:15:00.000Z",
        },
      },
    });
    const statusFrame = (await statusFramePromise)[0] as unknown as KeyFrame;
    assert.equal(statusFrame.scene.elements[0]?.id, "work-items.summary");
    assert.equal(statusFrame.scene.elements[0]?.status?.state, "error");

    socket.close();
    await relay.close();

    relay = await startMrpRelayServer({
      host: "127.0.0.1",
      port: 0,
      runtime: createMrpServerRuntime({
        stateStore: new JsonSnapshotRelayStateStore({ mrpHome }),
      }),
    });
    socket = new WebSocket(relayWsUrl(relay.host, relay.port));
    const replay = await nextWebSocketMessages(socket, 3);
    assert.equal(replay[0]?.messageType, "ack");

    const frames = replay.slice(1) as unknown as KeyFrame[];
    const restoredOverview = frames.find((frame) => frame.sceneId === overviewInput.scene.sceneId);
    const restoredDetail = frames.find((frame) => frame.sceneId === detailInput.scene.sceneId);
    assert.equal(restoredOverview?.scene.elements[0]?.id, "work-items.summary");
    assert.equal(restoredOverview?.scene.elements[0]?.status?.state, "error");
    assert.equal(restoredDetail?.scene.elements[0]?.id, "work-items.table");
  } finally {
    socket.close();
    await relay.close();
    await rm(mrpHome, { recursive: true, force: true });
  }
});
