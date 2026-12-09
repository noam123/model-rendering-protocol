import type { SceneState } from "@mrp/core";
import type { KeyFrame } from "@mrp/core";

/** Mutable producer session tracked by the relay. */
export interface SessionRecord {
  sessionId: string;
  producerId: string;
  appId: string;
  sceneId: string;
  sceneState: SceneState;
  createdAt: string;
  updatedAt: string;
}

export interface StartSessionParameters {
  sessionId: string;
  producerId: string;
  appId: string;
  sceneId: string;
}

export interface SceneStatusUpdateResult {
  session: SessionRecord;
  frame: KeyFrame;
}
