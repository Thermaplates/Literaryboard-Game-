import { useEffect, useState } from 'react';
import {
  findCardInFactions,
  type FactionDefinition,
  type GameEvent,
} from '@aetherboard/shared';

interface MythicCutInOverlayProps {
  event: GameEvent | null;
  factionsSnapshot: Record<string, FactionDefinition>;
  fxEnabled: boolean;
}

interface CutInPayload {
  id: string;
  title: string;
  subtitle: string;
  artUrl?: string;
  accent: string;
  tag: string;
}

function extractCutIn(
  event: GameEvent | null,
  factionsSnapshot: Record<string, FactionDefinition>
): CutInPayload | null {
  if (!event || event.kind === 'system') return null;
  const text = `${event.title} ${event.subtitle}`.toLowerCase();
  const isChaosMode = text.includes('chaos mode');
  const isTrueDmg = text.includes('true damage scorch');
  const isSunclair = text.includes('sunclair');
  const isChrono = text.includes('chronobreak');
  const isLastStand = text.includes('last stand') && text.includes('2000');
  const isShuten = text.includes('pembantaian') || text.includes('shuten');
  const isLoreBond = text.includes('ikatan lore') || text.includes('rival lore') || text.includes('ikatan eldritch');
  const isNullOrGod = text.includes('the null') || text.includes('there is no god');

  if (
    !isChaosMode &&
    !isTrueDmg &&
    !isSunclair &&
    !isChrono &&
    !isLastStand &&
    !isShuten &&
    !isLoreBond &&
    !isNullOrGod
  ) {
    return null;
  }

  const resolved = event.cardId
    ? findCardInFactions(factionsSnapshot, event.cardId)
    : null;

  const tag = isChaosMode
    ? 'CHAOS MODE'
    : isTrueDmg
      ? 'TRUE DAMAGE 5000'
      : isSunclair
        ? 'SINCLAIR SOLAR'
        : isChrono
          ? 'CHRONOBREAK'
          : isLastStand
            ? 'LAST STAND OVERDRIVE'
            : isLoreBond
              ? 'LORE RESONANCE'
              : isNullOrGod
                ? 'COSMIC APEX'
                : 'MYTHIC SKILL';

  const accent = isChaosMode
    ? '#A855F7'
    : isTrueDmg || isLastStand || isShuten
      ? '#EF4444'
      : isSunclair
        ? '#FACC15'
        : isChrono
          ? '#38BDF8'
          : '#D4A351';

  return {
    id: event.id,
    title: event.title,
    subtitle: event.subtitle,
    artUrl: resolved?.card.artImageUrl,
    accent,
    tag,
  };
}

export function MythicCutInOverlay({
  event,
  factionsSnapshot,
  fxEnabled,
}: MythicCutInOverlayProps) {
  const [active, setActive] = useState<CutInPayload | null>(null);

  useEffect(() => {
    if (!fxEnabled) return;
    const payload = extractCutIn(event, factionsSnapshot);
    if (!payload) return;
    setActive(payload);
    const t = window.setTimeout(() => {
      setActive((prev) => (prev?.id === payload.id ? null : prev));
    }, 1450);
    return () => window.clearTimeout(t);
  }, [event, factionsSnapshot, fxEnabled]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 z-[75] flex justify-center px-3 select-none">
      <div
        className="relative w-full max-w-xl overflow-hidden rounded-xl border-y-2 bg-[#0E0B0C]/92 backdrop-blur-sm shadow-[0_0_40px_rgba(0,0,0,0.9)] animate-reveal-pop"
        style={{
          borderColor: active.accent,
          boxShadow: `0 0 28px ${active.accent}55, 0 12px 32px rgba(0,0,0,0.85)`,
        }}
      >
        <div
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            background: `linear-gradient(105deg, ${active.accent}55 0%, transparent 48%, ${active.accent}33 100%)`,
          }}
        />
        <div className="relative z-10 flex items-center gap-3 px-4 py-2.5">
          {active.artUrl && (
            <div
              className="w-14 h-16 sm:w-16 sm:h-20 rounded-lg overflow-hidden border-2 shrink-0 shadow-lg"
              style={{ borderColor: active.accent }}
            >
              <img
                src={active.artUrl}
                alt={active.title}
                className="w-full h-full object-cover"
                draggable={false}
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <span
              className="inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#0E0B0C]"
              style={{ backgroundColor: active.accent }}
            >
              {active.tag}
            </span>
            <div className="mt-1 font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-tight truncate">
              {active.title}
            </div>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#E5E0D8]/90 line-clamp-2">
              {active.subtitle}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
