import type WebSocket from "ws";

/** Active consumer socket registered for an app and its configured scenes. */
export interface ConsumerConnection {
  consumerId: string;
  appId: string;
  sceneIds: ReadonlySet<string>;
  socket: WebSocket;
}
