import { useEffect, useRef, useState } from 'react';
import { computeSpriteSheetCrop } from '../vfx/vfxMath';

interface SpriteSheetCellThumbProps {
  spriteUrl?: string;
  cols?: number;
  rows?: number;
  cellIndex?: number;
  padTop?: number;
  padBottom?: number;
  padLeft?: number;
  padRight?: number;
  size?: number;
  flipX?: boolean;
  rotationDeg?: number;
  opacity?: number;
  className?: string;
}

const sheetImageCache = new Map<string, HTMLImageElement>();
const sheetImageListeners = new Map<string, Set<() => void>>();

function acquireSheetImage(url: string, onLoad: () => void): HTMLImageElement {
  let img = sheetImageCache.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    sheetImageCache.set(url, img);
    const set = new Set<() => void>();
    sheetImageListeners.set(url, set);
    img.onload = () => {
      const cbs = sheetImageListeners.get(url);
      if (cbs) {
        cbs.forEach((cb) => cb());
        cbs.clear();
      }
    };
    img.src = url;
  }
  if (!(img.complete && img.naturalWidth > 0)) {
    let set = sheetImageListeners.get(url);
    if (!set) {
      set = new Set<() => void>();
      sheetImageListeners.set(url, set);
    }
    set.add(onLoad);
  }
  return img;
}

export function SpriteSheetCellThumb({
  spriteUrl,
  cols = 1,
  rows = 1,
  cellIndex = 0,
  padTop = 0,
  padBottom = 0,
  padLeft = 0,
  padRight = 0,
  size = 44,
  flipX = false,
  rotationDeg = 0,
  opacity = 1,
  className = '',
}: SpriteSheetCellThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!spriteUrl) return;
    let active = true;
    const img = acquireSheetImage(spriteUrl, () => {
      if (active) setTick((t) => t + 1);
    });
    if (img.complete && img.naturalWidth > 0) {
      setTick((t) => t + 1);
    }
    return () => {
      active = false;
    };
  }, [spriteUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(size * dpr));
    canvas.height = Math.max(1, Math.round(size * dpr));
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    if (!spriteUrl) {
      ctx.restore();
      return;
    }

    const img = sheetImageCache.get(spriteUrl);
    if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      ctx.restore();
      return;
    }

    const crop = computeSpriteSheetCrop(
      img.naturalWidth,
      img.naturalHeight,
      cols,
      rows,
      cellIndex,
      { top: padTop, bottom: padBottom, left: padLeft, right: padRight }
    );
    const pad = 2;
    const box = Math.max(8, size - pad * 2);
    const scale = Math.min(box / crop.sw, box / crop.sh);
    const dw = crop.sw * scale;
    const dh = crop.sh * scale;

    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.translate(size / 2, size / 2);
    if (rotationDeg !== 0) {
      ctx.rotate((rotationDeg * Math.PI) / 180);
    }
    if (flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      -dw / 2,
      -dh / 2,
      dw,
      dh
    );
    ctx.restore();
  }, [spriteUrl, cols, rows, cellIndex, padTop, padBottom, padLeft, padRight, size, flipX, rotationDeg, opacity, tick]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block shrink-0 ${className}`}
    />
  );
}
