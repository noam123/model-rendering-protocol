import {
  createAuthenticationProof,
  GitHubCopilotAgentControllerAuthChallengeSchema,
  GitHubCopilotAgentControllerServer,
  type GitHubCopilotAgentControllerRunStatus,
} from "@mrp/automation-adapter";
import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import { createMrpServerRuntime } from "../src/runtime.js";
import { startMrpRelayServer } from "../src/server.js";
import { InMemoryRelayStateStore } from "../src/storage/in-memory-relay-state-store.js";

const scope = {
  appId: "dev-cockpit",
  hostId: "copilot-primary",
  agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
};
const pairingSecret = "A".repeat(43);

test("hosts an authenticated app-and-host controller on the stable relay listener", async () => {
  const controller = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    automationControllerRoutes: [
      {
        appId: scope.appId,
        hostId: scope.hostId,
        displayName: "GHCP Controller",
        acceptConnection: (socket) => controller.acceptConnection(socket),
        getHealth: () => controller.getHealth(),
        subscribeRunStatus: (listener) => controller.subscribeRunStatus(listener),
      },
    ],
    runtime: createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
    }),
  });
  const endpoint =
    `ws://127.0.0.1:${relay.port}/v1/apps/${scope.appId}` + `/automation-hosts/${scope.hostId}/agent-controller`;
  await controller.startEmbedded(endpoint);
  const socket = new WebSocket(endpoint);
  let consumer: WebSocket | undefined;

  try {
    const challenge = GitHubCopilotAgentControllerAuthChallengeSchema.parse(await nextJsonMessage(socket));
    socket.send(
      JSON.stringify({
        protocolVersion: 1,
        messageType: "auth_response",
        challengeId: challenge.challengeId,
        proof: createAuthenticationProof(pairingSecret, challenge),
      }),
    );
    assert.deepEqual(await nextJsonMessage(socket), {
      protocolVersion: 1,
      messageType: "auth_accepted",
      challengeId: challenge.challengeId,
      ...scope,
    });
    assert.equal(controller.getHealth().status, "authenticated");
    const statusResponse = await fetch(`http://127.0.0.1:${relay.port}/v1/apps/${scope.appId}/automation-hosts`);
    assert.equal(statusResponse.status, 200);
    assert.deepEqual(await statusResponse.json(), {
      hosts: [
        {
          hostId: scope.hostId,
          displayName: "GHCP Controller",
          status: "authenticated",
          authenticatedAt: controller.getHealth().authenticatedAt,
        },
      ],
    });
    consumer = new WebSocket(
      `ws://127.0.0.1:${relay.port}/v1/apps/${scope.appId}?consumerId=test&sceneId=scene.work-items`,
    );
    assert.equal(((await nextJsonMessage(consumer)) as { messageType?: string }).messageType, "ack");
    const runStatusMessage = nextJsonMessage(consumer);
    socket.send(
      JSON.stringify({
        protocolVersion: 1,
        messageType: "run_status",
        ...scope,
        eventId: "event-1",
        producerId: "workflow.work-items",
        sceneId: "scene.work-items",
        fragmentId: "work-items",
        targetVersion: 21,
        runId: "run-1",
        executionSessionId: "execution-session-1",
        executionStatus: "completed",
        observedAt: "2026-12-21T12:00:00.000Z",
      }),
    );
    assert.deepEqual(await runStatusMessage, {
      messageType: "automation_run_status",
      eventId: "event-1",
      appId: scope.appId,
      sceneId: "scene.work-items",
      producerId: "workflow.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      runId: "run-1",
      executionSessionId: "execution-session-1",
      executionStatus: "completed",
      observedAt: "2026-12-21T12:00:00.000Z",
    });
  } finally {
    socket.terminate();
    consumer?.terminate();
    await controller.stop();
    await relay.close();
  }
});

test("stops controller monitoring when a newer owned fragment is published", async () => {
  let publishRunStatus: (status: GitHubCopilotAgentControllerRunStatus) => void = () => {};
  const stoppedExecutionSessions: string[] = [];
  const runtime = createMrpServerRuntime({
    stateStore: new InMemoryRelayStateStore(),
  });
  const relay = await startMrpRelayServer({
    host: "127.0.0.1",
    port: 0,
    automationControllerRoutes: [
      {
        appId: scope.appId,
        hostId: scope.hostId,
        displayName: "GHCP Controller",
        acceptConnection: () => {},
        getHealth: () => ({ status: "listening" }),
        subscribeRunStatus: (listener) => {
          publishRunStatus = listener;
          return () => {};
        },
        stopMonitoring: async (status) => {
          stoppedExecutionSessions.push(status.executionSessionId);
        },
      },
    ],
    runtime,
  });

  try {
    publishRunStatus({
      protocolVersion: 1,
      messageType: "run_status",
      ...scope,
      eventId: "event-1",
      producerId: "workflow.work-items",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 0,
      runId: "run-1",
      executionSessionId: "execution-session-1",
      executionStatus: "running",
      observedAt: "2026-12-21T12:00:00.000Z",
    });
    await runtime.handlers.mrpUpsertSceneFragment({
      scene: {
        appId: scope.appId,
        sceneId: "scene.work-items",
        label: "Work items",
        layout: { type: "stack" },
      },
      fragment: {
        fragmentId: "work-items",
        producerId: "workflow.work-items",
        label: "Work items",
        elements: [{ id: "work-items.summary", type: "text", content: "Published" }],
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(stoppedExecutionSessions, ["execution-session-1"]);
  } finally {
    await relay.close();
  }
});

function nextJsonMessage(socket: WebSocket): Promise<unknown> {
  return new Promise((resolve, reject) => {
    socket.once("message", (data, isBinary) => {
      if (isBinary) {
        reject(new Error("Expected a text WebSocket message."));
        return;
      }
      resolve(JSON.parse(data.toString()));
    });
    socket.once("error", reject);
  });
}
