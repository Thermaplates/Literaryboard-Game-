import type {
  ChampionRole,
  DungeonDirection,
  DungeonPoiKind,
  PixelSpriteAsset,
} from '@aetherboard/shared';

interface LoadedSpriteEntry {
  url: string;
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

const imageCache = new Map<string, LoadedSpriteEntry>();
const proceduralCache = new Map<string, HTMLCanvasElement>();

export function preloadPixelSpriteAsset(asset: PixelSpriteAsset): LoadedSpriteEntry {
  const existing = imageCache.get(asset.url);
  if (existing) return existing;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  const entry: LoadedSpriteEntry = {
    url: asset.url,
    img,
    loaded: false,
    failed: false,
  };
  img.onload = () => {
    entry.loaded = true;
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = asset.url;
  imageCache.set(asset.url, entry);
  return entry;
}

/** Draws a custom uploaded pixel sprite sheet frame at (cx, bottomY) with crisp pixel rendering. */
export function drawCustomPixelSprite(
  ctx: CanvasRenderingContext2D,
  asset: PixelSpriteAsset,
  cx: number,
  bottomY: number,
  dir: DungeonDirection,
  moving: boolean,
  timeSec: number,
  targetSizePx: number,
  sneaking = false
): boolean {
  const entry = preloadPixelSpriteAsset(asset);
  if (!entry.loaded || entry.failed) return false;

  const cols = Math.max(1, asset.cols || 1);
  const rows = Math.max(1, asset.rows || 1);
  const fw = asset.frameWidth > 0 ? asset.frameWidth : Math.floor(entry.img.naturalWidth / cols);
  const fh = asset.frameHeight > 0 ? asset.frameHeight : Math.floor(entry.img.naturalHeight / rows);
  if (fw <= 0 || fh <= 0) return false;

  const fps = Math.max(1, asset.fps || 6);
  const col = moving ? Math.floor(timeSec * fps) % cols : 0;

  let row = 0;
  let flipX = false;
  if (rows >= 4) {
    const dirMap = asset.dirRows ?? { down: 0, left: 1, right: 2, up: 3 };
    row = Math.max(0, Math.min(rows - 1, dirMap[dir] ?? 0));
  } else if (rows >= 2) {
    row = dir === 'up' ? 1 : 0;
    flipX = dir === 'left';
  } else {
    row = 0;
    flipX = dir === 'left';
  }

  const scale = (asset.scale ?? 1) * (targetSizePx / Math.max(fw, fh));
  const dw = Math.round(fw * scale);
  const dh = Math.round(fh * scale * (sneaking ? 0.84 : 1));
  const oy = asset.offsetY ?? 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(bottomY + oy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(entry.img, col * fw, row * fh, fw, fh, -Math.round(dw / 2), -dh, dw, dh);
  ctx.restore();
  return true;
}

function makePixelCanvas(
  key: string,
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const cached = proceduralCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    paint(ctx);
  }
  proceduralCache.set(key, c);
  return c;
}

const ROLE_PALETTES: Record<
  ChampionRole,
  { cloak: string; armor: string; trim: string; skin: string; weapon: string }
> = {
  tank: { cloak: '#1E3A5F', armor: '#94A3B8', trim: '#F4D98B', skin: '#F3D2B3', weapon: '#CBD5E1' },
  fighter: { cloak: '#7E2422', armor: '#52525B', trim: '#EAB308', skin: '#F3D2B3', weapon: '#E2E8F0' },
  marksman: { cloak: '#14532D', armor: '#44403C', trim: '#86EFAC', skin: '#F3D2B3', weapon: '#D97706' },
  assassin: { cloak: '#2E1065', armor: '#1F2937', trim: '#C084FC', skin: '#E5C4A1', weapon: '#F43F5E' },
  mage: { cloak: '#1E1B4B', armor: '#312E81', trim: '#60A5FA', skin: '#F3D2B3', weapon: '#38BDF8' },
  support: { cloak: '#422006', armor: '#FEF3C7', trim: '#FACC15', skin: '#F3D2B3', weapon: '#FDE047' },
};

/** Procedural 16x16 gothic RPG pixel hero sprite (used when no custom sprite sheet is assigned). */
export function drawProceduralHeroSprite(
  ctx: CanvasRenderingContext2D,
  role: ChampionRole,
  cx: number,
  bottomY: number,
  dir: DungeonDirection,
  moving: boolean,
  timeSec: number,
  sizePx: number,
  sneaking = false
): void {
  const frame = moving ? Math.floor(timeSec * 8) % 2 : 0;
  const key = `hero_${role}_${dir}_${frame}`;
  const pal = ROLE_PALETTES[role] ?? ROLE_PALETTES.fighter;

  const sprite = makePixelCanvas(key, 16, (g) => {
    // Outline / shadow silhouette
    g.fillStyle = '#090808';
    g.fillRect(5, 2, 6, 5);
    g.fillRect(4, 6, 8, 6);
    // Legs (walk bob)
    const leftLegY = frame === 0 ? 12 : 11;
    const rightLegY = frame === 0 ? 11 : 12;
    g.fillStyle = '#18181B';
    g.fillRect(5, leftLegY, 2, 3);
    g.fillRect(9, rightLegY, 2, 3);

    // Cloak & torso
    g.fillStyle = pal.cloak;
    g.fillRect(4, 7, 8, 5);
    g.fillStyle = pal.armor;
    g.fillRect(5, 7, 6, 4);
    g.fillStyle = pal.trim;
    g.fillRect(5, 10, 6, 1);

    // Head / helmet
    g.fillStyle = dir === 'up' ? pal.cloak : pal.skin;
    g.fillRect(6, 3, 4, 4);
    g.fillStyle = pal.cloak;
    g.fillRect(5, 2, 6, 2);
    g.fillStyle = pal.trim;
    g.fillRect(6, 2, 4, 1);

    // Eyes (unless facing up)
    if (dir !== 'up') {
      g.fillStyle = '#090808';
      const ex = dir === 'left' ? 6 : dir === 'right' ? 8 : 7;
      g.fillRect(ex, 4, 1, 1);
      if (dir === 'down') g.fillRect(9, 4, 1, 1);
    }

    // Weapon accent on side
    g.fillStyle = pal.weapon;
    if (dir === 'left') {
      g.fillRect(2, 6, 2, 5);
    } else {
      g.fillRect(12, 6, 2, 5);
    }
  });

  const dh = Math.round(sizePx * (sneaking ? 0.82 : 1));
  const bob = moving ? (frame === 0 ? -1 : 0) : 0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(cx - sizePx / 2), Math.round(bottomY - dh + bob), sizePx, dh);
  ctx.restore();
}

/** Procedural 16x16 pixel enemy sprite (patrol / elite / boss). */
export function drawProceduralEnemySprite(
  ctx: CanvasRenderingContext2D,
  tier: 'normal' | 'elite' | 'boss',
  cx: number,
  bottomY: number,
  facingAngle: number,
  moving: boolean,
  timeSec: number,
  sizePx: number
): void {
  const frame = moving ? Math.floor(timeSec * 7) % 2 : 0;
  const flipX = Math.cos(facingAngle) < -0.1;
  const key = `enemy_${tier}_${frame}`;

  const sprite = makePixelCanvas(key, 16, (g) => {
    const body = tier === 'boss' ? '#450A0A' : tier === 'elite' ? '#3B0764' : '#291518';
    const trim = tier === 'boss' ? '#FACC15' : tier === 'elite' ? '#C084FC' : '#E06D6B';
    const eye = tier === 'boss' ? '#FEF08A' : '#FB7185';

    // Horns / crown
    g.fillStyle = trim;
    g.fillRect(4, 1, 2, 3);
    g.fillRect(10, 1, 2, 3);
    if (tier === 'boss') g.fillRect(7, 0, 2, 2);

    // Body cloak
    g.fillStyle = '#090808';
    g.fillRect(3, 3, 10, 10);
    g.fillStyle = body;
    g.fillRect(4, 4, 8, 8);
    g.fillStyle = trim;
    g.fillRect(4, 9, 8, 1);

    // Glowing eyes
    g.fillStyle = eye;
    g.fillRect(6, 5, 1, 2);
    g.fillRect(9, 5, 1, 2);

    // Feet
    g.fillStyle = '#18181B';
    g.fillRect(5, frame === 0 ? 12 : 11, 2, 3);
    g.fillRect(9, frame === 0 ? 11 : 12, 2, 3);

    // Blade
    g.fillStyle = trim;
    g.fillRect(12, 5, 2, 6);
  });

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(bottomY));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -Math.round(sizePx / 2), -sizePx, sizePx, sizePx);
  ctx.restore();
}

