import { useEffect, useState } from 'react';
import {
  Gauge,
  Maximize2,
  Mic,
  Monitor,
  Music,
  RotateCcw,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sfx, type AudioMixerState } from '../audio/sfx';
import { enterFullscreenLandscape } from '../utils/fullscreen';
import {
  useGameSettings,
  type FpsCap,
  type GraphicsQuality,
} from '../utils/gameSettings';

interface GameSettingsModalProps {
  onClose: () => void;
}

type SettingsTab = 'graphics' | 'audio' | 'gameplay';

const GRAPHICS_TIERS: Array<{
  id: GraphicsQuality;
  numeral: string;
  label: string;
  tag: string;
  desc: string;
}> = [
  {
    id: 'low',
    numeral: 'I',
    label: 'Low',
    tag: 'Default · Ringan',
    desc: 'Performa tercepat & hemat daya untuk semua HP. Mematikan foil idle, shader berat, dan efek cuaca berlebih.',
  },
  {
    id: 'medium',
    numeral: 'II',
    label: 'Medium',
    tag: 'Seimbang',
    desc: 'Mengaktifkan VFX pertarungan, cuaca arena, dan Mythic Cut-In tanpa loop hologram berat.',
  },
  {
    id: 'full',
    numeral: 'III',
    label: 'Full Game',
    tag: 'Sinematik',
    desc: 'Pengalaman visual penuh: hologram foil kartu, 3D tilt, partikel ambient kosmik, dan seluruh efek pertempuran.',
  },
];

