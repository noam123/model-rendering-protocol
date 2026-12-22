/**
 * MRP protocol message types exchanged between producers and consumers.
 */

import { z } from "zod";
import type { ChartAxisDef, ChartElement, PrimitiveType, SceneElement, TextContentType } from "./primitive-types.js";
import type { OperationalState, OperationalStatus } from "./status-types.js";
import type { SceneFragmentDescriptor } from "./scene-fragment-types.js";

export const MRP_VERSION = "0.2" as const;

// ────────────────────────────────────────────────────────────
// Scene
// ────────────────────────────────────────────────────────────

export type SceneLayoutType = "stack" | "grid" | "columns";
export type SceneLayoutGap = "none" | "small" | "medium" | "large";
export type SceneLayoutOverflow = "scroll" | "collapse" | "paginate";

export interface SceneLayout {
  type: SceneLayoutType;
  columns?: number;
  gap?: SceneLayoutGap;
  overflow?: SceneLayoutOverflow;
}

export type SceneColorScheme = "system" | "light" | "dark" | "high-contrast";
export type SceneDensity = "compact" | "comfortable" | "spacious";
export type SceneSurface = "flat" | "cards" | "grouped";
export type SceneAccent = "neutral" | "blue" | "green" | "purple" | "orange" | "red";
export type SceneRadius = "none" | "small" | "medium" | "large";
export interface SceneStyle {
  colorScheme?: SceneColorScheme;
  theme?: string;
  density?: SceneDensity;
  surface?: SceneSurface;
  accent?: SceneAccent;
  radius?: SceneRadius;
}

export const SceneLayoutSchema = z
  .object({
    type: z.enum(["stack", "grid", "columns"]),
    columns: z.number().int().positive().optional(),
    gap: z.enum(["none", "small", "medium", "large"]).optional(),
    overflow: z.enum(["scroll", "collapse", "paginate"]).optional(),
  })
  .strict();

export const SceneStyleSchema = z
  .object({
    colorScheme: z.enum(["system", "light", "dark", "high-contrast"]).optional(),
    theme: z.string().min(1).optional(),
    density: z.enum(["compact", "comfortable", "spacious"]).optional(),
    surface: z.enum(["flat", "cards", "grouped"]).optional(),
    accent: z.enum(["neutral", "blue", "green", "purple", "orange", "red"]).optional(),
    radius: z.enum(["none", "small", "medium", "large"]).optional(),
  })
  .strict();

export type SceneOperationalState = OperationalState;
export type SceneStatus = OperationalStatus;

export interface Scene {
  label: string;
  updatedAt: string;
  elements: SceneElement[];
  fragments?: SceneFragmentDescriptor[];
  layout: SceneLayout;
  style?: SceneStyle;
  status?: SceneStatus;
}

// ────────────────────────────────────────────────────────────
// Delta Operations
// ────────────────────────────────────────────────────────────

export interface CreateOp {
  op: "create";
  element: SceneElement;
}

export interface UpdateOp {
  op: "update";
  target: string;
  fields: Partial<Record<string, unknown>>;
}

export interface DeleteOp {
  op: "delete";
  target: string;
}

export interface AppendOp {
  op: "append";
  target: string;
  /** Optional explicit array field on the target element (e.g. "rows", "nodes"). */
  field?: string;
  data: unknown[];
}

export interface ClearOp {
  op: "clear";
  target: string;
  /** Optional explicit field to clear; defaults to clearing the target element itself. */
  field?: string;
}

export type DeltaOp = CreateOp | UpdateOp | DeleteOp | AppendOp | ClearOp;

// ────────────────────────────────────────────────────────────
// Frames (Producer → Consumer)
// ────────────────────────────────────────────────────────────

export interface KeyFrame {
  messageType: "frame";
  frameType: "key";
  sequence: number;
  timestamp: string;
  appId: string;
  sceneId: string;
  scene: Scene;
  /** HMAC-SHA256 over canonical JSON of this message (minus the sig field) */
  sig?: string;
}

export interface DeltaFrame {
  messageType: "frame";
  frameType: "delta";
  sequence: number;
  sinceKeyframeSequence: number;
  timestamp: string;
  appId: string;
  sceneId: string;
  ops: DeltaOp[];
  sig?: string;
}

