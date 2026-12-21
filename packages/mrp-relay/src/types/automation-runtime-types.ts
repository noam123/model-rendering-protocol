import type {
  AgentControllerCommandSender,
  AutomationHostStrategy,
  GitHubCopilotAgentControllerServerHealth,
  GitHubCopilotAgentControllerRunStatus,
  GitHubCopilotAgentControllerServerOptions,
  ProducerAutomationBinding,
} from "@mrp/automation-adapter";
import type { AppProfileManager } from "@mrp/app-manager";
import type WebSocket from "ws";

/** Lifecycle and command surface required from one configured automation-host controller server. */
export interface AutomationControllerServer extends AgentControllerCommandSender {
  /** Starts a dedicated host-specific listener when relay-owned routing is not used. */
  start(): Promise<{ endpoint: string }>;

  /** Activates the controller on a stable endpoint owned by the relay listener. */
  startEmbedded?(endpoint: string): Promise<{ endpoint: string }>;

  /** Accepts one relay-routed controller WebSocket. */
  acceptConnection?(socket: WebSocket): void;

  /** Stops the listener, active connection, and pending commands owned by this server. */
  stop(): Promise<void>;

  /** Returns a bounded status snapshot that is safe to expose in startup diagnostics. */
  getHealth(): GitHubCopilotAgentControllerServerHealth;

  subscribeRunStatus?(listener: (status: GitHubCopilotAgentControllerRunStatus) => void): () => void;
}

/** Stable relay-owned route for one app-scoped automation controller. */
export interface AutomationControllerRoute {
  appId: string;
  hostId: string;
  displayName: string;
  acceptConnection(socket: WebSocket): void;
  getHealth(): GitHubCopilotAgentControllerServerHealth;
  subscribeRunStatus(listener: (status: GitHubCopilotAgentControllerRunStatus) => void): () => void;
  stopMonitoring?(status: GitHubCopilotAgentControllerRunStatus): Promise<void>;
}

/** Network composition supplied when starting all discovered automation runtimes. */
export interface AutomationRuntimeStartOptions {
  /** Stable numeric-loopback relay origin, for example `ws://127.0.0.1:47821`. */
  controllerEndpointBaseUrl?: string;
}

/**
 * Dependencies used to compose automation-host runtimes.
 *
 * Production startup normally supplies only `mrpHome`. The injectable collaborators allow
 * lifecycle, credential, and rollback behavior to be tested without accessing a user's
 * profile directory or operating-system credential store.
 */
export interface AutomationRuntimeManagerOptions {
  /** Root MRP directory containing the app profiles discovered at startup. */
  mrpHome?: string;

  /** Validated app-profile discovery and resolution surface; primarily replaced by focused tests. */
  appProfileManager?: Pick<AppProfileManager, "listAppProfiles" | "resolveAppProfile">;

  /** Resolves an opaque credential reference to an in-memory pairing secret. */
  resolveCredential?: (credentialRef: string) => Promise<string>;

  /** Creates one isolated controller server for a configured automation host. */
  createControllerServer?: (options: GitHubCopilotAgentControllerServerOptions) => AutomationControllerServer;
}

/**
 * Non-secret attachment information for one started automation host.
 *
 * This structure may be logged or shown during manual controller attachment. It contains the
 * opaque credential reference but never the resolved pairing secret.
 */
export interface AutomationHostBootstrapInfo {
  /** App profile that owns the host connection and its automation authority. */
  appId: string;

  /** Host-instance identifier unique within the owning app profile. */
  hostId: string;

  /** Visible GitHub Copilot controller session expected to attach to this server. */
  agentControllerSessionId: string;

  /** Logical extension package expected to perform the attachment. */
  extensionId: string;

  /** Stable numeric-loopback WebSocket endpoint owned by the relay listener. */
  adapterEndpoint: string;

  /** Opaque operating-system credential locator shared with the controller extension. */
  credentialRef: string;

  /** Bounded listener or connection status at the time this information was produced. */
  health: GitHubCopilotAgentControllerServerHealth["status"];
}

/** Sanitized failure for one app whose automation runtime could not be started. */
export interface AutomationRuntimeStartupFailure {
  /** App profile that could not contribute automation bindings and strategies. */
  appId: string;

  /** Stable operational classification suitable for startup diagnostics. */
  code: "invalid_profile" | "invalid_pairing_secret" | "start_failed";

  /** Bounded explanation that never contains the pairing secret or raw internal diagnostics. */
  detail: string;
}

/** Adapter inputs, attachment information, and isolated failures discovered across all app profiles. */
export interface StartedAutomationRuntime {
  /** App-scoped producer bindings loaded from every successfully started profile. */
  bindings: ProducerAutomationBinding[];

  /** Started host-instance strategies corresponding to every successfully started profile. */
  strategies: AutomationHostStrategy[];

  /** Non-secret bootstrap information for manual extension attachment and diagnostics. */
  hosts: AutomationHostBootstrapInfo[];

  /** App-and-host-scoped controller routes hosted on the relay listener. */
  controllerRoutes: AutomationControllerRoute[];

  /** Profiles skipped because their manifest or automation host runtime was invalid. */
  failures: AutomationRuntimeStartupFailure[];
}
