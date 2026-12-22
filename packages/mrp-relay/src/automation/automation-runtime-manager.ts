import {
  AgentControllerCommandExecutor,
  GitHubCopilotAgentControllerServer,
  GitHubCopilotAutomationCommand,
  GitHubCopilotAutomationStrategy,
  type AutomationHostStrategy,
  type ProducerAutomationBinding,
} from "@mrp/automation-adapter";
import { AppProfileManager, type AppProfile } from "@mrp/app-manager";
import { resolveOsCredential } from "@mrp/credential-store";
import { AutomationRuntimeError } from "../errors/automation/automation-runtime-error.js";
import type {
  AutomationControllerServer,
  AutomationControllerRoute,
  AutomationHostBootstrapInfo,
  AutomationRuntimeManagerOptions,
  AutomationRuntimeStartOptions,
  AutomationRuntimeStartupFailure,
  StartedAutomationRuntime,
} from "../types/automation-runtime-types.js";

const PAIRING_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Discovers app profiles and owns every successfully configured automation-host runtime. */
export class AutomationRuntimeManager {
  private readonly appProfileManager: Pick<AppProfileManager, "listAppProfiles" | "resolveAppProfile">;
  private readonly resolveCredential: (credentialRef: string) => Promise<string>;
  private readonly createControllerServer: NonNullable<AutomationRuntimeManagerOptions["createControllerServer"]>;
  private controllerServers: AutomationControllerServer[] = [];
  private started = false;

  constructor(options: AutomationRuntimeManagerOptions = {}) {
    this.appProfileManager =
      options.appProfileManager ??
      new AppProfileManager({
        ...(options.mrpHome ? { mrpHome: options.mrpHome } : {}),
      });
    this.resolveCredential = options.resolveCredential ?? resolveOsCredential;
    this.createControllerServer =
      options.createControllerServer ?? ((serverOptions) => new GitHubCopilotAgentControllerServer(serverOptions));
  }

  /** Starts configured hosts across all valid app profiles without coupling the relay to one app. */
  public async start(options: AutomationRuntimeStartOptions = {}): Promise<StartedAutomationRuntime> {
    if (this.started) {
      throw new AutomationRuntimeError("already_started", "The automation runtime is already started.");
    }

    this.started = true;
    const bindings: ProducerAutomationBinding[] = [];
    const strategies: AutomationHostStrategy[] = [];
    const hosts: AutomationHostBootstrapInfo[] = [];
    const controllerRoutes: AutomationControllerRoute[] = [];
    const failures: AutomationRuntimeStartupFailure[] = [];

    try {
      const entries = await this.appProfileManager.listAppProfiles();
      for (const entry of entries) {
        if (entry.status === "invalid") {
          failures.push({
            appId: entry.appId,
            code: "invalid_profile",
            detail: entry.message,
          });
          continue;
        }

        const startedProfile = await this.startProfile(entry.app.appId, options.controllerEndpointBaseUrl);
        if ("failure" in startedProfile) {
          failures.push(startedProfile.failure);
          continue;
        }
        bindings.push(...startedProfile.runtime.bindings);
        strategies.push(...startedProfile.runtime.strategies);
        hosts.push(...startedProfile.runtime.hosts);
        controllerRoutes.push(...startedProfile.runtime.controllerRoutes);
      }

      return { bindings, strategies, hosts, controllerRoutes, failures };
    } catch (error) {
      const rollbackErrors = await this.stopControllerServers();
      this.started = false;
      throw new AutomationRuntimeError("start_failed", "Automation runtime discovery could not complete.", {
        cause: rollbackErrors.length > 0 ? new AggregateError([error, ...rollbackErrors]) : error,
      });
    }
  }

  /** Stops every started controller server and releases the selected app runtime. */
  public async stop(): Promise<void> {
    const stopErrors = await this.stopControllerServers();
    this.started = false;
    if (stopErrors.length > 0) {
      throw new AutomationRuntimeError("stop_failed", "One or more automation hosts could not stop cleanly.", {
        cause: new AggregateError(stopErrors),
      });
    }
  }

  /** Reloads validated app-scoped bindings without restarting controller connections. */
  public async loadBindings(appId: string): Promise<ProducerAutomationBinding[]> {
    const { profile } = await this.appProfileManager.resolveAppProfile(appId);
    return mapProfileBindings(profile);
  }

  private async stopControllerServers(): Promise<unknown[]> {
    const servers = this.controllerServers.reverse();
    this.controllerServers = [];
    return this.stopServers(servers);
  }