export function GameSettingsModal({ onClose }: GameSettingsModalProps) {
  const { settings, updateSettings, resetSettings } = useGameSettings();
  const [tab, setTab] = useState<SettingsTab>('graphics');
  const [mixer, setMixer] = useState<AudioMixerState>(() => sfx.getMixer());
  const [muted, setMuted] = useState<boolean>(() => sfx.isMuted());
  const [bgmOn, setBgmOn] = useState<boolean>(() => sfx.isBgmEnabled());

  useEffect(() => {
    const unsub = sfx.onMixerChange((next, isMutedNow) => {
      setMixer(next);
      setMuted(isMutedNow);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[140] grimoire-backdrop flex items-center justify-center p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] grimoire-dialog animate-reveal-pop flex flex-col overflow-hidden text-[#EFE6D5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Diegetic Game Options Header */}
        <header className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 grimoire-dialog-header">
          <div>
            <div className="text-[9px] font-display uppercase tracking-[0.24em] text-[#C9A66B]">
              System Configuration
            </div>
            <h2 className="font-display text-lg sm:text-xl uppercase tracking-[0.16em] text-[#EFE6D5] leading-tight">
              Pengaturan Permainan
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grimoire-close-btn"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Split Game Menu Layout: Left Category Rail + Right Options Stage */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          <aside className="shrink-0 sm:w-48 border-b sm:border-b-0 sm:border-r border-[#C9A66B]/20 bg-[#100E0D] px-2 sm:px-3 py-2 sm:py-4 flex sm:flex-col gap-1 overflow-x-auto slim-scroll">
            {(
              [
                { id: 'graphics', num: 'I', label: 'Grafis', icon: Monitor },
                { id: 'audio', num: 'II', label: 'Suara', icon: Volume2 },
                { id: 'gameplay', num: 'III', label: 'Kontrol', icon: Sliders },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 text-left transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-l-2 border-[#C9A66B] bg-[#221615] text-[#FFFDF7]'
                      : 'border-l-2 border-transparent text-[#D9D2C5]/65 hover:text-[#EFE6D5] hover:bg-[#171413]'
                  }`}
                >
                  <span className="font-display text-[10px] text-[#C9A66B]/85 w-4">
                    {item.num}
                  </span>
                  <Icon className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
                  <span className="font-display text-xs uppercase tracking-[0.14em]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 sm:p-6 space-y-5">
            {tab === 'graphics' && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs uppercase tracking-[0.18em] text-[#C9A66B] flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Tingkat Kualitas Grafis
                    </span>
                    <span className="font-quill italic text-xs text-[#D9D2C5]/75">
                      Aktif: {settings.graphicsQuality.toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {GRAPHICS_TIERS.map((tier) => {
                      const active = settings.graphicsQuality === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() =>
                            updateSettings({ graphicsQuality: tier.id })
                          }
                          className={`relative text-left p-3 rounded-[2px] border transition cursor-pointer flex flex-col justify-between gap-2 ${
                            active
                              ? 'border-[#C9A66B] bg-[#241515] ring-1 ring-[#C9A66B]/45'
                              : 'border-[#C9A66B]/22 bg-[#161413] hover:border-[#C9A66B]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-[10px] tracking-[0.18em] text-[#C9A66B]">
                              {tier.numeral} · {tier.tag}
                            </span>
                            <span
                              className={`w-2 h-2 rotate-45 ${
                                active ? 'bg-[#C9A66B]' : 'border border-[#C9A66B]/40'
                              }`}
                            />
                          </div>
                          <div>
                            <div className="font-display text-base uppercase tracking-[0.14em] text-[#FFFDF7]">
                              {tier.label}
                            </div>
                            <p className="font-quill text-xs text-[#D9D2C5]/75 leading-snug mt-1">
                              {tier.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Frame Rate Cap Selector (Low-End Laptop Friendly) */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs uppercase tracking-[0.14em] text-[#C9A66B]">
                      Batas Frame Rate (FPS Cap · Hemat CPU/GPU)
                    </span>
                    <span className="font-mono text-xs text-[#F4D98B]">
                      Aktif: {settings.fpsCap} FPS
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 24 as FpsCap, label: '24 FPS', desc: 'Laptop Lawas / Ekstra Hemat' },
                        { id: 30 as FpsCap, label: '30 FPS', desc: 'Hemat & Stabil (Default)' },
                        { id: 45 as FpsCap, label: '45 FPS', desc: 'Halus & Seimbang' },
                        { id: 60 as FpsCap, label: '60 FPS', desc: 'Maksimal (PC Kencang)' },
                      ]
                    ).map((opt) => {
                      const active = settings.fpsCap === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ fpsCap: opt.id })}
                          className={`text-left p-2.5 rounded-[2px] border transition cursor-pointer ${
                            active
                              ? 'border-[#C9A66B] bg-[#241515] ring-1 ring-[#C9A66B]/45'
                              : 'border-[#C9A66B]/22 bg-[#161413] hover:border-[#C9A66B]/60'
                          }`}
                        >
                          <div className="font-mono text-xs font-bold text-[#FFFDF7]">
                            {opt.label}
                          </div>
                          <div className="text-[10px] text-[#D9D2C5]/70 mt-0.5 leading-tight">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="divide-y divide-[#C9A66B]/15 border-t border-b border-[#C9A66B]/15">
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                        Banner Mythic Cut-In
                      </div>
                      <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                        Tampilkan banner sinematik singkat saat skill Mythic atau Ikatan Lore aktif.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ cutInEnabled: !settings.cutInEnabled })
                      }
                      className={`shrink-0 grimoire-toggle ${
                        settings.cutInEnabled ? 'grimoire-toggle-on' : ''
                      }`}
                    >
                      {settings.cutInEnabled ? '◆ AKTIF' : '◇ MATI'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                        Layar Penuh &amp; Landscape
                      </div>
                      <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                        Kunci tampilan layar penuh untuk visibilitas meja kartu terbaik di HP.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void enterFullscreenLandscape()}
                      className="shrink-0 inline-flex items-center gap-1.5 grimoire-toggle hover:border-[#C9A66B] text-[#EFE6D5]"
                    >
                      <Maximize2 className="w-3 h-3 text-[#C9A66B]" />
                      <span>Aktifkan</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {tab === 'audio' && (
              <div className="space-y-4">
                <div className="divide-y divide-[#C9A66B]/15 border-b border-[#C9A66B]/15">
                  <div className="flex items-center justify-between gap-3 pb-3">
                    <div>
                      <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                        Master Suara
                      </div>
                      <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                        Matikan atau nyalakan seluruh suara dalam permainan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !muted;
                        sfx.setMuted(nextMuted);
                        setMuted(nextMuted);
                      }}
                      className={`shrink-0 grimoire-toggle ${
                        !muted ? 'grimoire-toggle-on' : ''
                      }`}
                    >
                      {muted ? (
                        <>
                          <VolumeX className="w-3 h-3" />
                          <span>◇ BISU</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3" />
                          <span>◆ AKTIF</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                        Musik Latar (BGM)
                      </div>
                      <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                        Putar musik latar selama di dalam room dan pertempuran.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = sfx.toggleBgm();
                        setBgmOn(next);
                      }}
                      className={`shrink-0 grimoire-toggle ${
                        bgmOn ? 'grimoire-toggle-on' : ''
                      }`}
                    >
                      {bgmOn ? '◆ AKTIF' : '◇ MATI'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5 pt-1">
                  {(
                    [
                      {
                        key: 'bgm' as const,
                        label: 'Volume Musik (BGM)',
                        icon: Music,
                        val: mixer.bgm,
                      },
                      {
                        key: 'sfx' as const,
                        label: 'Efek Pertarungan (SFX)',
                        icon: Sparkles,
                        val: mixer.sfx,
                      },
                      {
                        key: 'voice' as const,
                        label: 'Suara Karakter & Kartu',
                        icon: Mic,
                        val: mixer.voice,
                      },
                    ]
                  ).map((ch) => {
                    const Icon = ch.icon;
                    return (
                      <div key={ch.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-display uppercase tracking-[0.12em] text-[11px] text-[#EFE6D5]">
                            <Icon className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
                            {ch.label}
                          </span>
                          <span className="font-display text-xs text-[#C9A66B]">
                            {Math.round(ch.val * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(ch.val * 100)}
                          onChange={(e) =>
                            sfx.setMixer({
                              [ch.key]: Number(e.target.value) / 100,
                            })
                          }
                          className="w-full h-1.5 bg-[#241E1B] accent-[#C9A66B] cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'gameplay' && (
              <div className="divide-y divide-[#C9A66B]/15 border-b border-[#C9A66B]/15">
                <div className="flex items-center justify-between gap-3 pb-3">
                  <div>
                    <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                      Getaran Taktil (Haptics)
                    </div>
                    <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                      Getaran halus pada perangkat mobile saat giliran tiba atau menaruh kartu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        hapticsEnabled: !settings.hapticsEnabled,
                      })
                    }
                    className={`shrink-0 grimoire-toggle ${
                      settings.hapticsEnabled ? 'grimoire-toggle-on' : ''
                    }`}
                  >
                    {settings.hapticsEnabled ? '◆ AKTIF' : '◇ MATI'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-display text-xs uppercase tracking-[0.12em] text-[#EFE6D5]">
                      Transisi Cepat (Kurangi Gerakan)
                    </div>
                    <p className="font-quill italic text-xs text-[#D9D2C5]/70">
                      Mempercepat seluruh animasi UI untuk respons instan di perangkat spek rendah.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        reducedMotion: !settings.reducedMotion,
                      })
                    }
                    className={`shrink-0 grimoire-toggle ${
                      settings.reducedMotion ? 'grimoire-toggle-on' : ''
                    }`}
                  >
                    {settings.reducedMotion ? '◆ AKTIF' : '◇ MATI'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-2.5 border-t border-[#C9A66B]/20 bg-[#100E0D]">
          <button
            type="button"
            onClick={() => {
              resetSettings();
              sfx.setMuted(false);
              sfx.setMixer({ bgm: 1, sfx: 1, voice: 1 });
              setBgmOn(sfx.isBgmEnabled());
            }}
            className="inline-flex items-center gap-1.5 text-[10px] font-display uppercase tracking-[0.14em] text-[#D9D2C5]/70 hover:text-[#C9A66B] transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset ke Default (Low)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[2px] bg-[#6A1B1A] hover:bg-[#7E2422] border border-[#C9A66B]/75 px-5 py-1.5 font-display text-xs uppercase tracking-[0.16em] text-[#FFFDF7] transition cursor-pointer"
          >
            Simpan &amp; Tutup
          </button>
        </footer>
      </div>
    </div>
  );
}
