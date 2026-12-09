import type { DeltaFrame, KeyframeRequestReason, KeyFrame, MrpMessage } from "../types/message-types.js";
import type {
  MrpWebSocketClientOptions,
  ResolvedMrpWebSocketClientOptions,
  TimeoutHandle,
  WebSocketLike,
} from "../types/client-types.js";
import { isFrame, parseMrpMessage } from "./ws-client-utils.js";

/** Maintains an app-scoped MRP WebSocket connection with sequence recovery. */
export class MrpWebSocketClient {
  private readonly options: ResolvedMrpWebSocketClientOptions;

  private socket: WebSocketLike | null = null;
  private reconnectTimer: TimeoutHandle | null = null;
  private reconnectDelay: number;
  private stopped = true;
  private readonly lastSequences = new Map<string, number>();

  constructor(options: MrpWebSocketClientOptions) {
    this.options = {
      ...options,
      reconnectInitialDelayMs: options.reconnectInitialDelayMs ?? 500,
      reconnectMaxDelayMs: options.reconnectMaxDelayMs ?? 10_000,
    };
    this.reconnectDelay = this.options.reconnectInitialDelayMs;
  }

  /** Opens the connection and enables automatic reconnect. */
  public connect(): void {
    this.stopped = false;
    this.openSocket();
  }

  /** Closes the connection and disables automatic reconnect. */
  public disconnect(code = 1000, reason = "client disconnect"): void {
    this.stopped = true;
    this.clearReconnectTimer();
    if (this.socket) {
      this.socket.close(code, reason);
      this.socket = null;
    }
  }

  /** Sends one protocol message over the active socket. */
  public send(message: MrpMessage): void {
    if (!this.socket) {
      throw new Error("cannot send MRP message while socket is disconnected");
    }
    this.socket.send(JSON.stringify(message));
  }

  /** Requests a fresh keyframe for one app-scoped scene. */
  public requestKeyframe(appId: string, sceneId: string, reason: KeyframeRequestReason): void {
    this.send({
      messageType: "request_keyframe",
      appId,
      sceneId,
      reason,
    });
  }

  private openSocket(): void {
    this.clearReconnectTimer();
    const socket = this.options.createSocket(this.options.url);
    this.socket = socket;

    socket.onopen = () => {
      this.lastSequences.clear();
      this.reconnectDelay = this.options.reconnectInitialDelayMs;
      this.options.onOpen?.();
    };

    socket.onmessage = ({ data }) => {
      this.handleIncoming(data);
    };

    socket.onerror = (event) => {
      const err = new Error(`websocket error: ${String(event)}`);
      this.options.onError?.(err);
    };

    socket.onclose = () => {
      this.options.onClose?.();
      this.socket = null;
      if (!this.stopped) {
        this.scheduleReconnect();
      }
    };
  }

  private handleIncoming(raw: string): void {
    let message: MrpMessage;
    try {
      message = parseMrpMessage(raw);
    } catch (error) {
      const err = error instanceof Error ? error : new Error("failed to parse MRP message");
      this.options.onError?.(err);
      return;
    }

    if (isFrame(message) && !this.trackFrameSequence(message)) {
      return;
    }

    this.options.onMessage?.(message);
  }

  private trackFrameSequence(frame: KeyFrame | DeltaFrame): boolean {
    if (frame.frameType === "key") {
      this.lastSequences.set(frame.sceneId, frame.sequence);
      return true;
    }

    const expected = (this.lastSequences.get(frame.sceneId) ?? 0) + 1;
    if (frame.sequence !== expected) {
      this.options.onSequenceGap?.(frame.sceneId, expected, frame.sequence);

      try {
        this.requestKeyframe(frame.appId, frame.sceneId, "seq_gap");
      } catch (error) {
        const err = error instanceof Error ? error : new Error("failed to request keyframe after sequence gap");
        this.options.onError?.(err);
      }
      return false;
    }

    this.lastSequences.set(frame.sceneId, frame.sequence);
    return true;
  }

  private scheduleReconnect(): void {
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.options.reconnectMaxDelayMs);

    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
