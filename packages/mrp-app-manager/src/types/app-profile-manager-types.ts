import type { AppProfile } from "./profile-types.js";

export interface AppProfileManagerOptions {
  mrpHome?: string;
  defaultRelayUrl?: string;
  now?: () => Date;
  lockRetryCount?: number;
  lockRetryDelayMs?: number;
}

export interface AppProfilePaths {
  appDirectory: string;
  manifestPath: string;
  appearanceDirectory: string;
  stateDirectory: string;
}

export interface ResolvedAppProfile {
  profile: AppProfile;
  paths: AppProfilePaths;
}
