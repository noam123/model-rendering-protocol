import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  screen,
  shell,
  type NativeImage,
  type OpenDialogOptions,
} from "electron";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ACTION_AUTOMATION_RUN,
  MrpWebSocketClient,
  SceneState,
  type AutomationRunStatusMessage,
  type MrpMessage,
} from "@mrp/core";
import {
  IPC_CHOOSE_APPEARANCE_ICON,
  IPC_GET_APPEARANCE_SETTINGS,
  IPC_GET_LIVE_STATE,
  IPC_LIVE_STATE_UPDATE,
  IPC_REMOVE_SCENE_FRAGMENT,
  IPC_REFRESH_SCENE_FRAGMENT,
  IPC_RELOAD_AUTOMATION_CONFIGURATION,
  IPC_RESET_APPEARANCE_ICONS,
  IPC_SEND_INTERACTION_EVENT,
  IPC_SET_APPEARANCE_COLOR_SCHEME,
} from "../shared/channels.js";
import { ELECTRON_CAPABILITIES } from "../shared/capabilities.js";
import type { AppearancePreferences } from "../types/appearance-settings-types.js";
import type { ElectronMrpConsumerApplicationOptions } from "../types/mrp-consumer-application-types.js";
import type {
  MrpConsumerAppearanceSettings,
  MrpConsumerAppearanceUpdateResult,
  MrpConsumerActionResult,
  MrpAutomationHostStatus,
  MrpConsumerAutomationRunStatus,
  MrpRelayConnectionStatus,
  MrpConsumerState,
  MrpConsumerWindowBounds,
  MrpInteractionEvent,
  RemoveSceneFragmentRequest,
  RefreshSceneFragmentRequest,
} from "../types/mrp-consumer-types.js";
import { createApplicationMenuTemplate } from "./application-menu-utils.js";
import {
  isAppearanceColorScheme,
  readAppearancePreferences,
  writeAppearancePreferences,
} from "./appearance-settings-utils.js";
import { resolveExternalHttpUrl } from "./external-link-utils.js";
import { requestAutomationConfigurationReload } from "./automation-configuration-utils.js";
import { requestFragmentRefresh } from "./fragment-refresh-utils.js";
import { InteractionResultTracker } from "./interaction-result-tracker.js";
import { NodeWebSocketAdapter } from "./node-websocket-adapter.js";
import { applyThemeOverride } from "./style-overrides-utils.js";
import { readWindowSize, resolveInitialWindowBounds, writeWindowSize } from "./window-state-utils.js";

/** Owns the Electron MRP consumer lifecycle, relay connection, and mutable UI state. */
export class ElectronMrpConsumerApplication {
  private tray: Tray | null = null;
  private consumerWindow: BrowserWindow | null = null;
  private liveState: MrpConsumerState | null = null;
  private relayClient: MrpWebSocketClient | null = null;
  private readonly sceneStates = new Map<string, SceneState>();
  private readonly interactionResults = new InteractionResultTracker();
  private relayConnectionStatus: MrpRelayConnectionStatus = "disconnected";
  private automationHosts: MrpAutomationHostStatus[] = [];
  private readonly automationRuns = new Map<string, MrpConsumerAutomationRunStatus>();
  private automationHostStatusTimer: NodeJS.Timeout | null = null;
  private userResizedWindow = false;
  private windowSizePersistenceTimer: NodeJS.Timeout | null = null;
  private readonly applicationName: string;
  private readonly showOnLaunch: boolean;
  private readonly disableAutoHide: boolean;
  private readonly appearanceCustomizationEnabled: boolean;
  private appearancePreferences: AppearancePreferences = {};
  private appearanceLoadError: string | undefined;
  private appearanceSettingsPath: string | null = null;
  private managedAppearanceDirectory: string | null = null;
  private dockIconPath: string | undefined;
  private trayIconPath: string | undefined;
  private trayIcon2xPath: string | undefined;

