import type { ResolvedAppProfile } from "@mrp/app-manager";
import type {
  ElectronMrpConsumerAppearanceOptions,
  ElectronMrpConsumerConnectionOptions,
  ElectronMrpConsumerWindowOptions,
} from "@mrp/electron-sdk";

export interface DesktopLaunchConfiguration {
  appId?: string;
  applicationName: string;
  connection?: ElectronMrpConsumerConnectionOptions;
  appearance: ElectronMrpConsumerAppearanceOptions;
  window: ElectronMrpConsumerWindowOptions;
  userDataDirectory?: string;
}

export interface DesktopProfileResolver {
  resolveAppProfile(appId: string): Promise<ResolvedAppProfile>;
}

export interface ResolveDesktopLaunchOptions {
  argv?: string[];
  environment?: NodeJS.ProcessEnv;
  profileResolver?: DesktopProfileResolver;
}
