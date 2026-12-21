export type MrpProducerErrorCode =
  | "authentication_failed"
  | "authorization_failed"
  | "invalid_request"
  | "rate_limited"
  | "relay_error"
  | "relay_timeout"
  | "relay_unavailable";

export interface MrpProducerClientOptions {
  relayUrl: string;
  publicationOutbox?: PublicationOutbox;
  apiKey?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  fetch?: typeof fetch;
}

export interface LegacyRelayResponse {
  result?: unknown;
}

export interface HttpErrorClassification {
  code: MrpProducerErrorCode;
  message: string;
  retryable: boolean;
}
import type { PublicationOutbox } from "../publication-outbox.js";
