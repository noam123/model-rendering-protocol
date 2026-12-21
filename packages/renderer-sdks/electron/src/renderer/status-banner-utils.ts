import type { SceneFragmentDescriptor, SceneStatus } from "@mrp/core";
import type { MrpConsumerSceneState } from "../types/mrp-consumer-types.js";

function statusIdentity(status: SceneStatus): string {
  return JSON.stringify([
    status.state,
    status.message,
    status.detail,
    status.code,
    status.lastSuccessfulAt,
    status.observedAt,
    status.retryable,
  ]);
}

export function warningBannerKey(
  appId: string | null,
  sceneId: string | null,
  status: SceneStatus | undefined,
  elementId: string | null = null,
  fragment?: SceneFragmentDescriptor,
): string | null {
  if (status?.state !== "degraded") return null;
  const identity = statusIdentity(status);
  const isFragmentWarning = elementId !== null && fragment?.status && statusIdentity(fragment.status) === identity;
  return JSON.stringify([
    appId,
    sceneId,
    elementId === null ? "scene" : isFragmentWarning ? "fragment" : "element",
    isFragmentWarning ? fragment.fragmentId : elementId,
    elementId === null ? null : (fragment?.version ?? null),
    identity,
  ]);
}

export function collectWarningBannerKeys(appId: string | null, scenes: readonly MrpConsumerSceneState[]): Set<string> {
  const keys = new Set<string>();
  for (const scene of scenes) {
    const sceneKey = warningBannerKey(appId, scene.sceneId, scene.status);
    if (sceneKey) keys.add(sceneKey);
    const fragmentByElementId = new Map<string, SceneFragmentDescriptor>();
    for (const fragment of scene.fragments ?? []) {
      for (const elementId of fragment.elementIds) fragmentByElementId.set(elementId, fragment);
    }
    for (const element of scene.elements) {
      const key = warningBannerKey(
        appId,
        scene.sceneId,
        element.status,
        element.id,
        fragmentByElementId.get(element.id),
      );
      if (key) keys.add(key);
    }
  }
  return keys;
}

export function retainActiveWarningDismissals(dismissed: Set<string>, active: ReadonlySet<string>): Set<string> {
  const retained = new Set([...dismissed].filter((key) => active.has(key)));
  return retained.size === dismissed.size ? dismissed : retained;
}
