import assert from "node:assert/strict";
import test from "node:test";
import type { DeltaFrame, KeyFrame, MrpMessage } from "../../src/types/message-types.js";
import type { WebSocketLike } from "../../src/types/client-types.js";
import { MrpWebSocketClient } from "../../src/transport/ws-client.js";

class FakeWebSocket implements WebSocketLike {
  public onopen: ((event: unknown) => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onerror: ((event: unknown) => void) | null = null;
  public onclose: ((event: unknown) => void) | null = null;
  public readonly sentMessages: string[] = [];

  public send(data: string): void {
    this.sentMessages.push(data);
  }

  public close(): void {
    this.onclose?.({});
  }

  public emitOpen(): void {
    this.onopen?.({});
  }

  public emitMessage(message: MrpMessage): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  public emitClose(): void {
    this.onclose?.({});
  }
}

function keyFrame(sequence: number, sceneId = "scene.test"): KeyFrame {
  return {
    messageType: "frame",
    frameType: "key",
    sequence,
    timestamp: "2026-07-22T00:00:00.000Z",
    appId: "app.test",
    sceneId,
    scene: {
      label: "Test",
      updatedAt: "2026-07-22T00:00:00.000Z",
      layout: { type: "stack" },
      elements: [],
    },
  };
}

function deltaFrame(sequence: number): DeltaFrame {
  return {
    messageType: "frame",
    frameType: "delta",
    sequence,
    sinceKeyframeSequence: 5,
    timestamp: "2026-07-22T00:00:01.000Z",
    appId: "app.test",
    sceneId: "scene.test",
    ops: [],
  };
}

test("requests a keyframe and suppresses a delta when a sequence gap is detected", () => {
  const socket = new FakeWebSocket();
  const received: MrpMessage[] = [];
  const gaps: Array<{ sceneId: string; expected: number; actual: number }> = [];
  const client = new MrpWebSocketClient({
    url: "ws://relay.test/scenes/scene.test",
    createSocket: () => socket,
    onMessage: (message) => received.push(message),
    onSequenceGap: (sceneId, expected, actual) => gaps.push({ sceneId, expected, actual }),
  });

  client.connect();
  socket.emitOpen();
  socket.emitMessage(keyFrame(5));
  socket.emitMessage(deltaFrame(7));

  assert.deepEqual(gaps, [{ sceneId: "scene.test", expected: 6, actual: 7 }]);
  assert.equal(received.length, 1);
  assert.deepEqual(JSON.parse(socket.sentMessages[0] ?? ""), {
    messageType: "request_keyframe",
    appId: "app.test",
    sceneId: "scene.test",
    reason: "seq_gap",
  });

  client.disconnect();
});

test("tracks live sequences independently for each scene", () => {
  const socket = new FakeWebSocket();
  const received: MrpMessage[] = [];
  const client = new MrpWebSocketClient({
    url: "ws://relay.test/apps/app.test",
    createSocket: () => socket,
    onMessage: (message) => received.push(message),
  });

  client.connect();
  socket.emitOpen();
  socket.emitMessage(keyFrame(10, "scene.one"));
  socket.emitMessage(keyFrame(3, "scene.two"));
  socket.emitMessage({
    ...deltaFrame(11),
    sceneId: "scene.one",
    sinceKeyframeSequence: 10,
  });
  socket.emitMessage({
    ...deltaFrame(4),
    sceneId: "scene.two",
    sinceKeyframeSequence: 3,
  });

  assert.equal(received.length, 4);
  assert.deepEqual(socket.sentMessages, []);
  client.disconnect();
});

test("reconnects after an unexpected close", async () => {
  const sockets: FakeWebSocket[] = [];
  const client = new MrpWebSocketClient({
    url: "ws://relay.test/scenes/scene.test",
    reconnectInitialDelayMs: 1,
    reconnectMaxDelayMs: 2,
    createSocket: () => {
      const socket = new FakeWebSocket();
      sockets.push(socket);
      return socket;
    },
  });

  client.connect();
  sockets[0]?.emitClose();
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(sockets.length, 2);
  client.disconnect();
});
