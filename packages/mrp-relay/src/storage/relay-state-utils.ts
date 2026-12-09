import type { StoredRelayApp } from "../types/relay-state-types.js";

/** Creates an isolated copy so storage callers cannot mutate retained state. */
export function cloneStoredRelayApp(app: StoredRelayApp): StoredRelayApp {
  return structuredClone(app);
}

/** Identifies a Node.js filesystem error by its stable error code. */
export function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}
