import type { ConsumerRegistry } from "../relay/consumer-registry.js";
import type { CompositeSceneManager } from "../relay/composite-scene-manager.js";
import type { SessionManager } from "../relay/session-manager.js";
import type { SetupOrchestrator } from "../setup/setup-orchestrator.js";
import type { RelayStateStore } from "./relay-state-types.js";
import type { ToolHandlers } from "./tool-handler-types.js";

export interface CreateMrpServerRuntimeOptions {
  stateStore: RelayStateStore;
}

/** Stateful services composed into one MRP server runtime. */
export interface MrpServerRuntime {
  sessions: SessionManager;
  consumers: ConsumerRegistry;
  composites: CompositeSceneManager;
  handlers: ToolHandlers;
  setup: SetupOrchestrator;
}
