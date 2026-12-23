import { useEffect, useRef } from 'react';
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
  resolveActiveTimelineFrame,
  resolveTimelinePathProgress,
  resolveTrajectoryStartPoint,
  sampleQuadratic,
  sampleTrajectoryState,
  sampleTrajectoryTrail,
  type VfxPoint,
} from './vfxMath';

interface UnifiedVfxCanvas2DProps {
  bursts: VfxBurstRequest[];
  quality: 'low' | 'medium';
  containerMode?: 'fixed' | 'absolute';
  className?: string;
  clearKey?: number;
}

interface Active2DEffect {
  key: string;
  preset: CustomVfxPreset;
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
  beatIdx: number;
  sparkCount: number;
  sparksSpawned: boolean;
  lastTriggeredFrameIdx?: number;
  lastTrailSparkMs?: number;
}

interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  length: number;
  color: string;
  coreColor: string;
  startMs: number;
  lifeMs: number;
  mode: 'radial' | 'rise' | 'inward';
  cx?: number;
  cy?: number;
}

const imageCache = new Map<string, HTMLImageElement>();
const imageFailed = new Set<string>();

function getOrLoadSpriteImage(url?: string): HTMLImageElement | null {
  if (!url || imageFailed.has(url)) return null;
  const existing = imageCache.get(url);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onerror = () => {
    imageFailed.add(url);
  };
  img.src = url;
  imageCache.set(url, img);
  return null;
}

function isSpriteReadyOrFailed(url?: string): boolean {
  if (!url || imageFailed.has(url)) return true;
  const existing = imageCache.get(url);
  return Boolean(existing && existing.complete && existing.naturalWidth > 0);
}

function clampSpriteCenter2D(pos: number, renderedSize: number, viewportSize: number): number {
  if (viewportSize <= 0) return pos;
  const margin = renderedSize * 0.46;
  if (margin * 2 >= viewportSize) return viewportSize * 0.5;
  return Math.max(margin, Math.min(viewportSize - margin, pos));
}

