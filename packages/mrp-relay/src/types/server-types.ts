import type { MrpServerRuntime } from "./runtime-types.js";

/** Host, port, authentication, and explicit runtime dependencies for the relay. */
export interface MrpRelayServerOptions {
  host?: string;
  port?: number;
  /** When non-empty, publication, compatibility-tool, and WebSocket endpoints require a matching key. */
  apiKeys?: string[];
  /** Administrator credentials for inventory and canonical deletion. */
  adminApiKeys?: string[];
  runtime: MrpServerRuntime;
}
