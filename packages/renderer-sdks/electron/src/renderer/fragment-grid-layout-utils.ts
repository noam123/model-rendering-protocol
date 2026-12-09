import type { SceneFragmentDescriptor, SceneLayout } from "@mrp/core";
import type { FragmentGridPlacement } from "../types/fragment-grid-layout-types.js";

export const CANONICAL_GRID_COLUMNS = 12;
export const GRID_ROW_HEIGHT = 48;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function overlaps(left: FragmentGridPlacement, right: FragmentGridPlacement): boolean {
  return (
    left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y
  );
}

function normalizePlacement(placement: FragmentGridPlacement): FragmentGridPlacement {
  const width = clamp(Math.round(placement.width), 1, CANONICAL_GRID_COLUMNS);
  return {
    fragmentId: placement.fragmentId,
    x: clamp(Math.round(placement.x), 0, CANONICAL_GRID_COLUMNS - width),
    y: Math.max(0, Math.round(placement.y)),
    width,
    height: Math.max(2, Math.round(placement.height)),
  };
}

/** Creates the initial canonical grid from producer fragment order and scene layout. */
export function createDefaultFragmentGridLayout(
  fragments: SceneFragmentDescriptor[],
  layout: SceneLayout | undefined,
): FragmentGridPlacement[] {
  const placements: FragmentGridPlacement[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  const sceneColumns = Math.max(1, layout?.columns ?? 2);
  const width = Math.max(1, Math.floor(CANONICAL_GRID_COLUMNS / sceneColumns));

  for (const fragment of fragments) {
    const height = 5;
    if (x + width > CANONICAL_GRID_COLUMNS) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    placements.push({
      fragmentId: fragment.fragmentId,
      x,
      y,
      width,
      height,
    });
    x += width;
    rowHeight = Math.max(rowHeight, height);
  }
  return placements;
}

/** Merges saved placements with producer defaults and resolves collisions. */
export function reconcileFragmentGridLayout(
  saved: FragmentGridPlacement[],
  defaults: FragmentGridPlacement[],
): FragmentGridPlacement[] {
  const savedById = new Map(saved.map((placement) => [placement.fragmentId, normalizePlacement(placement)]));
  const reconciled: FragmentGridPlacement[] = [];
  let nextY = defaults.reduce((maximum, placement) => {
    const savedPlacement = savedById.get(placement.fragmentId);
    return savedPlacement ? Math.max(maximum, savedPlacement.y + savedPlacement.height) : maximum;
  }, 0);

  for (const defaultPlacement of defaults) {
    const existing = savedById.get(defaultPlacement.fragmentId);
    if (existing) {
      reconciled.push(existing);
      continue;
    }
    const normalizedDefault = normalizePlacement(defaultPlacement);
    const fitsProducerDefault = !reconciled.some((placement) => overlaps(normalizedDefault, placement));
    const appended = fitsProducerDefault
      ? normalizedDefault
      : normalizePlacement({
          ...defaultPlacement,
          x: 0,
          y: nextY,
        });
    reconciled.push(appended);
    nextY += appended.height;
  }
  return resolveGridCollisions(reconciled);
}

/** Resolves overlaps while preserving the prioritized fragment when supplied. */
export function resolveGridCollisions(
  placements: FragmentGridPlacement[],
  prioritizedFragmentId?: string,
): FragmentGridPlacement[] {
  const normalized = placements.map(normalizePlacement);
  const prioritized = prioritizedFragmentId
    ? normalized.find((placement) => placement.fragmentId === prioritizedFragmentId)
    : undefined;
  const ordered = [
    ...(prioritized ? [prioritized] : []),
    ...normalized
      .filter((placement) => placement !== prioritized)
      .sort((left, right) => left.y - right.y || left.x - right.x),
  ];
  const resolved: FragmentGridPlacement[] = [];

  for (const placement of ordered) {
    let candidate = placement;
    let collision = resolved.find((entry) => overlaps(candidate, entry));
    while (collision) {
      candidate = {
        ...candidate,
        y: collision.y + collision.height,
      };
      collision = resolved.find((entry) => overlaps(candidate, entry));
    }
    resolved.push(candidate);
  }

  const byId = new Map(resolved.map((placement) => [placement.fragmentId, placement]));
  return normalized.map((placement) => byId.get(placement.fragmentId) ?? placement);
}

/** Selects the responsive grid column count for the available width. */
export function gridColumnsForWidth(width: number): 1 | 6 | 12 {
  if (width < 560) {
    return 1;
  }
  if (width < 900) {
    return 6;
  }
  return 12;
}

/** Converts canonical placement coordinates into the active responsive grid. */
export function toDisplayGridPlacement(
  placement: FragmentGridPlacement,
  columns: 1 | 6 | 12,
  narrowY: number,
): FragmentGridPlacement {
  if (columns === 1) {
    return {
      ...placement,
      x: 0,
      y: narrowY,
      width: 1,
    };
  }
  const scale = CANONICAL_GRID_COLUMNS / columns;
  const x = Math.round(placement.x / scale);
  const end = Math.round((placement.x + placement.width) / scale);
  const width = clamp(end - x, 1, columns);
  return {
    ...placement,
    x: clamp(x, 0, columns - width),
    width,
  };
}

/** Parses persisted placements while discarding malformed entries. */
export function parseFragmentGridLayout(stored: string | null): FragmentGridPlacement[] {
  if (!stored) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((value): value is FragmentGridPlacement => {
      if (!value || typeof value !== "object") {
        return false;
      }
      const candidate = value as Partial<FragmentGridPlacement>;
      return (
        typeof candidate.fragmentId === "string" &&
        typeof candidate.x === "number" &&
        Number.isFinite(candidate.x) &&
        typeof candidate.y === "number" &&
        Number.isFinite(candidate.y) &&
        typeof candidate.width === "number" &&
        Number.isFinite(candidate.width) &&
        typeof candidate.height === "number" &&
        Number.isFinite(candidate.height)
      );
    });
  } catch {
    return [];
  }
}

/** Converts a responsive placement back into the canonical 12-column grid. */
export function toCanonicalGridPlacement(placement: FragmentGridPlacement, columns: 6 | 12): FragmentGridPlacement {
  const scale = CANONICAL_GRID_COLUMNS / columns;
  return normalizePlacement({
    ...placement,
    x: placement.x * scale,
    width: placement.width * scale,
  });
}
