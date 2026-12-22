import assert from "node:assert/strict";
import test from "node:test";
import { AgentControllerCommandExecutor } from "../src/agent-controller/agent-controller-command-executor.js";
import { AutomationAdapter } from "../src/automation-adapter.js";
import { GitHubCopilotAutomationCommand } from "../src/automation-hosts/github-copilot/github-copilot-automation-command.js";
import { GitHubCopilotAutomationStrategy } from "../src/automation-hosts/github-copilot/github-copilot-automation-strategy.js";
import type { GitHubCopilotAgentControllerCommand } from "../src/types/github-copilot-agent-controller-types.js";

function createGitHubCopilotStrategy(
  onCommand: (command: GitHubCopilotAgentControllerCommand) => void = () => {},
  appId = "app-1",
  hostId = "copilot-primary",
): GitHubCopilotAutomationStrategy {
  const commandExecutor = new AgentControllerCommandExecutor(
    {
      async sendCommand(command) {
        onCommand(command);
        return {
          protocolVersion: 1,
          messageType: "receipt",
          commandId: "11111111-1111-4111-8111-111111111111",
          appId: "app-1",
          hostId: "copilot-primary",
          agentControllerSessionId: "22222222-2222-4222-8222-222222222222",
          status: "accepted",
          runId: "run-1",
          executionSessionId: "execution-session-1",
        };
      },
    },
    {
      run_automation: () => new GitHubCopilotAutomationCommand(),
    },
  );
  return new GitHubCopilotAutomationStrategy(appId, hostId, commandExecutor);
}

function runEvent() {
  return {
    messageType: "interaction_event" as const,
    eventId: "event-1",
    appId: "app-1",
    sceneId: "scene-1",
    fragmentId: "fragment-1",
    action: "mrp.automation.run",
    baseSequence: 4,
    payload: { reason: "manual" },
    timestamp: "2026-12-16T10:00:00.000Z",
  };
}

test("routes one saved automation run and deduplicates the event", async () => {
  const requests: Array<{ producerId: string; automationId: string }> = [];
  const adapter = new AutomationAdapter(
    [
      {
        appId: "app-1",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-123",
        allowedActions: ["mrp.automation.run"],
      },
    ],
    [
      createGitHubCopilotStrategy((command) => {
        assert.equal(command.type, "run_automation");
        if (command.type !== "run_automation") {
          return;
        }
        requests.push({
          producerId: command.producerId,
          automationId: command.automationId,
        });
      }),
    ],
  );
  const request = { event: runEvent(), producerId: "workflow.work-items" };

  const [first, duplicate] = await Promise.all([adapter.route(request), adapter.route(request)]);
  assert.deepEqual(first, duplicate);
  assert.equal(first.status, "accepted");
  assert.deepEqual(first.automationRun, {
    producerId: "workflow.work-items",
    runId: "run-1",
    executionSessionId: "execution-session-1",
    targetVersion: 0,
  });
  assert.deepEqual(requests, [
    {
      producerId: "workflow.work-items",
      automationId: "automation-123",
    },
  ]);

  const conflict = await adapter.route({
    event: { ...runEvent(), fragmentId: "other-fragment" },
    producerId: "workflow.work-items",
  });
  assert.equal(conflict.reasonCode, "action_conflict");
  assert.deepEqual(requests, [
    {
      producerId: "workflow.work-items",
      automationId: "automation-123",
    },
  ]);
});

test("rejects unbound producers and invalid payloads", async () => {
  const adapter = new AutomationAdapter([], []);
  const unbound = await adapter.route({ event: runEvent(), producerId: "workflow.work-items" });
  assert.equal(unbound.reasonCode, "automation_binding_unavailable");

  const configured = new AutomationAdapter(
    [
      {
        appId: "app-1",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-123",
        allowedActions: ["mrp.automation.run"],
      },
    ],
    [createGitHubCopilotStrategy()],
  );
  const invalid = await configured.route({
    event: { ...runEvent(), payload: { reason: "scheduled" } },
    producerId: "workflow.work-items",
  });
  assert.equal(invalid.reasonCode, "invalid_action_payload");
});

test("replaces one app's bindings without disturbing other app bindings", async () => {
  const adapter = new AutomationAdapter([], [createGitHubCopilotStrategy()]);
  adapter.setBindingsForApp("app-1", [
    {
      appId: "app-1",
      producerId: "workflow.work-items",
      hostId: "copilot-primary",
      automationId: "automation-123",
      allowedActions: ["mrp.automation.run"],
    },
  ]);

  const result = await adapter.route({
    event: { ...runEvent(), eventId: "event-reloaded" },
    producerId: "workflow.work-items",
  });

  assert.equal(result.status, "accepted");
});

test("isolates identical producer and host identifiers by app", async () => {
  const automationIds: string[] = [];
  const adapter = new AutomationAdapter(
    [
      {
        appId: "app-1",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-app-1",
        allowedActions: ["mrp.automation.run"],
      },
      {
        appId: "app-2",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-app-2",
        allowedActions: ["mrp.automation.run"],
      },
    ],
    [
      createGitHubCopilotStrategy((command) => {
        if (command.type === "run_automation") automationIds.push(command.automationId);
      }, "app-1"),
      createGitHubCopilotStrategy((command) => {
        if (command.type === "run_automation") automationIds.push(command.automationId);
      }, "app-2"),
    ],
  );

  const [appOneResult, appTwoResult] = await Promise.all([
    adapter.route({
      event: runEvent(),
      producerId: "workflow.work-items",
    }),
    adapter.route({
      event: { ...runEvent(), appId: "app-2" },
      producerId: "workflow.work-items",
    }),
  ]);

  assert.equal(appOneResult.status, "accepted");
  assert.equal(appTwoResult.status, "accepted");
  assert.deepEqual(automationIds.sort(), ["automation-app-1", "automation-app-2"]);
});

test("routes multiple GitHub Copilot host instances within one app", async () => {
  const hostIds: string[] = [];
  const adapter = new AutomationAdapter(
    [
      {
        appId: "app-1",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "automation-primary",
        allowedActions: ["mrp.automation.run"],
      },
      {
        appId: "app-1",
        producerId: "workflow.pull-requests",
        hostId: "copilot-secondary",
        automationId: "automation-secondary",
        allowedActions: ["mrp.automation.run"],
      },
    ],
    [
      createGitHubCopilotStrategy(() => hostIds.push("copilot-primary")),
      createGitHubCopilotStrategy(() => hostIds.push("copilot-secondary"), "app-1", "copilot-secondary"),
    ],
  );

  const result = await adapter.route({
    event: { ...runEvent(), eventId: "event-secondary" },
    producerId: "workflow.pull-requests",
  });

  assert.equal(result.status, "accepted");
  assert.deepEqual(hostIds, ["copilot-secondary"]);
});

test("rejects duplicate app-scoped bindings and strategies", () => {
  const binding = {
    appId: "app-1",
    producerId: "workflow.work-items",
    hostId: "copilot-primary",
    automationId: "automation-123",
    allowedActions: ["mrp.automation.run"],
  };
  assert.throws(
    () => new AutomationAdapter([binding, binding], []),
    /duplicate automation binding for app 'app-1' and producer 'workflow\.work-items'/,
  );

  const strategy = createGitHubCopilotStrategy();
  assert.throws(
    () => new AutomationAdapter([], [strategy, strategy]),
    /duplicate automation strategy for app 'app-1' and host 'copilot-primary'/,
  );
});
