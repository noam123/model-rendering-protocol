import type { MrpConsumerColorScheme } from "./mrp-consumer-types.js";

export interface AppearancePreferences {
  dockIconPath?: string;
  trayIconPath?: string;
  colorScheme?: MrpConsumerColorScheme;
}
