import type { IncomingMessage, ServerResponse } from "node:http";
import type { KeyFrame } from "@mrp/core";
import type { MrpServerRuntime } from "../types/runtime-types.js";

const MAX_BODY_BYTES = 2 * 1024 * 1024;

export function sendJson(response: ServerResponse, statusCode: number, body: unknown): void {
  response.writeHead(statusCode, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

export async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      throw new Error(`request body exceeds ${MAX_BODY_BYTES} bytes`);
    }
    chunks.push(buffer);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  return body.length === 0 ? {} : JSON.parse(body);
}

export function createSnapshotKeyframe(runtime: MrpServerRuntime, appId: string, sceneId: string): KeyFrame | undefined {
  const compositeFrame = runtime.composites.getLatestFrame(appId, sceneId);
  if (compositeFrame) {
    return compositeFrame;
  }
  const session = runtime.sessions.getLatestByScene(appId, sceneId);
  if (!session) {
    return undefined;
  }
  const snapshot = session.sceneState.snapshot();
  if (
    snapshot.appId === null ||
    snapshot.sceneId === null ||
    snapshot.label === null ||
    snapshot.updatedAt === null ||
    !snapshot.layout
  ) {
    return undefined;
  }
  return {
    messageType: "frame",
    frameType: "key",
    sequence: snapshot.sequence,
    timestamp: session.updatedAt,
    appId: snapshot.appId,
    sceneId: snapshot.sceneId,
    scene: {
      label: snapshot.label,
      updatedAt: snapshot.updatedAt,
      elements: snapshot.elements,
      layout: snapshot.layout,
      ...(snapshot.style ? { style: snapshot.style } : {}),
      ...(snapshot.status ? { status: snapshot.status } : {}),
    },
  };
}

export function extractBearerKey(request: IncomingMessage, url: URL): string {
  const authorizationHeader = request.headers.authorization ?? "";
  if (authorizationHeader.startsWith("Bearer ")) {
    return authorizationHeader.slice(7);
  }
  return url.searchParams.get("apiKey") ?? "";
}
