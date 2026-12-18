import type { ChangeEvent } from 'react';
import { Award, Image, RotateCcw, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  ELEMENT_META,
  ELEMENT_TYPES,
  PLAYER_RANK_TIERS,
  type ElementType,
  type PlayerRankId,
  type UiSettings,
} from '@aetherboard/shared';

interface UiStudioPanelProps {
  settings: UiSettings;
  onChange: (next: UiSettings) => void;
  uploadArt: (file: File) => Promise<string | null>;
  onSave: (next: UiSettings) => Promise<void>;
  onReset: () => Promise<void>;
}

type UiStringSlotKey = keyof Omit<UiSettings, 'elementLogoUrls' | 'rankBadgeUrls'>;

const UI_SLOTS: Array<{
  key: UiStringSlotKey;
  label: string;
  desc: string;
  aspectClass: string;
}> = [
  {
    key: 'homeHeroBgUrl',
    label: 'Latar Hero Layar Awal',
    desc: 'Gambar penuh/artwork latar di kotak kiri "Literary Board Online" pada halaman utama.',
    aspectClass: 'aspect-[16/10]',
  },
  {
    key: 'homeCreateCardBgUrl',
    label: 'Kartu "Buat Pertandingan"',
    desc: 'Gambar latar belakang kotak menu Buat Pertandingan di layar awal.',
    aspectClass: 'aspect-[16/10]',
  },
  {
    key: 'homeJoinCardBgUrl',
    label: 'Kartu "Gabung / Tonton"',
    desc: 'Gambar latar belakang kotak menu Gabung / Tonton Room di layar awal.',
    aspectClass: 'aspect-[16/10]',
  },
  {
    key: 'homeSandboxCardBgUrl',
    label: 'Kartu "Mode Sandbox"',
    desc: 'Gambar latar belakang kotak menu Mode Sandbox 99.999G di layar awal.',
    aspectClass: 'aspect-[16/10]',
  },
  {
    key: 'homePuzzleCardBgUrl',
    label: 'Kartu "Puzzle Taktis"',
    desc: 'Gambar latar belakang kotak menu Puzzle Taktis 1 Ronde di layar awal.',
    aspectClass: 'aspect-[16/10]',
  },
  {
    key: 'homeQuickStartBgUrl',
    label: 'Banner "Mulai Cepat: Belajar 1v1 Bot"',
    desc: 'Gambar latar strip panjang tombol Belajar 1v1 Bot di bawah menu.',
    aspectClass: 'aspect-[21/6]',
  },
  {
    key: 'lobbyBgUrl',
    label: 'Latar Belakang Lobby (Opsional)',
    desc: 'Gambar atmosfer halus di belakang ruangan Lobby & Dossier Faksi.',
    aspectClass: 'aspect-[16/9]',
  },
];

