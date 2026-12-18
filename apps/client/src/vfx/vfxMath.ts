import type {
  CustomVfxPreset,
  VfxAnimationStyle,
  VfxDirection,
  VfxTimelineFrame,
  VfxTrajectory,
} from '@aetherboard/shared';
import {
  clamp01,
  easeOutCubic,
  easeOutQuart,
  sampleQuadratic,
  type VfxPoint,
} from '../champions/vfxPrimitives';

export * from '../champions/vfxPrimitives';

export interface ActiveTimelineSample {
  frameIndex: number;
  frame: VfxTimelineFrame;
  prevFrame?: VfxTimelineFrame;
  prevFrame2?: VfxTimelineFrame;
  frameProgress: number;
  totalProgress: number;
  totalMs: number;
}

export function resolveActiveTimelineFrame(
  preset: CustomVfxPreset,
  elapsedMs: number
): ActiveTimelineSample | null {
  if (!preset.useTimeline || !preset.frames || preset.frames.length === 0) {
    return null;
  }
  const defaultFrameMs = Math.round(
    1000 / Math.max(4, Math.min(60, preset.fps || 15))
  );
  let totalMs = 0;
  for (const f of preset.frames) {
    totalMs += f.durationMs ?? defaultFrameMs;
  }
  if (totalMs <= 0 || elapsedMs >= totalMs) return null;
  const safeElapsed = Math.max(0, elapsedMs);
  let cursor = 0;
  for (let i = 0; i < preset.frames.length; i++) {
    const f = preset.frames[i];
    const fDur = f.durationMs ?? defaultFrameMs;
    if (safeElapsed < cursor + fDur || i === preset.frames.length - 1) {
      return {
        frameIndex: i,
        frame: f,
        prevFrame: i > 0 ? preset.frames[i - 1] : undefined,
        prevFrame2: i > 1 ? preset.frames[i - 2] : undefined,
        frameProgress: clamp01((safeElapsed - cursor) / Math.max(1, fDur)),
        totalProgress: clamp01(safeElapsed / totalMs),
        totalMs,
      };
    }
    cursor += fDur;
  }
  return null;
}

