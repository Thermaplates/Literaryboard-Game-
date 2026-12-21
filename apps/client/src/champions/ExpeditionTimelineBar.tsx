import React, { useEffect, useRef } from 'react';
import {
  Archive,
  Biohazard,
  Check,
  Coins,
  Compass,
  Crown,
  Flame,
  Leaf,
  ShieldAlert,
  Skull,
  Sparkles,
  Store,
  Sword,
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
    case 'late_boss':
      return <Flame className={className} />;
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
    <div className="champ-ls-timeline relative z-20 shrink-0 h-[30px] sm:h-[36px] border-b border-[#C9A66B]/35 bg-[#120F0F]/95 safe-x-pad px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2.5">
      {/* Left: Stage Progress Plaque + Horizontal Timeline */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
        <div className="shrink-0 flex items-center gap-1 sm:gap-1.5 rounded-sm bg-[#1B1513] border border-[#C9A66B]/45 px-1.5 sm:px-2 py-0.5">
          <span className="hidden sm:inline text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]">
            Tahap
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono font-bold text-[#F4D98B]">
            {exp.currentStage}/{exp.totalStages}
          </span>
        </div>

        <div className="flex-1 min-w-0 overflow-x-auto slim-scroll">
          <div className="flex items-center gap-0.5 min-w-max pr-1">
            {exp.timeline.map((entry, idx) => {
              const isCurrent = entry.status === 'current';
              const isCleared = entry.status === 'cleared';
              const isMidBoss = entry.nodeType === 'mid_boss';
              const isLateBoss = entry.nodeType === 'late_boss';
              const isFinalBoss = entry.nodeType === 'boss';
              const isSafe =
                entry.nodeType === 'campfire' ||
                entry.nodeType === 'merchant' ||
                entry.nodeType === 'rune_forge';
              const meta = NODE_DISPLAY_META[entry.nodeType];

              let nodeStyle =
                'bg-[#171312] border-[#3C332B] text-[#EFE6D5]/45';
              if (isCleared) {
                nodeStyle =
                  'bg-[#14261B] border-[#4ADE80]/45 text-[#86EFAC]';
              } else if (isCurrent) {
                nodeStyle =
                  'bg-[#332212] border-[#F4D98B] text-[#FFFDF7] shadow-[0_0_8px_rgba(244,217,139,0.3)]';
              } else if (isFinalBoss) {
                nodeStyle =
                  'bg-[#321114] border-[#F43F5E]/70 text-[#FDA4AF]';
              } else if (isLateBoss) {
                nodeStyle =
                  'bg-[#301E0F] border-[#F59E0B]/70 text-[#FCD34D]';
              } else if (isMidBoss) {
                nodeStyle =
                  'bg-[#25132B] border-[#C084FC]/65 text-[#E9D5FF]';
              } else if (isSafe) {
                nodeStyle =
                  'bg-[#112028] border-[#60A5FA]/40 text-[#93C5FD]';
              }

              return (
                <React.Fragment key={entry.stage}>
                  {idx > 0 && (
                    <div
                      className={`h-[1.5px] w-2 shrink-0 ${
                        isCleared || isCurrent ? 'bg-[#C9A66B]/70' : 'bg-[#3C332B]/75'
                      }`}
                    />
                  )}
                  <div
                    ref={isCurrent ? activeRef : undefined}
                    title={`Tahap ${entry.stage}: ${entry.label || meta.title} (${entry.status})`}
                    className={`relative h-[22px] min-w-[22px] px-1 rounded-sm border flex items-center justify-center gap-0.5 text-[9px] font-mono transition-colors shrink-0 ${nodeStyle}`}
                  >
                    {isCleared ? (
                      <Check className="w-2.5 h-2.5" />
                    ) : (
                      getNodeIcon(entry.nodeType, 'w-2.5 h-2.5')
                    )}
                    <span className="text-[8.5px] leading-none">{entry.stage}</span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Run Resources & Compact Passive Seals */}
      <div className="shrink-0 flex items-center gap-1 sm:gap-1.5 text-[9.5px] sm:text-[10px] font-mono">
        <div
          title="Gold Ekspedisi (Pasar Pengembara)"
          className="flex items-center gap-1 rounded-sm bg-[#231A0F] border border-[#C9A66B]/55 px-1.5 py-0.5 text-[#FDE047]"
        >
          <Coins className="w-3 h-3" />
          <span>{me?.gold ?? 0}</span>
        </div>

        <div
          title="Earth Essence (untuk kartu biaya Essence)"
          className="flex items-center gap-1 rounded-sm bg-[#10241A] border border-[#4ADE80]/40 px-1.5 py-0.5 text-[#86EFAC]"
        >
          <Leaf className="w-3 h-3" />
          <span>{me?.essence ?? 0}</span>
        </div>

        {(me?.poisonStacks ?? 0) > 0 && (
          <div
            title="Poison Diri (5 stack per biaya Poison)"
            className="flex items-center gap-1 rounded-sm bg-[#1B2610] border border-[#A3E635]/45 px-1.5 py-0.5 text-[#D9F99D]"
          >
            <Biohazard className="w-3 h-3" />
            <span>{me?.poisonStacks}</span>
          </div>
        )}

        {burnedCount > 0 && (
          <div
            title={`${burnedCount} kartu terbakar di ekspedisi ini`}
            className="hidden sm:flex items-center gap-1 rounded-sm bg-[#281316] border border-[#F43F5E]/40 px-1.5 py-0.5 text-[#FDA4AF]"
          >
            <Archive className="w-3 h-3" />
            <span>{burnedCount}</span>
          </div>
        )}

        {passiveMetas.length > 0 && (
          <div className="hidden md:flex items-center gap-1 pl-1 border-l border-[#C9A66B]/25">
            {passiveMetas.slice(0, 3).map((p) => (
              <span
                key={p.id}
                title={`${p.name}: ${p.description}`}
                className="rounded-sm px-1.5 py-0.5 text-[9px] font-display uppercase border bg-[#191413] cursor-help"
                style={{ borderColor: `${p.color}66`, color: p.color }}
              >
                {p.name.split(' ')[0]}
              </span>
            ))}
            {passiveMetas.length > 3 && (
              <span className="text-[9px] text-[#C9A66B]">
                +{passiveMetas.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