  constructor(private readonly options: ElectronMrpConsumerApplicationOptions = {}) {
    this.applicationName = options.applicationName ?? "MRP Consumer";
    this.showOnLaunch = options.window?.showOnLaunch ?? false;
    this.disableAutoHide = options.window?.disableAutoHide ?? this.showOnLaunch;
    this.appearanceCustomizationEnabled = options.appearance?.allowIconCustomization ?? false;
    this.dockIconPath = options.icons?.dockIconPath;
    this.trayIconPath = options.icons?.trayIconPath;
    this.trayIcon2xPath = options.icons?.trayIcon2xPath;
  }

  /** Initializes IPC handlers, the consumer window, the relay, and the tray icon. */
  /** Starts Electron lifecycle hooks, local UI state, and relay connectivity. */
  public start(): void {
    this.initializeAppearance();
    this.setDockIcon();
    ipcMain.handle(IPC_GET_LIVE_STATE, () => this.liveState);
    ipcMain.handle(IPC_SEND_INTERACTION_EVENT, (_event, request: MrpInteractionEvent) =>
      this.sendInteractionEvent(request),
    );
    ipcMain.handle(IPC_REMOVE_SCENE_FRAGMENT, (_event, request: RemoveSceneFragmentRequest) =>
      this.removeSceneFragment(request),
    );
    ipcMain.handle(IPC_REFRESH_SCENE_FRAGMENT, (_event, request: RefreshSceneFragmentRequest) =>
      requestFragmentRefresh(this.options.connection, request),
    );
    ipcMain.handle(IPC_RELOAD_AUTOMATION_CONFIGURATION, (_event, producerId: string) =>
      requestAutomationConfigurationReload(this.options.connection, producerId),
    );
    ipcMain.handle(IPC_GET_APPEARANCE_SETTINGS, () => this.getAppearanceSettings());
    ipcMain.handle(IPC_SET_APPEARANCE_COLOR_SCHEME, (_event, colorScheme: unknown) =>
      this.setAppearanceColorScheme(colorScheme),
    );
    ipcMain.handle(IPC_CHOOSE_APPEARANCE_ICON, (_event, kind: unknown) => this.chooseAppearanceIcon(kind));
    ipcMain.handle(IPC_RESET_APPEARANCE_ICONS, () => this.resetAppearanceIcons());
    this.installApplicationMenu();
    this.consumerWindow = this.createWindow();
    this.connectRelay();
    this.tray = this.createTray();
    if (!this.showOnLaunch) {
      return;
    }
    this.showWindow(this.consumerWindow);
  }

  /** Restores or recreates the consumer window when the application is activated. */
  /** Brings the consumer window to the foreground for an app activation. */
  public activate(): void {
    this.consumerWindow ??= this.createWindow();
    this.showWindow(this.consumerWindow);
  }

  /** Closes relay and tray resources before the Electron process exits. */
  /** Stops relay connectivity and releases Electron resources. */
  public stop(): void {
    ipcMain.removeHandler(IPC_GET_LIVE_STATE);
    ipcMain.removeHandler(IPC_SEND_INTERACTION_EVENT);
    ipcMain.removeHandler(IPC_REMOVE_SCENE_FRAGMENT);
    ipcMain.removeHandler(IPC_REFRESH_SCENE_FRAGMENT);
    ipcMain.removeHandler(IPC_RELOAD_AUTOMATION_CONFIGURATION);
    ipcMain.removeHandler(IPC_GET_APPEARANCE_SETTINGS);
    ipcMain.removeHandler(IPC_SET_APPEARANCE_COLOR_SCHEME);
    ipcMain.removeHandler(IPC_CHOOSE_APPEARANCE_ICON);
    ipcMain.removeHandler(IPC_RESET_APPEARANCE_ICONS);
    this.relayClient?.disconnect(1000, "consumer shutdown");
    this.relayClient = null;
    if (this.automationHostStatusTimer) {
      clearInterval(this.automationHostStatusTimer);
      this.automationHostStatusTimer = null;
    }
    this.interactionResults.rejectAll("The relay connection closed before the producer responded.");
    this.persistWindowSize(this.consumerWindow);
    this.tray?.destroy();
    this.tray = null;
  }

  private setDockIcon(): void {
    const dockIconPath = this.dockIconPath;
    if (!app.dock || !dockIconPath) {
      return;
    }
    const image = nativeImage.createFromPath(dockIconPath);
    if (image.isEmpty()) {
      console.warn(`Failed to load the Dock icon from ${dockIconPath}.`);
      return;
    }
    app.dock.setIcon(image);
  }

