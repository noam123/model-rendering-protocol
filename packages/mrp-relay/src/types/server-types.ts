import type { MrpServerRuntime } from "./runtime-types.js";
import type { AutomationControllerRoute } from "./automation-runtime-types.js";

export type ProducerApiKeyMap = Record<string, string[]>;

/** Host, port, authentication, and explicit runtime dependencies for the relay. */
export interface MrpRelayServerOptions {
  host?: string;
  port?: number;
  /** Consumer and unscoped compatibility-tool credentials. */
  apiKeys?: string[];
  /** Producer-scoped publication credentials keyed by the exact producer ID. */
  producerApiKeys?: ProducerApiKeyMap;
  /** Administrator credentials for inventory and canonical deletion. */
  adminApiKeys?: string[];
  /** Stable app-and-host-scoped controller routes hosted on this relay listener. */
  automationControllerRoutes?: AutomationControllerRoute[];
  runtime: MrpServerRuntime;
}
