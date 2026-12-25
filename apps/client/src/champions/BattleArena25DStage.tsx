import { memo, useEffect, useMemo, useRef } from 'react';
import {
  DEFAULT_BATTLE_ARENAS,
  type BattleArenaConfig,
} from '@aetherboard/shared';

interface BattleArena25DStageProps {
  arena?: BattleArenaConfig;
  fallbackBgUrl?: string;
  lowQuality?: boolean;
  /** Optional preview mode for Admin Studio */
  previewMode?: boolean;
  /** Optional normalized pointer offset (-1..1) from parent container for interactive parallax */
  parallaxInput?: { x: number; y: number };
}

const PARTICLE_SEEDS = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  leftPct: ((i * 37 + 11) % 94) + 3,
  topPct: ((i * 53 + 7) % 82) + 6,
  size: 2 + (i % 4),
  delaySec: (i * 0.43) % 4.2,
  durSec: 3.6 + (i % 5) * 0.9,
}));

export const BattleArena25DStage = memo(function BattleArena25DStage({
  arena,
  fallbackBgUrl,
  lowQuality = false,
  previewMode = false,
  parallaxInput,
}: BattleArena25DStageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const cfg: BattleArenaConfig = useMemo(() => {
    const base = arena ?? DEFAULT_BATTLE_ARENAS[0];
    return {
      ...base,
      backdropUrl: base.backdropUrl || fallbackBgUrl || '',
      midgroundUrl: base.midgroundUrl || '',
      horizonPct: Math.max(28, Math.min(72, base.horizonPct ?? 46)),
      floorTiltDeg: Math.max(35, Math.min(74, base.floorTiltDeg ?? 58)),
      parallaxStrength: Math.max(0, Math.min(100, base.parallaxStrength ?? 35)),
      characterTiltDeg: Math.max(-18, Math.min(18, base.characterTiltDeg ?? 0)),
      floorPattern: base.floorPattern ?? 'runic_circle',
      vignetteOpacity:
        typeof base.vignetteOpacity === 'number'
          ? Math.max(0, Math.min(1, base.vignetteOpacity))
          : 0.65,
    };
  }, [arena, fallbackBgUrl]);

  const isTouchMobile = useMemo(
    () =>
      typeof window !== 'undefined' &&
      (window.innerWidth <= 900 || window.matchMedia?.('(pointer: coarse)').matches),
    []
  );
  const parallaxStrength = lowQuality || isTouchMobile ? 0 : (cfg.parallaxStrength ?? 35);
  const pAmp = (parallaxStrength / 100) * (previewMode ? 22 : 30);

  // Update CSS variables directly via rAF (ZERO React re-renders on mouse move!)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (parallaxInput) {
      el.style.setProperty('--px', String(parallaxInput.x));
      el.style.setProperty('--py', String(parallaxInput.y));
      return;
    }
    if (previewMode || parallaxStrength <= 0) {
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
      return;
    }

    let pendingX = 0;
    let pendingY = 0;
    let rafId = 0;
    const flush = () => {
      rafId = 0;
      if (rootRef.current) {
        rootRef.current.style.setProperty('--px', pendingX.toFixed(3));
        rootRef.current.style.setProperty('--py', pendingY.toFixed(3));
      }
    };
    const onMove = (e: PointerEvent) => {
      pendingX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pendingY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [previewMode, parallaxStrength, parallaxInput]);

  const horizonPct = cfg.horizonPct ?? 46;
  const tiltDeg = cfg.floorTiltDeg ?? 58;
  const gridColor = cfg.floorGridColor || '#C9A66B';
  const floorBg = cfg.floorPrimaryColor || '#191313';
  const glowColor = cfg.horizonGlowColor || '#B45309';

  const floorBackgroundStyle = useMemo((): React.CSSProperties => {
    if (cfg.floorTextureUrl) {
      return {
        backgroundColor: floorBg,
        backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.12) 28%, rgba(0,0,0,0.35) 100%), url("${cfg.floorTextureUrl}")`,
        backgroundSize: '100% 100%, 150px 150px',
        backgroundRepeat: 'no-repeat, repeat',
        backgroundPosition: 'center, center',
      };
    }

    if (cfg.floorPattern === 'hex_tiles') {
      return {
        backgroundColor: floorBg,
        backgroundImage: `
          linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, transparent 32%, rgba(0,0,0,0.5) 100%),
          repeating-linear-gradient(60deg, ${gridColor}26 0px, ${gridColor}26 1px, transparent 1px, transparent 42px),
          repeating-linear-gradient(-60deg, ${gridColor}26 0px, ${gridColor}26 1px, transparent 1px, transparent 42px),
          repeating-linear-gradient(0deg, ${gridColor}1a 0px, ${gridColor}1a 1px, transparent 1px, transparent 42px)
        `,
      };
    }

    if (cfg.floorPattern === 'clean') {
      return {
        backgroundColor: floorBg,
        backgroundImage: `
          linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, transparent 35%, rgba(0,0,0,0.55) 100%),
          radial-gradient(ellipse at 50% 25%, ${glowColor}2e 0%, transparent 65%)
        `,
      };
    }

    // stone_grid & runic_circle
    return {
      backgroundColor: floorBg,
      backgroundImage: `
        linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.12) 30%, rgba(0,0,0,0.52) 100%),
        repeating-linear-gradient(90deg, ${gridColor}30 0px, ${gridColor}30 1.5px, transparent 1.5px, transparent 68px),
        repeating-linear-gradient(0deg, ${gridColor}28 0px, ${gridColor}28 1.5px, transparent 1.5px, transparent 58px)
      `,
    };
  }, [cfg.floorPattern, cfg.floorTextureUrl, floorBg, glowColor, gridColor]);

  const skyAmpX = (pAmp * 0.35).toFixed(1);
  const skyAmpY = (pAmp * 0.2).toFixed(1);
  const midAmpX = (pAmp * 0.8).toFixed(1);
  const midAmpY = (pAmp * 0.32).toFixed(1);
  const floorAmpX = (pAmp * 0.25).toFixed(1);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ '--px': 0, '--py': 0 } as React.CSSProperties}
    >
      {/* 1. Far Sky / Panoramic Backdrop (Slow Parallax Layer) */}
      <div
        className="absolute -inset-x-10 -top-4"
        style={{
          height: `${horizonPct + 14}%`,
          background: `linear-gradient(to bottom, ${cfg.skyTopColor}, ${cfg.skyBottomColor})`,
          transform:
            parallaxStrength > 0
              ? `translate3d(calc(var(--px) * -${skyAmpX}px), calc(var(--py) * -${skyAmpY}px), 0) scale(1.06)`
              : undefined,
        }}
      >
        {cfg.backdropUrl ? (
          <img
            src={cfg.backdropUrl}
            alt={cfg.name}
            decoding="async"
            className="w-full h-full object-cover object-center opacity-60"
          />
        ) : null}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to bottom, ${cfg.skyTopColor}80 0%, transparent 45%, ${cfg.skyBottomColor}f0 100%)`,
          }}
        />
      </div>

      {/* 1b. Midground Parallax Layer (Ruins / Pillars / Forest Silhouette) */}
      {cfg.midgroundUrl ? (
        <div
          className="absolute -inset-x-12"
          style={{
            top: `${Math.max(0, horizonPct - 36)}%`,
            height: `${previewMode ? 42 : 46}%`,
            transform:
              parallaxStrength > 0
                ? `translate3d(calc(var(--px) * -${midAmpX}px), calc(var(--py) * -${midAmpY}px), 0) scale(1.08)`
                : undefined,
          }}
        >
          <img
            src={cfg.midgroundUrl}
            alt="Midground"
            decoding="async"
            className="w-full h-full object-cover object-bottom opacity-85"
          />
        </div>
      ) : null}

      {/* 2. Horizon Atmospheric Rim Glow */}
      <div
        className="absolute inset-x-0 -translate-y-1/2"
        style={{
          top: `${horizonPct}%`,
          height: previewMode ? '90px' : '160px',
          background: `radial-gradient(ellipse 72% 55% at 50% 50%, ${glowColor}58 0%, ${glowColor}1a 48%, transparent 78%)`,
        }}
      />

      {/* 3. True 2.5D Perspective Floor Plane (Symmetrical Left & Right) */}
      <div
        className="absolute inset-x-0 bottom-0 overflow-hidden"
        style={{
          top: `${horizonPct}%`,
          perspective: previewMode ? '360px' : '640px',
          perspectiveOrigin: '50% 0%',
        }}
      >
        <div
          className="absolute left-1/2 -top-6 origin-top"
          style={{
            width: lowQuality ? '180%' : '230%',
            height: lowQuality ? '200%' : '250%',
            transform:
              parallaxStrength > 0
                ? `translateX(calc(-50% + var(--px) * -${floorAmpX}px)) rotateX(${tiltDeg}deg)`
                : `translateX(-50%) rotateX(${tiltDeg}deg)`,
            ...floorBackgroundStyle,
          }}
        >
          {/* Runic Dueling Circle on the 3D Floor */}
          {cfg.floorPattern === 'runic_circle' && (
            <div
              className="absolute left-1/2 top-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                width: previewMode ? '160px' : '420px',
                height: previewMode ? '160px' : '420px',
                border: `2px solid ${gridColor}55`,
                boxShadow: lowQuality
                  ? undefined
                  : `0 0 28px ${glowColor}30, inset 0 0 24px ${glowColor}24`,
              }}
            >
              <div
                className="absolute inset-5 rounded-full"
                style={{
                  border: `1px dashed ${gridColor}45`,
                }}
              />
            </div>
          )}

          {/* Center Frontline Clash Seam on the 3D Floor */}
          <div
            className="absolute left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2"
            style={{
              background: `linear-gradient(to bottom, transparent 0%, ${gridColor}66 35%, ${gridColor}20 100%)`,
            }}
          />

          {/* Symmetrical Ally (Left) & Enemy (Right) Tactical Ground Glows */}
          {!lowQuality && (
            <>
              <div
                className="absolute left-[39.5%] top-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  width: previewMode ? '140px' : '380px',
                  height: previewMode ? '80px' : '220px',
                  background:
                    'radial-gradient(ellipse, rgba(96,165,250,0.16) 0%, transparent 72%)',
                }}
              />
              <div
                className="absolute left-[60.5%] top-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  width: previewMode ? '140px' : '380px',
                  height: previewMode ? '80px' : '220px',
                  background:
                    'radial-gradient(ellipse, rgba(244,63,94,0.18) 0%, transparent 72%)',
                }}
              />
            </>
          )}
        </div>

        {/* Soft Horizon Seam Line */}
        <div
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(to right, transparent 5%, ${glowColor}88 50%, transparent 95%)`,
          }}
        />
      </div>

      {/* 4. Lightweight Atmospheric Particles (auto-disabled on Low Quality, 4 max on mobile) */}
      {!lowQuality && cfg.atmosphere !== 'none' && (
        <div className="absolute inset-0 overflow-hidden">
          {(isTouchMobile ? PARTICLE_SEEDS.slice(0, 4) : PARTICLE_SEEDS).map((p) => {
            const color =
              cfg.atmosphere === 'snow'
                ? '#E0F2FE'
                : cfg.atmosphere === 'void_motes'
                  ? '#D8B4FE'
                  : cfg.atmosphere === 'mist'
                    ? '#99F6E4'
                    : cfg.atmosphere === 'petals'
                      ? '#FDA4AF'
                      : '#FDBA74';
            return (
              <span
                key={p.id}
                className="absolute rounded-full animate-pulse"
                style={{
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: `${cfg.atmosphere === 'mist' ? p.size * 5 : p.size}px`,
                  height: `${cfg.atmosphere === 'mist' ? p.size * 2 : p.size}px`,
                  backgroundColor: color,
                  opacity: cfg.atmosphere === 'mist' ? 0.16 : 0.55,
                  animationDuration: `${p.durSec}s`,
                  animationDelay: `${p.delaySec}s`,
                }}
              />
            );
          })}
        </div>
      )}

      {/* 5. Cinematic Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 78% 72% at 50% 48%, transparent 42%, rgba(6,5,5,${cfg.vignetteOpacity ?? 0.65}) 100%)`,
        }}
      />
    </div>
  );
});