  private installApplicationMenu(): void {
    const template = createApplicationMenuTemplate(process.platform, () => {
      const browserWindow = BrowserWindow.getFocusedWindow() ?? this.consumerWindow;
      if (!browserWindow || browserWindow.isDestroyed()) {
        return;
      }
      browserWindow.setFullScreen(!browserWindow.isFullScreen());
    });
    if (template) {
      Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    }
  }

  private initializeAppearance(): void {
    if (!this.appearanceCustomizationEnabled) {
      return;
    }
    this.appearanceSettingsPath =
      this.options.appearance?.settingsFilePath ?? path.join(app.getPath("userData"), "appearance.json");
    this.managedAppearanceDirectory =
      this.options.appearance?.managedAssetsDirectory ?? path.join(app.getPath("userData"), "appearance");
    this.appearancePreferences = readAppearancePreferences(this.appearanceSettingsPath, (message) => {
      console.warn(message);
      this.appearanceLoadError =
        "Saved appearance settings could not be fully loaded. Choose a color mode or icon to save valid preferences.";
    });
    this.dockIconPath = this.resolveStoredIcon(
      this.appearancePreferences.dockIconPath,
      this.options.icons?.dockIconPath,
      "Dock",
    );
    this.trayIconPath = this.resolveStoredIcon(
      this.appearancePreferences.trayIconPath,
      this.options.icons?.trayIconPath,
      "menu-bar",
    );
    this.trayIcon2xPath = this.appearancePreferences.trayIconPath ? undefined : this.options.icons?.trayIcon2xPath;
    let removedInvalidPreference = false;
    if (this.appearancePreferences.dockIconPath && this.dockIconPath !== this.appearancePreferences.dockIconPath) {
      delete this.appearancePreferences.dockIconPath;
      removedInvalidPreference = true;
    }
    if (this.appearancePreferences.trayIconPath && this.trayIconPath !== this.appearancePreferences.trayIconPath) {
      delete this.appearancePreferences.trayIconPath;
      removedInvalidPreference = true;
    }
    if (removedInvalidPreference) {
      try {
        writeAppearancePreferences(this.appearanceSettingsPath, this.appearancePreferences);
      } catch (error) {
        console.warn("Failed to remove invalid saved appearance settings.", error);
      }
    }
  }

  private resolveStoredIcon(
    storedPath: string | undefined,
    defaultPath: string | undefined,
    label: string,
  ): string | undefined {
    if (!storedPath) {
      return defaultPath;
    }
    const image = nativeImage.createFromPath(storedPath);
    if (!image.isEmpty()) {
      return storedPath;
    }
    console.warn(`Ignored the saved ${label} icon because ${storedPath} is not a valid image.`);
    return defaultPath;
  }

  private getAppearanceSettings(): MrpConsumerAppearanceSettings {
    return {
      enabled: this.appearanceCustomizationEnabled,
      ...(this.appearancePreferences.colorScheme ? { colorScheme: this.appearancePreferences.colorScheme } : {}),
      ...(this.appearanceLoadError ? { loadError: this.appearanceLoadError } : {}),
      dockIconSource:
        this.appearancePreferences.dockIconPath && this.dockIconPath === this.appearancePreferences.dockIconPath
          ? "custom"
          : "default",
      trayIconSource:
        this.appearancePreferences.trayIconPath && this.trayIconPath === this.appearancePreferences.trayIconPath
          ? "custom"
          : "default",
    };
  }

