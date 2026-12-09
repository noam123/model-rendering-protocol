export interface ElectronMrpConsumerConnectionOptions {
  relayUrl: string;
  appId: string;
  primarySceneId: string;
  sceneIds: string[];
  apiKey?: string;
  adminApiKey?: string;
}

export interface ElectronMrpConsumerIconOptions {
  dockIconPath?: string;
  trayIconPath?: string;
  trayIcon2xPath?: string;
}

export interface ElectronMrpConsumerWindowOptions {
  showOnLaunch?: boolean;
  disableAutoHide?: boolean;
  initialSize?: "small" | "medium" | "large";
}

export interface ElectronMrpConsumerAppearanceOptions {
  allowIconCustomization?: boolean;
  settingsFilePath?: string;
  managedAssetsDirectory?: string;
  themeId?: string;
}

export interface ElectronMrpConsumerLayoutCustomizationOptions {
  enabled?: boolean;
}

export interface ElectronMrpConsumerApplicationOptions {
  applicationName?: string;
  connection?: ElectronMrpConsumerConnectionOptions;
  icons?: ElectronMrpConsumerIconOptions;
  window?: ElectronMrpConsumerWindowOptions;
  appearance?: ElectronMrpConsumerAppearanceOptions;
  layoutCustomization?: ElectronMrpConsumerLayoutCustomizationOptions;
}