export type Frame = KeyFrame | DeltaFrame;

// ────────────────────────────────────────────────────────────
// Capabilities (Consumer → Producer)
// ────────────────────────────────────────────────────────────

export interface CapabilitiesMessage {
  messageType: "capabilities";
  mrpVersion: typeof MRP_VERSION;
  consumerId: string;
  supportedPrimitives: PrimitiveType[];
  supportedContentTypes?: TextContentType[];
  supportedCharts?: Array<{
    chartType: ChartElement["chartType"];
    xAxisType: ChartAxisDef["type"];
    yAxisType: ChartAxisDef["type"];
  }>;
  supportedTableRowDetails?: Array<"chart" | "text">;
  supportedInteractions?: string[];
  supportedLayouts?: SceneLayoutType[];
  supportedStyle?: {
    colorSchemes?: SceneColorScheme[];
    themes?: string[];
    densities?: SceneDensity[];
    surfaces?: SceneSurface[];
    accents?: SceneAccent[];
    radii?: SceneRadius[];
  };
  constraints?: {
    maxElements?: number;
    viewport?: {
      width: number;
      height: number;
      minWidth?: number;
      minHeight?: number;
      maxWidth?: number;
      maxHeight?: number;
      resizable?: boolean;
    };
    interactivity?: boolean;
    maxLayoutColumns?: number;
  };
  /** "authoritative-roundtrip" is the only mode in v0.2 */
  interactionMode?: "authoritative-roundtrip";
  frameMode?: "key-only" | "delta";
  maxKeyframeIntervalSeconds?: number;
}

// ────────────────────────────────────────────────────────────
// Connection ACK (Producer → Consumer)
// ────────────────────────────────────────────────────────────

export interface AckMessage {
  messageType: "ack";
  status: "accepted" | "rejected";
  keyframeIntervalSeconds?: number;
  appId?: string;
  reason?: string;
}

// ────────────────────────────────────────────────────────────
// Interaction (Consumer → Producer)
// ────────────────────────────────────────────────────────────

export interface InteractionEventMessage {
  messageType: "interaction_event";
  eventId: string;
  appId: string;
  sceneId: string;
  fragmentId?: string | undefined;
  elementId?: string | undefined;
  action: string;
  baseSequence: number;
  payload: Record<string, unknown>;
  timestamp: string;
}

export const InteractionEventMessageSchema = z
  .object({
    messageType: z.literal("interaction_event"),
    eventId: z.string().min(1),
    appId: z.string().min(1),
    sceneId: z.string().min(1),
    fragmentId: z.string().min(1).optional(),
    elementId: z.string().min(1).optional(),
    action: z.string().min(1),
    baseSequence: z.number().int().nonnegative(),
    payload: z.record(z.string(), z.unknown()),
    timestamp: z.string().datetime(),
  })
  .strict()
  .superRefine((message, context) => {
    if ((message.fragmentId ? 1 : 0) + (message.elementId ? 1 : 0) !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fragmentId"],
        message: "interaction_event must target exactly one fragmentId or elementId",
      });
    }
  });

// ────────────────────────────────────────────────────────────
// Event Result (Producer → Consumer)
// ────────────────────────────────────────────────────────────

export type InteractionErrorCode =
  | "unsupported_interaction"
  | "invalid_action_payload"
  | "stale_base_seq"
  | "action_conflict"
  | "unauthorized_action"
  | "unknown_target"
  | "automation_binding_unavailable"
  | "automation_configuration_unavailable"
  | "producer_unavailable";

export interface EventResultMessage {
  messageType: "event_result";
  eventId: string;
  status: "accepted" | "rejected";
  reasonCode?: InteractionErrorCode;
  detail?: string;
  automationRun?: {
    producerId: string;
    runId: string;
    executionSessionId: string;
    targetVersion: number;
  };
}

