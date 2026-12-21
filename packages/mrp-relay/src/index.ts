import { assertApiKey, validateApiKey } from "./auth/auth-utils.js";
import { ConsumerRegistry } from "./relay/consumer-registry.js";
import { CompositeSceneManager } from "./relay/composite-scene-manager.js";
import { SessionManager } from "./relay/session-manager.js";
import { createRelayToolHandlers } from "./tools/relay-tool-handler-utils.js";

export {
  SessionManager,
  ConsumerRegistry,
  CompositeSceneManager,
  createRelayToolHandlers,
  validateApiKey,
  assertApiKey,
};
export * from "./automation/automation-runtime-manager.js";
export * from "./errors/automation/automation-runtime-error.js";
export * from "./setup/preset-ui-ux-designer-agent.js";
export * from "./setup/setup-orchestrator.js";
export * from "./server.js";
export * from "./runtime.js";
export * from "./errors/storage/relay-state-storage-error.js";
export * from "./storage/config.js";
export * from "./storage/in-memory-relay-state-store.js";
export * from "./storage/json-snapshot-relay-state-store.js";
export { RELAY_STATE_SCHEMA_VERSION } from "./types/relay-state-types.js";
export * from "./relay/pending-publication-processor.js";
export type * from "./types/composite-scene-types.js";
export type * from "./types/automation-runtime-types.js";
export type * from "./types/consumer-types.js";
export type * from "./types/relay-state-types.js";
export type * from "./types/runtime-types.js";
export type * from "./types/server-types.js";
export type * from "./types/session-types.js";
export type * from "./types/setup-types.js";
export type * from "./types/storage-types.js";
