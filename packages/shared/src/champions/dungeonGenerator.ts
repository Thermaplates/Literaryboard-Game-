import type {
  DungeonFloorState,
  DungeonPoiKind,
  DungeonPoiState,
  DungeonRoomRect,
  DungeonTileCode,
  DungeonTrapKind,
  DungeonTrapState,
  ExpeditionNodeType,
} from './types.js';

export const DUNGEON_DEFAULT_WIDTH = 44;
export const DUNGEON_DEFAULT_HEIGHT = 32;

/** Deterministic PRNG (Mulberry32) */
export function createDungeonRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isWalkableTileCode(ch: string | undefined): boolean {
  return ch === '.' || ch === 'C' || ch === 'D';
}

export function getDungeonTileAt(
  tiles: string,
  width: number,
  height: number,
  tx: number,
  ty: number
): DungeonTileCode {
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return '#';
  return (tiles[ty * width + tx] as DungeonTileCode) ?? '#';
}

export function isWalkableWorldPos(
  tiles: string,
  width: number,
  height: number,
  x: number,
  y: number,
  radius = 0.28
): boolean {
  const checks = [
    [x - radius, y - radius],
    [x + radius, y - radius],
    [x - radius, y + radius],
    [x + radius, y + radius],
  ];
  for (const [cx, cy] of checks) {
    const tx = Math.floor(cx);
    const ty = Math.floor(cy);
    if (!isWalkableTileCode(getDungeonTileAt(tiles, width, height, tx, ty))) {
      return false;
    }
  }
  return true;
}

/** Fast raycast against solid wall/void tiles (step DDA). Returns true if clear LOS. */
export function hasDungeonLineOfSight(
  tiles: string,
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return true;
  const steps = Math.ceil(dist * 5);
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 1; i < steps; i++) {
    const px = x1 + sx * i;
    const py = y1 + sy * i;
    const tile = getDungeonTileAt(tiles, width, height, Math.floor(px), Math.floor(py));
    if (!isWalkableTileCode(tile)) return false;
  }
  return true;
}

/** Casts a single ray and returns hit point distance (in tiles) up to maxRange. */
export function castDungeonRay(
  tiles: string,
  width: number,
  height: number,
  ox: number,
  oy: number,
  angle: number,
  maxRange: number
): { x: number; y: number; dist: number } {
  const step = 0.16;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let d = 0;
  while (d < maxRange) {
    d = Math.min(maxRange, d + step);
    const px = ox + cos * d;
    const py = oy + sin * d;
    const tile = getDungeonTileAt(tiles, width, height, Math.floor(px), Math.floor(py));
    if (!isWalkableTileCode(tile)) {
      const hitD = Math.max(0, d - step * 0.5);
      return { x: ox + cos * hitD, y: oy + sin * hitD, dist: hitD };
    }
  }
  return { x: ox + cos * maxRange, y: oy + sin * maxRange, dist: maxRange };
}

export function normalizeAngleDiff(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function isPointInVisionCone(
  tiles: string,
  width: number,
  height: number,
  ex: number,
  ey: number,
  facingAngle: number,
  range: number,
  halfAngle: number,
  px: number,
  py: number
): boolean {
  const dx = px - ex;
  const dy = py - ey;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return false;
  if (dist < 0.75) return true; // Immediate bump detection
  const angleToTarget = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngleDiff(angleToTarget, facingAngle));
  if (diff > halfAngle) return false;
  return hasDungeonLineOfSight(tiles, width, height, ex, ey, px, py);
}

/** Computes wall-occluded vision cone polygon points in world tile coordinates. */
export function computeVisionConePolygon(
  tiles: string,
  width: number,
  height: number,
  ox: number,
  oy: number,
  facingAngle: number,
  range: number,
  halfAngle: number,
  rayCount = 18
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [{ x: ox, y: oy }];
  for (let i = 0; i <= rayCount; i++) {
    const t = i / rayCount;
    const angle = facingAngle - halfAngle + t * halfAngle * 2;
    const hit = castDungeonRay(tiles, width, height, ox, oy, angle, range);
    pts.push({ x: hit.x, y: hit.y });
  }
  return pts;
}

