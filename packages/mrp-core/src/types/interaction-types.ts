/**
 * Use-case-neutral interaction action names and payload types defined by MRP.
 *
 * Producers and consumers agree on these action strings.
 * Extension actions should use a namespaced prefix (e.g. "my-app.custom-action").
 */

/** Drag-to-reorder rows in a table (todo list, PR list, etc.) */
export const ACTION_REORDER = "mrp.reorder" as const;

/** Acknowledge or dismiss content within an optional semantic scope. */
export const ACTION_ACK = "mrp.ack" as const;

/**
 * Navigate into a detail view.
 * Payload: { targetView?: string, targetId?: string }.
 * targetView navigates between named scene views (tab-style).
 * targetId navigates to an entity detail view.
 */
export const ACTION_NAVIGATE = "mrp.navigate" as const;

/**
 * Navigate back to the previous (list) view.
 * Payload: {} (empty)
 */
export const ACTION_NAVIGATE_BACK = "mrp.navigate_back" as const;

/** Select a row/item without navigating (e.g. check a checkbox). */
export const ACTION_SELECT = "mrp.select" as const;

/** Generic button/link invocation. Payload: { label: string } */
export const ACTION_INVOKE = "mrp.invoke" as const;

/** Start the owning producer's existing saved automation. */
export const ACTION_AUTOMATION_RUN = "mrp.automation.run" as const;

// ────────────────────────────────────────────────────────────
// Supported interaction types (for capabilities declaration)
// ────────────────────────────────────────────────────────────

export type WellKnownInteractionType = "reorder" | "ack" | "navigate" | "select" | "invoke";

export const ALL_INTERACTION_TYPES: WellKnownInteractionType[] = ["reorder", "ack", "navigate", "select", "invoke"];

export interface ReorderPayload {
  orderedIds: string[];
}

export interface AckPayload {
  scopeId?: string;
  ackedAt?: string;
}

export interface NavigatePayload {
  targetView?: string;
  targetId?: string;
}

export interface SelectPayload {
  selectedId: string;
  selected?: boolean;
}

export interface InvokePayload {
  label?: string;
  value?: string;
}

export interface AutomationRunPayload {
  reason?: "manual";
}

export type WellKnownInteractionPayload =
  | ReorderPayload
  | AckPayload
  | NavigatePayload
  | SelectPayload
  | InvokePayload
  | AutomationRunPayload;
