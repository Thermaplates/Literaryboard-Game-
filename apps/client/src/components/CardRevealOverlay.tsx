import type { CSSProperties } from 'react';
import { EyeOff, Sparkles } from 'lucide-react';
import {
  ELEMENT_META,
  RARITY_META,
  type CardDefinition,
  type FactionDefinition,
  type GameEvent,
} from '@aetherboard/shared';
import { CardView } from './CardView';
import { CrimsonStar } from './GothicOrnaments';

interface CardRevealOverlayProps {
  event: GameEvent;
  card?: CardDefinition;
  faction?: FactionDefinition;
  fxEnabled: boolean;
  onDismiss: () => void;
}

export function CardRevealOverlay({
  event,
  card,
  faction,
  fxEnabled,
  onDismiss,
}: CardRevealOverlayProps) {
  const rarity = card?.rarity ?? 'common';
  const durationSec =
    rarity === 'mythic'
      ? '1.6s'
      : rarity === 'legendary'
        ? '1.5s'
        : rarity === 'rare'
          ? '1.35s'
          : '1.2s';
  const accentColor = card
    ? ELEMENT_META[card.element]?.color ?? '#D4A351'
    : '#7E2422';
  const rarityColor =
    rarity === 'mythic'
      ? '#F43F5E'
      : rarity === 'legendary'
        ? '#D4A351'
        : rarity === 'rare'
          ? RARITY_META.rare.color
          : accentColor;
  const isHighTier =
    rarity === 'rare' || rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';

  const revealVars = {
    '--reveal-duration': durationSec,
  } as CSSProperties;

  return (
    <div
      key={event.id}
      onClick={onDismiss}
      style={revealVars}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-[#141313]/72 cursor-pointer select-none overflow-hidden"
    >
      {/* Card Stage with 3D Flip */}
      <div
        className="relative flex items-center justify-center"
        style={{ perspective: '1000px' }}
      >
        {/* Single Lightweight Expanding Shockwave Ring around card */}
        {fxEnabled && (
          <div
            className="pointer-events-none absolute w-40 sm:w-48 aspect-[3/4] rounded-xl border-2 animate-shockwave-ring"
            style={{ borderColor: rarityColor }}
          />
        )}

        {/* Dual Counter-Racing Perimeter Aura on the Card */}
        {fxEnabled && isHighTier && (
          <div className="pointer-events-none absolute -inset-1.5 rounded-[4px] overflow-hidden opacity-85">
            <div className="w-full h-full rarity-arc-border" />
          </div>
        )}

        {/* 3D Y-Axis Flipping Card Wrapper */}
        <div className="relative w-36 sm:w-44 aspect-[3/4] animate-card-reveal-flip">
          {/* Card Back Face */}
          <div
            className="absolute inset-0 rounded-xl border-2 reveal-backface reveal-back-pattern flex flex-col items-center justify-center p-3 shadow-xl"
            style={{
              borderColor: rarityColor,
              transform: 'rotateY(180deg)',
            }}
          >
            <div className="w-12 h-12 rounded-full border border-[#D4A351]/60 bg-[#1B1515] flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-[#D4A351]" />
            </div>
            <div className="font-gothic text-sm text-[#FFFDF7] mt-2 tracking-wider">
              {event.kind === 'play_phantom'
                ? 'PHANTOM'
                : event.kind === 'null_summon'
                  ? 'OUTER NULL ∞'
                  : event.kind === 'eternal_loop'
                    ? 'LOOP ABADI ∞'
                    : 'LITERARY'}
            </div>
          </div>

          {/* Card Front Face (CSS foil & rarity glow, no heavy WebGL/Canvas context) */}
          <div
            className="absolute inset-0 reveal-backface rounded-xl shadow-xl"
            style={{ transform: 'rotateY(0deg)' }}
          >
            {card ? (
              <CardView
                card={card}
                faction={faction}
                interactive={false}
                enableWebGLShader={false}
                enableHologram={false}
                fxEnabled={fxEnabled}
                className="shadow-xl"
              />
            ) : (
              <div className="w-full h-full rounded-xl bg-[#141313] border-2 border-[#7E2422] flex flex-col items-center justify-center p-4 text-center space-y-2 shadow-xl">
                <EyeOff className="w-8 h-8 text-[#7E2422]" />
                <div className="font-gothic text-lg text-[#FFFDF7]">
                  Kartu Tertutup
                </div>
                <p className="text-[11px] text-[#D9D9D9]/80">
                  {event.subtitle}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reveal Title / Subtitle Ribbon */}
      <div className="relative z-10 mt-4 max-w-md text-center rounded-lg bg-[#141313]/95 border border-[#7E2422] px-4 py-2 shadow-xl animate-reveal-pop">
        <div className="flex items-center justify-center gap-1.5 font-gothic text-base sm:text-lg text-[#FFFDF7]">
          <CrimsonStar className="w-2.5 h-2.5" />
          <span>{event.title}</span>
          <CrimsonStar className="w-2.5 h-2.5" />
        </div>
        <div className="text-xs text-[#D9D9D9] mt-0.5">{event.subtitle}</div>
        <div className="text-[9px] text-[#D9D9D9]/55 mt-1 uppercase tracking-widest">
          Ketuk layar untuk lanjut
        </div>
      </div>
    </div>
  );
}