export interface SpriteSheetPadding {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export function computeSpriteSheetCrop(
  imgWidth: number,
  imgHeight: number,
  cols = 1,
  rows = 1,
  cellIndex = 0,
  padding?: SpriteSheetPadding
): { sx: number; sy: number; sw: number; sh: number } {
  const safeCols = Math.max(1, Math.round(cols));
  const safeRows = Math.max(1, Math.round(rows));
  const total = safeCols * safeRows;
  const idx = ((Math.round(cellIndex) % total) + total) % total;
  const col = idx % safeCols;
  const row = Math.floor(idx / safeCols);

  const pLeft = Math.max(0, Math.min(30, padding?.left ?? 0)) / 100;
  const pRight = Math.max(0, Math.min(30, padding?.right ?? 0)) / 100;
  const pTop = Math.max(0, Math.min(30, padding?.top ?? 0)) / 100;
  const pBottom = Math.max(0, Math.min(30, padding?.bottom ?? 0)) / 100;

  const innerX = imgWidth * pLeft;
  const innerY = imgHeight * pTop;
  const innerW = Math.max(1, imgWidth * Math.max(0.1, 1 - pLeft - pRight));
  const innerH = Math.max(1, imgHeight * Math.max(0.1, 1 - pTop - pBottom));

  const rawSw = Math.max(1, innerW / safeCols);
  const rawSh = Math.max(1, innerH / safeRows);
  const sx = Math.max(0, Math.min(Math.max(0, imgWidth - 1), innerX + col * rawSw));
  const sy = Math.max(0, Math.min(Math.max(0, imgHeight - 1), innerY + row * rawSh));
  // Clamp sw/sh so sx+sw <= imgWidth and sy+sh <= imgHeight even with float division (e.g. 1600/6).
  const sw = Math.max(1, Math.min(imgWidth - sx, rawSw));
  const sh = Math.max(1, Math.min(imgHeight - sy, rawSh));
  return { sx, sy, sw, sh };
}

function readDownscaledAlphaMap(
  img: HTMLImageElement
): { w: number; h: number; data: Uint8ClampedArray } | null {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null;
  }
  try {
    const maxAxis = 480;
    const scale = Math.min(1, maxAxis / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(16, Math.round(img.naturalWidth * scale));
    const h = Math.max(16, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return { w, h, data: imgData.data };
  } catch {
    return null;
  }
}

function detectCleanSplitOnAxis(
  projection: Float32Array,
  maxSplits = 12
): number {
  const len = projection.length;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    if (projection[i] > peak) peak = projection[i];
  }
  if (peak <= 0) return 1;

  const halfWin = Math.max(1, Math.round(len * 0.01));
  const activeBandsThreshold = peak * 0.025;
  let bestN = 1;
  let bestScore = -1;

  for (let n = 2; n <= maxSplits; n++) {
    const step = len / n;
    let maxCutDensity = 0;
    let totalCutDensity = 0;
    let validBands = 0;

    for (let b = 0; b < n; b++) {
      const bStart = Math.floor(b * step);
      const bEnd = Math.min(len, Math.ceil((b + 1) * step));
      let bandPeak = 0;
      for (let k = bStart; k < bEnd; k++) {
        if (projection[k] > bandPeak) bandPeak = projection[k];
      }
      if (bandPeak > activeBandsThreshold) validBands += 1;
    }
    if (validBands < Math.max(2, n - 1)) continue;

    for (let i = 1; i < n; i++) {
      const center = Math.round(i * step);
      let minVal = Infinity;
      for (let d = -halfWin; d <= halfWin; d++) {
        const idx = Math.max(0, Math.min(len - 1, center + d));
        if (projection[idx] < minVal) minVal = projection[idx];
      }
      const norm = minVal / peak;
      if (norm > maxCutDensity) maxCutDensity = norm;
      totalCutDensity += norm;
    }

    // Must cut cleanly through empty/near-empty gutters between cells
    if (maxCutDensity <= 0.025) {
      const avgCut = totalCutDensity / (n - 1);
      // Prefer highest clean N with minimal cut contamination
      const score = n * 10 - avgCut * 100 - maxCutDensity * 50;
      if (score > bestScore) {
        bestScore = score;
        bestN = n;
      }
    }
  }

  return bestN;
}

export function scanSpriteSheetNonEmptyCells(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  padding?: SpriteSheetPadding
): number[] {
  const alphaMap = readDownscaledAlphaMap(img);
  const safeCols = Math.max(1, Math.round(cols));
  const safeRows = Math.max(1, Math.round(rows));
  const total = safeCols * safeRows;
  if (!alphaMap) return Array.from({ length: total }, (_, i) => i);

  const { w, h, data } = alphaMap;
  const nonEmpty: number[] = [];

  for (let idx = 0; idx < total; idx++) {
    const crop = computeSpriteSheetCrop(w, h, safeCols, safeRows, idx, padding);
    const x0 = Math.max(0, Math.floor(crop.sx));
    const y0 = Math.max(0, Math.floor(crop.sy));
    const x1 = Math.min(w, Math.ceil(crop.sx + crop.sw));
    const y1 = Math.min(h, Math.ceil(crop.sy + crop.sh));

    let solidPixels = 0;
    const step = 2;
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 24) {
          solidPixels += 1;
          if (solidPixels >= 4) break;
        }
      }
      if (solidPixels >= 4) break;
    }

    if (solidPixels >= 4) {
      nonEmpty.push(idx);
    }
  }

  return nonEmpty;
}

