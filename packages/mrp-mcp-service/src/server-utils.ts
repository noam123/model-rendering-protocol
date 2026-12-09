import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { timingSafeEqual } from "node:crypto";
import type { Server } from "node:http";
import {
  MrpProducerClient,
  MrpProducerError,
  UpsertSceneFragmentInputSchema,
  type SceneFragmentDeliveryReceipt,
  type UpsertSceneFragmentInput,
} from "@mrp/producer-sdk";

export function registerPublicationTool(server: McpServer, client: MrpProducerClient): void {
  server.registerTool(
    "mrp_upsert_scene_fragment",
    {
      description:
        "Publish already-collected producer state as one owned fragment in an app-scoped " +
        "MRP scene. The input must identify both scene.appId and scene.sceneId. " +
        "This operation does not query domain data sources.",
      inputSchema: UpsertSceneFragmentInputSchema.shape,
    },
    async (input) => {
      try {
        const receipt: SceneFragmentDeliveryReceipt = await client.upsertSceneFragment(
          input as UpsertSceneFragmentInput,
        );
        return {
          content: [{ type: "text", text: JSON.stringify(receipt) }],
          structuredContent: { ...receipt },
        };
      } catch (error) {
        const producerError =
          error instanceof MrpProducerError
            ? error
            : new MrpProducerError("MRP publication failed", "relay_error", false);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({
                code: producerError.code,
                message: producerError.message,
                retryable: producerError.retryable,
              }),
            },
          ],
        };
      }
    },
  );
}

export function isLoopbackHost(host: string): boolean {
  return host === "127.0.0.1" || host === "::1" || host === "localhost";
}

export function isAuthorized(authorization: string | undefined, apiKeys: string[]): boolean {
  if (!authorization?.startsWith("Bearer ")) {
    return false;
  }
  const supplied = Buffer.from(authorization.slice(7));
  return apiKeys.some((apiKey) => {
    const expected = Buffer.from(apiKey);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
}

export async function waitForShutdownSignal(): Promise<void> {
  await new Promise<void>((resolve) => {
    process.once("SIGTERM", resolve);
    process.once("SIGINT", resolve);
  });
}

export async function closeHttpServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
