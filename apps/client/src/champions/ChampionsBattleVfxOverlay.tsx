import { useMemo } from 'react';
import {
  resolveVfxPresetFromLibrary,
  type ChampionCombatVfxEvent,
  type ChampionSkillCard,
} from '@aetherboard/shared';
import { Crown } from 'lucide-react';
import { useVfxLibrary } from '../contexts/VfxLibraryContext';
import { UnifiedVfxStage } from '../vfx/UnifiedVfxStage';
import type { VfxBurstRequest } from '../vfx/vfxEngineTypes';

export interface ActiveChampionVfx {
  event: ChampionCombatVfxEvent;
  startedAt: number;
}

interface Point {
  x: number;
  y: number;
}

interface ChampionsDragArrowOverlayProps {
  origin: Point;
  pointer: Point;
  card: ChampionSkillCard;
  resolvedTargetPoints: Point[];
  isSelfOrAlly: boolean;
  isValidDrop: boolean;
  dropHint: string;
}

function buildQuadraticCurve(from: Point, to: Point): {
  d: string;
  angleDeg: number;
  ctrl: Point;
} {
  const dx = to.x - from.x;
  const arcLift = Math.max(54, Math.min(180, Math.hypot(dx, to.y - from.y) * 0.25));
  const ctrl: Point = {
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - arcLift,
  };
  const d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  const angleDeg = (Math.atan2(to.y - ctrl.y, to.x - ctrl.x) * 180) / Math.PI;
  return { d, angleDeg, ctrl };
}