export function detectSpriteSheetGridFromImage(
  img: HTMLImageElement,
  padding?: SpriteSheetPadding
): { cols: number; rows: number; nonEmptyCells: number[] } | null {
  const alphaMap = readDownscaledAlphaMap(img);
  if (!alphaMap) return null;

  const { w, h, data } = alphaMap;
  const pLeft = Math.max(0, Math.min(30, padding?.left ?? 0)) / 100;
  const pRight = Math.max(0, Math.min(30, padding?.right ?? 0)) / 100;
  const pTop = Math.max(0, Math.min(30, padding?.top ?? 0)) / 100;
  const pBottom = Math.max(0, Math.min(30, padding?.bottom ?? 0)) / 100;

  const x0 = Math.floor(w * pLeft);
  const x1 = Math.max(x0 + 1, Math.ceil(w * (1 - pRight)));
  const y0 = Math.floor(h * pTop);
  const y1 = Math.max(y0 + 1, Math.ceil(h * (1 - pBottom)));

  const subW = x1 - x0;
  const subH = y1 - y0;
  const colProj = new Float32Array(subW);
  const rowProj = new Float32Array(subH);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 16) {
        colProj[x - x0] += a;
        rowProj[y - y0] += a;
      }
    }
  }

  const cols = detectCleanSplitOnAxis(colProj, 12);
  const rows = detectCleanSplitOnAxis(rowProj, 12);
  const nonEmptyCells = scanSpriteSheetNonEmptyCells(img, cols, rows, padding);

  return { cols, rows, nonEmptyCells };
}

export function computeAnimatedTransform(
  style: VfxAnimationStyle,
  progress: number,
  direction: VfxDirection,
  radius: number
): {
  scale: number;
  rotationOffset: number;
  offsetX: number;
  offsetY: number;
  alpha: number;
} {
  const t = clamp01(progress);
  const fadeOut = 1 - clamp01((t - 0.65) / 0.35);
  const dirSign = direction === 'left' ? -1 : 1;

  switch (style) {
    case 'small_to_large': {
      // Smooth dynamic expansion from small origin to full blade/sigil
      const grow = easeOutQuart(Math.min(1, t / 0.55));
      return {
        scale: 0.16 + 0.96 * grow,
        rotationOffset: dirSign * (-0.32 + 0.48 * easeOutCubic(t)),
        offsetX: 0,
        offsetY: 0,
        alpha: t < 0.08 ? t / 0.08 : fadeOut,
      };
    }
    case 'sweep_arc': {
      const sweep = easeOutCubic(t);
      return {
        scale: 0.42 + 0.72 * easeOutQuart(Math.min(1, t / 0.5)),
        rotationOffset: dirSign * (-0.95 + 1.55 * sweep),
        offsetX: dirSign * (-18 + 36 * sweep),
        offsetY: -10 * Math.sin(sweep * Math.PI),
        alpha: t < 0.07 ? t / 0.07 : fadeOut,
      };
    }
    case 'burst_out': {
      const pop = easeOutQuart(Math.min(1, t / 0.38));
      return {
        scale: 0.25 + 1.0 * pop,
        rotationOffset: dirSign * 0.28 * t,
        offsetX: 0,
        offsetY: 0,
        alpha: t < 0.06 ? t / 0.06 : fadeOut,
      };
    }
    case 'spiral_in': {
      const pull = easeOutCubic(t);
      return {
        scale: 1.42 - 0.86 * pull,
        rotationOffset: dirSign * pull * Math.PI * 2.1,
        offsetX: 0,
        offsetY: 0,
        alpha: t < 0.12 ? t / 0.12 : fadeOut,
      };
    }
    case 'rise_up': {
      const rise = easeOutCubic(t);
      return {
        scale: 0.55 + 0.55 * easeOutQuart(Math.min(1, t / 0.6)),
        rotationOffset: 0,
        offsetX: 0,
        offsetY: radius * 0.42 * (1 - rise * 1.45),
        alpha: t < 0.1 ? t / 0.1 : fadeOut,
      };
    }
  }
}

