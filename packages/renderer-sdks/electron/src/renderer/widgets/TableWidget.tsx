import type { TableColumn, TableElement } from "@mrp/core";
import { useMemo, useState } from "react";
import type { TableSortPreference } from "../../types/table-widget-types.js";
import {
  isLinkValue,
  loadTableSortPreference,
  nextTableSortPreference,
  saveTableSortPreference,
  sortTableRows,
} from "./table-widget-utils.js";

function textCellValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function safeLinkHref(href: string): string | undefined {
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function renderCell(column: TableColumn, value: unknown): JSX.Element | string {
  if (column.type !== "link" || !isLinkValue(value)) {
    return textCellValue(value);
  }
  const label = value.label ?? value.href;
  const href = safeLinkHref(value.href);
  if (!href) {
    return label;
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

export function TableWidget({
  element,
  preferenceKey = null,
}: {
  element: TableElement;
  preferenceKey?: string | null;
}) {
  const [sortPreference, setSortPreference] = useState<TableSortPreference | null>(() =>
    loadTableSortPreference(preferenceKey, element.columns),
  );
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const activeSort =
    sortPreference && element.columns.some((column) => column.id === sortPreference.columnId) ? sortPreference : null;
  const rows = useMemo(
    () => sortTableRows(element.rows, element.columns, activeSort),
    [element.rows, element.columns, activeSort],
  );

  function changeSort(columnId: string): void {
    const next = nextTableSortPreference(activeSort, columnId);
    setSortPreference(next);
    setStorageNotice(
      saveTableSortPreference(preferenceKey, next)
        ? null
        : "Sorting applies now, but this preference could not be saved for next time.",
    );
  }

  return (
    <section>
      {storageNotice ? (
        <p className="mrp-table-sort-notice" role="status">
          {storageNotice}
        </p>
      ) : null}
      <table>
        <thead>
          <tr>
            {element.columns.map((column) => {
              const direction = activeSort?.columnId === column.id ? activeSort.direction : "none";
              return (
                <th key={column.id} aria-sort={direction}>
                  <button
                    type="button"
                    className="mrp-table-sort"
                    aria-label={`Sort by ${column.label}`}
                    title={
                      direction === "descending"
                        ? "Restore producer order"
                        : `Sort ${column.label} ${direction === "ascending" ? "descending" : "ascending"}`
                    }
                    onClick={() => changeSort(column.id)}
                  >
                    {column.label}
                    <span aria-hidden="true">
                      {direction === "ascending" ? "\u2191" : direction === "descending" ? "\u2193" : "\u2195"}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id ?? `row-${index}`} className={row.style === "error" ? "mrp-table-row--error" : undefined}>
              {element.columns.map((column) => (
                <td key={`${row.id ?? index}:${column.id}`}>{renderCell(column, row[column.id])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
