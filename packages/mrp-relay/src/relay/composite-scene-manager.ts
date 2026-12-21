import type {
  CompositeSceneConfiguration,
  InteractionDescriptor,
  KeyFrame,
  SceneFragmentInventoryEntry,
  SceneFragmentUpdate,
} from "@mrp/core";
import { RelayStateStorageError } from "../errors/storage/relay-state-storage-error.js";
import {
  RELAY_STATE_SCHEMA_VERSION,
  type RelayStateStore,
  type StoredRelayApp,
  type StoredRelayFragment,
  type StoredRelayScene,
} from "../types/relay-state-types.js";
import type { CompositeSceneRecord } from "../types/composite-scene-types.js";
import {
  applyFragmentMetadata,
  applyFragmentStatus,
  assertUniqueElementIds,
  configurationMatches,
  resolveFragmentStatus,
} from "./composite-scene-utils.js";

export interface FragmentPublication {
  appId: string;
  sceneId: string;
  fragmentId: string;
  producerId: string;
  version: number;
  publishedAt: string;
}

/**
 * Atomically composes independently owned producer fragments into one MRP scene.
 * Canonical mutations are committed through the configured state store before becoming live.
 */
export class CompositeSceneManager {
  private readonly scenes = new Map<string, CompositeSceneRecord>();
  private readonly publicationListeners = new Set<(publication: FragmentPublication) => void>();
  private initialization?: Promise<void>;
  private mutationTail: Promise<void> = Promise.resolve();

  constructor(private readonly stateStore: RelayStateStore) {}

  public subscribePublications(listener: (publication: FragmentPublication) => void): () => void {
    this.publicationListeners.add(listener);
    return () => this.publicationListeners.delete(listener);
  }

