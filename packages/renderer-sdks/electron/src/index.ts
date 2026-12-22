export { ElectronMrpConsumerApplication } from "./main/mrp-consumer-application.js";
export type {
  ElectronMrpConsumerApplicationOptions,
  ElectronMrpConsumerAppearanceOptions,
  ElectronMrpConsumerConnectionOptions,
  ElectronMrpConsumerIconOptions,
  ElectronMrpConsumerLayoutCustomizationOptions,
  ElectronMrpConsumerWindowOptions,
} from "./types/mrp-consumer-application-types.js";
export { ELECTRON_CAPABILITIES } from "./shared/capabilities.js";
export { ELECTRON_SLATE_THEME_ID, ELECTRON_THEME_IDS } from "./shared/themes.js";
export { RendererThemeRegistry, rendererThemeRegistry } from "./renderer/themes/registry.js";
export type {
  MrpConsumerAppearanceSettings,
  MrpConsumerAppearanceUpdateResult,
  MrpConsumerActionResult,
  MrpConsumerIconKind,
  MrpConsumerColorScheme,
  MrpInteractionEvent,
  MrpConsumerState,
  MrpConsumerWindowBounds,
  MrpPreloadApi,
  ReloadAutomationConfigurationResult,
  RemoveSceneFragmentRequest,
} from "./types/mrp-consumer-types.js";
export type { RendererThemeDefinition } from "./types/theme-types.js";
export type { AppearancePreferences } from "./types/appearance-settings-types.js";
export type { FragmentGridPlacement } from "./types/fragment-grid-layout-types.js";
