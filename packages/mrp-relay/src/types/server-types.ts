import type { MrpServerRuntime } from "./runtime-types.js";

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
  runtime: MrpServerRuntime;
}
