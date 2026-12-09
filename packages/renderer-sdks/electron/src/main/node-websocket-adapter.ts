import type { WebSocketLike } from "@mrp/core";
import WebSocket from "ws";

/** Adapts the Node ws client to the transport-neutral MRP WebSocket contract. */
export class NodeWebSocketAdapter implements WebSocketLike {
  public onopen: ((event: unknown) => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onerror: ((event: unknown) => void) | null = null;
  public onclose: ((event: unknown) => void) | null = null;

  private readonly socket: WebSocket;

  constructor(url: string, apiKey?: string) {
    this.socket = new WebSocket(url, {
      ...(apiKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
    });
    this.socket.on("open", () => {
      this.onopen?.({});
    });
    this.socket.on("message", (data) => {
      this.onmessage?.({ data: data.toString() });
    });
    this.socket.on("error", (error) => {
      this.onerror?.(error);
    });
    this.socket.on("close", (code, reason) => {
      this.onclose?.({ code, reason: reason.toString() });
    });
  }

  /** Sends one serialized protocol message. */
  public send(data: string): void {
    this.socket.send(data);
  }

  /** Closes the underlying WebSocket connection. */
  public close(code?: number, reason?: string): void {
    this.socket.close(code, reason);
  }
}
