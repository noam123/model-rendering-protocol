import { InMemoryRelayStateStore } from "./in-memory-relay-state-store.js";
import { JsonSnapshotRelayStateStore } from "./json-snapshot-relay-state-store.js";
import type { ConfiguredRelayStateStore } from "../types/storage-types.js";

/** Resolves the relay's explicit durable or ephemeral storage configuration. */
export function createConfiguredRelayStateStore(
  environment: NodeJS.ProcessEnv = process.env,
): ConfiguredRelayStateStore {
  const mode = environment.MRP_RELAY_STORAGE_MODE?.trim() || "durable";
  switch (mode) {
    case "ephemeral":
      return {
        mode,
        store: new InMemoryRelayStateStore(),
      };
    case "durable":
      return {
        mode,
        store: new JsonSnapshotRelayStateStore({
          ...(environment.MRP_HOME ? { mrpHome: environment.MRP_HOME } : {}),
        }),
      };
    default:
      throw new Error(`invalid MRP_RELAY_STORAGE_MODE '${environment.MRP_RELAY_STORAGE_MODE ?? ""}'`);
  }
}
