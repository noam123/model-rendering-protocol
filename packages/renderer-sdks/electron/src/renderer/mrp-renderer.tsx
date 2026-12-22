import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { SceneElement, SceneFragmentDescriptor, SceneLayout, SceneStyle, SceneStatus } from "@mrp/core";
import { ACTION_AUTOMATION_RUN } from "@mrp/core/interactions";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { KpiSummaryWidget } from "./widgets/KpiSummaryWidget.js";
import { MetricGroupWidget } from "./widgets/MetricGroupWidget.js";
import { MetricWidget } from "./widgets/MetricWidget.js";
import { TableWidget } from "./widgets/TableWidget.js";
import { tableSortStorageKey } from "./widgets/table-widget-utils.js";
import { TextWidget } from "./widgets/TextWidget.js";
import { LineChartWidget } from "./widgets/line-chart-widget.js";
import { rendererThemeRegistry } from "./themes/registry.js";
import {
  CANONICAL_GRID_COLUMNS,
  GRID_ROW_HEIGHT,
  createDefaultFragmentGridLayout,
  gridColumnsForWidth,
  parseFragmentGridLayout,
  reconcileFragmentGridLayout,
  resolveGridCollisions,
  toDisplayGridPlacement,
} from "./fragment-grid-layout-utils.js";
import { collectUpdatedProducerIds, producerIdsForScene, resolveFragmentSceneId } from "./fragment-navigation-utils.js";
import type { FragmentGridPlacement } from "../types/fragment-grid-layout-types.js";
import type {
  MrpAutomationHostStatus,
  MrpConsumerActionResult,
  MrpConsumerAppearanceUpdateResult,
  MrpConsumerAutomationRunStatus,
  MrpConsumerColorScheme,
  MrpRelayConnectionStatus,
} from "../types/mrp-consumer-types.js";
import { collectWarningBannerKeys, retainActiveWarningDismissals, warningBannerKey } from "./status-banner-utils.js";

const HIDDEN_FRAGMENT_STORAGE_PREFIX = "mrp.hiddenFragments.";
const FRAGMENT_GRID_STORAGE_PREFIX = "mrp.fragmentGrid.";
const FRAGMENT_GRID_HINT_STORAGE_PREFIX = "mrp.fragmentGridHintDismissed.";
const GRID_GAP = 12;

interface InteractionErrorState {
  message: string;
  reasonCode?: MrpConsumerActionResult["reasonCode"];
  recoveryPending?: boolean;
}

interface AutomationRunPhase {
  phase: "submitting" | "accepted";
  tabSceneId: string;
}

export function resolveAutomationConfigurationRecovery(
  error: InteractionErrorState,
  onClick: () => void,
):
  | {
      label: string;
      pending: boolean;
      onClick: () => void;
    }
  | undefined {
  if (
    error.reasonCode !== "automation_binding_unavailable" &&
    error.reasonCode !== "automation_configuration_unavailable"
  ) {
    return undefined;
  }
  return {
    label: "Reload Automation Configuration",
    pending: error.recoveryPending === true,
    onClick,
  };
}
const COLOR_MODE_CHOICES = [
  {
    value: "light",
    label: "Light",
    icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  },
  { value: "dark", label: "Dark", icon: "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" },
  { value: "system", label: "System", icon: "M3 4h18v13H3ZM12 17v4m-4 0h8" },
  {
    value: "high-contrast",
    label: "High contrast",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m0-14h5m-5 3h7m-7 3h7m-7 3h5",
  },
] as const;

function hiddenFragmentStorageKey(appId: string, sceneId: string): string {
  return `${HIDDEN_FRAGMENT_STORAGE_PREFIX}${appId}.${sceneId}`;
}

function loadHiddenFragmentIds(appId: string | null, sceneId: string | null): Set<string> {
  if (!appId || !sceneId) {
    return new Set();
  }
  try {
    const stored = localStorage.getItem(hiddenFragmentStorageKey(appId, sceneId));
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : []);
  } catch {
    return new Set();
  }
}

function saveHiddenFragmentIds(appId: string, sceneId: string, fragmentIds: Set<string>): void {
  try {
    localStorage.setItem(hiddenFragmentStorageKey(appId, sceneId), JSON.stringify([...fragmentIds].sort()));
  } catch {
    // The in-memory preference still applies when browser storage is unavailable.
  }
}

function fragmentGridStorageKey(appId: string, sceneId: string): string {
  return `${FRAGMENT_GRID_STORAGE_PREFIX}${appId}.${sceneId}`;
}

function fragmentGridHintStorageKey(appId: string, sceneId: string): string {
  return `${FRAGMENT_GRID_HINT_STORAGE_PREFIX}${appId}.${sceneId}`;
}

function loadFragmentGridLayout(appId: string | null, sceneId: string | null): FragmentGridPlacement[] {
  if (!appId || !sceneId) {
    return [];
  }
  try {
    const stored = localStorage.getItem(fragmentGridStorageKey(appId, sceneId));
    return parseFragmentGridLayout(stored);
  } catch {
    return [];
  }
}

function saveFragmentGridLayout(appId: string, sceneId: string, placements: FragmentGridPlacement[]): void {
  try {
    localStorage.setItem(fragmentGridStorageKey(appId, sceneId), JSON.stringify(placements));
  } catch {
    // The in-memory preference still applies when browser storage is unavailable.
  }
}

function loadFragmentGridHintDismissed(appId: string | null, sceneId: string | null): boolean {
  if (!appId || !sceneId) {
    return false;
  }
  try {
    return localStorage.getItem(fragmentGridHintStorageKey(appId, sceneId)) === "true";
  } catch {
    return false;
  }
}

function formatStatusTimestamp(timestamp: string): string {
  const parsedTimestamp = new Date(timestamp);
  if (Number.isNaN(parsedTimestamp.getTime())) {
    return timestamp;
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsedTimestamp);
}

function DataTimestamp({ timestamp }: { timestamp: string | undefined }) {
  if (!timestamp) {
    return null;
  }
  return (
    <footer className="mrp-data-timestamp" title={timestamp}>
      Data as of {formatStatusTimestamp(timestamp)}
    </footer>
  );
}

