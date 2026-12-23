import {
  AgentControllerCommandExecutor,
  GitHubCopilotAutomationCommand,
  GitHubCopilotAutomationStrategy,
} from "@mrp/automation-adapter";
import assert from "node:assert/strict";
import test from "node:test";
import type { EventResultMessage, KeyFrame, UpsertSceneFragmentInput } from "@mrp/core";
import WebSocket from "ws";
import { createMrpServerRuntime } from "../src/runtime.js";
import { startMrpRelayServer } from "../src/server.js";
import { InMemoryRelayStateStore } from "../src/storage/in-memory-relay-state-store.js";

const initialPublication: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.automations",
    label: "Automations",
    layout: { type: "stack" },
  },
  fragment: {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work items",
    interactions: [{ type: "invoke", action: "mrp.automation.run" }],
    elements: [{ id: "work-items.summary", type: "text", content: "Three active items" }],
  },
};

function nextMessage(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    socket.once("message", (data) => resolve(JSON.parse(data.toString()) as Record<string, unknown>));
    socket.once("error", reject);
  });
}

function nextMessages(socket: WebSocket, count: number): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const messages: Record<string, unknown>[] = [];
    const onMessage = (data: WebSocket.RawData): void => {
      messages.push(JSON.parse(data.toString()) as Record<string, unknown>);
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

test("routes fragment Play to the bound automation and returns authoritative publication later", async () => {
  const automationIds: string[] = [];
  const runtime = createMrpServerRuntime({
    stateStore: new InMemoryRelayStateStore(),
    automationBindings: [
      {
        appId: "dev-cockpit",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-123",
        allowedActions: ["mrp.automation.run"],
      },
    ],
    automationStrategies: [
      new GitHubCopilotAutomationStrategy(
        "dev-cockpit",
        "copilot-primary",
        new AgentControllerCommandExecutor(
          {
            async sendCommand(command) {
              assert.equal(command.type, "run_automation");
              if (command.type !== "run_automation") {
                assert.fail("Expected a run_automation command.");
              }
              automationIds.push(command.automationId);
              return {
                protocolVersion: 1,
                messageType: "receipt",
                commandId: "11111111-1111-4111-8111-111111111111",
                appId: "dev-cockpit",
                hostId: "copilot-primary",
                agentControllerSessionId: "22222222-2222-4222-8222-222222222222",
                status: "accepted",
                runId: "run-456",
                executionSessionId: "execution-session-456",
              };
            },
          },
          {
            run_automation: () => new GitHubCopilotAutomationCommand(),
          },
        ),
      ),
    ],
  });

  await test("reloads app bindings before routing and exposes an explicit reload fallback", async () => {
    const automationIds: string[] = [];
    let reloadCount = 0;
    const binding = {
      appId: "dev-cockpit",
      producerId: "workflow.work-items",
      hostId: "copilot-primary",
      automationId: "automation-reloaded",
      allowedActions: ["mrp.automation.run"],
    };
    const runtime = createMrpServerRuntime({
      stateStore: new InMemoryRelayStateStore(),
      automationBindings: [],
      automationStrategies: [
        {
          appId: "dev-cockpit",
          hostId: "copilot-primary",
          async runAutomation(request) {
            automationIds.push(request.automationId);
            return {
              runId: "run-reloaded",
              executionSessionId: "execution-reloaded",
            };
          },
        },
      ],
      automationBindingLoader: async () => {
        reloadCount += 1;
        return [binding];
      },
    });
    const relay = await startMrpRelayServer({ host: "127.0.0.1", port: 0, runtime });

    try {
      const reloadResponse = await fetch(
        `http://${relay.host}:${relay.port}/v1/apps/dev-cockpit/automation-bindings/reload` +
          `?producerId=${encodeURIComponent("workflow.work-items")}`,
        { method: "POST" },
      );
      assert.equal(reloadResponse.status, 200);
      assert.deepEqual(await reloadResponse.json(), {
        status: "reloaded",
        appId: "dev-cockpit",
        bindingCount: 1,
        bindingConfigured: true,
      });

      await runtime.handlers.mrpUpsertSceneFragment(initialPublication);
      const socket = new WebSocket(
        `ws://${relay.host}:${relay.port}/v1/apps/dev-cockpit?sceneId=${encodeURIComponent("scene.automations")}`,
      );
      try {
        const [, frameMessage] = await nextMessages(socket, 2);
        const frame = frameMessage as unknown as KeyFrame;
        socket.send(
          JSON.stringify({
            messageType: "interaction_event",
            eventId: "event-reloaded",
            appId: "dev-cockpit",
            sceneId: "scene.automations",
            fragmentId: "work-items",
            action: "mrp.automation.run",
            baseSequence: frame.sequence,
            payload: { reason: "manual" },
            timestamp: new Date().toISOString(),
          }),
        );
        const result = (await nextMessage(socket)) as unknown as EventResultMessage;
        assert.equal(result.status, "accepted");
        assert.deepEqual(automationIds, ["automation-reloaded"]);
        assert.equal(reloadCount, 2);
      } finally {
        socket.close();
      }
    } finally {
      await relay.close();
    }
  });
  const relay = await startMrpRelayServer({ host: "127.0.0.1", port: 0, runtime });

  try {
    await runtime.handlers.mrpUpsertSceneFragment(initialPublication);
    const socket = new WebSocket(
      `ws://${relay.host}:${relay.port}/v1/apps/dev-cockpit?sceneId=${encodeURIComponent("scene.automations")}`,
    );
    try {
      const [ack, frameMessage] = await nextMessages(socket, 2);
      assert.equal(ack?.messageType, "ack");
      assert.ok(frameMessage);
      const frame = frameMessage as unknown as KeyFrame;
      assert.equal(frame.messageType, "frame");
      assert.deepEqual(frame.scene.fragments?.[0]?.interactions, [{ type: "invoke", action: "mrp.automation.run" }]);

      const event = {
        messageType: "interaction_event",
        eventId: "event-1",
        appId: "dev-cockpit",
        sceneId: "scene.automations",
        fragmentId: "work-items",
        action: "mrp.automation.run",
        baseSequence: frame.sequence,
        payload: { reason: "manual" },
        timestamp: new Date().toISOString(),
      };
      socket.send(JSON.stringify(event));
      const accepted = (await nextMessage(socket)) as unknown as EventResultMessage;
      assert.equal(accepted.status, "accepted");
      assert.deepEqual(accepted.automationRun, {
        producerId: "workflow.work-items",
        runId: "run-456",
        executionSessionId: "execution-session-456",
        targetVersion: 1,
      });
      assert.deepEqual(automationIds, ["automation-123"]);

      const nextFramePromise = nextMessage(socket);
      await runtime.handlers.mrpUpsertSceneFragment({
        ...initialPublication,
        fragment: {
          ...initialPublication.fragment,
          elements: [{ id: "work-items.summary", type: "text", content: "Four active items" }],
        },
      });
      const authoritativeFrame = (await nextFramePromise) as unknown as KeyFrame;
      assert.equal(authoritativeFrame.messageType, "frame");
      assert.equal(authoritativeFrame.scene.elements[0]?.type, "text");
      assert.equal(
        authoritativeFrame.scene.elements[0]?.type === "text" ? authoritativeFrame.scene.elements[0].content : undefined,
        "Four active items",
      );

      socket.send(JSON.stringify(event));
      const duplicate = (await nextMessage(socket)) as unknown as EventResultMessage;
      assert.deepEqual(duplicate, accepted);
      assert.deepEqual(automationIds, ["automation-123"]);

      socket.send(JSON.stringify({ ...event, eventId: "event-2" }));
      const stale = (await nextMessage(socket)) as unknown as EventResultMessage;
      assert.equal(stale.status, "rejected");
      assert.equal(stale.reasonCode, "stale_base_seq");
    } finally {
      socket.close();
    }
  } finally {
    await relay.close();
  }
});
