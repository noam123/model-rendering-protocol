import { AutomationAdapter } from "@mrp/automation-adapter";
import { ConsumerRegistry } from "./relay/consumer-registry.js";
import { CompositeSceneManager } from "./relay/composite-scene-manager.js";
import { PendingPublicationProcessor } from "./relay/pending-publication-processor.js";
import { SessionManager } from "./relay/session-manager.js";
import { PresetUiUxDesignerAgent } from "./setup/preset-ui-ux-designer-agent.js";
import { SetupOrchestrator } from "./setup/setup-orchestrator.js";
import { createRelayToolHandlers } from "./tools/relay-tool-handler-utils.js";
import type { MrpServerRuntime } from "./types/runtime-types.js";
import type { CreateMrpServerRuntimeOptions } from "./types/runtime-types.js";

/** Creates one relay runtime with an explicit persistence dependency. */
export function createMrpServerRuntime(options: CreateMrpServerRuntimeOptions): MrpServerRuntime {
  const sessions = new SessionManager();
  const consumers = new ConsumerRegistry();
  const composites = new CompositeSceneManager(options.stateStore);
  const handlers = createRelayToolHandlers({ sessions, consumers, composites });
  const pendingPublications = options.publicationOutbox
    ? new PendingPublicationProcessor(options.publicationOutbox, handlers)
    : undefined;
  const automationAdapter =
    options.automationBindings || options.automationStrategies
      ? new AutomationAdapter(options.automationBindings ?? [], options.automationStrategies ?? [])
      : undefined;
  const automationBindingLoader = options.automationBindingLoader;
  const reloadAutomationBindings =
    automationAdapter && automationBindingLoader
      ? async (appId: string, producerId?: string): Promise<{ bindingCount: number; bindingConfigured?: boolean }> => {
          const bindings = await automationBindingLoader(appId);
          automationAdapter.setBindingsForApp(appId, bindings);
          return {
            bindingCount: bindings.length,
            ...(producerId ? { bindingConfigured: automationAdapter.hasBinding(appId, producerId) } : {}),
          };
        }
      : undefined;
  const setup = new SetupOrchestrator(new PresetUiUxDesignerAgent());
  return {
    sessions,
    consumers,
    composites,
    handlers,
    ...(pendingPublications ? { pendingPublications } : {}),
    ...(automationAdapter ? { automationAdapter } : {}),
    ...(reloadAutomationBindings ? { reloadAutomationBindings } : {}),
    setup,
  };
}
