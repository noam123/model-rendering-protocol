import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import {
  AutomationRunStatusMessageSchema,
  InteractionEventMessageSchema,
  type EventResultMessage,
  type MrpMessage,
  UpsertSceneFragmentInputSchema,
  type UpsertSceneFragmentInput,
} from "@mrp/core";
import type { GitHubCopilotAgentControllerRunStatus } from "@mrp/automation-adapter";
import { WebSocketServer } from "ws";
import { validateApiKey, validateProducerApiKey } from "./auth/auth-utils.js";
import { RelayStateStorageError } from "./errors/storage/relay-state-storage-error.js";
import { createSnapshotKeyframe, extractBearerKey, readJsonBody, sendJson } from "./server/server-utils.js";
import { resolveToolHandlerName } from "./tools/tool-handler-utils.js";
import type { AutomationControllerRoute } from "./types/automation-runtime-types.js";
import type { MrpRelayServerOptions } from "./types/server-types.js";

function rejectedInteraction(
  eventId: string,
  reasonCode: EventResultMessage["reasonCode"],
  detail: string,
): EventResultMessage {
  return {
    messageType: "event_result",
    eventId,
    status: "rejected",
    ...(reasonCode ? { reasonCode } : {}),
    detail,
  };
}

/** Starts a relay only after its explicit runtime has restored canonical state. */
export async function startMrpRelayServer(options: MrpRelayServerOptions) {
  const runtime = options.runtime;
  await runtime.composites.initialize();
  await runtime.pendingPublications?.drain();
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 47_821;
  const apiKeys = options.apiKeys ?? [];
  const producerApiKeys = options.producerApiKeys ?? {};
  const hasScopedProducerAuthentication = Object.keys(producerApiKeys).length > 0;
  const adminApiKeys = options.adminApiKeys ?? [];
  const automationControllerRoutes = new Map(
    (options.automationControllerRoutes ?? []).map((route) => [`${route.appId}\u0000${route.hostId}`, route]),
  );
  if (automationControllerRoutes.size !== (options.automationControllerRoutes ?? []).length) {
    throw new Error("duplicate automation controller route");
  }
  const unsubscribeRunStatuses = [...automationControllerRoutes.values()].map((route) =>
    route.subscribeRunStatus((status) => {
      const message = AutomationRunStatusMessageSchema.parse({
        messageType: "automation_run_status",
        eventId: status.eventId,
        appId: status.appId,
        sceneId: status.sceneId,
        fragmentId: status.fragmentId,
        producerId: status.producerId,
        runId: status.runId,
        executionSessionId: status.executionSessionId,
        targetVersion: status.targetVersion,
        executionStatus: status.executionStatus,
        observedAt: status.observedAt,
      });
      runtime.consumers.broadcast(route.appId, status.sceneId, message);
    }),
  );
  const activeAutomationRuns = new Map<
    string,
    {
      route: AutomationControllerRoute;
      status: GitHubCopilotAgentControllerRunStatus;
    }
  >();
  for (const route of automationControllerRoutes.values()) {
    unsubscribeRunStatuses.push(
      route.subscribeRunStatus((status) => {
        const key = `${route.appId}\u0000${status.eventId}`;
        if (["completed", "failed", "timed_out"].includes(status.executionStatus)) {
          activeAutomationRuns.delete(key);
        } else {
          activeAutomationRuns.set(key, { route, status });
        }
      }),
    );
  }
  const unsubscribePublications = runtime.composites.subscribePublications((publication) => {
    for (const [key, activeRun] of activeAutomationRuns) {
      const { route, status } = activeRun;
      if (
        route.appId !== publication.appId ||
        status.sceneId !== publication.sceneId ||
        status.fragmentId !== publication.fragmentId ||
        status.producerId !== publication.producerId ||
        publication.version <= status.targetVersion
      ) {
        continue;
      }
      activeAutomationRuns.delete(key);
      if (route.stopMonitoring) {
        void route.stopMonitoring(status).catch(() => undefined);
      }
    }
  });
  const webSockets = new WebSocketServer({ noServer: true });
  const automationControllerWebSockets = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? host}`);
      if (request.method === "GET" && url.pathname === "/health") {
        sendJson(response, 200, { status: "ok" });
        return;
      }

      const fragmentMatch = /^\/v1\/apps\/([^/]+)\/scenes\/([^/]+)\/fragments\/([^/]+)$/.exec(url.pathname);
      const fragmentRefreshMatch = /^\/v1\/apps\/([^/]+)\/scenes\/([^/]+)\/fragments\/([^/]+)\/refresh$/.exec(
        url.pathname,
      );
      const inventoryMatch = /^\/v1\/apps\/([^/]+)\/fragments$/.exec(url.pathname);
      const automationHostStatusMatch = /^\/v1\/apps\/([^/]+)\/automation-hosts$/.exec(url.pathname);
      const automationBindingReloadMatch = /^\/v1\/apps\/([^/]+)\/automation-bindings\/reload$/.exec(url.pathname);
      const isFragmentInventory = request.method === "GET" && inventoryMatch;
      const isAutomationHostStatus = request.method === "GET" && automationHostStatusMatch;
      const isAutomationBindingReload = request.method === "POST" && automationBindingReloadMatch;
      const isFragmentDelete = request.method === "DELETE" && fragmentMatch;
      const toolMatch = /^\/tools\/([^/]+)$/.exec(url.pathname);
      const isFragmentUpsert = request.method === "PUT" && fragmentMatch;
      const isFragmentRefresh = request.method === "POST" && fragmentRefreshMatch;
      const isToolCall = request.method === "POST" && toolMatch;
      const externalToolName = toolMatch?.[1];
      const toolHandlerName = externalToolName ? resolveToolHandlerName(externalToolName) : undefined;
      const isScopedPublicationTool =
        isToolCall && toolHandlerName === "mrpUpsertSceneFragment" && hasScopedProducerAuthentication;
      if (
        !isFragmentInventory &&
        !isAutomationHostStatus &&
        !isAutomationBindingReload &&
        !isFragmentDelete &&
        !isFragmentUpsert &&
        !isFragmentRefresh &&
        !isToolCall
      ) {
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

      if (isAutomationHostStatus) {
        const appId = decodeURIComponent(automationHostStatusMatch[1] ?? "");
        sendJson(response, 200, {
          hosts: [...automationControllerRoutes.values()]
            .filter((route) => route.appId === appId)
            .sort((left, right) => left.hostId.localeCompare(right.hostId))
            .map((route) => ({
              hostId: route.hostId,
              displayName: route.displayName,
              ...route.getHealth(),
            })),
        });
        return;
      }

      if (isAutomationBindingReload) {
        if (!runtime.reloadAutomationBindings) {
          sendJson(response, 503, { error: "automation_configuration_reload_unavailable" });
          return;
        }
        const appId = decodeURIComponent(automationBindingReloadMatch[1] ?? "");
        const producerId = url.searchParams.get("producerId") ?? undefined;
        if (producerId !== undefined && (producerId.length === 0 || producerId.length > 256)) {
          sendJson(response, 400, { error: "invalid_producer_id" });
          return;
        }
        try {
          const reloadResult = await runtime.reloadAutomationBindings(appId, producerId);
          sendJson(response, 200, {
            status: "reloaded",
            appId,
            ...reloadResult,
          });
        } catch {
          sendJson(response, 503, { error: "automation_configuration_reload_failed" });
        }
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

      if (isFragmentRefresh) {
        const appId = decodeURIComponent(fragmentRefreshMatch[1] ?? "");
        const sceneId = decodeURIComponent(fragmentRefreshMatch[2] ?? "");
        const fragmentId = decodeURIComponent(fragmentRefreshMatch[3] ?? "");
        const receipt = await runtime.pendingPublications?.refresh(appId, sceneId, fragmentId);
        if (!receipt) {
          sendJson(response, 404, { error: "pending_publication_not_found" });
          return;
        }
        sendJson(response, 200, receipt);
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
    const automationControllerMatch = /^\/v1\/apps\/([^/]+)\/automation-hosts\/([^/]+)\/agent-controller$/.exec(
      url.pathname,
    );
    if (automationControllerMatch) {
      if (url.search || url.hash || !isLoopbackAddress(request.socket.remoteAddress)) {
        socket.destroy();
        return;
      }
      const appId = decodeURIComponent(automationControllerMatch[1] ?? "");
      const hostId = decodeURIComponent(automationControllerMatch[2] ?? "");
      const route = automationControllerRoutes.get(`${appId}\u0000${hostId}`);
      if (!route) {
        socket.destroy();
        return;
      }
      automationControllerWebSockets.handleUpgrade(request, socket, head, (webSocket) => {
        route.acceptConnection(webSocket);
      });
      return;
    }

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
      webSocket.on("message", async (data) => {
        try {
          const parsed: unknown = JSON.parse(data.toString());
          if (
            typeof parsed === "object" &&
            parsed !== null &&
            "messageType" in parsed &&
            parsed.messageType === "interaction_event"
          ) {
            const event = InteractionEventMessageSchema.parse(parsed);
            if (event.appId !== appId || !subscribedSceneIds.has(event.sceneId)) {
              webSocket.close(1008, "app or scene scope mismatch");
              return;
            }

            const duplicate = runtime.automationAdapter?.getResult(event);
            if (duplicate) {
              webSocket.send(JSON.stringify(await duplicate));
              return;
            }

            const latestFrame = runtime.composites.getLatestFrame(appId, event.sceneId);
            const target = runtime.composites.resolveInteractionTarget(
              appId,
              event.sceneId,
              event.fragmentId
                ? { fragmentId: event.fragmentId }
                : event.elementId
                  ? { elementId: event.elementId }
                  : {},
            );
            let result: EventResultMessage;
            if (!latestFrame || !target) {
              result = rejectedInteraction(event.eventId, "unknown_target", "The interaction target does not exist.");
            } else if (!target.interactions.some((interaction) => interaction.action === event.action)) {
              result = rejectedInteraction(
                event.eventId,
                "unsupported_interaction",
                "The target does not declare this interaction.",
              );
            } else if (!runtime.automationAdapter) {
              result = rejectedInteraction(
                event.eventId,
                "producer_unavailable",
                "Automation interaction routing is not configured.",
              );
            } else {
              const routeRequest = {
                event,
                producerId: target.producerId,
                fragmentId: target.fragmentId,
                targetVersion: target.fragmentVersion,
              };
              if (event.baseSequence !== latestFrame.sequence) {
                result = rejectedInteraction(
                  event.eventId,
                  "stale_base_seq",
                  "The scene changed before the interaction was submitted.",
                );
              } else {
                try {
                  await runtime.reloadAutomationBindings?.(appId, target.producerId);
                  result = await runtime.automationAdapter.route(routeRequest);
                } catch {
                  result = rejectedInteraction(
                    event.eventId,
                    "automation_configuration_unavailable",
                    "Automation configuration could not be reloaded.",
                  );
                }
              }
            }
            webSocket.send(JSON.stringify(result));
            return;
          }

          const message = parsed as MrpMessage;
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
      for (const unsubscribe of unsubscribeRunStatuses) {
        unsubscribe();
      }
      unsubscribePublications();
      for (const client of webSockets.clients) {
        client.close(1001, "relay shutdown");
      }
      for (const client of automationControllerWebSockets.clients) {
        client.close(1001, "relay shutdown");
      }
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await runtime.composites.close();
    },
  };
}

function isLoopbackAddress(remoteAddress: string | undefined): boolean {
  return (
    remoteAddress === "127.0.0.1" ||
    remoteAddress === "::1" ||
    remoteAddress?.startsWith("127.") === true ||
    remoteAddress?.startsWith("::ffff:127.") === true
  );
}
