import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import {
  createAuthenticationProof,
  GitHubCopilotAgentControllerServer,
} from "../src/automation-hosts/github-copilot/github-copilot-agent-controller-server.js";
import { GitHubCopilotAgentControllerCommandError } from "../src/errors/agent-controller/github-copilot-agent-controller-command-error.js";
import {
  GitHubCopilotAgentControllerAuthChallengeSchema,
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
} from "../src/types/github-copilot-agent-controller-schemas.js";

const scope = {
  appId: "dev-cockpit",
  hostId: "copilot-primary",
  agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
};
const pairingSecret = "A".repeat(43);
const automationId = "d5440903-ee5c-4554-ac57-c075bec0cdff";

test("authenticates a loopback agent controller with nonce/HMAC proof", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);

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
    assert.equal(server.getHealth().status, "authenticated");

    const closed = waitForClose(socket);
    socket.close(1000);
    await closed;
    await waitFor(() => server.getHealth().status === "disconnected");
    assert.equal(server.getHealth().status, "disconnected");
  } finally {
    socket.terminate();
    await server.stop();
  }
});

test("rejects an invalid HMAC proof without exposing authentication detail", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);

  try {
    const challenge = GitHubCopilotAgentControllerAuthChallengeSchema.parse(await nextJsonMessage(socket));
    const closed = waitForClose(socket);
    socket.send(
      JSON.stringify({
        protocolVersion: 1,
        messageType: "auth_response",
        challengeId: challenge.challengeId,
        proof: "B".repeat(43),
      }),
    );
    assert.deepEqual(await closed, { code: 1008, reason: "authentication_failed" });
    assert.equal(server.getHealth().status, "listening");
  } finally {
    socket.terminate();
    await server.stop();
  }
});

test("sends a correlated run command and resolves its accepted receipt", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret, commandTtlMs: 500 });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);

  try {
    await authenticate(socket);
    const commandMessage = nextJsonMessage(socket);
    const receiptPromise = server.sendCommand({
      type: "run_automation",
      producerId: "workflow.work-items",
      automationId,
      eventId: "event-1",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      reason: "manual",
    });
    const command = GitHubCopilotAgentControllerCommandEnvelopeSchema.parse(await commandMessage);
    assert.deepEqual(command.command, {
      type: "run_automation",
      producerId: "workflow.work-items",
      automationId,
      eventId: "event-1",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      reason: "manual",
    });

    socket.send(
      JSON.stringify({
        protocolVersion: 1,
        messageType: "receipt",
        commandId: command.commandId,
        ...scope,
        status: "accepted",
        runId: "run-1",
        executionSessionId: "execution-session-1",
      }),
    );
    assert.deepEqual(await receiptPromise, {
      protocolVersion: 1,
      messageType: "receipt",
      commandId: command.commandId,
      ...scope,
      status: "accepted",
      runId: "run-1",
      executionSessionId: "execution-session-1",
    });
  } finally {
    socket.terminate();
    await server.stop();
  }
});

test("delivers validated execution statuses to subscribers", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);
  const observed = new Promise((resolve) => {
    server.subscribeRunStatus(resolve);
  });

  try {
    await authenticate(socket);
    const status = {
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
    } as const;
    socket.send(JSON.stringify(status));
    assert.deepEqual(await observed, status);
  } finally {
    socket.terminate();
    await server.stop();
  }
});

test("rejects a run command when its correlated receipt times out", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret, commandTtlMs: 20 });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);

  try {
    await authenticate(socket);
    const commandMessage = nextJsonMessage(socket);
    const receiptPromise = server.sendCommand({
      type: "run_automation",
      producerId: "workflow.work-items",
      automationId,
      eventId: "event-timeout",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
    });
    GitHubCopilotAgentControllerCommandEnvelopeSchema.parse(await commandMessage);
    await assert.rejects(
      receiptPromise,
      (error) => error instanceof GitHubCopilotAgentControllerCommandError && error.code === "agent_controller_timeout",
    );
  } finally {
    socket.terminate();
    await server.stop();
  }
});

test("rejects pending commands and closes a connection that sends an invalid receipt", async () => {
  const server = new GitHubCopilotAgentControllerServer({ scope, pairingSecret, commandTtlMs: 500 });
  const { endpoint } = await server.start();
  const socket = new WebSocket(endpoint);

  try {
    await authenticate(socket);
    const commandMessage = nextJsonMessage(socket);
    const receiptPromise = server.sendCommand({
      type: "run_automation",
      producerId: "workflow.work-items",
      automationId,
      eventId: "event-invalid-receipt",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
    });
    GitHubCopilotAgentControllerCommandEnvelopeSchema.parse(await commandMessage);
    const closed = waitForClose(socket);
    socket.send(JSON.stringify({ messageType: "receipt" }));

    await assert.rejects(
      receiptPromise,
      (error) =>
        error instanceof GitHubCopilotAgentControllerCommandError && error.code === "agent_controller_response_invalid",
    );
    assert.deepEqual(await closed, { code: 1008, reason: "protocol_violation" });
  } finally {
    socket.terminate();
    await server.stop();
  }
});

async function authenticate(socket: WebSocket): Promise<void> {
  const challenge = GitHubCopilotAgentControllerAuthChallengeSchema.parse(await nextJsonMessage(socket));
  socket.send(
    JSON.stringify({
      protocolVersion: 1,
      messageType: "auth_response",
      challengeId: challenge.challengeId,
      proof: createAuthenticationProof(pairingSecret, challenge),
    }),
  );
  await nextJsonMessage(socket);
}

function nextJsonMessage(socket: WebSocket): Promise<unknown> {
  return new Promise((resolve, reject) => {
    socket.once("message", (data, isBinary) => {
      if (isBinary) {
        reject(new Error("Expected a text WebSocket message."));
        return;
      }
      try {
        resolve(JSON.parse(data.toString()));
      } catch (error) {
        reject(error);
      }
    });
    socket.once("error", reject);
  });
}

function waitForClose(socket: WebSocket): Promise<{ code: number; reason: string }> {
  return new Promise((resolve) => {
    socket.once("close", (code, reason) => {
      resolve({ code, reason: reason.toString() });
    });
  });
}

async function waitFor(predicate: () => boolean, timeoutMs = 1_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      assert.fail("Timed out waiting for server health.");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