  private setAppearanceColorScheme(colorScheme: unknown): MrpConsumerAppearanceUpdateResult {
    if (!this.appearanceCustomizationEnabled || !this.appearanceSettingsPath) {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "Appearance customization is not enabled for this application.",
      };
    }
    if (!isAppearanceColorScheme(colorScheme)) {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The requested color mode is invalid.",
      };
    }
    try {
      const nextPreferences = { ...this.appearancePreferences, colorScheme };
      writeAppearancePreferences(this.appearanceSettingsPath, nextPreferences);
      this.appearancePreferences = nextPreferences;
      this.appearanceLoadError = undefined;
      return { status: "accepted", settings: this.getAppearanceSettings() };
    } catch (error) {
      console.error("Failed to save the color mode.", error);
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The color mode could not be saved. Your previous appearance is unchanged.",
      };
    }
  }

  private async chooseAppearanceIcon(kind: unknown): Promise<MrpConsumerAppearanceUpdateResult> {
    if (!this.appearanceCustomizationEnabled || !this.appearanceSettingsPath || !this.managedAppearanceDirectory) {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "Appearance customization is not enabled for this application.",
      };
    }
    if (kind !== "dock" && kind !== "tray") {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The requested icon type is invalid.",
      };
    }

    const dialogOptions: OpenDialogOptions = {
      title: `Choose ${kind === "dock" ? "Dock" : "menu-bar"} icon`,
      properties: ["openFile"],
      filters: [{ name: "PNG image", extensions: ["png"] }],
    };
    const selection = this.consumerWindow
      ? await dialog.showOpenDialog(this.consumerWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    const selectedPath = selection.filePaths[0];
    if (selection.canceled || !selectedPath) {
      return { status: "cancelled", settings: this.getAppearanceSettings() };
    }
    if (nativeImage.createFromPath(selectedPath).isEmpty()) {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The selected PNG could not be loaded as an icon.",
      };
    }

    try {
      mkdirSync(this.managedAppearanceDirectory, { recursive: true });
      const managedPath = path.join(this.managedAppearanceDirectory, `${kind}.png`);
      if (path.resolve(selectedPath) !== path.resolve(managedPath)) {
        copyFileSync(selectedPath, managedPath);
      }
      const nextPreferences: AppearancePreferences = {
        ...this.appearancePreferences,
        ...(kind === "dock" ? { dockIconPath: managedPath } : { trayIconPath: managedPath }),
      };
      writeAppearancePreferences(this.appearanceSettingsPath, nextPreferences);
      this.appearancePreferences = nextPreferences;
      this.appearanceLoadError = undefined;
      this.applyAppearancePreferences();
      return { status: "accepted", settings: this.getAppearanceSettings() };
    } catch (error) {
      console.error(`Failed to save the custom ${kind} icon.`, error);
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The icon could not be copied into the application's settings directory.",
      };
    }
  }

  private resetAppearanceIcons(): MrpConsumerAppearanceUpdateResult {
    if (!this.appearanceCustomizationEnabled || !this.appearanceSettingsPath) {
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "Appearance customization is not enabled for this application.",
      };
    }
    try {
      const nextPreferences = { ...this.appearancePreferences };
      delete nextPreferences.dockIconPath;
      delete nextPreferences.trayIconPath;
      writeAppearancePreferences(this.appearanceSettingsPath, nextPreferences);
      this.appearancePreferences = nextPreferences;
      this.appearanceLoadError = undefined;
      this.applyAppearancePreferences();
      if (this.managedAppearanceDirectory) {
        rmSync(path.join(this.managedAppearanceDirectory, "dock.png"), {
          force: true,
        });
        rmSync(path.join(this.managedAppearanceDirectory, "tray.png"), {
          force: true,
        });
      }
      return { status: "accepted", settings: this.getAppearanceSettings() };
    } catch (error) {
      console.error("Failed to reset appearance settings.", error);
      return {
        status: "rejected",
        settings: this.getAppearanceSettings(),
        detail: "The default icons could not be restored.",
      };
    }
  }

  private applyAppearancePreferences(): void {
    this.dockIconPath = this.appearancePreferences.dockIconPath ?? this.options.icons?.dockIconPath;
    this.trayIconPath = this.appearancePreferences.trayIconPath ?? this.options.icons?.trayIconPath;
    this.trayIcon2xPath = this.appearancePreferences.trayIconPath ? undefined : this.options.icons?.trayIcon2xPath;
    this.setDockIcon();
    this.applyTrayIcon();
  }

  private getInitialWindowBounds(): MrpConsumerWindowBounds {
    const size = this.options.window?.initialSize ?? "small";
    const workArea = screen.getPrimaryDisplay().workAreaSize;
    const persistedSize = readWindowSize(this.getWindowStatePath());
    return resolveInitialWindowBounds(size, persistedSize, workArea);
  }

  private createWindow(): BrowserWindow {
    this.userResizedWindow = false;
    const bounds = this.getInitialWindowBounds();
    const currentFilePath = fileURLToPath(import.meta.url);
    const currentDirectory = path.dirname(currentFilePath);
    const browserWindow = new BrowserWindow({
      width: bounds.width,
      height: bounds.height,
      minWidth: 360,
      minHeight: 320,
      fullscreen: bounds.fullScreen,
      fullscreenable: true,
      title: this.applicationName,
      show: this.showOnLaunch,
      resizable: true,
      webPreferences: {
        preload: path.join(currentDirectory, "../preload/index.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const rendererHtml = path.join(currentDirectory, "../renderer/index.html");
    const openExternalLink = (candidate: string): void => {
      const externalUrl = resolveExternalHttpUrl(candidate);
      if (!externalUrl) {
        return;
      }
      void shell.openExternal(externalUrl).catch((error: unknown) => {
        console.warn(`Failed to open external link ${externalUrl}.`, error);
      });
    };
    browserWindow.webContents.setWindowOpenHandler(({ url }) => {
      openExternalLink(url);
      return { action: "deny" };
    });
    browserWindow.webContents.on("will-navigate", (event, url) => {
      if (!resolveExternalHttpUrl(url)) {
        return;
      }
      event.preventDefault();
      openExternalLink(url);
    });
    void browserWindow.loadFile(rendererHtml);
    browserWindow.webContents.on("did-finish-load", () => {
      browserWindow.setTitle(this.applicationName);
    });
    browserWindow.on("will-resize", () => {
      this.userResizedWindow = true;
    });
    browserWindow.on("resize", () => {
      if (this.userResizedWindow) {
        this.scheduleWindowSizePersistence(browserWindow);
      }
    });
    browserWindow.on("close", () => {
      this.persistWindowSize(browserWindow);
    });
    browserWindow.on("closed", () => {
      if (this.consumerWindow === browserWindow) {
        this.consumerWindow = null;
      }
    });

    if (!this.disableAutoHide) {
      browserWindow.on("blur", () => {
        browserWindow.hide();
      });
    }

    return browserWindow;
  }

  private getWindowStatePath(): string {
    return path.join(app.getPath("userData"), "window-state.json");
  }

  private scheduleWindowSizePersistence(browserWindow: BrowserWindow): void {
    if (this.windowSizePersistenceTimer) {
      clearTimeout(this.windowSizePersistenceTimer);
    }
    this.windowSizePersistenceTimer = setTimeout(() => {
      this.windowSizePersistenceTimer = null;
      this.persistWindowSize(browserWindow);
    }, 150);
  }

  private persistWindowSize(browserWindow: BrowserWindow | null): void {
    if (this.windowSizePersistenceTimer) {
      clearTimeout(this.windowSizePersistenceTimer);
      this.windowSizePersistenceTimer = null;
    }
    if (
      !this.userResizedWindow ||
      !browserWindow ||
      browserWindow.isDestroyed() ||
      browserWindow.isFullScreen() ||
      browserWindow.isMaximized() ||
      browserWindow.isMinimized()
    ) {
      return;
    }
    const { width, height } = browserWindow.getBounds();
    try {
      writeWindowSize(this.getWindowStatePath(), { width, height });
    } catch (error) {
      console.warn("Failed to persist the MRP window size.", error);
    }
  }

  private showWindow(browserWindow: BrowserWindow): void {
    if (browserWindow.isMinimized()) {
      browserWindow.restore();
    }
    if (process.platform === "darwin") {
      app.focus({ steal: true });
      app.dock?.show();
    }
    browserWindow.show();
    browserWindow.moveTop();
    browserWindow.focus();
  }

  private toggleWindow(browserWindow: BrowserWindow): void {
    if (browserWindow.isVisible() && browserWindow.isFocused()) {
      browserWindow.hide();
      return;
    }
    this.showWindow(browserWindow);
  }

  private createTray(): Tray | null {
    const image = this.createTrayImage();
    if (!image) {
      return null;
    }
    const applicationTray = new Tray(image);
    applicationTray.setToolTip(this.applicationName);
    applicationTray.on("click", () => {
      this.consumerWindow ??= this.createWindow();
      this.toggleWindow(this.consumerWindow);
    });
    return applicationTray;
  }

  private createTrayImage(): NativeImage | null {
    if (!this.trayIconPath) {
      return null;
    }
    const sourceImage = nativeImage.createFromPath(this.trayIconPath);
    if (sourceImage.isEmpty()) {
      console.warn(`Failed to load the tray icon from ${this.trayIconPath}.`);
      return null;
    }
    const image = sourceImage.resize({ height: 16, quality: "best" });
    const trayIcon2xPath = this.trayIcon2xPath;
    if (trayIcon2xPath) {
      const retinaImage = nativeImage.createFromPath(trayIcon2xPath);
      if (retinaImage.isEmpty()) {
        console.warn(`Failed to load the Retina tray icon from ${trayIcon2xPath}.`);
      } else {
        const resizedRetinaImage = retinaImage.resize({
          height: 32,
          quality: "best",
        });
        image.addRepresentation({
          scaleFactor: 2,
          buffer: resizedRetinaImage.toPNG(),
        });
      }
    }
    const isUserSelectedIcon = this.appearancePreferences.trayIconPath === this.trayIconPath;
    image.setTemplateImage(!isUserSelectedIcon);
    return image;
  }

  private applyTrayIcon(): void {
    const image = this.createTrayImage();
    if (!image) {
      this.tray?.destroy();
      this.tray = null;
      return;
    }
    if (this.tray) {
      this.tray.setImage(image);
      return;
    }
    this.tray = this.createTray();
  }

  private createMrpConsumerState(): MrpConsumerState {
    const connection = this.options.connection;
    if (!connection) {
      return {
        appId: null,
        primarySceneId: null,
        sceneIds: [],
        scenes: [],
        layoutCustomizationEnabled: this.options.layoutCustomization?.enabled ?? false,
        relayConnectionStatus: "disconnected",
        automationHosts: [],
        automationRuns: [],
      };
    }
    return {
      appId: connection.appId,
      primarySceneId: connection.primarySceneId,
      sceneIds: [...connection.sceneIds],
      scenes: connection.sceneIds.map((sceneId) => {
        const snapshot = this.sceneStates.get(sceneId)?.snapshot();
        const style = applyThemeOverride(snapshot?.style, this.options.appearance?.themeId);
        return {
          sceneId,
          label: snapshot?.label ?? sceneId,
          updatedAt: snapshot?.updatedAt ?? null,
          sequence: snapshot?.sequence ?? 0,
          elements: snapshot?.elements ?? [],
          ...(snapshot?.fragments ? { fragments: snapshot.fragments } : {}),
          ...(snapshot?.layout ? { layout: snapshot.layout } : {}),
          ...(style ? { style } : {}),
          ...(snapshot?.status ? { status: snapshot.status } : {}),
        };
      }),
      layoutCustomizationEnabled: this.options.layoutCustomization?.enabled ?? false,
      relayConnectionStatus: this.relayConnectionStatus,
      automationHosts: [...this.automationHosts],
      automationRuns: [...this.automationRuns.values()].sort((left, right) =>
        left.observedAt.localeCompare(right.observedAt),
      ),
    };
  }

  private publishLiveState(): void {
    this.liveState = this.createMrpConsumerState();
    this.consumerWindow?.webContents.send(IPC_LIVE_STATE_UPDATE, this.liveState);
  }

  private async refreshAutomationHostStatuses(): Promise<void> {
    const connection = this.options.connection;
    if (!connection || this.relayConnectionStatus !== "connected") {
      return;
    }
    const url = new URL(`/v1/apps/${encodeURIComponent(connection.appId)}/automation-hosts`, connection.relayUrl);
    try {
      const response = await fetch(url, {
        ...(connection.apiKey ? { headers: { Authorization: `Bearer ${connection.apiKey}` } } : {}),
      });
      if (!response.ok) {
        throw new Error(`Relay returned HTTP ${response.status}.`);
      }
      const body = (await response.json()) as { hosts?: MrpAutomationHostStatus[] };
      this.automationHosts = Array.isArray(body.hosts) ? body.hosts : [];
      this.publishLiveState();
    } catch (error) {
      console.warn("Failed to refresh automation-host status.", error);
    }
  }

  private connectRelay(): void {
    const connection = this.options.connection;
    if (!connection) {
      return;
    }

    const { apiKey, appId, relayUrl, sceneIds } = connection;
    this.relayConnectionStatus = "connecting";
    for (const sceneId of sceneIds) {
      this.sceneStates.set(sceneId, new SceneState(sceneId, appId));
    }
    this.liveState = this.createMrpConsumerState();
    const url = new URL(`/v1/apps/${encodeURIComponent(appId)}`, relayUrl);
    url.searchParams.set("consumerId", ELECTRON_CAPABILITIES.consumerId);
    for (const sceneId of sceneIds) {
      url.searchParams.append("sceneId", sceneId);
    }
    this.relayClient = new MrpWebSocketClient({
      url: url.toString(),
      createSocket: (socketUrl) => new NodeWebSocketAdapter(socketUrl, apiKey),
      onOpen: () => {
        this.relayConnectionStatus = "connected";
        this.publishLiveState();
        this.relayClient?.send(ELECTRON_CAPABILITIES);
        void this.refreshAutomationHostStatuses();
      },
      onMessage: (message: MrpMessage) => {
        if (message.messageType === "event_result") {
          this.interactionResults.resolve(message);
          return;
        }
        if (message.messageType === "automation_run_status") {
          this.recordAutomationRunStatus(message);
          return;
        }
        if (message.messageType !== "frame") {
          return;
        }
        const sceneState = this.sceneStates.get(message.sceneId);
        if (!sceneState) {
          console.error(`Ignored MRP frame for unconfigured scene '${message.sceneId}'.`);
          return;
        }
        try {
          if (message.frameType === "key") {
            sceneState.applyKeyFrame(message);
          } else {
            sceneState.applyDeltaFrame(message);
          }
          this.updateAutomationRunPublications(message.sceneId, message.timestamp);
          this.publishLiveState();
        } catch (error) {
          console.error("Failed to apply MRP relay frame.", error);
          this.relayClient?.requestKeyframe(appId, message.sceneId, "error");
        }
      },
      onSequenceGap: (sceneId, expected, actual) => {
        console.warn(`MRP relay sequence gap for '${sceneId}'; expected ${expected}, received ${actual}.`);
      },
      onError: (error) => {
        console.error("MRP relay connection failed.", error);
      },
      onClose: () => {
        this.relayConnectionStatus = "connecting";
        this.publishLiveState();
        this.interactionResults.rejectAll("The relay connection closed before the producer responded.");
      },
    });
    this.automationHostStatusTimer = setInterval(() => {
      void this.refreshAutomationHostStatuses();
    }, 5_000);
    this.relayClient.connect();
  }

  private recordAutomationRunStatus(message: AutomationRunStatusMessage): void {
    const current = this.automationRuns.get(message.eventId);
    const fragment = this.sceneStates
      .get(message.sceneId)
      ?.snapshot()
      .fragments?.find((candidate) => candidate.fragmentId === message.fragmentId);
    const publicationAlreadyUpdated =
      current?.publicationStatus === "updated" || (fragment?.version ?? 0) > message.targetVersion;
    const publicationStatus = publicationAlreadyUpdated
      ? "updated"
      : current?.publicationStatus === "not_received" || message.executionStatus === "timed_out"
        ? "not_received"
        : "awaiting";
    this.automationRuns.set(message.eventId, {
      ...message,
      publicationStatus,
      ...(current?.publishedAt
        ? { publishedAt: current.publishedAt }
        : publicationAlreadyUpdated
          ? { publishedAt: fragment?.dataAsOf ?? message.observedAt }
          : {}),
    });
    while (this.automationRuns.size > 50) {
      const oldestEventId = this.automationRuns.keys().next().value;
      if (typeof oldestEventId !== "string") {
        break;
      }
      this.automationRuns.delete(oldestEventId);
    }
    this.publishLiveState();
  }

  private updateAutomationRunPublications(sceneId: string, publishedAt: string): void {
    const fragments = this.sceneStates.get(sceneId)?.snapshot().fragments ?? [];
    for (const [eventId, run] of this.automationRuns) {
      if (run.sceneId !== sceneId || run.publicationStatus === "updated") {
        continue;
      }
      const fragment = fragments.find((candidate) => candidate.fragmentId === run.fragmentId);
      if (!fragment || fragment.version <= run.targetVersion) {
        continue;
      }
      this.automationRuns.set(eventId, {
        ...run,
        publicationStatus: "updated",
        publishedAt,
      });
    }
  }

  private async removeSceneFragment(
    request: RemoveSceneFragmentRequest,
  ): Promise<{ status: "accepted" | "rejected"; detail?: string }> {
    const connection = this.options.connection;
    if (!connection?.adminApiKey) {
      return {
        status: "rejected",
        detail: "Fragment removal is not configured for this consumer.",
      };
    }
    if (
      !request ||
      request.appId !== connection.appId ||
      !connection.sceneIds.includes(request.sceneId) ||
      !request.fragmentId ||
      !Number.isInteger(request.version)
    ) {
      return { status: "rejected", detail: "The fragment removal request is invalid." };
    }

    const url = new URL(
      `/v1/apps/${encodeURIComponent(request.appId)}` +
        `/scenes/${encodeURIComponent(request.sceneId)}` +
        `/fragments/${encodeURIComponent(request.fragmentId)}`,
      connection.relayUrl,
    );
    try {
      const response = await fetch(url, {
        method: "DELETE",
        headers: {
          authorization: "Bearer " + connection.adminApiKey,
          "if-match": `"${request.version}"`,
        },
      });
      if (response.ok) {
        return { status: "accepted" };
      }
      if (response.status === 409) {
        return {
          status: "rejected",
          detail: "The fragment changed. Wait for the MRP consumer to refresh and try again.",
        };
      }
      if (response.status === 404) {
        return {
          status: "rejected",
          detail: "The fragment no longer exists.",
        };
      }
      return {
        status: "rejected",
        detail: "The relay rejected the fragment removal request.",
      };
    } catch {
      return {
        status: "rejected",
        detail: "The relay is unavailable. The fragment was not removed.",
      };
    }
  }

  private sendInteractionEvent(request: MrpInteractionEvent): Promise<MrpConsumerActionResult> {
    const connection = this.options.connection;
    const relayClient = this.relayClient;
    const hasOneTarget = Boolean(request?.fragmentId) !== Boolean(request?.elementId);
    if (
      !connection ||
      !relayClient ||
      !request ||
      request.appId !== connection.appId ||
      !connection.sceneIds.includes(request.sceneId) ||
      !hasOneTarget ||
      !request.action ||
      !Number.isInteger(request.baseSequence) ||
      request.baseSequence < 0 ||
      typeof request.payload !== "object" ||
      request.payload === null
    ) {
      return Promise.resolve({
        status: "rejected",
        reasonCode: "invalid_action_payload",
        detail: "The interaction request is invalid.",
      });
    }

    const eventId = randomUUID();
    const result = this.interactionResults.wait(eventId);
    try {
      relayClient.send({
        messageType: "interaction_event",
        eventId,
        appId: request.appId,
        sceneId: request.sceneId,
        ...(request.fragmentId ? { fragmentId: request.fragmentId } : {}),
        ...(request.elementId ? { elementId: request.elementId } : {}),
        action: request.action,
        baseSequence: request.baseSequence,
        payload: request.payload,
        timestamp: new Date().toISOString(),
      });
    } catch {
      this.interactionResults.reject(eventId, "The relay is unavailable. The interaction was not submitted.");
    }
    return result.then((actionResult) => {
      if (
        actionResult.status === "accepted" &&
        request.action === ACTION_AUTOMATION_RUN &&
        request.fragmentId &&
        actionResult.automationRun
      ) {
        this.recordAutomationRunStatus({
          messageType: "automation_run_status",
          eventId,
          appId: request.appId,
          sceneId: request.sceneId,
          fragmentId: request.fragmentId,
          producerId: actionResult.automationRun.producerId,
          runId: actionResult.automationRun.runId,
          executionSessionId: actionResult.automationRun.executionSessionId,
          targetVersion: actionResult.automationRun.targetVersion,
          executionStatus: "running",
          observedAt: new Date().toISOString(),
        });
      }
      return { ...actionResult, eventId };
    });
  }
}
