import type { SceneFragmentDescriptor } from "@mrp/core";
import type { MrpConsumerSceneState } from "../types/mrp-consumer-types.js";

function fragmentVersionKey(sceneId: string, fragmentId: string): string {
  return JSON.stringify([sceneId, fragmentId]);
}

export function resolveFragmentSceneId(
  fragment: SceneFragmentDescriptor,
  scenes: MrpConsumerSceneState[],
  primarySceneId: string | null,
): string | null {
  const matchingSceneIds = scenes
    .filter((scene) => scene.sceneId !== primarySceneId)
    .filter((scene) => scene.fragments?.some((candidate) => candidate.producerId === fragment.producerId))
    .map((scene) => scene.sceneId);
  return matchingSceneIds.length === 1 ? (matchingSceneIds[0] ?? null) : null;
}

export function collectUpdatedProducerIds(
  previousVersions: ReadonlyMap<string, number>,
  scenes: MrpConsumerSceneState[],
): { currentVersions: Map<string, number>; updatedProducerIds: Set<string> } {
  const currentVersions = new Map<string, number>();
  const updatedProducerIds = new Set<string>();
  for (const scene of scenes) {
    for (const fragment of scene.fragments ?? []) {
      const versionKey = fragmentVersionKey(scene.sceneId, fragment.fragmentId);
      const previousVersion = previousVersions.get(versionKey);
      currentVersions.set(versionKey, fragment.version);
      if (previousVersion !== undefined && fragment.version > previousVersion) {
        updatedProducerIds.add(fragment.producerId);
      }
    }
  }
  return { currentVersions, updatedProducerIds };
}

export function producerIdsForScene(scene: MrpConsumerSceneState | undefined): Set<string> {
  return new Set(scene?.fragments?.map((fragment) => fragment.producerId) ?? []);
}
