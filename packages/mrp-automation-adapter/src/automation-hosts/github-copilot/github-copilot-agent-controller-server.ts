import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import WebSocket, { WebSocketServer } from "ws";
import { GitHubCopilotAgentControllerCommandError } from "../../errors/agent-controller/github-copilot-agent-controller-command-error.js";
import {
  createGitHubCopilotAgentControllerPath,
  GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
} from "./github-copilot-agent-controller-protocol.js";
import {
  GitHubCopilotAgentControllerAuthChallengeSchema,
  GitHubCopilotAgentControllerAuthResponseSchema,
  GitHubCopilotAgentControllerCommandEnvelopeSchema,
  GitHubCopilotAgentControllerReceiptEnvelopeSchema,
  GitHubCopilotAgentControllerRunStatusSchema,
} from "../../types/github-copilot-agent-controller-schemas.js";
import type {
  AgentControllerCommandSender,
  GitHubCopilotAgentControllerAcceptedReceipt,
  GitHubCopilotAgentControllerAuthChallenge,
  GitHubCopilotAgentControllerCommand,
  GitHubCopilotAgentControllerPendingCommand,
  GitHubCopilotAgentControllerServerHealth,
  GitHubCopilotAgentControllerServerOptions,
  GitHubCopilotAgentControllerRunStatus,
} from "../../types/github-copilot-agent-controller-types.js";

const PAIRING_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DEFAULT_CHALLENGE_TTL_MS = 5_000;
const DEFAULT_COMMAND_TTL_MS = 120_000;

/** Hosts one authenticated loopback endpoint for a configured GitHub Copilot agent controller. */
export class GitHubCopilotAgentControllerServer implements AgentControllerCommandSender {
  private readonly host: "127.0.0.1" | "::1";
  private readonly port: number;
  private readonly challengeTtlMs: number;
  private readonly commandTtlMs: number;
  private readonly now: () => number;
  private readonly pendingCommands = new Map<string, GitHubCopilotAgentControllerPendingCommand>();
  private readonly runStatusListeners = new Set<(status: GitHubCopilotAgentControllerRunStatus) => void>();
  private server: Server | undefined;
  private webSocketServer: WebSocketServer | undefined;
  private embeddedEndpoint: string | undefined;
  private activeSocket: WebSocket | undefined;
  private health: GitHubCopilotAgentControllerServerHealth = { status: "stopped" };

  constructor(private readonly options: GitHubCopilotAgentControllerServerOptions) {
    if (!PAIRING_SECRET_PATTERN.test(options.pairingSecret)) {
      throw new Error("pairingSecret must be a 32-byte unpadded base64url value");
    }
    if (options.host && options.host !== "127.0.0.1" && options.host !== "::1") {
      throw new Error("host must be a numeric loopback address");
    }
    if (options.port !== undefined && (!Number.isInteger(options.port) || options.port < 0 || options.port > 65_535)) {
      throw new Error("port must be an integer from 0 through 65535");
    }
    if (
      options.challengeTtlMs !== undefined &&
      (!Number.isInteger(options.challengeTtlMs) || options.challengeTtlMs < 1 || options.challengeTtlMs > 30_000)
    ) {
      throw new Error("challengeTtlMs must be an integer from 1 through 30000");
    }
    if (
      options.commandTtlMs !== undefined &&
      (!Number.isInteger(options.commandTtlMs) || options.commandTtlMs < 1 || options.commandTtlMs > 300_000)
    ) {
      throw new Error("commandTtlMs must be an integer from 1 through 300000");
    }
    this.host = options.host ?? "127.0.0.1";
    this.port = options.port ?? 0;
    this.challengeTtlMs = options.challengeTtlMs ?? DEFAULT_CHALLENGE_TTL_MS;
    this.commandTtlMs = options.commandTtlMs ?? DEFAULT_COMMAND_TTL_MS;
    this.now = options.now ?? Date.now;
  }

  /** Starts the numeric-loopback server and begins accepting one authenticated controller. */
  public async start(): Promise<{ endpoint: string }> {
    if (this.server) {
      throw new Error("GitHub Copilot agent controller server is already started");
    }

    const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
    const controllerPath = createGitHubCopilotAgentControllerPath(this.options.scope.appId, this.options.scope.hostId);
    const server = createServer((_, response) => {
      response.writeHead(404).end();
    });

    server.on("upgrade", (request, socket, head) => {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? this.host}`);
      if (url.pathname !== controllerPath || url.search || url.hash) {
        socket.destroy();
        return;
      }
      webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
        webSocketServer.emit("connection", webSocket, request);
      });
    });
    webSocketServer.on("connection", (socket) => {
      this.acceptConnection(socket);
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.port, this.host, () => {
        server.off("error", reject);
        resolve();
      });
    });

    this.server = server;
    this.webSocketServer = webSocketServer;
    this.health = { status: "listening" };
    const address = server.address() as AddressInfo;
    const endpointHost = this.host === "::1" ? "[::1]" : this.host;
    return {
      endpoint: `ws://${endpointHost}:${address.port}${controllerPath}`,
    };
  }

