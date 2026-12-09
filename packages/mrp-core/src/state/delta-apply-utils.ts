import type { DeltaOp } from "../types/message-types.js";
import type { SceneElement } from "../types/primitive-types.js";

const APPENDABLE_FIELDS = ["rows", "items", "nodes", "edges", "series", "points"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getAppendField(element: SceneElement, explicitField?: string): string | null {
  if (explicitField) {
    if (!isRecord(element)) {
      return null;
    }
    const value = element[explicitField];
    return Array.isArray(value) ? explicitField : null;
  }

  for (const field of APPENDABLE_FIELDS) {
    const value = (element as Record<string, unknown>)[field];
    if (Array.isArray(value)) {
      return field;
    }
  }
  return null;
}

function cloneWithPatchedField(element: SceneElement, field: string, value: unknown): SceneElement {
  return { ...element, [field]: value } as SceneElement;
}

function applyUpdate(element: SceneElement, fields: Partial<Record<string, unknown>>): SceneElement {
  if ("id" in fields || "type" in fields) {
    throw new Error("delta update cannot modify immutable fields (id/type)");
  }
  return { ...element, ...fields } as SceneElement;
}

function applyAppend(element: SceneElement, field: string | undefined, data: unknown[]): SceneElement {
  const appendField = getAppendField(element, field);
  if (!appendField) {
    throw new Error(`append target does not expose an appendable array field${field ? ` (${field})` : ""}`);
  }

  const current = (element as Record<string, unknown>)[appendField];
  if (!Array.isArray(current)) {
    throw new Error(`append field '${appendField}' is not an array`);
  }

  return cloneWithPatchedField(element, appendField, [...current, ...data]);
}

function applyClear(element: SceneElement, field: string | undefined): SceneElement {
  if (!field) {
    throw new Error("clear operation requires an explicit field");
  }

  const current = (element as Record<string, unknown>)[field];
  if (Array.isArray(current)) {
    return cloneWithPatchedField(element, field, []);
  }

  if (typeof current === "string") {
    return cloneWithPatchedField(element, field, "");
  }

  if (typeof current === "number") {
    return cloneWithPatchedField(element, field, 0);
  }

  if (typeof current === "boolean") {
    return cloneWithPatchedField(element, field, false);
  }

  if (current === null || current === undefined) {
    throw new Error(`clear field '${field}' does not exist on target element`);
  }

  return cloneWithPatchedField(element, field, null);
}

/**
 * Applies delta operations to the provided scene map.
 * Returns a new map to preserve immutability for callers.
 */
export function applyDeltaOps(current: ReadonlyMap<string, SceneElement>, ops: DeltaOp[]): Map<string, SceneElement> {
  const next = new Map(current);

  for (const op of ops) {
    if (op.op === "create") {
      next.set(op.element.id, op.element);
      continue;
    }

    const existing = next.get(op.target);
    if (!existing) {
      throw new Error(`unknown delta target '${op.target}'`);
    }

    if (op.op === "delete") {
      next.delete(op.target);
      continue;
    }

    if (op.op === "update") {
      next.set(op.target, applyUpdate(existing, op.fields));
      continue;
    }

    if (op.op === "append") {
      next.set(op.target, applyAppend(existing, op.field, op.data));
      continue;
    }

    if (op.op === "clear") {
      next.set(op.target, applyClear(existing, op.field));
      continue;
    }

    const neverOp: never = op;
    throw new Error(`unsupported delta operation ${(neverOp as { op: string }).op}`);
  }

  return next;
}
