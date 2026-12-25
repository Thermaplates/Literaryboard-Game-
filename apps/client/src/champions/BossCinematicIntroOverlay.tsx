import React, { useEffect, useRef, useState } from 'react';
import { Crown, Skull, Sparkles } from 'lucide-react';

export type BossCutsceneStyle = 'dark_souls' | 'octopath' | 'metaphor';
export type BossCutscenePhase = 'enter' | 'focus' | 'pullback';

export interface BossCinematicIntroOverlayProps {
  bossName: string;
  bossTitle?: string;
  bossArtUrl?: string;
  bossMaxHp?: number;
  stageLabel?: string;
  style?: BossCutsceneStyle;
  /** True when rendered inside Admin Studio preview box instead of full viewport */
  contained?: boolean;
  /** Fired whenever cutscene phase advances so parent can drive 3D camera choreography */
  onPhaseChange?: (phase: BossCutscenePhase) => void;
  /** Fired when phase enters 'pullback' so parent can animate camera pulling back */
  onPullbackStart?: () => void;
  /** Fired when intro finishes or is skipped */
  onComplete: () => void;
}

/**
 * Multi-Style Cinematic Boss Cutscene Overlay:
 * - 'dark_souls' : Fog Gate parting, solemn golden serif title + hairline glow, Boss HP bar filling up
 * - 'octopath'   : HD-2D theatrical darkness, volumetric golden spotlight beam + bokeh motes, ornate double-border plaque
 * - 'metaphor'   : High-energy diagonal crimson ink slash + slanted badge + rapid camera pull-back
 */