export function buildFlamePolygon(
  cx: number,
  cy: number,
  radius: number,
  phase: number,
  spikes = 7
): VfxPoint[] {
  const pts: VfxPoint[] = [];
  const total = spikes * 2;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2 - Math.PI / 2;
    const isTip = i % 2 === 0;
    const wobble = Math.sin(phase * 6 + i * 1.3) * 0.14;
    const r = radius * (isTip ? 1.05 + wobble : 0.46 + wobble * 0.5);
    const upwardBias = Math.sin(a) < 0 ? 1.24 : 0.78;
    pts.push({
      x: cx + Math.cos(a) * r * 0.85,
      y: cy + Math.sin(a) * r * upwardBias,
    });
  }
  return pts;
}

export function buildVortexSpiralPoints(
  cx: number,
  cy: number,
  maxRadius: number,
  armOffset: number,
  twistPhase: number,
  steps = 20
): VfxPoint[] {
  const pts: VfxPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const r = maxRadius * (1 - u * 0.86);
    const angle = armOffset + twistPhase + u * Math.PI * 2.2;
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  return pts;
}

export interface TrajectorySample {
  x: number;
  y: number;
  angleRad: number;
  stretchX: number;
  stretchY: number;
  easedU: number;
  startPt: VfxPoint;
}

export interface TrajectoryTrailGhost {
  x: number;
  y: number;
  angleRad: number;
  stretchX: number;
  stretchY: number;
  alpha: number;
  scale: number;
}

export interface TrajectorySampleOptions {
  arcHeight?: number;
  direction?: VfxDirection;
  stretchOnMove?: boolean;
}

export function resolveTrajectoryStartPoint(
  trajectory: VfxTrajectory | undefined,
  from: VfxPoint | null | undefined,
  target: VfxPoint,
  arcHeight?: number,
  direction?: VfxDirection
): VfxPoint {
  if (trajectory === 'meteor_drop') {
    const absOffset = Math.max(90, Math.abs(arcHeight ?? 150));
    const sideSign =
      arcHeight !== undefined && arcHeight < 0
        ? 1
        : direction === 'left'
          ? 1
          : -1;
    const topBase = Math.min(from?.y ?? target.y, target.y);
    return {
      x: target.x + sideSign * absOffset,
      y: topBase - Math.max(220, absOffset * 1.45),
    };
  }
  if (trajectory === 'sky_barrage') {
    const topBase = Math.min(from?.y ?? target.y, target.y);
    return {
      x: target.x + (arcHeight ? arcHeight * 0.25 : 0),
      y: topBase - 270,
    };
  }
  if (from && Math.hypot(target.x - from.x, target.y - from.y) > 18) {
    if (trajectory === 'ground_eruption') {
      return { x: from.x, y: from.y + 34 };
    }
    return from;
  }
  const fallbackSide = direction === 'left' ? 1 : -1;
  return {
    x: target.x + fallbackSide * 190,
    y: trajectory === 'ground_eruption' ? target.y + 34 : target.y,
  };
}

export function easeTrajectoryProgress(
  trajectory: VfxTrajectory | undefined,
  rawU: number
): number {
  const u = clamp01(rawU);
  if (trajectory === 'meteor_drop') {
    return Math.pow(u, 2.15);
  }
  if (trajectory === 'sky_barrage') {
    return Math.pow(u, 2.3);
  }
  if (trajectory === 'slash_wave') {
    // Rapid cleaving surge slicing slightly past the target card
    return 1.18 * easeOutCubic(u);
  }
  if (trajectory === 'zigzag_bolt') {
    return Math.pow(u, 0.72);
  }
  if (trajectory === 'boomerang') {
    return u;
  }
  if (trajectory === 'spiral_homing') {
    return u < 0.3
      ? u * 0.75
      : 0.225 + 0.775 * Math.pow((u - 0.3) / 0.7, 1.45);
  }
  if (trajectory === 'ground_eruption') {
    return u * (0.4 + 0.6 * u);
  }
  if (trajectory === 'arc') {
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  }
  if (trajectory === 'straight') {
    // Subtle 10% anticipation pullback then snappy acceleration into target
    if (u < 0.1) {
      return -0.045 * Math.sin((u / 0.1) * Math.PI);
    }
    const forwardU = (u - 0.1) / 0.9;
    return forwardU * (0.28 + 0.72 * forwardU);
  }
  return u;
}

