/**
 * MRP visual primitive protocol types.
 * These are the renderable elements that appear inside a scene's element list.
 */

import { z } from "zod";
import { OperationalStatusSchema, type OperationalStatus } from "./status-types.js";

// ────────────────────────────────────────────────────────────
// Shared
// ────────────────────────────────────────────────────────────

/** A single user interaction descriptor attached to an element. */
export interface InteractionDescriptor {
  /** Interaction type (e.g. "reorder", "select", "invoke", "navigate", "ack") */
  type: string;
  /** Fully-qualified action name sent in interaction_event.action */
  action: string;
  /** Optional scope (e.g. "rows" for table reorder) */
  scope?: string;
  /** Field in row objects that contains the stable identifier */
  idField?: string;
}

/** Producer-supplied metadata about the data represented by an element. */
export interface ElementMetadata {
  /** ISO-8601 timestamp describing when the represented data was current. */
  dataAsOf?: string;
}

/** Fields shared by all renderable elements. */
export interface BaseElement {
  id: string;
  metadata?: ElementMetadata;
  status?: OperationalStatus;
  interactions?: InteractionDescriptor[];
}

// ────────────────────────────────────────────────────────────
// Semantic Primitives
// ────────────────────────────────────────────────────────────

export interface MetricElement extends BaseElement {
  type: "metric";
  label: string;
  value: number;
  unit?: string;
  thresholds?: { warning?: number; critical?: number };
  trend?: "rising" | "falling" | "stable";
}

export type MetricGroupMetric = Omit<MetricElement, "metadata" | "status" | "interactions">;

/**
 * Equal-weight metrics whose responsive arrangement is consumer-owned.
 * Producers preserve metric order but do not provide rows, columns, or spans.
 */
export interface MetricGroupElement extends BaseElement {
  type: "metric-group";
  label: string;
  metrics: MetricGroupMetric[];
}

export type KpiSummaryChild =
  | { slot: "primary"; element: MetricElement }
  | { slot: "subtitle"; element: TextElement }
  | { slot: "description"; element: TextElement }
  | { slot: "alert"; element: TextElement };

/**
 * One dominant value with subordinate facts. Consumers preserve this hierarchy
 * while owning typography, spacing, and responsive presentation.
 */
export interface KpiSummaryElement extends BaseElement {
  type: "kpi-summary";
  children: KpiSummaryChild[];
}

export type TextContentType = "text/plain" | "text/markdown";

export interface TextElement extends BaseElement {
  type: "text";
  content: string;
  /** Media type describing how consumers should interpret content. Defaults to text/plain. */
  contentType?: TextContentType;
  style?: "default" | "success" | "warning" | "error" | "muted";
}

export interface ChartAxisDef {
  label?: string;
  type: "temporal" | "quantitative" | "ordinal";
}

export interface ChartSeries {
  id: string;
  label: string;
  points: Array<{ t: string; v: number }>;
}

export interface ChartElement extends BaseElement {
  type: "chart";
  chartType: "line" | "bar" | "area" | "pie" | "scatter";
  axes: { x: ChartAxisDef; y: ChartAxisDef };
  series: ChartSeries[];
  /** Mark the minimum and maximum supplied point in each series; ties use the earliest date. */
  highlightExtrema?: boolean;
}

export interface TableColumn {
  id: string;
  label: string;
  type: "string" | "number" | "boolean" | "datetime" | "link";
}

/** A safe, consumer-rendered hyperlink value reusable across semantic primitives. */
export interface LinkValue {
  href: string;
  label?: string;
}

export interface TableRow {
  /** Stable row identifier */
  id?: string;
  /** Producer-declared semantic emphasis; never a consumer-inferred business rule. */
  style?: "error";
  [key: string]: unknown;
}

export interface TableElement extends BaseElement {
  type: "table";
  columns: TableColumn[];
  rows: TableRow[];
  /** Always-visible content immediately below the row with the matching stable id. */
  rowDetails?: Array<{ rowId: string; element: ChartElement | TextElement }>;
}

