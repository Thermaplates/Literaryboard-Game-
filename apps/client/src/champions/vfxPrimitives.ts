import { ELEMENT_META, type ChampionCombatVfxEvent } from '@aetherboard/shared';

export interface VfxPoint {
  x: number;
  y: number;
}

export interface VfxPalette {
  primary: string;
  secondary: string;
  core: string;
  primaryHex: number;
  secondaryHex: number;
  coreHex: number;
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

export function easeOutQuart(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
}

export function hexToNumber(hex: string): number {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return Number.parseInt(`${r}${g}${b}`, 16) || 0xfacc15;
  }
  const parsed = Number.parseInt(cleaned.slice(0, 6), 16);
  return Number.isFinite(parsed) ? parsed : 0xfacc15;
}

function makePalette(primary: string, secondary: string, core = '#FFFDF7'): VfxPalette {
  return {
    primary,
    secondary,
    core,
    primaryHex: hexToNumber(primary),
    secondaryHex: hexToNumber(secondary),
    coreHex: hexToNumber(core),
  };
}

export function getVfxPalette(ev: ChampionCombatVfxEvent): VfxPalette {
  if (ev.kind === 'shield') return makePalette('#38BDF8', '#0EA5E9', '#E0F2FE');
  if (ev.kind === 'heal') return makePalette('#34D399', '#10B981', '#ECFDF5');
  if (ev.kind === 'buff') return makePalette('#FACC15', '#F59E0B', '#FEFCE8');
  if (ev.kind === 'enemy_attack' || ev.kind === 'enemy_aoe') {
    return makePalette('#F43F5E', '#E11D48', '#FFE4E6');
  }
  if (ev.kind === 'enemy_buff') return makePalette('#F59E0B', '#D97706', '#FEF3C7');
  if (ev.kind === 'ultimate') return makePalette('#FACC15', '#F97316', '#FFFBEB');
  if (ev.kind === 'slash') return makePalette('#FDE047', '#F59E0B', '#FFFDF7');
  if (ev.element && ELEMENT_META[ev.element]?.color) {
    const elColor = ELEMENT_META[ev.element].color;
    return makePalette(elColor, elColor, '#FFFDF7');
  }
  return makePalette('#C084FC', '#8B5CF6', '#FAF5FF');
}

/**
 * Builds a smooth tapered crescent blade polygon from startAngle to endAngle.
 * Tapers cleanly to 0 thickness at both ends.
 */
export function buildCrescentPolygon(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  maxThickness: number,
  segments = 18
): VfxPoint[] {
  const safeSegs = Math.max(6, segments);
  const outer: VfxPoint[] = [];
  const inner: VfxPoint[] = [];

  for (let i = 0; i <= safeSegs; i++) {
    const u = i / safeSegs;
    const ang = startAngle + (endAngle - startAngle) * u;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    // Asymmetric blade profile: fuller near leading edge (u ~ 0.65)
    const taper = Math.sin(Math.pow(u, 0.8) * Math.PI);
    const rOut = radius;
    const rIn = Math.max(2, radius - maxThickness * taper);
    outer.push({ x: cx + cos * rOut, y: cy + sin * rOut });
    inner.push({ x: cx + cos * rIn, y: cy + sin * rIn });
  }

  return [...outer, ...inner.reverse()];
}

export function buildHexPolygon(
  cx: number,
  cy: number,
  radius: number,
  rotationRad = 0
): VfxPoint[] {
  const pts: VfxPoint[] = [];
  for (let i = 0; i < 6; i++) {
    const a = rotationRad - Math.PI / 2 + (i * Math.PI) / 3;
    pts.push({
      x: cx + Math.cos(a) * radius,
      y: cy + Math.sin(a) * radius,
    });
  }
  return pts;
}

export function computeArcControl(from: VfxPoint, to: VfxPoint): VfxPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lift = Math.max(54, Math.min(180, Math.hypot(dx, dy) * 0.25));
  return {
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - lift,
  };
}

export function sampleQuadratic(
  p0: VfxPoint,
  p1: VfxPoint,
  p2: VfxPoint,
  t: number
): VfxPoint {
  const u = clamp01(t);
  const inv = 1 - u;
  return {
    x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
    y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
  };
}
