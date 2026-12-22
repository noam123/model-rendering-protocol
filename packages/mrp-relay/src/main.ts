import { PublicationOutbox } from "@mrp/producer-sdk";
import { AutomationRuntimeManager } from "./automation/automation-runtime-manager.js";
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
const publicationOutbox = new PublicationOutbox({
  ...(process.env.MRP_HOME ? { mrpHome: process.env.MRP_HOME } : {}),
});
const automationRuntimeManager = new AutomationRuntimeManager({
  ...(process.env.MRP_HOME ? { mrpHome: process.env.MRP_HOME } : {}),
});
const controllerHost = resolveControllerEndpointHost(host);
const automationRuntime = await automationRuntimeManager.start({
  controllerEndpointBaseUrl: `ws://${controllerHost}:${port}`,
});
let relay;
try {
  relay = await startMrpRelayServer({
    host,
    port,
    apiKeys,
    producerApiKeys,
    adminApiKeys,
    automationControllerRoutes: automationRuntime.controllerRoutes,
    runtime: createMrpServerRuntime({
      stateStore: storage.store,
      publicationOutbox,
      automationBindings: automationRuntime.bindings,
      automationStrategies: automationRuntime.strategies,
      automationBindingLoader: (appId) => automationRuntimeManager.loadBindings(appId),
    }),
  });
} catch (error) {
  await automationRuntimeManager.stop();
  throw error;
}
const authenticationSummary = [
  `${apiKeys.length} consumer/compatibility key(s)`,
  `${Object.keys(producerApiKeys).length} scoped producer(s)`,
].join(", ");
const authStatus =
  apiKeys.length > 0 || Object.keys(producerApiKeys).length > 0
    ? ` (API key auth enabled: ${authenticationSummary})`
    : " (no auth — local dev only)";
console.log(`MRP relay listening at http://${relay.host}:${relay.port}${authStatus}; ` + `storage=${storage.mode}`);
for (const configuredHost of automationRuntime.hosts) {
  console.log(
    `MRP automation host ready: appId=${configuredHost.appId}; hostId=${configuredHost.hostId}; ` +
      `health=${configuredHost.health}; endpoint=${configuredHost.adapterEndpoint}; ` +
      `agentControllerSessionId=${configuredHost.agentControllerSessionId}; ` +
      `extensionId=${configuredHost.extensionId}; credentialRef=${configuredHost.credentialRef}`,
  );
}
for (const failure of automationRuntime.failures) {
  console.error(`MRP automation host skipped: appId=${failure.appId}; code=${failure.code}; detail=${failure.detail}`);
}

let shuttingDown = false;
const shutdown = async (): Promise<void> => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  try {
    await relay.close();
  } finally {
    await automationRuntimeManager.stop();
  }
};

const handleShutdownSignal = (): void => {
  void shutdown().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "MRP relay shutdown failed.");
    process.exitCode = 1;
  });
};

process.once("SIGINT", handleShutdownSignal);
process.once("SIGTERM", handleShutdownSignal);

function resolveControllerEndpointHost(relayHost: string): string {
  if (relayHost === "127.0.0.1" || relayHost === "0.0.0.0" || relayHost === "localhost") {
    return "127.0.0.1";
  }
  if (relayHost === "::1" || relayHost === "::") {
    return "[::1]";
  }
  throw new Error("MRP automation controllers require a loopback or wildcard relay host.");
}
