import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AppearancePreferences } from "../types/appearance-settings-types.js";

/** Reads validated icon preferences and reports malformed local settings. */
export function readAppearancePreferences(
  filePath: string,
  reportWarning: (message: string) => void = console.warn,
): AppearancePreferences {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    reportWarning(`Failed to read appearance settings from ${filePath}.`);
    return {};
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    reportWarning(`Ignored invalid appearance settings in ${filePath}.`);
    return {};
  }

  const record = parsed as Record<string, unknown>;
  return {
    ...(typeof record.dockIconPath === "string" ? { dockIconPath: record.dockIconPath } : {}),
    ...(typeof record.trayIconPath === "string" ? { trayIconPath: record.trayIconPath } : {}),
  };
}

/** Atomically writes local icon preferences. */
export function writeAppearancePreferences(filePath: string, preferences: AppearancePreferences): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify(preferences, null, 2)}\n`, "utf8");
  renameSync(temporaryPath, filePath);
}
