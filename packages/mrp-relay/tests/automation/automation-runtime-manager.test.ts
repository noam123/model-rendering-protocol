import {
  AutomationAdapter,
  createAuthenticationProof,
  GitHubCopilotAgentControllerAuthChallengeSchema,
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
} from "@mrp/automation-adapter";
import { AppProfileManager } from "@mrp/app-manager";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import WebSocket from "ws";
import { AutomationRuntimeManager } from "../../src/automation/automation-runtime-manager.js";
import type { AutomationControllerServer } from "../../src/types/automation-runtime-types.js";

const pairingSecret = "A".repeat(43);

test("loads a temporary app profile and routes Play through its controller runtime", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-automation-runtime-"));
  const appProfileManager = new AppProfileManager({ mrpHome });
  await configureApp(appProfileManager, "work", ["copilot-primary"]);
  const manager = new AutomationRuntimeManager({
    appProfileManager,
    async resolveCredential(credentialRef) {
      assert.equal(credentialRef, "os-credential://mrp/work/copilot-primary");
      return pairingSecret;
    },
  });

  try {
    const runtime = await manager.start();
    assert.deepEqual(runtime.bindings, [
      {
        appId: "work",
        producerId: "workflow.work-items",
        hostId: "copilot-primary",
        automationId: "work-items",
        allowedActions: ["mrp.automation.run"],
      },
    ]);
    assert.equal(runtime.hosts[0]?.health, "listening");
    assert.deepEqual(runtime.failures, []);

    const socket = new WebSocket(runtime.hosts[0]?.adapterEndpoint ?? "");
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
      await nextJsonMessage(socket);

      const adapter = new AutomationAdapter(runtime.bindings, runtime.strategies);
      const commandMessage = nextJsonMessage(socket);
      const resultPromise = adapter.route({
        event: {
          messageType: "interaction_event",
          eventId: "event-1",
          appId: "work",
          sceneId: "scene.work",
          fragmentId: "work-items",
          action: "mrp.automation.run",
          baseSequence: 1,
          payload: { reason: "manual" },
          timestamp: "2026-12-21T07:00:00.000Z",
        },
        producerId: "workflow.work-items",
      });
      const command = GitHubCopilotAgentControllerCommandEnvelopeSchema.parse(await commandMessage);
      assert.equal(command.command.type, "run_automation");
      if (command.command.type !== "run_automation") {
        assert.fail("Expected a run_automation command.");
      }
      assert.equal(command.command.automationId, "work-items");

      socket.send(
        JSON.stringify({
          protocolVersion: 1,
          messageType: "receipt",
          commandId: command.commandId,
          appId: "work",
          hostId: "copilot-primary",
          agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
          status: "accepted",
          runId: "run-1",
        }),
      );
      const result = await resultPromise;
      assert.equal(result.status, "accepted");
      assert.match(result.detail ?? "", /run-1/);
    } finally {
      socket.terminate();
    }
  } finally {
    await manager.stop();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("isolates one app startup failure and rolls back its already-started hosts", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-automation-runtime-"));
  const appProfileManager = new AppProfileManager({ mrpHome });
  await configureApp(appProfileManager, "work", ["copilot-primary", "copilot-secondary"]);
  const stoppedHosts: string[] = [];
  let createdServers = 0;
  const manager = new AutomationRuntimeManager({
    appProfileManager,
    async resolveCredential() {
      return pairingSecret;
    },
    createControllerServer(options): AutomationControllerServer {
      createdServers += 1;
      if (createdServers === 2) {
        throw new Error("simulated host startup failure");
      }
      return {
        async start() {
          return { endpoint: "ws://127.0.0.1:49152/agent-controller" };
        },
        async stop() {
          stoppedHosts.push(options.scope.hostId);
        },
        getHealth() {
          return { status: "listening" };
        },
        async sendCommand() {
          throw new Error("not used");
        },
      };
    },
  });

  try {
    const runtime = await manager.start();
    assert.deepEqual(runtime.bindings, []);
    assert.deepEqual(runtime.hosts, []);
    assert.deepEqual(runtime.failures, [
      {
        appId: "work",
        code: "start_failed",
        detail: "The automation runtime for app 'work' could not start.",
      },
    ]);
    assert.deepEqual(stoppedHosts, ["copilot-primary"]);
  } finally {
    await manager.stop();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("rejects an invalid pairing secret before opening a controller server", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-automation-runtime-"));
  const appProfileManager = new AppProfileManager({ mrpHome });
  await configureApp(appProfileManager, "work", ["copilot-primary"]);
  let serverCreated = false;
  const manager = new AutomationRuntimeManager({
    appProfileManager,
    async resolveCredential() {
      return "plaintext-secret";
    },
    createControllerServer() {
      serverCreated = true;
      throw new Error("must not be called");
    },
  });

  try {
    const runtime = await manager.start();
    assert.deepEqual(runtime.bindings, []);
    assert.deepEqual(runtime.hosts, []);
    assert.deepEqual(runtime.failures, [
      {
        appId: "work",
        code: "invalid_pairing_secret",
        detail: "The pairing credential for automation host 'copilot-primary' is invalid.",
      },
    ]);
    assert.equal(serverCreated, false);
  } finally {
    await manager.stop();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("loads automation runtimes from multiple app profiles", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-automation-runtime-"));
  const appProfileManager = new AppProfileManager({ mrpHome });
  await configureApp(appProfileManager, "alpha", ["copilot-primary"]);
  await configureApp(appProfileManager, "beta", ["copilot-secondary"]);
  const manager = new AutomationRuntimeManager({
    appProfileManager,
    async resolveCredential() {
      return pairingSecret;
    },
  });

  try {
    const runtime = await manager.start();
    assert.deepEqual(
      runtime.bindings.map((binding) => binding.appId),
      ["alpha", "beta"],
    );
    assert.deepEqual(
      runtime.hosts.map((host) => host.appId),
      ["alpha", "beta"],
    );
    assert.deepEqual(runtime.failures, []);
  } finally {
    await manager.stop();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

test("composes stable app-and-host controller routes on the relay origin", async () => {
  const mrpHome = await mkdtemp(path.join(os.tmpdir(), "mrp-automation-runtime-"));
  const appProfileManager = new AppProfileManager({ mrpHome });
  await configureApp(appProfileManager, "work", ["copilot-primary"]);
  const manager = new AutomationRuntimeManager({
    appProfileManager,
    async resolveCredential() {
      return pairingSecret;
    },
  });

  try {
    const runtime = await manager.start({
      controllerEndpointBaseUrl: "ws://127.0.0.1:47821",
    });
    assert.equal(
      runtime.hosts[0]?.adapterEndpoint,
      "ws://127.0.0.1:47821/v1/apps/work/automation-hosts/copilot-primary/agent-controller",
    );
    assert.deepEqual(
      runtime.controllerRoutes.map(({ appId, hostId, displayName }) => ({ appId, hostId, displayName })),
      [{ appId: "work", hostId: "copilot-primary", displayName: "GHCP Controller" }],
    );
  } finally {
    await manager.stop();
    await rm(mrpHome, { recursive: true, force: true });
  }
});

async function configureApp(appProfileManager: AppProfileManager, appId: string, hostIds: string[]): Promise<void> {
  await appProfileManager.createAppProfile({ appId, displayName: "Work" });
  for (const [index, hostId] of hostIds.entries()) {
    await appProfileManager.upsertAutomationHost({
      appId,
      host: {
        hostId,
        type: "github-copilot-app",
        agentController: {
          agentControllerSessionId:
            index === 0 ? "875f7e6d-5efa-4a3f-8dcc-03af0a81518d" : "50cb329e-20b0-4dcb-b9df-3fce56bf5e63",
          extensionId: "mrp-github-copilot-agent-controller",
          credentialRef: `os-credential://mrp/${appId}/${hostId}`,
        },
      },
    });
  }
  await appProfileManager.upsertAutomationBinding({
    appId,
    binding: {
      producerId: "workflow.work-items",
      hostId: hostIds[0] ?? "copilot-primary",
      automationId: "work-items",
      allowedActions: ["mrp.automation.run"],
    },
  });
}

function nextJsonMessage(socket: WebSocket): Promise<unknown> {
  return new Promise((resolve, reject) => {
    socket.once("message", (data) => resolve(JSON.parse(data.toString())));
    socket.once("error", reject);
  });
}