function StatusIcon({ state }: { state: SceneStatus["state"] }) {
  return (
    <svg className={`mrp-status-icon mrp-status-icon--${state}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 22 21H2L12 3Z" />
      <path d="M12 9v5" />
      <circle cx="12" cy="17.5" r="1" />
    </svg>
  );
}

function OperationalStatusBanner({
  status,
  placement,
  onDismiss,
  dismissLabel,
}: {
  status: SceneStatus | undefined;
  placement: "scene" | "widget";
  onDismiss: (() => void) | undefined;
  dismissLabel: string;
}) {
  if (!status || status.state === "ready") {
    return null;
  }
  return (
    <section
      className={`mrp-scene-status mrp-scene-status--${status.state} mrp-scene-status--${placement}${onDismiss ? " mrp-scene-status--dismissible" : ""}`}
      role={status.state === "error" ? "alert" : "status"}
    >
      <div className="mrp-status-heading">
        <StatusIcon state={status.state} />
        <strong>
          {status.message ??
            (status.state === "error"
              ? "Unable to refresh this widget"
              : status.state === "degraded"
                ? "This widget is partially available"
                : "This widget is updating")}
        </strong>
      </div>
      {status.lastSuccessfulAt ? (
        <span className="mrp-status-stale" title={status.lastSuccessfulAt}>
          Stale data - last successful update {formatStatusTimestamp(status.lastSuccessfulAt)}
        </span>
      ) : null}
      {status.detail ? <span>{status.detail}</span> : null}
      {status.code ? (
        <span className="mrp-status-code">
          Code: <code>{status.code}</code>
        </span>
      ) : null}
      {onDismiss ? (
        <button
          type="button"
          className="mrp-status-dismiss"
          aria-label={dismissLabel}
          title="Dismiss this warning"
          onClick={(event) => {
            event.stopPropagation();
            onDismiss();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      ) : null}
    </section>
  );
}

export function InteractionErrorNotice({
  fragment,
  message,
  onDismiss,
  recoveryAction,
}: {
  fragment: SceneFragmentDescriptor;
  message: string;
  onDismiss: () => void;
  recoveryAction?:
    | {
        label: string;
        pending: boolean;
        onClick: () => void;
      }
    | undefined;
}) {
  return (
    <div className="mrp-interaction-error" role="alert">
      <div className="mrp-interaction-error__content">
        <span className="mrp-interaction-error__message">{message}</span>
        {recoveryAction ? (
          <button
            type="button"
            className="mrp-interaction-error__recovery"
            disabled={recoveryAction.pending}
            onClick={recoveryAction.onClick}
          >
            {recoveryAction.pending ? "Reloading..." : recoveryAction.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        className="mrp-interaction-error__dismiss"
        aria-label={`Dismiss ${fragment.label} interaction error`}
        title="Dismiss"
        onClick={onDismiss}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}

export function AutomationConnectionStatus({
  relayStatus,
  automationHosts,
}: {
  relayStatus: MrpRelayConnectionStatus;
  automationHosts: MrpAutomationHostStatus[];
}) {
  const authenticatedHosts = automationHosts.filter((host) => host.status === "authenticated");
  const singleHost = authenticatedHosts[0] ?? automationHosts[0];
  const state =
    relayStatus !== "connected"
      ? "connecting"
      : authenticatedHosts.length > 0
        ? "connected"
        : automationHosts.length > 0
          ? "disconnected"
          : "unavailable";
  const label =
    state === "connected"
      ? authenticatedHosts.length === 1
        ? (singleHost?.displayName ?? "Automation controller")
        : `${authenticatedHosts.length} automation controllers`
      : state === "connecting"
        ? "Relay connecting"
        : state === "disconnected"
          ? `${singleHost?.displayName ?? "Automation controller"} disconnected`
          : "Automation controller unavailable";
  const hostSummary = automationHosts.map((host) => `${host.displayName} (${host.hostId}): ${host.status}`).join(", ");
  return (
    <span className={`mrp-automation-status mrp-automation-status--${state}`} role="status" title={hostSummary || label}>
      <span className="mrp-automation-status__dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function formatExecutionStatus(status: MrpConsumerAutomationRunStatus["executionStatus"]): string {
  switch (status) {
    case "running":
      return "Running";
    case "needs_input":
      return "Needs input";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "timed_out":
      return "Monitor timed out";
    default:
      return "Status unavailable";
  }
}

function renderElement(element: SceneElement, appId: string | null, sceneId: string | null): JSX.Element | null {
  switch (element.type) {
    case "metric":
      return <MetricWidget element={element} />;
    case "metric-group":
      return <MetricGroupWidget element={element} />;
    case "kpi-summary":
      return <KpiSummaryWidget element={element} />;
    case "table": {
      const preferenceKey = tableSortStorageKey(appId, sceneId, element.id);
      return <TableWidget key={preferenceKey ?? element.id} element={element} preferenceKey={preferenceKey} />;
    }
    case "text":
      return <TextWidget element={element} />;
    case "chart":
      return <LineChartWidget element={element} />;
    default:
      return null;
  }
}

export function resolveAutomationRunStatusLabel(
  phase: "submitting" | "accepted" | undefined,
  runStatus: MrpConsumerAutomationRunStatus | undefined,
  publishedFragmentState: SceneStatus["state"] | undefined,
): string | null {
  switch (phase) {
    case "submitting":
      return "Sending run request";
    case "accepted":
      return "Run accepted";
  }
  if (!runStatus) {
    return null;
  }
  if (runStatus.publicationStatus === "updated") {
    switch (publishedFragmentState) {
      case "error":
        return "Producer reported error";
      case "degraded":
        return "Update degraded";
      default:
        return "Update received";
    }
  }
  if (runStatus.publicationStatus === "not_received") {
    return "Update not received";
  }
  if (runStatus.executionStatus === "completed") {
    return "Awaiting update";
  }
  return formatExecutionStatus(runStatus.executionStatus);
}

export function isAutomationRunPending(runStatus: MrpConsumerAutomationRunStatus): boolean {
  return (
    runStatus.publicationStatus !== "updated" &&
    (["running", "needs_input", "unknown"].includes(runStatus.executionStatus) ||
      (runStatus.executionStatus === "completed" && runStatus.publicationStatus === "awaiting"))
  );
}

export function resolveAutomationRunTabSceneId(
  runStatus: MrpConsumerAutomationRunStatus,
  scenes: Parameters<typeof resolveFragmentSceneId>[1],
  primarySceneId: string | null,
): string {
  if (runStatus.sceneId !== primarySceneId) {
    return runStatus.sceneId;
  }
  const sourceFragment = scenes
    .find((scene) => scene.sceneId === runStatus.sceneId)
    ?.fragments?.find(
      (fragment) => fragment.fragmentId === runStatus.fragmentId && fragment.producerId === runStatus.producerId,
    );
  return sourceFragment
    ? (resolveFragmentSceneId(sourceFragment, scenes, primarySceneId) ?? runStatus.sceneId)
    : runStatus.sceneId;
}

export function resolveLatestAutomationRunForProducer(
  producerId: string,
  automationRuns: Iterable<MrpConsumerAutomationRunStatus>,
): MrpConsumerAutomationRunStatus | undefined {
  return [...automationRuns]
    .filter((run) => run.producerId === producerId)
    .sort((left, right) => right.observedAt.localeCompare(left.observedAt))[0];
}

export function filterHiddenFragmentElements(
  elements: SceneElement[],
  fragments: SceneFragmentDescriptor[],
  hiddenFragmentIds: ReadonlySet<string>,
): SceneElement[] {
  const hiddenElementIds = new Set(
    fragments
      .filter((fragment) => hiddenFragmentIds.has(fragment.fragmentId))
      .flatMap((fragment) => fragment.elementIds),
  );
  return elements.filter((element) => !hiddenElementIds.has(element.id));
}

export function isCustomizableOverviewScene(
  enabled: boolean,
  sceneId: string | null,
  primarySceneId: string | null,
  fragmentCount: number,
): boolean {
  return enabled && sceneId !== null && sceneId === primarySceneId && fragmentCount > 0;
}

export function MrpRenderer({
  appId,
  primarySceneId,
  sceneIds,
  scenes,
  layoutCustomizationEnabled = false,
  relayConnectionStatus = "disconnected",
  automationHosts = [],
  automationRuns = [],
}: {
  appId: string | null;
  primarySceneId: string | null;
  sceneIds: string[];
  scenes: Array<{
    sceneId: string;
    label: string;
    updatedAt: string | null;
    sequence: number;
    elements: SceneElement[];
    fragments?: SceneFragmentDescriptor[];
    layout?: SceneLayout;
    style?: SceneStyle;
    status?: SceneStatus;
  }>;
  layoutCustomizationEnabled?: boolean;
  relayConnectionStatus?: MrpRelayConnectionStatus;
  automationHosts?: MrpAutomationHostStatus[];
  automationRuns?: MrpConsumerAutomationRunStatus[];
}) {
  const [activeSceneId, setActiveSceneId] = useState<string | null>(primarySceneId ?? sceneIds[0] ?? null);
  const [unseenProducerIds, setUnseenProducerIds] = useState<Set<string>>(new Set());
  const previousFragmentVersionsRef = useRef<Map<string, number>>(new Map());
  const previousAppIdRef = useRef<string | null>(appId);
  useEffect(() => {
    if (!activeSceneId || !sceneIds.includes(activeSceneId)) {
      setActiveSceneId(primarySceneId ?? sceneIds[0] ?? null);
    }
  }, [activeSceneId, primarySceneId, sceneIds]);
  const activeScene = scenes.find((scene) => scene.sceneId === activeSceneId);
  const sceneId = activeScene?.sceneId ?? activeSceneId;
  const elements = activeScene?.elements ?? [];
  const fragments = activeScene?.fragments;
  const layout = activeScene?.layout;
  const style = activeScene?.style;
  const status = activeScene?.status;
  const [hiddenFragmentIds, setHiddenFragmentIds] = useState<Set<string>>(() => loadHiddenFragmentIds(appId, sceneId));
  const [managedFragment, setManagedFragment] = useState<SceneFragmentDescriptor | null>(null);
  const [automationRunPhases, setAutomationRunPhases] = useState<Map<string, AutomationRunPhase>>(new Map());
  const [optimisticAutomationRuns, setOptimisticAutomationRuns] = useState<Map<string, MrpConsumerAutomationRunStatus>>(
    new Map(),
  );
  const [interactionErrors, setInteractionErrors] = useState<Map<string, InteractionErrorState>>(new Map());
  const [showHiddenFragments, setShowHiddenFragments] = useState(false);
  const [removalError, setRemovalError] = useState<string | null>(null);
  const [appearanceSettings, setAppearanceSettings] = useState<Awaited<
    ReturnType<typeof window.mrp.getAppearanceSettings>
  > | null>(null);
  const [showAppearanceSettings, setShowAppearanceSettings] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [dismissedWarningKeys, setDismissedWarningKeys] = useState<Set<string>>(() => new Set());
  const [isUpdatingAppearance, setIsUpdatingAppearance] = useState(false);
  const appearanceDialogRef = useRef<HTMLDialogElement>(null);
  const appearanceUpdatePendingRef = useRef(false);
  const [fragmentGridPlacements, setFragmentGridPlacements] = useState<FragmentGridPlacement[]>([]);
  const [fragmentGridWidth, setFragmentGridWidth] = useState(0);
  const [fragmentGridHintDismissed, setFragmentGridHintDismissed] = useState(() =>
    loadFragmentGridHintDismissed(appId, sceneId),
  );
  const [gridGesture, setGridGesture] = useState<{
    fragmentId: string;
    mode: "move" | "resize";
    startClientX: number;
    startClientY: number;
    startPlacement: FragmentGridPlacement;
  } | null>(null);
  const fragmentGridRef = useRef<HTMLDivElement>(null);
  const suppressCardActivationRef = useRef(false);
  const effectiveAutomationRuns = new Map(
    [...optimisticAutomationRuns.values()].map((run) => [run.eventId, run] as const),
  );
  for (const run of automationRuns) {
    effectiveAutomationRuns.set(run.eventId, run);
  }
  const busyAutomationSceneIds = new Set(
    [...effectiveAutomationRuns.values()]
      .filter(isAutomationRunPending)
      .map((run) => resolveAutomationRunTabSceneId(run, scenes, primarySceneId)),
  );
  for (const runPhase of automationRunPhases.values()) {
    busyAutomationSceneIds.add(runPhase.tabSceneId);
  }

  useEffect(() => {
    const { currentVersions, updatedProducerIds } = collectUpdatedProducerIds(
      previousFragmentVersionsRef.current,
      scenes,
    );
    previousFragmentVersionsRef.current = currentVersions;
    if (previousAppIdRef.current !== appId) {
      previousAppIdRef.current = appId;
      setUnseenProducerIds(new Set());
      return;
    }
    if (updatedProducerIds.size === 0) {
      return;
    }
    setUnseenProducerIds((current) => new Set([...current, ...updatedProducerIds]));
  }, [appId, scenes]);

  useEffect(() => {
    setHiddenFragmentIds(loadHiddenFragmentIds(appId, sceneId));
    setManagedFragment(null);
    setShowHiddenFragments(false);
    setRemovalError(null);
    setFragmentGridHintDismissed(loadFragmentGridHintDismissed(appId, sceneId));
  }, [appId, sceneId]);

  useEffect(() => {
    let active = true;
    void window.mrp.getAppearanceSettings().then(
      (settings) => {
        if (!active) return;
        setAppearanceSettings(settings);
        setAppearanceError(settings.loadError ?? null);
      },
      (error: unknown) => {
        console.error("Failed to load appearance settings.", error);
        if (active) setAppearanceError("Appearance settings could not be loaded. Reopen this app to try again.");
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (showAppearanceSettings) appearanceDialogRef.current?.showModal();
  }, [showAppearanceSettings]);

  const fragmentByElementId = useMemo(() => {
    const result = new Map<string, SceneFragmentDescriptor>();
    for (const fragment of fragments ?? []) {
      for (const elementId of fragment.elementIds) {
        result.set(elementId, fragment);
      }
    }
    return result;
  }, [fragments]);

  useEffect(() => {
    const activeKeys = collectWarningBannerKeys(appId, scenes);
    setDismissedWarningKeys((current) => retainActiveWarningDismissals(current, activeKeys));
  }, [appId, scenes]);

  const visibleElements = useMemo(
    () => filterHiddenFragmentElements(elements, fragments ?? [], hiddenFragmentIds),
    [elements, fragments, hiddenFragmentIds],
  );

  const hiddenFragments = (fragments ?? []).filter((fragment) => hiddenFragmentIds.has(fragment.fragmentId));
  const customizableFragments = useMemo(() => {
    const visibleElementIds = new Set(visibleElements.map((element) => element.id));
    return (fragments ?? []).filter((fragment) =>
      fragment.elementIds.some((elementId) => visibleElementIds.has(elementId)),
    );
  }, [fragments, visibleElements]);
  const customizableElementIds = useMemo(
    () => new Set(customizableFragments.flatMap((fragment) => fragment.elementIds)),
    [customizableFragments],
  );
  const unownedVisibleElements = visibleElements.filter((element) => !customizableElementIds.has(element.id));
  const defaultFragmentGridPlacements = useMemo(
    () => createDefaultFragmentGridLayout(customizableFragments, layout),
    [customizableFragments, layout],
  );
  const fragmentGridColumns = gridColumnsForWidth(fragmentGridWidth);
  const renderedFragmentGridPlacements =
    fragmentGridColumns === 1
      ? [...fragmentGridPlacements].sort((left, right) => left.y - right.y || left.x - right.x)
      : fragmentGridPlacements;
  const useCustomizableOverviewGrid = isCustomizableOverviewScene(
    layoutCustomizationEnabled,
    sceneId,
    primarySceneId,
    customizableFragments.length,
  );
  const rendererTheme = rendererThemeRegistry.resolve(style?.theme);
  const layoutType = layout?.type ?? "stack";
  const layoutStyle: CSSProperties =
    layoutType === "stack"
      ? {}
      : { gridTemplateColumns: `repeat(${Math.max(1, layout?.columns ?? 1)}, minmax(0, 1fr))` };

  useLayoutEffect(() => {
    const grid = fragmentGridRef.current;
    if (!grid || !useCustomizableOverviewGrid) {
      return;
    }
    const updateWidth = () => setFragmentGridWidth(grid.clientWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [useCustomizableOverviewGrid]);

  useEffect(() => {
    if (!useCustomizableOverviewGrid) {
      setFragmentGridPlacements([]);
      return;
    }
    setFragmentGridPlacements(
      reconcileFragmentGridLayout(loadFragmentGridLayout(appId, sceneId), defaultFragmentGridPlacements),
    );
  }, [appId, sceneId, defaultFragmentGridPlacements, useCustomizableOverviewGrid]);

  useEffect(() => {
    if (!gridGesture || fragmentGridColumns === 1) {
      return;
    }
    const onPointerMove = (event: PointerEvent) => {
      const gridWidth = fragmentGridRef.current?.clientWidth ?? fragmentGridWidth;
      const columnWidth = (gridWidth - GRID_GAP * (fragmentGridColumns - 1)) / fragmentGridColumns;
      const columnDelta = Math.round((event.clientX - gridGesture.startClientX) / Math.max(1, columnWidth + GRID_GAP));
      const rowDelta = Math.round((event.clientY - gridGesture.startClientY) / (GRID_ROW_HEIGHT + GRID_GAP));
      const canonicalColumnScale = CANONICAL_GRID_COLUMNS / fragmentGridColumns;
      const nextCanonical: FragmentGridPlacement =
        gridGesture.mode === "move"
          ? {
              ...gridGesture.startPlacement,
              x: gridGesture.startPlacement.x + columnDelta * canonicalColumnScale,
              y: gridGesture.startPlacement.y + rowDelta,
            }
          : {
              ...gridGesture.startPlacement,
              width: gridGesture.startPlacement.width + columnDelta * canonicalColumnScale,
              height: gridGesture.startPlacement.height + rowDelta,
            };
      setFragmentGridPlacements((current) =>
        resolveGridCollisions(
          current.map((placement) => (placement.fragmentId === gridGesture.fragmentId ? nextCanonical : placement)),
          gridGesture.fragmentId,
        ),
      );
    };
    const onPointerEnd = () => {
      setGridGesture(null);
      setFragmentGridPlacements((current) => {
        if (appId && sceneId) {
          saveFragmentGridLayout(appId, sceneId, current);
        }
        return current;
      });
      window.setTimeout(() => {
        suppressCardActivationRef.current = false;
      }, 0);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd, { once: true });
    window.addEventListener("pointercancel", onPointerEnd, { once: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [appId, fragmentGridColumns, fragmentGridWidth, gridGesture, sceneId]);

  function updateHiddenFragments(next: Set<string>): void {
    setHiddenFragmentIds(next);
    if (appId && sceneId) {
      saveHiddenFragmentIds(appId, sceneId, next);
    }
  }

  function dismissInteractionError(fragmentId: string): void {
    setInteractionErrors((current) => {
      const next = new Map(current);
      next.delete(fragmentId);
      return next;
    });
  }

  async function reloadAutomationConfiguration(fragment: SceneFragmentDescriptor): Promise<void> {
    const fragmentId = fragment.fragmentId;
    setInteractionErrors((current) => {
      const error = current.get(fragmentId);
      return error ? new Map(current).set(fragmentId, { ...error, recoveryPending: true }) : current;
    });
    const result = await window.mrp.reloadAutomationConfiguration(fragment.producerId);
    setInteractionErrors((current) => {
      const next = new Map(current);
      if (result.status === "accepted" && result.bindingConfigured !== false) {
        next.delete(fragmentId);
      } else {
        const error = next.get(fragmentId);
        if (error) {
          next.set(
            fragmentId,
            result.status === "accepted"
              ? {
                  message: "No automation binding exists in the app profile for this producer.",
                  recoveryPending: false,
                }
              : {
                  ...error,
                  message: result.detail ?? "Automation configuration could not be reloaded.",
                  recoveryPending: false,
                },
          );
        }
      }
      return next;
    });
  }

  function hideFragment(fragment: SceneFragmentDescriptor): void {
    updateHiddenFragments(new Set([...hiddenFragmentIds, fragment.fragmentId]));
    setManagedFragment(null);
    setRemovalError(null);
  }

  function showFragment(fragmentId: string): void {
    const next = new Set(hiddenFragmentIds);
    next.delete(fragmentId);
    updateHiddenFragments(next);
  }

  async function removeFragment(fragment: SceneFragmentDescriptor): Promise<void> {
    if (!appId || !sceneId) {
      return;
    }
    setRemovalError(null);
    const result = await window.mrp.removeSceneFragment({
      appId,
      sceneId,
      fragmentId: fragment.fragmentId,
      version: fragment.version,
    });
    if (result.status === "accepted") {
      showFragment(fragment.fragmentId);
      setManagedFragment(null);
      return;
    }
    setRemovalError(result.detail ?? "The fragment could not be removed.");
  }

  async function updateAppearance(
    update: () => Promise<MrpConsumerAppearanceUpdateResult>,
    failureMessage: string,
  ): Promise<void> {
    if (appearanceUpdatePendingRef.current) return;
    appearanceUpdatePendingRef.current = true;
    setIsUpdatingAppearance(true);
    setAppearanceError(null);
    try {
      const result = await update();
      setAppearanceSettings(result.settings);
      setAppearanceError(
        result.status === "rejected" ? (result.detail ?? failureMessage) : (result.settings.loadError ?? null),
      );
    } catch (error) {
      console.error(failureMessage, error);
      setAppearanceError(failureMessage);
    } finally {
      appearanceUpdatePendingRef.current = false;
      setIsUpdatingAppearance(false);
    }
  }

  function chooseAppearanceIcon(kind: "dock" | "tray"): Promise<void> {
    return updateAppearance(() => window.mrp.chooseAppearanceIcon(kind), "The icon could not be updated.");
  }

  function resetAppearanceIcons(): Promise<void> {
    return updateAppearance(() => window.mrp.resetAppearanceIcons(), "The default icons could not be restored.");
  }

  function setAppearanceColorScheme(colorScheme: MrpConsumerColorScheme): Promise<void> {
    return updateAppearance(
      () => window.mrp.setAppearanceColorScheme(colorScheme),
      "The color mode could not be saved. Your previous appearance is unchanged.",
    );
  }

  function startGridGesture(
    event: ReactPointerEvent<HTMLButtonElement>,
    placement: FragmentGridPlacement,
    mode: "move" | "resize",
  ): void {
    if (fragmentGridColumns === 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressCardActivationRef.current = true;
    setGridGesture({
      fragmentId: placement.fragmentId,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPlacement: placement,
    });
  }

  function updateGridPlacementFromKeyboard(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    placement: FragmentGridPlacement,
    mode: "move" | "resize",
  ): void {
    if (fragmentGridColumns === 1) {
      return;
    }
    const direction =
      event.key === "ArrowLeft"
        ? { x: -1, y: 0 }
        : event.key === "ArrowRight"
          ? { x: 1, y: 0 }
          : event.key === "ArrowUp"
            ? { x: 0, y: -1 }
            : event.key === "ArrowDown"
              ? { x: 0, y: 1 }
              : null;
    if (!direction) {
      return;
    }
    event.preventDefault();
    const horizontalStep = CANONICAL_GRID_COLUMNS / fragmentGridColumns;
    setFragmentGridPlacements((current) => {
      const next = resolveGridCollisions(
        current.map((candidate) =>
          candidate.fragmentId !== placement.fragmentId
            ? candidate
            : mode === "move"
              ? {
                  ...candidate,
                  x: candidate.x + direction.x * horizontalStep,
                  y: candidate.y + direction.y,
                }
              : {
                  ...candidate,
                  width: candidate.width + direction.x * horizontalStep,
                  height: candidate.height + direction.y,
                },
        ),
        placement.fragmentId,
      );
      if (appId && sceneId) {
        saveFragmentGridLayout(appId, sceneId, next);
      }
      return next;
    });
  }

  function resetFragmentGridLayout(): void {
    setFragmentGridPlacements(defaultFragmentGridPlacements);
    if (appId && sceneId) {
      try {
        localStorage.removeItem(fragmentGridStorageKey(appId, sceneId));
      } catch {
        // The in-memory reset still applies when browser storage is unavailable.
      }
    }
  }

  function dismissFragmentGridHint(): void {
    setFragmentGridHintDismissed(true);
    if (appId && sceneId) {
      try {
        localStorage.setItem(fragmentGridHintStorageKey(appId, sceneId), "true");
      } catch {
        // Dismissing the current hint remains useful without persistence.
      }
    }
  }

  function acknowledgeProducers(producerIds: ReadonlySet<string>): void {
    if (producerIds.size === 0) {
      return;
    }
    setUnseenProducerIds((current) => {
      const next = new Set(current);
      for (const producerId of producerIds) {
        next.delete(producerId);
      }
      return next;
    });
  }

  function selectScene(selectedSceneId: string): void {
    setActiveSceneId(selectedSceneId);
    acknowledgeProducers(producerIdsForScene(scenes.find((scene) => scene.sceneId === selectedSceneId)));
  }

  function activateFragmentScene(fragment: SceneFragmentDescriptor, targetSceneId: string): void {
    acknowledgeProducers(new Set([fragment.producerId]));
    setActiveSceneId(targetSceneId);
  }

  function shouldActivateCard(event: ReactMouseEvent<HTMLElement>): boolean {
    if (suppressCardActivationRef.current) {
      return false;
    }
    const target = event.target;
    if (!(target instanceof Element) || target === event.currentTarget) {
      return true;
    }
    return !target.closest("a, button, input, select, textarea, [role='button'], [role='link']");
  }

  function activateCardFromKeyboard(
    event: ReactKeyboardEvent<HTMLElement>,
    fragment: SceneFragmentDescriptor,
    targetSceneId: string,
  ): void {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) {
      return;
    }
    event.preventDefault();
    activateFragmentScene(fragment, targetSceneId);
  }

  function declaresAutomationRun(fragment: SceneFragmentDescriptor): boolean {
    return fragment.interactions?.some((interaction) => interaction.action === ACTION_AUTOMATION_RUN) ?? false;
  }

  async function runFragmentAutomation(fragment: SceneFragmentDescriptor): Promise<void> {
    if (!appId || !sceneId || !declaresAutomationRun(fragment) || automationRunPhases.has(fragment.producerId)) {
      return;
    }
    const tabSceneId = resolveFragmentSceneId(fragment, scenes, primarySceneId) ?? sceneId;
    setAutomationRunPhases((current) => new Map(current).set(fragment.producerId, { phase: "submitting", tabSceneId }));
    setInteractionErrors((current) => {
      const next = new Map(current);
      next.delete(fragment.fragmentId);
      return next;
    });
    const result = await window.mrp.sendInteractionEvent({
      appId,
      sceneId,
      fragmentId: fragment.fragmentId,
      action: ACTION_AUTOMATION_RUN,
      baseSequence: activeScene?.sequence ?? 0,
      payload: { reason: "manual" },
    });
    if (result.status === "rejected") {
      setAutomationRunPhases((current) => {
        const next = new Map(current);
        next.delete(fragment.producerId);
        return next;
      });
      setInteractionErrors((current) =>
        new Map(current).set(fragment.fragmentId, {
          message: result.detail ?? "The automation run was rejected.",
          ...(result.reasonCode ? { reasonCode: result.reasonCode } : {}),
        }),
      );
      return;
    }
    if (result.eventId && result.automationRun) {
      setOptimisticAutomationRuns((current) =>
        new Map(current).set(result.eventId!, {
          messageType: "automation_run_status",
          eventId: result.eventId!,
          appId,
          sceneId,
          fragmentId: fragment.fragmentId,
          producerId: result.automationRun!.producerId,
          runId: result.automationRun!.runId,
          executionSessionId: result.automationRun!.executionSessionId,
          targetVersion: result.automationRun!.targetVersion,
          executionStatus: "running",
          observedAt: new Date().toISOString(),
          publicationStatus: "awaiting",
        }),
      );
      setAutomationRunPhases((current) => {
        const next = new Map(current);
        next.delete(fragment.producerId);
        return next;
      });
      return;
    }
    setAutomationRunPhases((current) => new Map(current).set(fragment.producerId, { phase: "accepted", tabSceneId }));
    window.setTimeout(() => {
      setAutomationRunPhases((current) => {
        const next = new Map(current);
        next.delete(fragment.producerId);
        return next;
      });
    }, 5_000);
  }

  function renderFragmentActions(fragment: SceneFragmentDescriptor): JSX.Element {
    const phase = automationRunPhases.get(fragment.producerId)?.phase;
    const runStatus = resolveLatestAutomationRunForProducer(fragment.producerId, effectiveAutomationRuns.values());
    const publishedFragmentState = fragment.status?.state;
    const statusLabel = resolveAutomationRunStatusLabel(phase, runStatus, publishedFragmentState);
    const runIsPending = runStatus !== undefined && isAutomationRunPending(runStatus);
    const showBusyIndicator = phase !== undefined || runIsPending;
    const actionLabel =
      phase === "submitting"
        ? `Sending ${fragment.label} run request`
        : phase === "accepted"
          ? `${fragment.label} run accepted`
          : runIsPending
            ? `${fragment.label} automation is active`
            : `Run ${fragment.label} automation`;
    return (
      <div className="mrp-widget-toolbar__actions">
        {declaresAutomationRun(fragment) ? (
          <>
            {statusLabel ? (
              <span className="mrp-fragment-run__status" role="status">
                {statusLabel}
              </span>
            ) : null}
            <button
              type="button"
              className={`mrp-fragment-run${phase ? ` mrp-fragment-run--${phase}` : ""}`}
              aria-label={actionLabel}
              title={actionLabel}
              disabled={showBusyIndicator || relayConnectionStatus !== "connected"}
              onClick={() => void runFragmentAutomation(fragment)}
            >
              {showBusyIndicator ? (
                <span className="mrp-fragment-run__spinner" aria-hidden="true" />
              ) : (
                <span aria-hidden="true">▶</span>
              )}
            </button>
          </>
        ) : null}
        <button
          type="button"
          className="mrp-fragment-menu"
          aria-label={`Manage ${fragment.label}`}
          title={`Manage ${fragment.label}`}
          onClick={() => {
            setManagedFragment(fragment);
            setRemovalError(null);
          }}
        >
          ×
        </button>
      </div>
    );
  }

  function renderStatusBanner(
    bannerStatus: SceneStatus | undefined,
    elementId: string | null = null,
    fragment?: SceneFragmentDescriptor,
  ): JSX.Element | null {
    const key = warningBannerKey(appId, sceneId, bannerStatus, elementId, fragment);
    if (key && dismissedWarningKeys.has(key)) return null;
    return (
      <OperationalStatusBanner
        status={bannerStatus}
        placement={elementId === null ? "scene" : "widget"}
        dismissLabel={`Dismiss ${fragment?.label ?? (elementId === null ? "scene" : "widget")} warning`}
        onDismiss={key ? () => setDismissedWarningKeys((current) => new Set([...current, key])) : undefined}
      />
    );
  }

  return (
    <main
      className={[
        "mrp-consumer",
        rendererTheme.className,
        `mrp-theme--${appearanceSettings?.colorScheme ?? style?.colorScheme ?? "system"}`,
        `mrp-density--${style?.density ?? "comfortable"}`,
        `mrp-surface--${style?.surface ?? "cards"}`,
        `mrp-accent--${style?.accent ?? "neutral"}`,
        `mrp-radius--${style?.radius ?? "medium"}`,
      ].join(" ")}
    >
      {sceneIds.length > 0 || appearanceSettings?.enabled || appId ? (
        <div className="mrp-navigation-row">
          {sceneIds.length > 0 ? (
            <nav className="mrp-navigation" aria-label="App scenes">
              {sceneIds.map((configuredSceneId) => {
                const scene = scenes.find((candidate) => candidate.sceneId === configuredSceneId);
                const hasUnseenUpdate = [...producerIdsForScene(scene)].some((producerId) =>
                  unseenProducerIds.has(producerId),
                );
                const hasActiveAutomation = busyAutomationSceneIds.has(configuredSceneId);
                const sceneLabel = scene?.label ?? configuredSceneId;
                const tabClassName = [
                  hasUnseenUpdate ? "mrp-navigation__tab--unseen" : "",
                  hasActiveAutomation ? "mrp-navigation__tab--busy" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={configuredSceneId}
                    type="button"
                    className={tabClassName || undefined}
                    onClick={() => selectScene(configuredSceneId)}
                    aria-current={configuredSceneId === activeSceneId ? "page" : undefined}
                    aria-label={`${sceneLabel}${hasActiveAutomation ? ", automation running" : ""}${hasUnseenUpdate ? ", new update" : ""}`}
                  >
                    <span>{sceneLabel}</span>
                    {hasActiveAutomation || hasUnseenUpdate ? (
                      <span className="mrp-navigation__indicators">
                        {hasActiveAutomation ? (
                          <span
                            className="mrp-fragment-run__spinner mrp-navigation__busy-indicator"
                            aria-hidden="true"
                            title="Automation running"
                          />
                        ) : null}
                        {hasUnseenUpdate ? (
                          <span className="mrp-update-indicator" aria-hidden="true" title="New update" />
                        ) : null}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          ) : null}
          {appId || appearanceSettings?.enabled ? (
            <div className="mrp-navigation-footer">
              {appId ? (
                <AutomationConnectionStatus relayStatus={relayConnectionStatus} automationHosts={automationHosts} />
              ) : null}
              {appearanceSettings?.enabled ? (
                <button
                  type="button"
                  className="mrp-settings-button"
                  aria-label="Appearance settings"
                  title="Appearance settings"
                  onClick={() => {
                    setShowAppearanceSettings(true);
                    setAppearanceError(appearanceSettings.loadError ?? null);
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
                    <path d="m19 13.5 1.5 1.2-2 3.4-1.8-.7a7.7 7.7 0 0 1-2.2 1.3l-.3 1.9h-4l-.3-1.9a7.7 7.7 0 0 1-2.2-1.3l-1.8.7-2-3.4L5.4 13.5a7.4 7.4 0 0 1 0-2.6L3.9 9.7l2-3.4 1.8.7a7.7 7.7 0 0 1 2.2-1.3l.3-1.9h4l.3 1.9A7.7 7.7 0 0 1 16.7 7l1.8-.7 2 3.4-1.5 1.2a7.4 7.4 0 0 1 0 2.6Z" />
                  </svg>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="mrp-scene-pane">
        {appearanceError && !showAppearanceSettings ? (
          <p className="mrp-appearance-dialog__error" role="alert">
            {appearanceError}
          </p>
        ) : null}
        {renderStatusBanner(status)}
        {hiddenFragments.length > 0 ? (
          <section className="mrp-hidden-fragments">
            <button type="button" onClick={() => setShowHiddenFragments((visible) => !visible)}>
              Hidden widgets ({hiddenFragments.length})
            </button>
            {showHiddenFragments ? (
              <div className="mrp-hidden-fragments__list">
                {hiddenFragments.map((fragment) => (
                  <span key={fragment.fragmentId}>
                    {fragment.label}
                    <button type="button" onClick={() => showFragment(fragment.fragmentId)}>
                      Show again
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}
        {useCustomizableOverviewGrid ? (
          <>
            <div className="mrp-fragment-grid-toolbar">
              <button type="button" onClick={resetFragmentGridLayout}>
                Reset layout
              </button>
              {!fragmentGridHintDismissed ? (
                <p className="mrp-fragment-grid-hint">
                  Drag cards by their handles and resize them from the lower-right corner.
                  <button type="button" onClick={dismissFragmentGridHint}>
                    Got it
                  </button>
                </p>
              ) : null}
            </div>
            <div
              ref={fragmentGridRef}
              className={[
                "mrp-fragment-grid",
                gridGesture ? "mrp-fragment-grid--editing" : "",
                fragmentGridColumns === 1 ? "mrp-fragment-grid--narrow" : "",
              ].join(" ")}
              style={{
                gridTemplateColumns: `repeat(${fragmentGridColumns}, minmax(0, 1fr))`,
                gridAutoRows: `${GRID_ROW_HEIGHT}px`,
              }}
            >
              {renderedFragmentGridPlacements.map((placement, index) => {
                const fragment = customizableFragments.find(
                  (candidate) => candidate.fragmentId === placement.fragmentId,
                );
                if (!fragment) {
                  return null;
                }
                const displayPlacement = toDisplayGridPlacement(
                  placement,
                  fragmentGridColumns,
                  renderedFragmentGridPlacements.slice(0, index).reduce((row, candidate) => row + candidate.height, 0),
                );
                const fragmentElements = fragment.elementIds
                  .map((elementId) => visibleElements.find((element) => element.id === elementId))
                  .filter((element): element is SceneElement => Boolean(element));
                const targetSceneId = resolveFragmentSceneId(fragment, scenes, primarySceneId);
                const hasUnseenUpdate = unseenProducerIds.has(fragment.producerId);
                return (
                  <section
                    key={fragment.fragmentId}
                    className={[
                      "mrp-widget",
                      "mrp-fragment-card",
                      targetSceneId ? "mrp-widget--clickable" : "",
                      hasUnseenUpdate ? "mrp-widget--unseen" : "",
                      gridGesture?.fragmentId === fragment.fragmentId ? "mrp-fragment-card--editing" : "",
                    ].join(" ")}
                    {...(targetSceneId
                      ? {
                          tabIndex: 0,
                          "aria-label": `Open ${fragment.label} tab${hasUnseenUpdate ? ", new update" : ""}`,
                          onClick: (event: ReactMouseEvent<HTMLElement>) => {
                            if (shouldActivateCard(event)) {
                              activateFragmentScene(fragment, targetSceneId);
                            }
                          },
                          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) =>
                            activateCardFromKeyboard(event, fragment, targetSceneId),
                        }
                      : {})}
                    style={{
                      gridColumn: `${displayPlacement.x + 1} / span ${displayPlacement.width}`,
                      gridRow: `${displayPlacement.y + 1} / span ${displayPlacement.height}`,
                    }}
                  >
                    <header className="mrp-fragment-card__header">
                      <button
                        type="button"
                        className="mrp-fragment-card__drag-handle"
                        aria-label={`Move ${fragment.label}`}
                        title={
                          fragmentGridColumns === 1
                            ? "Move and resize are available in wider layouts"
                            : `Move ${fragment.label}`
                        }
                        disabled={fragmentGridColumns === 1}
                        onPointerDown={(event) => startGridGesture(event, placement, "move")}
                        onKeyDown={(event) => updateGridPlacementFromKeyboard(event, placement, "move")}
                      >
                        <span aria-hidden="true">:::</span>
                        <span className="mrp-fragment-card__label">{fragment.label}</span>
                        {hasUnseenUpdate ? (
                          <span className="mrp-update-indicator" aria-label="New update" title="New update" />
                        ) : null}
                      </button>
                      {renderFragmentActions(fragment)}
                    </header>
                    <div className="mrp-fragment-card__content">
                      {interactionErrors.get(fragment.fragmentId) ? (
                        <InteractionErrorNotice
                          fragment={fragment}
                          message={interactionErrors.get(fragment.fragmentId)!.message}
                          onDismiss={() => dismissInteractionError(fragment.fragmentId)}
                          recoveryAction={resolveAutomationConfigurationRecovery(
                            interactionErrors.get(fragment.fragmentId)!,
                            () => void reloadAutomationConfiguration(fragment),
                          )}
                        />
                      ) : null}
                      {fragmentElements.map((element) => (
                        <div className="mrp-fragment-card__element" key={element.id}>
                          {renderStatusBanner(element.status, element.id, fragment)}
                          {renderElement(element, appId, sceneId)}
                          <DataTimestamp timestamp={element.metadata?.dataAsOf} />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="mrp-fragment-card__resize-handle"
                      aria-label={`Resize ${fragment.label}`}
                      title={
                        fragmentGridColumns === 1
                          ? "Move and resize are available in wider layouts"
                          : `Resize ${fragment.label}`
                      }
                      disabled={fragmentGridColumns === 1}
                      onPointerDown={(event) => startGridGesture(event, placement, "resize")}
                      onKeyDown={(event) => updateGridPlacementFromKeyboard(event, placement, "resize")}
                    />
                  </section>
                );
              })}
            </div>
          </>
        ) : null}
        {!useCustomizableOverviewGrid || unownedVisibleElements.length > 0 ? (
          <div
            className={`mrp-layout mrp-layout--${layoutType} mrp-layout--gap-${layout?.gap ?? "medium"} mrp-layout--overflow-${layout?.overflow ?? "scroll"}`}
            style={layoutStyle}
          >
            {(useCustomizableOverviewGrid ? unownedVisibleElements : visibleElements).map((element) => {
              const fragment = fragmentByElementId.get(element.id);
              const targetSceneId =
                fragment && sceneId === primarySceneId ? resolveFragmentSceneId(fragment, scenes, primarySceneId) : null;
              const hasUnseenUpdate = fragment ? unseenProducerIds.has(fragment.producerId) : false;
              const placementStyle: CSSProperties =
                layoutType !== "stack" && visibleElements.length === 1 ? { gridColumn: "1 / -1" } : {};
              return (
                <section
                  className={[
                    "mrp-widget",
                    "mrp-widget--standard",
                    "mrp-widget--secondary",
                    targetSceneId ? "mrp-widget--clickable" : "",
                    hasUnseenUpdate ? "mrp-widget--unseen" : "",
                  ].join(" ")}
                  key={element.id}
                  {...(fragment && targetSceneId
                    ? {
                        tabIndex: 0,
                        "aria-label": `Open ${fragment.label} tab${hasUnseenUpdate ? ", new update" : ""}`,
                        onClick: (event: ReactMouseEvent<HTMLElement>) => {
                          if (shouldActivateCard(event)) {
                            activateFragmentScene(fragment, targetSceneId);
                          }
                        },
                        onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) =>
                          activateCardFromKeyboard(event, fragment, targetSceneId),
                      }
                    : {})}
                  style={placementStyle}
                >
                  {fragment ? (
                    <header className="mrp-widget-toolbar">
                      {hasUnseenUpdate ? (
                        <span className="mrp-update-indicator" aria-label="New update" title="New update" />
                      ) : null}
                      {renderFragmentActions(fragment)}
                    </header>
                  ) : null}
                  {fragment && interactionErrors.get(fragment.fragmentId) ? (
                    <InteractionErrorNotice
                      fragment={fragment}
                      message={interactionErrors.get(fragment.fragmentId)!.message}
                      onDismiss={() => dismissInteractionError(fragment.fragmentId)}
                      recoveryAction={resolveAutomationConfigurationRecovery(
                        interactionErrors.get(fragment.fragmentId)!,
                        () => void reloadAutomationConfiguration(fragment),
                      )}
                    />
                  ) : null}
                  {renderStatusBanner(element.status, element.id, fragment)}
                  {renderElement(element, appId, sceneId)}
                  <DataTimestamp timestamp={element.metadata?.dataAsOf} />
                </section>
              );
            })}
          </div>
        ) : null}
      </div>
      {managedFragment ? (
        <dialog className="mrp-fragment-dialog" open>
          <h2>Manage “{managedFragment.label}”</h2>
          <p>
            Hide keeps the widget available for restoration on this device. Remove deletes its widget and detail tab from
            the shared scene for all viewers.
          </p>
          <p className="mrp-fragment-dialog__warning">A live producer may publish the fragment again.</p>
          {removalError ? (
            <p className="mrp-fragment-dialog__error" role="alert">
              {removalError}
            </p>
          ) : null}
          <div className="mrp-fragment-dialog__actions">
            <button type="button" onClick={() => hideFragment(managedFragment)}>
              Hide for me
            </button>
            <button
              type="button"
              className="mrp-fragment-dialog__remove"
              onClick={() => void removeFragment(managedFragment)}
            >
              Remove from scene
            </button>
            <button type="button" onClick={() => setManagedFragment(null)}>
              Cancel
            </button>
          </div>
        </dialog>
      ) : null}
      {showAppearanceSettings && appearanceSettings ? (
        <dialog
          className="mrp-appearance-dialog"
          ref={appearanceDialogRef}
          aria-labelledby="mrp-appearance-heading"
          onClose={() => setShowAppearanceSettings(false)}
        >
          <h2 id="mrp-appearance-heading">Appearance</h2>
          <p>Choose how this app looks on this device. Saved color modes apply to all its scenes.</p>
          <fieldset className="mrp-color-mode" aria-busy={isUpdatingAppearance} aria-describedby="mrp-color-mode-hint">
            <legend>Color mode</legend>
            <div className="mrp-color-mode__choices">
              {COLOR_MODE_CHOICES.map((choice) => (
                <label key={choice.value}>
                  <input
                    type="radio"
                    name="mrp-color-mode"
                    value={choice.value}
                    aria-disabled={isUpdatingAppearance}
                    checked={appearanceSettings.colorScheme === choice.value}
                    onChange={() => void setAppearanceColorScheme(choice.value)}
                  />
                  <span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d={choice.icon} />
                    </svg>
                    {choice.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mrp-appearance-dialog__hint" id="mrp-color-mode-hint" role="status">
            {isUpdatingAppearance
              ? "Saving appearance..."
              : appearanceSettings.colorScheme === "system"
                ? "Following your device appearance."
                : appearanceSettings.colorScheme
                  ? `${COLOR_MODE_CHOICES.find((choice) => choice.value === appearanceSettings.colorScheme)?.label} is selected. Choose System to follow your device.`
                  : "Using each scene's color mode. Choose a mode to apply it to all scenes."}
          </p>
          <h3>App icons</h3>
          <p>
            Custom PNG files are copied into this application's managed settings directory, so moving the original file
            will not break the icon.
          </p>
          <div className="mrp-appearance-dialog__row">
            <span>
              <strong>Dock icon</strong>
              <small>{appearanceSettings.dockIconSource}</small>
            </span>
            <button type="button" disabled={isUpdatingAppearance} onClick={() => void chooseAppearanceIcon("dock")}>
              Choose PNG...
            </button>
          </div>
          <div className="mrp-appearance-dialog__row">
            <span>
              <strong>Menu-bar icon</strong>
              <small>{appearanceSettings.trayIconSource}</small>
            </span>
            <button type="button" disabled={isUpdatingAppearance} onClick={() => void chooseAppearanceIcon("tray")}>
              Choose PNG...
            </button>
          </div>
          <p className="mrp-appearance-dialog__hint">
            Custom menu-bar icons retain their original colors and transparency.
          </p>
          {appearanceError ? (
            <p className="mrp-appearance-dialog__error" role="alert">
              {appearanceError}
            </p>
          ) : null}
          <div className="mrp-appearance-dialog__actions">
            <button type="button" disabled={isUpdatingAppearance} onClick={() => void resetAppearanceIcons()}>
              Restore icon defaults
            </button>
            <button type="button" onClick={() => appearanceDialogRef.current?.close()}>
              Done
            </button>
          </div>
        </dialog>
      ) : null}
    </main>
  );
}
