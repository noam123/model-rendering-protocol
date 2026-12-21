import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AppProfileManager } from "@mrp/app-manager";
import { createMrpAppManagerMcpService } from "../src/server.js";

test("advertises and executes only local app profile tools", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mrp-app-manager-mcp-"));
  const server = createMrpAppManagerMcpService({
    appManager: new AppProfileManager({ mrpHome: directory }),
  });
  const client = new Client({ name: "app-manager-test", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const catalog = await client.listTools();
    assert.deepEqual(
      catalog.tools.map((tool) => tool.name),
      [
        "mrp_list_apps",
        "mrp_get_app",
        "mrp_create_app",
        "mrp_update_app",
        "mrp_upsert_automation_host",
        "mrp_upsert_automation_binding",
      ],
    );

    const emptyList = await client.callTool({
      name: "mrp_list_apps",
      arguments: {},
    });
    assert.deepEqual(emptyList.structuredContent, { apps: [] });

    const created = await client.callTool({
      name: "mrp_create_app",
      arguments: {
        displayName: "Developer Cockpit",
        relayUrl: "https://relay.example.test",
        sceneId: "scene.developer",
      },
    });
    assert.equal(created.isError, undefined);
    assert.equal((created.structuredContent as { app: { appId: string } }).app.appId, "developer-cockpit");

    const updated = await client.callTool({
      name: "mrp_update_app",
      arguments: {
        appId: "developer-cockpit",
        initialSize: "large",
      },
    });
    assert.equal(
      (updated.structuredContent as { app: { window: { initialSize: string } } }).app.window.initialSize,
      "large",
    );

    const hostUpdated = await client.callTool({
      name: "mrp_upsert_automation_host",
      arguments: {
        appId: "developer-cockpit",
        host: {
          hostId: "copilot-primary",
          type: "github-copilot-app",
          agentController: {
            agentControllerSessionId: "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
            extensionId: "mrp-github-copilot-agent-controller",
            credentialRef: "os-credential://mrp/developer-cockpit/copilot-primary",
          },
        },
      },
    });
    assert.equal(hostUpdated.isError, undefined);
    assert.equal(
      (
        hostUpdated.structuredContent as {
          app: { automation: { hosts: Array<{ hostId: string }> } };
        }
      ).app.automation.hosts[0]?.hostId,
      "copilot-primary",
    );

    const bindingUpdated = await client.callTool({
      name: "mrp_upsert_automation_binding",
      arguments: {
        appId: "developer-cockpit",
        binding: {
          producerId: "workflow.work-items",
          hostId: "copilot-primary",
          automationId: "work-items",
          allowedActions: ["mrp.automation.run"],
        },
      },
    });
    assert.equal(bindingUpdated.isError, undefined);
    assert.equal(
      (
        bindingUpdated.structuredContent as {
          app: { automation: { bindings: Array<{ automationId: string }> } };
        }
      ).app.automation.bindings[0]?.automationId,
      "work-items",
    );

    const missingHost = await client.callTool({
      name: "mrp_upsert_automation_binding",
      arguments: {
        appId: "developer-cockpit",
        binding: {
          producerId: "workflow.missing",
          hostId: "missing-host",
          automationId: "missing",
          allowedActions: ["mrp.automation.run"],
        },
      },
    });
    assert.equal(missingHost.isError, true);
    const missingHostContent = missingHost.content as Array<{ type: "text"; text: string }>;
    assert.match(missingHostContent[0]?.text ?? "", /automation_host_not_configured/);

    const retrieved = await client.callTool({
      name: "mrp_get_app",
      arguments: { appId: "developer-cockpit" },
    });
    assert.equal(
      (retrieved.structuredContent as { app: { scenes: { primarySceneId: string } } }).app.scenes.primarySceneId,
      "scene.developer",
    );

    const listed = await client.callTool({
      name: "mrp_list_apps",
      arguments: {},
    });
    assert.equal((listed.structuredContent as { apps: unknown[] }).apps.length, 1);
  } finally {
    await client.close();
    await server.close();
    await rm(directory, { recursive: true, force: true });
  }
});
