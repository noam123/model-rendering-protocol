import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MrpConsumerWindowBounds } from "../types/mrp-consumer-types.js";
import type { PersistedWindowSize } from "../types/window-state-types.js";

const MINIMUM_WIDTH = 360;
const MINIMUM_HEIGHT = 320;

/** Reads a validated profile-local window size. */
export function readWindowSize(
  filePath: string,
  reportWarning: (message: string) => void = console.warn,
): PersistedWindowSize | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    reportWarning(`Failed to read window state from ${filePath}.`);
    return undefined;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    reportWarning(`Ignored invalid window state in ${filePath}.`);
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.width !== "number" ||
    !Number.isInteger(record.width) ||
    record.width < MINIMUM_WIDTH ||
    typeof record.height !== "number" ||
    !Number.isInteger(record.height) ||
    record.height < MINIMUM_HEIGHT
  ) {
    reportWarning(`Ignored invalid window state in ${filePath}.`);
    return undefined;
  }
  return { width: record.width, height: record.height };
}

/** Atomically writes profile-local window size after a user resize. */
export function writeWindowSize(filePath: string, size: PersistedWindowSize): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify(size, null, 2)}\n`, "utf8");
  renameSync(temporaryPath, filePath);
}

/** Resolves persisted size ahead of the profile's first-launch size preset. */
export function resolveInitialWindowBounds(
  initialSize: "small" | "medium" | "large",
  persistedSize: PersistedWindowSize | undefined,
  workArea: { width: number; height: number },
): MrpConsumerWindowBounds {
  if (persistedSize) {
    return {
      width: Math.min(persistedSize.width, workArea.width),
      height: Math.min(persistedSize.height, workArea.height),
      fullScreen: false,
    };
  }
  if (initialSize === "large") {
    return { width: workArea.width, height: workArea.height, fullScreen: true };
  }
  return initialSize === "medium"
    ? { width: 720, height: 640, fullScreen: false }
    : { width: 420, height: 560, fullScreen: false };
}