export const BossCinematicIntroOverlay: React.FC<BossCinematicIntroOverlayProps> = ({
  bossName,
  bossTitle,
  bossArtUrl,
  bossMaxHp,
  stageLabel = 'REALM BOSS ENCOUNTER',
  style = 'dark_souls',
  contained = false,
  onPhaseChange,
  onPullbackStart,
  onComplete,
}) => {
  const [phase, setPhase] = useState<BossCutscenePhase>('enter');

  // Keep callbacks in refs so parent re-renders NEVER restart the cutscene timers (fixes double-play bug!)
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onPullbackStartRef = useRef(onPullbackStart);
  const onCompleteRef = useRef(onComplete);
  onPhaseChangeRef.current = onPhaseChange;
  onPullbackStartRef.current = onPullbackStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setPhase('enter');
    onPhaseChangeRef.current?.('enter');

    const enterMs = style === 'dark_souls' ? 620 : style === 'octopath' ? 540 : 420;
    const pullbackMs = style === 'dark_souls' ? 2350 : style === 'octopath' ? 2200 : 1850;
    const doneMs = style === 'dark_souls' ? 3200 : style === 'octopath' ? 3000 : 2650;

    const t1 = window.setTimeout(() => {
      setPhase('focus');
      onPhaseChangeRef.current?.('focus');
    }, enterMs);
    const t2 = window.setTimeout(() => {
      setPhase('pullback');
      onPhaseChangeRef.current?.('pullback');
      onPullbackStartRef.current?.();
    }, pullbackMs);
    const t3 = window.setTimeout(() => {
      onCompleteRef.current();
    }, doneMs);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [style]);

  const posCls = contained ? 'absolute inset-0' : 'fixed inset-0';
  const barsOpen = phase === 'pullback';

  // =========================================================================
  // STYLE 1: DARK SOULS / ELDEN RING (FOG GATE + SOLEMN GOLDEN SERIF + HP BAR)
  // =========================================================================
  if (style === 'dark_souls') {
    return (
      <div
        className={`${posCls} z-50 pointer-events-auto overflow-hidden select-none flex flex-col items-center justify-center`}
      >
        {/* Dark Souls Fog Gate Backdrop */}
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${
            phase === 'enter'
              ? 'bg-[#070606]/92 opacity-100'
              : phase === 'focus'
                ? 'bg-[#070606]/78 opacity-100'
                : 'bg-black/0 opacity-0 pointer-events-none'
          }`}
        />

        {/* Parting Fog Curtains (Left & Right mist sweeping outward) */}
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 w-[60%] transition-all duration-[1100ms] ease-out ${
            phase === 'enter'
              ? 'translate-x-0 opacity-85'
              : phase === 'focus'
                ? '-translate-x-[58%] opacity-35'
                : '-translate-x-full opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(ellipse at 70% 50%, rgba(214,195,155,0.28) 0%, rgba(40,34,28,0.75) 55%, rgba(8,7,7,0.95) 100%)',
          }}
        />
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 w-[60%] transition-all duration-[1100ms] ease-out ${
            phase === 'enter'
              ? 'translate-x-0 opacity-85'
              : phase === 'focus'
                ? 'translate-x-[58%] opacity-35'
                : 'translate-x-full opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(ellipse at 30% 50%, rgba(214,195,155,0.28) 0%, rgba(40,34,28,0.75) 55%, rgba(8,7,7,0.95) 100%)',
          }}
        />

        {/* Subtle Boss Silhouette/Art Glow Rising from Mist */}
        {bossArtUrl && (
          <div
            className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-[1200ms] ease-out ${
              phase === 'focus'
                ? 'opacity-30 scale-105'
                : phase === 'enter'
                  ? 'opacity-0 scale-95'
                  : 'opacity-0 scale-115'
            }`}
          >
            <img
              src={bossArtUrl}
              alt={bossName}
              className="h-[78%] max-w-[65%] object-contain object-center"
              style={{
                maskImage: 'radial-gradient(circle, black 35%, transparent 78%)',
                WebkitMaskImage: 'radial-gradient(circle, black 35%, transparent 78%)',
              }}
            />
          </div>
        )}

        {/* Classic Dark Souls Centered Title Burn + Golden Hairlines */}
        <div
          className={`relative z-20 flex flex-col items-center text-center px-6 max-w-[92%] transition-all duration-700 ease-out ${
            phase === 'focus'
              ? 'opacity-100 scale-100 translate-y-0'
              : phase === 'enter'
                ? 'opacity-0 scale-95 translate-y-2'
                : 'opacity-0 scale-105 -translate-y-2'
          }`}
        >
          <div className="font-display text-[9px] sm:text-[11px] uppercase tracking-[0.38em] text-[#C9A66B]/90 mb-1.5">
            {stageLabel}
          </div>
          <div className="w-48 sm:w-80 h-px bg-gradient-to-r from-transparent via-[#F4D98B]/80 to-transparent mb-2.5" />
          <h2
            className="font-gothic text-2xl sm:text-5xl text-[#F7E7C4] tracking-[0.14em] uppercase leading-tight"
            style={{
              textShadow: '0 0 28px rgba(244,217,139,0.45), 0 3px 10px rgba(0,0,0,0.95)',
            }}
          >
            {bossName}
          </h2>
          {bossTitle && (
            <div className="mt-1 font-quill italic text-xs sm:text-base text-[#D6C3A0]/85 tracking-wide">
              {bossTitle}
            </div>
          )}
          <div className="w-48 sm:w-80 h-px bg-gradient-to-r from-transparent via-[#F4D98B]/80 to-transparent mt-2.5" />
        </div>

        {/* Classic Dark Souls Bottom Boss HP Bar Filling Up */}
        <div
          className={`absolute bottom-[16%] inset-x-0 z-20 flex flex-col items-center px-6 transition-opacity duration-500 ${
            phase === 'focus' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="w-full max-w-[460px] space-y-1">
            <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-display uppercase tracking-[0.2em] text-[#E6D5B8]">
              <span className="truncate">{bossName}</span>
              {bossMaxHp ? (
                <span className="font-mono text-[#FCA5A5]">{bossMaxHp.toLocaleString('id-ID')}</span>
              ) : null}
            </div>
            <div className="h-2 w-full bg-[#120A0A] border border-[#8C6D3F]/80 overflow-hidden shadow-[0_0_14px_rgba(0,0,0,0.9)]">
              <div
                className="h-full bg-gradient-to-r from-[#5C0D12] via-[#A91B24] to-[#DC2626] transition-all duration-[1100ms] ease-out"
                style={{ width: phase === 'focus' ? '100%' : '0%' }}
              />
            </div>
          </div>
        </div>

        {/* Cinematic Letterbox Bars */}
        <div
          className={`pointer-events-none absolute top-0 inset-x-0 bg-black z-30 border-b border-[#8C6D3F]/35 transition-all duration-700 ease-out ${
            barsOpen ? 'h-0 opacity-0' : 'h-[14%] opacity-100'
          }`}
        />
        <div
          className={`pointer-events-none absolute bottom-0 inset-x-0 bg-black z-30 border-t border-[#8C6D3F]/35 transition-all duration-700 ease-out ${
            barsOpen ? 'h-0 opacity-0' : 'h-[14%] opacity-100'
          }`}
        />

        <button
          type="button"
          onClick={() => {
            onPullbackStart?.();
            onComplete();
          }}
          className="absolute bottom-3 right-3 z-40 px-2.5 py-1 rounded-[2px] border border-[#8C6D3F]/60 bg-black/80 hover:border-[#F4D98B] font-condensed font-bold text-[10px] sm:text-xs uppercase tracking-[0.18em] text-[#D6C3A0] cursor-pointer"
        >
          Skip »
        </button>
      </div>
    );
  }

  // =========================================================================
  // STYLE 2: OCTOPATH TRAVELER HD-2D (VOLUMETRIC SPOTLIGHT + GOLDEN PLAQUE)
  // =========================================================================
  if (style === 'octopath') {
    return (
      <div
        className={`${posCls} z-50 pointer-events-auto overflow-hidden select-none flex flex-col items-center justify-center`}
      >
        {/* HD-2D Theatrical Twilight Backdrop */}
        <div
          className={`absolute inset-0 transition-opacity duration-600 ${
            phase === 'enter'
              ? 'bg-[#08070E]/92 opacity-100'
              : phase === 'focus'
                ? 'bg-[#0A0810]/76 opacity-100'
                : 'bg-black/0 opacity-0 pointer-events-none'
          }`}
        />

        {/* Volumetric Golden HD-2D Spotlight Cone from Top */}
        <div
          className={`pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-[72%] h-[115%] transition-all duration-700 ease-out ${
            phase === 'focus'
              ? 'opacity-90 scale-100'
              : phase === 'enter'
                ? 'opacity-30 scale-x-50'
                : 'opacity-0 scale-125'
          }`}
          style={{
            background:
              'conic-gradient(from 180deg at 50% 0%, transparent 152deg, rgba(250,218,132,0.16) 168deg, rgba(255,244,204,0.34) 180deg, rgba(250,218,132,0.16) 192deg, transparent 208deg)',
          }}
        />

        {/* HD-2D Bokeh Golden Light Motes */}
        <div
          className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
            phase === 'focus' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {[
            { top: '24%', left: '28%', size: 10 },
            { top: '34%', left: '68%', size: 14 },
            { top: '58%', left: '22%', size: 8 },
            { top: '64%', left: '74%', size: 12 },
            { top: '42%', left: '52%', size: 6 },
          ].map((m, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-[#FEF08A]/55 blur-[2px] animate-pulse"
              style={{ top: m.top, left: m.left, width: m.size, height: m.size }}
            />
          ))}
        </div>

        {/* Ornate Octopath Double-Bordered Gold & Obsidian Plaque */}
        <div
          className={`relative z-20 px-5 sm:px-10 py-4 sm:py-5 max-w-[90%] rounded-[2px] border-2 border-[#D4AF37] bg-[#120F14]/92 shadow-[0_0_45px_rgba(212,175,55,0.32),inset_0_0_0_3px_#120F14,inset_0_0_0_4px_rgba(244,217,139,0.55)] transition-all duration-500 ease-out flex items-center gap-4 ${
            phase === 'focus'
              ? 'opacity-100 scale-100 translate-y-0'
              : phase === 'enter'
                ? 'opacity-0 scale-90 translate-y-4'
                : 'opacity-0 scale-105 -translate-y-4'
          }`}
        >
          {/* Corner Diamond Accents */}
          <span className="pointer-events-none absolute -top-1.5 -left-1.5 w-3 h-3 rotate-45 bg-[#F4D98B] border border-[#120F14]" />
          <span className="pointer-events-none absolute -top-1.5 -right-1.5 w-3 h-3 rotate-45 bg-[#F4D98B] border border-[#120F14]" />
          <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-3 h-3 rotate-45 bg-[#F4D98B] border border-[#120F14]" />
          <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 w-3 h-3 rotate-45 bg-[#F4D98B] border border-[#120F14]" />

          {bossArtUrl ? (
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-[2px] border border-[#F4D98B]/80 bg-[#09080B] overflow-hidden shrink-0">
              <img src={bossArtUrl} alt={bossName} className="w-full h-full object-cover object-top" />
            </div>
          ) : (
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-[2px] border border-[#F4D98B]/70 bg-[#1B1418] flex items-center justify-center shrink-0">
              <Crown className="w-7 h-7 text-[#F4D98B]" />
            </div>
          )}

          <div className="min-w-0 text-left">
            <div className="flex items-center gap-1.5 text-[9px] sm:text-[11px] font-display uppercase tracking-[0.26em] text-[#F4D98B]">
              <span>◆</span>
              <span>{stageLabel}</span>
              <span>◆</span>
            </div>
            <h2 className="mt-0.5 font-gothic text-xl sm:text-4xl text-[#FFFDF7] tracking-wider leading-tight truncate">
              {bossName}
            </h2>
            {bossTitle && (
              <div className="mt-0.5 font-quill italic text-xs sm:text-sm text-[#E5D7B8]/85 truncate">
                — {bossTitle} —
              </div>
            )}
          </div>
        </div>

        {/* Letterbox Bars */}
        <div
          className={`pointer-events-none absolute top-0 inset-x-0 bg-[#060508] z-30 border-b border-[#D4AF37]/40 transition-all duration-600 ease-out ${
            barsOpen ? 'h-0 opacity-0' : 'h-[12%] opacity-100'
          }`}
        />
        <div
          className={`pointer-events-none absolute bottom-0 inset-x-0 bg-[#060508] z-30 border-t border-[#D4AF37]/40 transition-all duration-600 ease-out ${
            barsOpen ? 'h-0 opacity-0' : 'h-[12%] opacity-100'
          }`}
        />

        <button
          type="button"
          onClick={() => {
            onPullbackStart?.();
            onComplete();
          }}
          className="absolute bottom-3 right-3 z-40 px-2.5 py-1 rounded-[2px] border border-[#D4AF37]/60 bg-black/80 hover:border-[#FFFDF7] font-condensed font-bold text-[10px] sm:text-xs uppercase tracking-[0.18em] text-[#F4D98B] cursor-pointer"
        >
          Skip »
        </button>
      </div>
    );
  }

  // =========================================================================
  // STYLE 3: METAPHOR: REFANTAZIO / PERSONA (CRIMSON INK SLASH + SLANTED BANNER)
  // =========================================================================
  return (
    <div
      className={`${posCls} z-50 pointer-events-auto overflow-hidden select-none flex items-center justify-center`}
    >
      {/* Dramatic backdrop dim & crimson flash */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          phase === 'enter'
            ? 'bg-[#2A060B]/85 opacity-100'
            : phase === 'focus'
              ? 'bg-[#090608]/75 opacity-100'
              : 'bg-black/0 opacity-0 pointer-events-none'
        }`}
      />

      {/* Diagonal Ink/Crimson Paint Slash behind Title */}
      <div
        className={`pointer-events-none absolute inset-x-[-10%] h-36 sm:h-44 -rotate-3 transition-all duration-500 ease-out ${
          phase === 'focus'
            ? 'opacity-100 scale-x-100'
            : phase === 'enter'
              ? 'opacity-80 scale-x-0'
              : 'opacity-0 scale-x-125'
        }`}
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(139,26,26,0.92) 18%, rgba(20,10,12,0.96) 52%, rgba(185,28,28,0.88) 84%, transparent 100%)',
          borderTop: '2px solid rgba(244,217,139,0.85)',
          borderBottom: '2px solid rgba(244,217,139,0.85)',
          boxShadow: '0 0 40px rgba(220,38,38,0.55)',
        }}
      />

      {/* Center Boss Title + Optional Close-Up Medallion */}
      <div
        className={`relative z-20 flex items-center gap-3 sm:gap-5 px-4 max-w-[92%] transition-all duration-500 ease-out ${
          phase === 'focus'
            ? 'opacity-100 scale-100 translate-x-0'
            : phase === 'enter'
              ? 'opacity-0 scale-110 -translate-x-8'
              : 'opacity-0 scale-90 translate-x-10'
        }`}
      >
        {bossArtUrl ? (
          <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-[2px] border-2 border-[#F4D98B] bg-[#0B0808] overflow-hidden shrink-0 shadow-[4px_4px_0_#000] -rotate-2">
            <img src={bossArtUrl} alt={bossName} className="w-full h-full object-cover object-top" />
          </div>
        ) : (
          <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-[2px] border-2 border-[#F4D98B] bg-[#1D090C] flex items-center justify-center shrink-0 shadow-[4px_4px_0_#000] -rotate-2">
            <Skull className="w-8 h-8 sm:w-10 sm:h-10 text-[#F4D98B]" />
          </div>
        )}

        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#F4D98B] text-[#140A0B] font-condensed font-extrabold text-[10px] sm:text-xs uppercase tracking-[0.2em] -skew-x-6 shadow-[2px_2px_0_#000]">
            <Sparkles className="w-3 h-3" />
            <span>{stageLabel}</span>
          </div>
          <h2 className="mt-1 font-condensed font-black text-2xl sm:text-5xl uppercase tracking-wider text-[#FFFDF7] leading-none drop-shadow-[3px_3px_0_#000] truncate">
            {bossName}
          </h2>
          {bossTitle && (
            <div className="mt-1 font-quill italic text-xs sm:text-sm text-[#FECDD3] truncate">
              {bossTitle}
            </div>
          )}
        </div>
      </div>

      {/* Top & Bottom Cinematic Letterbox Bars */}
      <div
        className={`pointer-events-none absolute top-0 inset-x-0 bg-black z-30 border-b border-[#C9A66B]/45 transition-all duration-500 ease-out ${
          barsOpen ? 'h-0 opacity-0' : 'h-[13%] opacity-100'
        }`}
      />
      <div
        className={`pointer-events-none absolute bottom-0 inset-x-0 bg-black z-30 border-t border-[#C9A66B]/45 transition-all duration-500 ease-out ${
          barsOpen ? 'h-0 opacity-0' : 'h-[13%] opacity-100'
        }`}
      />

      <button
        type="button"
        onClick={() => {
          onPullbackStart?.();
          onComplete();
        }}
        className="absolute bottom-3 right-3 z-40 px-2.5 py-1 rounded-[2px] border border-[#C9A66B]/60 bg-black/80 hover:border-[#FFFDF7] font-condensed font-bold text-[10px] sm:text-xs uppercase tracking-[0.18em] text-[#F4D98B] cursor-pointer"
      >
        Skip »
      </button>
    </div>
  );
};
