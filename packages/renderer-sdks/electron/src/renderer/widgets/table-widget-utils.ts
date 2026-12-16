import type { LinkValue, TableColumn, TableRow } from "@mrp/core";
import type { TableSortPreference } from "../../types/table-widget-types.js";

const textCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function isLinkValue(value: unknown): value is LinkValue {
  return (
    typeof value === "object" &&
    value !== null &&
    "href" in value &&
    typeof value.href === "string" &&
    (!("label" in value) || typeof value.label === "string")
  );
}

export function tableSortStorageKey(appId: string | null, sceneId: string | null, elementId: string): string | null {
  return appId && sceneId ? `mrp.tableSort.${JSON.stringify([appId, sceneId, elementId])}` : null;
}

export function parseTableSortPreference(stored: string | null, columns: TableColumn[]): TableSortPreference | null {
  if (stored === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "columnId" in parsed &&
      typeof parsed.columnId === "string" &&
      columns.some((column) => column.id === parsed.columnId) &&
      "direction" in parsed &&
      (parsed.direction === "ascending" || parsed.direction === "descending")
    ) {
      return { columnId: parsed.columnId, direction: parsed.direction };
    }
    console.warn("Ignoring an invalid or obsolete MRP table sort preference.");
  } catch (error) {
    console.warn("Ignoring a malformed MRP table sort preference.", error);
  }
  return null;
}

export function loadTableSortPreference(key: string | null, columns: TableColumn[]): TableSortPreference | null {
  if (!key || typeof window === "undefined") {
    return null;
  }
  try {
    return parseTableSortPreference(window.localStorage.getItem(key), columns);
  } catch (error) {
    console.warn("Unable to read the MRP table sort preference.", error);
    return null;
  }
}

export function saveTableSortPreference(key: string | null, preference: TableSortPreference | null): boolean {
  if (!key) {
    return true;
  }
  try {
    if (preference) {
      window.localStorage.setItem(key, JSON.stringify(preference));
    } else {
      window.localStorage.removeItem(key);
    }
    return true;
  } catch (error) {
    console.warn("Unable to save the MRP table sort preference.", error);
    return false;
  }
}

export function nextTableSortPreference(
  current: TableSortPreference | null,
  columnId: string,
): TableSortPreference | null {
  if (current?.columnId !== columnId) {
    return { columnId, direction: "ascending" };
  }
  return current.direction === "ascending" ? { columnId, direction: "descending" } : null;
}

function sortValue(column: TableColumn, value: unknown): string | number | null {
  switch (column.type) {
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "boolean":
      return typeof value === "boolean" ? Number(value) : null;
    case "datetime": {
      const timestamp = typeof value === "string" && value.trim() ? Date.parse(value) : NaN;
      return Number.isFinite(timestamp) ? timestamp : null;
    }
    case "link":
      return isLinkValue(value) ? (value.label ?? value.href) : null;
    case "string":
      return typeof value === "string" && value.trim() ? value : null;
  }
}

export function sortTableRows(
  rows: TableRow[],
  columns: TableColumn[],
  preference: TableSortPreference | null,
): TableRow[] {
  const column = preference ? columns.find((candidate) => candidate.id === preference.columnId) : undefined;
  if (!column || !preference) {
    return rows;
  }
  const direction = preference.direction === "ascending" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: sortValue(column, row[column.id]) }))
    .sort((left, right) => {
      if (left.value === null || right.value === null) {
        return left.value === right.value ? left.index - right.index : left.value === null ? 1 : -1;
      }
      const comparison =
        typeof left.value === "number" && typeof right.value === "number"
          ? left.value - right.value
          : textCollator.compare(String(left.value), String(right.value));
      return comparison * direction || left.index - right.index;
    })
    .map(({ row }) => row);
}
