import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_CONQUEST_ENDING_BGM_VOLUME,
  DEFAULT_CONQUEST_ENDING_VOICE_VOLUME,
  type ConquestEndingKenBurns,
  type ConquestFactionEnding,
  type FactionDefinition,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import { AudioMixerButton } from './AudioMixerButton';

interface ConquestEndingModalProps {
  open: boolean;
  ending: ConquestFactionEnding;
  faction?: FactionDefinition | null;
  winnerName?: string;
  finishLabel?: string;
  onFinish: () => void;
}

function getKenBurnsClass(mode?: ConquestEndingKenBurns): string {
  switch (mode) {
    case 'zoom_out':
      return 'mk-kenburns-zoom-out';
    case 'pan_left':
      return 'mk-kenburns-pan-left';
    case 'pan_right':
      return 'mk-kenburns-pan-right';
    case 'static':
      return '';
    case 'zoom_in':
    default:
      return 'mk-kenburns-zoom-in';
  }
}

export function ConquestEndingModal({
  open,
  ending,
  faction,
  winnerName,
  finishLabel = 'Lanjut ke Klasemen',
  onFinish,
}: ConquestEndingModalProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [revealedChars, setRevealedChars] = useState(0);
  const [fadeOpacity, setFadeOpacity] = useState(1);
  const [autoMode, setAutoMode] = useState(false);
  const [finishFading, setFinishFading] = useState(false);
  const [finishFadeOpacity, setFinishFadeOpacity] = useState(0);
  const [muted, setMuted] = useState(false);
  const [artFitMode, setArtFitMode] = useState<'contain' | 'cover'>('contain');

  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimersRef = useRef<number[]>([]);
  const lockRef = useRef(false);
  const finishStartedRef = useRef(false);
  const onFinishRef = useRef(onFinish);

  const slides = ending.slides;
  const safeIdx = Math.min(slideIdx, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIdx];
  const isLast = safeIdx >= slides.length - 1;
  const isTypingDone = currentSlide ? revealedChars >= currentSlide.text.length : true;

  const clearTimers = () => {
    for (const id of fadeTimersRef.current) window.clearTimeout(id);
    fadeTimersRef.current = [];
  };

  useEffect(() => {
    sfx.setBgmSuspended(open);
    return () => sfx.setBgmSuspended(false);
  }, [open]);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  // Reset & fade in when opened
  useEffect(() => {
    if (!open) return;
    setSlideIdx(0);
    setRevealedChars(0);
    setAutoMode(false);
    setFinishFading(false);
    setFinishFadeOpacity(0);
    finishStartedRef.current = false;
    setFadeOpacity(1);
    lockRef.current = false;
    const t = window.setTimeout(() => setFadeOpacity(0), 160);
    return () => {
      window.clearTimeout(t);
      clearTimers();
    };
  }, [open, ending.factionId]);

  useEffect(() => {
    if (!finishFading) return;
    const frame = window.requestAnimationFrame(() => setFinishFadeOpacity(1));
    const timer = window.setTimeout(() => onFinishRef.current(), 720);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [finishFading]);

  // BGM lifecycle
  useEffect(() => {
    if (!open || muted || !ending.bgmUrl) {
      if (bgmRef.current) {
        bgmRef.current.pause();
        bgmRef.current = null;
      }
      return;
    }
    const audio = new Audio(ending.bgmUrl);
    audio.loop = true;
    const baseBgm = Math.max(
      0,
      Math.min(1, ending.bgmVolume ?? DEFAULT_CONQUEST_ENDING_BGM_VOLUME)
    );
    audio.volume = sfx.isMuted() ? 0 : Math.max(0, Math.min(1, baseBgm * sfx.getMixer().bgm));
    bgmRef.current = audio;
    void audio.play().catch(() => {});
    return () => {
      audio.pause();
      if (bgmRef.current === audio) bgmRef.current = null;
    };
  }, [open, muted, ending.bgmUrl, ending.bgmVolume]);

  // Live sync with global Audio Mixer
  useEffect(() => {
    const baseBgm = Math.max(
      0,
      Math.min(1, ending.bgmVolume ?? DEFAULT_CONQUEST_ENDING_BGM_VOLUME)
    );
    const baseVoice = Math.max(
      0,
      Math.min(1, ending.voiceVolume ?? DEFAULT_CONQUEST_ENDING_VOICE_VOLUME)
    );
    const unsub = sfx.onMixerChange((mixer, globalMuted) => {
      if (bgmRef.current) {
        bgmRef.current.volume = globalMuted
          ? 0
          : Math.max(0, Math.min(1, baseBgm * mixer.bgm));
      }
      if (voiceRef.current) {
        voiceRef.current.volume = globalMuted
          ? 0
          : Math.max(0, Math.min(1, baseVoice * mixer.voice));
      }
    });
    return unsub;
  }, [ending.bgmVolume, ending.voiceVolume]);

  // Per-slide voiceover
  useEffect(() => {
    if (voiceRef.current) {
      voiceRef.current.pause();
      voiceRef.current = null;
    }
    if (!open || muted || sfx.isMuted() || !currentSlide?.voiceUrl) return;
    const v = new Audio(currentSlide.voiceUrl);
    const baseVoice = Math.max(
      0,
      Math.min(1, ending.voiceVolume ?? DEFAULT_CONQUEST_ENDING_VOICE_VOLUME)
    );
    v.volume = Math.max(0, Math.min(1, baseVoice * sfx.getMixer().voice));
    voiceRef.current = v;
    void v.play().catch(() => {});
    return () => {
      v.pause();
      if (voiceRef.current === v) voiceRef.current = null;
    };
  }, [open, muted, safeIdx, currentSlide?.voiceUrl, ending.voiceVolume]);

  // Typewriter reveal
  useEffect(() => {
    if (!open || !currentSlide) return;
    setRevealedChars(0);
    const total = currentSlide.text.length;
    if (total === 0) return;
    const interval = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= total) {
          window.clearInterval(interval);
          return total;
        }
        return prev + 1;
      });
    }, 18);
    return () => window.clearInterval(interval);
  }, [open, safeIdx, currentSlide?.id, currentSlide?.text]);

  const transitionToSlide = useCallback(
    (nextIdx: number) => {
      if (lockRef.current || nextIdx < 0 || nextIdx >= slides.length) return;
      lockRef.current = true;
      clearTimers();
      setFadeOpacity(1);
      const t1 = window.setTimeout(() => {
        setSlideIdx(nextIdx);
        setRevealedChars(0);
        const t2 = window.setTimeout(() => {
          setFadeOpacity(0);
          lockRef.current = false;
        }, 120);
        fadeTimersRef.current.push(t2);
      }, 360);
      fadeTimersRef.current.push(t1);
    },
    [slides.length]
  );

  const beginFinish = useCallback(() => {
    if (finishStartedRef.current) return;
    finishStartedRef.current = true;
    setAutoMode(false);
    setFinishFadeOpacity(0);
    setFinishFading(true);
  }, []);

  const handleAdvance = useCallback(() => {
    if (!currentSlide || lockRef.current || finishStartedRef.current) return;
    if (!isTypingDone) {
      setRevealedChars(currentSlide.text.length);
      return;
    }
    if (isLast) {
      beginFinish();
    } else {
      transitionToSlide(safeIdx + 1);
    }
  }, [
    currentSlide,
    isTypingDone,
    isLast,
    beginFinish,
    safeIdx,
    transitionToSlide,
  ]);

  // Auto-advance timer
  useEffect(() => {
    if (!open || finishFading || !autoMode || !isTypingDone) return;
    const t = window.setTimeout(() => {
      if (isLast) {
        setAutoMode(false);
      } else {
        transitionToSlide(safeIdx + 1);
      }
    }, 3400);
    return () => window.clearTimeout(t);
  }, [
    open,
    finishFading,
    autoMode,
    isTypingDone,
    isLast,
    safeIdx,
    transitionToSlide,
  ]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (finishStartedRef.current) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIdx > 0) transitionToSlide(safeIdx - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        beginFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleAdvance, safeIdx, transitionToSlide, beginFinish]);

  if (!open || !currentSlide) return null;

  const fallbackArt = faction?.bannerImageUrl || faction?.leader?.artImageUrl;
  const displayArt = currentSlide.artUrl || fallbackArt;
  const accentColor = faction?.themeColor || '#D4A351';

  const replayVoice = () => {
    if (!currentSlide.voiceUrl) return;
    if (voiceRef.current) voiceRef.current.pause();
    const v = new Audio(currentSlide.voiceUrl);
    v.volume = Math.max(
      0,
      Math.min(1, ending.voiceVolume ?? DEFAULT_CONQUEST_ENDING_VOICE_VOLUME)
    );
    voiceRef.current = v;
    void v.play().catch(() => {});
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black text-[#FFFDF7] overflow-hidden select-none flex flex-col justify-between"
      onClick={handleAdvance}
    >
      {/* Ambient Blurred Backdrop (prevents harsh black pillars without stretching foreground art) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#070607]">
        {displayArt ? (
          <img
            src={displayArt}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover scale-110 blur-2xl opacity-35 brightness-50"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 50% 40%, ${accentColor}38 0%, #120E10 55%, #050405 100%)`,
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.72) 100%)',
          }}
        />
      </div>

      {/* Top Cinema Letterbox Header */}
      <div
        className="relative z-20 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-8 pt-3.5 pb-2.5 border-b border-white/10 bg-black/75 backdrop-blur-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 min-w-0">
          {faction?.emblemImageUrl ? (
            <img
              src={faction.emblemImageUrl}
              alt=""
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-[#D4A351]/60 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#D4A351]/60 bg-[#1B1415] flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-[#E5C07B]" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#E5C07B]/85 font-serif truncate">
              {ending.subtitle || `Ending Faksi • ${faction?.authorName ?? 'Mode Wilayah'}`}
              {winnerName ? ` — Lord ${winnerName}` : ''}
            </div>
            <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] tracking-wide truncate">
              {ending.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Slide Progress Pips */}
          <div className="hidden sm:flex items-center gap-1.5 mr-2">
            {slides.map((s, i) => (
              <button
                key={`${s.id}_${i}`}
                type="button"
                onClick={() => transitionToSlide(i)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === safeIdx
                    ? 'w-6 bg-[#E5C07B]'
                    : i < safeIdx
                      ? 'w-2.5 bg-white/55'
                      : 'w-2.5 bg-white/20 hover:bg-white/40'
                }`}
                title={`Slide ${i + 1}`}
              />
            ))}
          </div>

          {displayArt && (
            <button
              type="button"
              onClick={() => setArtFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
              className="hidden sm:inline-flex items-center rounded border border-white/20 hover:border-[#E5C07B] bg-black/70 px-2.5 py-1.5 text-[11px] font-serif text-white/80 hover:text-[#FFFDF7] cursor-pointer"
              title="Ubah mode tampilan gambar"
            >
              {artFitMode === 'contain' ? 'Mode: Tajam Utuh' : 'Mode: Penuh Layar'}
            </button>
          )}

          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 rounded border border-white/25 hover:border-[#E5C07B] bg-black/70 px-3 py-1.5 text-[11px] font-serif text-white/85 hover:text-[#FFFDF7] cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Lewati
          </button>
        </div>
      </div>

      {/* Sharp Center Cinema Artwork Stage (never washed out by dialogue box or stretched beyond native clarity) */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 overflow-hidden">
        {displayArt ? (
          <div
            className={`relative overflow-hidden flex items-center justify-center ${
              artFitMode === 'cover'
                ? 'w-full h-full rounded-md border border-[#D4A351]/30 shadow-[0_16px_50px_rgba(0,0,0,0.85)]'
                : 'max-w-full max-h-full rounded-md border border-[#D4A351]/35 bg-black/40 shadow-[0_18px_56px_rgba(0,0,0,0.9)]'
            }`}
          >
            <img
              key={`art_${safeIdx}_${displayArt}_${artFitMode}`}
              src={displayArt}
              alt={currentSlide.captionTitle || ending.title}
              decoding="async"
              className={`block ${
                artFitMode === 'cover'
                  ? 'w-full h-full object-cover'
                  : 'max-h-[calc(100dvh-290px)] max-w-full w-auto h-auto object-contain'
              } ${getKenBurnsClass(currentSlide.kenBurns)}`}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center">
            <Crown
              className="w-24 h-24 sm:w-32 sm:h-32 opacity-35 stroke-[1.1]"
              style={{ color: accentColor }}
            />
            <div className="mt-3 font-gothic text-2xl sm:text-4xl tracking-widest text-white/30 uppercase">
              {faction?.authorName || ending.title}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Cinematic Dialogue Box (Mortal Kombat / Gothic Epilogue Band) */}
      <div
        className="relative z-20 shrink-0 bg-black/92 border-t border-white/15 pt-4 pb-4 sm:pb-5 px-4 sm:px-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-4xl mx-auto space-y-3">
          {/* Gold Ornate Rule */}
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4A351]/60 to-[#D4A351]" />
            <span className="text-[10px] sm:text-[11px] font-serif uppercase tracking-[0.26em] text-[#E5C07B]">
              {currentSlide.captionTitle || `Babak ${safeIdx + 1} dari ${slides.length}`}
            </span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4A351]/60 to-[#D4A351]" />
          </div>

          {/* Narration / Monologue Body */}
          <div
            key={`text_${safeIdx}`}
            onClick={handleAdvance}
            className="vn-text-fade min-h-[84px] sm:min-h-[104px] flex flex-col justify-center text-center px-2 sm:px-6 cursor-pointer"
          >
            {currentSlide.speaker && (
              <div className="mb-1 text-xs sm:text-sm font-serif font-bold tracking-wider text-[#E5C07B]">
                {currentSlide.speaker}
              </div>
            )}
            <p className="text-sm sm:text-lg md:text-[20px] leading-relaxed font-serif text-[#F5F3EE] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {currentSlide.text.slice(0, revealedChars)}
              {isTypingDone && (
                <span className="inline-block w-1.5 h-1.5 ml-2 align-middle bg-[#E5C07B] animate-pulse" />
              )}
            </p>
          </div>

          {/* Bottom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeIdx <= 0}
                onClick={() => transitionToSlide(safeIdx - 1)}
                className="inline-flex items-center gap-1 rounded border border-white/20 disabled:opacity-30 hover:border-white/50 bg-black/60 px-2.5 py-1 font-serif text-white/85 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => setAutoMode((a) => !a)}
                className={`rounded border px-2.5 py-1 font-serif cursor-pointer ${
                  autoMode
                    ? 'border-[#E5C07B] bg-[#2C1E10]/80 text-[#FDE68A]'
                    : 'border-white/20 bg-black/60 text-white/75 hover:border-white/45'
                }`}
              >
                Auto: {autoMode ? 'On' : 'Off'}
              </button>
              {currentSlide.voiceUrl && (
                <button
                  type="button"
                  onClick={replayVoice}
                  className="rounded border border-[#38BDF8]/50 bg-[#0F1E28]/80 px-2.5 py-1 font-serif text-[#BAE6FD] cursor-pointer"
                >
                  Putar Voice
                </button>
              )}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="inline-flex items-center gap-1 rounded border border-white/20 bg-black/60 px-2.5 py-1 font-serif text-white/80 hover:border-white/45 cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {muted ? 'Bisukan' : 'Suara'}
              </button>
              <AudioMixerButton placement="up" compact />
            </div>

            <button
              type="button"
              onClick={handleAdvance}
              className="inline-flex items-center gap-1.5 rounded border border-[#D4A351] bg-[#7E2422] hover:bg-[#551414] px-4 py-1.5 font-serif font-semibold text-[#FFFDF7] cursor-pointer shadow-lg"
            >
              {!isTypingDone
                ? 'Tampilkan Teks'
                : isLast
                  ? finishLabel
                  : `Slide Berikutnya (${safeIdx + 2}/${slides.length})`}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Smooth Fade-to-Black Transition Curtain */}
      <div
        className="pointer-events-none fixed inset-0 z-50 bg-black transition-opacity duration-500 ease-in-out"
        style={{ opacity: fadeOpacity }}
      />
      {finishFading && (
        <div
          className="fixed inset-0 z-[60] bg-black transition-opacity duration-700 ease-in-out"
          style={{ opacity: finishFadeOpacity }}
        />
      )}
    </div>
  );
}
