import type {
  BotDifficulty,
  GameMode,
  MechanicsConfig,
  PresetId,
} from '@aetherboard/shared';

const STORAGE_KEY = 'lb_match_presets_v1';
const MAX_PRESETS = 6;

export interface SavedMatchSetup {
  factionId: string;
  preset: PresetId;
  mechanics: MechanicsConfig;
  mode?: GameMode;
  maxSeats: number;
  allOfOne: boolean;
  enableThereIsNoGod: boolean;
  bannedCardIds: string[];
  botDifficulty?: BotDifficulty;
  practiceCustomDeck?: string[];
  updatedAt: number;
}

export interface NamedMatchPreset {
  id: string;
  name: string;
  setup: SavedMatchSetup;
}

interface PresetStoreData {
  lastSetup: SavedMatchSetup | null;
  presets: NamedMatchPreset[];
}

function defaultStore(): PresetStoreData {
  return {
    lastSetup: null,
    presets: [],
  };
}

function readStore(): PresetStoreData {
  if (typeof window === 'undefined') return defaultStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw) as Partial<PresetStoreData>;
    return {
      lastSetup: parsed.lastSetup ?? null,
      presets: Array.isArray(parsed.presets) ? parsed.presets.slice(0, MAX_PRESETS) : [],
    };
  } catch {
    return defaultStore();
  }
}

function writeStore(data: PresetStoreData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadLastMatchSetup(): SavedMatchSetup | null {
  return readStore().lastSetup;
}

export function saveLastMatchSetup(setup: SavedMatchSetup): void {
  const store = readStore();
  store.lastSetup = {
    ...setup,
    mechanics: { ...setup.mechanics },
    bannedCardIds: [...setup.bannedCardIds],
    practiceCustomDeck: setup.practiceCustomDeck
      ? [...setup.practiceCustomDeck]
      : undefined,
    updatedAt: Date.now(),
  };
  writeStore(store);
}

export function loadMatchPresets(): NamedMatchPreset[] {
  return readStore().presets;
}

export function saveMatchPreset(
  name: string,
  setup: SavedMatchSetup
): NamedMatchPreset[] {
  const cleanName = name.trim().slice(0, 32) || 'Preset Tanpa Nama';
  const store = readStore();
  const entry: NamedMatchPreset = {
    id: `preset_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    setup: {
      ...setup,
      mechanics: { ...setup.mechanics },
      bannedCardIds: [...setup.bannedCardIds],
      practiceCustomDeck: setup.practiceCustomDeck
        ? [...setup.practiceCustomDeck]
        : undefined,
      updatedAt: Date.now(),
    },
  };
  store.presets = [entry, ...store.presets].slice(0, MAX_PRESETS);
  writeStore(store);
  return store.presets;
}

export function deleteMatchPreset(presetId: string): NamedMatchPreset[] {
  const store = readStore();
  store.presets = store.presets.filter((p) => p.id !== presetId);
  writeStore(store);
  return store.presets;
}

export function exportPresetCode(
  name: string,
  setup: SavedMatchSetup
): string {
  const payload = {
    v: 1,
    name: name.trim().slice(0, 32) || 'Preset',
    setup,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `LB1:${btoa(bin)}`;
}

export function importPresetCode(
  rawCode: string
): { ok: true; name: string; setup: SavedMatchSetup } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith('LB1:')) {
    return { ok: false, error: 'Format kode preset harus diawali "LB1:".' };
  }
  try {
    const b64 = trimmed.slice(4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      v?: number;
      name?: unknown;
      setup?: Partial<SavedMatchSetup>;
    };
    const s = parsed.setup;
    if (!s || typeof s.factionId !== 'string' || !s.mechanics) {
      return { ok: false, error: 'Isi kode preset tidak valid atau rusak.' };
    }
    const presetName =
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim().slice(0, 32)
        : 'Preset Impor';
    const setup: SavedMatchSetup = {
      factionId: s.factionId,
      preset: s.preset ?? 'classic',
      mechanics: { ...s.mechanics },
      mode: s.mode,
      maxSeats: typeof s.maxSeats === 'number' ? Math.max(2, Math.min(6, s.maxSeats)) : 2,
      allOfOne: Boolean(s.allOfOne),
      enableThereIsNoGod: Boolean(s.enableThereIsNoGod),
      bannedCardIds: Array.isArray(s.bannedCardIds)
        ? s.bannedCardIds.filter((id): id is string => typeof id === 'string').slice(0, 60)
        : [],
      botDifficulty: s.botDifficulty,
      practiceCustomDeck: Array.isArray(s.practiceCustomDeck)
        ? s.practiceCustomDeck.filter((id): id is string => typeof id === 'string')
        : undefined,
      updatedAt: Date.now(),
    };
    return { ok: true, name: presetName, setup };
  } catch {
    return { ok: false, error: 'Gagal membaca kode preset.' };
  }
}