export interface GraphNode {
  id: string;
  label: string;
  [key: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  label?: string;
  [key: string]: unknown;
}

export interface GraphElement extends BaseElement {
  type: "graph";
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface CanvasItem {
  id: string;
  shape: "rect" | "ellipse" | "arrow" | "text";
  x: number;
  y: number;
  width?: number;
  height?: number;
  label?: string;
  from?: string;
  to?: string;
  [key: string]: unknown;
}

export interface CanvasElement extends BaseElement {
  type: "canvas";
  viewport: { width: number; height: number };
  items: CanvasItem[];
}

// ────────────────────────────────────────────────────────────
// Media Primitives
// ────────────────────────────────────────────────────────────

export interface ImageSource {
  url?: string;
  dataUri?: string;
  ref?: string;
  format?: "png" | "jpeg" | "gif" | "webp" | "svg";
  width?: number;
  height?: number;
}

export interface MediaFallback {
  elementId: string;
}

export interface ImageElement extends BaseElement {
  type: "image";
  alt: string;
  source: ImageSource;
  fallback?: MediaFallback;
}

export interface VideoSource {
  url: string;
  format: "mp4" | "webm" | "ogg";
  durationSeconds?: number;
  width?: number;
  height?: number;
}

export interface VideoElement extends BaseElement {
  type: "video";
  alt: string;
  source: VideoSource;
  autoplay?: boolean;
  loop?: boolean;
  fallback?: MediaFallback;
}

export interface AudioSource {
  url: string;
  format: "mp3" | "ogg" | "wav";
  durationSeconds?: number;
}

export interface AudioElement extends BaseElement {
  type: "audio";
  alt: string;
  source: AudioSource;
  autoplay?: boolean;
  fallback?: MediaFallback;
}

// ────────────────────────────────────────────────────────────
// Extension Primitive
// ────────────────────────────────────────────────────────────

/** Catch-all for extension primitives (x- prefixed types) */
export interface ExtensionElement extends BaseElement {
  type: `x-${string}`;
  fallback?: MediaFallback;
  [key: string]: unknown;
}

// ────────────────────────────────────────────────────────────
// Union
// ────────────────────────────────────────────────────────────

export type SceneElement =
  | MetricElement
  | MetricGroupElement
  | KpiSummaryElement
  | TextElement
  | ChartElement
  | TableElement
  | GraphElement
  | CanvasElement
  | ImageElement
  | VideoElement
  | AudioElement
  | ExtensionElement;

export type PrimitiveType = SceneElement["type"];

export const InteractionDescriptorSchema = z
  .object({
    type: z.string().min(1),
    action: z.string().min(1),
    scope: z.string().min(1).optional(),
    idField: z.string().min(1).optional(),
  })
  .strict();

const ElementMetadataSchema = z.object({
  dataAsOf: z.string().datetime().optional(),
});

const BaseElementShape = {
  id: z.string().min(1),
  metadata: ElementMetadataSchema.optional(),
  status: OperationalStatusSchema.optional(),
  interactions: z.array(InteractionDescriptorSchema).optional(),
};

export const MetricElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("metric"),
  label: z.string(),
  value: z.number(),
  unit: z.string().optional(),
  thresholds: z
    .object({
      warning: z.number().optional(),
      critical: z.number().optional(),
    })
    .optional(),
  trend: z.enum(["rising", "falling", "stable"]).optional(),
});

const MetricGroupMetricSchema = MetricElementSchema.omit({
  metadata: true,
  status: true,
  interactions: true,
}).strict();

export const MetricGroupElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("metric-group"),
  label: z.string().min(1),
  metrics: z.array(MetricGroupMetricSchema).min(1),
});

export const TextElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("text"),
  content: z.string(),
  contentType: z.enum(["text/plain", "text/markdown"]).optional(),
  style: z.enum(["default", "success", "warning", "error", "muted"]).optional(),
});

export const KpiSummaryElementSchema = z
  .object({
    ...BaseElementShape,
    type: z.literal("kpi-summary"),
    children: z
      .array(
        z.discriminatedUnion("slot", [
          z.object({
            slot: z.literal("primary"),
            element: MetricElementSchema.strict(),
          }),
          z.object({
            slot: z.literal("subtitle"),
            element: TextElementSchema.strict(),
          }),
          z.object({
            slot: z.literal("description"),
            element: TextElementSchema.strict(),
          }),
          z.object({
            slot: z.literal("alert"),
            element: TextElementSchema.strict(),
          }),
        ]),
      )
      .min(1),
  })
  .strict()
  .superRefine((element, context) => {
    const counts = new Map<string, number>();
    for (const child of element.children) {
      counts.set(child.slot, (counts.get(child.slot) ?? 0) + 1);
    }
    if (counts.get("primary") !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["children"],
        message: "kpi-summary requires exactly one primary child",
      });
    }
    for (const slot of ["subtitle", "description", "alert"]) {
      if ((counts.get(slot) ?? 0) > 1) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["children"],
          message: `kpi-summary allows at most one ${slot} child`,
        });
      }
    }
  });

