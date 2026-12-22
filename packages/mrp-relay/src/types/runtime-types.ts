import type { AutomationAdapter, AutomationHostStrategy, ProducerAutomationBinding } from "@mrp/automation-adapter";
import type { PublicationOutbox } from "@mrp/producer-sdk";
import type { ConsumerRegistry } from "../relay/consumer-registry.js";
import type { CompositeSceneManager } from "../relay/composite-scene-manager.js";
import type { PendingPublicationProcessor } from "../relay/pending-publication-processor.js";
import type { SessionManager } from "../relay/session-manager.js";
import type { SetupOrchestrator } from "../setup/setup-orchestrator.js";
import type { RelayStateStore } from "./relay-state-types.js";
import type { ToolHandlers } from "./tool-handler-types.js";

export interface CreateMrpServerRuntimeOptions {
  stateStore: RelayStateStore;
  publicationOutbox?: PublicationOutbox;
  automationBindings?: ProducerAutomationBinding[];
  automationStrategies?: AutomationHostStrategy[];
  automationBindingLoader?: (appId: string) => Promise<ProducerAutomationBinding[]>;
}

/** Stateful services composed into one MRP server runtime. */
export interface MrpServerRuntime {
  sessions: SessionManager;
  consumers: ConsumerRegistry;
  composites: CompositeSceneManager;
  handlers: ToolHandlers;
  pendingPublications?: PendingPublicationProcessor;
  automationAdapter?: AutomationAdapter;
  reloadAutomationBindings?: (
    appId: string,
    producerId?: string,
  ) => Promise<{
    bindingCount: number;
    bindingConfigured?: boolean;
  }>;
  setup: SetupOrchestrator;
}
