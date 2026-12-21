import { createHmac } from "node:crypto";
import {
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
  GitHubCopilotAgentControllerReceiptEnvelopeSchema,
  GitHubCopilotAgentControllerRunStatusSchema,
} from "@mrp/automation-adapter/github-copilot-agent-controller-wire";
import WebSocket from "ws";
import { AgentControllerConnectionError } from "./errors/agent-controller-connection-error.mjs";

const PROTOCOL_VERSION = 1;
const MAX_CHALLENGE_FUTURE_MS = 30_000;

export { AgentControllerConnectionError };

export class GitHubCopilotAgentControllerConnection {
  #socket;
  #stopped = false;
  #health = { status: "disconnected", reconnectAttempts: 0 };
  #commandQueue = Promise.resolve();
  #pendingRunStatuses = [];

  constructor({
    endpoint,
    scope,
    pairingSecret,
    commandHandler,
    maxReconnectAttempts = 3,
    reconnectDelayMs = (attempt) => Math.min(100 * 2 ** (attempt - 1), 1_000),
    connectTimeoutMs = 5_000,
    now = Date.now,
    sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
  }) {
    if (!isNumericLoopbackEndpoint(endpoint)) {
      throw new AgentControllerConnectionError(
        "invalid_connection_config",
        "Agent controller endpoint must be an approved numeric-loopback WebSocket.",
      );
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(pairingSecret)) {
      throw new AgentControllerConnectionError(
        "invalid_connection_config",
        "Agent controller pairing secret is invalid.",
      );
    }
    if (!Number.isInteger(maxReconnectAttempts) || maxReconnectAttempts < 1 || maxReconnectAttempts > 10) {
      throw new AgentControllerConnectionError(
        "invalid_connection_config",
        "Agent controller reconnect attempts must be between 1 and 10.",
      );
    }
    if (!Number.isInteger(connectTimeoutMs) || connectTimeoutMs < 1 || connectTimeoutMs > 30_000) {
      throw new AgentControllerConnectionError(
        "invalid_connection_config",
        "Agent controller connection timeout must be between 1 and 30000 milliseconds.",
      );
    }
    if (!commandHandler || typeof commandHandler.execute !== "function") {
      throw new AgentControllerConnectionError(
        "invalid_connection_config",
        "Agent controller command handler is required.",
      );
    }
    this.endpoint = endpoint;
    this.scope = scope;
    this.pairingSecret = pairingSecret;
    this.commandHandler = commandHandler;
    this.maxReconnectAttempts = maxReconnectAttempts;
    this.reconnectDelayMs = reconnectDelayMs;
    this.connectTimeoutMs = connectTimeoutMs;
    this.now = now;
    this.sleep = sleep;
  }

  async start() {
    this.#stopped = false;
    await this.#connectWithRetries();
    return this.getHealth();
  }

  getHealth() {
    return { ...this.#health };
  }

  publishRunStatus(status) {
    const envelope = GitHubCopilotAgentControllerRunStatusSchema.parse({
      protocolVersion: PROTOCOL_VERSION,
      messageType: "run_status",
      ...this.scope,
      ...status,
    });
    const socket = this.#socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.#pendingRunStatuses.push(envelope);
      this.#pendingRunStatuses = this.#pendingRunStatuses.slice(-100);
      return;
    }
    socket.send(JSON.stringify(envelope));
  }

  stop() {
    this.#stopped = true;
    this.#socket?.close(1000, "client_stopping");
    this.#socket = undefined;
    this.#health = { status: "stopped", reconnectAttempts: this.#health.reconnectAttempts };
  }

