import React, { useEffect, useRef } from 'react';
import {
  Check,
  Compass,
  Crown,
  Flame,
  Coins,
  Leaf,
  Biohazard,
  Sparkles,
  Store,
  Sword,
  Skull,
  ShieldAlert,
  Archive,
} from 'lucide-react';
import {
  CHAMPION_RUN_PASSIVES,
  NODE_DISPLAY_META,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ExpeditionNodeType,
} from '@aetherboard/shared';

interface ExpeditionTimelineBarProps {
  state: ChampionRoomState;
  me?: ChampionPlayerState;
}

function getNodeIcon(type: ExpeditionNodeType, className: string) {
  switch (type) {
    case 'elite':
      return <ShieldAlert className={className} />;
    case 'campfire':
      return <Flame className={className} />;
    case 'merchant':
      return <Store className={className} />;
    case 'rune_forge':
      return <Sparkles className={className} />;
    case 'event':
      return <Compass className={className} />;
    case 'mid_boss':
      return <Skull className={className} />;
    case 'boss':
      return <Crown className={className} />;
    default:
      return <Sword className={className} />;
  }
}

export const ExpeditionTimelineBar: React.FC<ExpeditionTimelineBarProps> = ({
  state,
  me,
}) => {
  const exp = state.expedition;
  const activeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [exp?.currentStage, state.phase]);

  if (!exp) return null;

  const passiveMetas = (me?.runPassiveIds ?? [])
    .map((id) => CHAMPION_RUN_PASSIVES.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const burnedCount = me?.burnedPile?.length ?? 0;

  return (
    <div className="relative z-20 shrink-0 h-[40px] border-b border-white/10 bg-[#0D0B12]/95 px-3 flex items-center justify-between gap-3">
      {/* Left: Stage Progress Label + Horizontal Timeline */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div className="shrink-0 flex items-center gap-1.5 rounded bg-[#18141E] border border-[#C5A059]/30 px-2 py-0.5">
          <span className="text-[10px] font-display uppercase tracking-wider text-[#C5A059]">
            Tahap
          </span>
          <span className="text-xs font-mono font-bold text-[#F4D98B]">
            {exp.currentStage}/{exp.totalStages}
          </span>
        </div>

        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar py-0.5">
          <div className="flex items-center gap-1 min-w-max pr-2">
            {exp.timeline.map((entry, idx) => {
              const isCurrent = entry.status === 'current';
              const isCleared = entry.status === 'cleared';
              const isBoss = entry.nodeType === 'boss' || entry.nodeType === 'mid_boss';
              const isSafe =
                entry.nodeType === 'campfire' ||
                entry.nodeType === 'merchant' ||
                entry.nodeType === 'rune_forge';
              const meta = NODE_DISPLAY_META[entry.nodeType];

              let nodeStyle =
                'bg-[#15121B] border-white/10 text-zinc-500';
              if (isCleared) {
                nodeStyle =
                  'bg-[#11241B] border-[#34D399]/50 text-[#6EE7B7]';
              } else if (isCurrent) {
                nodeStyle =
                  'bg-[#2D2110] border-[#F4D98B] text-[#F4D98B] shadow-[0_0_8px_rgba(244,217,139,0.28)] scale-105';
              } else if (isBoss) {
                nodeStyle =
                  'bg-[#261116] border-[#F43F5E]/40 text-[#FDA4AF]';
              } else if (isSafe) {
                nodeStyle =
                  'bg-[#102026] border-[#38BDF8]/30 text-[#7DD3FC]';
              }

              return (
                <React.Fragment key={entry.stage}>
                  {idx > 0 && (
                    <div
                      className={`h-[1.5px] w-2.5 shrink-0 ${
                        isCleared || isCurrent ? 'bg-[#C5A059]/60' : 'bg-white/10'
                      }`}
                    />
                  )}
                  <div
                    ref={isCurrent ? activeRef : undefined}
                    title={`Stage ${entry.stage}: ${entry.label || meta.title} (${entry.status})`}
                    className={`relative h-[24px] min-w-[24px] px-1 rounded border flex items-center justify-center gap-0.5 text-[10px] font-mono transition-all shrink-0 ${nodeStyle}`}
                  >
                    {isCleared ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      getNodeIcon(entry.nodeType, 'w-3 h-3')
                    )}
                    <span className="text-[9px] leading-none">{entry.stage}</span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Run Resources & Passives */}
      <div className="shrink-0 flex items-center gap-1.5 text-[11px] font-mono">
        <div
          title="Gold Ekspedisi (untuk Pasar Pengembara)"
          className="flex items-center gap-1 rounded bg-[#231B0E] border border-[#FACC15]/35 px-2 py-0.5 text-[#FDE047]"
        >
          <Coins className="w-3 h-3" />
          <span>{me?.gold ?? 0}</span>
        </div>

        <div
          title="Earth Essence (untuk kartu biaya Essence)"
          className="flex items-center gap-1 rounded bg-[#0E241C] border border-[#34D399]/35 px-2 py-0.5 text-[#6EE7B7]"
        >
          <Leaf className="w-3 h-3" />
          <span>{me?.essence ?? 0}</span>
        </div>

        {(me?.poisonStacks ?? 0) > 0 && (
          <div
            title="Tumpukan Poison Diri (5 stack per biaya Poison)"
            className="flex items-center gap-1 rounded bg-[#1B290E] border border-[#A3E635]/40 px-2 py-0.5 text-[#BEF264]"
          >
            <Biohazard className="w-3 h-3" />
            <span>{me?.poisonStacks}</span>
          </div>
        )}

        {burnedCount > 0 && (
          <div
            title={`${burnedCount} kartu terbakar di ekspedisi ini`}
            className="hidden sm:flex items-center gap-1 rounded bg-[#241315] border border-[#FB7185]/30 px-2 py-0.5 text-[#FDA4AF]"
          >
            <Archive className="w-3 h-3" />
            <span>{burnedCount} Burn</span>
          </div>
        )}

        {passiveMetas.length > 0 && (
          <div className="hidden md:flex items-center gap-1 pl-1 border-l border-white/10">
            {passiveMetas.slice(0, 4).map((p) => (
              <span
                key={p.id}
                title={`${p.name}: ${p.description}`}
                className="rounded px-1.5 py-0.5 text-[10px] border bg-[#15121D] cursor-help"
                style={{ borderColor: `${p.color}66`, color: p.color }}
              >
                {p.name.split(' ')[0]}
              </span>
            ))}
            {passiveMetas.length > 4 && (
              <span className="text-[10px] text-zinc-400">
                +{passiveMetas.length - 4}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
