import type { KeyFrame } from "@mrp/core";
import type { StoredRelayFragment } from "./relay-state-types.js";

export type { CompositeSceneConfiguration, SceneFragmentUpdate } from "@mrp/core";

export interface CompositeSceneRecord {
  configuration: import("@mrp/core").CompositeSceneConfiguration;
  fragments: Map<string, StoredRelayFragment>;
  updatedAt: string;
  latestFrame?: KeyFrame;
}
