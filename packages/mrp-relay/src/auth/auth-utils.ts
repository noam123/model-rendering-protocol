import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { ProducerApiKeyMap } from "../types/server-types.js";

const ProducerApiKeyConfigurationSchema = z.record(
  z.string(),
  z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
);

function sha256(input: string): Buffer {
  return createHash("sha256").update(input, "utf8").digest();
}

/** Validates an API key against an allow-list in constant time. */
export function validateApiKey(providedKey: string, allowedKeys: string[]): boolean {
  if (!providedKey || allowedKeys.length === 0) {
    return false;
  }

  const provided = sha256(providedKey);
  for (const candidate of allowedKeys) {
    const expected = sha256(candidate);
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
      return true;
    }
  }
  return false;
}

/** Throws when an API key does not match the configured allow-list. */
export function assertApiKey(providedKey: string, allowedKeys: string[]): void {
  if (!validateApiKey(providedKey, allowedKeys)) {
    throw new Error("unauthorized: invalid API key");
  }
}

/** Parses producer-scoped API keys from a JSON object without logging secret values. */
export function parseProducerApiKeys(value: string | undefined): ProducerApiKeyMap {
  if (!value?.trim()) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("invalid MRP_PRODUCER_API_KEYS: expected a JSON object");
  }

  const configuration = ProducerApiKeyConfigurationSchema.parse(parsed);
  if (Object.keys(configuration).some((producerId) => producerId.trim().length === 0)) {
    throw new Error("invalid MRP_PRODUCER_API_KEYS: producer IDs must not be empty");
  }
  return Object.fromEntries(
    Object.entries(configuration).map(([producerId, keys]) => [producerId, Array.isArray(keys) ? keys : [keys]]),
  );
}

/** Validates that a credential is explicitly scoped to the claimed producer identity. */
export function validateProducerApiKey(
  providedKey: string,
  producerId: string,
  producerApiKeys: ProducerApiKeyMap,
): boolean {
  return validateApiKey(providedKey, producerApiKeys[producerId] ?? []);
}