export function ChampionsDragArrowOverlay({
  origin,
  pointer,
  card,
  resolvedTargetPoints,
  isSelfOrAlly,
  isValidDrop,
  dropHint,
}: ChampionsDragArrowOverlayProps) {
  const strokeColor = !isValidDrop
    ? '#FDE68A'
    : isSelfOrAlly
      ? card.category === 'defend'
        ? '#38BDF8'
        : '#34D399'
      : card.isPowerCard
        ? '#FACC15'
        : card.category === 'spell'
          ? '#C084FC'
          : '#FB7185';

  const glowColor = !isValidDrop
    ? 'rgba(253,230,138,0.45)'
    : isSelfOrAlly
      ? card.category === 'defend'
        ? 'rgba(56,189,248,0.75)'
        : 'rgba(52,211,153,0.75)'
      : card.isPowerCard
        ? 'rgba(250,204,21,0.85)'
        : 'rgba(251,113,133,0.8)';

  const targets: Point[] =
    resolvedTargetPoints.length > 0 ? resolvedTargetPoints : [pointer];

  const pillLeft =
    typeof window !== 'undefined'
      ? Math.max(120, Math.min(window.innerWidth - 120, pointer.x))
      : pointer.x;
  const pillTop = Math.max(58, pointer.y - 46);

  return (
    <div className="fixed inset-0 z-40 pointer-events-none overflow-hidden">
      <svg className="w-full h-full">
        <defs>
          <filter id="champ-arrow-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={glowColor} />
          </filter>
        </defs>

        {/* Subtle card origin pulse */}
        <circle
          cx={origin.x}
          cy={origin.y}
          r={10}
          fill={strokeColor}
          fillOpacity={0.25}
          stroke={strokeColor}
          strokeWidth={2}
        />

        {targets.map((pt, idx) => {
          const { d, angleDeg } = buildQuadraticCurve(origin, pt);
          const lockedTarget = resolvedTargetPoints.length > 0;
          return (
            <g key={`arrow_${idx}`} filter="url(#champ-arrow-glow)">
              {/* Outer soft beam */}
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeOpacity={isValidDrop ? 0.35 : 0.18}
                strokeWidth={card.isPowerCard ? 9 : 6}
                strokeLinecap="round"
              />
              {/* Animated directional dashes */}
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth={card.isPowerCard ? 4 : 3}
                strokeLinecap="round"
                className="champ-arrow-flow"
              />
              {/* Rotating Arrowhead */}
              <g transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}>
                <polygon
                  points="4,0 -14,-8 -10,0 -14,8"
                  fill={strokeColor}
                  stroke="#0D0B0B"
                  strokeWidth={1.2}
                />
              </g>
              {lockedTarget && (
                <g transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`}>
                  <circle
                    r={22}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    opacity={0.9}
                  />
                  <circle r={5} fill={strokeColor} opacity={0.95} />
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Drop Hint Pill near cursor */}
      <div
        style={{ left: pillLeft, top: pillTop }}
        className={`absolute -translate-x-1/2 px-3 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider whitespace-nowrap shadow-xl ${
          isValidDrop
            ? isSelfOrAlly
              ? 'bg-[#0F2429]/95 border-[#38BDF8] text-[#E0F2FE]'
              : card.isPowerCard
                ? 'bg-[#36240B]/95 border-[#FACC15] text-[#FEF08A]'
                : 'bg-[#3B1014]/95 border-[#FB7185] text-[#FFE4E6]'
            : 'bg-[#171413]/90 border-[#C9A66B]/60 text-[#F4D98B]'
        }`}
      >
        {dropHint}
      </div>
    </div>
  );
}

interface ChampionsActiveVfxOverlayProps {
  activeEvents: ActiveChampionVfx[];
  getUnitCenter: (
    side: 'hero' | 'enemy',
    id: string,
    verticalAnchor?: 'center' | 'feet' | 'head'
  ) => Point | null;
  graphicsQuality: 'low' | 'medium' | 'full';
  clearKey?: number;
}

export function ChampionsActiveVfxOverlay({
  activeEvents,
  getUnitCenter,
  graphicsQuality,
  clearKey,
}: ChampionsActiveVfxOverlayProps) {
  const vfxLibrary = useVfxLibrary();

  const bursts = useMemo<VfxBurstRequest[]>(() => {
    const out: VfxBurstRequest[] = [];
    for (const active of activeEvents) {
      const ev = active.event;
      const preset = resolveVfxPresetFromLibrary(vfxLibrary, {
        presetId: ev.vfxPresetId,
        effectKey: ev.kind,
        fallbackPresetId:
          ev.kind === 'ultimate'
            ? 'vfx_excalibur_combo'
            : ev.kind === 'enemy_aoe'
              ? 'vfx_enemy_cataclysm'
              : ev.kind === 'enemy_attack'
                ? 'vfx_enemy_rend'
                : 'vfx_golden_slash',
      });

      const verticalAnchor: 'center' | 'feet' | 'head' =
        preset.verticalAnchor ??
        (preset.shape === 'arcane_sigil' ||
        preset.shape === 'shockwave_ring' ||
        preset.shape === 'void_vortex'
          ? 'feet'
          : 'center');

      const targets: Point[] = [];
      for (const tid of ev.targetIds) {
        const pt = getUnitCenter(ev.targetSide, tid, verticalAnchor);
        if (pt) targets.push(pt);
      }
      const actorPt = getUnitCenter(ev.actorSide, ev.actorId, verticalAnchor);
      const from = actorPt ?? targets[0];
      if (!from) continue;

      const resolvedTargets = targets.length > 0 ? targets : [from];

      out.push({
        id: ev.id,
        preset,
        from,
        targets: resolvedTargets,
        label: ev.label,
        isUltimate: ev.isUltimate || ev.kind === 'ultimate',
      });
    }
    return out;
  }, [activeEvents, getUnitCenter, vfxLibrary]);

  const latestUlt = [...activeEvents]
    .reverse()
    .find((a) => a.event.isUltimate || a.event.kind === 'ultimate');

  const isMobileTouch = useMemo(
    () =>
      typeof window !== 'undefined' &&
      (window.innerWidth <= 900 || window.matchMedia?.('(pointer: coarse)').matches),
    []
  );
  const effectiveGfxQuality = isMobileTouch ? 'low' : graphicsQuality;

  return (
    <>
      <UnifiedVfxStage
        bursts={bursts}
        graphicsQuality={effectiveGfxQuality}
        containerMode="fixed"
        className="z-[45]"
        clearKey={clearKey}
      />

      {/* Brief Ancient-Gods Ultimate Callout Banner */}
      {latestUlt && (
        <div
          key={latestUlt.event.id}
          className="pointer-events-none fixed top-20 left-1/2 z-40 px-5 py-2 rounded-sm border-2 border-[#FACC15] bg-gradient-to-r from-[#281113]/95 via-[#43191A]/95 to-[#281113]/95 shadow-[0_0_32px_rgba(250,204,21,0.5)] animate-champ-ult-callout flex items-center gap-2"
        >
          <Crown className="w-4 h-4 text-[#FACC15] shrink-0" />
          <span className="font-gothic text-lg sm:text-xl text-[#FFFDF7] tracking-wide">
            {latestUlt.event.label}
          </span>
          <Crown className="w-4 h-4 text-[#FACC15] shrink-0" />
        </div>
      )}
    </>
  );
}
