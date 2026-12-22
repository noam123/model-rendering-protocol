import type { TableColumn, TableElement } from "@mrp/core";
import { TableElementSchema } from "@mrp/core/primitives";
import { Fragment, useMemo, useState } from "react";
import type { TableSortPreference } from "../../types/table-widget-types.js";
import {
  isLinkValue,
  loadTableSortPreference,
  nextTableSortPreference,
  saveTableSortPreference,
  sortTableRows,
} from "./table-widget-utils.js";
import { LineChartWidget } from "./line-chart-widget.js";
import { TextWidget } from "./TextWidget.js";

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

  const validation = TableElementSchema.safeParse(element);
  if (!validation.success) {
    return (
      <p role="alert">Invalid table row details: {validation.error.issues.map((issue) => issue.message).join("; ")}</p>
    );
  }
  const hasDetails = rows.some((row) => row.details?.elements.length);
  return (
    <section
      className={hasDetails ? "mrp-table-with-details" : undefined}
      tabIndex={hasDetails ? 0 : undefined}
      aria-label={hasDetails ? "Table with row details" : undefined}
    >
      {storageNotice ? (
        <p className="mrp-table-sort-notice" role="status">
          {storageNotice}
        </p>
      ) : null}
      <table style={hasDetails ? { minWidth: Math.max(420, element.columns.length * 100) } : undefined}>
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
          {rows.map((row, index) => {
            const details = row.details?.elements;
            return (
              <Fragment key={row.id ?? `row-${index}`}>
                <tr className={row.style === "error" ? "mrp-table-row--error" : undefined}>
                  {element.columns.map((column) => (
                    <td key={`${row.id ?? index}:${column.id}`}>{renderCell(column, row[column.id])}</td>
                  ))}
                </tr>
                {details?.length ? (
                  <tr className="mrp-table-detail">
                    <td colSpan={element.columns.length}>
                      {details.map((detail) => (
                        <Fragment key={detail.id}>
                          {detail.status && detail.status.state !== "ready" ? (
                            <p role="status">
                              {detail.status.message ?? detail.status.state}
                              {detail.status.detail ? `: ${detail.status.detail}` : ""}
                            </p>
                          ) : null}
                          {detail.type === "chart" ? (
                            <LineChartWidget element={detail} />
                          ) : (
                            <TextWidget element={detail} />
                          )}
                          {detail.metadata?.dataAsOf ? <footer>Data as of {detail.metadata.dataAsOf}</footer> : null}
                        </Fragment>
                      ))}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
