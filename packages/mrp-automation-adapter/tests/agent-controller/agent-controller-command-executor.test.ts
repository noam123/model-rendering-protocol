import assert from "node:assert/strict";
import test from "node:test";
import { AgentControllerCommandExecutor } from "../../src/agent-controller/agent-controller-command-executor.js";
import { GitHubCopilotAutomationCommand } from "../../src/automation-hosts/github-copilot/github-copilot-automation-command.js";

test("creates a fresh registered command for every execution", async () => {
  let commandInstances = 0;
  const sentEventIds: string[] = [];
  const executor = new AgentControllerCommandExecutor(
    {
      async sendCommand(command) {
        sentEventIds.push(command.eventId);
        return {
          protocolVersion: 1,
          messageType: "receipt",
          commandId: "11111111-1111-4111-8111-111111111111",
          appId: "dev-cockpit",
          hostId: "copilot-primary",
          agentControllerSessionId: "22222222-2222-4222-8222-222222222222",
          status: "accepted",
          runId: `run-${sentEventIds.length}`,
        };
      },
    },
    {
      run_automation: () => {
        commandInstances += 1;
        return new GitHubCopilotAutomationCommand();
      },
    },
  );

  const first = await executor.execute("run_automation", {
    producerId: "workflow.work-items",
    automationId: "automation-123",
    eventId: "event-1",
    sceneId: "scene.work-items",
    fragmentId: "work-items",
    targetVersion: 21,
  });
  const second = await executor.execute("run_automation", {
    producerId: "workflow.work-items",
    automationId: "automation-123",
    eventId: "event-2",
    sceneId: "scene.work-items",
    fragmentId: "work-items",
    targetVersion: 21,
  });

  assert.equal(commandInstances, 2);
  assert.deepEqual(sentEventIds, ["event-1", "event-2"]);
  assert.deepEqual(first, { runId: "run-1" });
  assert.deepEqual(second, { runId: "run-2" });
});
