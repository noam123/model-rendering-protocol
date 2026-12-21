import type { OperationalStatus, SceneElement, SceneStatus, UpsertSceneFragmentInput } from "@mrp/core";
import { UpsertSceneFragmentInputSchema } from "@mrp/core";
import {
  EmitDeltaInputSchema,
  EmitKeyframeInputSchema,
  EndSessionInputSchema,
  GetSessionStateInputSchema,
  NotificationInputSchema,
  SceneStatusInputSchema,
  StartSessionInputSchema,
  type ToolRuntime,
} from "../types/tool-handler-types.js";

/**
 * Builds the relay's internal handler set around one runtime's stateful services.
 * Each handler validates its input, performs the requested mutation or read, and
 * returns protocol-ready result metadata such as sequence and delivery counts.
 */
export function createRelayToolHandlers(runtime: ToolRuntime) {
  return {
    mrpStartSession: (rawInput: unknown) => {
      const input = StartSessionInputSchema.parse(rawInput);
      const session = runtime.sessions.startSession(input);
      return {
        sessionId: session.sessionId,
        appId: session.appId,
        sceneId: session.sceneId,
        createdAt: session.createdAt,
      };
    },

    mrpEmitKeyframe: (rawInput: unknown) => {
      const input = EmitKeyframeInputSchema.parse(rawInput);
      const session = runtime.sessions.applyKeyframe(input.sessionId, input.frame);
      const delivered = runtime.consumers.broadcast(session.appId, session.sceneId, input.frame);
      return {
        sessionId: session.sessionId,
        sequence: input.frame.sequence,
        delivered,
      };
    },

    mrpEmitDelta: (rawInput: unknown) => {
      const input = EmitDeltaInputSchema.parse(rawInput);
      const session = runtime.sessions.applyDelta(input.sessionId, input.frame);
      const delivered = runtime.consumers.broadcast(session.appId, session.sceneId, input.frame);
      return {
        sessionId: session.sessionId,
        sequence: input.frame.sequence,
        delivered,
      };
    },

    mrpGetSessionState: (rawInput: unknown) => {
      const input = GetSessionStateInputSchema.parse(rawInput);
      const session = runtime.sessions.getSession(input.sessionId);
      if (!session) {
        throw new Error(`session '${input.sessionId}' not found`);
      }

      const snapshot = session.sceneState.snapshot();
      return {
        sessionId: session.sessionId,
        appId: session.appId,
        sceneId: session.sceneId,
        label: snapshot.label,
        sceneUpdatedAt: snapshot.updatedAt,
        sequence: snapshot.sequence,
        lastKeyframeSequence: snapshot.lastKeyframeSequence,
        elements: snapshot.elements as SceneElement[],
        ...(snapshot.layout ? { layout: snapshot.layout } : {}),
        ...(snapshot.style ? { style: snapshot.style } : {}),
        ...(snapshot.status ? { status: snapshot.status } : {}),
        updatedAt: session.updatedAt,
      };
    },

    mrpSetSceneStatus: (rawInput: unknown) => {
      const input = SceneStatusInputSchema.parse(rawInput);
      const { session, frame } = runtime.sessions.setSceneStatus(input.sessionId, input.status as SceneStatus);
      const delivered = runtime.consumers.broadcast(session.appId, session.sceneId, frame);
      return {
        sessionId: session.sessionId,
        appId: session.appId,
        sceneId: session.sceneId,
        sequence: frame.sequence,
        state: input.status.state,
        delivered,
      };
    },

    mrpUpsertSceneFragment: async (rawInput: unknown) => {
      const input = UpsertSceneFragmentInputSchema.parse(rawInput) as UpsertSceneFragmentInput;
      const frame = await runtime.composites.upsertFragment(
        {
          appId: input.scene.appId,
          sceneId: input.scene.sceneId,
          label: input.scene.label,
          layout: input.scene.layout,
          ...(input.scene.style ? { style: input.scene.style } : {}),
        },
        {
          fragmentId: input.fragment.fragmentId,
          producerId: input.fragment.producerId,
          label: input.fragment.label,
          ...(input.fragment.interactions ? { interactions: input.fragment.interactions } : {}),
          ...(input.fragment.dataAsOf ? { dataAsOf: input.fragment.dataAsOf } : {}),
          ...(input.fragment.elements ? { elements: input.fragment.elements } : {}),
          ...(input.fragment.status ? { status: input.fragment.status as OperationalStatus } : {}),
        },
      );
      const delivered = runtime.consumers.broadcast(frame.appId, frame.sceneId, frame);
      return {
        appId: frame.appId,
        sceneId: frame.sceneId,
        fragmentId: input.fragment.fragmentId,
        sequence: frame.sequence,
        delivered,
      };
    },

    mrpEndSession: (rawInput: unknown) => {
      const input = EndSessionInputSchema.parse(rawInput);
      const ended = runtime.sessions.endSession(input.sessionId);
      return {
        sessionId: input.sessionId,
        ended,
      };
    },

    mrpSendNotification: (rawInput: unknown) => {
      const input = NotificationInputSchema.parse(rawInput);
      const delivered = runtime.consumers.broadcast(input.appId, input.sceneId, input.notification);
      return {
        appId: input.appId,
        sceneId: input.sceneId,
        notificationId: input.notification.notificationId,
        delivered,
      };
    },
  };
}
