import React, { useEffect, useRef, useState } from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { ELEMENT_META, type ChampionUltimateCinematicEvent } from '@aetherboard/shared';

interface UltimateCinematicOverlayProps {
  event: ChampionUltimateCinematicEvent;
  onComplete: () => void;
}

/**
 * Lightweight 1.3s Hero Rage Ultimate Cut-in:
 * Plays BEFORE the server executes the Ultimate damage & VFX impact!
 * Pure CSS GPU transitions — zero canvas/WebGL overhead.
 */
export const UltimateCinematicOverlay: React.FC<UltimateCinematicOverlayProps> = ({
  event,
  onComplete,
}) => {
  const [phase, setPhase] = useState<'in' | 'hold' | 'out'>('in');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setPhase('in');
    const t1 = window.setTimeout(() => setPhase('hold'), 80);
    const t2 = window.setTimeout(() => setPhase('out'), 1050);
    const t3 = window.setTimeout(() => onCompleteRef.current(), 1320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [event.seq]);

  const accent =
    (event.element ? ELEMENT_META[event.element]?.color : undefined) ?? '#F43F5E';

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden select-none flex items-center justify-center">
      {/* Dark backdrop vignette */}
      <div
        className={`absolute inset-0 bg-black/70 transition-opacity duration-200 ${
          phase === 'hold' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top & Bottom Narrow Cinematic Bars */}
      <div
        className={`absolute top-0 inset-x-0 bg-black border-b transition-all duration-200 ${
          phase === 'hold' ? 'h-[10vh] opacity-100' : 'h-0 opacity-0'
        }`}
        style={{ borderColor: `${accent}AA` }}
      />
      <div
        className={`absolute bottom-0 inset-x-0 bg-black border-t transition-all duration-200 ${
          phase === 'hold' ? 'h-[10vh] opacity-100' : 'h-0 opacity-0'
        }`}
        style={{ borderColor: `${accent}AA` }}
      />

      {/* Slanted Anime / JRPG Cut-in Ribbon */}
      <div
        className={`relative w-[112vw] h-40 sm:h-52 -rotate-3 flex items-center justify-center overflow-hidden border-y-2 transition-all duration-200 ease-out ${
          phase === 'hold'
            ? 'opacity-100 scale-y-100 translate-x-0'
            : phase === 'in'
              ? 'opacity-0 scale-y-50 -translate-x-12'
              : 'opacity-0 scale-y-110 translate-x-16'
        }`}
        style={{
          borderColor: '#F4D98B',
          background: `linear-gradient(90deg, rgba(10,7,8,0.96) 0%, ${accent}55 38%, rgba(16,9,11,0.96) 68%, rgba(10,7,8,0.96) 100%)`,
          boxShadow: `0 0 55px ${accent}88`,
        }}
      >
        {/* Hero Art Cut-In (Single or 2-Hero Duet Synthesis!) */}
        <div className="relative z-10 flex items-center gap-3 sm:gap-6 px-6 max-w-[1020px] w-full justify-center">
          {event.artUrl && (
            <div
              className={`w-24 h-32 sm:w-36 sm:h-44 rounded-[2px] border-2 border-[#F4D98B] overflow-hidden bg-[#0D090A] shrink-0 shadow-[5px_5px_0_#000] transition-transform duration-700 ease-out ${
                phase === 'hold' ? 'scale-100' : 'scale-115'
              }`}
            >
              <img
                src={event.artUrl}
                alt={event.championName}
                className="w-full h-full object-cover object-top"
              />
            </div>
          )}

          <div className="min-w-0 text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[2px] bg-[#F4D98B] text-[#140A0B] font-condensed font-black text-[10px] sm:text-xs uppercase tracking-[0.2em] -skew-x-6 shadow-[2px_2px_0_#000]">
              <Flame className="w-3.5 h-3.5 text-[#991B1B]" />
              <span>
                {event.isSynthesis
                  ? `TEAM SYNTHESIS · ${event.championName.split(',')[0]} × ${event.partnerName?.split(',')[0] ?? ''}`
                  : `RAGE ULTIMATE · ${event.championName}`}
              </span>
            </div>
            <h2
              className="mt-1.5 font-condensed font-black text-2xl sm:text-4xl uppercase tracking-wider text-[#FFFDF7] leading-none truncate"
              style={{
                textShadow: `0 0 24px ${accent}, 3px 3px 0 #000`,
              }}
            >
              {event.ultimateName}
            </h2>
            <div className="mt-1.5 flex items-center gap-1.5 font-quill italic text-xs sm:text-base text-[#FEF08A]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">"{event.tagline}"</span>
            </div>
          </div>

          {event.isSynthesis && event.partnerArtUrl && (
            <div
              className={`w-24 h-32 sm:w-36 sm:h-44 rounded-[2px] border-2 border-[#FACC15] overflow-hidden bg-[#0D090A] shrink-0 shadow-[5px_5px_0_#000] transition-transform duration-700 ease-out ${
                phase === 'hold' ? 'scale-100' : 'scale-115'
              }`}
            >
              <img
                src={event.partnerArtUrl}
                alt={event.partnerName ?? 'Partner'}
                className="w-full h-full object-cover object-top"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
