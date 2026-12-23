import type { ChampionEquipmentItem, ChampionItemId } from './types.js';

export interface SpatialGridSize {
  w: number;
  h: number;
}

export interface SpatialGridPlacement<T> {
  item: T;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Determine Diablo/Tarkov-style grid footprint (w x h) for an equipment item:
 * - Swords / Blades / Spears / Staves / Bows -> 1x3 (3 grid panjang)
 * - Daggers / Gloves / Rings / Trinkets -> 1x2
 * - Armor / Shields / Plates / Helms / Tomes / Orbs -> 2x2 (4 grid kotak)
 */
export function getEquipmentGridSize(
  item: Pick<ChampionEquipmentItem, 'category' | 'name' | 'tier'>
): SpatialGridSize {
  const n = item.name.toLowerCase();
  if (item.category === 'defense') {
    if (/(ring|amulet|charm|talisman|pendant|band|bracer|belt)/.test(n)) {
      return { w: 1, h: 2 };
    }
    return { w: 2, h: 2 };
  }
  if (item.category === 'magic') {
    if (/(staff|rod|wand|scepter|spear|scythe|lance|cane)/.test(n)) {
      return { w: 1, h: 3 };
    }
    if (/(ring|amulet|charm|gem|crystal|sigil|pendant)/.test(n)) {
      return { w: 1, h: 2 };
    }
    return { w: 2, h: 2 };
  }
  // Attack category
  if (/(dagger|dirk|claw|fang|knuckle|glove|ring|charm|shuriken|knife)/.test(n)) {
    return { w: 1, h: 2 };
  }
  return { w: 1, h: 3 };
}

/**
 * Determine grid footprint for consumable items (1x2 or 1x1).
 */
export function getConsumableGridSize(itemId: ChampionItemId | string): SpatialGridSize {
  switch (itemId) {
    case 'orb_cleanse':
    case 'vial_venom':
    case 'phoenix_feather':
    case 'smoke_veil':
      return { w: 1, h: 1 };
    default:
      return { w: 1, h: 2 };
  }
}

/**
 * Runes always occupy a single 1x1 cell.
 */
export function getRuneGridSize(): SpatialGridSize {
  return { w: 1, h: 1 };
}

/**
 * Deterministic top-left greedy bin-packer for an 8x6 (or expandable) spatial grid.
 * Places larger items first (optional) or preserves input order cleanly without overlaps.
 */
export function packSpatialGrid<T>(
  entries: Array<{ item: T; size: SpatialGridSize }>,
  cols = 8,
  minRows = 6
): { placements: SpatialGridPlacement<T>[]; rows: number } {
  let rows = minRows;
  const grid: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false)
  );

  const ensureRows = (needed: number) => {
    while (grid.length < needed) {
      grid.push(Array.from({ length: cols }, () => false));
    }
    rows = grid.length;
  };

  const canFit = (x: number, y: number, w: number, h: number): boolean => {
    if (x + w > cols) return false;
    ensureRows(y + h);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (grid[y + dy][x + dx]) return false;
      }
    }
    return true;
  };

  const occupy = (x: number, y: number, w: number, h: number) => {
    ensureRows(y + h);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        grid[y + dy][x + dx] = true;
      }
    }
  };

  const placements: SpatialGridPlacement<T>[] = [];
  for (const entry of entries) {
    const w = Math.max(1, Math.min(cols, entry.size.w));
    const h = Math.max(1, entry.size.h);
    let placed = false;
    for (let y = 0; !placed; y++) {
      ensureRows(y + h);
      for (let x = 0; x <= cols - w; x++) {
        if (canFit(x, y, w, h)) {
          occupy(x, y, w, h);
          placements.push({ item: entry.item, x, y, w, h });
          placed = true;
          break;
        }
      }
    }
  }

  return { placements, rows };
}