function drawCastFlare2D(
  ctx: CanvasRenderingContext2D,
  pt: VfxPoint,
  preset: CustomVfxPreset,
  radius: number,
  elapsedMs: number
): void {
  if (elapsedMs < 0 || elapsedMs > 180) return;
  const u = clamp01(elapsedMs / 180);
  const alpha = (1 - u) * 0.85;
  const r = Math.max(12, radius * (0.25 + 0.55 * easeOutCubic(u)));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.45;
  ctx.fillStyle = preset.primaryColor;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, r * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = preset.coreColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawMotionRibbon2D(
  ctx: CanvasRenderingContext2D,
  preset: CustomVfxPreset,
  fromPoint: VfxPoint,
  target: VfxPoint,
  u: number,
  widthPx: number
): void {
  const steps = 8;
  const startU = Math.max(0, u - 0.34);
  if (u - startU <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const su = startU + ((u - startU) * i) / steps;
    const sp = sampleTrajectoryState(preset.trajectory, fromPoint, target, su, {
      arcHeight: preset.arcHeight,
      direction: preset.direction,
      stretchOnMove: false,
    });
    if (i === 0) ctx.moveTo(sp.x, sp.y);
    else ctx.lineTo(sp.x, sp.y);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = preset.primaryColor;
  ctx.lineWidth = Math.max(4, widthPx * 0.45);
  ctx.globalAlpha = 0.42;
  ctx.stroke();
  ctx.strokeStyle = preset.coreColor;
  ctx.lineWidth = Math.max(2, widthPx * 0.16);
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  ctx.restore();
}

function drawEnergyProjectile2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  stretchX: number,
  stretchY: number,
  radius: number,
  preset: CustomVfxPreset,
  alpha = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.scale(stretchX, stretchY);
  ctx.globalCompositeOperation = 'lighter';
  const rx = Math.max(12, radius * 0.42);
  const ry = Math.max(6, radius * 0.18);
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = preset.secondaryColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.3, ry * 1.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = preset.primaryColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = preset.coreColor;
  ctx.beginPath();
  ctx.ellipse(rx * 0.18, 0, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSlashWave2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleRad: number,
  radius: number,
  thickness: number,
  preset: CustomVfxPreset,
  alpha = 1
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const outer = buildSlashWaveBladePoints(cx, cy, radius * 1.06, angleRad, thickness * 1.15, 16);
  ctx.globalAlpha = clamp01(alpha * 0.42);
  drawPolygon(ctx, outer, preset.secondaryColor);
  const mid = buildSlashWaveBladePoints(cx, cy, radius, angleRad, thickness * 0.72, 16);
  ctx.globalAlpha = clamp01(alpha * 0.88);
  drawPolygon(ctx, mid, preset.primaryColor);
  const core = buildSlashWaveBladePoints(cx, cy, radius * 0.94, angleRad, thickness * 0.34, 14);
  ctx.globalAlpha = clamp01(alpha * 0.98);
  drawPolygon(ctx, core, preset.coreColor);
  ctx.restore();
}

function drawCleaveSplitLine2D(
  ctx: CanvasRenderingContext2D,
  target: VfxPoint,
  angleRad: number,
  radius: number,
  preset: CustomVfxPreset,
  alpha: number
): void {
  if (alpha <= 0.02) return;
  const len = Math.max(46, radius * 1.35);
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.globalAlpha = clamp01(alpha * 0.48);
  ctx.strokeStyle = preset.secondaryColor;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(target.x - cos * len, target.y - sin * len);
  ctx.lineTo(target.x + cos * len, target.y + sin * len);
  ctx.stroke();

  ctx.globalAlpha = clamp01(alpha * 0.96);
  ctx.strokeStyle = preset.coreColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(target.x - cos * len, target.y - sin * len);
  ctx.lineTo(target.x + cos * len, target.y + sin * len);
  ctx.stroke();
  ctx.restore();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: VfxPoint[],
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth = 2
): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawExtraShape2D(
  ctx: CanvasRenderingContext2D,
  shape: VfxShape,
  cx: number,
  cy: number,
  r: number,
  thick: number,
  t: number,
  alpha: number,
  dirSign: 1 | -1,
  rotRad: number,
  pColor: string,
  sColor: string,
  cColor: string,
  quality: 'low' | 'medium'
): boolean {
  if (shape === 'claw_rend') {
    const baseAng = rotRad + (dirSign < 0 ? 0.58 : -0.58);
    const offsets = quality === 'low' ? [-1.0, 0, 1.0] : [-1.35, -0.45, 0.45, 1.35];
    const spacing = Math.max(10, thick * 0.85);
    for (let i = 0; i < offsets.length; i++) {
      const localT = clamp01((t - i * 0.05) / 0.46);
      if (localT <= 0.03) continue;
      const gashOff = offsets[i] * spacing;
      ctx.globalAlpha = alpha * 0.42;
      drawPolygon(ctx, buildClawGashPolygon(cx, cy, r * 1.04, baseAng, gashOff, localT, thick * 0.95, 10), sColor);
      ctx.globalAlpha = alpha * 0.9;
      drawPolygon(ctx, buildClawGashPolygon(cx, cy, r * 0.98, baseAng, gashOff, localT, thick * 0.56, 10), pColor);
      ctx.globalAlpha = alpha * 0.95;
      drawPolygon(ctx, buildClawGashPolygon(cx, cy, r * 0.92, baseAng, gashOff, localT, thick * 0.24, 8), cColor);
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
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(mainPts[0].x, mainPts[0].y);
      for (let i = 1; i < mainPts.length; i++) ctx.lineTo(mainPts[i].x, mainPts[i].y);
      ctx.strokeStyle = sColor;
      ctx.lineWidth = Math.max(8, thick * 0.65);
      ctx.globalAlpha = alpha * 0.42 * flicker;
      ctx.stroke();

      ctx.strokeStyle = pColor;
      ctx.lineWidth = Math.max(4, thick * 0.34);
      ctx.globalAlpha = alpha * 0.92 * flicker;
      ctx.stroke();

      ctx.strokeStyle = cColor;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = alpha * 0.98 * flicker;
      ctx.stroke();
    }
    if (quality === 'medium' && strikeU > 0.45) {
      const fork1 = buildZigzagBoltPoints({ x: cx - 4, y: cy - r * 1.15 }, { x: cx - r * 0.72, y: cy - r * 0.25 }, clamp01((t - 0.08) / 0.25), 4, 10);
      const fork2 = buildZigzagBoltPoints({ x: cx + 4, y: cy - r * 0.85 }, { x: cx + r * 0.78, y: cy - r * 0.1 }, clamp01((t - 0.1) / 0.25), 4, 10);
      for (const fPts of [fork1, fork2]) {
        if (fPts.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(fPts[0].x, fPts[0].y);
        for (let i = 1; i < fPts.length; i++) ctx.lineTo(fPts[i].x, fPts[i].y);
        ctx.strokeStyle = pColor;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = alpha * 0.78 * flicker;
        ctx.stroke();
      }
    }
    const ringT = clamp01((t - 0.12) / 0.65);
    if (ringT > 0) {
      ctx.strokeStyle = pColor;
      ctx.lineWidth = Math.max(2, 5 * (1 - ringT));
      ctx.globalAlpha = alpha * (1 - ringT) * 0.9;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.25 + 0.9 * easeOutCubic(ringT)), 0, Math.PI * 2);
      ctx.stroke();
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

    ctx.globalAlpha = alpha * 0.4;
    drawPolygon(ctx, buildThrustSpearPolygon(tipX, tipY, lanceLen, halfW * 1.45, thrustAng), sColor);
    ctx.globalAlpha = alpha * 0.9;
    drawPolygon(ctx, buildThrustSpearPolygon(tipX, tipY, lanceLen * 0.94, halfW, thrustAng), pColor);
    ctx.globalAlpha = alpha * 0.96;
    drawPolygon(ctx, buildThrustSpearPolygon(tipX, tipY, lanceLen * 0.85, halfW * 0.42, thrustAng), cColor);

    const rt = clamp01(t / 0.65);
    ctx.globalAlpha = alpha * (1 - rt) * 0.85;
    ctx.strokeStyle = cColor;
    ctx.lineWidth = Math.max(2, 4 * (1 - rt));
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.28 + 0.82 * easeOutCubic(rt)), 0, Math.PI * 2);
    ctx.stroke();
    return true;
  }

  if (shape === 'frost_shatter') {
    const burstU = easeOutCubic(clamp01(t / 0.65));
    const starPts = buildStarSigilPoints(cx, cy, r * (0.52 + 0.25 * (1 - t)), r * 0.2, 6, rotRad + t * 2.1);
    ctx.globalAlpha = alpha * 0.32;
    drawPolygon(ctx, starPts, sColor, cColor, 2);

    const shards = quality === 'low' ? 6 : 8;
    for (let i = 0; i < shards; i++) {
      const ang = rotRad + (i * Math.PI * 2) / shards;
      const innerD = r * (0.14 + 0.56 * burstU);
      const outerD = innerD + r * 0.46 * (1 - t * 0.35);
      ctx.globalAlpha = alpha * 0.85;
      drawPolygon(ctx, buildCrystalShardPolygon(cx, cy, ang, innerD, outerD, Math.max(4, thick * 0.34)), i % 2 === 0 ? pColor : sColor, cColor, 1.4);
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
      ctx.globalAlpha = alpha * 0.88;
      drawPolygon(ctx, buildFangToothPolygon(fx, cy - jawSep, Math.PI / 2, fLen, fHalf), pColor, cColor, 1.5);
      drawPolygon(ctx, buildFangToothPolygon(fx, cy + jawSep, -Math.PI / 2, fLen, fHalf), pColor, cColor, 1.5);
    }
    if (t >= 0.3) {
      const crunchT = clamp01((t - 0.3) / 0.65);
      ctx.globalAlpha = alpha * (1 - crunchT) * 0.9;
      ctx.strokeStyle = cColor;
      ctx.lineWidth = Math.max(2, 4.5 * (1 - crunchT));
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.24 + 0.78 * easeOutCubic(crunchT)), 0, Math.PI * 2);
      ctx.stroke();
    }
    return true;
  }

  if (shape === 'arcane_sigil') {
    const outerR = r * 0.92;
    const innerR = r * 0.62;
    const spin1 = rotRad + t * 2.2 * dirSign;
    const spin2 = rotRad - t * 2.8 * dirSign;
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = pColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = sColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();

    const tri1 = buildHexPolygon(cx, cy, outerR * 0.95, spin1).filter((_, i) => i % 2 === 0);
    const tri2 = buildHexPolygon(cx, cy, outerR * 0.95, spin1 + Math.PI / 3).filter((_, i) => i % 2 === 0);
    ctx.globalAlpha = alpha * 0.88;
    drawPolygon(ctx, tri1, undefined, pColor, 2.2);
    drawPolygon(ctx, tri2, undefined, cColor, 1.8);

    const star = buildStarSigilPoints(cx, cy, innerR * 0.85, innerR * 0.34, 6, spin2);
    ctx.globalAlpha = alpha * 0.25;
    drawPolygon(ctx, star, sColor);
    ctx.globalAlpha = alpha * 0.86;
    drawPolygon(ctx, star, undefined, cColor, 1.6);
    return true;
  }

  if (shape === 'earth_shatter') {
    const crackU = easeOutCubic(clamp01(t / 0.4));
    const cracks = quality === 'low' ? 5 : 7;
    for (let i = 0; i < cracks; i++) {
      const ang = rotRad + (i * Math.PI * 2) / cracks + Math.sin(i * 2.1) * 0.22;
      const pts = buildFissureCrackPoints(cx, cy, ang, r * 1.08, crackU, i + 1, 5);
      if (pts.length >= 2) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.strokeStyle = sColor;
        ctx.lineWidth = Math.max(4, thick * 0.4);
        ctx.globalAlpha = alpha * 0.52;
        ctx.stroke();

        ctx.strokeStyle = pColor;
        ctx.lineWidth = Math.max(2, thick * 0.18);
        ctx.globalAlpha = alpha * 0.94;
        ctx.stroke();
      }
      const flyU = easeOutCubic(t);
      const rockDist = r * (0.28 + 0.88 * flyU);
      const rx = cx + Math.cos(ang) * rockDist;
      const ry = cy + Math.sin(ang) * rockDist - Math.sin(flyU * Math.PI) * r * 0.38;
      ctx.globalAlpha = alpha * 0.9;
      drawPolygon(ctx, buildHexPolygon(rx, ry, Math.max(4, thick * 0.28) * (1 - t * 0.35), t * 6 + i), i % 2 === 0 ? pColor : cColor);
    }
    return true;
  }

  return false;
}