  async #connectWithRetries(continuous = false) {
    let lastError;
    let attempt = 1;
    while (continuous || attempt <= this.maxReconnectAttempts) {
      if (this.#stopped) {
        return;
      }
      this.#health = { status: "connecting", reconnectAttempts: attempt - 1 };
      try {
        const { socket, closed } = await this.#connectOnce();
        this.#socket = socket;
        this.#health = {
          status: "authenticated",
          reconnectAttempts: attempt - 1,
          authenticatedAt: new Date(this.now()).toISOString(),
        };
        void closed.then(() => {
          if (this.#socket === socket && !this.#stopped) {
            this.#socket = undefined;
            this.#health = {
              status: "disconnected",
              reconnectAttempts: this.#health.reconnectAttempts,
              authenticatedAt: this.#health.authenticatedAt,
            };
            void this.#connectWithRetries(true).catch((error) => {
              this.#health = {
                status: "failed",
                reconnectAttempts: this.#health.reconnectAttempts,
                code: error.code ?? "connection_failed",
              };
            });
          }
        });
        return;
      } catch (error) {
        lastError = error;
        if (continuous || attempt < this.maxReconnectAttempts) {
          await this.sleep(this.reconnectDelayMs(Math.min(attempt, this.maxReconnectAttempts)));
        }
      }
      attempt += 1;
    }

    this.#health = {
      status: "failed",
      reconnectAttempts: this.maxReconnectAttempts,
      code: lastError?.code ?? "connection_failed",
    };
    throw lastError;
  }

  #connectOnce() {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(this.endpoint, {
        maxPayload: 16 * 1024,
        perMessageDeflate: false,
      });
      let challengeId;
      const timeout = setTimeout(() => {
        fail(new AgentControllerConnectionError("connection_timeout", "Agent controller authentication timed out."));
      }, this.connectTimeoutMs);
      timeout.unref();

      const fail = (error) => {
        clearTimeout(timeout);
        socket.removeAllListeners();
        socket.terminate();
        reject(
          error instanceof AgentControllerConnectionError
            ? error
            : new AgentControllerConnectionError("connection_failed", "Agent controller connection failed."),
        );
      };

      socket.on("error", fail);
      socket.on("close", (code) => {
        fail(
          code === 1008
            ? new AgentControllerConnectionError("authentication_failed", "Agent controller authentication failed.")
            : new AgentControllerConnectionError("connection_closed", "Agent controller connection closed."),
        );
      });
      socket.on("message", (data, isBinary) => {
        if (isBinary) {
          fail(new AgentControllerConnectionError("invalid_handshake", "Agent controller handshake was invalid."));
          return;
        }

        let message;
        try {
          message = JSON.parse(data.toString());
        } catch {
          fail(new AgentControllerConnectionError("invalid_handshake", "Agent controller handshake was invalid."));
          return;
        }

        if (!challengeId) {
          if (!this.#isValidChallenge(message)) {
            fail(new AgentControllerConnectionError("invalid_challenge", "Agent controller challenge was invalid."));
            return;
          }
          challengeId = message.challengeId;
          socket.send(
            JSON.stringify({
              protocolVersion: PROTOCOL_VERSION,
              messageType: "auth_response",
              challengeId,
              proof: createAuthenticationProof(this.pairingSecret, message),
            }),
          );
          return;
        }

        if (!this.#isValidAccepted(message, challengeId)) {
          fail(new AgentControllerConnectionError("authentication_failed", "Agent controller authentication failed."));
          return;
        }

        clearTimeout(timeout);
        socket.removeAllListeners("error");
        socket.removeAllListeners("close");
        socket.removeAllListeners("message");
        socket.on("error", () => {
          socket.close();
        });
        const closed = new Promise((closedResolve) => {
          socket.once("close", closedResolve);
        });
        socket.on("message", (commandData, commandIsBinary) => {
          this.#commandQueue = this.#commandQueue
            .then(() => this.#receiveCommand(socket, commandData, commandIsBinary))
            .catch(() => {
              socket.close(1011, "command_processing_failed");
            });
        });
        for (const status of this.#pendingRunStatuses.splice(0)) {
          socket.send(JSON.stringify(status));
        }
        resolve({ socket, closed });
      });
    });
  }

  #isValidChallenge(message) {
    return (
      isRecord(message) &&
      message.protocolVersion === PROTOCOL_VERSION &&
      message.messageType === "auth_challenge" &&
      isUuid(message.challengeId) &&
      typeof message.nonce === "string" &&
      /^[A-Za-z0-9_-]{43}$/.test(message.nonce) &&
      typeof message.expiresAt === "string" &&
      Number.isFinite(Date.parse(message.expiresAt)) &&
      Date.parse(message.expiresAt) >= this.now() &&
      Date.parse(message.expiresAt) <= this.now() + MAX_CHALLENGE_FUTURE_MS &&
      message.appId === this.scope.appId &&
      message.hostId === this.scope.hostId &&
      message.agentControllerSessionId === this.scope.agentControllerSessionId
    );
  }

  #isValidAccepted(message, challengeId) {
    return (
      isRecord(message) &&
      message.protocolVersion === PROTOCOL_VERSION &&
      message.messageType === "auth_accepted" &&
      message.challengeId === challengeId &&
      message.appId === this.scope.appId &&
      message.hostId === this.scope.hostId &&
      message.agentControllerSessionId === this.scope.agentControllerSessionId
    );
  }

  async #receiveCommand(socket, data, isBinary) {
    if (isBinary) {
      socket.close(1008, "protocol_violation");
      return;
    }

    let payload;
    try {
      payload = JSON.parse(data.toString());
    } catch {
      socket.close(1008, "protocol_violation");
      return;
    }

    const command = GitHubCopilotAgentControllerCommandEnvelopeSchema.safeParse(payload);
    if (!command.success) {
      socket.close(1008, "protocol_violation");
      return;
    }

    if (
      command.data.appId !== this.scope.appId ||
      command.data.hostId !== this.scope.hostId ||
      command.data.agentControllerSessionId !== this.scope.agentControllerSessionId
    ) {
      this.#sendReceipt(socket, command.data.commandId, {
        status: "rejected",
        code: "scope_mismatch",
        detail: "The command scope does not match this agent controller connection.",
      });
      return;
    }

    if (Date.parse(command.data.expiresAt) < this.now()) {
      this.#sendReceipt(socket, command.data.commandId, {
        status: "rejected",
        code: "stale_command",
        detail: "The agent controller command expired before execution.",
      });
      return;
    }

    const result = await this.commandHandler.execute(command.data.command);
    this.#sendReceipt(socket, command.data.commandId, result);
  }

  #sendReceipt(socket, commandId, result) {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }
    const receipt = GitHubCopilotAgentControllerReceiptEnvelopeSchema.parse({
      protocolVersion: PROTOCOL_VERSION,
      messageType: "receipt",
      commandId,
      ...this.scope,
      ...result,
    });
    socket.send(JSON.stringify(receipt));
  }
}

let activeConnection;

export async function connectGitHubCopilotAgentController(options) {
  activeConnection?.stop();
  const connection = new GitHubCopilotAgentControllerConnection(options);
  activeConnection = connection;
  await connection.start();
  return connection;
}

function createAuthenticationProof(pairingSecret, challenge) {
  return createHmac("sha256", Buffer.from(pairingSecret, "base64url"))
    .update(
      [
        "mrp-agent-controller-auth-v1",
        challenge.challengeId,
        challenge.nonce,
        challenge.expiresAt,
        challenge.appId,
        challenge.hostId,
        challenge.agentControllerSessionId,
      ].join("\n"),
      "utf8",
    )
    .digest("base64url");
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value) {
  return (
    typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function isNumericLoopbackEndpoint(value) {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "ws:" &&
      ["127.0.0.1", "[::1]"].includes(url.hostname) &&
      Boolean(url.port) &&
      /^\/v1\/apps\/[a-z0-9]+(?:-[a-z0-9]+)*\/automation-hosts\/[a-z0-9]+(?:[._-][a-z0-9]+)*\/agent-controller$/.test(
        url.pathname,
      ) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
