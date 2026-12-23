import { useEffect, useRef } from 'react';
import {
  Application,
  Assets,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Texture,
} from 'pixi.js';
import {
  computePresetTotalDurationMs,
  getPresetTravelMs,
  type CustomVfxPreset,
  type VfxShape,
  type VfxTimelineFrame,
} from '@aetherboard/shared';
import type { VfxBurstRequest } from './vfxEngineTypes';
import {
  buildClawGashPolygon,
  buildCrescentPolygon,
  buildCrystalShardPolygon,
  buildFangToothPolygon,
  buildFissureCrackPoints,
  buildFlamePolygon,
  buildHexPolygon,
  buildSlashWaveBladePoints,
  buildStarSigilPoints,
  buildThrustSpearPolygon,
  buildVortexSpiralPoints,
  buildZigzagBoltPoints,
  clamp01,
  computeAnimatedTransform,
  computeArcControl,
  computeSpriteSheetCrop,
  easeOutCubic,
  easeOutQuart,
  hexToNumber,
  resolveActiveTimelineFrame,
  resolveTimelinePathProgress,
  resolveTrajectoryStartPoint,
  sampleQuadratic,
  sampleTrajectoryState,
  sampleTrajectoryTrail,
  type SpriteSheetPadding,
  type VfxPoint,
} from './vfxMath';

interface UnifiedVfxPixiProps {
  bursts: VfxBurstRequest[];
  onFallback?: () => void;
  containerMode?: 'fixed' | 'absolute';
  className?: string;
  clearKey?: number;
}

interface PixiEffectItem {
  key: string;
  preset: CustomVfxPreset;
  primaryHex: number;
  secondaryHex: number;
  coreHex: number;
  from: VfxPoint | null;
  fromPoint: VfxPoint;
  target: VfxPoint;
  startMs: number;
  delayMs: number;
  queuedAt: number;
  waitingForSprite?: boolean;
  initialSpriteUrl?: string;
  travelMs: number;
  durationMs: number;
  maxRadius: number;
  thickness: number;
  dirSign: 1 | -1;
  baseAngle: number;
  sparkCount: number;
  sparksSpawned: boolean;
  sprite?: Sprite;
  smearSprite?: Sprite;
  smearSprite2?: Sprite;
  projSprite?: Sprite;
  trailSprites?: Sprite[];
  spriteChecked?: boolean;
  spriteFrameKey?: string;
  smearSpriteFrameKey?: string;
  smearSprite2FrameKey?: string;
  projSpriteFrameKey?: string;
  lastTriggeredFrameIdx?: number;
  lastTrailSparkMs?: number;
  spriteBaseScale: number;
}

interface PixiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  length: number;
  colorHex: number;
  coreHex: number;
  startMs: number;
  lifeMs: number;
  mode: 'radial' | 'rise' | 'inward';
}

const textureCache = new Map<string, Texture>();
const texturePending = new Map<string, Promise<Texture | null>>();
const textureFailed = new Set<string>();

const subTextureCache = new Map<string, Texture>();

function getCroppedPixiTexture(
  url: string,
  cols = 1,
  rows = 1,
  cellIndex = 0,
  padding?: SpriteSheetPadding
): Texture | null {
  const baseTex = textureCache.get(url);
  if (!baseTex) return null;
  const safeCols = Math.max(1, Math.round(cols));
  const safeRows = Math.max(1, Math.round(rows));
  const pTop = padding?.top ?? 0;
  const pRight = padding?.right ?? 0;
  const pBottom = padding?.bottom ?? 0;
  const pLeft = padding?.left ?? 0;
  if (safeCols === 1 && safeRows === 1 && pTop === 0 && pRight === 0 && pBottom === 0 && pLeft === 0) {
    return baseTex;
  }

  const key = `${url}#${safeCols}x${safeRows}:${pTop},${pRight},${pBottom},${pLeft}:${cellIndex}`;
  const cached = subTextureCache.get(key);
  if (cached) return cached;

  if (baseTex.width <= 1 || baseTex.height <= 1) return baseTex;
  const crop = computeSpriteSheetCrop(
    baseTex.width,
    baseTex.height,
    safeCols,
    safeRows,
    cellIndex,
    padding
  );
  const fx = Math.max(0, Math.min(Math.max(0, baseTex.width - 1), Math.floor(crop.sx)));
  const fy = Math.max(0, Math.min(Math.max(0, baseTex.height - 1), Math.floor(crop.sy)));
  const fw = Math.max(1, Math.min(baseTex.width - fx, Math.floor(crop.sw)));
  const fh = Math.max(1, Math.min(baseTex.height - fy, Math.floor(crop.sh)));
  try {
    const sliced = new Texture({
      source: baseTex.source,
      frame: new Rectangle(fx, fy, fw, fh),
    });
    subTextureCache.set(key, sliced);
    return sliced;
  } catch {
    return baseTex;
  }
}

function clampSpriteCenter(pos: number, renderedSize: number, viewportSize: number): number {
  if (viewportSize <= 0) return pos;
  const margin = renderedSize * 0.46;
  if (margin * 2 >= viewportSize) return viewportSize * 0.5;
  return Math.max(margin, Math.min(viewportSize - margin, pos));
}

function destroyPixiEffectSprites(item: PixiEffectItem, sl?: Container | null): void {
  if (item.sprite) {
    sl?.removeChild(item.sprite);
    item.sprite.destroy();
    item.sprite = undefined;
  }
  if (item.smearSprite) {
    sl?.removeChild(item.smearSprite);
    item.smearSprite.destroy();
    item.smearSprite = undefined;
    item.smearSpriteFrameKey = undefined;
  }
  if (item.smearSprite2) {
    sl?.removeChild(item.smearSprite2);
    item.smearSprite2.destroy();
    item.smearSprite2 = undefined;
    item.smearSprite2FrameKey = undefined;
  }
  if (item.projSprite) {
    sl?.removeChild(item.projSprite);
    item.projSprite.destroy();
    item.projSprite = undefined;
  }
  if (item.trailSprites && item.trailSprites.length > 0) {
    for (const sp of item.trailSprites) {
      sl?.removeChild(sp);
      sp.destroy();
    }
    item.trailSprites = undefined;
  }
}

function hidePixiTrailSprites(item: PixiEffectItem): void {
  if (item.trailSprites) {
    for (const sp of item.trailSprites) {
      sp.visible = false;
    }
  }
}

function drawPixiMotionRibbon(
  tg: Graphics,
  preset: CustomVfxPreset,
  fromPoint: VfxPoint,
  target: VfxPoint,
  u: number,
  widthPx: number,
  primaryHex: number,
  coreHex: number
): void {
  const startU = Math.max(0, u - 0.34);
  if (u - startU <= 0.01) return;
  const steps = 10;
  const pts: VfxPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const su = startU + ((u - startU) * i) / steps;
    const sp = sampleTrajectoryState(preset.trajectory, fromPoint, target, su, {
      arcHeight: preset.arcHeight,
      direction: preset.direction,
      stretchOnMove: false,
    });
    pts.push({ x: sp.x, y: sp.y });
  }
  tg.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) tg.lineTo(pts[i].x, pts[i].y);
  tg.stroke({
    color: primaryHex,
    width: Math.max(4, widthPx * 0.45),
    alpha: 0.42,
    cap: 'round',
  });
  tg.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) tg.lineTo(pts[i].x, pts[i].y);
  tg.stroke({
    color: coreHex,
    width: Math.max(2, widthPx * 0.16),
    alpha: 0.86,
    cap: 'round',
  });
}

function drawPixiEnergyBolt(
  tg: Graphics,
  x: number,
  y: number,
  angleRad: number,
  stretchX: number,
  stretchY: number,
  radius: number,
  primaryHex: number,
  secondaryHex: number,
  coreHex: number,
  alpha = 1
): void {
  const rx = Math.max(14, radius * 0.46) * stretchX;
  const ry = Math.max(6, radius * 0.18) * stretchY;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rotPt = (lx: number, ly: number): VfxPoint => ({
    x: x + lx * cos - ly * sin,
    y: y + lx * sin + ly * cos,
  });

  const outerPoly = [
    rotPt(rx * 1.25, 0),
    rotPt(0, ry * 1.25),
    rotPt(-rx * 1.35, 0),
    rotPt(0, -ry * 1.25),
  ];
  tg.poly(outerPoly, true).fill({ color: secondaryHex, alpha: alpha * 0.52 });

  const innerPoly = [
    rotPt(rx, 0),
    rotPt(0, ry * 0.85),
    rotPt(-rx * 1.05, 0),
    rotPt(0, -ry * 0.85),
  ];
  tg.poly(innerPoly, true).fill({ color: primaryHex, alpha: alpha * 0.92 });
  tg.circle(x + cos * rx * 0.2, y + sin * rx * 0.2, Math.max(4, ry * 0.65)).fill({
    color: coreHex,
    alpha,
  });
}

function drawPixiSlashWave(
  tg: Graphics,
  cx: number,
  cy: number,
  angleRad: number,
  radius: number,
  thickness: number,
  primaryHex: number,
  secondaryHex: number,
  coreHex: number,
  alpha = 1
): void {
  const outer = buildSlashWaveBladePoints(cx, cy, radius * 1.06, angleRad, thickness * 1.15, 16);
  tg.poly(outer, true).fill({ color: secondaryHex, alpha: clamp01(alpha * 0.42) });
  const mid = buildSlashWaveBladePoints(cx, cy, radius, angleRad, thickness * 0.72, 16);
  tg.poly(mid, true).fill({ color: primaryHex, alpha: clamp01(alpha * 0.88) });
  const core = buildSlashWaveBladePoints(cx, cy, radius * 0.94, angleRad, thickness * 0.34, 14);
  tg.poly(core, true).fill({ color: coreHex, alpha: clamp01(alpha * 0.98) });
}

function drawPixiCleaveSplitLine(
  tg: Graphics,
  target: VfxPoint,
  angleRad: number,
  radius: number,
  secondaryHex: number,
  coreHex: number,
  alpha: number
): void {
  if (alpha <= 0.02) return;
  const len = Math.max(46, radius * 1.35);
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  tg.moveTo(target.x - cos * len, target.y - sin * len)
    .lineTo(target.x + cos * len, target.y + sin * len)
    .stroke({
      color: secondaryHex,
      width: 10,
      alpha: clamp01(alpha * 0.48),
      cap: 'round',
    });
  tg.moveTo(target.x - cos * len, target.y - sin * len)
    .lineTo(target.x + cos * len, target.y + sin * len)
    .stroke({
      color: coreHex,
      width: 3,
      alpha: clamp01(alpha * 0.96),
      cap: 'round',
    });
}

