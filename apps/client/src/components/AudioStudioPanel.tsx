import { useState } from 'react';
import {
  Music,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  ALL_AUDIO_ELEMENT_IDS,
  BGM_SLOT_META,
  ELEMENT_META,
  SFX_SLOT_META,
  type AudioSettings,
  type BgmContextId,
  type ElementType,
  type SfxSlotId,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';

interface AudioStudioPanelProps {
  settings: AudioSettings;
  onChange: (next: AudioSettings) => void;
  onSave: (next: AudioSettings) => Promise<void>;
  onReset: () => Promise<void>;
  uploadAudio: (file: File) => Promise<string | null>;
}

const GROUP_LABEL: Record<
  'ui' | 'combat' | 'conquest' | 'match',
  string
> = {
  ui: 'UI & Tombol Keseluruhan',
  combat: 'Kartu, Skill Pemimpin, Order, Deathwish & Cuaca',
  conquest: 'Mode Perang Lord & Pohon Teknologi',
  match: 'Akhir Ronde, Kemenangan & Kekalahan',
};

export function AudioStudioPanel({
  settings,
  onChange,
  onSave,
  onReset,
  uploadAudio,
}: AudioStudioPanelProps) {
  const [sfxGroup, setSfxGroup] = useState<'ui' | 'combat' | 'conquest' | 'match'>('ui');
  const [playingPreviewKey, setPlayingPreviewKey] = useState<string | null>(null);

  const startPreview = (key: string, url?: string, isBgm = false, fallbackSlot?: SfxSlotId) => {
    sfx.stopPreview();
    if (playingPreviewKey === key) {
      setPlayingPreviewKey(null);
      return;
    }
    sfx.applySettings(settings);
    if (url) {
      sfx.previewUrl(url, isBgm);
      setPlayingPreviewKey(key);
    } else if (fallbackSlot) {
      sfx.synthSlot(fallbackSlot);
    }
  };

  const setBgmUrl = (id: BgmContextId, url?: string) => {
    const nextBgm = { ...settings.bgm };
    if (url && url.trim()) nextBgm[id] = url.trim();
    else delete nextBgm[id];
    onChange({ ...settings, bgm: nextBgm });
  };

  const setSfxUrl = (id: SfxSlotId, url?: string) => {
    const nextSfx = { ...settings.sfx };
    if (url && url.trim()) nextSfx[id] = url.trim();
    else delete nextSfx[id];
    onChange({ ...settings, sfx: nextSfx });
  };

  const setElementSfxUrl = (el: ElementType, url?: string) => {
    const nextEl = { ...settings.elementSfx };
    if (url && url.trim()) nextEl[el] = url.trim();
    else delete nextEl[el];
    onChange({ ...settings, elementSfx: nextEl });
  };

  const filteredSlots = SFX_SLOT_META.filter((m) => m.group === sfxGroup);

  return (
    <section className="bg-[#141313] border border-[#551414] rounded-xl p-5 space-y-6 text-xs">
      {/* Header + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
        <div>
          <h2 className="font-gothic text-2xl text-[#FFFDF7]">
            Studio Audio & Musik Custom (Dinamis)
          </h2>
          <p className="text-[11px] text-[#D9D9D9]/75">
            Unggah file MP3/WAV/OGG/M4A/WebM Anda sendiri untuk musik latar, tombol global, aksi kartu, efek elemen, hingga suara skill faksi. Slot kosong otomatis memakai suara sintetis bawaan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sfx.stopPreview();
              setPlayingPreviewKey(null);
            }}
            className="inline-flex items-center gap-1 rounded bg-[#1E1A1A] border border-[#3C3C3C] px-3 py-1.5 text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
          >
            <Square className="w-3 h-3" />
            Stop Preview
          </button>
          <button
            type="button"
            onClick={() => void onReset()}
            className="inline-flex items-center gap-1 rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-3 py-1.5 text-[#FFFDF7] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Bawaan
          </button>
          <button
            type="button"
            onClick={() => void onSave(settings)}
            className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-4 py-1.5 font-semibold text-[#FFFDF7] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Audio
          </button>
        </div>
      </div>

      <div className="lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-6">
      {/* Master Volume & Global Button Click Toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-[#D4A351]">
            <span>Volume BGM</span>
            <span className="font-mono">{Math.round(settings.bgmVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.bgmVolume * 100)}
            onChange={(e) => {
              const next = { ...settings, bgmVolume: Number(e.target.value) / 100 };
              onChange(next);
              sfx.applySettings(next);
            }}
            className="w-full accent-[#D4A351]"
          />
        </div>

        <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-[#38BDF8]">
            <span>Volume SFX Skill & Kartu</span>
            <span className="font-mono">{Math.round(settings.sfxVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.sfxVolume * 100)}
            onChange={(e) => {
              const next = { ...settings, sfxVolume: Number(e.target.value) / 100 };
              onChange(next);
              sfx.applySettings(next);
            }}
            className="w-full accent-[#38BDF8]"
          />
        </div>

        <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-[#A3E635]">
            <span>Volume Klik Tombol</span>
            <span className="font-mono">{Math.round(settings.buttonVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.buttonVolume * 100)}
            onChange={(e) => {
              const next = { ...settings, buttonVolume: Number(e.target.value) / 100 };
              onChange(next);
              sfx.applySettings(next);
            }}
            className="w-full accent-[#A3E635]"
          />
        </div>

        <label className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <div className="font-semibold text-[#FFFDF7]">Suara Tombol Global</div>
            <div className="text-[10px] text-[#D9D9D9]/70">
              Bunyi otomatis saat menekan tombol mana pun di game.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.enableGlobalButtonSfx}
            onChange={(e) => {
              const next = { ...settings, enableGlobalButtonSfx: e.target.checked };
              onChange(next);
              sfx.applySettings(next);
            }}
            className="accent-[#7E2422] w-4 h-4 shrink-0"
          />
        </label>
      </div>

      {/* Custom Background Music (BGM) Per Context */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 font-semibold text-[#D4A351] text-sm">
          <Music className="w-4 h-4" />
          <span>Musik Latar (BGM) Per Suasana (Otomatis Loop)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {BGM_SLOT_META.map((slot) => {
            const url = settings.bgm[slot.id] ?? '';
            const previewKey = `bgm_${slot.id}`;
            return (
              <div
                key={slot.id}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#FFFDF7]">{slot.label}</div>
                    <div className="text-[10px] text-[#D9D9D9]/75">{slot.description}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {url && (
                      <button
                        type="button"
                        onClick={() => startPreview(previewKey, url, true)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#241B12] border border-[#D4A351]/70 text-[#FDE68A] cursor-pointer"
                        title="Putar / Hentikan Preview BGM"
                      >
                        {playingPreviewKey === previewKey ? (
                          <Square className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    {url && (
                      <button
                        type="button"
                        onClick={() => setBgmUrl(slot.id, undefined)}
                        className="p-1 rounded bg-[#3C3C3C] text-[#FCA5A5] cursor-pointer"
                        title="Hapus BGM Custom"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={url}
                    onChange={(e) => setBgmUrl(slot.id, e.target.value)}
                    placeholder="Kosong = synth Gothic bawaan"
                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1 text-[11px]"
                  />
                  <label className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-2.5 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const uploaded = await uploadAudio(f);
                        if (uploaded) setBgmUrl(slot.id, uploaded);
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dynamic Global SFX Slots by Category */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-[#38BDF8] text-sm">
            <Volume2 className="w-4 h-4" />
            <span>Efek Suara Dinamis (SFX Tombol, Kartu, Skill & Event)</span>
          </div>
          <div className="inline-flex flex-wrap rounded-lg border border-[#3C3C3C] bg-[#181515] p-0.5 gap-0.5">
            {(['ui', 'combat', 'conquest', 'match'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSfxGroup(g)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  sfxGroup === g
                    ? 'bg-[#7E2422] text-[#FFFDF7]'
                    : 'text-[#D9D9D9]/75 hover:text-[#FFFDF7]'
                }`}
              >
                {GROUP_LABEL[g]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredSlots.map((slot) => {
            const url = settings.sfx[slot.id] ?? '';
            const previewKey = `sfx_${slot.id}`;
            return (
              <div
                key={slot.id}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#FFFDF7] truncate">
                      {slot.label}
                    </div>
                    <div className="text-[10px] text-[#D9D9D9]/75 leading-snug">
                      {slot.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => startPreview(previewKey, url || undefined, false, slot.id)}
                      className="p-1 rounded bg-[#1B2228] border border-[#38BDF8]/60 text-[#BAE6FD] cursor-pointer"
                      title={url ? 'Test File Custom' : 'Test Suara Synth Bawaan'}
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    {url && (
                      <button
                        type="button"
                        onClick={() => setSfxUrl(slot.id, undefined)}
                        className="p-1 rounded bg-[#3C3C3C] text-[#FCA5A5] cursor-pointer"
                        title="Hapus Custom SFX"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={url}
                    onChange={(e) => setSfxUrl(slot.id, e.target.value)}
                    placeholder="Kosong = synth bawaan"
                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                  />
                  <label className="inline-flex items-center gap-1 rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const uploaded = await uploadAudio(f);
                        if (uploaded) setSfxUrl(slot.id, uploaded);
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Element Dynamic Audio Overrides */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 font-semibold text-[#C084FC] text-sm">
          <Sparkles className="w-4 h-4" />
          <span>Suara Khusus Per Elemen Kartu (14 Elemen)</span>
        </div>
        <p className="text-[11px] text-[#D9D9D9]/75">
          Diputar otomatis ketika kartu berelemen tersebut turun atau memicu efek (kecuali kartu itu punya audio individualnya sendiri).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ALL_AUDIO_ELEMENT_IDS.map((el) => {
            const meta = ELEMENT_META[el];
            const url = settings.elementSfx[el] ?? '';
            const previewKey = `el_${el}`;
            return (
              <div
                key={el}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-semibold text-xs"
                    style={{ color: meta.color }}
                  >
                    ✦ {meta.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {url && (
                      <button
                        type="button"
                        data-sfx="none"
                        onClick={() => startPreview(previewKey, url)}
                        className="p-1 rounded bg-[#1B2228] border border-[#C084FC]/60 text-[#E9D5FF] cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                    )}
                    {url && (
                      <button
                        type="button"
                        onClick={() => setElementSfxUrl(el, undefined)}
                        className="p-1 rounded bg-[#3C3C3C] text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={url}
                    onChange={(e) => setElementSfxUrl(el, e.target.value)}
                    placeholder={`SFX elemen ${meta.label}`}
                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                  />
                  <label className="rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                    Upload
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const uploaded = await uploadAudio(f);
                        if (uploaded) setElementSfxUrl(el, uploaded);
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </div>
    </section>
  );
}