export const EventResultMessageSchema = z
  .object({
    messageType: z.literal("event_result"),
    eventId: z.string().min(1),
    status: z.enum(["accepted", "rejected"]),
    reasonCode: z
      .enum([
        "unsupported_interaction",
        "invalid_action_payload",
        "stale_base_seq",
        "action_conflict",
        "unauthorized_action",
        "unknown_target",
        "automation_binding_unavailable",
        "automation_configuration_unavailable",
        "producer_unavailable",
      ])
      .optional(),
    detail: z.string().min(1).optional(),
    automationRun: z
      .object({
        producerId: z.string().min(1).max(256),
        runId: z.string().min(1).max(256),
        executionSessionId: z.string().min(1).max(256),
        targetVersion: z.number().int().nonnegative(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type AutomationRunExecutionStatus = "running" | "needs_input" | "completed" | "failed" | "unknown" | "timed_out";

export interface AutomationRunStatusMessage {
  messageType: "automation_run_status";
  eventId: string;
  appId: string;
  sceneId: string;
  fragmentId: string;
  producerId: string;
  runId: string;
  executionSessionId: string;
  targetVersion: number;
  executionStatus: AutomationRunExecutionStatus;
  observedAt: string;
}

export const AutomationRunStatusMessageSchema = z
  .object({
    messageType: z.literal("automation_run_status"),
    eventId: z.string().min(1).max(128),
    appId: z.string().min(1),
    sceneId: z.string().min(1),
    fragmentId: z.string().min(1),
    producerId: z.string().min(1).max(256),
    runId: z.string().min(1).max(256),
    executionSessionId: z.string().min(1).max(256),
    targetVersion: z.number().int().nonnegative(),
    executionStatus: z.enum(["running", "needs_input", "completed", "failed", "unknown", "timed_out"]),
    observedAt: z.string().datetime(),
  })
  .strict();
// ────────────────────────────────────────────────────────────
// Error (Consumer → Producer)
// ────────────────────────────────────────────────────────────

export type FrameErrorCode =
  | "unsupported_primitive"
  | "element_overflow"
  | "viewport_overflow"
  | "invalid_schema"
  | "unknown_target"
  | "seq_gap"
  | "parse_error";

export interface FrameError {
  element?: string;
  code: FrameErrorCode;
  detail?: string;
}

export interface ErrorMessage {
  messageType: "error";
  frameSequence: number;
  errors: FrameError[];
}

// ────────────────────────────────────────────────────────────
// Keyframe Request (Consumer → Producer)
// ────────────────────────────────────────────────────────────

export interface RequestKeyframeMessage {
  messageType: "request_keyframe";
  appId: string;
  sceneId: string;
  reason?: KeyframeRequestReason;
}

export type KeyframeRequestReason = "seq_gap" | "reconnect" | "error";

// ────────────────────────────────────────────────────────────
// Extension (bidirectional)
// ────────────────────────────────────────────────────────────

export interface ExtensionPrimitiveDef {
  type: string;
  schema: Record<string, unknown>;
  fallback?: string;
}

export interface ExtensionOfferMessage {
  messageType: "extension_offer";
  primitives: ExtensionPrimitiveDef[];
}

export interface ExtensionResponseMessage {
  messageType: "extension_response";
  accepted: string[];
  rejected: string[];
}

// ────────────────────────────────────────────────────────────
// Notification (Producer → Consumer, out-of-band)
// ────────────────────────────────────────────────────────────

/** Push a native OS notification to the consumer (e.g. @mention, critical alert). */
export interface NotificationMessage {
  messageType: "notification";
  notificationId: string;
  consumerId?: string;
  title: string;
  body: string;
  /** Deep-link action URL surfaced in the notification (platform-specific handling) */
  actionUrl?: string;
  /** Urgency hint for the consumer */
  urgency?: "low" | "normal" | "critical";
}

// ────────────────────────────────────────────────────────────
// Union of all protocol messages
// ────────────────────────────────────────────────────────────

export type ProducerMessage =
  Frame | AckMessage | EventResultMessage | AutomationRunStatusMessage | ExtensionOfferMessage | NotificationMessage;

export type ConsumerMessage =
  CapabilitiesMessage | InteractionEventMessage | ErrorMessage | RequestKeyframeMessage | ExtensionResponseMessage;

export type MrpMessage = ProducerMessage | ConsumerMessage;