  /** Activates this controller on an externally owned loopback WebSocket endpoint. */
  public async startEmbedded(endpoint: string): Promise<{ endpoint: string }> {
    if (this.server || this.webSocketServer || this.embeddedEndpoint) {
      throw new Error("GitHub Copilot agent controller server is already started");
    }
    const url = new URL(endpoint);
    if (
      url.protocol !== "ws:" ||
      !["127.0.0.1", "[::1]"].includes(url.hostname) ||
      !url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error("embedded endpoint must be a numeric-loopback WebSocket URL");
    }
    this.embeddedEndpoint = url.href;
    this.health = { status: "listening" };
    return { endpoint: this.embeddedEndpoint };
  }

  /** Accepts one WebSocket routed by an externally owned relay listener. */
  public acceptConnection(socket: WebSocket): void {
    if (!this.server && !this.embeddedEndpoint) {
      socket.close(1013, "controller_not_started");
      return;
    }
    this.authenticate(socket);
  }

  /** Returns a bounded snapshot of the current listener and authenticated connection state. */
  public getHealth(): GitHubCopilotAgentControllerServerHealth {
    return { ...this.health };
  }

  /** Subscribes to sanitized execution lifecycle updates from the authenticated controller. */
  public subscribeRunStatus(listener: (status: GitHubCopilotAgentControllerRunStatus) => void): () => void {
    this.runStatusListeners.add(listener);
    return () => {
      this.runStatusListeners.delete(listener);
    };
  }

  /** Sends one typed command and resolves after its correlated accepted receipt arrives. */
  public sendCommand(
    command: GitHubCopilotAgentControllerCommand,
  ): Promise<GitHubCopilotAgentControllerAcceptedReceipt> {
    const socket = this.activeSocket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      throw new GitHubCopilotAgentControllerCommandError(
        "agent_controller_unavailable",
        "The GitHub Copilot agent controller is unavailable.",
      );
    }

    const commandId = randomUUID();
    const envelope = GitHubCopilotAgentControllerCommandEnvelopeSchema.parse({
      protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
      messageType: "command",
      commandId,
      expiresAt: new Date(this.now() + this.commandTtlMs).toISOString(),
      ...this.options.scope,
      command,
    });

