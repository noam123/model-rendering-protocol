import type { RelayStateStore } from "./relay-state-types.js";

export type RelayStorageMode = "durable" | "ephemeral";
export type RelayStateCommitOutcome = "not_committed" | "uncertain";

export interface ConfiguredRelayStateStore {
  mode: RelayStorageMode;
  store: RelayStateStore;
}

export interface JsonSnapshotRelayStateStoreOptions {
  mrpHome?: string;
}
