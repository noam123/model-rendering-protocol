import assert from "node:assert/strict";
import test from "node:test";
import { GitHubCopilotAgentControllerCommandHandler } from "../src/github-copilot-agent-controller-command-handler.mjs";

const automationId = "d5440903-ee5c-4554-ac57-c075bec0cdff";
const command = {
  type: "run_automation",
  producerId: "workflow.work-items",
  automationId,
  eventId: "event-1",
  sceneId: "scene.work-items",
  fragmentId: "work-items",
  targetVersion: 21,
  reason: "manual",
};

test("runs one trusted saved automation and returns bounded launch identifiers", async () => {
  const prompts = [];
  let handler;
  handler = new GitHubCopilotAgentControllerCommandHandler({
    monitorDurationMs: 0,
    session: {
      async sendAndWait(request) {
        prompts.push(request.prompt);
        assert.deepEqual(
          handler.authorizeToolUse({
            toolName: "run_workflow",
            toolArgs: { workflow_id: automationId },
          }),
          { permissionDecision: "allow" },
        );
        handler.recordToolSuccess({ toolName: "run_workflow" });
        return {
          data: {
            content: JSON.stringify({
              runId: "run-1",
              executionSessionId: "execution-session-1",
            }),
          },
        };
      },
    },
  });

  assert.deepEqual(await handler.execute(command), {
    status: "accepted",
    runId: "run-1",
    executionSessionId: "execution-session-1",
  });
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], new RegExp(automationId));
  assert.match(prompts[0], /run_workflow/);
  assert.doesNotMatch(prompts[0], /workflow\\.work-items|event-1/);
  assert.equal(handler.authorizeToolUse({ toolName: "bash", toolArgs: {} }), undefined);
});

test("returns sanitized failures for invalid responses and host errors", async () => {
  let invalidResponseHandler;
  invalidResponseHandler = new GitHubCopilotAgentControllerCommandHandler({
    monitorDurationMs: 0,
    session: {
      async sendAndWait() {
        invalidResponseHandler.authorizeToolUse({
          toolName: "run_workflow",
          toolArgs: { workflow_id: automationId },
        });
        invalidResponseHandler.recordToolSuccess({ toolName: "run_workflow" });
        return { data: { content: "not-json" } };
      },
    },
  });
  assert.deepEqual(await invalidResponseHandler.execute(command), {
    status: "failed",
    code: "agent_controller_response_invalid",
    detail: "The agent controller returned an invalid automation launch response.",
  });

  const hostFailureHandler = new GitHubCopilotAgentControllerCommandHandler({
    monitorDurationMs: 0,
    session: {
      async sendAndWait() {
        throw new Error("raw host failure");
      },
    },
  });
  const result = await hostFailureHandler.execute(command);
  assert.deepEqual(result, {
    status: "failed",
    code: "automation_host_error",
    detail: "The automation host could not launch the saved automation.",
  });
  assert.doesNotMatch(JSON.stringify(result), /raw host failure/);
});

test("denies mismatched workflow and unrelated tool invocations", async () => {
  for (const toolRequest of [
    {
      toolName: "run_workflow",
      toolArgs: { workflow_id: "50cb329e-20b0-4dcb-b9df-3fce56bf5e63" },
    },
    {
      toolName: "bash",
      toolArgs: { command: "echo unsafe" },
    },
  ]) {
    let handler;
    handler = new GitHubCopilotAgentControllerCommandHandler({
      monitorDurationMs: 0,
      session: {
        async sendAndWait() {
          const decision = handler.authorizeToolUse(toolRequest);
          assert.equal(decision.permissionDecision, "deny");
          return {
            data: {
              content: JSON.stringify({
                runId: "fabricated-run",
                executionSessionId: "fabricated-session",
              }),
            },
          };
        },
      },
    });

    assert.deepEqual(await handler.execute(command), {
      status: "failed",
      code: "automation_host_error",
      detail: "The automation host did not complete the authorized workflow launch.",
    });
  }
});

test("publishes running and a bounded publication timeout without inspection turns", async () => {
  const statuses = [];
  let handler;
  let turn = 0;
  const timedOut = new Promise((resolve) => {
    handler = new GitHubCopilotAgentControllerCommandHandler({
      monitorDurationMs: 100,
      sleep: async () => {},
      session: {
        async sendAndWait() {
          turn += 1;
          handler.authorizeToolUse({
            toolName: "run_workflow",
            toolArgs: { workflow_id: automationId },
          });
          handler.recordToolSuccess({ toolName: "run_workflow" });
          return {
            data: {
              content: JSON.stringify({
                runId: "run-1",
                executionSessionId: "execution-session-1",
              }),
            },
          };
        },
      },
    });
    handler.setRunStatusPublisher((status) => {
      statuses.push(status);
      if (status.executionStatus === "timed_out") {
        resolve();
      }
    });
  });

  assert.equal((await handler.execute(command)).status, "accepted");
  await timedOut;
  assert.deepEqual(
    statuses.map((status) => status.executionStatus),
    ["running", "timed_out"],
  );
  assert.equal(statuses[1].fragmentId, "work-items");
  assert.equal(statuses[1].targetVersion, 21);
  assert.equal(turn, 1);
});

test("publication stops the bounded timeout without another controller turn", async () => {
  const statuses = [];
  let releaseSleep;
  let turn = 0;
  let handler;
  handler = new GitHubCopilotAgentControllerCommandHandler({
    monitorDurationMs: 1_000_000,
    sleep: () => new Promise((resolve) => {
      releaseSleep = resolve;
    }),
    session: {
      async sendAndWait() {
        turn += 1;
        handler.authorizeToolUse({
          toolName: "run_workflow",
          toolArgs: { workflow_id: automationId },
        });
        handler.recordToolSuccess({ toolName: "run_workflow" });
        return {
          data: {
            content: JSON.stringify({
              runId: "run-1",
              executionSessionId: "execution-session-1",
            }),
          },
        };
      },
    },
  });
  handler.setRunStatusPublisher((status) => statuses.push(status.executionStatus));

  await handler.execute(command);
  assert.equal(
    (await handler.execute({
      type: "stop_monitoring",
      eventId: "event-1",
      producerId: "workflow.work-items",
      sceneId: "scene.work-items",
      fragmentId: "work-items",
      targetVersion: 21,
      runId: "run-1",
      executionSessionId: "execution-session-1",
    })).status,
    "accepted",
  );
  releaseSleep();
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(statuses, ["running"]);
  assert.equal(turn, 1);
});
