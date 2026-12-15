import { startMrpRelayServer } from "./server.js";
import { createMrpServerRuntime } from "./runtime.js";
import { createConfiguredRelayStateStore } from "./storage/config.js";
import { parseProducerApiKeys } from "./auth/auth-utils.js";

const port = Number.parseInt(process.env.MRP_RELAY_PORT ?? "47821", 10);
const host = process.env.MRP_RELAY_HOST ?? "127.0.0.1";
const apiKeys = (process.env.MRP_API_KEYS ?? "")
  .split(",")
  .map((key) => key.trim())
  .filter(Boolean);
const producerApiKeys = parseProducerApiKeys(process.env.MRP_PRODUCER_API_KEYS);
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
  producerApiKeys,
  adminApiKeys,
  runtime: createMrpServerRuntime({ stateStore: storage.store }),
});
const authenticationSummary = [
  `${apiKeys.length} consumer/compatibility key(s)`,
  `${Object.keys(producerApiKeys).length} scoped producer(s)`,
].join(", ");
const authStatus =
  apiKeys.length > 0 || Object.keys(producerApiKeys).length > 0
    ? ` (API key auth enabled: ${authenticationSummary})`
    : " (no auth — local dev only)";
console.log(`MRP relay listening at http://${relay.host}:${relay.port}${authStatus}; ` + `storage=${storage.mode}`);