function drawPixiExtraShape(
  tg: Graphics,
  shape: VfxShape,
  cx: number,
  cy: number,
  r: number,
  thick: number,
  t: number,
  alpha: number,
  dirSign: 1 | -1,
  rotRad: number,
  pHex: number,
  sHex: number,
  cHex: number
): boolean {
  if (shape === 'claw_rend') {
    const baseAng = rotRad + (dirSign < 0 ? 0.58 : -0.58);
    const offsets = [-1.35, -0.45, 0.45, 1.35];
    const spacing = Math.max(10, thick * 0.85);
    for (let i = 0; i < offsets.length; i++) {
      const localT = clamp01((t - i * 0.05) / 0.46);
      if (localT <= 0.03) continue;
      const gashOff = offsets[i] * spacing;
      const outer = buildClawGashPolygon(cx, cy, r * 1.04, baseAng, gashOff, localT, thick * 0.95, 12);
      tg.poly(outer, true).fill({ color: sHex, alpha: alpha * 0.42 });
      const mid = buildClawGashPolygon(cx, cy, r * 0.98, baseAng, gashOff, localT, thick * 0.56, 12);
      tg.poly(mid, true).fill({ color: pHex, alpha: alpha * 0.9 });
      const core = buildClawGashPolygon(cx, cy, r * 0.92, baseAng, gashOff, localT, thick * 0.24, 10);
      tg.poly(core, true).fill({ color: cHex, alpha: alpha * 0.96 });
    }
    return true;
  }

  if (shape === 'lightning_strike') {
    const topY = cy - r * 2.25;
    const strikeU = easeOutCubic(clamp01(t / 0.22));
    const flicker = 0.72 + 0.28 * Math.abs(Math.sin(t * 42));
    const mainPts = buildZigzagBoltPoints(
      { x: cx + (dirSign > 0 ? -16 : 16), y: topY },
      { x: cx, y: cy },
      strikeU,
      8,
      Math.max(14, r * 0.24)
    );
    if (mainPts.length >= 2) {
      tg.moveTo(mainPts[0].x, mainPts[0].y);
      for (let i = 1; i < mainPts.length; i++) tg.lineTo(mainPts[i].x, mainPts[i].y);
      tg.stroke({ color: sHex, width: Math.max(8, thick * 0.65), alpha: alpha * 0.42 * flicker, cap: 'round', join: 'round' });
      tg.moveTo(mainPts[0].x, mainPts[0].y);
      for (let i = 1; i < mainPts.length; i++) tg.lineTo(mainPts[i].x, mainPts[i].y);
      tg.stroke({ color: pHex, width: Math.max(4, thick * 0.34), alpha: alpha * 0.92 * flicker, cap: 'round', join: 'round' });
      tg.moveTo(mainPts[0].x, mainPts[0].y);
      for (let i = 1; i < mainPts.length; i++) tg.lineTo(mainPts[i].x, mainPts[i].y);
      tg.stroke({ color: cHex, width: 2.4, alpha: alpha * 0.98 * flicker, cap: 'round', join: 'round' });
    }
    if (strikeU > 0.45) {
      const fork1 = buildZigzagBoltPoints(
        { x: cx - 4, y: cy - r * 1.15 },
        { x: cx - r * 0.72, y: cy - r * 0.25 },
        clamp01((t - 0.08) / 0.25),
        4,
        10
      );
      const fork2 = buildZigzagBoltPoints(
        { x: cx + 4, y: cy - r * 0.85 },
        { x: cx + r * 0.78, y: cy - r * 0.1 },
        clamp01((t - 0.1) / 0.25),
        4,
        10
      );
      for (const fPts of [fork1, fork2]) {
        if (fPts.length < 2) continue;
        tg.moveTo(fPts[0].x, fPts[0].y);
        for (let i = 1; i < fPts.length; i++) tg.lineTo(fPts[i].x, fPts[i].y);
        tg.stroke({ color: pHex, width: 2.6, alpha: alpha * 0.78 * flicker, cap: 'round' });
      }
    }
    const ringT = clamp01((t - 0.12) / 0.65);
    if (ringT > 0) {
      const ringR = r * (0.25 + 0.9 * easeOutCubic(ringT));
      tg.circle(cx, cy, ringR).stroke({ color: pHex, width: Math.max(2, 5 * (1 - ringT)), alpha: alpha * (1 - ringT) * 0.9 });
      tg.circle(cx, cy, r * 0.34 * (1 - ringT * 0.4)).fill({ color: cHex, alpha: alpha * (1 - ringT) * 0.75 });
    }
    return true;
  }

  if (shape === 'pierce_thrust') {
    const thrustAng = rotRad + (dirSign < 0 ? Math.PI : 0);
    const lunge = easeOutQuart(clamp01(t / 0.32));
    const offset = (-0.55 + 0.72 * lunge) * r;
    const tipX = cx + Math.cos(thrustAng) * offset;
    const tipY = cy + Math.sin(thrustAng) * offset;
    const lanceLen = r * (1.25 + 0.75 * lunge);
    const halfW = Math.max(7, thick * 0.72) * (1 - t * 0.35);

    const outer = buildThrustSpearPolygon(tipX, tipY, lanceLen, halfW * 1.45, thrustAng);
    tg.poly(outer, true).fill({ color: sHex, alpha: alpha * 0.4 });
    const mid = buildThrustSpearPolygon(tipX, tipY, lanceLen * 0.94, halfW, thrustAng);
    tg.poly(mid, true).fill({ color: pHex, alpha: alpha * 0.9 });
    const core = buildThrustSpearPolygon(tipX, tipY, lanceLen * 0.85, halfW * 0.42, thrustAng);
    tg.poly(core, true).fill({ color: cHex, alpha: alpha * 0.98 });

    for (let ri = 0; ri < 2; ri++) {
      const rt = clamp01((t - ri * 0.1) / 0.65);
      if (rt <= 0) continue;
      const ringR = r * (0.28 + 0.82 * easeOutCubic(rt));
      tg.circle(cx, cy, ringR).stroke({
        color: ri === 0 ? cHex : pHex,
        width: Math.max(2, 4.5 * (1 - rt)),
        alpha: alpha * (1 - rt) * 0.85,
      });
    }
    return true;
  }

  if (shape === 'frost_shatter') {
    const burstU = easeOutCubic(clamp01(t / 0.65));
    const starPts = buildStarSigilPoints(cx, cy, r * (0.52 + 0.25 * (1 - t)), r * 0.2, 6, rotRad + t * 2.1);
    tg.poly(starPts, true).fill({ color: sHex, alpha: alpha * 0.32 });
    tg.poly(starPts, true).stroke({ color: cHex, width: 2.2, alpha: alpha * 0.9 });

    const shards = 8;
    for (let i = 0; i < shards; i++) {
      const ang = rotRad + (i * Math.PI * 2) / shards + (i % 2 === 0 ? 0.08 : -0.08);
      const innerD = r * (0.14 + 0.56 * burstU);
      const outerD = innerD + r * (0.42 + (i % 2) * 0.14) * (1 - t * 0.35);
      const shardPts = buildCrystalShardPolygon(cx, cy, ang, innerD, outerD, Math.max(4, thick * 0.34));
      tg.poly(shardPts, true).fill({ color: i % 2 === 0 ? pHex : sHex, alpha: alpha * 0.82 });
      tg.poly(shardPts, true).stroke({ color: cHex, width: 1.5, alpha: alpha * 0.92 });
    }
    return true;
  }

  if (shape === 'fang_bite') {
    const snapU = t < 0.36 ? easeOutQuart(t / 0.36) : 1;
    const jawSep = r * (0.86 * (1 - snapU) + 0.06);
    const fangOffsets = [-0.66, -0.22, 0.22, 0.66];
    for (let idx = 0; idx < fangOffsets.length; idx++) {
      const fx = cx + fangOffsets[idx] * r * 0.82;
      const isOuter = idx === 0 || idx === 3;
      const fLen = r * (isOuter ? 0.68 : 0.48);
      const fHalf = Math.max(5, thick * (isOuter ? 0.48 : 0.34));

      const topFang = buildFangToothPolygon(fx, cy - jawSep, Math.PI / 2, fLen, fHalf);
      tg.poly(topFang, true).fill({ color: sHex, alpha: alpha * 0.45 });
      tg.poly(topFang, true).fill({ color: pHex, alpha: alpha * 0.88 });
      tg.poly(topFang, true).stroke({ color: cHex, width: 1.6, alpha: alpha * 0.95 });

      const botFang = buildFangToothPolygon(fx, cy + jawSep, -Math.PI / 2, fLen, fHalf);
      tg.poly(botFang, true).fill({ color: sHex, alpha: alpha * 0.45 });
      tg.poly(botFang, true).fill({ color: pHex, alpha: alpha * 0.88 });
      tg.poly(botFang, true).stroke({ color: cHex, width: 1.6, alpha: alpha * 0.95 });
    }
    if (t >= 0.3) {
      const crunchT = clamp01((t - 0.3) / 0.65);
      tg.circle(cx, cy, r * (0.24 + 0.78 * easeOutCubic(crunchT))).stroke({
        color: cHex,
        width: Math.max(2, 5 * (1 - crunchT)),
        alpha: alpha * (1 - crunchT) * 0.9,
      });
    }
    return true;
  }

  if (shape === 'arcane_sigil') {
    const outerR = r * 0.92;
    const innerR = r * 0.62;
    const spin1 = rotRad + t * 2.2 * dirSign;
    const spin2 = rotRad - t * 2.8 * dirSign;
    tg.circle(cx, cy, outerR).stroke({ color: pHex, width: 2.8, alpha: alpha * 0.9 });
    tg.circle(cx, cy, innerR).stroke({ color: sHex, width: 2.2, alpha: alpha * 0.78 });

    const tri1 = buildHexPolygon(cx, cy, outerR * 0.95, spin1).filter((_, i) => i % 2 === 0);
    const tri2 = buildHexPolygon(cx, cy, outerR * 0.95, spin1 + Math.PI / 3).filter((_, i) => i % 2 === 0);
    tg.poly(tri1, true).stroke({ color: pHex, width: 2.4, alpha: alpha * 0.88 });
    tg.poly(tri2, true).stroke({ color: cHex, width: 2.0, alpha: alpha * 0.92 });

    const star = buildStarSigilPoints(cx, cy, innerR * 0.85, innerR * 0.34, 6, spin2);
    tg.poly(star, true).fill({ color: sHex, alpha: alpha * 0.25 });
    tg.poly(star, true).stroke({ color: cHex, width: 1.8, alpha: alpha * 0.86 });

    for (let i = 0; i < 6; i++) {
      const a = spin1 + (i * Math.PI) / 3;
      const nx = cx + Math.cos(a) * outerR;
      const ny = cy + Math.sin(a) * outerR;
      tg.circle(nx, ny, 4.5).fill({ color: cHex, alpha: alpha * 0.95 });
    }
    return true;
  }

  if (shape === 'earth_shatter') {
    const crackU = easeOutCubic(clamp01(t / 0.4));
    const cracks = 7;
    for (let i = 0; i < cracks; i++) {
      const ang = rotRad + (i * Math.PI * 2) / cracks + Math.sin(i * 2.1) * 0.22;
      const pts = buildFissureCrackPoints(cx, cy, ang, r * 1.08, crackU, i + 1, 6);
      if (pts.length >= 2) {
        tg.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) tg.lineTo(pts[k].x, pts[k].y);
        tg.stroke({ color: sHex, width: Math.max(5, thick * 0.42), alpha: alpha * 0.52, cap: 'round', join: 'round' });
        tg.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) tg.lineTo(pts[k].x, pts[k].y);
        tg.stroke({ color: pHex, width: Math.max(2.5, thick * 0.2), alpha: alpha * 0.94, cap: 'round', join: 'round' });
      }
      const flyU = easeOutCubic(t);
      const rockDist = r * (0.28 + 0.88 * flyU);
      const rx = cx + Math.cos(ang) * rockDist;
      const ry = cy + Math.sin(ang) * rockDist - Math.sin(flyU * Math.PI) * r * 0.38;
      const rock = buildHexPolygon(rx, ry, Math.max(4, thick * 0.28) * (1 - t * 0.35), t * 6 + i);
      tg.poly(rock, true).fill({ color: i % 2 === 0 ? pHex : cHex, alpha: alpha * 0.9 });
    }
    tg.circle(cx, cy, r * 0.26 * (1 - t * 0.4)).fill({ color: cHex, alpha: alpha * 0.72 });
    return true;
  }

  return false;
}

