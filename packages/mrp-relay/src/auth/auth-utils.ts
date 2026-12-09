import { createHash, timingSafeEqual } from "node:crypto";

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
