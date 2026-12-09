import { startMrpRelayServer } from "./server.js";
import { createMrpServerRuntime } from "./runtime.js";
import { createConfiguredRelayStateStore } from "./storage/config.js";

const port = Number.parseInt(process.env.MRP_RELAY_PORT ?? "47821", 10);
const host = process.env.MRP_RELAY_HOST ?? "127.0.0.1";
const apiKeys = (process.env.MRP_API_KEYS ?? "")
  .split(",")
  .map((key) => key.trim())
  .filter(Boolean);
const adminApiKeys = (process.env.MRP_ADMIN_API_KEYS ?? "")
  .split(",")
  .map((key) => key.trim())
  .filter(Boolean);

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error(`invalid MRP_RELAY_PORT '${process.env.MRP_RELAY_PORT ?? ""}'`);
}

const storage = createConfiguredRelayStateStore();
const relay = await startMrpRelayServer({
  host,
  port,
  apiKeys,
  adminApiKeys,
  runtime: createMrpServerRuntime({ stateStore: storage.store }),
});
const authStatus =
  apiKeys.length > 0 ? ` (API key auth enabled, ${apiKeys.length} key(s))` : " (no auth — local dev only)";
console.log(`MRP relay listening at http://${relay.host}:${relay.port}${authStatus}; ` + `storage=${storage.mode}`);
