import type { ElectronMrpConsumerConnectionOptions } from "../types/mrp-consumer-application-types.js";
import type { ReloadAutomationConfigurationResult } from "../types/mrp-consumer-types.js";

/** Reloads validated automation bindings for the connected app without running an automation. */
export async function requestAutomationConfigurationReload(
  connection: ElectronMrpConsumerConnectionOptions | undefined,
  producerId: string,
  fetchImplementation: typeof fetch = globalThis.fetch,
): Promise<ReloadAutomationConfigurationResult> {
  if (!connection || typeof producerId !== "string" || producerId.length === 0 || producerId.length > 256) {
    return { status: "rejected", detail: "Automation configuration reload is not configured for this consumer." };
  }

  const url = new URL(
    `/v1/apps/${encodeURIComponent(connection.appId)}/automation-bindings/reload`,
    connection.relayUrl,
  );
  url.searchParams.set("producerId", producerId);
  try {
    const response = await fetchImplementation(url, {
      method: "POST",
      ...(connection.apiKey ? { headers: { authorization: `Bearer ${connection.apiKey}` } } : {}),
    });
    if (response.ok) {
      const payload = (await response.json()) as { bindingCount?: unknown; bindingConfigured?: unknown };
      return {
        status: "accepted",
        ...(typeof payload.bindingCount === "number" ? { bindingCount: payload.bindingCount } : {}),
        ...(typeof payload.bindingConfigured === "boolean" ? { bindingConfigured: payload.bindingConfigured } : {}),
      };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        status: "rejected",
        detail: "The relay denied automation configuration reload. Check the app's relay API key.",
      };
    }
    return {
      status: "rejected",
      detail: `The relay rejected automation configuration reload (HTTP ${response.status}).`,
    };
  } catch (error) {
    console.error("MRP automation configuration reload failed.", error);
    return {
      status: "rejected",
      detail: "The relay is unavailable. Automation configuration was not reloaded.",
    };
  }
}
