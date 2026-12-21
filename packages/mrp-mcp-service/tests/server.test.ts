import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { MrpProducerClient, type UpsertSceneFragmentInput } from "@mrp/producer-sdk";
import { createMrpMcpService, startMrpMcpHttpService } from "../src/server.js";

const input: UpsertSceneFragmentInput = {
  scene: {
    appId: "dev-cockpit",
    sceneId: "scene.automations",
    label: "Automations",
    layout: { type: "grid", columns: 2 },
  },
  fragment: {
    fragmentId: "work-items",
    producerId: "workflow.work-items",
    label: "Work items",
    elements: [
      {
        id: "work-items.summary",
        type: "text",
        content: "Three active work items",
      },
    ],
  },
};

test("advertises and executes the fragment tool through native MCP", async () => {
  const producerClient = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    fetch: async () =>
      Response.json({
        result: {
          appId: "dev-cockpit",
          sceneId: "scene.automations",
          fragmentId: "work-items",
          sequence: 11,
          delivered: 1,
        },
      }),
  });

  const server = createMrpMcpService({ client: producerClient });
  const client = new Client({ name: "service-test", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const catalog = await client.listTools();
    assert.deepEqual(
      catalog.tools.map((tool) => tool.name),
      ["mrp_upsert_scene_fragment"],
    );
    assert.ok(catalog.tools[0]?.inputSchema.properties?.scene);
    assert.ok(catalog.tools[0]?.inputSchema.properties?.fragment);

    const result = await client.callTool({
      name: "mrp_upsert_scene_fragment",
      arguments: { ...input },
    });

    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, {
      appId: "dev-cockpit",
      sceneId: "scene.automations",
      fragmentId: "work-items",
      sequence: 11,
      delivered: 1,
    });
  } finally {
    await client.close();
    await server.close();
  }
});

test("isolates concurrent stateless HTTP MCP clients", async () => {
  let publications = 0;
  const producerClient = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
    maxAttempts: 1,
    fetch: async () => {
      publications += 1;
      return Response.json({
        result: {
          appId: "dev-cockpit",
          sceneId: "scene.automations",
          fragmentId: "work-items",
          sequence: publications,
          delivered: 1,
        },
      });
    },
  });
  const service = await startMrpMcpHttpService(
    { client: producerClient },
    { port: 0, host: "127.0.0.1", apiKeys: ["mcp-secret"] },
  );
  const unauthorizedResponse = await fetch(`http://127.0.0.1:${service.port}/mcp`, {
    method: "POST",
  });
  assert.equal(unauthorizedResponse.status, 401);
  const clients = [1, 2].map((index) => {
    const client = new Client({ name: `http-client-${index}`, version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${service.port}/mcp`), {
      requestInit: {
        headers: { authorization: `Bearer ${"mcp-secret"}` },
      },
    });
    return { client, transport };
  });

  try {
    await Promise.all(clients.map(({ client, transport }) => client.connect(transport as unknown as Transport)));
    const catalogs = await Promise.all(clients.map(({ client }) => client.listTools()));
    assert.ok(catalogs.every(({ tools }) => tools.length === 1 && tools[0]?.name === "mrp_upsert_scene_fragment"));

    const results = await Promise.all(
      clients.map(({ client }) =>
        client.callTool({
          name: "mrp_upsert_scene_fragment",
          arguments: { ...input },
        }),
      ),
    );
    assert.ok(results.every((result) => result.isError === undefined));
    assert.equal(publications, 2);
  } finally {
    await Promise.all(clients.map(({ client }) => client.close()));
    await service.close();
  }
});

test("refuses unauthenticated non-loopback HTTP binding", async () => {
  const producerClient = new MrpProducerClient({
    relayUrl: "https://relay.example.test",
  });

  await assert.rejects(
    () => startMrpMcpHttpService({ client: producerClient }, { port: 0, host: "0.0.0.0" }),
    /MRP_MCP_API_KEYS is required/,
  );
});
