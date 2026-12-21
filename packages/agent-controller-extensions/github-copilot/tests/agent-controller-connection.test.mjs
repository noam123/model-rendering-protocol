import assert from "node:assert/strict";
import test from "node:test";
import {
  AgentControllerCommandExecutor,
  GitHubCopilotAgentControllerServer,
  GitHubCopilotAutomationCommand,
} from "@mrp/automation-adapter";
import { GitHubCopilotAgentControllerConnection } from "../src/agent-controller-connection.mjs";
import { AgentControllerConnectionError } from "../src/errors/agent-controller-connection-error.mjs";

const scope = {
  appId: "dev-cockpit",
  hostId: "copilot-primary",
  agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
};
const pairingSecret = "A".repeat(43);
const automationId = "d5440903-ee5c-4554-ac57-c075bec0cdff";
const commandHandler = {
  async execute(command) {
    assert.deepEqual(command, {
      type: "run_automation",
      producerId: "workflow.work-items",
      automationId,
      eventId: "event-1",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      reason: "manual",
    });
    return {
      status: "accepted",
      runId: "run-1",
      executionSessionId: "execution-session-1",
    };
  },
};

test("authenticates against the adapter", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const connection = new GitHubCopilotAgentControllerConnection({
    endpoint,
    scope,
    pairingSecret,
    commandHandler,
    maxReconnectAttempts: 2,
    reconnectDelayMs: () => 0,
    connectTimeoutMs: 250,
    sleep: async () => {},
  });

  try {
    await connection.start();
    assert.equal(connection.getHealth().status, "authenticated");
    assert.equal(server.getHealth().status, "authenticated");
    const observedStatus = new Promise((resolve) => {
      server.subscribeRunStatus(resolve);
    });
    connection.publishRunStatus({
      eventId: "event-1",
      producerId: "workflow.work-items",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      runId: "run-1",
      executionSessionId: "execution-session-1",
      executionStatus: "running",
      observedAt: "2026-12-21T12:00:00.000Z",
    });
    assert.equal((await observedStatus).executionStatus, "running");
    const commandExecutor = new AgentControllerCommandExecutor(server, {
      run_automation: () => new GitHubCopilotAutomationCommand(),
    });
    assert.deepEqual(
      await commandExecutor.execute("run_automation", {
        producerId: "workflow.work-items",
        automationId,
        eventId: "event-1",
        sceneId: "scene.work-items",
        fragmentId: "work-items",
        targetVersion: 21,
        reason: "manual",
      }),
      {
        runId: "run-1",
        executionSessionId: "execution-session-1",
      },
    );

  } finally {
    connection.stop();
    if (server.getHealth().status !== "stopped") {
      await server.stop();
    }
  }
});

test("keeps reconnecting after the relay restarts on the same endpoint", async () => {
  let server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const port = Number.parseInt(new URL(endpoint).port, 10);
  const connection = new GitHubCopilotAgentControllerConnection({
    endpoint,
    scope,
    pairingSecret,
    commandHandler,
    maxReconnectAttempts: 2,
    reconnectDelayMs: () => 10,
    connectTimeoutMs: 100,
  });

  try {
    await connection.start();
    await server.stop();
    await waitFor(() => connection.getHealth().reconnectAttempts >= 3);

    server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret, port });
    await server.start();
    await waitFor(() => connection.getHealth().status === "authenticated", 2_000);
    assert.equal(connection.getHealth().status, "authenticated");
  } finally {
    connection.stop();
    if (server.getHealth().status !== "stopped") {
      await server.stop();
    }
  }
});

test("rejects authentication with the wrong pairing secret", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const connection = new GitHubCopilotAgentControllerConnection({
    endpoint,
    scope,
    pairingSecret: "B".repeat(43),
    commandHandler,
    maxReconnectAttempts: 1,
  });

  try {
    await assert.rejects(
      connection.start(),
      (error) => error instanceof AgentControllerConnectionError && error.code === "authentication_failed",
    );
    assert.equal(server.getHealth().status, "listening");
  } finally {
    connection.stop();
    await server.stop();
  }
});

test("rejects non-loopback connection configuration before opening a socket", () => {
  assert.throws(
    () =>
      new GitHubCopilotAgentControllerConnection({
        endpoint: "ws://example.com:47822/agent-controller",
        scope,
        pairingSecret,
        commandHandler,
      }),
    (error) => error instanceof AgentControllerConnectionError && error.code === "invalid_connection_config",
  );
});

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      assert.fail("Timed out waiting for connection health.");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
