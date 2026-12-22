import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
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
import type {
  MrpConsumerActionResult,
  MrpConsumerIconKind,
  MrpInteractionEvent,
  MrpConsumerState,
  MrpPreloadApi,
  RemoveSceneFragmentRequest,
  RefreshSceneFragmentRequest,
} from "../types/mrp-consumer-types.js";

const emptyState: MrpConsumerState = {
  appId: null,
  primarySceneId: null,
  sceneIds: [],
  scenes: [],
  relayConnectionStatus: "disconnected",
  automationHosts: [],
  automationRuns: [],
};

const api: MrpPreloadApi = {
  async getCapabilities() {
    return ELECTRON_CAPABILITIES;
  },
  async getInitialState() {
    const liveState = await ipcRenderer.invoke(IPC_GET_LIVE_STATE);
    return liveState ?? emptyState;
  },
  async sendInteractionEvent(event: MrpInteractionEvent): Promise<MrpConsumerActionResult> {
    return ipcRenderer.invoke(IPC_SEND_INTERACTION_EVENT, event);
  },
  async removeSceneFragment(request: RemoveSceneFragmentRequest): Promise<MrpConsumerActionResult> {
    return ipcRenderer.invoke(IPC_REMOVE_SCENE_FRAGMENT, request);
  },
  async refreshSceneFragment(request: RefreshSceneFragmentRequest) {
    return ipcRenderer.invoke(IPC_REFRESH_SCENE_FRAGMENT, request);
  },
  async reloadAutomationConfiguration(producerId: string) {
    return ipcRenderer.invoke(IPC_RELOAD_AUTOMATION_CONFIGURATION, producerId);
  },
  async getAppearanceSettings() {
    return ipcRenderer.invoke(IPC_GET_APPEARANCE_SETTINGS);
  },
  async setAppearanceColorScheme(colorScheme) {
    return ipcRenderer.invoke(IPC_SET_APPEARANCE_COLOR_SCHEME, colorScheme);
  },
  async chooseAppearanceIcon(kind: MrpConsumerIconKind) {
    return ipcRenderer.invoke(IPC_CHOOSE_APPEARANCE_ICON, kind);
  },
  async resetAppearanceIcons() {
    return ipcRenderer.invoke(IPC_RESET_APPEARANCE_ICONS);
  },
  subscribeState(listener: (state: MrpConsumerState) => void) {
    const handler = (_event: IpcRendererEvent, state: MrpConsumerState) => {
      listener(state);
    };
    ipcRenderer.on(IPC_LIVE_STATE_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_LIVE_STATE_UPDATE, handler);
    };
  },
};

contextBridge.exposeInMainWorld("mrp", api);
