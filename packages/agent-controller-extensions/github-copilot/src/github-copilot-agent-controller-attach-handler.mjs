import { CredentialStoreError } from "@mrp/credential-store";
import { parseGitHubCopilotAgentControllerBootstrap } from "./agent-controller-bootstrap.mjs";
import { AgentControllerConnectionError } from "./errors/agent-controller-connection-error.mjs";
import {
  GITHUB_COPILOT_AGENT_CONTROLLER_ATTACH_TOOL_NAME,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_ID,
  GITHUB_COPILOT_AGENT_CONTROLLER_EXTENSION_PROTOCOL_VERSION,
} from "./extension-manifest.mjs";

const AGENT_CONTROLLER_PAIRING_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Validates attach requests and authenticates the app-scoped adapter connection. */
export class GitHubCopilotAgentControllerAttachHandler {
  #credentialResolver;
  #connectAgentController;

  constructor({ credentialResolver, connectAgentController }) {
    this.#credentialResolver = credentialResolver;
    this.#connectAgentController = connectAgentController;
  }

  /** Attaches one trusted request from the joined agent controller session. */
  async attach({ args, invocationSessionId, joinedSessionId }) {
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

    if (bootstrap.data.agentControllerSessionId !== joinedSessionId) {
      return this.#rejected(
        "agent_controller_session_mismatch",
        "The requested agent controller session does not match the extension session.",
      );
    }

    let pairingSecret;
    try {
      pairingSecret = await this.#credentialResolver(bootstrap.data.credentialRef);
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
        endpoint: bootstrap.data.adapterEndpoint,
        scope: {
          appId: bootstrap.data.appId,
          hostId: bootstrap.data.hostId,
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
        appId: bootstrap.data.appId,
        hostId: bootstrap.data.hostId,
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
