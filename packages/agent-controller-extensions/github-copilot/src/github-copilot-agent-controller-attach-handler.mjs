import { CredentialStoreError } from "@mrp/credential-store";
import {
  createGitHubCopilotAgentControllerBootstrap,
  parseGitHubCopilotAgentControllerBootstrap,
} from "./agent-controller-bootstrap.mjs";
import { AgentControllerConnectionError } from "./errors/agent-controller-connection-error.mjs";
import {
  GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION,
} from "./extension-manifest.mjs";

const AGENT_CONTROLLER_PAIRING_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Resolves requested or startup attachment inputs and opens the same validated adapter connection. */
export class GitHubCopilotAgentControllerAttachHandler {
  #profileManager;
  #credentialResolver;
  #connectAgentController;

  constructor({ profileManager, credentialResolver, connectAgentController }) {
    this.#profileManager = profileManager;
    this.#credentialResolver = credentialResolver;
    this.#connectAgentController = connectAgentController;
  }

  /**
   * Handles requested attachment when setup needs an already-running extension process to
   * connect immediately. The tool request supplies the host bootstrap, and both the invocation
   * session and requested controller session must match the SDK-joined session.
   */
  async requestAttachHandler({ args, invocationSessionId, joinedSessionId }) {
    const bootstrap = parseGitHubCopilotAgentControllerBootstrap(args);
    if (!bootstrap.success) {
      return this.#rejected(bootstrap.code, bootstrap.message);
    }

    if (!joinedSessionId || invocationSessionId !== joinedSessionId) {
      return {
        resultType: "failure",
        error: "The extension is not attached to the invoking agent controller session.",
        textResultForLlm: JSON.stringify({
          status: "failed",
          code: "agent_controller_session_unavailable",
        }),
      };
    }

    return this.#connectValidatedHost(bootstrap.data, joinedSessionId);
  }

  /**
   * Handles startup attachment when Copilot starts or recycles the extension process without a
   * new tool request. The joined session resolves exactly one previously approved profile host;
   * no match remains inactive and multiple matches fail closed.
   */
  async startUpAttachHandler(joinedSessionId) {
    if (!joinedSessionId) {
      return {
        status: "agent_controller_session_unavailable",
      };
    }

    const configuredHostResolution = await this.#resolveConfiguredHost(joinedSessionId);
    switch (configuredHostResolution.status) {
      case "not_configured":
      case "ambiguous_configuration":
        return configuredHostResolution;
      case "resolved":
        break;
    }

    const { profile, host } = configuredHostResolution;
    const bootstrap = parseGitHubCopilotAgentControllerBootstrap(
      createGitHubCopilotAgentControllerBootstrap({
        appId: profile.appId,
        hostId: host.hostId,
        relayUrl: profile.connection.relayUrl,
        agentControllerSessionId: host.agentController.agentControllerSessionId,
        credentialRef: host.agentController.credentialRef,
      }),
    );
    if (!bootstrap.success) {
      return this.#rejected(bootstrap.code, bootstrap.message);
    }

    return this.#connectValidatedHost(bootstrap.data, joinedSessionId);
  }

  async #resolveConfiguredHost(joinedSessionId) {
    const profileEntries = await this.#profileManager.listAppProfiles();
    const profiles = await Promise.all(
      profileEntries
        .filter((entry) => entry.status === "ready")
        .map((entry) => this.#profileManager.getAppProfile(entry.app.appId)),
    );
    const matchingHosts = profiles.flatMap((profile) =>
      (profile.automation?.hosts ?? [])
        .filter(
          (host) =>
            host.type === "github-copilot-app" &&
            host.agentController.extensionId === GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID &&
            host.agentController.agentControllerSessionId === joinedSessionId,
        )
        .map((host) => ({ profile, host })),
    );

    switch (matchingHosts.length) {
      case 0:
        return { status: "not_configured" };
      case 1:
        return {
          status: "resolved",
          ...matchingHosts[0],
        };
      default:
        return { status: "ambiguous_configuration" };
    }
  }

  /**
   * Performs the shared credential resolution and authenticated adapter connection after either
   * trigger has produced a validated host bootstrap.
   */
  async #connectValidatedHost(bootstrap, joinedSessionId) {
    if (bootstrap.agentControllerSessionId !== joinedSessionId) {
      return this.#rejected(
        "agent_controller_session_mismatch",
        "The requested agent controller session does not match the extension session.",
      );
    }

    let pairingSecret;
    try {
      pairingSecret = await this.#credentialResolver(bootstrap.credentialRef);
      if (typeof pairingSecret !== "string" || !AGENT_CONTROLLER_PAIRING_SECRET_PATTERN.test(pairingSecret)) {
        return this.#failed(
          "agent_controller_credential_invalid",
          "The agent controller pairing credential is not a valid 32-byte base64url secret.",
        );
      }
    } catch (error) {
      if (!(error instanceof CredentialStoreError)) {
        throw error;
      }
      return this.#failed(this.#mapCredentialFailureCode(error.code), error.message);
    }

    try {
      await this.#connectAgentController({
        endpoint: bootstrap.adapterEndpoint,
        scope: {
          appId: bootstrap.appId,
          hostId: bootstrap.hostId,
          agentControllerSessionId: joinedSessionId,
        },
        pairingSecret,
      });
    } catch (error) {
      if (!(error instanceof AgentControllerConnectionError)) {
        throw error;
      }
      return this.#failed("agent_controller_connection_failed", error.message);
    }

    return {
      resultType: "success",
      textResultForLlm: JSON.stringify({
        status: "attached",
        protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION,
        extensionId: GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
        tool: GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
        appId: bootstrap.appId,
        hostId: bootstrap.hostId,
        agentControllerSessionId: joinedSessionId,
      }),
    };
  }

  #mapCredentialFailureCode(code) {
    switch (code) {
      case "credential_not_found":
        return "agent_controller_credential_not_found";
      case "invalid_credential_ref":
      case "credential_value_invalid":
        return "agent_controller_credential_invalid";
      case "unsupported_platform":
      case "credential_store_unavailable":
        return "agent_controller_credential_store_unavailable";
      default:
        throw new Error(`Unsupported credential-store error code: ${code}`);
    }
  }

  #failed(code, message) {
    return {
      resultType: "failure",
      error: message,
      textResultForLlm: JSON.stringify({
        status: "failed",
        code,
      }),
    };
  }

  #rejected(code, message) {
    return {
      resultType: "rejected",
      error: message,
      textResultForLlm: JSON.stringify({
        status: "rejected",
        code,
      }),
    };
  }
}