function isProjectileShape(shape: VfxShape): boolean {
  return (
    shape === 'crescent_slash' ||
    shape === 'cross_slash' ||
    shape === 'triple_combo' ||
    shape === 'comet_burst'
  );
}

export function UnifiedVfxCanvas2D({
  bursts,
  quality,
  containerMode = 'fixed',
  className = '',
  clearKey,
}: UnifiedVfxCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectsRef = useRef<Active2DEffect[]>([]);
  const particlesRef = useRef<Particle2D[]>([]);
  const seenBurstsRef = useRef<Set<string>>(new Set());
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

  const spawnParticles = (item: Active2DEffect, now: number) => {
    const scaleFactor = quality === 'low' ? 0.45 : 1.0;
    const count = Math.round(item.sparkCount * scaleFactor);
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
        const dist = item.maxRadius * (0.7 + Math.random() * 0.45);
        particlesRef.current.push({
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          vx: -Math.cos(angle) * 2.8,
          vy: -Math.sin(angle) * 2.8,
          size: 2.0 + Math.random() * 2.2,
          length: 10 + Math.random() * 8,
          color: preset.primaryColor,
          coreColor: preset.coreColor,
          startMs: now + Math.random() * 60,
          lifeMs: 320 + Math.random() * 220,
          mode: 'inward',
          cx: x,
          cy: y,
        });
      } else if (isRise) {
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * item.maxRadius * 0.9,
          y: y + item.maxRadius * 0.28 + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 0.65,
          vy: -(1.6 + Math.random() * 2.6),
          size: 2.1 + Math.random() * 2.4,
          length: 0,
          color: i % 3 === 0 ? preset.secondaryColor : preset.primaryColor,
          coreColor: preset.coreColor,
          startMs: now + Math.random() * 90,
          lifeMs: 420 + Math.random() * 260,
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
        const speed = (isSlash ? 3.5 : 2.5) + Math.random() * (item.maxRadius / 15);
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 1.8 + Math.random() * 2.0,
          length: isSlash ? 13 + Math.random() * 14 : 6 + Math.random() * 8,
          color: i % 3 === 0 ? preset.secondaryColor : preset.primaryColor,
          coreColor: preset.coreColor,
          startMs: now,
          lifeMs: 280 + Math.random() * 210,
          mode: 'radial',
        });
      }
    }
  };

  const ensureLoop = () => {
    if (rafRef.current !== null) return;

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const { width, height, dpr } = sizeRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const nextEffects: Active2DEffect[] = [];

      for (const item of effectsRef.current) {
        if (item.waitingForSprite) {
          const waitUrl = item.initialSpriteUrl;
          const spriteReady =
            !waitUrl ||
            isSpriteReadyOrFailed(waitUrl) ||
            now - item.queuedAt >= 1500;
          if (!spriteReady) {
            getOrLoadSpriteImage(waitUrl);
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
        if (t >= 1) continue;
        nextEffects.push(item);

        const { preset } = item;
        const traj = preset.trajectory ?? 'impact_only';

        if (traj !== 'impact_only' && preset.castFlash !== false && elapsed < 180) {
          const startPt = resolveTrajectoryStartPoint(
            traj,
            item.fromPoint,
            item.target,
            preset.arcHeight,
            preset.direction
          );
          drawCastFlare2D(ctx, startPt, preset, item.maxRadius, elapsed);
        }

        // Beam mode renders continuous energy stream from caster to target alongside impact
        if (traj === 'beam' && t < 0.82) {
          const beamPulse = Math.sin(clamp01(t / 0.82) * Math.PI);
          const dx = item.target.x - item.fromPoint.x;
          const dy = item.target.y - item.fromPoint.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 16) {
            const ang = Math.atan2(dy, dx);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            ctx.globalAlpha = beamPulse * 0.42;
            ctx.strokeStyle = preset.secondaryColor;
            ctx.lineWidth = Math.max(12, item.thickness * 1.15);
            ctx.beginPath();
            ctx.moveTo(item.fromPoint.x, item.fromPoint.y);
            ctx.lineTo(item.target.x, item.target.y);
            ctx.stroke();
            ctx.globalAlpha = beamPulse * 0.86;
            ctx.strokeStyle = preset.primaryColor;
            ctx.lineWidth = Math.max(6, item.thickness * 0.55);
            ctx.stroke();
            ctx.globalAlpha = beamPulse * 0.98;
            ctx.strokeStyle = preset.coreColor;
            ctx.lineWidth = Math.max(2.5, item.thickness * 0.24);
            ctx.stroke();

            const beamSpriteUrl = preset.projectileSpriteUrl;
            const beamImg = beamSpriteUrl ? getOrLoadSpriteImage(beamSpriteUrl) : null;
            if (beamImg) {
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
              const bCrop = computeSpriteSheetCrop(
                beamImg.naturalWidth,
                beamImg.naturalHeight,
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
              ctx.translate((item.fromPoint.x + item.target.x) / 2, (item.fromPoint.y + item.target.y) / 2);
              ctx.rotate(ang + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180);
              ctx.globalAlpha = beamPulse * 0.92;
              const beamH = Math.max(28, item.thickness * 2.2 * (preset.projectileScale ?? 1));
              ctx.drawImage(beamImg, bCrop.sx, bCrop.sy, bCrop.sw, bCrop.sh, -dist / 2, -beamH / 2, dist, beamH);
            }
            ctx.restore();
          }
        }

        // Phase 2: Projectile flight (From -> Target) before impact begins
        if (item.travelMs > 0 && elapsed < item.travelMs) {
          const travelU = clamp01(elapsed / item.travelMs);
          const trajOpts = {
            arcHeight: preset.arcHeight,
            direction: preset.direction,
            stretchOnMove: preset.stretchOnMove,
          };
          const proj = sampleTrajectoryState(traj, item.fromPoint, item.target, travelU, trajOpts);
          const rawTrail = preset.trailCount ?? 3;
          const capTrail = quality === 'low' ? Math.min(2, rawTrail) : rawTrail;
          const ghosts = sampleTrajectoryTrail(
            traj,
            item.fromPoint,
            item.target,
            travelU,
            capTrail,
            trajOpts
          );

          const projUrl = preset.projectileSpriteUrl || preset.spriteUrl;
          const projImg = projUrl ? getOrLoadSpriteImage(projUrl) : null;
          const suppressProceduralFlight = Boolean(preset.projectilePureSprite && projImg);

          if (!suppressProceduralFlight) {
            if (traj === 'zigzag_bolt') {
              const boltPts = buildZigzagBoltPoints(
                proj.startPt,
                { x: proj.x, y: proj.y },
                1,
                quality === 'low' ? 5 : 8,
                Math.max(16, Math.abs(preset.arcHeight ?? 34) * 0.6)
              );
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(boltPts[0].x, boltPts[0].y);
              for (let bi = 1; bi < boltPts.length; bi++) ctx.lineTo(boltPts[bi].x, boltPts[bi].y);
              ctx.strokeStyle = preset.secondaryColor;
              ctx.lineWidth = Math.max(7, item.thickness * 0.55);
              ctx.globalAlpha = 0.45;
              ctx.stroke();
              ctx.strokeStyle = preset.primaryColor;
              ctx.lineWidth = Math.max(4, item.thickness * 0.28);
              ctx.globalAlpha = 0.9;
              ctx.stroke();
              ctx.strokeStyle = preset.coreColor;
              ctx.lineWidth = 2;
              ctx.globalAlpha = 0.98;
              ctx.stroke();
              ctx.restore();
            } else if (traj === 'ground_eruption') {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              const spikeH = item.maxRadius * (0.45 + 0.55 * travelU);
              const spikeW = Math.max(12, item.thickness * 0.85);
              ctx.globalAlpha = 0.65;
              ctx.fillStyle = preset.secondaryColor;
              ctx.beginPath();
              ctx.moveTo(proj.x - spikeW, proj.y + 8);
              ctx.lineTo(proj.x, proj.y - spikeH * 0.8);
              ctx.lineTo(proj.x + spikeW, proj.y + 8);
              ctx.closePath();
              ctx.fill();
              ctx.globalAlpha = 0.9;
              ctx.strokeStyle = preset.primaryColor;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.ellipse(proj.x, proj.y + 6, spikeW * 1.4, spikeW * 0.42, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            } else {
              drawMotionRibbon2D(ctx, preset, item.fromPoint, item.target, travelU, item.thickness);
            }

            if (traj === 'slash_wave' && travelU >= 0.45) {
              const scarAlpha = 1 - clamp01((travelU - 0.72) / 0.28);
              drawCleaveSplitLine2D(ctx, item.target, proj.angleRad, item.maxRadius, preset, scarAlpha);
            }
          }

          if (
            !suppressProceduralFlight &&
            (!item.lastTrailSparkMs || now - item.lastTrailSparkMs >= (quality === 'low' ? 75 : 42)) &&
            (quality === 'medium' || preset.sparkCount > 0)
          ) {
            item.lastTrailSparkMs = now;
            const sparkAmt = quality === 'low' ? 1 : 2;
            for (let sk = 0; sk < sparkAmt; sk++) {
              const perpA = proj.angleRad + (sk % 2 === 0 ? Math.PI / 2 : -Math.PI / 2);
              const svx =
                traj === 'slash_wave'
                  ? Math.cos(perpA) * (1.8 + Math.random() * 2.0)
                  : -Math.cos(proj.angleRad) * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.9;
              const svy =
                traj === 'slash_wave'
                  ? Math.sin(perpA) * (1.8 + Math.random() * 2.0)
                  : -Math.sin(proj.angleRad) * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.9;
              particlesRef.current.push({
                x: proj.x + (Math.random() - 0.5) * 10,
                y: proj.y + (Math.random() - 0.5) * 10,
                vx: svx,
                vy: svy,
                size: 1.8 + Math.random() * 1.8,
                length: traj === 'slash_wave' ? 12 + Math.random() * 8 : 7 + Math.random() * 6,
                color: sk % 2 === 0 ? preset.primaryColor : preset.secondaryColor,
                coreColor: preset.coreColor,
                startMs: now,
                lifeMs: 210 + Math.random() * 150,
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

          if (projImg) {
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
            const crop = computeSpriteSheetCrop(
              projImg.naturalWidth,
              projImg.naturalHeight,
              cols,
              rows,
              cellIdx,
              usesDedicatedSprite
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
                  }
            );
            const baseScale = preset.projectileScale ?? preset.spriteScale ?? 1;
            const drawSize = 112 * baseScale * (item.maxRadius / 78);
            const maxCellDim = Math.max(1, crop.sw, crop.sh);
            const drawW = drawSize * (crop.sw / maxCellDim);
            const drawH = drawSize * (crop.sh / maxCellDim);

            const drawProjSpriteAt = (
              px: number,
              py: number,
              rot: number,
              sxScale: number,
              syScale: number,
              alpha: number,
              gScale = 1
            ) => {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = clamp01(alpha);
              ctx.translate(px, py);
              ctx.rotate(rot);
              ctx.scale(sxScale * gScale, syScale * gScale);
              ctx.drawImage(projImg, crop.sx, crop.sy, crop.sw, crop.sh, -drawW / 2, -drawH / 2, drawW, drawH);
              ctx.restore();
            };

            for (const g of ghosts) {
              const gRot =
                (preset.autoRotateToPath !== false ? g.angleRad : item.baseAngle) +
                angleOffsetRad +
                spinRad * 0.85;
              drawProjSpriteAt(g.x, g.y, gRot, g.stretchX, g.stretchY, g.alpha, g.scale);
            }
            const mainRot =
              (preset.autoRotateToPath !== false ? proj.angleRad : item.baseAngle) +
              angleOffsetRad +
              spinRad;
            drawProjSpriteAt(
              proj.x,
              proj.y,
              mainRot,
              proj.stretchX * waveGrow,
              proj.stretchY * waveGrow,
              waveAlpha,
              1
            );
            if (traj === 'slash_wave' && !suppressProceduralFlight) {
              drawSlashWave2D(
                ctx,
                proj.x,
                proj.y,
                proj.angleRad,
                item.maxRadius * 0.78 * waveGrow,
                item.thickness * 0.85,
                preset,
                waveAlpha * 0.52
              );
            }
          } else if (traj === 'slash_wave') {
            for (const g of ghosts) {
              drawSlashWave2D(
                ctx,
                g.x,
                g.y,
                g.angleRad,
                item.maxRadius * 0.82 * waveGrow * g.scale,
                item.thickness * 0.88,
                preset,
                g.alpha
              );
            }
            drawSlashWave2D(
              ctx,
              proj.x,
              proj.y,
              proj.angleRad,
              item.maxRadius * 0.92 * waveGrow,
              item.thickness,
              preset,
              waveAlpha
            );
          } else {
            for (const g of ghosts) {
              drawEnergyProjectile2D(
                ctx,
                g.x,
                g.y,
                g.angleRad,
                g.stretchX * g.scale,
                g.stretchY * g.scale,
                item.maxRadius * 0.85,
                preset,
                g.alpha
              );
            }
            drawEnergyProjectile2D(
              ctx,
              proj.x,
              proj.y,
              proj.angleRad,
              proj.stretchX,
              proj.stretchY,
              item.maxRadius,
              preset,
              0.98
            );
          }

          continue;
        }

        // Phase 3: Impact (on Target, or Timeline anchor)
        const impactElapsed = elapsed - item.travelMs;
        const impactDurationMs = Math.max(1, item.durationMs - item.travelMs);
        const impactT = clamp01(impactElapsed / impactDurationMs);
        const timelineSample = resolveActiveTimelineFrame(preset, impactElapsed);

        if (preset.useTimeline && preset.frames && preset.frames.length > 0) {
          if (!timelineSample) continue;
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
              pathRotRad = sample.angleRad + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180;
            }
            pathStretchX = sample.stretchX;
            pathStretchY = sample.stretchY;
            const trailAmt = quality === 'low' ? Math.min(2, preset.trailCount ?? 3) : (preset.trailCount ?? 3);
            pathGhosts = sampleTrajectoryTrail(
              activePathTraj,
              item.fromPoint,
              item.target,
              pathU,
              trailAmt,
              pathOpts
            );
            if (!preset.projectilePureSprite && preset.shape !== 'sprite_only') {
              drawMotionRibbon2D(
                ctx,
                { ...preset, trajectory: activePathTraj },
                item.fromPoint,
                item.target,
                pathU,
                item.thickness
              );
            }
          }

          const cx = baseAnchor.x + frame.offsetX + shakeX;
          const cy = baseAnchor.y + frame.offsetY + shakeY;
          const frameAlpha = clamp01(frame.opacity);

          ctx.save();
          ctx.globalCompositeOperation =
            frame.blendMode === 'normal' ? 'source-over' : 'lighter';

          if (frame.flashTarget === 'screen' && (frame.flashIntensity ?? 0) > 0) {
            ctx.save();
            ctx.globalAlpha = clamp01((frame.flashIntensity ?? 0.5) * 0.42 * (1 - frameProgress * 0.6));
            ctx.fillStyle = frame.flashColor || '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
          }

          const activeSpriteUrl = frame.spriteUrl || preset.spriteUrl;
          const spriteImg = activeSpriteUrl
            ? getOrLoadSpriteImage(activeSpriteUrl)
            : null;
          if (spriteImg) {
            const crop = computeSpriteSheetCrop(
              spriteImg.naturalWidth,
              spriteImg.naturalHeight,
              preset.spriteSheetCols ?? 1,
              preset.spriteSheetRows ?? 1,
              frame.cellIndex ?? 0,
              {
                top: preset.spriteSheetPadTop,
                bottom: preset.spriteSheetPadBottom,
                left: preset.spriteSheetPadLeft,
                right: preset.spriteSheetPadRight,
              }
            );
            const drawSize =
              152 * (preset.spriteScale ?? 1) * frame.scale * (item.maxRadius / 78);
            const maxCellDim = Math.max(1, crop.sw, crop.sh);
            const drawW = drawSize * (crop.sw / maxCellDim);
            const drawH = drawSize * (crop.sh / maxCellDim);
            const frameRotRad = (frame.rotationDeg * Math.PI) / 180 + pathRotRad;
            const clampToView = containerMode === 'fixed' && frame.anchor !== 'path';

            if (preset.frameSmear && frameProgress < 0.75) {
              const smearFade = 1 - frameProgress / 0.75;
              const smearGhosts: Array<{ gf: VfxTimelineFrame; weight: number; scaleMult: number }> = [];
              if (prevFrame2) smearGhosts.push({ gf: prevFrame2, weight: 0.24, scaleMult: 0.9 });
              if (prevFrame) smearGhosts.push({ gf: prevFrame, weight: 0.48, scaleMult: 0.96 });

              for (const { gf, weight, scaleMult } of smearGhosts) {
                const smearAlpha = clamp01(gf.opacity * weight * smearFade);
                const prevSpriteUrl = gf.spriteUrl || preset.spriteUrl;
                const prevImg = prevSpriteUrl ? getOrLoadSpriteImage(prevSpriteUrl) : null;
                if (!prevImg || smearAlpha <= 0.02) continue;

                const prevCrop = computeSpriteSheetCrop(
                  prevImg.naturalWidth,
                  prevImg.naturalHeight,
                  preset.spriteSheetCols ?? 1,
                  preset.spriteSheetRows ?? 1,
                  gf.cellIndex ?? 0,
                  {
                    top: preset.spriteSheetPadTop,
                    bottom: preset.spriteSheetPadBottom,
                    left: preset.spriteSheetPadLeft,
                    right: preset.spriteSheetPadRight,
                  }
                );
                const prevDrawSize =
                  152 *
                  (preset.spriteScale ?? 1) *
                  gf.scale *
                  scaleMult *
                  (item.maxRadius / 78);
                const prevMaxDim = Math.max(1, prevCrop.sw, prevCrop.sh);
                const prevDrawW = prevDrawSize * (prevCrop.sw / prevMaxDim);
                const prevDrawH = prevDrawSize * (prevCrop.sh / prevMaxDim);
                const prevCx = baseAnchor.x + gf.offsetX + shakeX;
                const prevCy = baseAnchor.y + gf.offsetY + shakeY;
                const prevDrawX = clampToView ? clampSpriteCenter2D(prevCx, prevDrawW, width) : prevCx;
                const prevDrawY = clampToView ? clampSpriteCenter2D(prevCy, prevDrawH, height) : prevCy;
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.translate(prevDrawX, prevDrawY);
                ctx.rotate((gf.rotationDeg * Math.PI) / 180 + pathRotRad);
                if (gf.flipX) ctx.scale(-1, 1);
                ctx.scale(pathStretchX, pathStretchY);
                ctx.globalAlpha = smearAlpha;
                ctx.drawImage(
                  prevImg,
                  prevCrop.sx,
                  prevCrop.sy,
                  prevCrop.sw,
                  prevCrop.sh,
                  -prevDrawW / 2,
                  -prevDrawH / 2,
                  prevDrawW,
                  prevDrawH
                );
                ctx.restore();
              }
            }

            for (const g of pathGhosts) {
              ctx.save();
              ctx.translate(g.x + frame.offsetX, g.y + frame.offsetY);
              ctx.rotate((frame.rotationDeg * Math.PI) / 180 + (preset.autoRotateToPath !== false ? g.angleRad + ((preset.spriteAngleOffsetDeg ?? 0) * Math.PI) / 180 : 0));
              if (frame.flipX) ctx.scale(-1, 1);
              ctx.scale(g.stretchX * g.scale, g.stretchY * g.scale);
              ctx.globalAlpha = frameAlpha * g.alpha;
              ctx.drawImage(spriteImg, crop.sx, crop.sy, crop.sw, crop.sh, -drawW / 2, -drawH / 2, drawW, drawH);
              ctx.restore();
            }

            const drawX = clampToView ? clampSpriteCenter2D(cx, drawW, width) : cx;
            const drawY = clampToView ? clampSpriteCenter2D(cy, drawH, height) : cy;
            const groundSquashY =
              preset.groundPerspective ||
              (preset.shape === 'arcane_sigil' && preset.groundPerspective !== false)
                ? 0.44
                : 1;
            ctx.save();
            ctx.translate(drawX, drawY);
            if (groundSquashY !== 1) ctx.scale(1, groundSquashY);
            ctx.rotate(frameRotRad);
            if (frame.flipX) ctx.scale(-1, 1);
            ctx.scale(pathStretchX, pathStretchY);
            ctx.globalAlpha = frameAlpha;
            ctx.drawImage(
              spriteImg,
              crop.sx,
              crop.sy,
              crop.sw,
              crop.sh,
              -drawW / 2,
              -drawH / 2,
              drawW,
              drawH
            );
            ctx.restore();
          }

          const shouldDrawShape =
            preset.shape !== 'sprite_only' &&
            (frame.showShape === true ||
              (!activeSpriteUrl && frame.showShape !== false));

          if (shouldDrawShape) {
            const r = Math.max(12, item.maxRadius * frame.scale);
            const thick = Math.max(4, item.thickness * Math.min(1.3, frame.scale + 0.2));
            const rotRad = (frame.rotationDeg * Math.PI) / 180;
            const pColor = frame.tintColor || preset.primaryColor;
            const sColor = frame.tintColor || preset.secondaryColor;
            const cColor = preset.coreColor;

            if (
              preset.shape === 'crescent_slash' ||
              preset.shape === 'cross_slash' ||
              preset.shape === 'triple_combo'
            ) {
              const flip = frame.flipX ? -1 : 1;
              const pts = buildCrescentPolygon(
                cx,
                cy,
                r,
                rotRad - 1.2 * flip,
                rotRad + 1.2 * flip,
                thick,
                quality === 'low' ? 12 : 18
              );
              ctx.globalAlpha = frameAlpha * 0.45;
              drawPolygon(ctx, pts, sColor);
              ctx.globalAlpha = frameAlpha * 0.9;
              drawPolygon(
                ctx,
                buildCrescentPolygon(cx, cy, r * 0.95, rotRad - 1.05 * flip, rotRad + 1.05 * flip, thick * 0.52, 14),
                pColor
              );
              if (preset.shape === 'cross_slash') {
                const pts2 = buildCrescentPolygon(
                  cx,
                  cy,
                  r,
                  rotRad + 0.35,
                  rotRad + 2.7,
                  thick * 0.85,
                  14
                );
                ctx.globalAlpha = frameAlpha * 0.82;
                drawPolygon(ctx, pts2, cColor);
              }
            } else if (preset.shape === 'slash_wave') {
              drawSlashWave2D(ctx, cx, cy, rotRad, r, thick, preset, frameAlpha);
              drawCleaveSplitLine2D(ctx, { x: cx, y: cy }, rotRad + 0.25, r, preset, frameAlpha * 0.8);
            } else if (preset.shape === 'hex_shield') {
              const hex = buildHexPolygon(cx, cy, r * 0.82, rotRad);
              ctx.globalAlpha = frameAlpha * 0.25;
              drawPolygon(ctx, hex, sColor);
              ctx.globalAlpha = frameAlpha * 0.92;
              drawPolygon(ctx, hex, undefined, pColor, 3);
            } else if (preset.shape === 'flame_eruption') {
              ctx.globalAlpha = frameAlpha * 0.65;
              drawPolygon(ctx, buildFlamePolygon(cx, cy, r, totalProgress, 6), sColor);
              ctx.globalAlpha = frameAlpha * 0.9;
              drawPolygon(ctx, buildFlamePolygon(cx, cy, r * 0.68, totalProgress + 0.5, 5), pColor);
            } else if (preset.shape === 'void_vortex') {
              for (let a = 0; a < 3; a++) {
                const pts = buildVortexSpiralPoints(cx, cy, r, (a * Math.PI * 2) / 3, rotRad, 14);
                ctx.beginPath();
                ctx.moveTo(pts[0].x, pts[0].y);
                for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
                ctx.strokeStyle = a % 2 === 0 ? pColor : sColor;
                ctx.lineWidth = Math.max(2, thick * 0.22);
                ctx.globalAlpha = frameAlpha * 0.88;
                ctx.stroke();
              }
            } else if (preset.shape === 'light_pillars') {
              const pw = Math.max(16, thick * 1.5);
              const ph = r * 1.8;
              ctx.globalAlpha = frameAlpha * 0.45;
              ctx.fillStyle = sColor;
              ctx.fillRect(cx - pw * 0.6, cy - ph * 0.72, pw * 1.2, ph);
              ctx.globalAlpha = frameAlpha * 0.9;
              ctx.fillStyle = pColor;
              ctx.fillRect(cx - pw * 0.25, cy - ph * 0.78, pw * 0.5, ph);
            } else if (
              !drawExtraShape2D(
                ctx,
                preset.shape,
                cx,
                cy,
                r,
                thick,
                totalProgress,
                frameAlpha,
                item.dirSign,
                rotRad,
                pColor,
                sColor,
                cColor,
                quality
              )
            ) {
              ctx.globalAlpha = frameAlpha * 0.88;
              ctx.strokeStyle = pColor;
              ctx.lineWidth = Math.max(2.5, thick * 0.32);
              ctx.beginPath();
              ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          if (frame.flashTarget === 'target' && (frame.flashIntensity ?? 0) > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = clamp01((frame.flashIntensity ?? 0.65) * 0.75 * (1 - frameProgress * 0.5));
            ctx.fillStyle = frame.flashColor || '#FFFFFF';
            ctx.beginPath();
            ctx.arc(cx, cy, item.maxRadius * 0.78 * Math.max(0.5, frame.scale), 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          continue;
        }

        const anim = computeAnimatedTransform(
          preset.animationStyle,
          impactT,
          preset.direction,
          item.maxRadius
        );
        const cx = item.target.x + anim.offsetX;
        const cy = item.target.y + anim.offsetY;

        if (!item.sparksSpawned && impactT >= (item.travelMs > 0 ? 0.02 : 0.14)) {
          item.sparksSpawned = true;
          spawnParticles(item, now);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Optional curved travel trajectory from actor to target (legacy procedural arc when travelMs === 0)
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
            const steps = quality === 'low' ? 10 : 16;

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            for (let s = 1; s <= steps; s++) {
              const pt = sampleQuadratic(p0, p1, p2, (s / steps) * segT);
              ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle = preset.primaryColor;
            ctx.lineWidth = preset.shape === 'comet_burst' ? 7 : 4;
            ctx.lineCap = 'round';
            ctx.globalAlpha = 0.52 * trailFade;
            ctx.stroke();

            ctx.strokeStyle = preset.coreColor;
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.85 * trailFade;
            ctx.stroke();

            if (segT < 1 || preset.shape === 'comet_burst') {
              const head = sampleQuadratic(p0, p1, p2, segT);
              ctx.globalAlpha = 0.9 * trailFade;
              ctx.fillStyle = preset.coreColor;
              ctx.beginPath();
              ctx.arc(head.x, head.y, preset.shape === 'comet_burst' ? 8 : 5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Draw Sprite Texture (supports single sprite AND automatic sprite-sheet stepping)
        const spriteImg = preset.spriteUrl
          ? getOrLoadSpriteImage(preset.spriteUrl)
          : null;
        if (spriteImg) {
          const cols = Math.max(1, preset.spriteSheetCols ?? 1);
          const rows = Math.max(1, preset.spriteSheetRows ?? 1);
          const totalCells = cols * rows;
          const autoCell =
            totalCells > 1
              ? Math.min(totalCells - 1, Math.floor(clamp01(impactT) * totalCells))
              : 0;
          const crop = computeSpriteSheetCrop(
            spriteImg.naturalWidth,
            spriteImg.naturalHeight,
            cols,
            rows,
            autoCell,
            {
              top: preset.spriteSheetPadTop,
              bottom: preset.spriteSheetPadBottom,
              left: preset.spriteSheetPadLeft,
              right: preset.spriteSheetPadRight,
            }
          );
          const spriteScale =
            (preset.spriteScale ?? 1) * anim.scale * (item.maxRadius / 78);
          const drawSize = 152 * spriteScale;
          const maxCellDim = Math.max(1, crop.sw, crop.sh);
          const drawW = drawSize * (crop.sw / maxCellDim);
          const drawH = drawSize * (crop.sh / maxCellDim);
          const drawX =
            containerMode === 'fixed'
              ? clampSpriteCenter2D(cx, drawW, width)
              : cx;
          const drawY =
            containerMode === 'fixed'
              ? clampSpriteCenter2D(cy, drawH, height)
              : cy;
          ctx.save();
          ctx.translate(drawX, drawY);
          ctx.rotate(item.baseAngle + anim.rotationOffset);
          if (item.dirSign < 0) ctx.scale(-1, 1);
          ctx.globalAlpha = clamp01(anim.alpha * 0.96);
          ctx.drawImage(
            spriteImg,
            crop.sx,
            crop.sy,
            crop.sw,
            crop.sh,
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH
          );
          ctx.restore();
        }

        // Shape-specific procedural rendering (skipped completely in Full Sprite mode)
        const r = Math.max(12, item.maxRadius * anim.scale);
        const thick = Math.max(4, item.thickness * Math.min(1.2, anim.scale + 0.25));

        if (preset.shape === 'sprite_only') {
          // Pure sprite mode: no procedural 2D shape rendered.
        } else if (
          preset.shape === 'crescent_slash' ||
          preset.shape === 'cross_slash' ||
          preset.shape === 'triple_combo'
        ) {
          const drawBlade = (angleOff: number, flip = 1) => {
            const sweepStart = item.baseAngle + angleOff - 1.18 * flip;
            const sweepEnd =
              sweepStart + 2.38 * flip * easeOutQuart(Math.min(1, impactT / 0.45));
            const outerPts = buildCrescentPolygon(cx, cy, r, sweepStart, sweepEnd, thick, quality === 'low' ? 12 : 18);
            ctx.globalAlpha = anim.alpha * 0.42;
            drawPolygon(ctx, outerPts, preset.secondaryColor);
            ctx.globalAlpha = anim.alpha * 0.85;
            const midPts = buildCrescentPolygon(
              cx,
              cy,
              r * 0.97,
              sweepStart,
              sweepEnd,
              thick * 0.68,
              quality === 'low' ? 12 : 18
            );
            drawPolygon(ctx, midPts, preset.primaryColor);
            ctx.globalAlpha = anim.alpha * 0.95;
            const corePts = buildCrescentPolygon(
              cx,
              cy,
              r * 0.94,
              sweepStart + 0.14 * flip,
              sweepEnd,
              thick * 0.3,
              quality === 'low' ? 10 : 14
            );
            drawPolygon(ctx, corePts, preset.coreColor);
          };

          drawBlade(anim.rotationOffset, item.dirSign);
          if (preset.shape === 'cross_slash') {
            drawBlade(anim.rotationOffset + 1.45, -item.dirSign as 1 | -1);
          }
        } else if (preset.shape === 'slash_wave') {
          const waveAng =
            item.dirSign < 0 ? Math.PI + anim.rotationOffset * 0.35 : anim.rotationOffset * 0.35;
          drawSlashWave2D(ctx, cx, cy, waveAng, r * 1.05, thick, preset, anim.alpha);
          drawCleaveSplitLine2D(ctx, { x: cx, y: cy }, waveAng, r, preset, anim.alpha * 0.85);
        } else if (preset.shape === 'comet_burst') {
          const burstT = clamp01((impactT - (item.travelMs > 0 ? 0 : 0.18)) / (item.travelMs > 0 ? 1 : 0.82));
          if (burstT > 0) {
            const ir = item.maxRadius * (0.3 + 0.95 * easeOutCubic(burstT));
            ctx.globalAlpha = (1 - burstT) * 0.78;
            ctx.fillStyle = preset.secondaryColor;
            ctx.beginPath();
            ctx.arc(cx, cy, ir * 0.65, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = (1 - burstT) * 0.92;
            ctx.strokeStyle = preset.primaryColor;
            ctx.lineWidth = Math.max(2, 6 * (1 - burstT));
            ctx.beginPath();
            ctx.arc(cx, cy, ir, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (preset.shape === 'hex_shield') {
          const hexOuter = buildHexPolygon(cx, cy, r * 0.82, impactT * 0.9);
          ctx.globalAlpha = anim.alpha * 0.24;
          drawPolygon(ctx, hexOuter, preset.secondaryColor);
          ctx.globalAlpha = anim.alpha * 0.92;
          drawPolygon(ctx, hexOuter, undefined, preset.primaryColor, 3.2);

          if (quality === 'medium') {
            const hexInner = buildHexPolygon(cx, cy, r * 0.56, -impactT * 1.4);
            ctx.globalAlpha = anim.alpha * 0.75;
            drawPolygon(ctx, hexInner, undefined, preset.coreColor, 1.8);
          }
        } else if (preset.shape === 'light_pillars') {
          const pillarW = Math.max(18, thick * 1.8);
          const pillarH = item.maxRadius * 1.9 * easeOutCubic(Math.min(1, impactT * 1.8));
          const fade = anim.alpha;
          ctx.globalAlpha = fade * 0.34;
          ctx.fillStyle = preset.secondaryColor;
          ctx.fillRect(cx - pillarW * 0.75, cy - pillarH * 0.72, pillarW * 1.5, pillarH);
          ctx.globalAlpha = fade * 0.72;
          ctx.fillStyle = preset.primaryColor;
          ctx.fillRect(cx - pillarW * 0.38, cy - pillarH * 0.78, pillarW * 0.76, pillarH);
          ctx.globalAlpha = fade * 0.95;
          ctx.fillStyle = preset.coreColor;
          ctx.fillRect(cx - pillarW * 0.14, cy - pillarH * 0.82, pillarW * 0.28, pillarH);
        } else if (preset.shape === 'shockwave_ring') {
          const ringR = item.maxRadius * (0.22 + 0.98 * easeOutCubic(impactT));
          ctx.globalAlpha = anim.alpha * 0.88;
          ctx.strokeStyle = preset.primaryColor;
          ctx.lineWidth = Math.max(2.5, (thick * 0.36) * (1 - impactT * 0.65));
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = anim.alpha * 0.45;
          ctx.strokeStyle = preset.secondaryColor;
          ctx.lineWidth = Math.max(2, (thick * 0.55) * (1 - impactT * 0.7));
          ctx.beginPath();
          ctx.arc(cx, cy, ringR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        } else if (preset.shape === 'void_vortex') {
          const arms = quality === 'low' ? 2 : 3;
          for (let a = 0; a < arms; a++) {
            const pts = buildVortexSpiralPoints(
              cx,
              cy,
              r,
              (a * Math.PI * 2) / arms,
              impactT * Math.PI * 4 * item.dirSign,
              quality === 'low' ? 12 : 18
            );
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.strokeStyle = a % 2 === 0 ? preset.primaryColor : preset.secondaryColor;
            ctx.lineWidth = Math.max(2.5, thick * 0.24 * (1 - impactT * 0.4));
            ctx.lineCap = 'round';
            ctx.globalAlpha = anim.alpha * 0.86;
            ctx.stroke();
          }
          ctx.globalAlpha = anim.alpha * 0.9;
          ctx.fillStyle = preset.coreColor;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(4, r * 0.14), 0, Math.PI * 2);
          ctx.fill();
        } else if (preset.shape === 'flame_eruption') {
          const outerFlame = buildFlamePolygon(cx, cy, r, impactT, quality === 'low' ? 5 : 7);
          ctx.globalAlpha = anim.alpha * 0.52;
          drawPolygon(ctx, outerFlame, preset.secondaryColor);
          const midFlame = buildFlamePolygon(cx, cy - r * 0.08, r * 0.74, impactT + 0.4, 6);
          ctx.globalAlpha = anim.alpha * 0.84;
          drawPolygon(ctx, midFlame, preset.primaryColor);
          const coreFlame = buildFlamePolygon(cx, cy - r * 0.14, r * 0.42, impactT + 0.9, 5);
          ctx.globalAlpha = anim.alpha * 0.95;
          drawPolygon(ctx, coreFlame, preset.coreColor);
        } else {
          drawExtraShape2D(
            ctx,
            preset.shape,
            cx,
            cy,
            r,
            thick,
            impactT,
            anim.alpha,
            item.dirSign,
            item.baseAngle + anim.rotationOffset,
            preset.primaryColor,
            preset.secondaryColor,
            preset.coreColor,
            quality
          );
        }

        // Optional Shockwave Ring add-on
        if (preset.shockwave && preset.shape !== 'shockwave_ring' && impactT > 0.06 && impactT < 0.82) {
          const wt = clamp01((impactT - 0.06) / 0.76);
          ctx.globalAlpha = (1 - wt) * 0.52;
          ctx.strokeStyle = preset.coreColor;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, item.maxRadius * (0.35 + 0.9 * easeOutCubic(wt)), 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      // Update & render particles
      const nextParticles: Particle2D[] = [];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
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

        const alpha = (1 - ptT) * 0.92;
        ctx.globalAlpha = alpha;
        if (p.length > 1) {
          const angle = Math.atan2(p.vy, p.vx);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(angle) * p.length, p.y - Math.sin(angle) * p.length);
          ctx.stroke();

          ctx.fillStyle = p.coreColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      effectsRef.current = nextEffects;
      particlesRef.current = nextParticles;
      ctx.restore();

      if (effectsRef.current.length > 0 || particlesRef.current.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const parent = canvas.parentElement;
      const w =
        containerMode === 'absolute' && parent
          ? Math.max(1, parent.clientWidth)
          : window.innerWidth;
      const h =
        containerMode === 'absolute' && parent
          ? Math.max(1, parent.clientHeight)
          : window.innerHeight;
      const dpr = quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      sizeRef.current = { width: w, height: h, dpr };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (containerMode === 'absolute' && canvas.parentElement && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resize);
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [quality, containerMode]);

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
      if (preset.spriteUrl) getOrLoadSpriteImage(preset.spriteUrl);
      if (preset.projectileSpriteUrl) getOrLoadSpriteImage(preset.projectileSpriteUrl);
      if (preset.frames) {
        for (const f of preset.frames) {
          if (f.spriteUrl) getOrLoadSpriteImage(f.spriteUrl);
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
          !isSpriteReadyOrFailed(initialSpriteUrl)
      );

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
            beatIdx: b,
            sparkCount: b === 0 ? preset.sparkCount : Math.round(preset.sparkCount * 0.55),
            sparksSpawned: false,
          });
          added = true;
        }
      });
    }

    if (added) ensureLoop();
  }, [bursts]);

  useEffect(() => {
    if (!clearKey) return;
    effectsRef.current = [];
    particlesRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const { width, height, dpr } = sizeRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.restore();
    }
  }, [clearKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`${
        containerMode === 'absolute' ? 'absolute inset-0 w-full h-full' : 'fixed inset-0 w-screen h-screen'
      } pointer-events-none z-[45] ${className}`}
    />
  );
}
