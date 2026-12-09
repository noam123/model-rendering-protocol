import { createHmac, timingSafeEqual } from "node:crypto";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort((a, b) => a.localeCompare(b));
  const entries = keys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`);
  return `{${entries.join(",")}}`;
}

function toBase64Url(data: Buffer): string {
  return data.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value: string): Buffer {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, "base64");
}

function stripSigField<T>(value: T): T {
  if (!isRecord(value) || !("sig" in value)) {
    return value;
  }
  const { sig: _sig, ...rest } = value;
  return rest as T;
}

/**
 * Sign any JSON-serializable payload using HMAC-SHA256 over canonical JSON.
 */
export function signHmac(payload: unknown, secret: string): string {
  if (!secret) {
    throw new Error("HMAC secret must not be empty");
  }

  const canonical = canonicalize(stripSigField(payload));
  const digest = createHmac("sha256", secret).update(canonical, "utf8").digest();
  return toBase64Url(digest);
}

/**
 * Verify HMAC signature (constant-time compare).
 */
export function verifyHmac(payload: unknown, signature: string, secret: string): boolean {
  if (!signature || !secret) {
    return false;
  }

  const expected = signHmac(payload, secret);
  const expectedBytes = fromBase64Url(expected);
  const actualBytes = fromBase64Url(signature);
  if (expectedBytes.length !== actualBytes.length) {
    return false;
  }
  return timingSafeEqual(expectedBytes, actualBytes);
}
