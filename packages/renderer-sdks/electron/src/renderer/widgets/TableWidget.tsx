import type { LinkValue, TableColumn, TableElement } from "@mrp/core";

function textCellValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function isLinkValue(value: unknown): value is LinkValue {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return "href" in value && typeof value.href === "string" && (!("label" in value) || typeof value.label === "string");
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

export function TableWidget({ element }: { element: TableElement }) {
  return (
    <section>
      <table>
        <thead>
          <tr>
            {element.columns.map((column) => (
              <th key={column.id}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {element.rows.map((row, index) => (
            <tr key={row.id ?? `row-${index}`}>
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