/** Reveals fog-of-war tiles around (cx, cy) within radius using line-of-sight.
 *  Mutates revealedChars array in-place and returns newly revealed flat tile indices.
 */
export function revealDungeonFogAround(
  tiles: string,
  revealedChars: string[],
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius = 6.2
): number[] {
  const newlyRevealed: number[] = [];
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  const r2 = radius * radius;

  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const idx = ty * width + tx;
      if (revealedChars[idx] === '1') continue;
      const dx = tx + 0.5 - cx;
      const dy = ty + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const tile = tiles[idx];
      if (isWalkableTileCode(tile)) {
        if (hasDungeonLineOfSight(tiles, width, height, cx, cy, tx + 0.5, ty + 0.5)) {
          revealedChars[idx] = '1';
          newlyRevealed.push(idx);
        }
      } else if (tile === 'W') {
        // Reveal walls bordering a visible floor tile
        const nudgeX = tx + 0.5 - Math.sign(dx) * 0.6;
        const nudgeY = ty + 0.5 - Math.sign(dy) * 0.6;
        if (hasDungeonLineOfSight(tiles, width, height, cx, cy, nudgeX, nudgeY)) {
          revealedChars[idx] = '1';
          newlyRevealed.push(idx);
        }
      }
    }
  }
  return newlyRevealed;
}

export interface GeneratedDungeonLayout {
  width: number;
  height: number;
  seed: number;
  tiles: string;
  rooms: DungeonRoomRect[];
  pois: DungeonPoiState[];
  traps: DungeonTrapState[];
  torches: Array<{ x: number; y: number }>;
  spawnPos: { x: number; y: number };
  patrolZones: Array<{
    roomId: number;
    spawnX: number;
    spawnY: number;
    waypoints: Array<{ x: number; y: number }>;
    preferElite?: boolean;
  }>;
  exitPos: { x: number; y: number };
}

