import { useEffect, useRef } from 'react';
import type { PixelSpriteAnimKey, PixelSpriteAsset } from '@aetherboard/shared';
import { drawCustomPixelAnimKey } from './pixelSpriteAtlas';

interface BattlePixelUnitCanvasProps {
  sprite: PixelSpriteAsset;
  animKey: PixelSpriteAnimKey;
  /** Monotonic event trigger (e.g. VFX seq) so spamming the same action restarts the one-shot animation cleanly. */
  triggerKey?: number;
  facingLeft?: boolean;
  className?: string;
}

const ONE_SHOT_KEYS = new Set<PixelSpriteAnimKey>([
  'battle_attack',
  'battle_skill',
  'battle_buff',
  'battle_hit',
]);

/** Crisp 60 FPS Battle Arena Pixel Sprite Renderer:
 *  - battle_idle loops smoothly
 *  - battle_attack / battle_skill / battle_buff / battle_hit play ONCE per triggerKey and return to battle_idle
 *  - battle_dead plays ONCE and holds the last frame
 */
export function BattlePixelUnitCanvas({
  sprite,
  animKey,
  triggerKey = 0,
  facingLeft = false,
  className = 'w-full h-full',
}: BattlePixelUnitCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStartedAtRef = useRef<number>(performance.now());

  useEffect(() => {
    animStartedAtRef.current = performance.now();
  }, [animKey, triggerKey]);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      raf = window.requestAnimationFrame(render);
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.round(w / 2);
      const bottomY = Math.round(h * 0.94);

      // Soft RPG ground shadow beneath feet
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 50, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      const tSec = now / 1000;
      const elapsedSec = Math.max(0, (now - animStartedAtRef.current) / 1000);

      let effectiveKey: PixelSpriteAnimKey = animKey;
      let useElapsed: number | undefined = undefined;
      let holdLastFrame = false;

      if (animKey === 'battle_dead') {
        holdLastFrame = true;
        useElapsed = elapsedSec;
      } else if (ONE_SHOT_KEYS.has(animKey)) {
        const animCfg = sprite.dirAnims?.[animKey];
        const frameCount = animCfg?.frames?.length ?? 0;
        const fps = Math.max(1, animCfg?.fps || sprite.fps || 7);
        const durationSec = frameCount > 0 ? frameCount / fps : 0.45;
        if (elapsedSec >= durationSec) {
          // One-shot action finished: smoothly return to battle_idle so it NEVER repeats!
          effectiveKey = 'battle_idle';
        } else {
          useElapsed = elapsedSec;
        }
      }

      drawCustomPixelAnimKey(ctx, sprite, effectiveKey, cx, bottomY, tSec, 192, true, false, {
        flipXOverride: facingLeft
          ? !(sprite.dirAnims?.[effectiveKey]?.flipX ?? false)
          : undefined,
        holdLastFrame,
        elapsedSec: useElapsed,
      });
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [animKey, triggerKey, facingLeft, sprite]);

  return (
    <div className={`relative overflow-visible pointer-events-none ${className}`}>
      {/* 2x oversized canvas bleed centered on feet so huge scales, wings & weapon swings NEVER clip */}
      <canvas
        ref={canvasRef}
        width={464}
        height={464}
        className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 w-[200%] h-[200%] max-w-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.92)]"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}