    return new Promise<GitHubCopilotAgentControllerAcceptedReceipt>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.rejectPendingCommand(
          commandId,
          new GitHubCopilotAgentControllerCommandError(
            "agent_controller_timeout",
            "The GitHub Copilot agent controller command timed out.",
          ),
        );
      }, this.commandTtlMs);
      timeout.unref();
      this.pendingCommands.set(commandId, { timeout, resolve, reject });
      socket.send(JSON.stringify(envelope), (error) => {
        if (error) {
          this.rejectPendingCommand(
            commandId,
            new GitHubCopilotAgentControllerCommandError(
              "agent_controller_unavailable",
              "The GitHub Copilot agent controller command could not be sent.",
              { cause: error },
            ),
          );
        }
      });
    });
  }

  /** Stops the listener, closes the active controller, and rejects every pending command. */
  public async stop(): Promise<void> {
    const server = this.server;
    const webSocketServer = this.webSocketServer;
    this.server = undefined;
    this.webSocketServer = undefined;
    this.embeddedEndpoint = undefined;
    this.rejectAllPendingCommands(
      new GitHubCopilotAgentControllerCommandError(
        "agent_controller_unavailable",
        "The GitHub Copilot agent controller server stopped.",
      ),
    );
    this.activeSocket?.close(1001, "server_stopping");
    this.activeSocket = undefined;
    for (const client of webSocketServer?.clients ?? []) {
      client.terminate();
    }
    await Promise.all([
      webSocketServer
        ? new Promise<void>((resolve) => {
            webSocketServer.close(() => resolve());
          })
        : Promise.resolve(),
      server
        ? new Promise<void>((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          })
        : Promise.resolve(),
    ]);
    this.health = { status: "stopped" };
  }

  /** Authenticates one socket with a short-lived HMAC challenge before accepting commands. */
  private authenticate(socket: WebSocket): void {
    socket.on("error", () => {
      socket.terminate();
    });
    const challenge = this.createChallenge();
    const timeout = setTimeout(() => {
      socket.close(1008, "authentication_timeout");
    }, this.challengeTtlMs);
    timeout.unref();

    socket.once("message", (data, isBinary) => {
      clearTimeout(timeout);
      if (isBinary) {
        socket.close(1008, "authentication_failed");
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(data.toString());
      } catch {
        socket.close(1008, "authentication_failed");
        return;
      }
      const response = GitHubCopilotAgentControllerAuthResponseSchema.safeParse(payload);
      if (
        !response.success ||
        response.data.challengeId !== challenge.challengeId ||
        this.now() > Date.parse(challenge.expiresAt) ||
        !this.proofMatches(challenge, response.data.proof)
      ) {
        socket.close(1008, "authentication_failed");
        return;
      }

      this.rejectAllPendingCommands(
        new GitHubCopilotAgentControllerCommandError(
          "agent_controller_unavailable",
          "The GitHub Copilot agent controller connection was replaced.",
        ),
      );
      this.activeSocket?.close(1012, "connection_replaced");
      this.activeSocket = socket;
      const authenticatedAt = new Date(this.now()).toISOString();
      this.health = { status: "authenticated", authenticatedAt };
      socket.send(
        JSON.stringify({
          protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
          messageType: "auth_accepted",
          challengeId: challenge.challengeId,
          ...this.options.scope,
        }),
      );
      socket.once("close", () => {
        if (this.activeSocket === socket) {
          this.activeSocket = undefined;
          this.rejectAllPendingCommands(
            new GitHubCopilotAgentControllerCommandError(
              "agent_controller_unavailable",
              "The GitHub Copilot agent controller disconnected.",
            ),
          );
          this.health = { status: "disconnected", authenticatedAt };
        }
      });
      socket.on("message", (data, isBinary) => {
        this.receiveControllerMessage(socket, data, isBinary);
      });
    });

    socket.send(JSON.stringify(challenge));
  }

  private createChallenge(): GitHubCopilotAgentControllerAuthChallenge {
    return GitHubCopilotAgentControllerAuthChallengeSchema.parse({
      protocolVersion: GITHUB_COPILOT_AGENT_CONTROLLER_PROTOCOL_VERSION,
      messageType: "auth_challenge",
      challengeId: randomUUID(),
      nonce: randomBytes(32).toString("base64url"),
      expiresAt: new Date(this.now() + this.challengeTtlMs).toISOString(),
      ...this.options.scope,
    });
  }

  private proofMatches(challenge: GitHubCopilotAgentControllerAuthChallenge, proof: string): boolean {
    const expected = createAuthenticationProof(this.options.pairingSecret, challenge);
    const actualBytes = Buffer.from(proof, "base64url");
    const expectedBytes = Buffer.from(expected, "base64url");
    return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
  }

  /** Validates one receipt or run-status update from the currently authenticated controller. */
  private receiveControllerMessage(socket: WebSocket, data: WebSocket.RawData, isBinary: boolean): void {
    if (socket !== this.activeSocket) {
      socket.close(1008, "stale_connection");
      return;
    }
    if (isBinary) {
      this.rejectInvalidReceipt(socket);
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(data.toString());
    } catch {
      this.rejectInvalidReceipt(socket);
      return;
    }

    const runStatus = GitHubCopilotAgentControllerRunStatusSchema.safeParse(payload);
    if (runStatus.success) {
      if (
        runStatus.data.appId !== this.options.scope.appId ||
        runStatus.data.hostId !== this.options.scope.hostId ||
        runStatus.data.agentControllerSessionId !== this.options.scope.agentControllerSessionId
      ) {
        this.rejectInvalidReceipt(socket);
        return;
      }
      for (const listener of this.runStatusListeners) {
        listener(runStatus.data);
      }
      return;
    }

    const receipt = GitHubCopilotAgentControllerReceiptEnvelopeSchema.safeParse(payload);
    if (
      !receipt.success ||
      receipt.data.appId !== this.options.scope.appId ||
      receipt.data.hostId !== this.options.scope.hostId ||
      receipt.data.agentControllerSessionId !== this.options.scope.agentControllerSessionId
    ) {
      this.rejectInvalidReceipt(socket);
      return;
    }

    const pending = this.pendingCommands.get(receipt.data.commandId);
    if (!pending) {
      return;
    }
    this.pendingCommands.delete(receipt.data.commandId);
    clearTimeout(pending.timeout);

    if (receipt.data.status === "accepted") {
      pending.resolve(receipt.data);
      return;
    }

    pending.reject(
      new GitHubCopilotAgentControllerCommandError(
        receipt.data.code,
        receipt.data.detail ?? "The GitHub Copilot agent controller rejected the automation command.",
      ),
    );
  }

  private rejectInvalidReceipt(socket: WebSocket): void {
    this.rejectAllPendingCommands(
      new GitHubCopilotAgentControllerCommandError(
        "agent_controller_response_invalid",
        "The GitHub Copilot agent controller returned an invalid response.",
      ),
    );
    socket.close(1008, "protocol_violation");
  }

  private rejectPendingCommand(commandId: string, error: GitHubCopilotAgentControllerCommandError): void {
    const pending = this.pendingCommands.get(commandId);
    if (!pending) {
      return;
    }
    this.pendingCommands.delete(commandId);
    clearTimeout(pending.timeout);
    pending.reject(error);
  }

  private rejectAllPendingCommands(error: GitHubCopilotAgentControllerCommandError): void {
    for (const commandId of [...this.pendingCommands.keys()]) {
      this.rejectPendingCommand(commandId, error);
    }
  }
}

export function createAuthenticationProof(
  pairingSecret: string,
  challenge: GitHubCopilotAgentControllerAuthChallenge,
): string {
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