/** Generates a roguelike 2D dungeon layout with branching corridors, mystery POI rooms, and patrol routes. */
export function generateDungeonLayout(
  seed: number,
  floorNumber: number,
  floorNodeType: ExpeditionNodeType,
  width = DUNGEON_DEFAULT_WIDTH,
  height = DUNGEON_DEFAULT_HEIGHT
): GeneratedDungeonLayout {
  const rng = createDungeonRng(seed ^ (floorNumber * 2654435761));
  const grid: DungeonTileCode[] = new Array(width * height).fill('#');
  const setTile = (x: number, y: number, code: DungeonTileCode) => {
    if (x >= 1 && y >= 1 && x < width - 1 && y < height - 1) {
      grid[y * width + x] = code;
    }
  };
  const getTile = (x: number, y: number): DungeonTileCode => {
    if (x < 0 || y < 0 || x >= width || y >= height) return '#';
    return grid[y * width + x];
  };

  const rooms: DungeonRoomRect[] = [];
  const targetRooms = floorNodeType === 'boss' || floorNodeType === 'late_boss' || floorNodeType === 'mid_boss'
    ? 7
    : 9;

  for (let attempt = 0; attempt < 95 && rooms.length < targetRooms; attempt++) {
    const rw = 5 + Math.floor(rng() * 4); // 5..8
    const rh = 5 + Math.floor(rng() * 3); // 5..7
    const rx = 2 + Math.floor(rng() * (width - rw - 4));
    const ry = 2 + Math.floor(rng() * (height - rh - 4));

    const overlaps = rooms.some(
      (r) => rx < r.x + r.w + 2 && rx + rw + 2 > r.x && ry < r.y + r.h + 2 && ry + rh + 2 > r.y
    );
    if (overlaps) continue;

    const room: DungeonRoomRect = {
      id: rooms.length,
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: rx + Math.floor(rw / 2) + 0.5,
      cy: ry + Math.floor(rh / 2) + 0.5,
      kind: 'combat',
    };
    rooms.push(room);
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        setTile(x, y, '.');
      }
    }
  }

  // Fallback guarantee if RNG was unlucky
  if (rooms.length < 3) {
    const fallbackSpecs = [
      { x: 3, y: 12, w: 6, h: 6 },
      { x: 18, y: 11, w: 7, h: 7 },
      { x: 33, y: 12, w: 7, h: 6 },
    ];
    for (const s of fallbackSpecs) {
      if (rooms.length >= 3) break;
      rooms.push({
        id: rooms.length,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        cx: s.x + Math.floor(s.w / 2) + 0.5,
        cy: s.y + Math.floor(s.h / 2) + 0.5,
        kind: 'combat',
      });
      for (let y = s.y; y < s.y + s.h; y++) {
        for (let x = s.x; x < s.x + s.w; x++) {
          setTile(x, y, '.');
        }
      }
    }
  }

  // Carve 2-tile-wide corridors so players can sneak around patrolling enemies
  const carveCorridor = (x1: number, y1: number, x2: number, y2: number) => {
    let cx = Math.floor(x1);
    let cy = Math.floor(y1);
    const tx = Math.floor(x2);
    const ty = Math.floor(y2);
    const horizFirst = rng() < 0.5;

    const paintWide = (px: number, py: number) => {
      if (getTile(px, py) === '#') setTile(px, py, 'C');
      if (getTile(px + 1, py) === '#') setTile(px + 1, py, 'C');
      if (getTile(px, py + 1) === '#') setTile(px, py + 1, 'C');
    };

    if (horizFirst) {
      while (cx !== tx) {
        paintWide(cx, cy);
        cx += cx < tx ? 1 : -1;
      }
      while (cy !== ty) {
        paintWide(cx, cy);
        cy += cy < ty ? 1 : -1;
      }
    } else {
      while (cy !== ty) {
        paintWide(cx, cy);
        cy += cy < ty ? 1 : -1;
      }
      while (cx !== tx) {
        paintWide(cx, cy);
        cx += cx < tx ? 1 : -1;
      }
    }
    paintWide(tx, ty);
  };

  // Connect rooms via Minimum Spanning Tree + 2 extra loop corridors (stealth flanking routes!)
  const connected = new Set<number>([0]);
  while (connected.size < rooms.length) {
    let bestA = 0;
    let bestB = 0;
    let bestDist = Infinity;
    for (const a of connected) {
      for (let b = 0; b < rooms.length; b++) {
        if (connected.has(b)) continue;
        const d = Math.hypot(rooms[a].cx - rooms[b].cx, rooms[a].cy - rooms[b].cy);
        if (d < bestDist) {
          bestDist = d;
          bestA = a;
          bestB = b;
        }
      }
    }
    connected.add(bestB);
    carveCorridor(rooms[bestA].cx, rooms[bestA].cy, rooms[bestB].cx, rooms[bestB].cy);
  }

  // Add up to 2 extra branching loops between nearby rooms
  for (let loop = 0; loop < 2 && rooms.length >= 4; loop++) {
    const a = Math.floor(rng() * rooms.length);
    const b = (a + 2 + Math.floor(rng() * Math.max(1, rooms.length - 3))) % rooms.length;
    if (a !== b) {
      carveCorridor(rooms[a].cx, rooms[a].cy, rooms[b].cx, rooms[b].cy);
    }
  }

  // Surround every walkable tile with 'W' walls
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (getTile(x, y) !== '#') continue;
      let touchesWalkable = false;
      for (let oy = -1; oy <= 1 && !touchesWalkable; oy++) {
        for (let ox = -1; ox <= 1 && !touchesWalkable; ox++) {
          if (ox === 0 && oy === 0) continue;
          if (isWalkableTileCode(getTile(x + ox, y + oy))) {
            touchesWalkable = true;
          }
        }
      }
      if (touchesWalkable) {
        grid[y * width + x] = 'W';
      }
    }
  }

  // Designate Start Room (index 0) and Exit/Boss Room (farthest from Start)
  const startRoom = rooms[0];
  startRoom.kind = 'start';

  let exitRoom = rooms[rooms.length - 1];
  let maxDist = -1;
  for (let i = 1; i < rooms.length; i++) {
    const d = Math.hypot(rooms[i].cx - startRoom.cx, rooms[i].cy - startRoom.cy);
    if (d > maxDist) {
      maxDist = d;
      exitRoom = rooms[i];
    }
  }
  exitRoom.kind = 'exit';

  const isBossFloor =
    floorNodeType === 'mid_boss' || floorNodeType === 'late_boss' || floorNodeType === 'boss';

  const pois: DungeonPoiState[] = [];
  pois.push({
    id: `poi_exit_${floorNumber}`,
    kind: isBossFloor ? 'boss_altar' : 'exit_portal',
    x: exitRoom.cx,
    y: exitRoom.cy,
    label: isBossFloor ? 'Altar Boss' : 'Portal Lantai Berikutnya',
  });

  // Remaining rooms split between Mystery POIs (hidden under Fog of War) and Patrol/Combat rooms
  const middleRooms = rooms.filter((r) => r.id !== startRoom.id && r.id !== exitRoom.id);
  // Shuffle middleRooms deterministically
  for (let i = middleRooms.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [middleRooms[i], middleRooms[j]] = [middleRooms[j], middleRooms[i]];
  }

  const poiPool: Array<{ kind: DungeonPoiKind; label: string }> = [
    { kind: 'campfire', label: 'Api Unggun (Safe Zone)' },
    { kind: 'merchant', label: 'Pedagang Keliling' },
    { kind: 'chest', label: 'Peti Harta Karun' },
    { kind: 'rune_forge', label: 'Tungku Rune' },
    { kind: 'event', label: 'Altar Misterius' },
    { kind: 'healing_fountain', label: 'Mata Air Suci' },
    { kind: 'cursed_shrine', label: 'Kuil Terkutuk (+Stat Permanen / -18% HP)' },
    { kind: 'wandering_anvil', label: 'Paron Pengembara (Reforge Equip 90G)' },
  ];

  const poiRoomCount = Math.min(middleRooms.length, Math.max(3, Math.floor(middleRooms.length * 0.52)));
  const patrolZones: GeneratedDungeonLayout['patrolZones'] = [];

  for (let i = 0; i < middleRooms.length; i++) {
    const r = middleRooms[i];
    if (i < poiRoomCount) {
      r.kind = 'poi';
      // Guarantee campfire/merchant on matching floors + occasional Locked Secret Vault + Event Shrine
      let spec: { kind: DungeonPoiKind; label: string };
      if (i === 0 && floorNodeType === 'campfire') {
        spec = poiPool[0];
      } else if (i === 0 && floorNodeType === 'merchant') {
        spec = poiPool[1];
      } else if (i === poiRoomCount - 1 && rng() < 0.55) {
        spec = { kind: 'secret_vault', label: 'Brankas Harta Terkunci (Butuh 1 Kunci)' };
      } else if (i === 1 && rng() < 0.72) {
        spec = poiPool[4]; // Altar Misterius
      } else {
        spec = poiPool[Math.floor(rng() * poiPool.length)];
      }
      pois.push({
        id: `poi_${floorNumber}_${r.id}_${spec.kind}`,
        kind: spec.kind,
        x: r.cx,
        y: r.cy,
        label: spec.label,
      });
    } else {
      r.kind = 'combat';
      const pad = 1.2;
      const wp1 = { x: r.x + pad, y: r.y + pad };
      const wp2 = { x: r.x + r.w - pad, y: r.y + pad };
      const wp3 = { x: r.x + r.w - pad, y: r.y + r.h - pad };
      const wp4 = { x: r.x + pad, y: r.y + r.h - pad };
      patrolZones.push({
        roomId: r.id,
        spawnX: r.cx,
        spawnY: r.cy,
        waypoints: [wp1, wp2, wp3, wp4],
        preferElite: patrolZones.length === 0 && (floorNodeType === 'elite' || floorNumber >= 4),
      });
    }
  }

  // Always ensure at least 1 enemy patrol on non-boss floors (or boss guardian on boss floor)
  if (patrolZones.length === 0 && middleRooms.length > 0) {
    const r = middleRooms[middleRooms.length - 1];
    patrolZones.push({
      roomId: r.id,
      spawnX: r.cx,
      spawnY: r.cy,
      waypoints: [
        { x: r.x + 1.2, y: r.cy },
        { x: r.x + r.w - 1.2, y: r.cy },
      ],
      preferElite: floorNodeType === 'elite',
    });
  }

  // Place 4-7 hidden/visible traps along corridors & combat rooms (never inside Start Room!)
  const traps: DungeonTrapState[] = [];
  const trapKinds: DungeonTrapKind[] = ['spike', 'alarm', 'poison_vent'];
  const corridorTiles: Array<{ x: number; y: number }> = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (getTile(x, y) === 'C') {
        const distStart = Math.hypot(x + 0.5 - startRoom.cx, y + 0.5 - startRoom.cy);
        if (distStart > 5.5) {
          corridorTiles.push({ x: x + 0.5, y: y + 0.5 });
        }
      }
    }
  }
  const targetTraps = Math.min(7, 4 + Math.floor(floorNumber / 4));
  for (let t = 0; t < targetTraps && corridorTiles.length > 0; t++) {
    const pick = corridorTiles[Math.floor(rng() * corridorTiles.length)];
    const tooClose = traps.some((tr) => Math.hypot(tr.x - pick.x, tr.y - pick.y) < 4.0);
    if (tooClose) continue;
    traps.push({
      id: `trap_${floorNumber}_${t}`,
      kind: trapKinds[Math.floor(rng() * trapKinds.length)],
      x: pick.x,
      y: pick.y,
      triggered: false,
    });
  }

  // Place atmospheric wall torches on front-facing dungeon walls inside rooms
  const torches: Array<{ x: number; y: number }> = [];
  for (const r of rooms) {
    const leftTx = r.x + 1;
    const rightTx = r.x + r.w - 2;
    const wallY = r.y - 1;
    if (wallY >= 0 && getTile(leftTx, wallY) === 'W') {
      torches.push({ x: leftTx + 0.5, y: wallY + 0.72 });
    }
    if (wallY >= 0 && rightTx > leftTx + 1 && getTile(rightTx, wallY) === 'W') {
      torches.push({ x: rightTx + 0.5, y: wallY + 0.72 });
    }
  }

  return {
    width,
    height,
    seed,
    tiles: grid.join(''),
    rooms,
    pois,
    traps,
    torches,
    spawnPos: { x: startRoom.cx, y: startRoom.cy },
    patrolZones,
    exitPos: { x: exitRoom.cx, y: exitRoom.cy },
  };
}

export function createInitialRevealedMask(
  tiles: string,
  width: number,
  height: number,
  spawnX: number,
  spawnY: number
): string {
  const chars = new Array<string>(width * height).fill('0');
  revealDungeonFogAround(tiles, chars, width, height, spawnX, spawnY, 6.8);
  return chars.join('');
}

export function buildEmptyDungeonFloor(
  floorNumber: number,
  totalFloors: number,
  nodeType: ExpeditionNodeType,
  layout: GeneratedDungeonLayout
): DungeonFloorState {
  return {
    floorNumber,
    totalFloors,
    nodeType,
    seed: layout.seed,
    width: layout.width,
    height: layout.height,
    tiles: layout.tiles,
    revealed: createInitialRevealedMask(
      layout.tiles,
      layout.width,
      layout.height,
      layout.spawnPos.x,
      layout.spawnPos.y
    ),
    rooms: layout.rooms,
    pois: layout.pois,
    traps: layout.traps,
    torches: layout.torches,
    enemyPacks: [],
    players: {},
    portalReadySeats: {},
  };
}
