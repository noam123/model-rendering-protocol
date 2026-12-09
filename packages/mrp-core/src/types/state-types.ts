import type { SceneFragmentDescriptor } from "./scene-fragment-types.js";
import type { SceneLayout, SceneStyle, SceneStatus } from "./message-types.js";
import type { SceneElement } from "./primitive-types.js";

/** Immutable consumer-facing snapshot of the current scene state. */
export interface SceneSnapshot {
  appId: string | null;
  sceneId: string | null;
  label: string | null;
  updatedAt: string | null;
  sequence: number;
  lastKeyframeSequence: number;
  elements: SceneElement[];
  fragments?: SceneFragmentDescriptor[];
  layout?: SceneLayout;
  style?: SceneStyle;
  status?: SceneStatus;
}
