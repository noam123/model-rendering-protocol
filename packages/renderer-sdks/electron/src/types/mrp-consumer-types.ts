import type {
  CapabilitiesMessage,
  AutomationRunStatusMessage,
  EventResultMessage,
  InteractionErrorCode,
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

export type MrpRelayConnectionStatus = "connecting" | "connected" | "disconnected";

export interface MrpAutomationHostStatus {
  hostId: string;
  displayName: string;
  status: "stopped" | "listening" | "authenticated" | "disconnected";
  authenticatedAt?: string;
}

export interface MrpConsumerAutomationRunStatus extends AutomationRunStatusMessage {
  publicationStatus: "awaiting" | "updated" | "not_received";
  publishedAt?: string;
}

/** Renderer state derived from every configured scene in one MRP app. */
export interface MrpConsumerState {
  appId: string | null;
  primarySceneId: string | null;
  sceneIds: string[];
  scenes: MrpConsumerSceneState[];
  layoutCustomizationEnabled?: boolean;
  relayConnectionStatus?: MrpRelayConnectionStatus;
  automationHosts?: MrpAutomationHostStatus[];
  automationRuns?: MrpConsumerAutomationRunStatus[];
}

/** Initial dimensions and display mode for the consumer window. */
export interface MrpConsumerWindowBounds {
  width: number;
  height: number;
  fullScreen: boolean;
}

export type MrpInteractionEvent = Pick<
  InteractionEventMessage,
  "appId" | "sceneId" | "fragmentId" | "elementId" | "action" | "baseSequence" | "payload"
>;

export interface MrpConsumerActionResult {
  status: "accepted" | "rejected";
  eventId?: string;
  reasonCode?: InteractionErrorCode;
  detail?: string;
  automationRun?: EventResultMessage["automationRun"];
}

export interface ReloadAutomationConfigurationResult {
  status: "accepted" | "rejected";
  bindingCount?: number;
  bindingConfigured?: boolean;
  detail?: string;
}

export interface RemoveSceneFragmentRequest {
  appId: string;
  sceneId: string;
  fragmentId: string;
  version: number;
}

export interface RefreshSceneFragmentRequest {
  appId: string;
  sceneId: string;
  fragmentId: string;
}

export interface RefreshSceneFragmentResult extends MrpConsumerActionResult {
  errorCode?: "pending_publication_not_found";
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
  refreshSceneFragment: (request: RefreshSceneFragmentRequest) => Promise<RefreshSceneFragmentResult>;
  reloadAutomationConfiguration: (producerId: string) => Promise<ReloadAutomationConfigurationResult>;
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
