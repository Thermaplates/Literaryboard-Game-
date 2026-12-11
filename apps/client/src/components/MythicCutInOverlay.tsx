import { useEffect, useRef, useState } from 'react';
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
        ? 'SUNCLAIR SOLAR'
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
    ? '#9B6B9E'
    : isTrueDmg || isLastStand || isShuten
      ? '#A3312E'
      : isSunclair
        ? '#C9A66B'
        : isChrono
          ? '#6E9BB3'
          : '#C9A66B';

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
  const lastSeenIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!fxEnabled) {
      setActive(null);
      return;
    }
    if (!event || lastSeenIdRef.current === event.id) return;
    lastSeenIdRef.current = event.id;
    const payload = extractCutIn(event, factionsSnapshot);
    if (!payload) return;
    setActive(payload);
  }, [event, factionsSnapshot, fxEnabled]);

  useEffect(() => {
    if (!active) return;
    const currentId = active.id;
    const t = window.setTimeout(() => {
      setActive((prev) => (prev?.id === currentId ? null : prev));
    }, 1450);
    return () => window.clearTimeout(t);
  }, [active?.id]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 z-[75] flex justify-center px-3 select-none">
      <div
        className="relative w-full max-w-xl overflow-hidden rounded-[2px] border-y bg-[#12100F]/96 shadow-[0_14px_38px_rgba(0,0,0,0.88)] animate-reveal-pop"
        style={{
          borderColor: active.accent,
        }}
      >
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            background: `linear-gradient(105deg, ${active.accent}44 0%, transparent 52%, ${active.accent}22 100%)`,
          }}
        />
        <div className="relative z-10 flex items-center gap-3 px-4 py-2.5">
          {active.artUrl && (
            <div
              className="w-14 h-16 sm:w-16 sm:h-20 rounded-[2px] overflow-hidden border shrink-0 shadow-md"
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
              className="inline-block rounded-[2px] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#11100F]"
              style={{ backgroundColor: active.accent }}
            >
              {active.tag}
            </span>
            <div className="mt-1 font-gothic text-lg sm:text-2xl text-[#EFE6D5] leading-tight truncate">
              {active.title}
            </div>
            <p className="mt-0.5 font-quill italic text-xs sm:text-sm text-[#D9D2C5]/90 line-clamp-2">
              {active.subtitle}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
