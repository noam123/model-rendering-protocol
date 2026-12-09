import type { RelayStateStore, StoredRelayApp } from "../types/relay-state-types.js";
import { cloneStoredRelayApp } from "./relay-state-utils.js";

/** Ephemeral relay state store for tests and explicitly disposable runtimes. */
export class InMemoryRelayStateStore implements RelayStateStore {
  private readonly apps = new Map<string, StoredRelayApp>();

  constructor(initialApps: StoredRelayApp[] = []) {
    for (const app of initialApps) {
      this.apps.set(app.appId, cloneStoredRelayApp(app));
    }
  }

  /** Loads isolated copies of all retained apps. */
  public async loadApps(): Promise<StoredRelayApp[]> {
    return [...this.apps.values()].map(cloneStoredRelayApp);
  }

  /** Replaces the retained snapshot for one app. */
  public async commitApp(app: StoredRelayApp): Promise<void> {
    this.apps.set(app.appId, cloneStoredRelayApp(app));
  }
}
