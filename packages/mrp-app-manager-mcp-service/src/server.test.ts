import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AppProfileManager } from "@mrp/app-manager";
import { createMrpAppManagerMcpService } from "./server.js";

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
      ["mrp_list_apps", "mrp_get_app", "mrp_create_app", "mrp_update_app"],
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
