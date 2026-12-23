import { memo, useEffect, useRef } from 'react';
import type { PixelSpriteAnimKey, PixelSpriteAsset } from '@aetherboard/shared';
import { drawCustomPixelAnimKey, preloadPixelSpriteUrl } from './pixelSpriteAtlas';

interface BattlePixelUnitCanvasProps {
  sprite: PixelSpriteAsset;
  animKey: PixelSpriteAnimKey;
  /** Monotonic event trigger (e.g. VFX seq) so spamming the same action restarts the one-shot animation cleanly. */
  triggerKey?: number;
  facingLeft?: boolean;
  /** Low-end laptop / mobile mode: smaller backing buffer & lighter draw */
  lowQuality?: boolean;
  className?: string;
}

const ONE_SHOT_KEYS = new Set<PixelSpriteAnimKey>([
  'battle_attack',
  'battle_skill',
  'battle_buff',
  'battle_hit',
]);

// Single shared requestAnimationFrame ticker for ALL battle pixel units on screen.
// Throttled to ~20 Hz (50ms) since pixel art animates at 6–12 FPS, cutting JS/CPU wakeups by ~67%.
type TickListener = (now: number) => void;
const tickerListeners = new Set<TickListener>();
let sharedRafId = 0;
let lastSharedTickMs = 0;

function runSharedTicker(now: number) {
  if (tickerListeners.size === 0) {
    sharedRafId = 0;
    return;
  }
  sharedRafId = window.requestAnimationFrame(runSharedTicker);
  if (document.hidden) return;
  if (now - lastSharedTickMs < 46) return;
  lastSharedTickMs = now;
  for (const fn of tickerListeners) {
    fn(now);
  }
}

function subscribeBattleTicker(fn: TickListener): () => void {
  tickerListeners.add(fn);
  if (!sharedRafId) {
    sharedRafId = window.requestAnimationFrame(runSharedTicker);
  }
  return () => {
    tickerListeners.delete(fn);
    if (tickerListeners.size === 0 && sharedRafId) {
      window.cancelAnimationFrame(sharedRafId);
      sharedRafId = 0;
    }
  };
}

/** High-performance Battle Arena Pixel Sprite Renderer (Low-End Laptop Friendly):
 *  - Shares ONE rAF loop across all 12+ units
 *  - Dirty-frame skip: ONLY clears & redraws the canvas when the actual animation frame changes (~7 draws/sec instead of 60!)
 *  - Zero CSS drop-shadow GPU filter (uses built-in canvas ground shadow)
 *  - 2x oversized bleed canvas centered on feet so huge scales never clip
 */
export const BattlePixelUnitCanvas = memo(function BattlePixelUnitCanvas({
  sprite,
  animKey,
  triggerKey = 0,
  facingLeft = false,
  lowQuality = false,
  className = 'w-full h-full',
}: BattlePixelUnitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStartedAtRef = useRef<number>(performance.now());
  const lastDrawnSigRef = useRef<string>('');

  // Keep latest props in refs so the shared ticker subscription never tears down unnecessarily
  const propsRef = useRef({ sprite, animKey, facingLeft, lowQuality });
  propsRef.current = { sprite, animKey, facingLeft, lowQuality };

  useEffect(() => {
    animStartedAtRef.current = performance.now();
    lastDrawnSigRef.current = '';
  }, [animKey, triggerKey]);

  useEffect(() => {
    lastDrawnSigRef.current = '';
  }, [sprite, facingLeft, lowQuality]);

  useEffect(() => {
    const drawTick = (now: number) => {
      const c = canvasRef.current;
      if (!c) return;

      const {
        sprite: sp,
        animKey: curAnimKey,
        facingLeft: curFacingLeft,
        lowQuality: curLowQ,
      } = propsRef.current;

      const tSec = now / 1000;
      const elapsedSec = Math.max(0, (now - animStartedAtRef.current) / 1000);

      let effectiveKey: PixelSpriteAnimKey = curAnimKey;
      let useElapsed: number | undefined = undefined;
      let holdLastFrame = false;

      if (curAnimKey === 'battle_dead') {
        holdLastFrame = true;
        useElapsed = elapsedSec;
      } else if (ONE_SHOT_KEYS.has(curAnimKey)) {
        const animCfg = sp.dirAnims?.[curAnimKey];
        const frameCount = animCfg?.frames?.length ?? 0;
        const fps = Math.max(1, animCfg?.fps || sp.fps || 7);
        const durationSec = frameCount > 0 ? frameCount / fps : 0.45;
        if (elapsedSec >= durationSec) {
          effectiveKey = 'battle_idle';
        } else {
          useElapsed = elapsedSec;
        }
      }

      // Compute exact frame step to skip redundant redraws (~88% CPU/GPU savings!)
      const activeCfg =
        sp.dirAnims?.[effectiveKey] ??
        (effectiveKey === 'battle_run' ? sp.dirAnims?.right : undefined) ??
        sp.dirAnims?.battle_idle ??
        sp.dirAnims?.idle_right ??
        sp.dirAnims?.right;
      const fps = Math.max(1, activeCfg?.fps || sp.fps || 7);
      const framesLen = activeCfg?.frames?.length || 1;
      const rawStep = Math.floor((useElapsed ?? tSec) * fps);
      const stepIdx = holdLastFrame
        ? Math.min(framesLen - 1, Math.max(0, rawStep))
        : rawStep % framesLen;

      const activeUrl =
        activeCfg?.url?.trim() ||
        (effectiveKey.startsWith('battle_') && sp.battleUrl?.trim()
          ? sp.battleUrl.trim()
          : sp.url);
      const loadedFlag = activeUrl ? (preloadPixelSpriteUrl(activeUrl).loaded ? 1 : 0) : 0;

      const sig = `${sp.id}|${effectiveKey}|${stepIdx}|${curFacingLeft ? 1 : 0}|${curLowQ ? 1 : 0}|${loadedFlag}`;
      if (sig === lastDrawnSigRef.current) return;
      lastDrawnSigRef.current = sig;

      const ctx = c.getContext('2d');
      if (!ctx) return;

      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.round(w / 2);
      const bottomY = Math.round(h * 0.94);

      // Crisp ground shadow inside the canvas (zero CSS drop-shadow GPU cost!)
      const shadowRx = curLowQ ? 26 : 34;
      const shadowRy = curLowQ ? 6 : 8;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Backing buffer is 288px (224px on Low) with 2x CSS bleed -> 120px/92px draw keeps identical visual scale!
      const drawSizePx = curLowQ ? 92 : 120;

      drawCustomPixelAnimKey(ctx, sp, effectiveKey, cx, bottomY, tSec, drawSizePx, true, false, {
        flipXOverride: curFacingLeft
          ? !(sp.dirAnims?.[effectiveKey]?.flipX ?? false)
          : undefined,
        holdLastFrame,
        elapsedSec: useElapsed,
      });
    };

    // Draw first frame immediately
    drawTick(performance.now());
    return subscribeBattleTicker(drawTick);
  }, []);

  const canvasRes = lowQuality ? 224 : 288;

  return (
    <div className={`relative overflow-visible pointer-events-none ${className}`}>
      {/* Strictly 1:1 aspect-square oversized bleed centered on feet so sprites NEVER squish (gepeng) or clip */}
      <canvas
        ref={canvasRef}
        width={canvasRes}
        height={canvasRes}
        className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 h-[200%] aspect-square max-w-none"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
});
