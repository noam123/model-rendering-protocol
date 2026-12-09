import type { DeltaFrame, KeyFrame, NotificationMessage } from "@mrp/core";
import { z } from "zod";
import type { ConsumerRegistry } from "../relay/consumer-registry.js";
import type { CompositeSceneManager } from "../relay/composite-scene-manager.js";
import type { SessionManager } from "../relay/session-manager.js";

export const StartSessionInputSchema = z.object({
  sessionId: z.string().min(1),
  producerId: z.string().min(1),
  appId: z.string().min(1),
  sceneId: z.string().min(1),
});

export const EmitKeyframeInputSchema = z.object({
  sessionId: z.string().min(1),
  frame: z.custom<KeyFrame>((value): value is KeyFrame => {
    return (
      typeof value === "object" &&
      value !== null &&
      (value as KeyFrame).messageType === "frame" &&
      (value as KeyFrame).frameType === "key"
    );
  }),
});

export const EmitDeltaInputSchema = z.object({
  sessionId: z.string().min(1),
  frame: z.custom<DeltaFrame>((value): value is DeltaFrame => {
    return (
      typeof value === "object" &&
      value !== null &&
      (value as DeltaFrame).messageType === "frame" &&
      (value as DeltaFrame).frameType === "delta"
    );
  }),
});

export const GetSessionStateInputSchema = z.object({
  sessionId: z.string().min(1),
});

export const EndSessionInputSchema = z.object({
  sessionId: z.string().min(1),
});

export const NotificationInputSchema = z.object({
  appId: z.string().min(1),
  sceneId: z.string().min(1),
  notification: z.custom<NotificationMessage>((value): value is NotificationMessage => {
    return typeof value === "object" && value !== null && (value as NotificationMessage).messageType === "notification";
  }),
});

export const SceneStatusInputSchema = z.object({
  sessionId: z.string().min(1),
  status: z.object({
    state: z.enum(["loading", "ready", "degraded", "error"]),
    message: z.string().min(1).optional(),
    detail: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    lastSuccessfulAt: z.string().datetime().optional(),
    observedAt: z.string().datetime().optional(),
    retryable: z.boolean().optional(),
  }),
});

export interface ToolRuntime {
  sessions: SessionManager;
  consumers: ConsumerRegistry;
  composites: CompositeSceneManager;
}

export type ToolHandlers = ReturnType<typeof import("../tools/relay-tool-handler-utils.js").createRelayToolHandlers>;
export type ToolHandlerName = keyof ToolHandlers;
