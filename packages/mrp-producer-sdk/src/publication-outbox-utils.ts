import { open, rm, stat } from "node:fs/promises";

const LOCK_RETRY_DELAY_MS = 10;
const LOCK_TIMEOUT_MS = 5_000;
const STALE_LOCK_AGE_MS = 30_000;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isAlreadyExistsError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EEXIST";
}

/**
 * Serializes cross-process mutation of one fragment publication.
 * Stale lock files are removed after the owning process has had ample time to finish.
 */
export async function withPublicationLock<T>(lockPath: string, action: () => Promise<T>): Promise<T> {
  const startedAt = Date.now();
  while (true) {
    try {
      const handle = await open(lockPath, "wx", 0o600);
      try {
        return await action();
      } finally {
        await handle.close();
        await rm(lockPath, { force: true });
      }
    } catch (error) {
      if (!isAlreadyExistsError(error)) {
        throw error;
      }
      const lockStat = await stat(lockPath).catch(() => undefined);
      if (lockStat && Date.now() - lockStat.mtimeMs > STALE_LOCK_AGE_MS) {
        await rm(lockPath, { force: true });
        continue;
      }
      if (Date.now() - startedAt >= LOCK_TIMEOUT_MS) {
        throw new Error(`timed out waiting for publication outbox lock '${lockPath}'`, { cause: error });
      }
      await delay(LOCK_RETRY_DELAY_MS);
    }
  }
}

export function encodePublicationPathSegment(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}