export function UiStudioPanel({
  settings,
  onChange,
  uploadArt,
  onSave,
  onReset,
}: UiStudioPanelProps) {
  const updateSlot = <K extends keyof UiSettings>(key: K, value: string) => {
    const trimmed = value.trim();
    const next = { ...settings } as UiSettings;
    if (trimmed) {
      (next[key] as unknown) = trimmed;
    } else {
      delete next[key];
    }
    onChange(next);
  };

  const updateMapSlot = <K extends 'elementLogoUrls' | 'rankBadgeUrls'>(
    mapKey: K,
    innerKey: string,
    value: string
  ) => {
    const next = { ...settings };
    const map = { ...(next[mapKey] as Record<string, string> | undefined) };
    const trimmed = value.trim();
    if (trimmed) {
      map[innerKey] = trimmed;
    } else {
      delete map[innerKey];
    }
    if (Object.keys(map).length > 0) {
      (next[mapKey] as unknown) = map;
    } else {
      delete next[mapKey];
    }
    onChange(next);
  };

  const uploadToSlot =
    (assign: (url: string) => void) =>
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const url = await uploadArt(file);
      if (url) assign(url);
    };

  return (
    <section className="bg-[#141313] border border-[#551414] rounded-xl p-5 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
        <div>
          <h2 className="font-gothic text-2xl text-[#FFFDF7] flex items-center gap-2">
            <Image className="w-5 h-5 text-[#D4A351]" />
            Kustomisasi Gambar Layar Awal &amp; Lobby
          </h2>
          <p className="text-[11px] text-[#D9D9D9]/75 mt-0.5">
            Unggah ilustrasi khusus untuk Hero, 4 tombol menu Bento, banner Mulai Cepat, dan latar Lobby.
            Untuk gambar kartu Faksi &amp; lambang mahkota Faksi, atur di tab <strong>Faksi &amp; Kartu</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onReset()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#181515] hover:bg-[#241E1E] border border-[#3C3C3C] px-3 py-2 text-[#D9D9D9] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Bawaan
          </button>
          <button
            type="button"
            onClick={() => void onSave(settings)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] px-4 py-2 font-semibold text-[#FFFDF7] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Tampilan
          </button>
        </div>
      </div>

      <div className="lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {UI_SLOTS.map((slot) => {
          const val = settings[slot.key] ?? '';
          return (
            <div
              key={slot.key}
              className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="font-semibold text-sm text-[#FDE68A]">{slot.label}</div>
                <p className="text-[11px] text-[#D9D9D9]/70 leading-snug">{slot.desc}</p>

                <div
                  className={`relative w-full ${slot.aspectClass} rounded-lg border border-[#3C3C3C] bg-[#110F10] overflow-hidden flex items-center justify-center mt-2`}
                >
                  {val ? (
                    <img
                      src={val}
                      alt={slot.label}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-quill italic text-[#D9D9D9]/45">
                      Belum ada gambar (pakai tema standar)
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <input
                  value={val}
                  onChange={(e) => updateSlot(slot.key, e.target.value)}
                  placeholder="/uploads/art/... atau https://..."
                  className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-[11px]"
                />
                <div className="flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-[11px] font-semibold text-[#FFFDF7] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Gambar
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await uploadArt(f);
                        if (url) {
                          updateSlot(slot.key, url);
                        }
                      }}
                    />
                  </label>
                  {val && (
                    <button
                      type="button"
                      onClick={() => updateSlot(slot.key, '')}
                      className="inline-flex items-center gap-1 rounded border border-[#551414] bg-[#141313] hover:bg-[#551414]/40 px-2.5 py-1.5 text-[11px] text-[#FCA5A5] cursor-pointer"
                      title="Hapus gambar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-[#551414] pt-4 space-y-2">
        <h3 className="font-gothic text-xl text-[#FFFDF7] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D4A351]" />
          Logo Elemen
        </h3>
        <p className="text-[11px] text-[#D9D9D9]/75">
          Ganti ikon default (lucide) dengan gambar kustom (PNG/WebP transparan disarankan). Dipakai di kartu,
          tautan elemen, dek latihan, &amp; menu Kosmik.
        </p>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3">
          {ELEMENT_TYPES.map((el) => {
            const meta = ELEMENT_META[el];
            const url = settings.elementLogoUrls?.[el as ElementType] ?? '';
            return (
              <div
                key={el}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-2.5 flex flex-col gap-2"
              >
                <div className="text-[11px] font-semibold" style={{ color: meta?.color ?? '#D4A351' }}>
                  {meta?.label ?? el}
                </div>
                <div className="relative aspect-square rounded bg-[#110F10] border border-[#2A2626] flex items-center justify-center overflow-hidden">
                  {url ? (
                    <img src={url} alt={meta?.label ?? el} className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[10px] text-[#D9D9D9]/40 font-quill italic">Default</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <label
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-2 py-1 text-[10px] font-semibold text-[#FFFDF7] cursor-pointer"
                    title="Unggah logo"
                  >
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml,image/jpeg"
                      className="hidden"
                      onChange={uploadToSlot((nextUrl) => updateMapSlot('elementLogoUrls', el, nextUrl))}
                    />
                  </label>
                  {url && (
                    <button
                      type="button"
                      onClick={() => updateMapSlot('elementLogoUrls', el, '')}
                      className="rounded border border-[#551414] bg-[#141313] hover:bg-[#551414]/40 px-1.5 py-1 text-[10px] text-[#FCA5A5] cursor-pointer"
                      title="Hapus logo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[#551414] pt-4 space-y-2">
        <h3 className="font-gothic text-xl text-[#FFFDF7] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#D4A351]" />
          Badge Rank Pemain
        </h3>
        <p className="text-[11px] text-[#D9D9D9]/75">
          Unggah emblem untuk tiap tier (PNG/WebP transparan, 64–128 px disarankan). Ditampilkan di Profil.
        </p>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-3">
          {PLAYER_RANK_TIERS.map((tier) => {
            const url = settings.rankBadgeUrls?.[tier.id as PlayerRankId] ?? '';
            return (
              <div
                key={tier.id}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-2.5 flex flex-col gap-2"
              >
                <div className="text-[11px] font-semibold" style={{ color: tier.color }}>
                  {tier.label}
                </div>
                <div className="text-[10px] text-[#D9D9D9]/60">
                  Min. {tier.minWins} menang
                </div>
                <div className="relative aspect-square rounded-lg bg-[#110F10] border border-[#2A2626] p-1.5 flex items-center justify-center overflow-hidden">
                  {url ? (
                    <img src={url} alt={tier.label} className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[10px] text-[#D9D9D9]/40 font-quill italic">Default</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <label
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-2 py-1 text-[10px] font-semibold text-[#FFFDF7] cursor-pointer"
                    title="Unggah badge"
                  >
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml,image/jpeg"
                      className="hidden"
                      onChange={uploadToSlot((nextUrl) => updateMapSlot('rankBadgeUrls', tier.id, nextUrl))}
                    />
                  </label>
                  {url && (
                    <button
                      type="button"
                      onClick={() => updateMapSlot('rankBadgeUrls', tier.id, '')}
                      className="rounded border border-[#551414] bg-[#141313] hover:bg-[#551414]/40 px-1.5 py-1 text-[10px] text-[#FCA5A5] cursor-pointer"
                      title="Hapus badge"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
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
