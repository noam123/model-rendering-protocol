import type { DeltaFrame, KeyFrame, SceneStatus } from "@mrp/core";
import { SceneState } from "@mrp/core";
import type { SceneStatusUpdateResult, SessionRecord, StartSessionParameters } from "../types/session-types.js";
import { currentIsoTimestamp } from "./session-manager-utils.js";

/** Tracks legacy producer sessions and their latest in-memory scene state. */
export class SessionManager {
  private sessions = new Map<string, SessionRecord>();

  /** Starts a session or returns the existing record for the same identifier. */
  public startSession(params: StartSessionParameters): SessionRecord {
    const existing = this.sessions.get(params.sessionId);
    if (existing) {
      return existing;
    }

    const timestamp = currentIsoTimestamp();
    const record: SessionRecord = {
      sessionId: params.sessionId,
      producerId: params.producerId,
      appId: params.appId,
      sceneId: params.sceneId,
      sceneState: new SceneState(params.sceneId, params.appId),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.sessions.set(params.sessionId, record);
    return record;
  }

  /** Removes a legacy producer session. */
  public endSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /** Returns one session by its stable identifier. */
  public getSession(sessionId: string): SessionRecord | undefined {
    return this.sessions.get(sessionId);
  }

  /** Returns the most recently updated session for an app-scoped scene. */
  public getLatestByScene(appId: string, sceneId: string): SessionRecord | undefined {
    let latest: SessionRecord | undefined;
    for (const session of this.sessions.values()) {
      if (session.appId === appId && session.sceneId === sceneId && (!latest || session.updatedAt > latest.updatedAt)) {
        latest = session;
      }
    }
    return latest;
  }

  /** Applies a full keyframe to one legacy session. */
  public applyKeyframe(sessionId: string, frame: KeyFrame): SessionRecord {
    const record = this.getRequired(sessionId);
    record.sceneState.applyKeyFrame(frame);
    record.updatedAt = currentIsoTimestamp();
    return record;
  }

  /** Applies a delta frame to one legacy session. */
  public applyDelta(sessionId: string, frame: DeltaFrame): SessionRecord {
    const record = this.getRequired(sessionId);
    record.sceneState.applyDeltaFrame(frame);
    record.updatedAt = currentIsoTimestamp();
    return record;
  }

  /** Re-emits the current session snapshot with updated operational status. */
  public setSceneStatus(sessionId: string, status: SceneStatus): SceneStatusUpdateResult {
    const record = this.getRequired(sessionId);
    const snapshot = record.sceneState.snapshot();
    if (snapshot.label === null || snapshot.updatedAt === null || !snapshot.layout) {
      throw new Error(`session '${sessionId}' has no initialized scene`);
    }
    const timestamp = currentIsoTimestamp();
    const frame: KeyFrame = {
      messageType: "frame",
      frameType: "key",
      sequence: Math.max(snapshot.sequence + 1, Date.now()),
      timestamp,
      appId: record.appId,
      sceneId: record.sceneId,
      scene: {
        label: snapshot.label,
        updatedAt: timestamp,
        elements: snapshot.elements,
        layout: snapshot.layout,
        ...(snapshot.style ? { style: snapshot.style } : {}),
        status,
      },
    };
    record.sceneState.applyKeyFrame(frame);
    record.updatedAt = timestamp;
    return { session: record, frame };
  }

  private getRequired(sessionId: string): SessionRecord {
    const record = this.sessions.get(sessionId);
    if (!record) {
      throw new Error(`session '${sessionId}' not found`);
    }
    return record;
  }
}