function loadTextureCached(url: string): Promise<Texture | null> {
  if (!url || textureFailed.has(url)) return Promise.resolve(null);
  const hit = textureCache.get(url);
  if (hit) return Promise.resolve(hit);
  const existingPromise = texturePending.get(url);
  if (existingPromise) return existingPromise;

  const p = Assets.load<Texture>(url)
    .then((tex) => {
      if (tex && tex.width > 0) {
        textureCache.set(url, tex);
        return tex;
      }
      textureFailed.add(url);
      return null;
    })
    .catch(() => {
      textureFailed.add(url);
      return null;
    })
    .finally(() => {
      texturePending.delete(url);
    });

  texturePending.set(url, p);
  return p;
}

function isProjectileShape(shape: VfxShape): boolean {
  return (
    shape === 'crescent_slash' ||
    shape === 'cross_slash' ||
    shape === 'triple_combo' ||
    shape === 'comet_burst'
  );
}

export default function UnifiedVfxPixi({
  bursts,
  onFallback,
  containerMode = 'fixed',
  className = '',
  clearKey,
}: UnifiedVfxPixiProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const spriteLayerRef = useRef<Container | null>(null);
  const trailGfxRef = useRef<Graphics | null>(null);
  const particleGfxRef = useRef<Graphics | null>(null);
  const effectsRef = useRef<PixiEffectItem[]>([]);
  const particlesRef = useRef<PixiParticle[]>([]);
  const seenBurstsRef = useRef<Set<string>>(new Set());
  const readyRef = useRef(false);
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  const spawnParticles = (item: PixiEffectItem, now: number) => {
    const count = Math.round(item.sparkCount * 1.15);
    if (count <= 0) return;

    const { x, y } = item.target;
    const { preset } = item;
    const isRise =
      preset.shape === 'light_pillars' ||
      preset.shape === 'flame_eruption' ||
      preset.animationStyle === 'rise_up';
    const isSpiralIn =
      preset.shape === 'void_vortex' && preset.animationStyle === 'spiral_in';
    const isSlash =
      preset.shape === 'crescent_slash' ||
      preset.shape === 'cross_slash' ||
      preset.shape === 'triple_combo' ||
      preset.shape === 'claw_rend' ||
      preset.shape === 'pierce_thrust' ||
      preset.shape === 'fang_bite';

    for (let i = 0; i < count; i++) {
      if (isSpiralIn) {
        const angle = Math.random() * Math.PI * 2;
        const dist = item.maxRadius * (0.72 + Math.random() * 0.48);
        particlesRef.current.push({
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          vx: -Math.cos(angle) * 3.1,
          vy: -Math.sin(angle) * 3.1,
          size: 2.2 + Math.random() * 2.4,
          length: 12 + Math.random() * 10,
          colorHex: item.primaryHex,
          coreHex: item.coreHex,
          startMs: now + Math.random() * 60,
          lifeMs: 340 + Math.random() * 240,
          mode: 'inward',
        });
      } else if (isRise) {
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * item.maxRadius * 0.95,
          y: y + item.maxRadius * 0.3 + (Math.random() - 0.5) * 22,
          vx: (Math.random() - 0.5) * 0.7,
          vy: -(1.7 + Math.random() * 2.8),
          size: 2.3 + Math.random() * 2.6,
          length: 0,
          colorHex: i % 3 === 0 ? item.secondaryHex : item.primaryHex,
          coreHex: item.coreHex,
          startMs: now + Math.random() * 90,
          lifeMs: 440 + Math.random() * 280,
          mode: 'rise',
        });
      } else {
        const bias = isSlash
          ? item.dirSign > 0
            ? -0.35
            : Math.PI + 0.35
          : Math.random() * Math.PI * 2;
        const spread = isSlash ? (Math.random() - 0.5) * 2.1 : Math.random() * Math.PI * 2;
        const angle = bias + spread;
        const speed = (isSlash ? 4.0 : 2.8) + Math.random() * (item.maxRadius / 13);
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y + (Math.random() - 0.5) * 16,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.0 + Math.random() * 2.2,
          length: isSlash ? 16 + Math.random() * 16 : 8 + Math.random() * 9,
          colorHex: i % 3 === 0 ? item.secondaryHex : item.primaryHex,
          coreHex: item.coreHex,
          startMs: now,
          lifeMs: 300 + Math.random() * 240,
          mode: 'radial',
        });
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    const app = new Application();
    let initialized = false;
    let ro: ResizeObserver | null = null;

    const initPixi = async () => {
      try {
        await app.init({
          resizeTo: containerMode === 'absolute' ? host : window,
          backgroundAlpha: 0,
          antialias: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
          autoDensity: true,
          powerPreference: 'high-performance',
        });
        initialized = true;
      } catch {
        if (!cancelled) onFallbackRef.current?.();
        return;
      }

      if (cancelled) {
        try {
          app.destroy(true, { children: true });
        } catch {
          // ignore
        }
        return;
      }

      appRef.current = app;
      const view = app.canvas;
      view.style.width = '100%';
      view.style.height = '100%';
      view.style.pointerEvents = 'none';
      view.style.display = 'block';
      host.innerHTML = '';
      host.appendChild(view);

      if (containerMode === 'absolute' && typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => {
          try {
            app.resize();
          } catch {
            // ignore
          }
        });
        ro.observe(host);
      }

      const trailGfx = new Graphics();
      trailGfx.blendMode = 'add';
      const spriteLayer = new Container();
      const particleGfx = new Graphics();
      particleGfx.blendMode = 'add';

      app.stage.addChild(trailGfx, spriteLayer, particleGfx);
      trailGfxRef.current = trailGfx;
      spriteLayerRef.current = spriteLayer;
      particleGfxRef.current = particleGfx;

      app.ticker.add(() => {
        const tg = trailGfxRef.current;
        const pg = particleGfxRef.current;
        const sl = spriteLayerRef.current;
        if (!tg || !pg || !sl) return;

        const now = performance.now();
        tg.clear();
        pg.clear();

        if (effectsRef.current.length === 0 && particlesRef.current.length === 0) {
          if (sl.children.length > 0) {
            const leftover = sl.removeChildren();
            for (const c of leftover) {
              try {
                c.destroy();
              } catch {
                // ignore
              }
            }
          }
          try {
            app.renderer.render(app.stage);
          } catch {
            // ignore
          }
          app.ticker.stop();
          return;
        }

        const nextEffects: PixiEffectItem[] = [];
        for (const item of effectsRef.current) {
          if (item.waitingForSprite) {
            const waitUrl = item.initialSpriteUrl;
            const spriteReady =
              !waitUrl ||
              textureCache.has(waitUrl) ||
              textureFailed.has(waitUrl) ||
              now - item.queuedAt >= 1500;
            if (!spriteReady) {
              if (waitUrl) void loadTextureCached(waitUrl);
              nextEffects.push(item);
              continue;
            }
            item.waitingForSprite = false;
            item.startMs = now + item.delayMs;
          }

          const elapsed = now - item.startMs;
          if (elapsed < 0) {
            nextEffects.push(item);
            continue;
          }
          const t = elapsed / item.durationMs;
          if (t >= 1) {
            destroyPixiEffectSprites(item, sl);
            continue;
          }
          nextEffects.push(item);

          const { preset } = item;
          const traj = preset.trajectory ?? 'impact_only';

          if (traj !== 'impact_only' && preset.castFlash !== false && elapsed < 180) {
            const cu = clamp01(elapsed / 180);
            const startPt = resolveTrajectoryStartPoint(
              traj,
              item.fromPoint,
              item.target,
              preset.arcHeight,
              preset.direction
            );
            const flareR = Math.max(12, item.maxRadius * (0.25 + 0.55 * easeOutCubic(cu)));
            const flareAlpha = (1 - cu) * 0.85;
            tg.circle(startPt.x, startPt.y, flareR * 0.65).fill({
              color: item.primaryHex,
              alpha: flareAlpha * 0.45,
            });
            tg.circle(startPt.x, startPt.y, flareR).stroke({
              color: item.coreHex,
              width: 2.5,
              alpha: flareAlpha,
            });
          }

          // Beam mode renders continuous energy stream alongside impact
          if (traj === 'beam' && t < 0.82) {
            const beamPulse = Math.sin(clamp01(t / 0.82) * Math.PI);
            const dx = item.target.x - item.fromPoint.x;
            const dy = item.target.y - item.fromPoint.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 16) {
              tg.moveTo(item.fromPoint.x, item.fromPoint.y)
                .lineTo(item.target.x, item.target.y)
                .stroke({
                  color: item.secondaryHex,
                  width: Math.max(12, item.thickness * 1.15),
                  alpha: beamPulse * 0.42,
                  cap: 'round',
                });
              tg.moveTo(item.fromPoint.x, item.fromPoint.y)
                .lineTo(item.target.x, item.target.y)
                .stroke({
                  color: item.primaryHex,
                  width: Math.max(6, item.thickness * 0.55),
                  alpha: beamPulse * 0.88,
                  cap: 'round',
                });
              tg.moveTo(item.fromPoint.x, item.fromPoint.y)
                .lineTo(item.target.x, item.target.y)
                .stroke({
                  color: item.coreHex,
                  width: Math.max(2.5, item.thickness * 0.24),
                  alpha: beamPulse * 0.98,
                  cap: 'round',
                });

              if (preset.projectileSpriteUrl) {
                const bCols = Math.max(1, preset.projectileSheetCols ?? 1);
                const bRows = Math.max(1, preset.projectileSheetRows ?? 1);
                const bCells = preset.projectileCells;
                const bTotal = bCols * bRows;
                const bCellIdx =
                  bCells && bCells.length > 0
                    ? bCells[Math.min(bCells.length - 1, Math.floor(clamp01(t / 0.82) * bCells.length))]
                    : bTotal > 1
                      ? Math.min(bTotal - 1, Math.floor(clamp01(t / 0.82) * bTotal))
                      : 0;
                const bKey = `${preset.projectileSpriteUrl}#${bCols}x${bRows}:${bCellIdx}`;
                const beamTex = getCroppedPixiTexture(
                  preset.projectileSpriteUrl,
                  bCols,
                  bRows,
                  bCellIdx,
                  {
                    top: preset.projectileSheetPadTop,
                    bottom: preset.projectileSheetPadBottom,
                    left: preset.projectileSheetPadLeft,
                    right: preset.projectileSheetPadRight,
                  }
                );
                if (beamTex) {
                  if (!item.projSprite) {
                    const bsp = new Sprite(beamTex);
                    bsp.anchor.set(0.5);
                    bsp.blendMode = 'add';
                    sl.addChild(bsp);
                    item.projSprite = bsp;
                    item.projSpriteFrameKey = bKey;
                  } else if (item.projSpriteFrameKey !== bKey) {
                    item.projSprite.texture = beamTex;
                    item.projSpriteFrameKey = bKey;
                  }
                  const beamH = Math.max(28, item.thickness * 2.2 * (preset.projectileScale ?? 1));
                  item.projSprite.visible = true;
                  item.projSprite.position.set(
                    (item.fromPoint.x + item.target.x) / 2,
                    (item.fromPoint.y + item.target.y) / 2
                  );
                  item.projSprite.rotation =
                    Math.atan2(dy, dx) + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180;
                  item.projSprite.scale.set(
                    dist / Math.max(1, beamTex.width),
                    beamH / Math.max(1, beamTex.height)
                  );
                  item.projSprite.alpha = beamPulse * 0.92;
                } else {
                  void loadTextureCached(preset.projectileSpriteUrl);
                }
              }
            }
          } else if (traj === 'beam' && item.projSprite) {
            item.projSprite.visible = false;
          }

          // Phase 2: Projectile flight (From -> Target) before impact begins
          if (item.travelMs > 0 && elapsed < item.travelMs) {
            if (item.sprite) item.sprite.visible = false;
            if (item.smearSprite) item.smearSprite.visible = false;
            if (item.smearSprite2) item.smearSprite2.visible = false;
            const travelU = clamp01(elapsed / item.travelMs);
            const trajOpts = {
              arcHeight: preset.arcHeight,
              direction: preset.direction,
              stretchOnMove: preset.stretchOnMove,
            };
            const proj = sampleTrajectoryState(traj, item.fromPoint, item.target, travelU, trajOpts);
            const ghosts = sampleTrajectoryTrail(
              traj,
              item.fromPoint,
              item.target,
              travelU,
              preset.trailCount ?? 3,
              trajOpts
            );

            const projUrl = preset.projectileSpriteUrl || preset.spriteUrl;
            const usesDedicatedSprite = Boolean(preset.projectileSpriteUrl);
            const cols = usesDedicatedSprite
              ? Math.max(1, preset.projectileSheetCols ?? 1)
              : Math.max(1, preset.spriteSheetCols ?? 1);
            const rows = usesDedicatedSprite
              ? Math.max(1, preset.projectileSheetRows ?? 1)
              : Math.max(1, preset.spriteSheetRows ?? 1);
            const totalCells = cols * rows;
            const seqCells = usesDedicatedSprite ? preset.projectileCells : undefined;
            const cellIdx =
              seqCells && seqCells.length > 0
                ? seqCells[Math.min(seqCells.length - 1, Math.floor(travelU * seqCells.length))]
                : totalCells > 1
                  ? Math.min(totalCells - 1, Math.floor(travelU * totalCells))
                  : 0;
            const sheetPad: SpriteSheetPadding = usesDedicatedSprite
              ? {
                  top: preset.projectileSheetPadTop,
                  bottom: preset.projectileSheetPadBottom,
                  left: preset.projectileSheetPadLeft,
                  right: preset.projectileSheetPadRight,
                }
              : {
                  top: preset.spriteSheetPadTop,
                  bottom: preset.spriteSheetPadBottom,
                  left: preset.spriteSheetPadLeft,
                  right: preset.spriteSheetPadRight,
                };
            const projSubTex = projUrl
              ? getCroppedPixiTexture(projUrl, cols, rows, cellIdx, sheetPad)
              : null;
            const suppressProceduralFlight = Boolean(preset.projectilePureSprite && projSubTex);

            if (!suppressProceduralFlight) {
              if (traj === 'zigzag_bolt') {
                const boltPts = buildZigzagBoltPoints(
                  proj.startPt,
                  { x: proj.x, y: proj.y },
                  1,
                  8,
                  Math.max(16, Math.abs(preset.arcHeight ?? 34) * 0.6)
                );
                tg.moveTo(boltPts[0].x, boltPts[0].y);
                for (let bi = 1; bi < boltPts.length; bi++) tg.lineTo(boltPts[bi].x, boltPts[bi].y);
                tg.stroke({
                  color: item.secondaryHex,
                  width: Math.max(7, item.thickness * 0.55),
                  alpha: 0.45,
                  cap: 'round',
                  join: 'round',
                });
                tg.moveTo(boltPts[0].x, boltPts[0].y);
                for (let bi = 1; bi < boltPts.length; bi++) tg.lineTo(boltPts[bi].x, boltPts[bi].y);
                tg.stroke({
                  color: item.primaryHex,
                  width: Math.max(4, item.thickness * 0.28),
                  alpha: 0.9,
                  cap: 'round',
                  join: 'round',
                });
                tg.moveTo(boltPts[0].x, boltPts[0].y);
                for (let bi = 1; bi < boltPts.length; bi++) tg.lineTo(boltPts[bi].x, boltPts[bi].y);
                tg.stroke({
                  color: item.coreHex,
                  width: 2,
                  alpha: 0.98,
                  cap: 'round',
                  join: 'round',
                });
              } else if (traj === 'ground_eruption') {
                const spikeH = item.maxRadius * (0.45 + 0.55 * travelU);
                const spikeW = Math.max(12, item.thickness * 0.85);
                tg.poly(
                  [
                    { x: proj.x - spikeW, y: proj.y + 8 },
                    { x: proj.x, y: proj.y - spikeH * 0.8 },
                    { x: proj.x + spikeW, y: proj.y + 8 },
                  ],
                  true
                ).fill({ color: item.secondaryHex, alpha: 0.68 });
                tg.ellipse(proj.x, proj.y + 6, spikeW * 1.4, spikeW * 0.42).stroke({
                  color: item.primaryHex,
                  width: 2.5,
                  alpha: 0.9,
                });
              } else {
                drawPixiMotionRibbon(
                  tg,
                  preset,
                  item.fromPoint,
                  item.target,
                  travelU,
                  item.thickness,
                  item.primaryHex,
                  item.coreHex
                );
              }

              if (traj === 'slash_wave' && travelU >= 0.45) {
                const scarAlpha = 1 - clamp01((travelU - 0.72) / 0.28);
                drawPixiCleaveSplitLine(
                  tg,
                  item.target,
                  proj.angleRad,
                  item.maxRadius,
                  item.secondaryHex,
                  item.coreHex,
                  scarAlpha
                );
              }
            }

            if (
              !suppressProceduralFlight &&
              (!item.lastTrailSparkMs || now - item.lastTrailSparkMs >= 38) &&
              preset.sparkCount >= 0
            ) {
              item.lastTrailSparkMs = now;
              for (let sk = 0; sk < 2; sk++) {
                const perpA = proj.angleRad + (sk % 2 === 0 ? Math.PI / 2 : -Math.PI / 2);
                const svx =
                  traj === 'slash_wave'
                    ? Math.cos(perpA) * (1.8 + Math.random() * 2.0)
                    : -Math.cos(proj.angleRad) * (1.4 + Math.random() * 1.5) + (Math.random() - 0.5) * 1.0;
                const svy =
                  traj === 'slash_wave'
                    ? Math.sin(perpA) * (1.8 + Math.random() * 2.0)
                    : -Math.sin(proj.angleRad) * (1.4 + Math.random() * 1.5) + (Math.random() - 0.5) * 1.0;
                particlesRef.current.push({
                  x: proj.x + (Math.random() - 0.5) * 10,
                  y: proj.y + (Math.random() - 0.5) * 10,
                  vx: svx,
                  vy: svy,
                  size: 1.9 + Math.random() * 2.0,
                  length: traj === 'slash_wave' ? 12 + Math.random() * 8 : 8 + Math.random() * 7,
                  colorHex: sk % 2 === 0 ? item.primaryHex : item.secondaryHex,
                  coreHex: item.coreHex,
                  startMs: now,
                  lifeMs: 220 + Math.random() * 160,
                  mode: 'radial',
                });
              }
            }

            const angleOffsetRad = ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180;
            const effectiveSpinDeg =
              preset.spinSpeedDeg ?? (traj === 'boomerang' ? 720 : 0);
            const spinRad = (((effectiveSpinDeg) * (elapsed / 1000)) * Math.PI) / 180;
            const waveGrow = traj === 'slash_wave' ? 0.68 + 0.62 * travelU : 1;
            const waveAlpha =
              traj === 'slash_wave' && travelU > 0.78
                ? Math.max(0.1, 1 - (travelU - 0.78) / 0.22)
                : 0.98;

            if (projSubTex) {
              const pKey = `${projUrl}#${cols}x${rows}:${cellIdx}`;
              if (!item.projSprite) {
                const psp = new Sprite(projSubTex);
                psp.anchor.set(0.5);
                psp.blendMode = 'add';
                sl.addChild(psp);
                item.projSprite = psp;
                item.projSpriteFrameKey = pKey;
              } else if (item.projSpriteFrameKey !== pKey) {
                item.projSprite.texture = projSubTex;
                item.projSpriteFrameKey = pKey;
              }
              const texMax = Math.max(1, projSubTex.width, projSubTex.height);
              const baseScale = preset.projectileScale ?? preset.spriteScale ?? 1;
              const desiredPx = 114 * baseScale * (item.maxRadius / 78);
              const unitScale = desiredPx / texMax;

              item.projSprite.visible = true;
              item.projSprite.position.set(proj.x, proj.y);
              item.projSprite.rotation =
                (preset.autoRotateToPath !== false ? proj.angleRad : item.baseAngle) +
                angleOffsetRad +
                spinRad;
              item.projSprite.scale.set(
                unitScale * proj.stretchX * waveGrow,
                unitScale * proj.stretchY * waveGrow
              );
              item.projSprite.alpha = waveAlpha;

              if (traj === 'slash_wave' && !suppressProceduralFlight) {
                drawPixiSlashWave(
                  tg,
                  proj.x,
                  proj.y,
                  proj.angleRad,
                  item.maxRadius * 0.78 * waveGrow,
                  item.thickness * 0.85,
                  item.primaryHex,
                  item.secondaryHex,
                  item.coreHex,
                  waveAlpha * 0.52
                );
              }

              if (!item.trailSprites) item.trailSprites = [];
              for (let gi = 0; gi < ghosts.length; gi++) {
                const g = ghosts[gi];
                let gsp = item.trailSprites[gi];
                if (!gsp) {
                  gsp = new Sprite(projSubTex);
                  gsp.anchor.set(0.5);
                  gsp.blendMode = 'add';
                  sl.addChildAt(gsp, 0);
                  item.trailSprites[gi] = gsp;
                } else if (gsp.texture !== projSubTex) {
                  gsp.texture = projSubTex;
                }
                gsp.visible = true;
                gsp.position.set(g.x, g.y);
                gsp.rotation =
                  (preset.autoRotateToPath !== false ? g.angleRad : item.baseAngle) +
                  angleOffsetRad +
                  spinRad * 0.85;
                gsp.scale.set(
                  unitScale * g.stretchX * g.scale * waveGrow,
                  unitScale * g.stretchY * g.scale * waveGrow
                );
                gsp.alpha = g.alpha;
              }
              for (let hi = ghosts.length; hi < item.trailSprites.length; hi++) {
                item.trailSprites[hi].visible = false;
              }
            } else if (traj === 'slash_wave') {
              if (projUrl) void loadTextureCached(projUrl);
              if (item.projSprite) item.projSprite.visible = false;
              hidePixiTrailSprites(item);
              for (const g of ghosts) {
                drawPixiSlashWave(
                  tg,
                  g.x,
                  g.y,
                  g.angleRad,
                  item.maxRadius * 0.82 * waveGrow * g.scale,
                  item.thickness * 0.88,
                  item.primaryHex,
                  item.secondaryHex,
                  item.coreHex,
                  g.alpha
                );
              }
              drawPixiSlashWave(
                tg,
                proj.x,
                proj.y,
                proj.angleRad,
                item.maxRadius * 0.92 * waveGrow,
                item.thickness,
                item.primaryHex,
                item.secondaryHex,
                item.coreHex,
                waveAlpha
              );
            } else {
              if (projUrl) void loadTextureCached(projUrl);
              if (item.projSprite) item.projSprite.visible = false;
              hidePixiTrailSprites(item);
              for (const g of ghosts) {
                drawPixiEnergyBolt(
                  tg,
                  g.x,
                  g.y,
                  g.angleRad,
                  g.stretchX * g.scale,
                  g.stretchY * g.scale,
                  item.maxRadius * 0.85,
                  item.primaryHex,
                  item.secondaryHex,
                  item.coreHex,
                  g.alpha
                );
              }
              drawPixiEnergyBolt(
                tg,
                proj.x,
                proj.y,
                proj.angleRad,
                proj.stretchX,
                proj.stretchY,
                item.maxRadius,
                item.primaryHex,
                item.secondaryHex,
                item.coreHex,
                0.98
              );
            }
            continue;
          }

          if (traj !== 'beam' && item.projSprite) {
            item.projSprite.visible = false;
          }

          const impactElapsed = elapsed - item.travelMs;
          const impactDurationMs = Math.max(1, item.durationMs - item.travelMs);
          const impactT = clamp01(impactElapsed / impactDurationMs);

          if (!item.sparksSpawned && impactT >= (item.travelMs > 0 ? 0.02 : 0.12)) {
            item.sparksSpawned = true;
            spawnParticles(item, now);
          }

          if (preset.useTimeline && preset.frames && preset.frames.length > 0) {
            const timelineSample = resolveActiveTimelineFrame(preset, impactElapsed);
            if (!timelineSample) {
              destroyPixiEffectSprites(item, sl);
              nextEffects.pop();
              continue;
            }
            const { frame, prevFrame, prevFrame2, frameIndex, frameProgress, totalProgress } =
              timelineSample;

            if (
              frame.emitSparks &&
              frame.emitSparks > 0 &&
              item.lastTriggeredFrameIdx !== frameIndex
            ) {
              item.lastTriggeredFrameIdx = frameIndex;
              spawnParticles({ ...item, sparkCount: frame.emitSparks }, now);
            }

            const shakeAmt = frame.shakeIntensity ?? 0;
            const shakeX = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
            const shakeY = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
            let baseAnchor = item.target;
            let pathRotRad = 0;
            let pathStretchX = 1;
            let pathStretchY = 1;
            let pathGhosts: ReturnType<typeof sampleTrajectoryTrail> = [];
            const activePathTraj =
              frame.trajectory && frame.trajectory !== 'impact_only'
                ? frame.trajectory
                : traj !== 'impact_only'
                  ? traj
                  : 'straight';

            if (frame.anchor === 'caster') {
              baseAnchor = item.fromPoint;
            } else if (frame.anchor === 'path') {
              const pathU = resolveTimelinePathProgress(preset.frames, frameIndex, frameProgress);
              const pathOpts = {
                arcHeight: preset.arcHeight,
                direction: preset.direction,
                stretchOnMove: preset.stretchOnMove,
              };
              const sample = sampleTrajectoryState(
                activePathTraj,
                item.fromPoint,
                item.target,
                pathU,
                pathOpts
              );
              baseAnchor = { x: sample.x, y: sample.y };
              if (preset.autoRotateToPath !== false) {
                pathRotRad =
                  sample.angleRad + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180;
              }
              pathStretchX = sample.stretchX;
              pathStretchY = sample.stretchY;
              pathGhosts = sampleTrajectoryTrail(
                activePathTraj,
                item.fromPoint,
                item.target,
                pathU,
                preset.trailCount ?? 3,
                pathOpts
              );
              if (!preset.projectilePureSprite && preset.shape !== 'sprite_only') {
                drawPixiMotionRibbon(
                  tg,
                  { ...preset, trajectory: activePathTraj },
                  item.fromPoint,
                  item.target,
                  pathU,
                  item.thickness,
                  item.primaryHex,
                  item.coreHex
                );
              }
            }

            const cx = baseAnchor.x + frame.offsetX + shakeX;
            const cy = baseAnchor.y + frame.offsetY + shakeY;
            const frameAlpha = clamp01(frame.opacity);

            if (frame.flashTarget === 'screen' && (frame.flashIntensity ?? 0) > 0) {
              const fHex = hexToNumber(frame.flashColor || '#FFFFFF');
              tg.rect(0, 0, app.screen.width, app.screen.height).fill({
                color: fHex,
                alpha: clamp01((frame.flashIntensity ?? 0.5) * 0.42 * (1 - frameProgress * 0.6)),
              });
            }

            const activeSpriteUrl = frame.spriteUrl || preset.spriteUrl;
            const cols = preset.spriteSheetCols ?? 1;
            const rows = preset.spriteSheetRows ?? 1;
            const cellIdx = frame.cellIndex ?? 0;

            if (activeSpriteUrl) {
              const sheetPad: SpriteSheetPadding = {
                top: preset.spriteSheetPadTop,
                bottom: preset.spriteSheetPadBottom,
                left: preset.spriteSheetPadLeft,
                right: preset.spriteSheetPadRight,
              };
              const desiredKey = `${activeSpriteUrl}#${cols}x${rows}:${sheetPad.top ?? 0},${sheetPad.right ?? 0},${sheetPad.bottom ?? 0},${sheetPad.left ?? 0}:${cellIdx}`;
              const subTex = getCroppedPixiTexture(activeSpriteUrl, cols, rows, cellIdx, sheetPad);
              if (subTex) {
                if (!item.sprite) {
                  const sp = new Sprite(subTex);
                  sp.anchor.set(0.5);
                  sl.addChild(sp);
                  item.sprite = sp;
                  item.spriteFrameKey = desiredKey;
                } else if (item.spriteFrameKey !== desiredKey) {
                  item.sprite.texture = subTex;
                  item.spriteFrameKey = desiredKey;
                }
                item.sprite.visible = true;
                item.sprite.blendMode = frame.blendMode === 'normal' ? 'normal' : 'add';
                item.sprite.tint = frame.tintColor ? hexToNumber(frame.tintColor) : 0xffffff;
                const texMax = Math.max(1, subTex.width, subTex.height);
                const desiredPx =
                  158 * item.spriteBaseScale * frame.scale * (item.maxRadius / 78);
                const unitScale = desiredPx / texMax;
                const drawW = subTex.width * unitScale;
                const drawH = subTex.height * unitScale;
                const clampToView = containerMode === 'fixed' && frame.anchor !== 'path';
                const drawX = clampToView ? clampSpriteCenter(cx, drawW, app.screen.width) : cx;
                const drawY = clampToView ? clampSpriteCenter(cy, drawH, app.screen.height) : cy;
                const groundSquashY =
                  preset.groundPerspective ||
                  (preset.shape === 'arcane_sigil' && preset.groundPerspective !== false)
                    ? 0.44
                    : 1;
                item.sprite.position.set(drawX, drawY);
                item.sprite.scale.set(
                  (frame.flipX ? -unitScale : unitScale) * pathStretchX,
                  unitScale * pathStretchY * groundSquashY
                );
                item.sprite.rotation = (frame.rotationDeg * Math.PI) / 180 + pathRotRad;
                item.sprite.alpha = frameAlpha;

                // 2-ghost Motion Smear: fade out previous 2 frames cleanly behind current frame
                if (preset.frameSmear && frameProgress < 0.75) {
                  const smearFade = 1 - frameProgress / 0.75;
                  const renderPixiSmear = (
                    gf: VfxTimelineFrame | undefined,
                    slot: 'smearSprite' | 'smearSprite2',
                    keySlot: 'smearSpriteFrameKey' | 'smearSprite2FrameKey',
                    weight: number,
                    scaleMult: number
                  ) => {
                    if (!gf) {
                      if (item[slot]) item[slot]!.visible = false;
                      return;
                    }
                    const smearAlpha = clamp01(gf.opacity * weight * smearFade);
                    const gUrl = gf.spriteUrl || preset.spriteUrl;
                    const gCellIdx = gf.cellIndex ?? 0;
                    const gDesiredKey = `${gUrl}#${cols}x${rows}:${sheetPad.top ?? 0},${sheetPad.right ?? 0},${sheetPad.bottom ?? 0},${sheetPad.left ?? 0}:${gCellIdx}`;
                    const gSubTex = gUrl
                      ? getCroppedPixiTexture(gUrl, cols, rows, gCellIdx, sheetPad)
                      : null;
                    if (!gSubTex || smearAlpha <= 0.02) {
                      if (item[slot]) item[slot]!.visible = false;
                      return;
                    }
                    if (!item[slot]) {
                      const sp = new Sprite(gSubTex);
                      sp.anchor.set(0.5);
                      sp.blendMode = 'add';
                      sl.addChildAt(sp, 0);
                      item[slot] = sp;
                      item[keySlot] = gDesiredKey;
                    } else if (item[keySlot] !== gDesiredKey) {
                      item[slot]!.texture = gSubTex;
                      item[keySlot] = gDesiredKey;
                    }
                    const gTexMax = Math.max(1, gSubTex.width, gSubTex.height);
                    const gDesiredPx =
                      158 *
                      item.spriteBaseScale *
                      gf.scale *
                      scaleMult *
                      (item.maxRadius / 78);
                    const gUnitScale = gDesiredPx / gTexMax;
                    const gDrawW = gSubTex.width * gUnitScale;
                    const gDrawH = gSubTex.height * gUnitScale;
                    const gCx = baseAnchor.x + gf.offsetX + shakeX;
                    const gCy = baseAnchor.y + gf.offsetY + shakeY;
                    const gDrawX = clampToView
                      ? clampSpriteCenter(gCx, gDrawW, app.screen.width)
                      : gCx;
                    const gDrawY = clampToView
                      ? clampSpriteCenter(gCy, gDrawH, app.screen.height)
                      : gCy;
                    const sp = item[slot]!;
                    sp.visible = true;
                    sp.blendMode = 'add';
                    sp.tint = gf.tintColor ? hexToNumber(gf.tintColor) : 0xffffff;
                    sp.position.set(gDrawX, gDrawY);
                    sp.scale.set(
                      (gf.flipX ? -gUnitScale : gUnitScale) * pathStretchX,
                      gUnitScale * pathStretchY
                    );
                    sp.rotation = (gf.rotationDeg * Math.PI) / 180 + pathRotRad;
                    sp.alpha = smearAlpha;
                  };

                  renderPixiSmear(prevFrame2, 'smearSprite2', 'smearSprite2FrameKey', 0.24, 0.9);
                  renderPixiSmear(prevFrame, 'smearSprite', 'smearSpriteFrameKey', 0.48, 0.96);
                } else {
                  if (item.smearSprite) item.smearSprite.visible = false;
                  if (item.smearSprite2) item.smearSprite2.visible = false;
                }

                if (pathGhosts.length > 0) {
                  if (!item.trailSprites) item.trailSprites = [];
                  for (let gi = 0; gi < pathGhosts.length; gi++) {
                    const g = pathGhosts[gi];
                    let gsp = item.trailSprites[gi];
                    if (!gsp) {
                      gsp = new Sprite(subTex);
                      gsp.anchor.set(0.5);
                      sl.addChildAt(gsp, 0);
                      item.trailSprites[gi] = gsp;
                    } else if (gsp.texture !== subTex) {
                      gsp.texture = subTex;
                    }
                    gsp.visible = true;
                    gsp.blendMode = 'add';
                    gsp.tint = frame.tintColor ? hexToNumber(frame.tintColor) : 0xffffff;
                    gsp.position.set(g.x + frame.offsetX, g.y + frame.offsetY);
                    gsp.rotation =
                      (frame.rotationDeg * Math.PI) / 180 +
                      (preset.autoRotateToPath !== false
                        ? g.angleRad + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180
                        : 0);
                    gsp.scale.set(
                      (frame.flipX ? -unitScale : unitScale) * g.stretchX * g.scale,
                      unitScale * g.stretchY * g.scale
                    );
                    gsp.alpha = frameAlpha * g.alpha;
                  }
                  for (let hi = pathGhosts.length; hi < item.trailSprites.length; hi++) {
                    item.trailSprites[hi].visible = false;
                  }
                } else {
                  hidePixiTrailSprites(item);
                }
              } else {
                hidePixiTrailSprites(item);
                void loadTextureCached(activeSpriteUrl);
              }
            }
            if (!activeSpriteUrl) {
              if (item.sprite) item.sprite.visible = false;
              if (item.smearSprite) item.smearSprite.visible = false;
              if (item.smearSprite2) item.smearSprite2.visible = false;
              hidePixiTrailSprites(item);
            }

            const shouldDrawShape =
              preset.shape !== 'sprite_only' &&
              (frame.showShape === true ||
                (!activeSpriteUrl && frame.showShape !== false));

            if (shouldDrawShape) {
              const r = Math.max(12, item.maxRadius * frame.scale);
              const thick = Math.max(4, item.thickness * Math.min(1.3, frame.scale + 0.2));
              const rotRad = (frame.rotationDeg * Math.PI) / 180;
              const pHex = frame.tintColor ? hexToNumber(frame.tintColor) : item.primaryHex;
              const sHex = frame.tintColor ? hexToNumber(frame.tintColor) : item.secondaryHex;
              const cHex = item.coreHex;

              if (
                preset.shape === 'crescent_slash' ||
                preset.shape === 'cross_slash' ||
                preset.shape === 'triple_combo'
              ) {
                const flip = frame.flipX ? -1 : 1;
                const pts = buildCrescentPolygon(cx, cy, r, rotRad - 1.2 * flip, rotRad + 1.2 * flip, thick, 20);
                tg.poly(pts, true).fill({ color: sHex, alpha: frameAlpha * 0.42 });
                tg.poly(
                  buildCrescentPolygon(cx, cy, r * 0.95, rotRad - 1.05 * flip, rotRad + 1.05 * flip, thick * 0.55, 18),
                  true
                ).fill({ color: pHex, alpha: frameAlpha * 0.9 });
                if (preset.shape === 'cross_slash') {
                  tg.poly(
                    buildCrescentPolygon(cx, cy, r, rotRad + 0.35, rotRad + 2.7, thick * 0.85, 16),
                    true
                  ).fill({ color: cHex, alpha: frameAlpha * 0.85 });
                }
              } else if (preset.shape === 'slash_wave') {
                drawPixiSlashWave(tg, cx, cy, rotRad, r, thick, pHex, sHex, cHex, frameAlpha);
                drawPixiCleaveSplitLine(tg, { x: cx, y: cy }, rotRad + 0.25, r, sHex, cHex, frameAlpha * 0.8);
              } else if (preset.shape === 'hex_shield') {
                const hex = buildHexPolygon(cx, cy, r * 0.84, rotRad);
                tg.poly(hex, true).fill({ color: sHex, alpha: frameAlpha * 0.25 });
                tg.poly(hex, true).stroke({ color: pHex, width: 3.2, alpha: frameAlpha * 0.94 });
              } else if (preset.shape === 'flame_eruption') {
                tg.poly(buildFlamePolygon(cx, cy, r, totalProgress, 7), true).fill({
                  color: sHex,
                  alpha: frameAlpha * 0.55,
                });
                tg.poly(buildFlamePolygon(cx, cy, r * 0.68, totalProgress + 0.5, 6), true).fill({
                  color: pHex,
                  alpha: frameAlpha * 0.9,
                });
              } else if (preset.shape === 'void_vortex') {
                for (let a = 0; a < 3; a++) {
                  const pts = buildVortexSpiralPoints(cx, cy, r, (a * Math.PI * 2) / 3, rotRad, 18);
                  tg.moveTo(pts[0].x, pts[0].y);
                  for (let k = 1; k < pts.length; k++) tg.lineTo(pts[k].x, pts[k].y);
                  tg.stroke({
                    color: a % 2 === 0 ? pHex : sHex,
                    width: Math.max(2, thick * 0.24),
                    alpha: frameAlpha * 0.9,
                    cap: 'round',
                  });
                }
              } else if (preset.shape === 'light_pillars') {
                const pw = Math.max(18, thick * 1.6);
                const ph = r * 1.85;
                tg.roundRect(cx - pw * 0.65, cy - ph * 0.72, pw * 1.3, ph, 8).fill({
                  color: sHex,
                  alpha: frameAlpha * 0.4,
                });
                tg.roundRect(cx - pw * 0.28, cy - ph * 0.78, pw * 0.56, ph, 6).fill({
                  color: pHex,
                  alpha: frameAlpha * 0.88,
                });
              } else if (
                !drawPixiExtraShape(
                  tg,
                  preset.shape,
                  cx,
                  cy,
                  r,
                  thick,
                  totalProgress,
                  frameAlpha,
                  item.dirSign,
                  rotRad,
                  pHex,
                  sHex,
                  cHex
                )
              ) {
                tg.circle(cx, cy, r * 0.88).stroke({
                  color: pHex,
                  width: Math.max(2.5, thick * 0.32),
                  alpha: frameAlpha * 0.9,
                });
              }
            }

            if (frame.flashTarget === 'target' && (frame.flashIntensity ?? 0) > 0) {
              tg.circle(cx, cy, item.maxRadius * 0.8 * Math.max(0.5, frame.scale)).fill({
                color: hexToNumber(frame.flashColor || '#FFFFFF'),
                alpha: clamp01((frame.flashIntensity ?? 0.65) * 0.75 * (1 - frameProgress * 0.5)),
              });
            }

            continue;
          }

          hidePixiTrailSprites(item);
          if (item.smearSprite) item.smearSprite.visible = false;
          if (item.smearSprite2) item.smearSprite2.visible = false;
          const anim = computeAnimatedTransform(
            preset.animationStyle,
            impactT,
            preset.direction,
            item.maxRadius
          );
          const cx = item.target.x + anim.offsetX;
          const cy = item.target.y + anim.offsetY;

          // Curved travel trajectory (legacy procedural arc when travelMs === 0)
          if (
            item.travelMs === 0 &&
            traj === 'impact_only' &&
            item.from &&
            isProjectileShape(preset.shape) &&
            impactT < 0.72
          ) {
            const dist = Math.hypot(
              item.target.x - item.from.x,
              item.target.y - item.from.y
            );
            if (dist > 22) {
              const p0 = item.from;
              const p2 = item.target;
              const p1 = computeArcControl(p0, p2);
              const segT = Math.min(1, impactT / 0.34);
              const trailFade = 1 - clamp01((impactT - 0.36) / 0.34);
              const steps = 18;

              const startPt = sampleQuadratic(p0, p1, p2, 0);
              tg.moveTo(startPt.x, startPt.y);
              for (let s = 1; s <= steps; s++) {
                const pt = sampleQuadratic(p0, p1, p2, (s / steps) * segT);
                tg.lineTo(pt.x, pt.y);
              }
              tg.stroke({
                color: item.primaryHex,
                width: preset.shape === 'comet_burst' ? 11 : 6,
                alpha: 0.42 * trailFade,
                cap: 'round',
              });

              tg.moveTo(startPt.x, startPt.y);
              for (let s = 1; s <= steps; s++) {
                const pt = sampleQuadratic(p0, p1, p2, (s / steps) * segT);
                tg.lineTo(pt.x, pt.y);
              }
              tg.stroke({
                color: item.coreHex,
                width: 2.5,
                alpha: 0.9 * trailFade,
                cap: 'round',
              });

              const head = sampleQuadratic(p0, p1, p2, segT);
              tg.circle(head.x, head.y, preset.shape === 'comet_burst' ? 13 : 8).fill({
                color: item.primaryHex,
                alpha: 0.4 * trailFade,
              });
              tg.circle(head.x, head.y, preset.shape === 'comet_burst' ? 7 : 4).fill({
                color: item.coreHex,
                alpha: 0.95 * trailFade,
              });
            }
          }

          // Dynamic Texture Sprite attachment (supports single sprite AND automatic sprite-sheet stepping)
          if (preset.spriteUrl) {
            const cols = Math.max(1, preset.spriteSheetCols ?? 1);
            const rows = Math.max(1, preset.spriteSheetRows ?? 1);
            const totalCells = cols * rows;
            const autoCell =
              totalCells > 1
                ? Math.min(totalCells - 1, Math.floor(clamp01(impactT) * totalCells))
                : 0;
            const sheetPad: SpriteSheetPadding = {
              top: preset.spriteSheetPadTop,
              bottom: preset.spriteSheetPadBottom,
              left: preset.spriteSheetPadLeft,
              right: preset.spriteSheetPadRight,
            };
            const desiredKey = `${preset.spriteUrl}#${cols}x${rows}:${sheetPad.top ?? 0},${sheetPad.right ?? 0},${sheetPad.bottom ?? 0},${sheetPad.left ?? 0}:${autoCell}`;
            const subTex = getCroppedPixiTexture(preset.spriteUrl, cols, rows, autoCell, sheetPad);

            if (subTex) {
              if (!item.sprite) {
                const sp = new Sprite(subTex);
                sp.anchor.set(0.5);
                sp.blendMode = 'add';
                sl.addChild(sp);
                item.sprite = sp;
                item.spriteFrameKey = desiredKey;
              } else if (item.spriteFrameKey !== desiredKey) {
                item.sprite.texture = subTex;
                item.spriteFrameKey = desiredKey;
              }
            } else if (!item.spriteChecked) {
              item.spriteChecked = true;
              void loadTextureCached(preset.spriteUrl);
            }
          }

          if (item.sprite) {
            item.sprite.visible = true;
            const texMax = Math.max(1, item.sprite.texture.width, item.sprite.texture.height);
            const desiredPx =
              158 * item.spriteBaseScale * anim.scale * (item.maxRadius / 78);
            const unitScale = desiredPx / texMax;
            const drawW = item.sprite.texture.width * unitScale;
            const drawH = item.sprite.texture.height * unitScale;
            const drawX =
              containerMode === 'fixed'
                ? clampSpriteCenter(cx, drawW, app.screen.width)
                : cx;
            const drawY =
              containerMode === 'fixed'
                ? clampSpriteCenter(cy, drawH, app.screen.height)
                : cy;
            item.sprite.position.set(drawX, drawY);
            item.sprite.scale.set(
              item.dirSign < 0 ? -unitScale : unitScale,
              unitScale
            );
            item.sprite.rotation = item.baseAngle + anim.rotationOffset;
            item.sprite.alpha = clamp01(anim.alpha * 0.96);
          }

          // Shape-specific WebGL Graphics geometry (skipped completely in Full Sprite mode)
          const r = Math.max(12, item.maxRadius * anim.scale);
          const thick = Math.max(4, item.thickness * Math.min(1.2, anim.scale + 0.25));

          if (preset.shape === 'sprite_only') {
            // Pure sprite mode: no procedural Pixi Graphics shape rendered.
          } else if (
            preset.shape === 'crescent_slash' ||
            preset.shape === 'cross_slash' ||
            preset.shape === 'triple_combo'
          ) {
            const drawBlade = (angleOff: number, flip: number) => {
              const sweepStart = item.baseAngle + angleOff - 1.2 * flip;
              const sweepEnd =
                sweepStart + 2.4 * flip * easeOutQuart(Math.min(1, impactT / 0.44));
              const bloomPts = buildCrescentPolygon(cx, cy, r * 1.05, sweepStart, sweepEnd, thick * 1.25, 22);
              tg.poly(bloomPts, true).fill({
                color: item.secondaryHex,
                alpha: anim.alpha * 0.28,
              });
              const outerPts = buildCrescentPolygon(cx, cy, r, sweepStart, sweepEnd, thick, 22);
              tg.poly(outerPts, true).fill({
                color: item.primaryHex,
                alpha: anim.alpha * 0.85,
              });
              const corePts = buildCrescentPolygon(
                cx,
                cy,
                r * 0.95,
                sweepStart + 0.14 * flip,
                sweepEnd,
                thick * 0.34,
                18
              );
              tg.poly(corePts, true).fill({
                color: item.coreHex,
                alpha: anim.alpha * 0.96,
              });
            };

            drawBlade(anim.rotationOffset, item.dirSign);
            if (preset.shape === 'cross_slash') {
              drawBlade(anim.rotationOffset + 1.45, -item.dirSign);
            }
          } else if (preset.shape === 'slash_wave') {
            const waveAng =
              item.dirSign < 0 ? Math.PI + anim.rotationOffset * 0.35 : anim.rotationOffset * 0.35;
            drawPixiSlashWave(
              tg,
              cx,
              cy,
              waveAng,
              r * 1.05,
              thick,
              item.primaryHex,
              item.secondaryHex,
              item.coreHex,
              anim.alpha
            );
            drawPixiCleaveSplitLine(
              tg,
              { x: cx, y: cy },
              waveAng,
              r,
              item.secondaryHex,
              item.coreHex,
              anim.alpha * 0.85
            );
          } else if (preset.shape === 'comet_burst') {
            const burstT = clamp01((impactT - (item.travelMs > 0 ? 0 : 0.18)) / (item.travelMs > 0 ? 1 : 0.82));
            if (burstT > 0) {
              const ir = item.maxRadius * (0.28 + 0.98 * easeOutCubic(burstT));
              tg.circle(cx, cy, ir * 0.72).fill({
                color: item.secondaryHex,
                alpha: (1 - burstT) * 0.42,
              });
              tg.circle(cx, cy, ir * 0.38).fill({
                color: item.coreHex,
                alpha: (1 - burstT) * 0.75,
              });
              tg.circle(cx, cy, ir).stroke({
                color: item.primaryHex,
                width: Math.max(2, 6 * (1 - burstT)),
                alpha: (1 - burstT) * 0.94,
              });
            }
          } else if (preset.shape === 'hex_shield') {
            const hexOuter = buildHexPolygon(cx, cy, r * 0.84, impactT * 0.9);
            tg.poly(hexOuter, true).fill({
              color: item.secondaryHex,
              alpha: anim.alpha * 0.24,
            });
            tg.poly(hexOuter, true).stroke({
              color: item.primaryHex,
              width: 3.5,
              alpha: anim.alpha * 0.95,
            });
            const hexInner = buildHexPolygon(cx, cy, r * 0.56, -impactT * 1.4);
            tg.poly(hexInner, true).stroke({
              color: item.coreHex,
              width: 2.0,
              alpha: anim.alpha * 0.85,
            });
          } else if (preset.shape === 'light_pillars') {
            const pillarW = Math.max(20, thick * 1.85);
            const pillarH = item.maxRadius * 1.95 * easeOutCubic(Math.min(1, impactT * 1.8));
            const fade = anim.alpha;
            tg.roundRect(cx - pillarW * 0.8, cy - pillarH * 0.72, pillarW * 1.6, pillarH, 10).fill({
              color: item.secondaryHex,
              alpha: fade * 0.28,
            });
            tg.roundRect(cx - pillarW * 0.42, cy - pillarH * 0.78, pillarW * 0.84, pillarH, 8).fill({
              color: item.primaryHex,
              alpha: fade * 0.68,
            });
            tg.roundRect(cx - pillarW * 0.16, cy - pillarH * 0.82, pillarW * 0.32, pillarH, 4).fill({
              color: item.coreHex,
              alpha: fade * 0.95,
            });
          } else if (preset.shape === 'shockwave_ring') {
            const ringR = item.maxRadius * (0.22 + 1.0 * easeOutCubic(impactT));
            tg.circle(cx, cy, ringR).stroke({
              color: item.primaryHex,
              width: Math.max(2.5, thick * 0.36 * (1 - impactT * 0.65)),
              alpha: anim.alpha * 0.92,
            });
            tg.circle(cx, cy, ringR * 0.72).stroke({
              color: item.secondaryHex,
              width: Math.max(2, thick * 0.52 * (1 - impactT * 0.7)),
              alpha: anim.alpha * 0.48,
            });
            tg.circle(cx, cy, ringR * 0.35).fill({
              color: item.coreHex,
              alpha: anim.alpha * 0.25,
            });
          } else if (preset.shape === 'void_vortex') {
            const arms = 3;
            for (let a = 0; a < arms; a++) {
              const pts = buildVortexSpiralPoints(
                cx,
                cy,
                r,
                (a * Math.PI * 2) / arms,
                impactT * Math.PI * 4.2 * item.dirSign,
                22
              );
              tg.moveTo(pts[0].x, pts[0].y);
              for (let i = 1; i < pts.length; i++) tg.lineTo(pts[i].x, pts[i].y);
              tg.stroke({
                color: a % 2 === 0 ? item.primaryHex : item.secondaryHex,
                width: Math.max(2.5, thick * 0.26 * (1 - impactT * 0.4)),
                alpha: anim.alpha * 0.9,
                cap: 'round',
              });
            }
            tg.circle(cx, cy, Math.max(5, r * 0.16)).fill({
              color: item.coreHex,
              alpha: anim.alpha * 0.94,
            });
          } else if (preset.shape === 'flame_eruption') {
            const outerFlame = buildFlamePolygon(cx, cy, r, impactT, 8);
            tg.poly(outerFlame, true).fill({
              color: item.secondaryHex,
              alpha: anim.alpha * 0.46,
            });
            const midFlame = buildFlamePolygon(cx, cy - r * 0.08, r * 0.74, impactT + 0.4, 7);
            tg.poly(midFlame, true).fill({
              color: item.primaryHex,
              alpha: anim.alpha * 0.84,
            });
            const coreFlame = buildFlamePolygon(cx, cy - r * 0.14, r * 0.42, impactT + 0.9, 6);
            tg.poly(coreFlame, true).fill({
              color: item.coreHex,
              alpha: anim.alpha * 0.96,
            });
          } else {
            drawPixiExtraShape(
              tg,
              preset.shape,
              cx,
              cy,
              r,
              thick,
              impactT,
              anim.alpha,
              item.dirSign,
              item.baseAngle + anim.rotationOffset,
              item.primaryHex,
              item.secondaryHex,
              item.coreHex
            );
          }

          if (preset.shockwave && preset.shape !== 'shockwave_ring' && impactT > 0.06 && impactT < 0.82) {
            const wt = clamp01((impactT - 0.06) / 0.76);
            tg.circle(cx, cy, item.maxRadius * (0.35 + 0.92 * easeOutCubic(wt))).stroke({
              color: item.coreHex,
              width: 2.6,
              alpha: (1 - wt) * 0.56,
            });
          }
        }
        effectsRef.current = nextEffects;

        const nextParticles: PixiParticle[] = [];
        for (const p of particlesRef.current) {
          const elapsed = now - p.startMs;
          if (elapsed < 0) {
            nextParticles.push(p);
            continue;
          }
          const ptT = elapsed / p.lifeMs;
          if (ptT >= 1) continue;
          nextParticles.push(p);

          p.x += p.vx;
          p.y += p.vy;
          if (p.mode === 'radial') {
            p.vx *= 0.93;
            p.vy *= 0.93;
          }

          const alpha = (1 - ptT) * 0.95;
          if (p.length > 1) {
            const angle = Math.atan2(p.vy, p.vx);
            pg.moveTo(p.x, p.y)
              .lineTo(p.x - Math.cos(angle) * p.length, p.y - Math.sin(angle) * p.length)
              .stroke({ color: p.colorHex, width: p.size, alpha, cap: 'round' });
            pg.circle(p.x, p.y, p.size * 0.75).fill({ color: p.coreHex, alpha });
          } else {
            pg.circle(p.x, p.y, p.size).fill({ color: p.colorHex, alpha });
          }
        }
        particlesRef.current = nextParticles;
      });

      readyRef.current = true;
      if (effectsRef.current.length > 0 || particlesRef.current.length > 0) {
        app.ticker.start();
      } else {
        app.ticker.stop();
      }
    };

    void initPixi();

    return () => {
      cancelled = true;
      readyRef.current = false;
      ro?.disconnect();
      for (const ef of effectsRef.current) {
        destroyPixiEffectSprites(ef);
      }
      effectsRef.current = [];
      particlesRef.current = [];
      if (initialized) {
        try {
          app.destroy(true, { children: true });
        } catch {
          // ignore cleanup failures
        }
      }
      appRef.current = null;
      trailGfxRef.current = null;
      particleGfxRef.current = null;
      spriteLayerRef.current = null;
    };
  }, [containerMode]);

  useEffect(() => {
    const now = performance.now();
    let added = false;

    for (const burst of bursts) {
      if (seenBurstsRef.current.has(burst.id)) continue;
      seenBurstsRef.current.add(burst.id);
      if (seenBurstsRef.current.size > 200) {
        const first = seenBurstsRef.current.values().next().value;
        if (first) seenBurstsRef.current.delete(first);
      }

      const { preset, from, targets } = burst;
      if (preset.spriteUrl) void loadTextureCached(preset.spriteUrl);
      if (preset.projectileSpriteUrl) void loadTextureCached(preset.projectileSpriteUrl);
      if (preset.frames) {
        for (const f of preset.frames) {
          if (f.spriteUrl) void loadTextureCached(f.spriteUrl);
        }
      }
      const pts = targets.length > 0 ? targets : [from];
      const useTimeline = Boolean(
        preset.useTimeline && preset.frames && preset.frames.length > 0
      );
      const travelMs = getPresetTravelMs(preset);
      const totalDuration = computePresetTotalDurationMs(preset);
      const beats = useTimeline ? 1 : Math.max(1, Math.min(3, preset.beats || 1));
      const initialSpriteUrl =
        (travelMs > 0 ? preset.projectileSpriteUrl : undefined) ||
        (useTimeline ? preset.frames?.[0]?.spriteUrl || preset.spriteUrl : preset.spriteUrl);
      const waitingForSprite = Boolean(
        initialSpriteUrl &&
          (useTimeline || preset.shape === 'sprite_only' || travelMs > 0) &&
          !textureCache.has(initialSpriteUrl) &&
          !textureFailed.has(initialSpriteUrl)
      );

      const primaryHex = hexToNumber(preset.primaryColor);
      const secondaryHex = hexToNumber(preset.secondaryColor);
      const coreHex = hexToNumber(preset.coreColor);

      pts.forEach((target, idx) => {
        const dirSign: 1 | -1 =
          preset.direction === 'left'
            ? -1
            : preset.direction === 'right'
              ? 1
              : target.x >= from.x
                ? 1
                : -1;

        for (let b = 0; b < beats; b++) {
          const beatDelay = idx * 45 + b * Math.min(180, totalDuration * 0.22);
          const beatScale = 1 + b * 0.14;
          effectsRef.current.push({
            key: `${burst.id}_${idx}_${b}`,
            preset,
            primaryHex,
            secondaryHex,
            coreHex,
            from: idx === 0 && b === 0 ? from : null,
            fromPoint: from,
            target,
            startMs: now + beatDelay,
            delayMs: beatDelay,
            queuedAt: now,
            waitingForSprite,
            initialSpriteUrl,
            travelMs,
            durationMs: totalDuration,
            maxRadius: preset.radius * beatScale,
            thickness: preset.thickness,
            dirSign: b % 2 === 1 && preset.direction === 'both' ? (-dirSign as 1 | -1) : dirSign,
            baseAngle: (b - (beats - 1) / 2) * 0.55,
            sparkCount: b === 0 ? preset.sparkCount : Math.round(preset.sparkCount * 0.55),
            sparksSpawned: false,
            spriteBaseScale: (preset.spriteScale ?? 1) * beatScale,
          });
          added = true;
        }
      });
    }

    if (added && readyRef.current && appRef.current) {
      appRef.current.ticker.start();
    }
  }, [bursts]);

  useEffect(() => {
    if (!clearKey) return;
    const sl = spriteLayerRef.current;
    for (const ef of effectsRef.current) {
      destroyPixiEffectSprites(ef, sl);
    }
    effectsRef.current = [];
    particlesRef.current = [];
    if (sl && sl.children.length > 0) {
      const leftover = sl.removeChildren();
      for (const c of leftover) {
        try {
          c.destroy();
        } catch {
          // ignore
        }
      }
    }
    trailGfxRef.current?.clear();
    particleGfxRef.current?.clear();
    if (readyRef.current && appRef.current) {
      try {
        appRef.current.renderer.render(appRef.current.stage);
        appRef.current.ticker.stop();
      } catch {
        // ignore
      }
    }
  }, [clearKey]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`${
        containerMode === 'absolute' ? 'absolute inset-0 w-full h-full' : 'fixed inset-0 w-screen h-screen'
      } pointer-events-none z-[45] ${className}`}
    />
  );
}
