import type { ElectronMrpConsumerConnectionOptions } from "../types/mrp-consumer-application-types.js";
import type { RefreshSceneFragmentRequest, RefreshSceneFragmentResult } from "../types/mrp-consumer-types.js";

function isValidRefreshRequest(
  connection: ElectronMrpConsumerConnectionOptions,
  request: RefreshSceneFragmentRequest,
): boolean {
  return (
    Boolean(request) &&
    request.appId === connection.appId &&
    connection.sceneIds.includes(request.sceneId) &&
    request.fragmentId.length > 0
  );
}

/** Publishes one fragment's latest durable pending payload through the relay. */
export async function requestFragmentRefresh(
  connection: ElectronMrpConsumerConnectionOptions | undefined,
  request: RefreshSceneFragmentRequest,
  fetchImplementation: typeof fetch = globalThis.fetch,
): Promise<RefreshSceneFragmentResult> {
  if (!connection || !isValidRefreshRequest(connection, request)) {
    return { status: "rejected", detail: "The fragment refresh request is invalid." };
  }

  const url = new URL(
    `/v1/apps/${encodeURIComponent(request.appId)}` +
      `/scenes/${encodeURIComponent(request.sceneId)}` +
      `/fragments/${encodeURIComponent(request.fragmentId)}/refresh`,
    connection.relayUrl,
  );
  try {
    const response = await fetchImplementation(url, {
      method: "POST",
      ...(connection.apiKey ? { headers: { authorization: `Bearer ${connection.apiKey}` } } : {}),
    });
    if (response.ok) {
      return { status: "accepted" };
    }
    const payload: unknown = await response.json().catch(() => undefined);
    if (
      response.status === 404 &&
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      payload.error === "pending_publication_not_found"
    ) {
      return { status: "rejected", errorCode: "pending_publication_not_found" };
    }
    console.warn("MRP fragment refresh rejected by relay.", { status: response.status });
    if (
      response.status === 404 &&
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      payload.error === "not_found"
    ) {
      return {
        status: "rejected",
        detail:
          "The relay does not expose fragment refresh at this address. Restart the updated relay, or check the relay URL.",
      };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        status: "rejected",
        detail: "The relay denied fragment refresh. Check the app's relay API key and permissions.",
      };
    }
    return {
      status: "rejected",
      detail: `The relay rejected the fragment refresh request (HTTP ${response.status}).`,
    };
  } catch (error) {
    console.error("MRP fragment refresh failed.", error);
    return {
      status: "rejected",
      detail: "The relay is unavailable. The fragment was not refreshed.",
    };
  }
}
