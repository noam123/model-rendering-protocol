import type { CompositeSceneConfiguration, OperationalStatus, SceneElement } from "@mrp/core";
import type { StoredRelayFragment } from "../types/relay-state-types.js";

export function resolveFragmentStatus(fragment: StoredRelayFragment): OperationalStatus | undefined {
  const status = fragment.status;
  if (!status || status.state === "ready" || status.lastSuccessfulAt || !fragment.lastSuccessfulAt) {
    return status;
  }
  return {
    ...status,
    lastSuccessfulAt: fragment.lastSuccessfulAt,
  };
}

export function applyFragmentStatus(fragment: StoredRelayFragment): SceneElement[] {
  if (fragment.elements.length === 0) {
    const status = resolveFragmentStatus(fragment);
    if (!status || status.state === "ready") {
      return [];
    }
    return [
      {
        type: "text",
        id: `${fragment.fragmentId}.status`,
        content: "No data is currently available from this producer.",
        contentType: "text/plain",
        style: status.state === "error" ? "error" : "warning",
        status,
      },
    ];
  }

  const status = resolveFragmentStatus(fragment);
  if (!status || status.state === "ready") {
    return fragment.elements;
  }
  return fragment.elements.map((element) => ({ ...element, status }));
}

export function applyFragmentMetadata(fragment: StoredRelayFragment): SceneElement[] {
  const dataAsOf = fragment.dataAsOf;
  if (!dataAsOf) {
    return fragment.elements;
  }
  return fragment.elements.map((element) => ({
    ...element,
    metadata: {
      ...element.metadata,
      dataAsOf: element.metadata?.dataAsOf ?? dataAsOf,
    },
  }));
}

export function assertUniqueElementIds(fragments: Array<{ fragmentId: string; elements: SceneElement[] }>): void {
  const owners = new Map<string, string>();
  for (const fragment of fragments) {
    for (const element of fragment.elements) {
      const existingOwner = owners.get(element.id);
      if (existingOwner) {
        throw new Error(
          `composite scene element '${element.id}' is owned by both '${existingOwner}' and '${fragment.fragmentId}'`,
        );
      }
      owners.set(element.id, fragment.fragmentId);
    }
  }
}

export function configurationMatches(
  existing: CompositeSceneConfiguration,
  incoming: CompositeSceneConfiguration,
): boolean {
  return JSON.stringify(existing) === JSON.stringify(incoming);
}
