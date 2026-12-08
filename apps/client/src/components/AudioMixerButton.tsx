import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sfx, type AudioMixerState } from '../audio/sfx';

interface AudioMixerButtonProps {
  placement?: 'down' | 'up';
  compact?: boolean;
  className?: string;
}

export function AudioMixerButton({
  placement = 'down',
  compact = false,
  className = '',
}: AudioMixerButtonProps) {
  const [open, setOpen] = useState(false);
  const [mixer, setMixer] = useState<AudioMixerState>(() => sfx.getMixer());
  const [muted, setMuted] = useState<boolean>(() => sfx.isMuted());
  const [bgmOn, setBgmOn] = useState<boolean>(() => sfx.isBgmEnabled());
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = sfx.onMixerChange((next, isMutedNow) => {
      setMixer(next);
      setMuted(isMutedNow);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className={`relative inline-flex ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Audio Mixer (BGM / SFX / Voice)"
        className={
          compact
            ? `inline-flex items-center gap-1 text-white/80 hover:text-white transition cursor-pointer ${
                open ? 'text-[#E5C07B]' : ''
              }`
            : `inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                open
                  ? 'border-[#D4A351] bg-[#261D17] text-[#FDE68A]'
                  : 'border-[#3C3C3C] bg-[#181515] hover:border-[#A6834B] text-[#D9D9D9]'
              }`
        }
      >
        {muted ? (
          <VolumeX className="w-3.5 h-3.5 text-[#FCA5A5]" />
        ) : (
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4A351]" />
        )}
        <span className={compact ? '' : 'hidden sm:inline'}>Mixer</span>
      </button>

      {open && (
        <div
          className={`absolute right-0 z-[80] w-60 rounded-xl border border-[#A6834B]/80 bg-[#141213]/96 backdrop-blur-md p-3 shadow-2xl space-y-2.5 text-left text-xs text-[#FFFDF7] ${
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#2D2627] pb-1.5">
            <span className="font-gothic text-sm text-[#FDE68A] tracking-wide">
              Audio Mixer
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  sfx.setMuted(next);
                  setMuted(next);
                }}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                  muted
                    ? 'border-[#FCA5A5]/60 bg-[#3B1416] text-[#FECACA]'
                    : 'border-[#3C3C3C] bg-[#1B1819] text-[#D9D9D9] hover:border-[#A6834B]'
                }`}
              >
                {muted ? (
                  <>
                    <VolumeX className="w-3 h-3" /> Bisukan
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3 h-3" /> Aktif
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.setMuted(false);
                  sfx.setMixer({ bgm: 1, sfx: 1, voice: 1 });
                }}
                className="rounded border border-[#3C3C3C] bg-[#1B1819] hover:border-[#A6834B] p-1 text-[#D9D9D9] cursor-pointer"
                title="Reset volume 100%"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* BGM Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#BAE6FD] font-semibold">
                <Music className="w-3 h-3" /> BGM
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = sfx.toggleBgm();
                    setBgmOn(next);
                  }}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold border cursor-pointer ${
                    bgmOn
                      ? 'border-[#38BDF8]/60 bg-[#10222E] text-[#BAE6FD]'
                      : 'border-[#3C3C3C] bg-[#1A1718] text-[#8C8C8C]'
                  }`}
                >
                  {bgmOn ? 'ON' : 'OFF'}
                </button>
                <span className="font-mono text-[10px] w-8 text-right text-[#D9D9D9]">
                  {Math.round(mixer.bgm * 100)}%
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(mixer.bgm * 100)}
              onChange={(e) => sfx.setMixer({ bgm: Number(e.target.value) / 100 })}
              className="w-full accent-[#38BDF8] cursor-pointer"
            />
          </div>

          {/* SFX Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#FDE68A] font-semibold">
                <Sparkles className="w-3 h-3" /> Efek (SFX)
              </span>
              <span className="font-mono text-[10px] text-[#D9D9D9]">
                {Math.round(mixer.sfx * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(mixer.sfx * 100)}
              onChange={(e) => sfx.setMixer({ sfx: Number(e.target.value) / 100 })}
              className="w-full accent-[#D4A351] cursor-pointer"
            />
          </div>

          {/* Voice Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#C4B5FD] font-semibold">
                <Mic className="w-3 h-3" /> Voiceover
              </span>
              <span className="font-mono text-[10px] text-[#D9D9D9]">
                {Math.round(mixer.voice * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(mixer.voice * 100)}
              onChange={(e) => sfx.setMixer({ voice: Number(e.target.value) / 100 })}
              className="w-full accent-[#C084FC] cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
}
