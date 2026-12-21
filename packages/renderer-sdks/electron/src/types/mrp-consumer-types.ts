import type {
  CapabilitiesMessage,
  InteractionEventMessage,
  SceneElement,
  SceneFragmentDescriptor,
  SceneLayout,
  SceneStyle,
  SceneStatus,
} from "@mrp/core";

export interface MrpConsumerSceneState {
  sceneId: string;
  label: string;
  updatedAt: string | null;
  sequence: number;
  elements: SceneElement[];
  fragments?: SceneFragmentDescriptor[];
  layout?: SceneLayout;
  style?: SceneStyle;
  status?: SceneStatus;
}

/** Renderer state derived from every configured scene in one MRP app. */
export interface MrpConsumerState {
  appId: string | null;
  primarySceneId: string | null;
  sceneIds: string[];
  scenes: MrpConsumerSceneState[];
  layoutCustomizationEnabled?: boolean;
}

/** Initial dimensions and display mode for the consumer window. */
export interface MrpConsumerWindowBounds {
  width: number;
  height: number;
  fullScreen: boolean;
}

export type MrpInteractionEvent = Pick<
  InteractionEventMessage,
  "appId" | "sceneId" | "elementId" | "action" | "baseSequence" | "payload"
>;

export interface MrpConsumerActionResult {
  status: "accepted" | "rejected";
  detail?: string;
}

export interface RemoveSceneFragmentRequest {
  appId: string;
  sceneId: string;
  fragmentId: string;
  version: number;
}

export type MrpConsumerIconKind = "dock" | "tray";
export type MrpConsumerColorScheme = NonNullable<SceneStyle["colorScheme"]>;

export interface MrpConsumerAppearanceSettings {
  enabled: boolean;
  dockIconSource: "default" | "custom";
  trayIconSource: "default" | "custom";
  colorScheme?: MrpConsumerColorScheme;
  loadError?: string;
}

export interface MrpConsumerAppearanceUpdateResult {
  status: "accepted" | "rejected" | "cancelled";
  settings: MrpConsumerAppearanceSettings;
  detail?: string;
}

export interface MrpPreloadApi {
  getCapabilities: () => Promise<CapabilitiesMessage>;
  getInitialState: () => Promise<MrpConsumerState>;
  sendInteractionEvent: (event: MrpInteractionEvent) => Promise<MrpConsumerActionResult>;
  removeSceneFragment: (request: RemoveSceneFragmentRequest) => Promise<MrpConsumerActionResult>;
  getAppearanceSettings: () => Promise<MrpConsumerAppearanceSettings>;
  setAppearanceColorScheme: (colorScheme: MrpConsumerColorScheme) => Promise<MrpConsumerAppearanceUpdateResult>;
  chooseAppearanceIcon: (kind: MrpConsumerIconKind) => Promise<MrpConsumerAppearanceUpdateResult>;
  resetAppearanceIcons: () => Promise<MrpConsumerAppearanceUpdateResult>;
  subscribeState: (listener: (state: MrpConsumerState) => void) => () => void;
}

declare global {
  interface Window {
    mrp: MrpPreloadApi;
  }
}
