import { AppManagerError } from "./errors/profile/app-manager-error.js";
import { AppIdSchema, type AppProfile, type AppProfileSummary } from "./types/profile-types.js";

export function deriveAppId(displayName: string): string {
  const appId = displayName
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  const parsed = AppIdSchema.safeParse(appId);
  if (!parsed.success) {
    throw new AppManagerError(
      "Display name cannot be converted to a valid app ID; provide appId explicitly",
      "invalid_app_id",
    );
  }
  return parsed.data;
}

export function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

export async function delay(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Converts a full profile into the consumer-safe list representation. */
export function toAppProfileSummary(profile: AppProfile): AppProfileSummary {
  return {
    appId: profile.appId,
    displayName: profile.displayName,
    consumerTarget: profile.consumerTarget,
    relayUrl: profile.connection.relayUrl,
    primarySceneId: profile.scenes.primarySceneId,
    sceneIds: [...profile.scenes.sceneIds],
    initialSize: profile.window.initialSize,
    ...(profile.appearance.themeId ? { themeId: profile.appearance.themeId } : {}),
  };
}