const ChartAxisSchema = z.object({
  label: z.string().optional(),
  type: z.enum(["temporal", "quantitative", "ordinal"]),
});

export const ChartElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("chart"),
  chartType: z.enum(["line", "bar", "area", "pie", "scatter"]),
  axes: z.object({ x: ChartAxisSchema, y: ChartAxisSchema }),
  series: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string(),
      points: z.array(z.object({ t: z.string(), v: z.number().finite() })),
    }),
  ),
  highlightExtrema: z.boolean().optional(),
});

export const TableElementSchema = z
  .object({
    ...BaseElementShape,
    type: z.literal("table"),
    columns: z.array(
      z.object({
        id: z.string().min(1),
        label: z.string(),
        type: z.enum(["string", "number", "boolean", "datetime", "link"]),
      }),
    ),
    rows: z.array(z.object({ id: z.string().optional(), style: z.literal("error").optional() }).catchall(z.unknown())),
    rowDetails: z
      .array(
        z
          .object({
            rowId: z.string().min(1),
            element: z.union([ChartElementSchema.strict(), TextElementSchema.strict()]),
          })
          .strict(),
      )
      .optional(),
  })
  .superRefine((table, context) => {
    if (!table.rowDetails?.length) {
      return;
    }
    if (table.columns.length === 0) {
      context.addIssue({ code: "custom", path: ["columns"], message: "Table row details require at least one column" });
    }
    const detailRowIds = new Set<string>();
    const elementIds = new Set([table.id]);
    table.rowDetails.forEach((detail, index) => {
      if (table.rows.filter((row) => row.id === detail.rowId).length !== 1 || detailRowIds.has(detail.rowId)) {
        context.addIssue({
          code: "custom",
          path: ["rowDetails", index, "rowId"],
          message: "Each detail must reference one unique table row",
        });
      }
      if (elementIds.has(detail.element.id)) {
        context.addIssue({
          code: "custom",
          path: ["rowDetails", index, "element", "id"],
          message: "Table detail element ids must be unique",
        });
      }
      detailRowIds.add(detail.rowId);
      elementIds.add(detail.element.id);
    });
  });

const GraphElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("graph"),
  nodes: z.array(
    z
      .object({
        id: z.string().min(1),
        label: z.string(),
      })
      .catchall(z.unknown()),
  ),
  edges: z.array(
    z
      .object({
        source: z.string().min(1),
        target: z.string().min(1),
        label: z.string().optional(),
      })
      .catchall(z.unknown()),
  ),
});

const CanvasElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("canvas"),
  viewport: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  items: z.array(
    z
      .object({
        id: z.string().min(1),
        shape: z.enum(["rect", "ellipse", "arrow", "text"]),
        x: z.number(),
        y: z.number(),
        width: z.number().optional(),
        height: z.number().optional(),
        label: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .catchall(z.unknown()),
  ),
});

const MediaFallbackSchema = z.object({ elementId: z.string().min(1) });

const ImageElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("image"),
  alt: z.string(),
  source: z.object({
    url: z.string().url().optional(),
    dataUri: z.string().optional(),
    ref: z.string().optional(),
    format: z.enum(["png", "jpeg", "gif", "webp", "svg"]).optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  fallback: MediaFallbackSchema.optional(),
});

const VideoElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("video"),
  alt: z.string(),
  source: z.object({
    url: z.string().url(),
    format: z.enum(["mp4", "webm", "ogg"]),
    durationSeconds: z.number().nonnegative().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  autoplay: z.boolean().optional(),
  loop: z.boolean().optional(),
  fallback: MediaFallbackSchema.optional(),
});

const AudioElementSchema = z.object({
  ...BaseElementShape,
  type: z.literal("audio"),
  alt: z.string(),
  source: z.object({
    url: z.string().url(),
    format: z.enum(["mp3", "ogg", "wav"]),
    durationSeconds: z.number().nonnegative().optional(),
  }),
  autoplay: z.boolean().optional(),
  fallback: MediaFallbackSchema.optional(),
});

const ExtensionElementSchema = z
  .object({
    ...BaseElementShape,
    type: z.string().regex(/^x-/),
    fallback: MediaFallbackSchema.optional(),
  })
  .catchall(z.unknown());

export const SceneElementSchema = z.union([
  MetricElementSchema,
  MetricGroupElementSchema,
  KpiSummaryElementSchema,
  TextElementSchema,
  ChartElementSchema,
  TableElementSchema,
  GraphElementSchema,
  CanvasElementSchema,
  ImageElementSchema,
  VideoElementSchema,
  AudioElementSchema,
  ExtensionElementSchema,
]);