  /** Restores canonical snapshots exactly once before state is read or mutated. */
  public async initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.restore();
    }
    await this.initialization;
  }

  private sceneKey(appId: string, sceneId: string): string {
    return JSON.stringify([appId, sceneId]);
  }

  /**
   * Inserts or replaces one producer-owned fragment and returns the complete scene keyframe.
   */
  public async upsertFragment(
    configuration: CompositeSceneConfiguration,
    update: SceneFragmentUpdate,
  ): Promise<KeyFrame> {
    await this.initialize();
    return this.runSerializedMutation(async () => {
      const existingRecord = this.getMatchingRecord(configuration);
      const previous = existingRecord?.fragments.get(update.fragmentId);
      if (previous && previous.producerId !== update.producerId) {
        throw new Error(`fragment '${update.fragmentId}' is owned by producer '${previous.producerId}'`);
      }

      const retainedStatus = update.status ?? (update.elements === undefined ? previous?.status : undefined);
      const successfulDataUpdate =
        update.elements !== undefined && (update.status === undefined || update.status.state === "ready");
      const now = new Date().toISOString();
      const lastSuccessfulAt = successfulDataUpdate ? now : previous?.lastSuccessfulAt;
      const dataAsOf = update.dataAsOf ?? (update.elements === undefined ? previous?.dataAsOf : undefined);
      const fragment: StoredRelayFragment = {
        fragmentId: update.fragmentId,
        producerId: update.producerId,
        label: update.label,
        ...(update.interactions ? { interactions: update.interactions } : {}),
        ...(dataAsOf ? { dataAsOf } : {}),
        elements: update.elements ?? previous?.elements ?? [],
        ...(retainedStatus ? { status: retainedStatus } : {}),
        ...(lastSuccessfulAt ? { lastSuccessfulAt } : {}),
        version: (previous?.version ?? 0) + 1,
        lastPublishedAt: now,
      };

      const nextFragments = new Map(existingRecord?.fragments ?? []);
      nextFragments.set(fragment.fragmentId, fragment);
      const candidateRecord: CompositeSceneRecord = {
        configuration: existingRecord?.configuration ?? configuration,
        fragments: nextFragments,
        updatedAt: now,
        ...(existingRecord?.latestFrame ? { latestFrame: existingRecord.latestFrame } : {}),
      };
      const frame = this.createFrame(candidateRecord);
      candidateRecord.latestFrame = frame;
      await this.commitCandidate(configuration.appId, configuration.sceneId, candidateRecord);
      for (const listener of this.publicationListeners) {
        listener({
          appId: configuration.appId,
          sceneId: configuration.sceneId,
          fragmentId: fragment.fragmentId,
          producerId: fragment.producerId,
          version: fragment.version,
          publishedAt: fragment.lastPublishedAt,
        });
      }
      return frame;
    });
  }

  /** Returns the latest composed keyframe for reconnect replay. */
  public getLatestFrame(appId: string, sceneId: string): KeyFrame | undefined {
    return this.scenes.get(this.sceneKey(appId, sceneId))?.latestFrame;
  }

  /** Resolves the producer and declared actions for one fragment or element target. */
  public resolveInteractionTarget(
    appId: string,
    sceneId: string,
    target: { fragmentId?: string; elementId?: string },
  ): { producerId: string; fragmentId: string; fragmentVersion: number; interactions: InteractionDescriptor[] } | undefined {
    const record = this.scenes.get(this.sceneKey(appId, sceneId));
    if (!record) {
      return undefined;
    }
    if (target.fragmentId) {
      const fragment = record.fragments.get(target.fragmentId);
      return fragment
        ? {
            producerId: fragment.producerId,
            fragmentId: fragment.fragmentId,
            fragmentVersion: fragment.version,
            interactions: fragment.interactions ?? [],
          }
        : undefined;
    }
    if (!target.elementId) {
      return undefined;
    }
    for (const fragment of record.fragments.values()) {
      const element = fragment.elements.find((candidate) => candidate.id === target.elementId);
      if (element) {
        return {
          producerId: fragment.producerId,
          fragmentId: fragment.fragmentId,
          fragmentVersion: fragment.version,
          interactions: element.interactions ?? [],
        };
      }
    }
    return undefined;
  }

  /** Returns metadata-only inventory without exposing fragment element payloads. */
  public listFragments(filters: { appId?: string; sceneId?: string } = {}): SceneFragmentInventoryEntry[] {
    return [...this.scenes.values()]
      .filter(
        ({ configuration }) =>
          (!filters.appId || configuration.appId === filters.appId) &&
          (!filters.sceneId || configuration.sceneId === filters.sceneId),
      )
      .flatMap((record) =>
        [...record.fragments.values()].map((fragment) => ({
          appId: record.configuration.appId,
          sceneId: record.configuration.sceneId,
          ...this.createFragmentDescriptor(fragment),
        })),
      )
      .sort(
        (left, right) =>
          left.appId.localeCompare(right.appId) ||
          left.sceneId.localeCompare(right.sceneId) ||
          left.fragmentId.localeCompare(right.fragmentId),
      );
  }

  /**
   * Atomically removes one retained fragment and returns the recomposed scene keyframe.
   * The scene shell remains available when its final fragment is removed.
   */
  public async deleteFragment(
    appId: string,
    sceneId: string,
    fragmentId: string,
    expectedVersion?: number,
  ): Promise<KeyFrame | undefined> {
    await this.initialize();
    return this.runSerializedMutation(async () => {
      const record = this.scenes.get(this.sceneKey(appId, sceneId));
      const fragment = record?.fragments.get(fragmentId);
      if (!record || !fragment) {
        return undefined;
      }
      if (expectedVersion !== undefined && fragment.version !== expectedVersion) {
        throw new Error(
          `fragment '${fragmentId}' version conflict (expected ${expectedVersion}, current ${fragment.version})`,
        );
      }
      const nextFragments = new Map(record.fragments);
      nextFragments.delete(fragmentId);
      const candidateRecord: CompositeSceneRecord = {
        configuration: record.configuration,
        fragments: nextFragments,
        updatedAt: new Date().toISOString(),
        ...(record.latestFrame ? { latestFrame: record.latestFrame } : {}),
      };
      const frame = this.createFrame(candidateRecord);
      candidateRecord.latestFrame = frame;
      await this.commitCandidate(appId, sceneId, candidateRecord);
      return frame;
    });
  }

  public async close(): Promise<void> {
    await this.stateStore.close?.();
  }

  /** Rebuilds fresh transport keyframes from persisted canonical fragments. */
  private async restore(): Promise<void> {
    const apps = await this.stateStore.loadApps();
    for (const app of apps) {
      for (const scene of app.scenes) {
        const configuration: CompositeSceneConfiguration = {
          appId: app.appId,
          sceneId: scene.sceneId,
          label: scene.label,
          layout: scene.layout,
          ...(scene.style ? { style: scene.style } : {}),
        };
        const record: CompositeSceneRecord = {
          configuration,
          fragments: new Map(scene.fragments.map((fragment) => [fragment.fragmentId, fragment])),
          updatedAt: scene.updatedAt,
        };
        record.latestFrame = this.createFrame(record);
        this.scenes.set(this.sceneKey(app.appId, scene.sceneId), record);
      }
    }
  }

  private getMatchingRecord(configuration: CompositeSceneConfiguration): CompositeSceneRecord | undefined {
    const existing = this.scenes.get(this.sceneKey(configuration.appId, configuration.sceneId));
    if (existing && !configurationMatches(existing.configuration, configuration)) {
      throw new Error(
        `composite scene '${configuration.appId}/${configuration.sceneId}' configuration does not match its original definition`,
      );
    }
    return existing;
  }

  private createStoredApp(appId: string, replacement: CompositeSceneRecord): StoredRelayApp {
    const replacementKey = this.sceneKey(replacement.configuration.appId, replacement.configuration.sceneId);
    const records = [...this.scenes.entries()]
      .filter(([, record]) => record.configuration.appId === appId)
      .filter(([key]) => key !== replacementKey)
      .map(([, record]) => record);
    records.push(replacement);
    return {
      schemaVersion: RELAY_STATE_SCHEMA_VERSION,
      appId,
      scenes: records
        .sort((left, right) => left.configuration.sceneId.localeCompare(right.configuration.sceneId))
        .map((record) => this.createStoredScene(record)),
    };
  }

  private createStoredScene(record: CompositeSceneRecord): StoredRelayScene {
    return {
      sceneId: record.configuration.sceneId,
      label: record.configuration.label,
      updatedAt: record.updatedAt,
      layout: record.configuration.layout,
      ...(record.configuration.style ? { style: record.configuration.style } : {}),
      fragments: [...record.fragments.values()],
    };
  }

  /** Persists a candidate before exposing it, preserving uncertain rename outcomes. */
  private async commitCandidate(appId: string, sceneId: string, candidateRecord: CompositeSceneRecord): Promise<void> {
    try {
      await this.stateStore.commitApp(this.createStoredApp(appId, candidateRecord));
    } catch (error) {
      if (error instanceof RelayStateStorageError && error.commitOutcome === "uncertain") {
        this.scenes.set(this.sceneKey(appId, sceneId), candidateRecord);
      }
      throw error;
    }
    this.scenes.set(this.sceneKey(appId, sceneId), candidateRecord);
  }

  private createFrame(record: CompositeSceneRecord): KeyFrame {
    const fragments = [...record.fragments.values()];
    const renderedFragments = fragments.map((fragment) => {
      const fragmentWithMetadata = {
        ...fragment,
        elements: applyFragmentMetadata(fragment),
      };
      return {
        fragmentId: fragment.fragmentId,
        fragment: fragmentWithMetadata,
        elements: applyFragmentStatus(fragmentWithMetadata),
      };
    });
    assertUniqueElementIds(renderedFragments);
    return {
      messageType: "frame",
      frameType: "key",
      sequence: Math.max((record.latestFrame?.sequence ?? 0) + 1, Date.now()),
      timestamp: new Date().toISOString(),
      appId: record.configuration.appId,
      sceneId: record.configuration.sceneId,
      scene: {
        label: record.configuration.label,
        updatedAt: record.updatedAt,
        elements: renderedFragments.flatMap(({ elements }) => elements),
        fragments: renderedFragments.map(({ fragment }) => this.createFragmentDescriptor(fragment)),
        layout: record.configuration.layout,
        ...(record.configuration.style ? { style: record.configuration.style } : {}),
      },
    };
  }

  private createFragmentDescriptor(fragment: StoredRelayFragment): import("@mrp/core").SceneFragmentDescriptor {
    const descriptor: import("@mrp/core").SceneFragmentDescriptor = {
      fragmentId: fragment.fragmentId,
      producerId: fragment.producerId,
      label: fragment.label,
      elementIds: fragment.elements.map((element) => element.id),
      ...(fragment.interactions ? { interactions: fragment.interactions } : {}),
      version: fragment.version,
      lastPublishedAt: fragment.lastPublishedAt,
    };
    if (fragment.lastSuccessfulAt) {
      descriptor.lastSuccessfulAt = fragment.lastSuccessfulAt;
    }
    if (fragment.dataAsOf) {
      descriptor.dataAsOf = fragment.dataAsOf;
    }
    const status = resolveFragmentStatus(fragment);
    if (status) {
      descriptor.status = status;
    }
    return descriptor;
  }

  /**
   * Runs mutations one at a time so concurrent publishers cannot overwrite
   * candidates built from the same stale app snapshot.
   */
  private async runSerializedMutation<T>(action: () => Promise<T>): Promise<T> {
    const previous = this.mutationTail;
    let release: (() => void) | undefined;
    this.mutationTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await action();
    } finally {
      release?.();
    }
  }
}
