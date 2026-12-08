import type { ElementType } from './types.js';

export type BgmContextId =
  | 'lobby'
  | 'battle'
  | 'goblin'
  | 'council'
  | 'victory';

export type SfxSlotId =
  | 'buttonClick'
  | 'cardSelect'
  | 'cardHover'
  | 'modalOpen'
  | 'cardPlace'
  | 'cardLegendary'
  | 'buff'
  | 'damage'
  | 'shieldBlock'
  | 'weather'
  | 'phantom'
  | 'challengeWin'
  | 'challengeFail'
  | 'leaderSkill'
  | 'overclock'
  | 'orderSkill'
  | 'deathwish'
  | 'bountyClaim'
  | 'pass'
  | 'emote'
  | 'councilVote'
  | 'territoryCapture'
  | 'goblinRaid'
  | 'techUnlock'
  | 'roundEnd'
  | 'victory'
  | 'defeat';

export interface AudioSettings {
  bgmVolume: number;
  sfxVolume: number;
  buttonVolume: number;
  enableGlobalButtonSfx: boolean;
  bgm: Partial<Record<BgmContextId, string>>;
  sfx: Partial<Record<SfxSlotId, string>>;
  elementSfx: Partial<Record<ElementType, string>>;
}

export const BGM_SLOT_META: Array<{
  id: BgmContextId;
  label: string;
  description: string;
}> = [
  {
    id: 'lobby',
    label: 'BGM Lobi & Menu Utama',
    description: 'Musik latar santai/misterius sebelum pertandingan dimulai.',
  },
  {
    id: 'battle',
    label: 'BGM Pertempuran Utama',
    description: 'Diputar saat Duel 2P maupun fase bertempur Perang Lord.',
  },
  {
    id: 'goblin',
    label: 'BGM Serbuan Goblin Boss',
    description: 'Musik tegang khusus saat event Serbuan Goblin aktif di meja.',
  },
  {
    id: 'council',
    label: 'BGM Dewan Wilayah & Riset',
    description: 'Diputar selama fase voting wilayah dan Dekrit Teknologi.',
  },
  {
    id: 'victory',
    label: 'BGM Layar Hasil Akhir',
    description: 'Musik penutup saat pertandingan selesai (match_over).',
  },
];

export const SFX_SLOT_META: Array<{
  id: SfxSlotId;
  group: 'ui' | 'combat' | 'conquest' | 'match';
  label: string;
  description: string;
}> = [
  { id: 'buttonClick', group: 'ui', label: 'Klik Tombol Keseluruhan', description: 'Berbunyi otomatis setiap kali menekan tombol di seluruh game.' },
  { id: 'cardSelect', group: 'ui', label: 'Pilih Kartu Tangan', description: 'Saat memilih/mengangkat kartu dari tangan.' },
  { id: 'cardHover', group: 'ui', label: 'Sorot Kartu (Hover)', description: 'Suara halus saat kursor melewati kartu di tangan.' },
  { id: 'modalOpen', group: 'ui', label: 'Buka Panel / Modal', description: 'Saat membuka modal Peta, Teknologi, Kuburan, atau Panduan.' },

  { id: 'cardPlace', group: 'combat', label: 'Taruh Kartu Standar', description: 'Saat meletakkan unit biasa ke baris meja.' },
  { id: 'cardLegendary', group: 'combat', label: 'Kartu Legendaris / Mitos', description: 'Fanfare dramatis saat kartu Legendary/Mythic turun.' },
  { id: 'buff', group: 'combat', label: 'Buff & Penguatan', description: 'Saat unit mendapat tambahan poin atau penyembuhan.' },
  { id: 'damage', group: 'combat', label: 'Serangan & Damage', description: 'Saat unit lawan terkena damage, petir, atau hangus.' },
  { id: 'shieldBlock', group: 'combat', label: 'Armor / Shield Menahan', description: 'Saat Shield/Armor memblokir serangan atau memberi zirah.' },
  { id: 'weather', group: 'combat', label: 'Kartu Cuaca / Hapus Cuaca', description: 'Saat memanggil atau membersihkan cuaca baris.' },
  { id: 'phantom', group: 'combat', label: 'Pasang Kartu Tertutup (Phantom)', description: 'Efek misterius saat menaruh kartu bluff menghadap bawah.' },
  { id: 'challengeWin', group: 'combat', label: 'Tantang Phantom Berhasil', description: 'Berhasil membongkar bluff lawan.' },
  { id: 'challengeFail', group: 'combat', label: 'Tantang Phantom Gagal', description: 'Kartu ternyata jujur dan mendapat bonus +4.' },
  { id: 'leaderSkill', group: 'combat', label: 'Skill Pemimpin (Default)', description: 'Jika Leader faksi belum memiliki file SFX khusus sendiri.' },
  { id: 'overclock', group: 'combat', label: 'Aktivasi Overclock', description: 'Efek tempo cepat saat memakai 2 aksi sekaligus.' },
  { id: 'orderSkill', group: 'combat', label: 'Skill Order Unit (Default)', description: 'Jika kartu Order belum memiliki file SFX khusus sendiri.' },
  { id: 'deathwish', group: 'combat', label: 'Deathwish Terpicu (Default)', description: 'Saat efek terakhir unit yang tumbang aktif.' },
  { id: 'bountyClaim', group: 'combat', label: 'Klaim Buruan / Koalisi', description: 'Saat mengklaim target Buruan atau Bonus Koalisi +2.' },
  { id: 'pass', group: 'combat', label: 'Pemain Memilih Pass', description: 'Saat seorang pemain atau bot memilih Pass.' },
  { id: 'emote', group: 'combat', label: 'Emote & Chat Cepat', description: 'Notifikasi suara saat menerima emote cepat.' },

  { id: 'councilVote', group: 'conquest', label: 'Vote Dewan Wilayah', description: 'Saat suara voting wilayah atau peta dewan dibuka.' },
  { id: 'territoryCapture', group: 'conquest', label: 'Perebutan Wilayah Berhasil', description: 'Saat Lord merebut wilayah atau mengaktifkan pasif wilayah.' },
  { id: 'goblinRaid', group: 'conquest', label: 'Serbuan / Boss Goblin', description: 'Saat Goblin muncul, menyerang, atau ditumbangkan.' },
  { id: 'techUnlock', group: 'conquest', label: 'Riset Teknologi / Draft', description: 'Saat membuka node Pohon Teknologi Faksi atau memilih Dekrit.' },

  { id: 'roundEnd', group: 'match', label: 'Akhir Ronde', description: 'Transisi selesai satu ronde menuju ringkasan.' },
  { id: 'victory', group: 'match', label: 'Kemenangan Duel / Peta', description: 'Suara kemenangan ketika menjadi juara.' },
  { id: 'defeat', group: 'match', label: 'Kekalahan / Gugur', description: 'Suara penutup saat kalah atau tereliminasi.' },
];