/** Procedural 16x16 pixel POI props (campfire, merchant, chest, forge, event, portal, boss altar). */
export function drawProceduralPoiSprite(
  ctx: CanvasRenderingContext2D,
  kind: DungeonPoiKind,
  cx: number,
  cy: number,
  timeSec: number,
  sizePx: number,
  consumed = false
): void {
  const pulse = Math.floor(timeSec * 5) % 2;
  const key = `poi_${kind}_${pulse}_${consumed ? '1' : '0'}`;

  const sprite = makePixelCanvas(key, 16, (g) => {
    if (kind === 'campfire') {
      // Logs
      g.fillStyle = '#5C3A21';
      g.fillRect(3, 11, 10, 3);
      g.fillStyle = '#3B2314';
      g.fillRect(5, 12, 6, 2);
      // Flame
      g.fillStyle = '#EA580C';
      g.fillRect(5, pulse === 0 ? 5 : 6, 6, 6);
      g.fillStyle = '#FACC15';
      g.fillRect(6, pulse === 0 ? 6 : 7, 4, 4);
      g.fillStyle = '#FEF9C3';
      g.fillRect(7, 8, 2, 2);
    } else if (kind === 'merchant') {
      // Cloaked merchant + lantern
      g.fillStyle = '#14532D';
      g.fillRect(4, 3, 8, 10);
      g.fillStyle = '#F4D98B';
      g.fillRect(5, 2, 6, 2);
      g.fillRect(6, 5, 4, 3);
      g.fillStyle = '#FACC15';
      g.fillRect(12, pulse === 0 ? 6 : 7, 2, 3);
    } else if (kind === 'chest') {
      g.fillStyle = consumed ? '#3F3F46' : '#78350F';
      g.fillRect(2, 6, 12, 8);
      g.fillStyle = consumed ? '#71717A' : '#F4D98B';
      g.fillRect(2, 9, 12, 1);
      g.fillRect(7, 8, 2, 3);
      if (!consumed) {
        g.fillStyle = '#FDE047';
        g.fillRect(3, 5, 10, 2);
      }
    } else if (kind === 'rune_forge') {
      // Glowing rune anvil
      g.fillStyle = '#334155';
      g.fillRect(3, 8, 10, 5);
      g.fillRect(5, 12, 6, 2);
      g.fillStyle = pulse === 0 ? '#38BDF8' : '#818CF8';
      g.fillRect(6, 4, 4, 4);
    } else if (kind === 'event') {
      // Mystic obelisk
      g.fillStyle = '#3B0764';
      g.fillRect(5, 2, 6, 12);
      g.fillStyle = pulse === 0 ? '#E879F9' : '#C084FC';
      g.fillRect(7, 4, 2, 6);
    } else if (kind === 'secret_vault') {
      // Ornate locked purple/gold secret vault chest
      g.fillStyle = consumed ? '#3F3F46' : '#3B0764';
      g.fillRect(1, 5, 14, 9);
      g.fillStyle = consumed ? '#71717A' : '#FACC15';
      g.fillRect(1, 8, 14, 2);
      g.fillRect(6, 7, 4, 4);
      if (!consumed) {
        g.fillStyle = pulse === 0 ? '#E879F9' : '#FEF08A';
        g.fillRect(2, 4, 12, 2);
        g.fillRect(7, 8, 2, 2);
      }
    } else if (kind === 'healing_fountain') {
      // Glowing cyan sacred basin
      g.fillStyle = '#334155';
      g.fillRect(2, 9, 12, 5);
      g.fillStyle = '#0EA5E9';
      g.fillRect(3, 8, 10, 3);
      g.fillStyle = pulse === 0 ? '#7DD3FC' : '#E0F2FE';
      g.fillRect(6, pulse === 0 ? 3 : 4, 4, 5);
    } else if (kind === 'boss_altar') {
      g.fillStyle = '#450A0A';
      g.fillRect(2, 4, 12, 10);
      g.fillStyle = pulse === 0 ? '#F43F5E' : '#FB7185';
      g.fillRect(5, 6, 6, 6);
      g.fillStyle = '#FEF08A';
      g.fillRect(7, 8, 2, 2);
    } else {
      // Exit Portal (swirling arcane ring)
      g.fillStyle = '#1E1B4B';
      g.fillRect(3, 2, 10, 12);
      g.fillStyle = pulse === 0 ? '#818CF8' : '#38BDF8';
      g.fillRect(4, 3, 8, 10);
      g.fillStyle = '#E0F2FE';
      g.fillRect(6, 5, 4, 6);
    }
  });

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(cx - sizePx / 2), Math.round(cy - sizePx / 2), sizePx, sizePx);
  ctx.restore();
}
