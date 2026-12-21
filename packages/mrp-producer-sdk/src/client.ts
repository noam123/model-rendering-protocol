import { UpsertSceneFragmentInputSchema } from "@mrp/core";
import type { SceneFragmentDeliveryReceipt, UpsertSceneFragmentInput } from "@mrp/core";
import {
  classifyHttpError,
  delay,
  getDeliveryReceipt,
  getSanitizedRelayErrorDetail,
  requirePositiveInteger,
} from "./client-utils.js";
import { MrpProducerError } from "./errors/producer/mrp-producer-error.js";
import type { PublicationOutbox } from "./publication-outbox.js";
import type { PendingPublication } from "./types/pending-publication-types.js";
import type { MrpProducerClientOptions } from "./types/producer-types.js";

/** Publishes validated, already-collected producer state to an MRP relay. */
export class MrpProducerClient {
  private readonly relayUrl: string;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;
  private readonly fetchImplementation: typeof fetch;
  private readonly publicationOutbox: PublicationOutbox | undefined;

  constructor(options: MrpProducerClientOptions) {
    const relayUrl = new URL(options.relayUrl);
    if (relayUrl.protocol !== "http:" && relayUrl.protocol !== "https:") {
      throw new Error("relayUrl must use http or https");
    }
    this.relayUrl = relayUrl.toString().replace(/\/$/, "");
    this.apiKey = options.apiKey;
    this.timeoutMs = requirePositiveInteger(options.timeoutMs ?? 10_000, "timeoutMs");
    this.maxAttempts = requirePositiveInteger(options.maxAttempts ?? 3, "maxAttempts");
    this.retryDelayMs = Math.max(0, options.retryDelayMs ?? 250);
    this.fetchImplementation = options.fetch ?? globalThis.fetch;
    this.publicationOutbox = options.publicationOutbox;
  }

  /** Publishes one validated scene fragment with bounded retry behavior. */
  public async upsertSceneFragment(rawInput: UpsertSceneFragmentInput): Promise<SceneFragmentDeliveryReceipt> {
    const input = UpsertSceneFragmentInputSchema.parse(rawInput) as UpsertSceneFragmentInput;
    const pendingPublication = await this.publicationOutbox?.retainLatest(input);
    let lastError: MrpProducerError | undefined;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const receipt = await this.publish(input);
        await this.removeDelivered(pendingPublication);
        return receipt;
      } catch (error) {
        const producerError =
          error instanceof MrpProducerError
            ? error
            : new MrpProducerError("MRP relay is unavailable", "relay_unavailable", true);
        lastError = producerError;
        if (!producerError.retryable || attempt === this.maxAttempts) {
          throw producerError;
        }
        await delay(this.retryDelayMs * 2 ** (attempt - 1));
      }
    }

    throw lastError ?? new MrpProducerError("MRP publication failed", "relay_error", false);
  }

  private async removeDelivered(pendingPublication: PendingPublication | undefined): Promise<void> {
    if (!pendingPublication || !this.publicationOutbox) {
      return;
    }
    await this.publicationOutbox.removeDelivered(pendingPublication);
  }

  private async publish(input: UpsertSceneFragmentInput): Promise<SceneFragmentDeliveryReceipt> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (this.apiKey) {
        headers.authorization = `Bearer ${this.apiKey}`;
      }
      const response = await this.fetchImplementation(
        `${this.relayUrl}/v1/apps/${encodeURIComponent(input.scene.appId)}` +
          `/scenes/${encodeURIComponent(input.scene.sceneId)}` +
          `/fragments/${encodeURIComponent(input.fragment.fragmentId)}`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify(input),
          signal: controller.signal,
        },
      );
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const classification = classifyHttpError(response.status);
        const detail = classification.code === "invalid_request" ? getSanitizedRelayErrorDetail(payload) : undefined;
        throw new MrpProducerError(
          detail ? `${classification.message}: ${detail}` : classification.message,
          classification.code,
          classification.retryable,
          response.status,
        );
      }
      const receipt = getDeliveryReceipt(payload);
      if (!receipt) {
        throw new MrpProducerError(
          "MRP relay returned an invalid delivery receipt",
          "relay_error",
          false,
          response.status,
        );
      }
      return receipt;
    } catch (error) {
      if (error instanceof MrpProducerError) {
        throw error;
      }
      if (controller.signal.aborted) {
        throw new MrpProducerError("MRP relay timed out", "relay_timeout", true);
      }
      throw new MrpProducerError("MRP relay is unavailable", "relay_unavailable", true);
    } finally {
      clearTimeout(timeout);
    }
  }
}
