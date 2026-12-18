import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Film,
  Image as ImageIcon,
  Music,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  buildDefaultConquestEnding,
  DEFAULT_CONQUEST_ENDING_BGM_VOLUME,
  DEFAULT_CONQUEST_ENDING_VOICE_VOLUME,
  type ConquestEndingKenBurns,
  type ConquestEndingSlide,
  type ConquestFactionEnding,
  type ConquestSettings,
  type FactionDefinition,
} from '@aetherboard/shared';
import { ConquestEndingModal } from './ConquestEndingModal';

interface ConquestEndingsStudioProps {
  settings: ConquestSettings;
  factions: FactionDefinition[];
  onChange: (next: ConquestSettings) => void;
  uploadArt: (file: File) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
}

const KEN_BURNS_OPTIONS: Array<{ value: ConquestEndingKenBurns; label: string }> = [
  { value: 'zoom_in', label: 'Zoom In Halus (Sinematik)' },
  { value: 'zoom_out', label: 'Zoom Out Halus' },
  { value: 'pan_left', label: 'Geser Kamera ke Kiri' },
  { value: 'pan_right', label: 'Geser Kamera ke Kanan' },
  { value: 'static', label: 'Statis (Tanpa Gerak)' },
];

export function ConquestEndingsStudio({
  settings,
  factions,
  onChange,
  uploadArt,
  uploadAudio,
}: ConquestEndingsStudioProps) {
  const [selectedFactionId, setSelectedFactionId] = useState<string>(
    () => factions[0]?.id ?? ''
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeFaction =
    factions.find((f) => f.id === selectedFactionId) ?? factions[0] ?? null;
  const customMap = settings.factionEndings ?? {};
  const hasCustom = Boolean(activeFaction && customMap[activeFaction.id]);

  const currentEnding: ConquestFactionEnding | null = activeFaction
    ? customMap[activeFaction.id] ?? buildDefaultConquestEnding(activeFaction)
    : null;

  const toggleAudio = (url?: string, volume = 1) => {
    if (!url) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingUrl === url) {
      setPlayingUrl(null);
      return;
    }
    const a = new Audio(url);
    a.volume = Math.max(0, Math.min(1, volume));
    audioRef.current = a;
    setPlayingUrl(url);
    a.onended = () => setPlayingUrl(null);
    a.onerror = () => setPlayingUrl(null);
    void a.play().catch(() => setPlayingUrl(null));
  };

  const commitEnding = (nextEnding: ConquestFactionEnding) => {
    if (!activeFaction) return;
    onChange({
      ...settings,
      factionEndings: {
        ...customMap,
        [activeFaction.id]: { ...nextEnding, factionId: activeFaction.id },
      },
    });
  };

  const resetFactionEnding = () => {
    if (!activeFaction) return;
    const next = { ...customMap };
    delete next[activeFaction.id];
    onChange({
      ...settings,
      factionEndings: Object.keys(next).length > 0 ? next : undefined,
    });
  };

  if (!activeFaction || !currentEnding) {
    return (
      <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-6 text-center text-xs text-[#D9D9D9]/70">
        Belum ada faksi yang tersedia untuk diatur ending-nya.
      </div>
    );
  }

  const updateSlide = (idx: number, patch: Partial<ConquestEndingSlide>) => {
    const nextSlides = currentEnding.slides.map((s, i) =>
      i === idx ? { ...s, ...patch } : s
    );
    commitEnding({ ...currentEnding, slides: nextSlides });
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= currentEnding.slides.length) return;
    const next = [...currentEnding.slides];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    commitEnding({ ...currentEnding, slides: next });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#A6834B]/50 bg-[#1A1514] p-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-[#FDE68A] flex items-center gap-1.5">
            <Film className="w-4 h-4 text-[#E5C07B]" />
            Ending Faksi Mode Wilayah (Cinematic Mortal Kombat Style)
          </div>
          <p className="text-[11px] text-[#D9D9D9]/75 mt-0.5">
            Setiap faksi yang menang di Mode Perang Lord akan memutar slide ilustrasi sinematik dengan efek kamera Ken Burns, dialog box, voiceover, dan BGM khusus. Jangan lupa klik <strong>Simpan Perang Lord</strong> di atas setelah selesai.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasCustom && (
            <button
              type="button"
              onClick={resetFactionEnding}
              className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] hover:border-[#FCA5A5] bg-[#121011] px-2.5 py-1.5 text-[11px] text-[#FCA5A5] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset ke Bawaan
            </button>
          )}
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded border border-[#D4A351] bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-xs font-bold text-[#FFFDF7] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" /> Preview Ending Fullscreen
          </button>
        </div>
      </div>

      {/* Faction Selector Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {factions.map((f) => {
          const custom = customMap[f.id];
          const isSelected = f.id === activeFaction.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFactionId(f.id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                  : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9] hover:border-[#A6834B]'
              }`}
            >
              <span>{f.authorName}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-mono ${
                  custom
                    ? 'bg-[#2E1065] text-[#E9D5FF]'
                    : 'bg-[#110F10] text-[#D9D9D9]/65'
                }`}
              >
                {custom ? `${custom.slides.length} slide` : 'Bawaan'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Ending Metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
        <label className="space-y-1">
          <span className="text-[10px] text-[#FDE68A]">Judul Ending Faksi</span>
          <input
            value={currentEnding.title}
            onChange={(e) => commitEnding({ ...currentEnding, title: e.target.value })}
            placeholder={`Kejayaan ${activeFaction.authorName}`}
            className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-[#D9D9D9]/75">Subjudul (Opsional)</span>
          <input
            value={currentEnding.subtitle ?? ''}
            onChange={(e) =>
              commitEnding({
                ...currentEnding,
                subtitle: e.target.value || undefined,
              })
            }
            placeholder={`Ending Faksi • ${activeFaction.universeTitle}`}
            className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
          />
        </label>
        <div className="space-y-1">
          <span className="text-[10px] text-[#BAE6FD] flex items-center gap-1">
            <Music className="w-3 h-3" /> BGM Ending (Opsional)
          </span>
          <div className="flex items-center gap-1.5">
            <input
              value={currentEnding.bgmUrl ?? ''}
              onChange={(e) =>
                commitEnding({
                  ...currentEnding,
                  bgmUrl: e.target.value || undefined,
                })
              }
              placeholder="URL BGM Ending..."
              className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1.5 text-[11px] text-[#FFFDF7]"
            />
            <label className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#131E26] px-2 py-1.5 text-[10px] text-[#BAE6FD] cursor-pointer shrink-0">
              <Upload className="w-3 h-3" /> Audio
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const url = await uploadAudio(f);
                  if (url) commitEnding({ ...currentEnding, bgmUrl: url });
                }}
              />
            </label>
            {currentEnding.bgmUrl && (
              <button
                type="button"
                onClick={() =>
                  toggleAudio(
                    currentEnding.bgmUrl,
                    currentEnding.bgmVolume ?? DEFAULT_CONQUEST_ENDING_BGM_VOLUME
                  )
                }
                className="rounded border border-[#3C3C3C] bg-[#1B1818] p-1.5 text-[#BAE6FD] cursor-pointer"
                title="Putar / Hentikan BGM"
              >
                {playingUrl === currentEnding.bgmUrl ? (
                  <Square className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
        <label className="space-y-1">
          <span className="flex items-center justify-between text-[10px] text-[#BAE6FD]">
            <span className="flex items-center gap-1">
              <Music className="w-3 h-3" /> Volume BGM Ending
            </span>
            <span>
              {Math.round(
                (currentEnding.bgmVolume ?? DEFAULT_CONQUEST_ENDING_BGM_VOLUME) *
                  100
              )}
              %
            </span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={currentEnding.bgmVolume ?? DEFAULT_CONQUEST_ENDING_BGM_VOLUME}
            onChange={(e) =>
              commitEnding({ ...currentEnding, bgmVolume: Number(e.target.value) })
            }
            aria-label="Volume BGM Ending"
            className="w-full accent-[#38BDF8]"
          />
        </label>
        <label className="space-y-1">
          <span className="flex items-center justify-between text-[10px] text-[#BAE6FD]">
            <span className="flex items-center gap-1">
              <Volume2 className="w-3 h-3" /> Volume Voice-over
            </span>
            <span>
              {Math.round(
                (currentEnding.voiceVolume ??
                  DEFAULT_CONQUEST_ENDING_VOICE_VOLUME) * 100
              )}
              %
            </span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={
              currentEnding.voiceVolume ?? DEFAULT_CONQUEST_ENDING_VOICE_VOLUME
            }
            onChange={(e) =>
              commitEnding({
                ...currentEnding,
                voiceVolume: Number(e.target.value),
              })
            }
            aria-label="Volume Voice-over"
            className="w-full accent-[#38BDF8]"
          />
        </label>
        <p className="md:col-span-2 text-[10px] text-[#D9D9D9]/60">
          Volume voice-over berlaku untuk seluruh slide pada ending faksi ini.
        </p>
      </div>

      {/* Slides List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#FDE68A]">
            Slide Ilustrasi &amp; Narasi Ending ({currentEnding.slides.length}/10)
          </span>
          <button
            type="button"
            disabled={currentEnding.slides.length >= 10}
            onClick={() => {
              const nextNum = currentEnding.slides.length + 1;
              const newSlide: ConquestEndingSlide = {
                id: `slide_${Date.now()}_${nextNum}`,
                captionTitle: `Babak ${nextNum}`,
                speaker: activeFaction.leader.name || 'Narator',
                text: 'Tuliskan narasi sinematik ending faksi di sini...',
                kenBurns: 'zoom_in',
              };
              commitEnding({
                ...currentEnding,
                slides: [...currentEnding.slides, newSlide],
              });
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#A6834B] bg-[#1F1A17] hover:bg-[#2C231D] disabled:opacity-40 px-3 py-1 text-[11px] font-semibold text-[#FDE68A] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Slide
          </button>
        </div>

        <div className="space-y-3 lg:max-h-[calc(100vh-22rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
        {currentEnding.slides.map((slide, idx) => (
          <div
            key={`${slide.id}_${idx}`}
            className="rounded-lg border border-[#3C3C3C] bg-[#171415] p-3 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-[#D4A351]">
                Slide #{idx + 1}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveSlide(idx, -1)}
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 p-1 text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                  title="Naikkan slide"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === currentEnding.slides.length - 1}
                  onClick={() => moveSlide(idx, 1)}
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 p-1 text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                  title="Turunkan slide"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={currentEnding.slides.length >= 10}
                  onClick={() => {
                    const copy: ConquestEndingSlide = {
                      ...slide,
                      id: `slide_${Date.now()}_${idx + 2}`,
                    };
                    const next = [...currentEnding.slides];
                    next.splice(idx + 1, 0, copy);
                    commitEnding({ ...currentEnding, slides: next });
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] disabled:opacity-35 px-1.5 py-0.5 text-[10px] text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Duplikat
                </button>
                {currentEnding.slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      commitEnding({
                        ...currentEnding,
                        slides: currentEnding.slides.filter((_, i) => i !== idx),
                      })
                    }
                    className="inline-flex items-center gap-1 text-[10px] text-[#FCA5A5] hover:underline cursor-pointer ml-1"
                  >
                    <Trash2 className="w-3 h-3" /> Hapus
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              {/* Mini 16:9 Art Preview */}
              <div className="lg:col-span-4 space-y-2">
                <div className="relative aspect-video w-full rounded border border-[#3C3C3C] bg-[#0D0B0C] overflow-hidden flex items-center justify-center">
                  {slide.artUrl || activeFaction.bannerImageUrl || activeFaction.leader.artImageUrl ? (
                    <img
                      src={
                        slide.artUrl ||
                        activeFaction.bannerImageUrl ||
                        activeFaction.leader.artImageUrl
                      }
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-[10px] text-white/35 flex flex-col items-center gap-1">
                      <ImageIcon className="w-5 h-5" />
                      Belum ada Artwork Slide
                    </div>
                  )}
                  {!slide.artUrl && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] text-white/70">
                      Fallback Faksi
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    value={slide.artUrl ?? ''}
                    onChange={(e) =>
                      updateSlide(idx, { artUrl: e.target.value || undefined })
                    }
                    placeholder="URL Artwork CG Slide..."
                    className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                  />
                  <label className="inline-flex items-center gap-1 rounded border border-[#A6834B] bg-[#221A14] hover:bg-[#2E2219] px-2 py-1 text-[10px] font-semibold text-[#FDE68A] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" /> Art
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadArt(f);
                        if (url) updateSlide(idx, { artUrl: url });
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Text, Speaker, Ken Burns & Voice */}
              <div className="lg:col-span-8 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#E5C07B]">
                      Judul Babak Slide (Opsional)
                    </span>
                    <input
                      value={slide.captionTitle ?? ''}
                      onChange={(e) =>
                        updateSlide(idx, { captionTitle: e.target.value || undefined })
                      }
                      placeholder="I. Takhta Baru..."
                      className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#93C5FD]">
                      Pembicara / Narator
                    </span>
                    <input
                      value={slide.speaker ?? ''}
                      onChange={(e) =>
                        updateSlide(idx, { speaker: e.target.value || undefined })
                      }
                      placeholder="Narator / Nama Pemimpin"
                      className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#C4B5FD]">
                      Gerakan Kamera (Ken Burns)
                    </span>
                    <select
                      value={slide.kenBurns ?? 'zoom_in'}
                      onChange={(e) =>
                        updateSlide(idx, {
                          kenBurns: e.target.value as ConquestEndingKenBurns,
                        })
                      }
                      className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-xs text-[#FFFDF7]"
                    >
                      {KEN_BURNS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-[#D9D9D9]/75">
                    Teks Narasi / Monolog Cinematic
                  </span>
                  <textarea
                    rows={3}
                    value={slide.text}
                    onChange={(e) => updateSlide(idx, { text: e.target.value })}
                    className="w-full rounded border border-[#3C3C3C] bg-[#110F10] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                  />
                </label>

                <div className="flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  <input
                    value={slide.voiceUrl ?? ''}
                    onChange={(e) =>
                      updateSlide(idx, { voiceUrl: e.target.value || undefined })
                    }
                    placeholder="URL Voiceover Slide (opsional)..."
                    className="flex-1 min-w-0 rounded border border-[#3C3C3C] bg-[#110F10] px-2 py-1 text-[11px] text-[#FFFDF7]"
                  />
                  <label className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#131F26] hover:bg-[#1B2D38] px-2 py-1 text-[10px] font-semibold text-[#BAE6FD] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" /> Voice
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadAudio(f);
                        if (url) updateSlide(idx, { voiceUrl: url });
                      }}
                    />
                  </label>
                  {slide.voiceUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        toggleAudio(
                          slide.voiceUrl,
                          currentEnding.voiceVolume ??
                            DEFAULT_CONQUEST_ENDING_VOICE_VOLUME
                        )
                      }
                      className="rounded border border-[#3C3C3C] bg-[#1B1818] p-1 text-[#FDE68A] cursor-pointer"
                      title="Putar / Hentikan Voice"
                    >
                      {playingUrl === slide.voiceUrl ? (
                        <Square className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
        </div>
      </div>

      {/* Fullscreen Live Cinematic Preview */}
      <ConquestEndingModal
        open={previewOpen}
        ending={currentEnding}
        faction={activeFaction}
        winnerName={activeFaction.leader.name}
        finishLabel="Tutup Preview Ending"
        onFinish={() => setPreviewOpen(false)}
      />
    </div>
  );
}
