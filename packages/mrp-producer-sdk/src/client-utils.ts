import type { SceneFragmentDeliveryReceipt } from "@mrp/core";
import type { HttpErrorClassification, LegacyRelayResponse } from "./types/producer-types.js";

export function requirePositiveInteger(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function classifyHttpError(status: number): HttpErrorClassification {
  switch (status) {
    case 401:
      return {
        code: "authentication_failed",
        message: "MRP relay authentication failed",
        retryable: false,
      };
    case 403:
      return {
        code: "authorization_failed",
        message: "MRP relay authorization failed",
        retryable: false,
      };
    case 408:
    case 504:
      return {
        code: "relay_timeout",
        message: "MRP relay timed out",
        retryable: true,
      };
    case 429:
      return {
        code: "rate_limited",
        message: "MRP relay temporarily rate limited the publication",
        retryable: true,
      };
    default:
      if (status >= 500) {
        return {
          code: "relay_unavailable",
          message: "MRP relay is temporarily unavailable",
          retryable: true,
        };
      }
      return {
        code: "invalid_request",
        message: "MRP relay rejected the fragment publication",
        retryable: false,
      };
  }
}

export function getSanitizedRelayErrorDetail(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) {
    return undefined;
  }
  const { error, detail } = payload as { error?: unknown; detail?: unknown };
  if (error !== "invalid_request" || typeof detail !== "string") {
    return undefined;
  }
  const sanitized = detail
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(
      /\b(api[_-]?key|authorization|token|secret)\s*[:=]\s*(?:Bearer\s+\[redacted\]|"[^"]*"|'[^']*'|\S+)/gi,
      "$1=[redacted]",
    )
    .replace(/([?&](?:access_token|api_key|token|secret)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  return sanitized.length === 0 ? undefined : sanitized.slice(0, 300);
}

export function getDeliveryReceipt(payload: unknown): SceneFragmentDeliveryReceipt | undefined {
  if (isDeliveryReceipt(payload)) {
    return payload;
  }
  if (typeof payload !== "object" || payload === null) {
    return undefined;
  }
  const legacyResult = (payload as LegacyRelayResponse).result;
  return isDeliveryReceipt(legacyResult) ? legacyResult : undefined;
}

export async function delay(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isDeliveryReceipt(value: unknown): value is SceneFragmentDeliveryReceipt {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const receipt = value as Partial<SceneFragmentDeliveryReceipt>;
  return (
    typeof receipt.appId === "string" &&
    typeof receipt.sceneId === "string" &&
    typeof receipt.fragmentId === "string" &&
    typeof receipt.sequence === "number" &&
    typeof receipt.delivered === "number"
  );
}
