import { AppProfileManager } from "@mrp/app-manager";
import type { ElectronMrpConsumerConnectionOptions } from "@mrp/electron-sdk";
import { lstatSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { DesktopLaunchConfiguration, ResolveDesktopLaunchOptions } from "./types/profile-launch-types.js";

/** Resolves profile-backed or environment-backed Desktop launch settings. */
export async function resolveDesktopLaunchConfiguration(
  options: ResolveDesktopLaunchOptions = {},
): Promise<DesktopLaunchConfiguration> {
  const argv = options.argv ?? process.argv;
  const environment = options.environment ?? process.env;
  const appId = resolveRequestedAppId(argv, environment);
  const windowBehavior = {
    showOnLaunch: parseBoolean(environment.MRP_SHOW_ON_LAUNCH, true),
    disableAutoHide: parseBoolean(environment.MRP_DISABLE_AUTO_HIDE, true),
  };

  if (!appId) {
    const connection = getEnvironmentConnection(environment);
    return {
      applicationName: "MRP Desktop",
      ...(connection ? { connection } : {}),
      appearance: { allowIconCustomization: true },
      window: {
        ...windowBehavior,
        initialSize: parseInitialSize(environment.MRP_WIDGET_SIZE),
      },
    };
  }

  const profileResolver =
    options.profileResolver ??
    new AppProfileManager({
      ...(environment.MRP_HOME ? { mrpHome: environment.MRP_HOME } : {}),
    });
  const resolved = await profileResolver.resolveAppProfile(appId);
  const { profile, paths } = resolved;
  if (profile.connection.credentialRef && !environment.MRP_API_KEY) {
    throw new Error(
      `App profile '${appId}' uses credentialRef '${profile.connection.credentialRef}', ` +
        "but Desktop credential-store resolution is not available yet. Provide MRP_API_KEY " +
        "through the launch environment.",
    );
  }

  return {
    appId,
    applicationName: profile.displayName,
    connection: {
      relayUrl: profile.connection.relayUrl,
      appId: profile.appId,
      primarySceneId: profile.scenes.primarySceneId,
      sceneIds: [...profile.scenes.sceneIds],
      ...(environment.MRP_API_KEY ? { apiKey: environment.MRP_API_KEY } : {}),
      ...(environment.MRP_ADMIN_API_KEY ? { adminApiKey: environment.MRP_ADMIN_API_KEY } : {}),
    },
    appearance: {
      allowIconCustomization: true,
      settingsFilePath: path.join(paths.appearanceDirectory, "preferences.json"),
      managedAssetsDirectory: paths.appearanceDirectory,
      ...(profile.appearance.themeId ? { themeId: profile.appearance.themeId } : {}),
    },
    window: {
      ...windowBehavior,
      initialSize: profile.window.initialSize,
    },
    userDataDirectory: path.join(paths.stateDirectory, "electron"),
  };
}

/** Resolves one app ID from CLI arguments or the launch environment. */
export function resolveRequestedAppId(argv: string[], environment: NodeJS.ProcessEnv): string | undefined {
  let argumentAppId: string | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--app-id") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--app-id requires an app profile ID.");
      }
      if (argumentAppId && argumentAppId !== value) {
        throw new Error("--app-id may select only one app profile.");
      }
      argumentAppId = value;
      index += 1;
      continue;
    }
    if (argument?.startsWith("--app-id=")) {
      const value = argument.slice("--app-id=".length);
      if (!value) {
        throw new Error("--app-id requires an app profile ID.");
      }
      if (argumentAppId && argumentAppId !== value) {
        throw new Error("--app-id may select only one app profile.");
      }
      argumentAppId = value;
    }
  }

  const environmentAppId = environment.MRP_APP_ID?.trim();
  return argumentAppId ?? (environmentAppId || undefined);
}

/** Creates and validates the profile-isolated Electron user-data directory. */
export function prepareProfileUserDataDirectory(directory: string): void {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const directoryStat = lstatSync(directory);
  if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
    throw new Error(`Profile user-data path '${directory}' is not a safe directory.`);
  }
}

function getEnvironmentConnection(environment: NodeJS.ProcessEnv): ElectronMrpConsumerConnectionOptions | undefined {
  const relayUrl = environment.MRP_RELAY_URL;
  const sceneId = environment.MRP_SCENE_ID;
  if (!relayUrl && !sceneId) {
    return undefined;
  }
  if (!relayUrl || !sceneId) {
    throw new Error("MRP_RELAY_URL and MRP_SCENE_ID must be configured together.");
  }
  return {
    relayUrl,
    appId: "mrp-desktop",
    primarySceneId: sceneId,
    sceneIds: [sceneId],
    ...(environment.MRP_API_KEY ? { apiKey: environment.MRP_API_KEY } : {}),
    ...(environment.MRP_ADMIN_API_KEY ? { adminApiKey: environment.MRP_ADMIN_API_KEY } : {}),
  };
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  if (value === "1" || value === "true") {
    return true;
  }
  if (value === "0" || value === "false") {
    return false;
  }
  throw new Error(`Expected a boolean environment value, received "${value}".`);
}

function parseInitialSize(value: string | undefined): "small" | "medium" | "large" {
  if (value === undefined) {
    return "medium";
  }
  if (value === "small" || value === "medium" || value === "large") {
    return value;
  }
  throw new Error(`MRP_WIDGET_SIZE must be small, medium, or large; received "${value}".`);
}