function evalTrajectoryRawPosition(
  trajectory: VfxTrajectory | undefined,
  startPt: VfxPoint,
  target: VfxPoint,
  easedU: number,
  arcHeight?: number
): VfxPoint {
  const dx = target.x - startPt.x;
  const dy = target.y - startPt.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const perpX = -dy / dist;
  const perpY = dx / dist;

  if (trajectory === 'arc') {
    const lift =
      arcHeight !== undefined
        ? arcHeight
        : Math.max(64, Math.min(220, dist * 0.3));
    const ctrl: VfxPoint = {
      x: (startPt.x + target.x) / 2,
      y:
        lift >= 0
          ? Math.min(startPt.y, target.y) - lift
          : Math.max(startPt.y, target.y) - lift,
    };
    return sampleQuadratic(startPt, ctrl, target, easedU);
  }

  if (trajectory === 'slash_wave') {
    const curveLift = arcHeight ?? 18;
    const baseX = startPt.x + dx * easedU;
    const baseY = startPt.y + dy * easedU;
    const arcEnv = Math.sin(Math.min(1, easedU) * Math.PI);
    return {
      x: baseX + perpX * curveLift * 0.35 * arcEnv,
      y: baseY + perpY * curveLift * 0.35 * arcEnv,
    };
  }

  if (trajectory === 'zigzag_bolt') {
    const amp = arcHeight !== undefined && Math.abs(arcHeight) > 8 ? arcHeight : 44;
    const segs = 5;
    const phase = easedU * segs;
    const segIdx = Math.floor(phase);
    const localT = phase - segIdx;
    const tri = 1 - Math.abs(localT * 2 - 1);
    const dirSign = segIdx % 2 === 0 ? 1 : -1;
    const env = Math.sin(clamp01(easedU) * Math.PI);
    const off = dirSign * tri * amp * env;
    return {
      x: startPt.x + dx * easedU + perpX * off,
      y: startPt.y + dy * easedU + perpY * off,
    };
  }

  if (trajectory === 'boomerang') {
    // Hits target cleanly at u = 0.5 along outward arc, returns to startPt on opposite flank
    const u = clamp01(easedU);
    const forward = u <= 0.5 ? Math.sin(u * Math.PI) : Math.sin((1 - u) * Math.PI);
    const flankAmp = arcHeight !== undefined && Math.abs(arcHeight) > 10 ? arcHeight : 95;
    const flank = Math.sin(u * Math.PI * 2) * flankAmp;
    return {
      x: startPt.x + dx * forward + perpX * flank,
      y: startPt.y + dy * forward + perpY * flank,
    };
  }

  if (trajectory === 'spiral_homing') {
    const u = clamp01(easedU);
    const amp = arcHeight !== undefined && Math.abs(arcHeight) > 10 ? arcHeight : 76;
    const swirl = Math.sin(u * Math.PI * 3.5) * (1 - u) * amp;
    return {
      x: startPt.x + dx * u + perpX * swirl,
      y: startPt.y + dy * u + perpY * swirl,
    };
  }

  if (trajectory === 'ground_eruption') {
    const u = clamp01(easedU);
    const groundY = startPt.y * (1 - u) + (target.y + 34 * (1 - u)) * u;
    const tremble = Math.sin(u * Math.PI * 4) * 10 * (1 - u);
    return {
      x: startPt.x + dx * u,
      y: groundY - Math.abs(tremble),
    };
  }

  return {
    x: startPt.x + dx * easedU,
    y: startPt.y + dy * easedU,
  };
}