  private async startProfile(
    appId: string,
    controllerEndpointBaseUrl?: string,
  ): Promise<{ runtime: Omit<StartedAutomationRuntime, "failures"> } | { failure: AutomationRuntimeStartupFailure }> {
    const profileServers: AutomationControllerServer[] = [];
    const bindings: ProducerAutomationBinding[] = [];
    const strategies: AutomationHostStrategy[] = [];
    const hosts: AutomationHostBootstrapInfo[] = [];
    const controllerRoutes: AutomationControllerRoute[] = [];

    try {
      const { profile } = await this.appProfileManager.resolveAppProfile(appId);
      if (!profile.automation) {
        return { runtime: { bindings, strategies, hosts, controllerRoutes } };
      }

      for (const host of profile.automation.hosts) {
        const pairingSecret = await this.resolveCredential(host.agentController.credentialRef);
        if (!PAIRING_SECRET_PATTERN.test(pairingSecret)) {
          throw new AutomationRuntimeError(
            "invalid_pairing_secret",
            `The pairing credential for automation host '${host.hostId}' is invalid.`,
            { appId: profile.appId, hostId: host.hostId },
          );
        }

        const server = this.createControllerServer({
          scope: {
            appId: profile.appId,
            hostId: host.hostId,
            agentControllerSessionId: host.agentController.agentControllerSessionId,
          },
          pairingSecret,
        });
        const endpoint = controllerEndpointBaseUrl
          ? createStableControllerEndpoint(controllerEndpointBaseUrl, profile.appId, host.hostId)
          : undefined;
        if (endpoint && (!server.startEmbedded || !server.acceptConnection)) {
          throw new AutomationRuntimeError(
            "start_failed",
            `Automation host '${host.hostId}' does not support relay-owned controller routing.`,
            { appId: profile.appId, hostId: host.hostId },
          );
        }
        const startedServer = endpoint ? await server.startEmbedded!(endpoint) : await server.start();
        profileServers.push(server);
        if (endpoint) {
          controllerRoutes.push({
            appId: profile.appId,
            hostId: host.hostId,
            displayName: "GHCP Controller",
            acceptConnection: (socket) => server.acceptConnection!(socket),
            getHealth: () => server.getHealth(),
            subscribeRunStatus: (listener) => server.subscribeRunStatus?.(listener) ?? (() => {}),
            stopMonitoring: async (status) => {
              await server.sendCommand({
                type: "stop_monitoring",
                eventId: status.eventId,
                producerId: status.producerId,
                sceneId: status.sceneId,
                fragmentId: status.fragmentId,
                targetVersion: status.targetVersion,
                runId: status.runId,
                executionSessionId: status.executionSessionId,
              });
            },
          });
        }

        const executor = new AgentControllerCommandExecutor(server, {
          run_automation: () => new GitHubCopilotAutomationCommand(),
        });
        strategies.push(new GitHubCopilotAutomationStrategy(profile.appId, host.hostId, executor));
        hosts.push({
          appId: profile.appId,
          hostId: host.hostId,
          agentControllerSessionId: host.agentController.agentControllerSessionId,
          extensionId: host.agentController.extensionId,
          adapterEndpoint: startedServer.endpoint,
          credentialRef: host.agentController.credentialRef,
          health: server.getHealth().status,
        });
      }

      bindings.push(...mapProfileBindings(profile));
      this.controllerServers.push(...profileServers);
      return { runtime: { bindings, strategies, hosts, controllerRoutes } };
    } catch (error) {
      const rollbackErrors = await this.stopServers(profileServers.reverse());
      const runtimeError =
        error instanceof AutomationRuntimeError
          ? error
          : new AutomationRuntimeError("start_failed", `The automation runtime for app '${appId}' could not start.`, {
              appId,
              cause: error,
            });
      return {
        failure: {
          appId,
          code: runtimeError.code === "invalid_pairing_secret" ? "invalid_pairing_secret" : "start_failed",
          detail:
            rollbackErrors.length > 0
              ? `The automation runtime for app '${appId}' failed and did not roll back cleanly.`
              : runtimeError.message,
        },
      };
    }
  }

  private async stopServers(servers: AutomationControllerServer[]): Promise<unknown[]> {
    const results = await Promise.allSettled(servers.map((server) => server.stop()));
    return results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason);
  }
}

function mapProfileBindings(profile: AppProfile): ProducerAutomationBinding[] {
  return (profile.automation?.bindings ?? []).map((binding) => ({
    appId: profile.appId,
    producerId: binding.producerId,
    hostId: binding.hostId,
    automationId: binding.automationId,
    allowedActions: [...binding.allowedActions],
  }));
}

function createStableControllerEndpoint(baseUrl: string, appId: string, hostId: string): string {
  const url = new URL(baseUrl);
  if (
    url.protocol !== "ws:" ||
    !["127.0.0.1", "[::1]"].includes(url.hostname) ||
    !url.port ||
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new AutomationRuntimeError(
      "start_failed",
      "The automation controller endpoint base must be a numeric-loopback WebSocket origin.",
    );
  }
  url.pathname =
    `/v1/apps/${encodeURIComponent(appId)}` + `/automation-hosts/${encodeURIComponent(hostId)}/agent-controller`;
  return url.href;
}
