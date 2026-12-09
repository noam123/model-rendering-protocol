import type { MrpMessage } from "./message-types.js";

/** Minimal WebSocket surface required by the MRP client. */
export interface WebSocketLike {
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

/** Creates a WebSocket-compatible transport for an MRP endpoint. */
export type WebSocketFactory = (url: string) => WebSocketLike;

/** Connection, retry, and event callbacks for an MRP WebSocket client. */
export interface MrpWebSocketClientOptions {
  url: string;
  createSocket: WebSocketFactory;
  reconnectInitialDelayMs?: number;
  reconnectMaxDelayMs?: number;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
  onMessage?: (message: MrpMessage) => void;
  onSequenceGap?: (sceneId: string, expected: number, actual: number) => void;
}

export type TimeoutHandle = ReturnType<typeof setTimeout>;

export type ResolvedMrpWebSocketClientOptions = Required<
  Pick<MrpWebSocketClientOptions, "reconnectInitialDelayMs" | "reconnectMaxDelayMs">
> &
  Omit<MrpWebSocketClientOptions, "reconnectInitialDelayMs" | "reconnectMaxDelayMs">;
