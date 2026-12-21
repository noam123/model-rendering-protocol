import type { EventResultMessage } from "@mrp/core";
import type { MrpConsumerActionResult } from "../types/mrp-consumer-types.js";

export const DEFAULT_INTERACTION_RESULT_TIMEOUT_MS = 125_000;

/** Correlates submitted interaction IDs with relay results and bounded failures. */
export class InteractionResultTracker {
  private readonly pending = new Map<
    string,
    {
      resolve: (result: MrpConsumerActionResult) => void;
      timeout: NodeJS.Timeout;
    }
  >();

  constructor(private readonly timeoutMs = DEFAULT_INTERACTION_RESULT_TIMEOUT_MS) {}

  public wait(eventId: string): Promise<MrpConsumerActionResult> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.pending.delete(eventId);
        resolve({
          status: "rejected",
          reasonCode: "producer_unavailable",
          detail: "The producer did not respond to the interaction request.",
        });
      }, this.timeoutMs);
      this.pending.set(eventId, { resolve, timeout });
    });
  }

  public resolve(result: EventResultMessage): boolean {
    const pending = this.pending.get(result.eventId);
    if (!pending) {
      return false;
    }
    clearTimeout(pending.timeout);
    this.pending.delete(result.eventId);
    pending.resolve({
      status: result.status,
      ...(result.reasonCode ? { reasonCode: result.reasonCode } : {}),
      ...(result.detail ? { detail: result.detail } : {}),
    });
    return true;
  }

  public reject(eventId: string, detail: string): boolean {
    const pending = this.pending.get(eventId);
    if (!pending) {
      return false;
    }
    clearTimeout(pending.timeout);
    this.pending.delete(eventId);
    pending.resolve({
      status: "rejected",
      reasonCode: "producer_unavailable",
      detail,
    });
    return true;
  }

  public rejectAll(detail: string): void {
    for (const eventId of this.pending.keys()) {
      this.reject(eventId, detail);
    }
  }
}
