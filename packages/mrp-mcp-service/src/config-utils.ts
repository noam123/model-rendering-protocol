import type { MrpProducerClientOptions } from "@mrp/producer-sdk";
import type { MrpServiceEnvironment, MrpServiceTransportOptions } from "./types/config-types.js";

function optionalPositiveInteger(value: string | undefined, name: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

/** Resolves producer transport settings without exposing them to workflow prompts. */
export function loadProducerClientOptions(environment: MrpServiceEnvironment): MrpProducerClientOptions {
  const relayUrl = environment.MRP_RELAY_URL?.trim();
  if (!relayUrl) {
    throw new Error("MRP_RELAY_URL is required");
  }
  const timeoutMs = optionalPositiveInteger(environment.MRP_CONNECTOR_TIMEOUT_MS, "MRP_CONNECTOR_TIMEOUT_MS");
  const maxAttempts = optionalPositiveInteger(environment.MRP_CONNECTOR_MAX_ATTEMPTS, "MRP_CONNECTOR_MAX_ATTEMPTS");
  return {
    relayUrl,
    ...(environment.MRP_API_KEY ? { apiKey: environment.MRP_API_KEY } : {}),
    ...(timeoutMs ? { timeoutMs } : {}),
    ...(maxAttempts ? { maxAttempts } : {}),
  };
}

/** Resolves transport mode: stdio (default) or HTTP when MRP_MCP_PORT is set. */
export function loadTransportOptions(environment: MrpServiceEnvironment): MrpServiceTransportOptions {
  const httpPort = optionalPositiveInteger(environment.MRP_MCP_PORT, "MRP_MCP_PORT");
  const httpHost = environment.MRP_MCP_HOST?.trim() || "127.0.0.1";
  const apiKeys =
    environment.MRP_MCP_API_KEYS?.split(",")
      .map((key) => key.trim())
      .filter((key) => key.length > 0) ?? [];
  return { httpPort, httpHost, apiKeys };
}
