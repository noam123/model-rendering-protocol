import type { MrpMessage } from "@mrp/core";
import type { ConsumerConnection } from "../types/consumer-types.js";

/** Maintains app-scoped consumer subscriptions and broadcasts scene messages. */
export class ConsumerRegistry {
  private readonly byApp = new Map<string, Map<string, ConsumerConnection>>();

  /** Registers or replaces one consumer connection within its app scope. */
  public register(connection: ConsumerConnection): void {
    const appConsumers = this.byApp.get(connection.appId) ?? new Map();
    appConsumers.set(connection.consumerId, connection);
    this.byApp.set(connection.appId, appConsumers);
  }

  /** Removes one consumer and releases an empty app bucket. */
  public unregister(appId: string, consumerId: string): void {
    const appConsumers = this.byApp.get(appId);
    if (!appConsumers) {
      return;
    }
    appConsumers.delete(consumerId);
    if (appConsumers.size === 0) {
      this.byApp.delete(appId);
    }
  }

  /** Sends a message to connected consumers subscribed to the target scene. */
  public broadcast(appId: string, sceneId: string, message: MrpMessage): number {
    const appConsumers = this.byApp.get(appId);
    if (!appConsumers || appConsumers.size === 0) {
      return 0;
    }

    const payload = JSON.stringify(message);
    let sent = 0;

    for (const [consumerId, connection] of appConsumers) {
      if (connection.socket.readyState !== connection.socket.OPEN) {
        appConsumers.delete(consumerId);
        continue;
      }
      if (!connection.sceneIds.has(sceneId)) {
        continue;
      }
      connection.socket.send(payload);
      sent += 1;
    }

    if (appConsumers.size === 0) {
      this.byApp.delete(appId);
    }

    return sent;
  }
}