export function sampleTrajectoryState(
  trajectory: VfxTrajectory | undefined,
  from: VfxPoint | null | undefined,
  target: VfxPoint,
  rawU: number,
  options?: TrajectorySampleOptions
): TrajectorySample {
  const startPt = resolveTrajectoryStartPoint(
    trajectory,
    from,
    target,
    options?.arcHeight,
    options?.direction
  );
  const clampedU = clamp01(rawU);
  const easedU = easeTrajectoryProgress(trajectory, clampedU);
  const pos = evalTrajectoryRawPosition(
    trajectory,
    startPt,
    target,
    easedU,
    options?.arcHeight
  );

  // Tangent via finite difference so rotated sprites always hug curved arcs
  const eps = 0.02;
  const uPrev = clamp01(clampedU - eps);
  const uNext = clamp01(clampedU + eps);
  const pPrev = evalTrajectoryRawPosition(
    trajectory,
    startPt,
    target,
    easeTrajectoryProgress(trajectory, uPrev),
    options?.arcHeight
  );
  const pNext = evalTrajectoryRawPosition(
    trajectory,
    startPt,
    target,
    easeTrajectoryProgress(trajectory, uNext),
    options?.arcHeight
  );
  const dx = pNext.x - pPrev.x;
  const dy = pNext.y - pPrev.y;
  const angleRad =
    Math.hypot(dx, dy) > 0.05
      ? Math.atan2(dy, dx)
      : Math.atan2(target.y - startPt.y, target.x - startPt.x);

  let stretchX = 1;
  let stretchY = 1;
  if (options?.stretchOnMove !== false) {
    if (trajectory === 'slash_wave') {
      const speedCurve = Math.sin(clampedU * Math.PI);
      stretchX = 1 + 0.22 * speedCurve;
      stretchY = 1 + 0.14 * speedCurve;
    } else if (clampedU >= 0.9 && trajectory !== 'boomerang') {
      // Impact anticipation squash right at collision
      const sq = (clampedU - 0.9) / 0.1;
      stretchX = 1 - 0.22 * sq;
      stretchY = 1 + 0.24 * sq;
    } else {
      const speedCurve = Math.sin(clampedU * Math.PI);
      const boost =
        trajectory === 'straight' ||
        trajectory === 'meteor_drop' ||
        trajectory === 'sky_barrage'
          ? 0.34
          : 0.24;
      stretchX = 1 + boost * speedCurve;
      stretchY = 1 - boost * 0.55 * speedCurve;
    }
  }

  return {
    x: pos.x,
    y: pos.y,
    angleRad,
    stretchX,
    stretchY,
    easedU,
    startPt,
  };
}

export function sampleTrajectoryTrail(
  trajectory: VfxTrajectory | undefined,
  from: VfxPoint | null | undefined,
  target: VfxPoint,
  rawU: number,
  trailCount = 3,
  options?: TrajectorySampleOptions
): TrajectoryTrailGhost[] {
  const safeCount = Math.max(0, Math.min(6, Math.round(trailCount)));
  if (safeCount <= 0) return [];
  const ghosts: TrajectoryTrailGhost[] = [];
  for (let k = safeCount; k >= 1; k--) {
    const ghostU = clamp01(rawU - k * 0.05);
    if (ghostU <= 0 && rawU <= 0.04) continue;
    const sample = sampleTrajectoryState(trajectory, from, target, ghostU, options);
    const ratio = k / (safeCount + 1);
    ghosts.push({
      x: sample.x,
      y: sample.y,
      angleRad: sample.angleRad,
      stretchX: sample.stretchX,
      stretchY: sample.stretchY,
      alpha: Math.max(0.08, 0.52 * (1 - ratio)),
      scale: Math.max(0.45, 0.94 - ratio * 0.45),
    });
  }
  return ghosts;
}

export function resolveTimelinePathProgress(
  frames: VfxTimelineFrame[],
  frameIndex: number,
  frameProgress: number
): number {
  let startIdx = frameIndex;
  while (startIdx > 0 && frames[startIdx - 1]?.anchor === 'path') {
    startIdx -= 1;
  }
  let endIdx = frameIndex;
  while (endIdx < frames.length - 1 && frames[endIdx + 1]?.anchor === 'path') {
    endIdx += 1;
  }
  const span = Math.max(1, endIdx - startIdx + 1);
  return clamp01((frameIndex - startIdx + clamp01(frameProgress)) / span);
}