export const ALL_BGM_IDS: BgmContextId[] = BGM_SLOT_META.map((m) => m.id);
export const ALL_SFX_IDS: SfxSlotId[] = SFX_SLOT_META.map((m) => m.id);

const VALID_ELEMENTS: ElementType[] = [
  'fire',
  'steel',
  'shadow',
  'void',
  'flesh',
  'arcane',
  'frost',
  'storm',
  'blood',
  'aether',
  'nature',
  'venom',
  'clockwork',
  'psychic',
  'earth',
  'water',
  'wind',
  'sound',
  'gravity',
  'chaos',
];

export const ALL_AUDIO_ELEMENT_IDS: ElementType[] = VALID_ELEMENTS;

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  bgmVolume: 0.45,
  sfxVolume: 0.8,
  buttonVolume: 0.65,
  enableGlobalButtonSfx: true,
  bgm: {},
  sfx: {},
  elementSfx: {},
};

function clampUnit(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}

function cleanUrl(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim().slice(0, 400);
  return trimmed ? trimmed : undefined;
}

export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const rawBgm =
    obj.bgm && typeof obj.bgm === 'object'
      ? (obj.bgm as Record<string, unknown>)
      : {};
  const bgm: Partial<Record<BgmContextId, string>> = {};
  for (const id of ALL_BGM_IDS) {
    const url = cleanUrl(rawBgm[id]);
    if (url) bgm[id] = url;
  }

  const rawSfx =
    obj.sfx && typeof obj.sfx === 'object'
      ? (obj.sfx as Record<string, unknown>)
      : {};
  const sfx: Partial<Record<SfxSlotId, string>> = {};
  for (const id of ALL_SFX_IDS) {
    const url = cleanUrl(rawSfx[id]);
    if (url) sfx[id] = url;
  }

  const rawElem =
    obj.elementSfx && typeof obj.elementSfx === 'object'
      ? (obj.elementSfx as Record<string, unknown>)
      : {};
  const elementSfx: Partial<Record<ElementType, string>> = {};
  for (const el of VALID_ELEMENTS) {
    const url = cleanUrl(rawElem[el]);
    if (url) elementSfx[el] = url;
  }

  return {
    bgmVolume: clampUnit(obj.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    sfxVolume: clampUnit(obj.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
    buttonVolume: clampUnit(obj.buttonVolume, DEFAULT_AUDIO_SETTINGS.buttonVolume),
    enableGlobalButtonSfx:
      typeof obj.enableGlobalButtonSfx === 'boolean'
        ? obj.enableGlobalButtonSfx
        : DEFAULT_AUDIO_SETTINGS.enableGlobalButtonSfx,
    bgm,
    sfx,
    elementSfx,
  };
}
