import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { UpsertSceneFragmentInputSchema, type MrpMessage, type UpsertSceneFragmentInput } from "@mrp/core";
import { WebSocketServer } from "ws";
import { validateApiKey, validateProducerApiKey } from "./auth/auth-utils.js";
import { RelayStateStorageError } from "./errors/storage/relay-state-storage-error.js";
import { createSnapshotKeyframe, extractBearerKey, readJsonBody, sendJson } from "./server/server-utils.js";
import { resolveToolHandlerName } from "./tools/tool-handler-utils.js";
import type { MrpRelayServerOptions } from "./types/server-types.js";

/** Starts a relay only after its explicit runtime has restored canonical state. */
export async function startMrpRelayServer(options: MrpRelayServerOptions) {
  const runtime = options.runtime;
  await runtime.composites.initialize();
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 47_821;
  const apiKeys = options.apiKeys ?? [];
  const producerApiKeys = options.producerApiKeys ?? {};
  const hasScopedProducerAuthentication = Object.keys(producerApiKeys).length > 0;
  const adminApiKeys = options.adminApiKeys ?? [];
  const webSockets = new WebSocketServer({ noServer: true });

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? host}`);
      if (request.method === "GET" && url.pathname === "/health") {
        sendJson(response, 200, { status: "ok" });
        return;
      }

      const fragmentMatch = /^\/v1\/apps\/([^/]+)\/scenes\/([^/]+)\/fragments\/([^/]+)$/.exec(url.pathname);
      const inventoryMatch = /^\/v1\/apps\/([^/]+)\/fragments$/.exec(url.pathname);
      const isFragmentInventory = request.method === "GET" && inventoryMatch;
      const isFragmentDelete = request.method === "DELETE" && fragmentMatch;
      const toolMatch = /^\/tools\/([^/]+)$/.exec(url.pathname);
      const isFragmentUpsert = request.method === "PUT" && fragmentMatch;
      const isToolCall = request.method === "POST" && toolMatch;
      const externalToolName = toolMatch?.[1];
      const toolHandlerName = externalToolName ? resolveToolHandlerName(externalToolName) : undefined;
      const isScopedPublicationTool =
        isToolCall && toolHandlerName === "mrpUpsertSceneFragment" && hasScopedProducerAuthentication;
      if (!isFragmentInventory && !isFragmentDelete && !isFragmentUpsert && !isToolCall) {
        sendJson(response, 404, { error: "not_found" });
        return;
      }

      if (isFragmentInventory || isFragmentDelete) {
        if (adminApiKeys.length === 0) {
          sendJson(response, 503, { error: "admin_api_disabled" });
          return;
        }
        const key = extractBearerKey(request, url);
        if (!validateApiKey(key, adminApiKeys)) {
          sendJson(response, 401, { error: "unauthorized" });
          return;
        }
      } else if (!isFragmentUpsert && !isScopedPublicationTool && apiKeys.length > 0) {
        const key = extractBearerKey(request, url);
        if (!validateApiKey(key, apiKeys)) {
          sendJson(response, 401, { error: "unauthorized" });
          return;
        }
      }

      if (isFragmentInventory) {
        const appId = decodeURIComponent(inventoryMatch?.[1] ?? "");
        const sceneId = url.searchParams.get("sceneId") ?? undefined;
        sendJson(response, 200, {
          fragments: runtime.composites.listFragments({
            appId,
            ...(sceneId ? { sceneId } : {}),
          }),
        });
        return;
      }

      if (isFragmentDelete) {
        const appId = decodeURIComponent(fragmentMatch[1] ?? "");
        const sceneId = decodeURIComponent(fragmentMatch[2] ?? "");
        const fragmentId = decodeURIComponent(fragmentMatch[3] ?? "");
        const ifMatch = request.headers["if-match"];
        const expectedVersion =
          typeof ifMatch === "string" ? Number.parseInt(ifMatch.replace(/^"|"$/g, ""), 10) : undefined;
        if (ifMatch !== undefined && (expectedVersion === undefined || !Number.isInteger(expectedVersion))) {
          sendJson(response, 400, { error: "invalid_if_match" });
          return;
        }
        try {
          const frame = await runtime.composites.deleteFragment(appId, sceneId, fragmentId, expectedVersion);
          if (!frame) {
            sendJson(response, 404, { error: "fragment_not_found" });
            return;
          }
          const delivered = runtime.consumers.broadcast(appId, sceneId, frame);
          sendJson(response, 200, {
            appId,
            sceneId,
            fragmentId,
            sequence: frame.sequence,
            delivered,
          });
        } catch (error) {
          if (error instanceof Error && error.message.includes("version conflict")) {
            sendJson(response, 409, { error: "version_conflict", detail: error.message });
            return;
          }
          throw error;
        }
        return;
      }

      if (isFragmentUpsert) {
        const appId = decodeURIComponent(fragmentMatch[1] ?? "");
        const sceneId = decodeURIComponent(fragmentMatch[2] ?? "");
        const fragmentId = decodeURIComponent(fragmentMatch[3] ?? "");
        const input = UpsertSceneFragmentInputSchema.parse(await readJsonBody(request)) as UpsertSceneFragmentInput;
        if (input.scene.appId !== appId || input.scene.sceneId !== sceneId || input.fragment.fragmentId !== fragmentId) {
          sendJson(response, 400, {
            error: "resource_id_mismatch",
            detail: "Path identifiers must match the fragment publication body",
          });
          return;
        }
        const key = extractBearerKey(request, url);
        const authorized = hasScopedProducerAuthentication
          ? validateProducerApiKey(key, input.fragment.producerId, producerApiKeys)
          : apiKeys.length === 0 || validateApiKey(key, apiKeys);
        if (!authorized) {
          sendJson(response, 401, { error: "unauthorized_producer" });
          return;
        }
        sendJson(response, 200, await runtime.handlers.mrpUpsertSceneFragment(input));
        return;
      }

      if (!toolHandlerName) {
        sendJson(response, 404, {
          error: "unknown_tool",
          tool: externalToolName,
        });
        return;
      }

      const input = await readJsonBody(request);
      if (toolHandlerName === "mrpUpsertSceneFragment" && hasScopedProducerAuthentication) {
        const publication = UpsertSceneFragmentInputSchema.parse(input) as UpsertSceneFragmentInput;
        const key = extractBearerKey(request, url);
        if (!validateProducerApiKey(key, publication.fragment.producerId, producerApiKeys)) {
          sendJson(response, 401, { error: "unauthorized_producer" });
          return;
        }
      }
      const handler = runtime.handlers[toolHandlerName];
      sendJson(response, 200, { result: await handler(input) });
    } catch (error) {
      if (error instanceof RelayStateStorageError) {
        sendJson(response, 503, {
          error: "storage_unavailable",
          detail: error.message,
        });
        return;
      }
      const message = error instanceof Error ? error.message : "unknown relay error";
      sendJson(response, 400, { error: "invalid_request", detail: message });
    }
  });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? host}`);
    const appMatch = /^\/v1\/apps\/([^/]+)$/.exec(url.pathname);
    if (!appMatch?.[1]) {
      socket.destroy();
      return;
    }

    if (apiKeys.length > 0) {
      const key = extractBearerKey(request, url);
      if (!validateApiKey(key, apiKeys)) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n");
        socket.destroy();
        return;
      }
    }

    const appId = decodeURIComponent(appMatch[1]);
    const sceneIds = url.searchParams.getAll("sceneId").map(decodeURIComponent);
    if (
      sceneIds.length === 0 ||
      sceneIds.length > 100 ||
      new Set(sceneIds).size !== sceneIds.length ||
      sceneIds.some((sceneId) => sceneId.length === 0 || sceneId.length > 128)
    ) {
      socket.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n");
      socket.destroy();
      return;
    }
    const subscribedSceneIds = new Set(sceneIds);
    const consumerId = url.searchParams.get("consumerId") ?? randomUUID();

    webSockets.handleUpgrade(request, socket, head, (webSocket) => {
      runtime.consumers.register({
        consumerId,
        appId,
        sceneIds: subscribedSceneIds,
        socket: webSocket,
      });
      webSocket.on("close", () => {
        runtime.consumers.unregister(appId, consumerId);
      });
      webSocket.on("message", (data) => {
        try {
          const message = JSON.parse(data.toString()) as MrpMessage;
          if (
            ("appId" in message && message.appId !== appId) ||
            ("sceneId" in message && !subscribedSceneIds.has(message.sceneId))
          ) {
            webSocket.close(1008, "app or scene scope mismatch");
            return;
          }
          if (message.messageType === "request_keyframe") {
            const keyframe = createSnapshotKeyframe(runtime, appId, message.sceneId);
            if (keyframe) {
              webSocket.send(JSON.stringify(keyframe));
            }
          }
        } catch (error) {
          const detail = error instanceof Error ? error.message : "invalid consumer message";
          webSocket.send(
            JSON.stringify({
              messageType: "error",
              frameSequence: 0,
              errors: [{ code: "parse_error", detail }],
            }),
          );
        }
      });

      webSocket.send(
        JSON.stringify({
          messageType: "ack",
          status: "accepted",
          appId,
        }),
      );
      for (const sceneId of sceneIds) {
        const keyframe = createSnapshotKeyframe(runtime, appId, sceneId);
        if (keyframe) {
          webSocket.send(JSON.stringify(keyframe));
        }
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo;
  return {
    host,
    port: address.port,
    runtime,
    close: async () => {
      for (const client of webSockets.clients) {
        client.close(1001, "relay shutdown");
      }
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await runtime.composites.close();
    },
  };
}