/**
 * Builds a forward-facing cleaving crescent wave blade oriented along angleRad.
 */
export function buildSlashWaveBladePoints(
  cx: number,
  cy: number,
  radius: number,
  angleRad: number,
  thickness: number,
  segments = 16
): VfxPoint[] {
  const safeSegs = Math.max(8, segments);
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const outer: VfxPoint[] = [];
  const inner: VfxPoint[] = [];
  const halfSpan = Math.PI * 0.52;

  for (let i = 0; i <= safeSegs; i++) {
    const u = i / safeSegs;
    const localAng = -halfSpan + u * (halfSpan * 2);
    const taper = Math.sin(u * Math.PI);
    const lxOuter = Math.cos(localAng) * radius * 0.65;
    const lyOuter = Math.sin(localAng) * radius;
    const lxInner = lxOuter - thickness * Math.pow(taper, 0.72);
    const lyInner = lyOuter * 0.96;

    outer.push({
      x: cx + lxOuter * cosA - lyOuter * sinA,
      y: cy + lxOuter * sinA + lyOuter * cosA,
    });
    inner.push({
      x: cx + lxInner * cosA - lyInner * sinA,
      y: cy + lxInner * sinA + lyInner * cosA,
    });
  }

  return [...outer, ...inner.reverse()];
}

/**
 * Builds jagged electric lightning polyline vertices between startPt and target up to progress.
 */
export function buildZigzagBoltPoints(
  startPt: VfxPoint,
  target: VfxPoint,
  progress = 1,
  segments = 7,
  amplitude = 34
): VfxPoint[] {
  const safeSegs = Math.max(3, segments);
  const dx = target.x - startPt.x;
  const dy = target.y - startPt.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const perpX = -dy / dist;
  const perpY = dx / dist;
  const maxU = clamp01(progress);
  const pts: VfxPoint[] = [startPt];

  for (let i = 1; i <= safeSegs; i++) {
    const u = (i / safeSegs) * maxU;
    const env = Math.sin(clamp01(i / safeSegs) * Math.PI);
    const dirSign = i % 2 === 0 ? -1 : 1;
    const off = i === safeSegs && maxU >= 0.95 ? 0 : dirSign * amplitude * env;
    pts.push({
      x: startPt.x + dx * u + perpX * off,
      y: startPt.y + dy * u + perpY * off,
    });
  }
  return pts;
}

/**
 * Builds a single curved, tapered claw tear polygon shifted perpendicularly from center.
 */
export function buildClawGashPolygon(
  cx: number,
  cy: number,
  radius: number,
  angleRad: number,
  perpOffset: number,
  progress: number,
  thickness: number,
  steps = 12
): VfxPoint[] {
  const safeSteps = Math.max(6, steps);
  const maxU = clamp01(progress);
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const perpX = -sinA;
  const perpY = cosA;
  const arcBend = thickness * 0.65;
  const topPts: VfxPoint[] = [];
  const botPts: VfxPoint[] = [];

  for (let i = 0; i <= safeSteps; i++) {
    const u = (i / safeSteps) * maxU;
    const along = (-0.95 + 1.9 * u) * radius;
    const taper = Math.sin(clamp01(u / Math.max(0.05, maxU)) * Math.PI);
    const halfT = thickness * 0.38 * Math.pow(taper, 0.7);
    const curveShift = Math.sin(u * Math.PI) * arcBend;
    const bx = cx + cosA * along + perpX * (perpOffset + curveShift);
    const by = cy + sinA * along + perpY * (perpOffset + curveShift);
    topPts.push({ x: bx + perpX * halfT, y: by + perpY * halfT });
    botPts.push({ x: bx - perpX * halfT, y: by - perpY * halfT });
  }

  return [...topPts, ...botPts.reverse()];
}

