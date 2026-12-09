import type { DeltaFrame, KeyFrame, SceneLayout, SceneStyle, SceneStatus } from "../types/message-types.js";
import type { SceneElement } from "../types/primitive-types.js";
import type { SceneFragmentDescriptor } from "../types/scene-fragment-types.js";
import type { SceneSnapshot } from "../types/state-types.js";
import { SceneStateError } from "../errors/state/scene-state-error.js";
import { applyDeltaOps } from "./delta-apply-utils.js";

/** Applies validated keyframes and deltas to one app-scoped scene replica. */
export class SceneState {
  private appId: string | null = null;
  private sceneId: string | null = null;
  private label: string | null = null;
  private updatedAt: string | null = null;
  private sequence = 0;
  private lastKeyframeSequence = 0;
  private elements = new Map<string, SceneElement>();
  private fragments: SceneFragmentDescriptor[] | undefined = undefined;
  private layout: SceneLayout | undefined = undefined;
  private style: SceneStyle | undefined = undefined;
  private status: SceneStatus | undefined = undefined;

  constructor(
    private readonly expectedSceneId?: string,
    private readonly expectedAppId?: string,
  ) {}

  /** Clears all retained scene identity, content, and sequence state. */
  public reset(): void {
    this.appId = null;
    this.sceneId = null;
    this.label = null;
    this.updatedAt = null;
    this.sequence = 0;
    this.lastKeyframeSequence = 0;
    this.elements = new Map();
    this.fragments = undefined;
    this.layout = undefined;
    this.style = undefined;
    this.status = undefined;
  }

  /** Replaces the complete scene state with one authoritative keyframe. */
  public applyKeyFrame(frame: KeyFrame): void {
    const expectedAppId = this.appId ?? this.expectedAppId;
    if (expectedAppId && frame.appId !== expectedAppId) {
      throw new SceneStateError(`keyframe app mismatch (expected ${expectedAppId}, got ${frame.appId})`);
    }
    const expectedSceneId = this.sceneId ?? this.expectedSceneId;
    if (expectedSceneId && frame.sceneId !== expectedSceneId) {
      throw new SceneStateError(`keyframe scene mismatch (expected ${expectedSceneId}, got ${frame.sceneId})`);
    }

    this.appId = frame.appId;
    this.sceneId = frame.sceneId;
    this.label = frame.scene.label;
    this.updatedAt = frame.scene.updatedAt;
    this.sequence = frame.sequence;
    this.lastKeyframeSequence = frame.sequence;
    this.fragments = frame.scene.fragments;
    this.layout = frame.scene.layout;
    this.style = frame.scene.style;
    this.status = frame.scene.status;

    const next = new Map<string, SceneElement>();
    for (const element of frame.scene.elements) {
      next.set(element.id, element);
    }
    this.elements = next;
  }

  /** Applies one ordered delta after validating scene and sequence continuity. */
  public applyDeltaFrame(frame: DeltaFrame): void {
    if (this.appId === null || this.sceneId === null) {
      throw new SceneStateError("cannot apply delta before initial keyframe");
    }

    if (frame.appId !== this.appId) {
      throw new SceneStateError(`delta app mismatch (expected ${this.appId}, got ${frame.appId})`);
    }
    if (frame.sceneId !== this.sceneId) {
      throw new SceneStateError(`delta scene mismatch (expected ${this.sceneId}, got ${frame.sceneId})`);
    }

    if (frame.sinceKeyframeSequence !== this.lastKeyframeSequence) {
      throw new SceneStateError(
        `delta sinceKeyframeSequence mismatch (expected ${this.lastKeyframeSequence}, got ${frame.sinceKeyframeSequence})`,
      );
    }

    if (frame.sequence <= this.sequence) {
      throw new SceneStateError(`non-monotonic delta sequence (current ${this.sequence}, received ${frame.sequence})`);
    }

    this.elements = applyDeltaOps(this.elements, frame.ops);
    this.sequence = frame.sequence;
  }

  public getSceneId(): string | null {
    return this.sceneId;
  }

  public getAppId(): string | null {
    return this.appId;
  }

  public getSequence(): number {
    return this.sequence;
  }

  public getLastKeyframeSequence(): number {
    return this.lastKeyframeSequence;
  }

  public getElement(id: string): SceneElement | undefined {
    return this.elements.get(id);
  }

  public getElements(): SceneElement[] {
    return [...this.elements.values()];
  }

  /** Returns an isolated snapshot of the current scene replica. */
  public snapshot(): SceneSnapshot {
    const snapshot: SceneSnapshot = {
      appId: this.appId,
      sceneId: this.sceneId,
      label: this.label,
      updatedAt: this.updatedAt,
      sequence: this.sequence,
      lastKeyframeSequence: this.lastKeyframeSequence,
      elements: this.getElements(),
    };
    if (this.fragments) {
      snapshot.fragments = this.fragments;
    }
    if (this.layout) {
      snapshot.layout = this.layout;
    }
    if (this.style) {
      snapshot.style = this.style;
    }
    if (this.status) {
      snapshot.status = this.status;
    }
    return snapshot;
  }
}
