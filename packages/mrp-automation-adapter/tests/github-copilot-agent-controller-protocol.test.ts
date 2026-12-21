import assert from "node:assert/strict";
import test from "node:test";
import { GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION } from "../src/automation-hosts/github-copilot/github-copilot-agent-controller-protocol.js";
import {
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
  GitHubCopilotAgentControllerReceiptEnvelopeSchema,
  GitHubCopilotAgentControllerRunStatusSchema,
} from "../src/types/github-copilot-agent-controller-schemas.js";

const scope = {
  appId: "work-items",
  hostId: "copilot-primary",
  agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
};
const automationId = "d5440903-ee5c-4554-ac57-c075bec0cdff";
const commandIds = [
  "4b9e2084-fb2f-4efc-9bd6-c073f00c7e88",
  "6f31d84e-02bd-4233-85b0-1c9bf5218578",
  "c790e541-37aa-4869-a080-ff628c1f3e5a",
];

test("accepts a bounded run-automation command", () => {
  const command = GitHubCopilotAgentControllerCommandEnvelopeSchema.parse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "command",
    commandId: commandIds[0],
    ...scope,
    expiresAt: "2026-12-17T14:00:00.000Z",
    command: {
      type: "run_automation",
      eventId: "event-1",
      producerId: "workflow.work-items",
      automationId,
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      reason: "manual",
    },
  });

  test("accepts a bounded stop-monitoring command", () => {
    const command = GitHubCopilotAgentControllerCommandEnvelopeSchema.parse({
      protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
      messageType: "command",
      commandId: commandIds[1],
      ...scope,
      expiresAt: "2026-12-17T14:00:00.000Z",
      command: {
        type: "stop_monitoring",
        eventId: "event-1",
        producerId: "workflow.work-items",
        sceneId: "scene.work-items",
        fragmentId: "work-items",
        targetVersion: 21,
        runId: "run-1",
        executionSessionId: "execution-session-1",
      },
    });

    assert.equal(command.command.type, "stop_monitoring");
    assert.equal(command.command.executionSessionId, "execution-session-1");
  });

  assert.equal(command.command.type, "run_automation");
  assert.equal(command.command.automationId, automationId);
});

test("accepts a scoped automation execution status", () => {
  const status = GitHubCopilotAgentControllerRunStatusSchema.parse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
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
  });

  assert.equal(status.executionStatus, "completed");
  assert.equal(status.targetVersion, 21);
});

test("rejects arbitrary agent controller instructions and secrets", () => {
  const result = GitHubCopilotAgentControllerCommandEnvelopeSchema.safeParse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "command",
    commandId: commandIds[0],
    ...scope,
    expiresAt: "2026-12-17T14:00:00.000Z",
    credential: "plaintext-secret",
    command: {
      type: "run_automation",
      eventId: "event-1",
      producerId: "workflow.work-items",
      automationId,
      prompt: "Run an arbitrary tool.",
    },
  });

  assert.equal(result.success, false);
});

test("accepts correlated sanitized receipt variants", () => {
  const accepted = GitHubCopilotAgentControllerReceiptEnvelopeSchema.parse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "receipt",
    commandId: commandIds[0],
    ...scope,
    status: "accepted",
    runId: "run-1",
    executionSessionId: "session-1",
  });
  const rejected = GitHubCopilotAgentControllerReceiptEnvelopeSchema.parse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "receipt",
    commandId: commandIds[1],
    ...scope,
    status: "rejected",
    code: "stale_command",
  });
  const failed = GitHubCopilotAgentControllerReceiptEnvelopeSchema.parse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "receipt",
    commandId: commandIds[2],
    ...scope,
    status: "failed",
    code: "agent_controller_response_invalid",
  });

  assert.equal(accepted.status, "accepted");
  assert.equal(rejected.status, "rejected");
  assert.equal(failed.status, "failed");
});

test("rejects unsupported protocol versions and receipt codes", () => {
  const unsupportedVersion = GitHubCopilotAgentControllerCommandEnvelopeSchema.safeParse({
    protocolVersion: 2,
    messageType: "command",
    commandId: commandIds[0],
    ...scope,
    expiresAt: "2026-12-17T14:00:00.000Z",
    command: {
      type: "run_automation",
      eventId: "event-1",
      producerId: "workflow.work-items",
      automationId,
    },
  });
  const unsupportedCode = GitHubCopilotAgentControllerReceiptEnvelopeSchema.safeParse({
    protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
    messageType: "receipt",
    commandId: commandIds[0],
    ...scope,
    status: "failed",
    code: "raw_host_exception",
  });

  assert.equal(unsupportedVersion.success, false);
  assert.equal(unsupportedCode.success, false);
});
