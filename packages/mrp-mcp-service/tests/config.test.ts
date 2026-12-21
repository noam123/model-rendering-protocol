import assert from "node:assert/strict";
import test from "node:test";
import { loadProducerClientOptions, loadTransportOptions } from "../src/config-utils.js";

test("loads centrally configured relay settings", () => {
  assert.deepEqual(
    loadProducerClientOptions({
      MRP_RELAY_URL: "https://relay.example.test",
      MRP_API_KEY: "secret",
      MRP_CONNECTOR_TIMEOUT_MS: "5000",
      MRP_CONNECTOR_MAX_ATTEMPTS: "2",
    }),
    {
      relayUrl: "https://relay.example.test",
      apiKey: "secret",
      timeoutMs: 5000,
      maxAttempts: 2,
    },
  );
});

test("requires a relay URL", () => {
  assert.throws(() => loadProducerClientOptions({}), /MRP_RELAY_URL is required/);
});

test("loads separately secured HTTP MCP settings", () => {
  assert.deepEqual(
    loadTransportOptions({
      MRP_MCP_PORT: "8080",
      MRP_MCP_HOST: "0.0.0.0",
      MRP_MCP_API_KEYS: "first, second",
    }),
    {
      httpPort: 8080,
      httpHost: "0.0.0.0",
      apiKeys: ["first", "second"],
    },
  );
});

test("defaults MCP HTTP to loopback", () => {
  assert.deepEqual(loadTransportOptions({ MRP_MCP_PORT: "8080" }), {
    httpPort: 8080,
    httpHost: "127.0.0.1",
    apiKeys: [],
  });
});
