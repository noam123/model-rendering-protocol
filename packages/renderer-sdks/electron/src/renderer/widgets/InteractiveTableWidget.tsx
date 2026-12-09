import type { TableElement } from "@mrp/core";
import { TableWidget } from "./TableWidget.js";

/**
 * MVP placeholder for reorder-capable tables.
 * We render the same table structure now and wire drag/drop in a follow-up.
 */
export function InteractiveTableWidget({ element }: { element: TableElement }) {
  return <TableWidget element={element} />;
}