/**
 * Builds an elongated diamond piercing lance polygon pointing along angleRad.
 */
export function buildThrustSpearPolygon(
  cx: number,
  cy: number,
  length: number,
  halfWidth: number,
  angleRad: number
): VfxPoint[] {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const perpX = -sinA;
  const perpY = cosA;
  const tipDist = length * 0.62;
  const shoulderDist = length * 0.14;
  const tailDist = -length * 0.55;

  return [
    { x: cx + cosA * tipDist, y: cy + sinA * tipDist },
    {
      x: cx + cosA * shoulderDist + perpX * halfWidth,
      y: cy + sinA * shoulderDist + perpY * halfWidth,
    },
    { x: cx + cosA * tailDist, y: cy + sinA * tailDist },
    {
      x: cx + cosA * shoulderDist - perpX * halfWidth,
      y: cy + sinA * shoulderDist - perpY * halfWidth,
    },
  ];
}

/**
 * Builds a 4-point faceted ice crystal shard radiating along angleRad.
 */
export function buildCrystalShardPolygon(
  cx: number,
  cy: number,
  angleRad: number,
  innerDist: number,
  outerDist: number,
  halfWidth: number
): VfxPoint[] {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const perpX = -sinA;
  const perpY = cosA;
  const midDist = innerDist + (outerDist - innerDist) * 0.36;

  return [
    { x: cx + cosA * outerDist, y: cy + sinA * outerDist },
    {
      x: cx + cosA * midDist + perpX * halfWidth,
      y: cy + sinA * midDist + perpY * halfWidth,
    },
    { x: cx + cosA * innerDist, y: cy + sinA * innerDist },
    {
      x: cx + cosA * midDist - perpX * halfWidth,
      y: cy + sinA * midDist - perpY * halfWidth,
    },
  ];
}

/**
 * Builds a razor triangular fang tooth pointing along pointAngleRad.
 */
export function buildFangToothPolygon(
  baseX: number,
  baseY: number,
  pointAngleRad: number,
  length: number,
  halfBase: number
): VfxPoint[] {
  const cosA = Math.cos(pointAngleRad);
  const sinA = Math.sin(pointAngleRad);
  const perpX = -sinA;
  const perpY = cosA;
  return [
    { x: baseX + perpX * halfBase, y: baseY + perpY * halfBase },
    { x: baseX + cosA * length, y: baseY + sinA * length },
    { x: baseX - perpX * halfBase, y: baseY - perpY * halfBase },
  ];
}

/**
 * Builds an alternating outer/inner star polygon centered at (cx, cy).
 */
export function buildStarSigilPoints(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rotationRad: number
): VfxPoint[] {
  const safePts = Math.max(3, Math.round(points));
  const total = safePts * 2;
  const out: VfxPoint[] = [];
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = rotationRad + (i * Math.PI) / safePts;
    out.push({
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
    });
  }
  return out;
}

/**
 * Builds a deterministic jagged tectonic fissure crack expanding outward with progress.
 */
export function buildFissureCrackPoints(
  cx: number,
  cy: number,
  angleRad: number,
  maxLen: number,
  progress: number,
  seed = 1,
  segments = 6
): VfxPoint[] {
  const safeSegs = Math.max(3, segments);
  const maxU = clamp01(progress);
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const perpX = -sinA;
  const perpY = cosA;
  const pts: VfxPoint[] = [{ x: cx, y: cy }];

  for (let i = 1; i <= safeSegs; i++) {
    const u = (i / safeSegs) * maxU;
    const dist = maxLen * u;
    const wobble =
      i === safeSegs
        ? 0
        : Math.sin((i + 1) * 2.35 + seed * 1.7) * Math.max(4, maxLen * 0.085);
    pts.push({
      x: cx + cosA * dist + perpX * wobble,
      y: cy + sinA * dist + perpY * wobble,
    });
  }
  return pts;
}
