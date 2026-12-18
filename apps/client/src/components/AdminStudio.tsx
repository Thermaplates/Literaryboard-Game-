import { lazy, Suspense, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Layers,
  Lock,
  Map as MapIcon,
  Menu,
  Music,
  Network,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  History,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_CONQUEST_LAYOUTS,
  ALL_ENVIRONMENT_EVENTS,
  ALL_TECH_IDS,
  DEFAULT_ASTRA_CATALOG,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CAMPAIGN_CONFIG,
  DEFAULT_CHAMPIONS_CONFIG,
  DEFAULT_CONQUEST_SETTINGS,
  DEFAULT_UI_SETTINGS,
  DEFAULT_VFX_LIBRARY_CONFIG,
  ELEMENT_META,
  ENVIRONMENT_EVENT_CATALOG,
  LEADER_EFFECT_META,
  MIN_DECK_SIZE,
  RARITY_META,
  TECH_CATALOG,
  buildEncountersFromFactions,
  type AstraContentCatalog,
  type AudioSettings,
  type BalanceHistoryEntry,
  type CardDefinition,
  type CardEffectType,
  type CardRarity,
  type CardType,
  type CampaignConfig,
  type ChampionsConfig,
  type ConquestLayoutMode,
  type ConquestSettings,
  type DeathwishEffectType,
  type ElementType,
  type EnvironmentEventType,
  type FactionDefinition,
  type LeaderEffectType,
  type OrderEffectType,
  type RowSlot,
  type ServerTelemetry,
  type TechCardId,
  type UiSettings,
  type VfxLibraryConfig,
} from '@aetherboard/shared';
import { CardBackView } from './CardBackView';
const CodexModal = lazy(() =>
  import('./CodexModal').then((m) => ({ default: m.CodexModal }))
);
import { CardView } from './CardView';
import { CrimsonStar } from './GothicOrnaments';
import { AudioStudioPanel } from './AudioStudioPanel';
import { ConquestEndingsStudio } from './ConquestEndingsStudio';
import { ConquestEventsStudio } from './ConquestEventsStudio';
import { ConquestMapStudio } from './ConquestMapStudio';
import { TelemetryStudioPanel } from './TelemetryStudioPanel';
import { CardAnalyticsStudio } from './CardAnalyticsStudio';
import { BalanceHistoryPanel } from './BalanceHistoryPanel';
import { StorytellingStudioPanel } from './StorytellingStudioPanel';
import { UiStudioPanel } from './UiStudioPanel';
import { VfxStudioPanel } from './VfxStudioPanel';
import { AstraStudioPanel } from './AstraStudioPanel';
import { ChampionsStudioPanel } from './ChampionsStudioPanel';
import { notifyUiSettingsUpdated } from '../contexts/UiSettingsContext';
import { notifyVfxLibraryUpdated } from '../contexts/VfxLibraryContext';
import { sfx } from '../audio/sfx';

const LEADER_EFFECT_OPTIONS: Array<{ value: LeaderEffectType; label: string }> = (
  Object.entries(LEADER_EFFECT_META) as Array<[LeaderEffectType, { label: string; summary: string }]>
).map(([value, meta]) => ({ value, label: meta.label }));

const CARD_EFFECT_OPTIONS: Array<{ value: CardEffectType; label: string }> = [
  { value: 'none', label: 'Tanpa Efek' },
  { value: 'buff_row_all', label: '+Value ke semua sekutu lain sebaris' },
  { value: 'buff_row_top', label: '+Value ke 1 sekutu terkuat sebaris' },
  { value: 'damage_enemy_top', label: '-Value ke unit terkuat lawan' },
  { value: 'damage_choose', label: 'Pilih Target: -Value ke unit lawan pilihan' },
  { value: 'move_enemy_row', label: 'Pilih Target: Pindahkan unit lawan & -Value' },
  { value: 'lock_unit', label: 'Pilih Target: Kunci unit lawan (matikan Engine/Shield/Resilient)' },
  { value: 'drain_choose', label: 'Pilih Target: Serap -Value dari lawan & tambah ke diri sendiri' },
  { value: 'damage_row_all', label: 'Serang Area: -Value ke semua unit lawan di baris seberang' },
  { value: 'scorch_highest', label: 'Scorch (Pilih Baris Lawan): Hancurkan terkuat di baris jika skor ≥ Value' },
  { value: 'execute_choose', label: 'Execute (Pilih Unit): Hancurkan unit lawan pilihan jika skor ≥ Value (1 = selalu)' },
  { value: 'purify_row', label: 'Purify: Lepas Lock, pulihkan poin negatif sebaris (+Value Armor)' },
  { value: 'shield_row_all', label: 'Shield Sebaris: Beri Shield 1x & +Value Armor ke sekutu lain' },
  { value: 'boost_per_element', label: 'Sinergi Elemen: +Value per sekutu se-elemen sebaris' },
  { value: 'boost_per_tag', label: 'Sinergi Tag: +Value per sekutu bertag cocok di papan' },
  { value: 'engine_neighbor', label: 'Engine Buff: +Value ke tetangga tiap akhir giliran' },
  { value: 'engine_damage', label: 'Engine Serang: -Value ke unit terkuat lawan tiap akhir giliran' },
  { value: 'stabilize_row', label: 'Stabilisator Baris: Kebal Overload sebaris (+Value Armor)' },
  { value: 'mark_bounty', label: 'Pilih Target: Tandai Buruan (+1 kartu & +2 buff saat jatuh) & -Value' },
  { value: 'summon_graveyard', label: 'Panggil Kuburan Sendiri (Pilih Kartu): Bangkitkan unit (power ≤ Value) dari buangan sendiri' },
  { value: 'summon_any_graveyard', label: 'Panggil Semua Kuburan (Pilih Kartu): Bangkitkan unit (power ≤ Value) dari kuburan mana saja' },
  { value: 'summon_deck', label: 'Panggil dari Deck (Pilih Kartu): Tarik & turunkan unit (power ≤ Value) dari sisa deck' },
  { value: 'summon_faction_card', label: 'Panggil Kartu Faksi (Pilih Kartu): Ciptakan unit (power ≤ Value) dari katalog faksi' },
  { value: 'clone_self', label: 'Klon Diri: Gandakan unit ini ke baris yang sama (power = Value / dasar)' },
  { value: 'grant_tp_row', label: 'Beri TP Sebaris: +Value Temporary Points (penahan damage & debuff) sebaris' },
  { value: 'swap_power_choose', label: 'Tukar Poin (Pilih Target): Tukar poin efektif unit ini dengan unit lawan' },
  { value: 'steal_buff_choose', label: 'Curi Buff (Pilih Target): Curi buff positif & Shield unit lawan (+Value dmg)' },
  { value: 'berserk_self', label: 'Berserk: +Value per musuh di baris seberang & +2 TP' },
  { value: 'banish_choose', label: 'Banish (Pilih Target): Lenyapkan unit (≤Value) tanpa Kuburan/Deathwish' },
  { value: 'steal_hand_card', label: 'Curi Kartu Tangan: Ambil 1 kartu acak dari tangan/deck lawan' },
  { value: 'seize_unit_choose', label: 'Rebut Unit (Pilih Target): Pindahkan unit lawan (≤Value) ke baris Anda' },
  { value: 'curse_transform', label: 'Kutukan (Pilih Unit Terkuat di Baris): Ganti dengan unit terlemah dari deck lawan; pindahkan buff+TP maks. 50% power dasar' },
  { value: 'consume_ally_choose', label: 'Makan Sekutu (Pilih Unit): Telan sekutu di papan untuk +poin & Deathwish' },
  { value: 'devour_hand_choose', label: 'Makan Kartu Tangan (Pilih Kartu): Telan kartu di tangan (+Power+Value)' },
  { value: 'cosmic_nova', label: 'Nova Kosmik: -Value ke semua unit lawan & +TP semua sekutu' },
  { value: 'cosmic_ascend', label: 'Ascend Kosmik: Gandakan buff, aktifkan Shield, Kebal Overload & +Value TP' },
  { value: 'destroy_enemy_row', label: 'Hancurkan 1 Baris Lawan (Pilih Baris): Lenyapkan seluruh unit terbuka di 1 baris musuh' },
  { value: 'cleaner_row_execute', label: 'Cleaner (Baris Musuh): Execute seluruh unit terbuka di 1 baris musuh yang berkekuatan < Value (mis. 700)' },
  { value: 'chronobreak', label: 'Chronobreak (Rondina): Putar balik waktu lawan — lenyapkan unit terbaru musuh & kikis -Value barisnya' },
  { value: 'clockwork_overdrive', label: 'Overdrive Uap (Rondina): +Value permanen sebaris + konversi 50% Armor jadi Power & +50 Armor' },
  { value: 'alchemical_transmute', label: 'Transmutasi Alkimia (Rondina): Kuras -Value unit terkuat lawan → +Value TP & +Value/2 Armor sebaris' },
  { value: 'lock_row_all', label: 'Lock Area (Legion): Kunci seluruh unit terbuka di 1 baris musuh & -Value dmg' },
  { value: 'swap_ally_row', label: 'Swap Formasi Link (Legion): Pindahkan sekutu mendampingi unit ini untuk Spatial Link (+Value Armor)' },
  { value: 'push_enemy_row', label: 'Dorong Baris Musuh (Legion): Mundurkan seluruh unit di 1 baris musuh ke baris seberangnya (-Value dmg)' },
  { value: 'piercing_row_scorch', label: 'Scorch Sebaris Penembus (Mordred): Hanguskan 1 baris musuh tanpa pandang poin & menembus Shield!' },
  { value: 'siphon_ally_to_one', label: 'Kuras Poin Sekutu ke 1 (Isolde): Kuras poin 1 sekutu hingga tersisa 1 (bukan dimakan) untuk dipakai sendiri!' },
  { value: 'sunclair', label: 'Sunclair (Amaterasu): Hanguskan lurus depan-belakang maks 6 kartu → 1 (Legend/Mitik → 50), kecuali Api / Shield > 100!' },
  { value: 'shuten_mass_execute', label: 'Pembantaian Shuten (Shuten-dōji): Eksekusi maks 4 kartu di 1 baris lawan & pasang Bounty ke sisanya!' },
  { value: 'nullify_eternal_loop', label: 'The Null: Putus Loop Abadi & Seri Kehampaan (∞)' },
  { value: 'spy_draw', label: 'Spy: Masuk tengah baris lawan & tarik +Value kartu' },
  { value: 'weather_frost', label: 'Cuaca Frost (-55 / -2 baris lawan)' },
  { value: 'weather_rally', label: 'Cuaca Rally (+55 / +2 baris sendiri)' },
  { value: 'weather_corrosion', label: 'Cuaca Korosi (-45 / -1 unit terkuat tiap giliran)' },
  { value: 'weather_eclipse', label: 'Cuaca Gerhana (Shadow/Void ±70, Fire/Bio ∓70)' },
  { value: 'weather_bloodmoon', label: 'Cuaca Bulan Darah (+85 / +3 unit, Overload > 350)' },
  { value: 'weather_storm', label: 'Cuaca Badai (-65 / -2 tepi kiri/kanan selama 2 giliran)' },
  { value: 'weather_clear', label: 'Cuaca Clear (hapus semua cuaca)' },
];

function createEmptyCard(): CardDefinition {
  return {
    id: `card_${Date.now()}`,
    name: 'Kartu Baru',
    type: 'unit',
    row: 'front',
    power: 5,
    element: 'shadow',
    effect: 'none',
    effectValue: 0,
    orderEffect: 'none',
    orderValue: 2,
    deathwishEffect: 'none',
    deathwishValue: 2,
    rarity: 'common',
    armor: 0,
    shield: false,
    resilient: false,
    immune: false,
    overloadImmune: false,
    chronoImmune: false,
    taunt: false,
    tempPower: 0,
    ritualOnly: false,
    infinitePower: false,
    conquestOnly: false,
    rareDropChance: 0.05,
    oncePerMatch: false,
    tags: [],
    artImageUrl: '',
    borderImageUrl: '',
    description: 'Unit baru faksi penulis.',
  };
}

function createEmptyFaction(): FactionDefinition {
  const id = `faction_${Date.now()}`;
  return {
    id,
    authorName: 'Penulis Baru',
    universeTitle: 'Dunia Baru',
    description: 'Deskripsi singkat semesta karya.',
    themeColor: '#1B1919',
    accentColor: '#D4A351',
    defaultBorderImageUrl: '',
    cardBackImageUrl: '',
    leader: {
      id: `${id}_leader`,
      name: 'Penulis Baru',
      skillName: 'Inspirasi Karya',
      scope: 'match',
      effect: 'buff_front_all',
      effectValue: 2,
      artImageUrl: '',
      description: '1x per Duel: +2 ke semua unit di Baris Depan sendiri.',
    },
    cards: [createEmptyCard()],
  };
}

export function AdminStudio() {
  const [pin, setPin] = useState(
    () => (typeof window !== 'undefined' ? sessionStorage.getItem('admin_pin') ?? '' : '')
  );
  const [unlocked, setUnlocked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [factions, setFactions] = useState<FactionDefinition[]>([]);
  const [selectedFactionId, setSelectedFactionId] = useState<string>('');
  const [tab, setTab] = useState<'faction' | 'cards' | 'conquest' | 'champions' | 'astra' | 'audio' | 'ui' | 'vfx' | 'storytelling' | 'telemetry' | 'balance' | 'analytics'>('faction');
  const [selectedCardIdx, setSelectedCardIdx] = useState<number>(0);
  const [conquestSettings, setConquestSettings] = useState<ConquestSettings>(
    DEFAULT_CONQUEST_SETTINGS
  );
  const [championsConfig, setChampionsConfig] = useState<ChampionsConfig>(
    DEFAULT_CHAMPIONS_CONFIG
  );
  const [astraCatalog, setAstraCatalog] = useState<AstraContentCatalog>(
    DEFAULT_ASTRA_CATALOG
  );
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(
    DEFAULT_AUDIO_SETTINGS
  );
  const [uiSettings, setUiSettings] = useState<UiSettings>(
    DEFAULT_UI_SETTINGS
  );
  const [vfxLibrary, setVfxLibrary] = useState<VfxLibraryConfig>(
    DEFAULT_VFX_LIBRARY_CONFIG
  );
  const [campaignConfig, setCampaignConfig] = useState<CampaignConfig>(
    DEFAULT_CAMPAIGN_CONFIG
  );
  const [conquestSubTab, setConquestSubTab] = useState<
    'rules' | 'bosses' | 'events' | 'map' | 'endings'
  >('rules');
  const [telemetry, setTelemetry] = useState<ServerTelemetry | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState<boolean>(false);
  const [balanceHistory, setBalanceHistory] = useState<BalanceHistoryEntry[]>([]);
  const [loadingBalanceHistory, setLoadingBalanceHistory] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [showCodex, setShowCodex] = useState<boolean>(false);
  const [factionSearch, setFactionSearch] = useState<string>('');

  const selectedFaction = factions.find((f) => f.id === selectedFactionId);
  const selectedCard = selectedFaction?.cards[selectedCardIdx];
  const [tagsDraft, setTagsDraft] = useState<string>('');

  useEffect(() => {
    setTagsDraft((selectedCard?.tags ?? []).join(', '));
  }, [selectedFactionId, selectedCardIdx, selectedCard?.id]);

  const headers = (json = true): HeadersInit => ({
    'x-admin-pin': pin,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  });

  const loadWithPin = async (pinVal: string): Promise<boolean> => {
    const verify = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: { 'x-admin-pin': pinVal },
    });
    if (!verify.ok) {
      if (verify.status === 404) {
        setAuthError(
          'Endpoint /api/admin/verify tidak ditemukan (404). Hentikan server lama (Ctrl+C) lalu jalankan ulang npm start.'
        );
        return false;
      }
      const body = (await verify.json().catch(() => ({}))) as { error?: string };
      setAuthError(body.error ?? `Akses ditolak (HTTP ${verify.status}).`);
      return false;
    }
    const [res, cqRes, champRes, astraRes, auRes, uiRes, vfxRes, campRes, telRes, balanceRes] = await Promise.all([
      fetch('/api/admin/factions', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/conquest-settings', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/champions/config', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/astra/catalog', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/audio-settings', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/ui-settings', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/vfx-library', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/campaign', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/telemetry', {
        headers: { 'x-admin-pin': pinVal },
      }),
      fetch('/api/admin/balance-history', {
        headers: { 'x-admin-pin': pinVal },
      }),
    ]);
    const data = (await res.json()) as { factions: FactionDefinition[] };
    if (cqRes.ok) {
      const cqData = (await cqRes.json()) as { settings?: ConquestSettings };
      if (cqData.settings) setConquestSettings(cqData.settings);
    }
    if (champRes.ok) {
      const champData = (await champRes.json()) as { config?: ChampionsConfig };
      if (champData.config) setChampionsConfig(champData.config);
    }
    if (astraRes.ok) {
      const astraData = (await astraRes.json()) as { catalog?: AstraContentCatalog };
      if (astraData.catalog) setAstraCatalog(astraData.catalog);
    }
    if (auRes.ok) {
      const auData = (await auRes.json()) as { settings?: AudioSettings };
      if (auData.settings) {
        setAudioSettings(auData.settings);
        sfx.applySettings(auData.settings);
      }
    }
    if (uiRes.ok) {
      const uiData = (await uiRes.json()) as { settings?: UiSettings };
      if (uiData.settings) setUiSettings(uiData.settings);
    }
    if (vfxRes.ok) {
      const vfxData = (await vfxRes.json()) as { config?: VfxLibraryConfig };
      if (vfxData.config) setVfxLibrary(vfxData.config);
    }
    if (campRes.ok) {
      const campData = (await campRes.json()) as { campaign?: CampaignConfig };
      if (campData.campaign) setCampaignConfig(campData.campaign);
    }
    if (telRes.ok) {
      const telData = (await telRes.json()) as { telemetry?: ServerTelemetry };
      if (telData.telemetry) {
        setTelemetry(telData.telemetry);
      }
    }
    if (balanceRes.ok) {
      const balanceData = (await balanceRes.json()) as { entries?: BalanceHistoryEntry[] };
      if (balanceData.entries) setBalanceHistory(balanceData.entries);
    }
    sessionStorage.setItem('admin_pin', pinVal);
    setFactions(data.factions);
    setSelectedFactionId(data.factions[0]?.id ?? '');
    setUnlocked(true);
    return true;
  };

  const fetchTelemetry = async (): Promise<void> => {
    setLoadingTelemetry(true);
    try {
      const r = await fetch('/api/admin/telemetry', { headers: headers() });
      if (r.ok) {
        const d = (await r.json()) as { telemetry?: ServerTelemetry };
        if (d.telemetry) setTelemetry(d.telemetry);
      }
    } catch {
      // ignore
    } finally {
      setLoadingTelemetry(false);
    }
  };

  const fetchBalanceHistory = async (): Promise<boolean> => {
    setLoadingBalanceHistory(true);
    try {
      const res = await fetch('/api/admin/balance-history', { headers: headers() });
      if (!res.ok) {
        setStatusMsg(`Gagal memuat riwayat balancing (HTTP ${res.status}).`);
        return false;
      }
      const data = (await res.json()) as { entries?: BalanceHistoryEntry[] };
      if (!Array.isArray(data.entries)) {
        setStatusMsg('Format riwayat balancing dari server tidak valid.');
        return false;
      }
      setBalanceHistory(data.entries);
      return true;
    } catch {
      setStatusMsg('Gagal terhubung saat memuat riwayat balancing.');
      return false;
    } finally {
      setLoadingBalanceHistory(false);
    }
  };

  const handleResetTelemetry = async (): Promise<void> => {
    if (!window.confirm('Yakin ingin mereset seluruh data telemetry pertandingan server?')) return;
    setLoadingTelemetry(true);
    try {
      const r = await fetch('/api/admin/telemetry/reset', {
        method: 'POST',
        headers: headers(),
      });
      if (r.ok) {
        const d = (await r.json()) as { telemetry?: ServerTelemetry };
        if (d.telemetry) {
          setTelemetry(d.telemetry);
          setStatusMsg('✓ Data telemetry pertandingan berhasil direset.');
        }
      }
    } catch {
      setStatusMsg('⚠ Gagal mereset data telemetry.');
    } finally {
      setLoadingTelemetry(false);
    }
  };

  useEffect(() => {
    const saved = sessionStorage.getItem('admin_pin');
    if (saved) {
      void loadWithPin(saved);
    }
  }, []);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await loadWithPin(pin);
    } catch {
      setAuthError('Gagal terhubung ke server.');
    }
  };

  const handleResetSeed = async () => {
    const res = await fetch('/api/admin/reset-seed', {
      method: 'POST',
      headers: headers(false),
    });
    const data = (await res.json()) as { factions?: FactionDefinition[] };
    if (res.ok && data.factions) {
      setFactions(data.factions);
      setSelectedFactionId(data.factions[0]?.id ?? '');
      setSelectedCardIdx(0);
      await fetchBalanceHistory();
      setStatusMsg('✓ Dikembalikan ke starter seed terbaru (20 kartu standar, 22 kartu faksi Tiongkok).');
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem('admin_pin');
    setPin('');
    setUnlocked(false);
  };

  const updateFactionLocal = (updated: FactionDefinition) => {
    setFactions((prev) =>
      prev.map((f) => (f.id === updated.id ? updated : f))
    );
  };

  const saveFactionToServer = async (faction: FactionDefinition) => {
    setStatusMsg(null);
    const res = await fetch(
      `/api/admin/factions/${encodeURIComponent(faction.id)}`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify(faction),
      }
    );
    const data = (await res.json()) as {
      factions?: FactionDefinition[];
      error?: string;
    };
    if (!res.ok) {
      setStatusMsg(`Gagal menyimpan: ${data.error ?? 'Error'}`);
      return;
    }
    if (data.factions) setFactions(data.factions);
    const historyLoaded = await fetchBalanceHistory();
    setStatusMsg(
      historyLoaded
        ? `✓ Faksi "${faction.authorName}" tersimpan; riwayat balancing diperbarui.`
        : `Faksi "${faction.authorName}" tersimpan, tetapi riwayat balancing gagal dimuat.`
    );
  };

  const handleDeleteFaction = async (id: string) => {
    const res = await fetch(`/api/admin/factions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(false),
    });
    const data = (await res.json()) as {
      factions?: FactionDefinition[];
      error?: string;
    };
    if (!res.ok) {
      setStatusMsg(`Gagal menghapus: ${data.error ?? 'Error'}`);
      return;
    }
    if (data.factions) {
      setFactions(data.factions);
      setSelectedFactionId(data.factions[0]?.id ?? '');
    }
    await fetchBalanceHistory();
    setStatusMsg('✓ Faksi dihapus.');
  };

  const uploadImage = async (
    kind: 'art' | 'borders' | 'backs' | 'audio' | 'maps',
    file: File
  ): Promise<string | null> => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`/api/admin/upload/${kind}`, {
      method: 'POST',
      headers: { 'x-admin-pin': pin },
      body: form,
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      setStatusMsg(`Upload gagal: ${data.error ?? 'Error'}`);
      return null;
    }
    return data.url;
  };

  const uploadAudio = (file: File) => uploadImage('audio', file);

  const handleExport = async () => {
    const res = await fetch('/api/admin/export', { headers: headers(false) });
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'factions-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as {
        factions?: FactionDefinition[];
        error?: string;
      };
      if (!res.ok || !data.factions) {
        setStatusMsg(`Import gagal: ${data.error ?? 'Error'}`);
        return;
      }
      setFactions(data.factions);
      setSelectedFactionId(data.factions[0]?.id ?? '');
      await fetchBalanceHistory();
      setStatusMsg('✓ Data faksi berhasil di-import.');
    } catch {
      setStatusMsg('File JSON tidak valid.');
    }
  };

  if (!unlocked) {
    return (
      <div className="min-h-screen admin-atelier text-[#EFE6D5] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-md grimoire-dialog p-6 space-y-5 animate-reveal-pop"
        >
          <div className="text-center space-y-1.5 pb-3 border-b border-[#C9A66B]/20">
            <Lock className="w-7 h-7 text-[#C9A66B] mx-auto" strokeWidth={1.5} />
            <div className="text-[10px] font-display uppercase tracking-[0.24em] text-[#C9A66B]">
              Archivist Atelier
            </div>
            <h1 className="font-display text-2xl uppercase tracking-[0.14em] text-[#EFE6D5]">
              Akses Admin Studio
            </h1>
          </div>

          {authError && (
            <div className="rounded-[2px] bg-[#551414]/60 border border-[#7E2422] px-3 py-2 text-xs text-[#FFFDF7]">
              {authError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]">
              Admin PIN
            </label>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan ADMIN_PIN"
              className="w-full rounded-[2px] bg-[#171514] border border-[#C9A66B]/35 px-4 py-2.5 text-[#EFE6D5] placeholder:text-[#8C847B] focus:outline-none focus:border-[#C9A66B]"
            />
          </div>

          <div className="flex gap-2">
            <a
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-[2px] bg-[#161413] border border-[#C9A66B]/30 hover:border-[#C9A66B] px-4 py-2.5 font-display uppercase tracking-[0.12em] text-xs text-[#EFE6D5] transition"
            >
              <ArrowLeft className="w-4 h-4 text-[#C9A66B]" strokeWidth={1.5} />
              Game
            </a>
            <button
              type="submit"
              className="flex-1 rounded-md bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7] font-medium py-2.5 cursor-pointer"
            >
              Buka Creator Studio
            </button>
          </div>
        </form>
      </div>
    );
  }

  const isFactionSection = tab === 'faction' || tab === 'cards';
  const navGroups: Array<{
    label: string;
    items: Array<{
      id: string;
      active: boolean;
      label: string;
      subtitle: string;
      icon: typeof Layers;
      badge?: string;
      onClick: () => void;
    }>;
  }> = [
    {
      label: 'Konten Game',
      items: [
        {
          id: 'faction' as const,
          active: isFactionSection,
          label: 'Faksi & Kartu',
          subtitle: 'Kelola faksi, pemimpin, kartu, efek & border 2-layer',
          icon: Layers,
          badge: `${factions.length}`,
          onClick: () => {
            if (!isFactionSection) setTab('faction');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'storytelling' as const,
          active: tab === 'storytelling',
          label: 'Storytelling (Campaign)',
          subtitle: 'Prolog, dialog Visual Novel, ekspresi sprite & chapter',
          icon: BookOpen,
          badge: `${campaignConfig.chapters.length} ch`,
          onClick: () => {
            setTab('storytelling');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'conquest' as const,
          active: tab === 'conquest',
          label: 'Perang Lord & Wilayah',
          subtitle: 'Aturan 3–6P, Boss, Event, Peta Kustom & Ending Faksi',
          icon: MapIcon,
          onClick: () => {
            setTab('conquest');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'champions' as const,
          active: tab === 'champions',
          label: 'Champions Raid (Vault)',
          subtitle: 'Champion Mythic–Epic, Kartu Skill & Gelombang Boss',
          icon: Swords,
          badge: `${buildEncountersFromFactions(factions, championsConfig).length} raid`,
          onClick: () => {
            setTab('champions');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'astra' as const,
          active: tab === 'astra',
          label: 'Project ASTRA (Roleplay)',
          subtitle: 'Ruleset, Formula, Ras, Kelas, Origin, Skill, Item, Sihir & Bestiary',
          icon: Sparkles,
          badge: `${astraCatalog.rulesets.length} rules`,
          onClick: () => {
            setTab('astra');
            setMobileNavOpen(false);
          },
        },
      ],
    },
    {
      label: 'Visual & Audio',
      items: [
        {
          id: 'ui' as const,
          active: tab === 'ui',
          label: 'Tampilan & Gambar',
          subtitle: 'Latar menu, logo elemen & badge rank pemain',
          icon: ImageIcon,
          onClick: () => {
            setTab('ui');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'vfx' as const,
          active: tab === 'vfx',
          label: 'VFX Studio (2D & Pixi)',
          subtitle: 'Library animasi Low/Med/High Wilayah, Duel & Champions',
          icon: Sparkles,
          badge: `${vfxLibrary.presets.length}`,
          onClick: () => {
            setTab('vfx');
            setMobileNavOpen(false);
          },
        },
        {
          id: 'audio' as const,
          active: tab === 'audio',
          label: 'Audio & Musik',
          subtitle: 'BGM per konteks, SFX khusus & volume default',
          icon: Music,
          onClick: () => {
            setTab('audio');
            setMobileNavOpen(false);
          },
        },
      ],
    },
    {
      label: 'Analitik & Balance',
      items: [
        {
          id: 'telemetry' as const,
          active: tab === 'telemetry',
          label: 'Balancing & Telemetry',
          subtitle: 'Winrate, penggunaan kartu & statistik server',
          icon: BarChart3,
          onClick: () => {
            setTab('telemetry');
            setMobileNavOpen(false);
            void fetchTelemetry();
          },
        },
        {
          id: 'balance' as const,
          active: tab === 'balance',
          label: 'Riwayat Buff / Nerf',
          subtitle: 'Catatan perubahan statistik faksi & kartu',
          icon: History,
          onClick: () => {
            setTab('balance');
            setMobileNavOpen(false);
            void fetchBalanceHistory();
          },
        },
        {
          id: 'analytics' as const,
          active: tab === 'analytics',
          label: 'World Graph & Radar',
          subtitle: 'Peta relasi kartu & radar kekuatan faksi',
          icon: Network,
          onClick: () => {
            setTab('analytics');
            setMobileNavOpen(false);
          },
        },
      ],
    },
  ];

  const activeNavMeta = (() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.active) {
          return { groupLabel: group.label, ...item };
        }
      }
    }
    return {
      groupLabel: 'Konten Game',
      label: 'Faksi & Kartu',
      subtitle: 'Manajemen Faksi, Kartu & Border 2-Layer',
    };
  })();

  const filteredFactions = factionSearch.trim()
    ? factions.filter(
        (f) =>
          f.authorName.toLowerCase().includes(factionSearch.trim().toLowerCase()) ||
          f.universeTitle.toLowerCase().includes(factionSearch.trim().toLowerCase())
      )
    : factions;

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full bg-[#121011] border-r border-[#551414]">
      {/* Brand Header */}
      <div className="h-14 shrink-0 px-3 border-b border-[#551414] flex items-center justify-between gap-2 bg-[#161213]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#2A1415] border border-[#A6834B]/70 flex items-center justify-center shrink-0">
            <CrimsonStar className="w-3.5 h-3.5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[9px] font-quill italic uppercase tracking-widest text-[#D4A351] truncate">
                Literary Board
              </div>
              <div className="font-gothic text-lg text-[#FFFDF7] leading-none truncate">
                Creator Studio
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="hidden lg:inline-flex p-1.5 rounded-md border border-[#3C3C3C] bg-[#181515] hover:border-[#A6834B] text-[#D9D9D9] cursor-pointer shrink-0"
          title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden inline-flex p-1.5 rounded-md border border-[#3C3C3C] bg-[#181515] text-[#D9D9D9] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto slim-scroll p-2.5 space-y-4">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#A6834B]/80">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold border transition cursor-pointer ${
                    collapsed ? 'justify-center' : 'justify-between'
                  } ${
                    item.active
                      ? 'bg-[#7E2422] border-[#D4A351]/80 text-[#FFFDF7] shadow-md'
                      : 'bg-transparent border-transparent hover:bg-[#1B1718] hover:border-[#3C3C3C] text-[#D9D9D9]/85 hover:text-[#FFFDF7]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.active ? 'text-[#FDE68A]' : 'text-[#A6834B]'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badge && (
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-mono ${
                        item.active
                          ? 'bg-black/35 text-[#FDE68A]'
                          : 'bg-[#1A1718] border border-[#3C3C3C] text-[#D9D9D9]/70'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar Footer Utility */}
      <div className="shrink-0 p-2.5 border-t border-[#551414] bg-[#141112] space-y-1.5">
        <button
          type="button"
          onClick={() => {
            setShowCodex(true);
            setMobileNavOpen(false);
          }}
          title="Codex Elemen, Efek, Order & Kata Kunci"
          className={`w-full inline-flex items-center gap-2 rounded-lg bg-[#241B14] hover:bg-[#33241A] border border-[#D4A351]/70 px-3 py-2 text-xs font-semibold text-[#FDE68A] cursor-pointer transition ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>Codex Efek &amp; Elemen</span>}
        </button>
        <a
          href="/"
          title="Kembali ke Game"
          className={`w-full inline-flex items-center gap-2 rounded-lg bg-[#FFFDF7] hover:bg-[#E5E2DC] text-[#141313] font-semibold px-3 py-2 text-xs transition ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>Kembali ke Game</span>}
        </a>
        <button
          type="button"
          onClick={handleLock}
          title="Kunci Studio"
          className={`w-full inline-flex items-center gap-2 rounded-lg bg-[#181415] hover:bg-[#551414]/45 border border-[#551414] px-3 py-2 text-xs text-[#FCA5A5] cursor-pointer transition ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>Kunci Studio</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden admin-atelier text-[#EFE6D5] flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen border-r border-[#C9A66B]/20 transition-all duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 grimoire-backdrop flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full border-r border-[#C9A66B]/30 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Dynamic Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:h-screen lg:overflow-hidden">
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 h-14 shrink-0 grimoire-dialog-header px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex p-1.5 rounded-[2px] border border-[#C9A66B]/35 bg-[#161413] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer shrink-0"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[9px] font-display uppercase tracking-[0.18em] text-[#D9D2C5]/60 truncate">
                <span className="text-[#C9A66B]">
                  {activeNavMeta.groupLabel}
                </span>
                <span>/</span>
                <span className="text-[#EFE6D5] truncate">
                  {activeNavMeta.label}
                </span>
              </div>
              <h1 className="font-display text-base sm:text-xl uppercase tracking-[0.12em] text-[#EFE6D5] leading-tight truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#181515] hover:bg-[#241E1E] border border-[#3C3C3C] hover:border-[#A6834B] px-2.5 py-1.5 text-[11px] text-[#D9D9D9] cursor-pointer"
              title="Export seluruh faksi ke JSON"
            >
              <Download className="w-3.5 h-3.5 text-[#D4A351]" />
              <span className="hidden sm:inline">Export</span>
            </button>

            <label
              className="inline-flex items-center gap-1.5 rounded-md bg-[#181515] hover:bg-[#241E1E] border border-[#3C3C3C] hover:border-[#A6834B] px-2.5 py-1.5 text-[11px] text-[#D9D9D9] cursor-pointer"
              title="Import faksi dari JSON"
            >
              <Upload className="w-3.5 h-3.5 text-[#93C5FD]" />
              <span className="hidden sm:inline">Import</span>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImport}
              />
            </label>

            <button
              type="button"
              onClick={handleResetSeed}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#181515] hover:bg-[#2A1516] border border-[#551414] px-2.5 py-1.5 text-[11px] text-[#FCA5A5] cursor-pointer"
              title="Reset faksi ke bawaan"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reset Seed</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 min-h-0 overflow-y-auto slim-scroll admin-scroll-pane">
          <div className="w-full max-w-[1440px] mx-auto p-3 sm:p-5 lg:p-6 space-y-4">
          {statusMsg && (
            <div className="rounded-lg bg-[#1C1617] border border-[#D4A351]/70 px-4 py-2 text-xs text-[#FFFDF7] flex items-center justify-between gap-2 shadow-lg">
              <span>{statusMsg}</span>
              <button
                type="button"
                onClick={() => setStatusMsg('')}
                className="p-0.5 rounded hover:bg-white/10 text-[#D9D9D9] cursor-pointer shrink-0"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {tab === 'analytics' ? (
          <CardAnalyticsStudio
            factions={factions}
            campaignConfig={campaignConfig}
            onOpenStorytelling={() => setTab('storytelling')}
          />
        ) : tab === 'champions' ? (
          <ChampionsStudioPanel
            config={championsConfig}
            factions={factions}
            vfxPresets={vfxLibrary.presets}
            onChange={setChampionsConfig}
            uploadArtImage={(file) => uploadImage('art', file)}
            onSave={async (next) => {
              const r = await fetch('/api/admin/champions/config', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              const d = (await r.json().catch(() => ({}))) as {
                config?: ChampionsConfig;
                error?: string;
              };
              if (r.ok && d.config) {
                setChampionsConfig(d.config);
                setStatusMsg('✓ Konfigurasi Champions Raid & Kartu Skill berhasil disimpan!');
              } else {
                setStatusMsg(`Gagal menyimpan Champions Config: ${d.error ?? 'Validasi gagal'}`);
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/champions/config/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { config: ChampionsConfig };
                setChampionsConfig(d.config);
                setStatusMsg('✓ Konfigurasi Champions Raid dikembalikan ke bawaan.');
              }
            }}
          />
        ) : tab === 'astra' ? (
          <AstraStudioPanel
            catalog={astraCatalog}
            onChange={setAstraCatalog}
            uploadMapImage={(file) => uploadImage('maps', file)}
            uploadArtImage={(file) => uploadImage('art', file)}
            adminHeaders={headers}
            onSave={async (next) => {
              const r = await fetch('/api/admin/astra/catalog', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              const d = (await r.json().catch(() => ({}))) as {
                catalog?: AstraContentCatalog;
                error?: string;
              };
              if (r.ok && d.catalog) {
                setAstraCatalog(d.catalog);
                setStatusMsg('✓ Katalog Project ASTRA berhasil disimpan & langsung aktif!');
              } else {
                setStatusMsg(`Gagal menyimpan Katalog ASTRA: ${d.error ?? 'Validasi gagal'}`);
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/astra/catalog/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { catalog: AstraContentCatalog };
                setAstraCatalog(d.catalog);
                setStatusMsg('✓ Katalog Project ASTRA dikembalikan ke bawaan.');
              }
            }}
          />
        ) : tab === 'balance' ? (
          <BalanceHistoryPanel
            entries={balanceHistory}
            loading={loadingBalanceHistory}
            onRefresh={() => void fetchBalanceHistory()}
            adminHeaders={headers}
          />
        ) : tab === 'storytelling' ? (
          <StorytellingStudioPanel
            config={campaignConfig}
            factions={factions}
            onChange={setCampaignConfig}
            uploadArt={(file) => uploadImage('art', file)}
            uploadAudio={uploadAudio}
            onSave={async (next) => {
              const r = await fetch('/api/admin/campaign', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              if (r.ok) {
                const d = (await r.json()) as { campaign: CampaignConfig };
                setCampaignConfig(d.campaign);
                setStatusMsg('✓ Pengaturan Storytelling & Campaign disimpan!');
              } else {
                setStatusMsg('Gagal menyimpan Storytelling & Campaign.');
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/campaign/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { campaign: CampaignConfig };
                setCampaignConfig(d.campaign);
                setStatusMsg('✓ Pengaturan Storytelling dikembalikan ke cerita bawaan.');
              }
            }}
          />
        ) : tab === 'ui' ? (
          <UiStudioPanel
            settings={uiSettings}
            onChange={setUiSettings}
            uploadArt={(file) => uploadImage('art', file)}
            onSave={async (next) => {
              const r = await fetch('/api/admin/ui-settings', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              if (r.ok) {
                const d = (await r.json()) as { settings: UiSettings };
                setUiSettings(d.settings);
                notifyUiSettingsUpdated(d.settings);
                setStatusMsg('✓ Gambar & tampilan layar awal berhasil disimpan!');
              } else {
                setStatusMsg('Gagal menyimpan gambar tampilan.');
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/ui-settings/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { settings: UiSettings };
                setUiSettings(d.settings);
                notifyUiSettingsUpdated(d.settings);
                setStatusMsg('✓ Gambar tampilan layar awal dikembalikan ke bawaan.');
              }
            }}
          />
        ) : tab === 'vfx' ? (
          <VfxStudioPanel
            config={vfxLibrary}
            onChange={setVfxLibrary}
            uploadArtImage={(file) => uploadImage('art', file)}
            uploadAudio={uploadAudio}
            onSave={async (next) => {
              const r = await fetch('/api/admin/vfx-library', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              const d = (await r.json().catch(() => ({}))) as {
                config?: VfxLibraryConfig;
                error?: string;
              };
              if (r.ok && d.config) {
                setVfxLibrary(d.config);
                notifyVfxLibraryUpdated(d.config);
                setStatusMsg('✓ Library VFX Studio berhasil disimpan & langsung aktif di seluruh mode!');
              } else {
                setStatusMsg(`Gagal menyimpan Library VFX: ${d.error ?? 'Validasi gagal'}`);
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/vfx-library/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { config: VfxLibraryConfig };
                setVfxLibrary(d.config);
                notifyVfxLibraryUpdated(d.config);
                setStatusMsg('✓ Library VFX dikembalikan ke preset bawaan.');
              }
            }}
          />
        ) : tab === 'audio' ? (
          <AudioStudioPanel
            settings={audioSettings}
            onChange={setAudioSettings}
            uploadAudio={uploadAudio}
            onSave={async (next) => {
              const r = await fetch('/api/admin/audio-settings', {
                method: 'PUT',
                headers: headers(),
                body: JSON.stringify(next),
              });
              if (r.ok) {
                const d = (await r.json()) as { settings: AudioSettings };
                setAudioSettings(d.settings);
                sfx.applySettings(d.settings);
                setStatusMsg('✓ Pengaturan Audio & Musik Custom disimpan!');
              } else {
                setStatusMsg('Gagal menyimpan pengaturan Audio.');
              }
            }}
            onReset={async () => {
              const r = await fetch('/api/admin/audio-settings/reset', {
                method: 'POST',
                headers: headers(false),
              });
              if (r.ok) {
                const d = (await r.json()) as { settings: AudioSettings };
                setAudioSettings(d.settings);
                sfx.applySettings(d.settings);
                setStatusMsg('✓ Pengaturan Audio dikembalikan ke suara sintetis bawaan.');
              }
            }}
          />
        ) : tab === 'conquest' ? (
          <section className="bg-[#141313] border border-[#551414] rounded-xl p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
              <div>
                <h2 className="font-gothic text-2xl text-[#FFFDF7]">
                  Pengaturan Mode Perang Lord (3–6 Pemain)
                </h2>
                <p className="text-[11px] text-[#D9D9D9]/75">
                  Atur aturan wilayah, Pohon Teknologi, Boss & Unit Pengganggu NPC dinamis, serta seluruh Event Acak dan hadiah statistiknya.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[#3C3C3C] bg-[#181515] p-0.5">
                  {(
                    [
                      { id: 'rules', label: 'Aturan Umum & Peta' },
                      { id: 'bosses', label: 'Boss & NPC Dinamis' },
                      { id: 'events', label: 'Event Acak Dinamis' },
                      { id: 'map', label: 'Peta Kustom' },
                      { id: 'endings', label: 'Ending Faksi (MK)' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setConquestSubTab(st.id)}
                      className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                        conquestSubTab === st.id
                          ? 'bg-[#7E2422] text-[#FFFDF7]'
                          : 'text-[#D9D9D9]/80 hover:text-[#FFFDF7]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/admin/conquest-settings/reset', {
                      method: 'POST',
                      headers: headers(false),
                    });
                    if (r.ok) {
                      const d = (await r.json()) as { settings: ConquestSettings };
                      setConquestSettings(d.settings);
                      setStatusMsg('✓ Pengaturan Perang Lord dikembalikan ke bawaan.');
                    }
                  }}
                  className="rounded-md bg-[#181515] hover:bg-[#241E1E] border border-[#3C3C3C] px-3 py-2 text-[#D9D9D9] cursor-pointer"
                >
                  Reset Bawaan
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/admin/conquest-settings', {
                      method: 'PUT',
                      headers: headers(),
                      body: JSON.stringify(conquestSettings),
                    });
                    if (r.ok) {
                      const d = (await r.json()) as { settings: ConquestSettings };
                      setConquestSettings(d.settings);
                      setStatusMsg('✓ Pengaturan Perang Lord disimpan!');
                    } else {
                      setStatusMsg('Gagal menyimpan pengaturan Perang Lord.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] px-4 py-2 font-semibold text-[#FFFDF7] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Perang Lord
                </button>
              </div>
            </div>

            <div className="lg:max-h-[calc(100vh-13.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-5">
            {conquestSubTab === 'bosses' || conquestSubTab === 'events' ? (
              <ConquestEventsStudio
                mode={conquestSubTab}
                settings={conquestSettings}
                onChange={setConquestSettings}
                uploadImage={uploadImage}
                uploadAudio={uploadAudio}
              />
            ) : conquestSubTab === 'map' ? (
              <ConquestMapStudio
                settings={conquestSettings}
                factions={factions}
                onChange={setConquestSettings}
                uploadMap={(file) => uploadImage('maps', file)}
                uploadAudio={uploadAudio}
              />
            ) : conquestSubTab === 'endings' ? (
              <ConquestEndingsStudio
                settings={conquestSettings}
                factions={factions}
                onChange={setConquestSettings}
                uploadArt={(file) => uploadImage('art', file)}
                uploadAudio={uploadAudio}
              />
            ) : (
            <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { key: 'defaultMaxRounds' as const, label: 'Default Ronde (5–10)', min: 5, max: 10 },
                { key: 'neutralTerritoriesCount' as const, label: 'Wilayah Netral (2–6)', min: 2, max: 6 },
                { key: 'voteSeconds' as const, label: 'Timer Voting (10–45d)', min: 10, max: 45 },
                { key: 'techDraftSeconds' as const, label: 'Timer Tech (10–30d)', min: 10, max: 30 },
                { key: 'defenderBonus' as const, label: 'Bonus Tuan Rumah (0–5)', min: 0, max: 5 },
              ].map((fld) => (
                <div key={fld.key}>
                  <label className="block text-[#D9D9D9]/80 mb-1">{fld.label}</label>
                  <input
                    type="number"
                    min={fld.min}
                    max={fld.max}
                    value={conquestSettings[fld.key]}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        [fld.key]: Number(e.target.value) || fld.min,
                      }))
                    }
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                  />
                </div>
              ))}
            </div>

            {/* Trial Circular Board Layouts */}
            <div className="rounded-lg border border-[#A6834B]/60 bg-[#181515] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#D4A351]">
                    Mode Tata Letak 1 Papan Melingkar (Aktifkan / Nonaktifkan Uji Coba)
                  </div>
                  <div className="text-[11px] text-[#D9D9D9]/75">
                    Pilih layout mana saja yang muncul di tombol pengubah layar saat duel 3–6P.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#D9D9D9]/75">Default:</span>
                  <select
                    value={conquestSettings.defaultLayout}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        defaultLayout: e.target.value as ConquestLayoutMode,
                      }))
                    }
                    className="rounded bg-[#FFFDF7] text-[#141313] px-2 py-1"
                  >
                    {conquestSettings.enabledLayouts.map((l) => (
                      <option key={l} value={l}>
                        {l === 'compact_ring'
                          ? 'Ringkas (1 Baris/Lord)'
                          : l === 'dual_ring'
                            ? '2-Baris (Depan & Blkg)'
                            : 'Hybrid (Lawan Melingkar + Anda Besar)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ALL_CONQUEST_LAYOUTS.map((l) => {
                  const checked = conquestSettings.enabledLayouts.includes(l);
                  return (
                    <label
                      key={l}
                      className="flex items-center gap-2 rounded border border-[#3C3C3C] bg-[#141313] px-3 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setConquestSettings((prev) => {
                            const exists = prev.enabledLayouts.includes(l);
                            const next = exists
                              ? prev.enabledLayouts.filter((x) => x !== l)
                              : [...prev.enabledLayouts, l];
                            if (next.length === 0) return prev;
                            return {
                              ...prev,
                              enabledLayouts: next,
                              defaultLayout: next.includes(prev.defaultLayout)
                                ? prev.defaultLayout
                                : next[0],
                            };
                          });
                        }}
                        className="accent-[#7E2422]"
                      />
                      <span>
                        {l === 'compact_ring'
                          ? 'Ringkas (1 Baris/Lord)'
                          : l === 'dual_ring'
                            ? '2-Baris (Depan & Blkg)'
                            : 'Hybrid (Lawan Ringkas + Anda Besar)'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Goblin Raid Tuning */}
            <div className="rounded-lg border border-[#551414] bg-[#181515] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#A3E635]">
                  Event Serbuan Goblin (Musuh Bersama)
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={conquestSettings.goblinEnabled}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        goblinEnabled: e.target.checked,
                      }))
                    }
                    className="accent-[#7E2422]"
                  />
                  <span>Aktifkan Event Goblin</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    HP Dasar Goblin Boss (4–24)
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={24}
                    value={conquestSettings.goblinBaseHp}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        goblinBaseHp: Number(e.target.value) || 8,
                      }))
                    }
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    Skor Ancaman Awal (6–30)
                  </label>
                  <input
                    type="number"
                    min={6}
                    max={30}
                    value={conquestSettings.goblinThreatBase}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        goblinThreatBase: Number(e.target.value) || 12,
                      }))
                    }
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#D9D9D9]/80 mb-1">
                    Damage Serangan Acak (1–5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={conquestSettings.goblinRaidDamage}
                    onChange={(e) =>
                      setConquestSettings((prev) => ({
                        ...prev,
                        goblinRaidDamage: Number(e.target.value) || 2,
                      }))
                    }
                    className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Tech Tree Toggle */}
            <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-[#D4A351]">
                  Panel Pohon Teknologi Faksi & Stat Event Acak
                </div>
                <div className="text-[11px] text-[#D9D9D9]/75">
                  Memberi tiap Lord Poin Riset (TP) dan akumulasi mutasi stat permanen dari event ronde acak.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#FFFDF7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={conquestSettings.techTreeEnabled !== false}
                  onChange={(e) =>
                    setConquestSettings((prev) => ({
                      ...prev,
                      techTreeEnabled: e.target.checked,
                    }))
                  }
                  className="accent-[#7E2422]"
                />
                <span>{conquestSettings.techTreeEnabled !== false ? 'Aktif' : 'Nonaktif'}</span>
              </label>
            </div>

            {/* Enabled Events & Techs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3.5 space-y-2">
                <div className="font-semibold text-[#38BDF8]">
                  Event Lingkungan Aktif ({conquestSettings.enabledEvents.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {ALL_ENVIRONMENT_EVENTS.map((ev: EnvironmentEventType) => {
                    const checked = conquestSettings.enabledEvents.includes(ev);
                    return (
                      <label
                        key={ev}
                        className="flex items-center gap-2 rounded border border-[#3C3C3C] bg-[#141313] px-2.5 py-1.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setConquestSettings((prev) => {
                              const next = checked
                                ? prev.enabledEvents.filter((x) => x !== ev)
                                : [...prev.enabledEvents, ev];
                              if (next.length === 0) return prev;
                              const nextCustom = prev.customEvents?.map((ce) =>
                                ce.id === ev ? { ...ce, enabled: !checked } : ce
                              );
                              return { ...prev, enabledEvents: next, customEvents: nextCustom };
                            })
                          }
                          className="accent-[#7E2422]"
                        />
                        <span className="truncate">{ENVIRONMENT_EVENT_CATALOG[ev].name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3.5 space-y-2">
                <div className="font-semibold text-[#D4A351]">
                  Teknologi & Rampasan Ronde Aktif ({conquestSettings.enabledTechs.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {ALL_TECH_IDS.map((tid: TechCardId) => {
                    const checked = conquestSettings.enabledTechs.includes(tid);
                    return (
                      <label
                        key={tid}
                        className="flex items-center gap-2 rounded border border-[#3C3C3C] bg-[#141313] px-2.5 py-1.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setConquestSettings((prev) => {
                              const next = checked
                                ? prev.enabledTechs.filter((x) => x !== tid)
                                : [...prev.enabledTechs, tid];
                              return next.length > 0 ? { ...prev, enabledTechs: next } : prev;
                            })
                          }
                          className="accent-[#7E2422]"
                        />
                        <span className="truncate">{TECH_CATALOG[tid].name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            </>
            )}
            </div>
          </section>
        ) : tab === 'telemetry' ? (
          <TelemetryStudioPanel
            telemetry={telemetry}
            loading={loadingTelemetry}
            factions={factions}
            onRefresh={() => void fetchTelemetry()}
            onReset={() => void handleResetTelemetry()}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Sidebar Factions */}
          <aside className="lg:col-span-3 bg-[#141313] border border-[#551414] rounded-xl p-4 space-y-3 h-fit lg:max-h-[calc(100vh-7.5rem)] lg:flex lg:flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-[#D9D9D9]/80 font-semibold">
                Daftar Faksi
              </span>
              <button
                type="button"
                onClick={() => {
                  const created = createEmptyFaction();
                  setFactions((prev) => [...prev, created]);
                  setSelectedFactionId(created.id);
                  setSelectedCardIdx(0);
                  setTab('faction');
                }}
                className="inline-flex items-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] px-2 py-1 text-[11px] text-[#FFFDF7] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Baru
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#D9D9D9]/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={factionSearch}
                onChange={(e) => setFactionSearch(e.target.value)}
                placeholder="Cari faksi..."
                className="w-full rounded-md border border-[#3C3C3C] bg-[#110F10] pl-8 pr-2.5 py-1.5 text-xs text-[#FFFDF7] focus:border-[#A6834B] focus:outline-none"
              />
            </div>

            <div className="space-y-2 max-h-[55vh] lg:max-h-none lg:flex-1 min-h-0 overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {filteredFactions.map((f) => {
                const active = f.id === selectedFactionId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setSelectedFactionId(f.id);
                      setSelectedCardIdx(0);
                    }}
                    className={`w-full text-left rounded-lg p-3 border transition cursor-pointer ${
                      active
                        ? 'bg-parchment-paper border-[#7E2422] text-[#141313]'
                        : 'bg-[#181616] border-[#3C3C3C] text-[#D9D9D9] hover:border-[#551414]'
                    }`}
                  >
                    <div className="font-gothic text-lg leading-tight">
                      {f.authorName}
                    </div>
                    <div
                      className={`text-[11px] font-quill italic ${
                        active ? 'text-[#3C3C3C]' : 'text-[#D9D9D9]/70'
                      }`}
                    >
                      {f.universeTitle} • {f.cards.length} kartu
                      {f.cards.length < MIN_DECK_SIZE && ' (min 12)'}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Editor */}
          {selectedFaction && (
            <section className="lg:col-span-9 bg-[#141313] border border-[#551414] rounded-xl p-5 space-y-5">
              {/* Tabs + Save */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('faction')}
                    className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      tab === 'faction'
                        ? 'bg-[#7E2422] text-[#FFFDF7]'
                        : 'bg-[#1B1919] text-[#D9D9D9] border border-[#3C3C3C]'
                    }`}
                  >
                    Tab Faksi & Pemimpin
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('cards')}
                    className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      tab === 'cards'
                        ? 'bg-[#7E2422] text-[#FFFDF7]'
                        : 'bg-[#1B1919] text-[#D9D9D9] border border-[#3C3C3C]'
                    }`}
                  >
                    Tab Kartu & Deck ({selectedFaction.cards.length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDeleteFaction(selectedFaction.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#141313] hover:bg-[#551414]/40 border border-[#3C3C3C] px-3 py-1.5 text-xs text-[#D9D9D9] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#7E2422]" />
                    Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveFactionToServer(selectedFaction)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] px-4 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Simpan Perubahan
                  </button>
                </div>
              </div>

              {tab === 'faction' && (
                <div className="lg:max-h-[calc(100vh-13.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-3">
                    <h3 className="font-gothic text-xl text-[#FFFDF7]">
                      Identitas Faksi
                    </h3>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Nama Penulis
                      </label>
                      <input
                        value={selectedFaction.authorName}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            authorName: e.target.value,
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Judul Semesta
                      </label>
                      <input
                        value={selectedFaction.universeTitle}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            universeTitle: e.target.value,
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[#D9D9D9]/80 mb-1">
                          Theme Color
                        </label>
                        <input
                          type="color"
                          value={selectedFaction.themeColor}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              themeColor: e.target.value,
                            })
                          }
                          className="w-full h-9 rounded bg-[#141313] border border-[#3C3C3C]"
                        />
                      </div>
                      <div>
                        <label className="block text-[#D9D9D9]/80 mb-1">
                          Accent Color
                        </label>
                        <input
                          type="color"
                          value={selectedFaction.accentColor}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              accentColor: e.target.value,
                            })
                          }
                          className="w-full h-9 rounded bg-[#141313] border border-[#3C3C3C]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Default Border PNG Faksi (Layer 2)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          value={selectedFaction.defaultBorderImageUrl ?? ''}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              defaultBorderImageUrl: e.target.value,
                            })
                          }
                          placeholder="/uploads/borders/..."
                          className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                        />
                        <label className="rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-[#FFFDF7] cursor-pointer shrink-0">
                          Upload PNG
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await uploadImage('borders', f);
                              if (url) {
                                updateFactionLocal({
                                  ...selectedFaction,
                                  defaultBorderImageUrl: url,
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Gambar Belakang Kartu Faksi (Card Back)
                      </label>
                      <div className="flex items-start gap-3">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              value={selectedFaction.cardBackImageUrl ?? ''}
                              onChange={(e) =>
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cardBackImageUrl: e.target.value,
                                })
                              }
                              placeholder="/uploads/backs/..."
                              className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                            />
                            <label className="rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-[#FFFDF7] cursor-pointer shrink-0">
                              Upload Back
                              <input
                                type="file"
                                accept="image/png,image/webp,image/jpeg"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const url = await uploadImage('backs', f);
                                  if (url) {
                                    updateFactionLocal({
                                      ...selectedFaction,
                                      cardBackImageUrl: url,
                                    });
                                  }
                                }}
                              />
                            </label>
                          </div>
                          <p className="text-[10px] text-[#D9D9D9]/70">
                            Ditampilkan saat flip Mulligan dan sebagai kartu tertutup (Phantom) lawan.
                          </p>
                        </div>
                        <div className="w-16 shrink-0">
                          <CardBackView faction={selectedFaction} compact />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Gambar Latar Faksi (Kartu Lobby &amp; Sorotan)
                      </label>
                      <div className="flex items-center gap-2">
                        {selectedFaction.bannerImageUrl && (
                          <img
                            src={selectedFaction.bannerImageUrl}
                            alt={selectedFaction.authorName}
                            className="w-12 h-9 rounded object-cover border border-[#A6834B]/60 shrink-0"
                          />
                        )}
                        <input
                          value={selectedFaction.bannerImageUrl ?? ''}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              bannerImageUrl: e.target.value,
                            })
                          }
                          placeholder="/uploads/art/... (opsional)"
                          className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                        />
                        <label className="rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-[#FFFDF7] cursor-pointer shrink-0">
                          Upload Gambar
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/gif,image/avif"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await uploadImage('art', f);
                              if (url) {
                                updateFactionLocal({
                                  ...selectedFaction,
                                  bannerImageUrl: url,
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                      <p className="text-[10px] text-[#D9D9D9]/65 mt-1">
                        Mengisi kotak pilihan faksi di Lobby. Jika kosong, otomatis memakai artwork Pemimpin.
                      </p>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Lambang / Ikon Faksi (Pengganti Ikon Mahkota Dossier)
                      </label>
                      <div className="flex items-center gap-2">
                        {selectedFaction.emblemImageUrl && (
                          <img
                            src={selectedFaction.emblemImageUrl}
                            alt={`Lambang ${selectedFaction.authorName}`}
                            className="w-9 h-9 rounded-lg object-cover border border-[#D4A351] bg-[#141313] shrink-0"
                          />
                        )}
                        <input
                          value={selectedFaction.emblemImageUrl ?? ''}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              emblemImageUrl: e.target.value,
                            })
                          }
                          placeholder="/uploads/art/... (opsional)"
                          className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                        />
                        <label className="rounded bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-[#FFFDF7] cursor-pointer shrink-0">
                          Upload Ikon
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/gif,image/avif"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await uploadImage('art', f);
                              if (url) {
                                updateFactionLocal({
                                  ...selectedFaction,
                                  emblemImageUrl: url,
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                      <p className="text-[10px] text-[#D9D9D9]/65 mt-1">
                        Tampil di samping nama faksi pada panel Dossier Lobby &amp; sudut kartu faksi.
                      </p>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Deskripsi Faksi
                      </label>
                      <textarea
                        rows={2}
                        value={selectedFaction.description}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            description: e.target.value,
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="font-gothic text-xl text-[#FFFDF7]">
                      Pemimpin & Leader Skill
                    </h3>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Nama Pemimpin
                      </label>
                      <input
                        value={selectedFaction.leader.name}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            leader: {
                              ...selectedFaction.leader,
                              name: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Nama Skill
                      </label>
                      <input
                        value={selectedFaction.leader.skillName}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            leader: {
                              ...selectedFaction.leader,
                              skillName: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[#D9D9D9]/80 mb-1">
                          Frekuensi
                        </label>
                        <select
                          value={selectedFaction.leader.scope}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              leader: {
                                ...selectedFaction.leader,
                                scope: e.target.value as 'match' | 'round',
                              },
                            })
                          }
                          className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-2"
                        >
                          <option value="match">1x per Duel</option>
                          <option value="round">1x per Ronde</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[#D9D9D9]/80 mb-1">
                          Nilai Efek
                        </label>
                        <input
                          type="number"
                          value={selectedFaction.leader.effectValue}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              leader: {
                                ...selectedFaction.leader,
                                effectValue: Number(e.target.value) || 0,
                              },
                            })
                          }
                          className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Efek Leader Skill
                      </label>
                      <select
                        value={selectedFaction.leader.effect}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            leader: {
                              ...selectedFaction.leader,
                              effect: e.target.value as LeaderEffectType,
                            },
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-2"
                      >
                        {LEADER_EFFECT_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        Deskripsi Skill
                      </label>
                      <textarea
                        rows={2}
                        value={selectedFaction.leader.description}
                        onChange={(e) =>
                          updateFactionLocal({
                            ...selectedFaction,
                            leader: {
                              ...selectedFaction.leader,
                              description: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded bg-[#FFFDF7] text-[#141313] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[#D9D9D9]/80 mb-1">
                        SFX Khusus Skill Pemimpin (Opsional)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          value={selectedFaction.leader.skillSfxUrl ?? ''}
                          onChange={(e) =>
                            updateFactionLocal({
                              ...selectedFaction,
                              leader: {
                                ...selectedFaction.leader,
                                skillSfxUrl: e.target.value,
                              },
                            })
                          }
                          placeholder="Kosong = pakai SFX Pemimpin global"
                          className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5 text-xs"
                        />
                        {selectedFaction.leader.skillSfxUrl && (
                          <button
                            type="button"
                            data-sfx="none"
                            onClick={() => sfx.previewUrl(selectedFaction.leader.skillSfxUrl!)}
                            className="p-1.5 rounded bg-[#1B2228] border border-[#38BDF8]/60 text-[#BAE6FD] cursor-pointer"
                            title="Test SFX Skill Pemimpin"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <label className="rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2.5 py-1.5 text-[#FFFDF7] cursor-pointer shrink-0">
                          Upload Audio
                          <input
                            type="file"
                            accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await uploadAudio(f);
                              if (url) {
                                updateFactionLocal({
                                  ...selectedFaction,
                                  leader: {
                                    ...selectedFaction.leader,
                                    skillSfxUrl: url,
                                  },
                                });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
                </div>
              )}

              {tab === 'cards' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                  {/* Card Selector List */}
                  <div className="md:col-span-4 space-y-2 max-h-[52vh] lg:max-h-[calc(100vh-14rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        const newCard = createEmptyCard();
                        const nextCards = [...selectedFaction.cards, newCard];
                        updateFactionLocal({
                          ...selectedFaction,
                          cards: nextCards,
                        });
                        setSelectedCardIdx(nextCards.length - 1);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1 rounded bg-[#7E2422] hover:bg-[#551414] py-2 font-semibold text-[#FFFDF7] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Kartu Baru
                    </button>

                    {selectedFaction.cards.map((c, idx) => (
                      <button
                        key={c.id + idx}
                        type="button"
                        onClick={() => setSelectedCardIdx(idx)}
                        className={`w-full flex items-center justify-between rounded-md px-3 py-2 border text-left cursor-pointer ${
                          idx === selectedCardIdx
                            ? 'bg-parchment-paper border-[#7E2422] text-[#141313]'
                            : 'bg-[#181616] border-[#3C3C3C] text-[#D9D9D9]'
                        }`}
                      >
                        <span className="font-semibold truncate">{c.name}</span>
                        <span className="font-mono font-bold ml-2">
                          {c.power}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Card Form + Live 2-Layer Preview */}
                  {selectedCard && (
                    <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                      <div className="sm:col-span-7 space-y-2.5 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
                        <div className="flex items-center justify-between">
                          <h3 className="font-gothic text-xl text-[#FFFDF7]">
                            Edit Kartu
                          </h3>
                          {selectedFaction.cards.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = selectedFaction.cards.filter(
                                  (_, i) => i !== selectedCardIdx
                                );
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                                setSelectedCardIdx(0);
                              }}
                              className="text-xs text-[#E06D6B] hover:underline cursor-pointer"
                            >
                              Hapus Kartu
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Nama Kartu
                            </label>
                            <input
                              value={selectedCard.name}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  name: e.target.value,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Poin Dasar
                            </label>
                            <input
                              type="number"
                              value={selectedCard.power}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  power: Number(e.target.value) || 0,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Tipe
                            </label>
                            <select
                              value={selectedCard.type}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  type: e.target.value as CardType,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            >
                              <option value="unit">Unit</option>
                              <option value="weather">Weather</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Baris
                            </label>
                            <select
                              value={selectedCard.row}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  row: e.target.value as RowSlot,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            >
                              <option value="front">Depan</option>
                              <option value="back">Belakang</option>
                              <option value="any">Bebas</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Elemen
                            </label>
                            <select
                              value={selectedCard.element}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  element: e.target.value as ElementType,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            >
                              {(
                                Object.keys(ELEMENT_META) as ElementType[]
                              ).map((elKey) => (
                                <option key={elKey} value={elKey}>
                                  {ELEMENT_META[elKey].label} ({elKey})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Rarity
                            </label>
                            <select
                              value={selectedCard.rarity ?? 'common'}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  rarity: e.target.value as CardRarity,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            >
                              {(
                                Object.keys(RARITY_META) as CardRarity[]
                              ).map((rKey) => (
                                <option key={rKey} value={rKey}>
                                  {RARITY_META[rKey].label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Armor (0–999)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={999}
                              value={selectedCard.armor ?? 0}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  armor: Math.max(
                                    0,
                                    Math.min(999, Number(e.target.value) || 0)
                                  ),
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Tags (koma)
                            </label>
                            <input
                              value={tagsDraft}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setTagsDraft(raw);
                                const parsed = raw
                                  .split(',')
                                  .map((t) => t.trim())
                                  .filter(Boolean);
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  tags: parsed,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              placeholder="Elder, Relic"
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 rounded border border-[#3C3C3C] bg-[#181616] px-2.5 py-1.5">
                          <label className="inline-flex items-center gap-1.5 text-[#D9D9D9] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.shield)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  shield: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#7E2422]"
                            />
                            <span>Shield 1x</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#D9D9D9] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.resilient)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  resilient: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#7E2422]"
                            />
                            <span>Resilient (Carryover)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#D9D9D9] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.immune)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  immune: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#7E2422]"
                            />
                            <span>Kebal Target</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#D9D9D9] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.overloadImmune)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  overloadImmune: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#7E2422]"
                            />
                            <span>Kebal Overload</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#38BDF8] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.chronoImmune)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  chronoImmune: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#38BDF8]"
                            />
                            <span>Kebal Chronobreak</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#F472B6] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.immortal)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  immortal: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#F472B6]"
                            />
                            <span>Immortal (Abadi)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#C084FC] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.repeatOrder)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  repeatOrder: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#C084FC]"
                            />
                            <span>Repeat Order</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#34D399] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.adaptive)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  adaptive: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#34D399]"
                            />
                            <span>Adaptasi (+Power)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#FDE68A] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.taunt)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  taunt: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#D97706]"
                            />
                            <span>Taunt (Wajib Diserang)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#5EEAD4]">
                            <span>TP:</span>
                            <input
                              type="number"
                              min={0}
                              max={999}
                              value={selectedCard.tempPower ?? 0}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  tempPower: Math.max(
                                    0,
                                    Math.min(999, Number(e.target.value) || 0)
                                  ),
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-16 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 text-[11px]"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 rounded border border-[#6D28D9]/70 bg-[#18121E] px-2.5 py-1.5 text-[11px]">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#F5D0FE] w-full">
                            Atribut Khusus & Ritual (Mode Wilayah / Outer Pantheon)
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-[#F5D0FE] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.ritualOnly)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  ritualOnly: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#A855F7]"
                            />
                            <span>Kartu Ritual (Tak Masuk Deck)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#F472B6] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.infinitePower)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  infinitePower: e.target.checked,
                                  power: e.target.checked
                                    ? 999999
                                    : selectedCard.power >= 999999
                                      ? 500
                                      : selectedCard.power,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#EC4899]"
                            />
                            <span>Poin ∞ Tak Terhingga</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#FDE68A] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.conquestOnly)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  conquestOnly: e.target.checked,
                                  rareDropChance: e.target.checked
                                    ? selectedCard.rareDropChance ?? 0.05
                                    : undefined,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#F59E0B]"
                            />
                            <span>Khusus Mode Wilayah</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#E2E8F0] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedCard.oncePerMatch)}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  oncePerMatch: e.target.checked,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="accent-[#7E2422]"
                            />
                            <span>1x/Permainan</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[#FBBF24]">
                            <span>Peluang Drop (%):</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round(
                                (selectedCard.rareDropChance ??
                                  (selectedCard.conquestOnly ? 0.05 : 1)) * 100
                              )}
                              onChange={(e) => {
                                const pct = Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                );
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  rareDropChance: Number((pct / 100).toFixed(2)),
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-16 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-0.5 text-[11px]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Efek Kartu
                            </label>
                            <select
                              value={selectedCard.effect}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  effect: e.target.value as CardEffectType,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1.5"
                            >
                              {CARD_EFFECT_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[#D9D9D9]/80 mb-1">
                              Nilai Efek
                            </label>
                            <input
                              type="number"
                              value={selectedCard.effectValue}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  effectValue: Number(e.target.value) || 0,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                          </div>
                        </div>

                        {/* Multi-Skill Deploy Editor */}
                        <div className="rounded border border-[#A6834B]/50 bg-[#181616] p-2 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#FDE68A]">
                              Skill Tambahan (Multi-Skill Deploy • maks 3)
                            </span>
                            {(selectedCard.extraSkills?.length ?? 0) < 3 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...selectedFaction.cards];
                                  const existing = selectedCard.extraSkills ?? [];
                                  next[selectedCardIdx] = {
                                    ...selectedCard,
                                    extraSkills: [
                                      ...existing,
                                      { effect: 'buff_row_all', effectValue: 60 },
                                    ],
                                  };
                                  updateFactionLocal({
                                    ...selectedFaction,
                                    cards: next,
                                  });
                                }}
                                className="rounded border border-[#D4A351]/70 bg-[#261E16] hover:bg-[#33271B] px-2 py-0.5 text-[10px] font-bold text-[#FDE68A] cursor-pointer"
                              >
                                + Tambah Skill
                              </button>
                            )}
                          </div>
                          {(selectedCard.extraSkills ?? []).length === 0 ? (
                            <p className="text-[10px] text-[#D9D9D9]/55">
                              Belum ada skill tambahan. Klik &quot;+ Tambah Skill&quot; agar kartu memicu beberapa efek sekaligus saat turun!
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {(selectedCard.extraSkills ?? []).map((sk, skIdx) => (
                                <div
                                  key={skIdx}
                                  className="flex items-center gap-1.5 min-w-0"
                                >
                                  <span className="text-[10px] font-bold text-[#A6834B] shrink-0">
                                    #{skIdx + 2}
                                  </span>
                                  <select
                                    value={sk.effect}
                                    onChange={(e) => {
                                      const next = [...selectedFaction.cards];
                                      const skills = [...(selectedCard.extraSkills ?? [])];
                                      skills[skIdx] = {
                                        ...skills[skIdx],
                                        effect: e.target.value as CardEffectType,
                                      };
                                      next[selectedCardIdx] = {
                                        ...selectedCard,
                                        extraSkills: skills,
                                      };
                                      updateFactionLocal({
                                        ...selectedFaction,
                                        cards: next,
                                      });
                                    }}
                                    className="min-w-0 flex-1 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                                  >
                                    {CARD_EFFECT_OPTIONS.map((o) => (
                                      <option key={o.value} value={o.value}>
                                        {o.label}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    value={sk.effectValue}
                                    onChange={(e) => {
                                      const next = [...selectedFaction.cards];
                                      const skills = [...(selectedCard.extraSkills ?? [])];
                                      skills[skIdx] = {
                                        ...skills[skIdx],
                                        effectValue: Number(e.target.value) || 0,
                                      };
                                      next[selectedCardIdx] = {
                                        ...selectedCard,
                                        extraSkills: skills,
                                      };
                                      updateFactionLocal({
                                        ...selectedFaction,
                                        cards: next,
                                      });
                                    }}
                                    className="w-16 shrink-0 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...selectedFaction.cards];
                                      const skills = (selectedCard.extraSkills ?? []).filter(
                                        (_, i) => i !== skIdx
                                      );
                                      next[selectedCardIdx] = {
                                        ...selectedCard,
                                        extraSkills: skills.length > 0 ? skills : undefined,
                                      };
                                      updateFactionLocal({
                                        ...selectedFaction,
                                        cards: next,
                                      });
                                    }}
                                    className="rounded border border-[#7E2422] bg-[#2D1414] hover:bg-[#451818] px-1.5 py-1 text-[10px] font-bold text-[#FCA5A5] shrink-0 cursor-pointer"
                                    title="Hapus skill tambahan"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded border border-[#3C3C3C] bg-[#181616] p-2">
                          <div className="min-w-0 space-y-1">
                            <label className="block text-[#D4A351] font-semibold truncate">
                              Order (Skill Papan Aktif)
                            </label>
                            <div className="flex items-center gap-1 min-w-0">
                              <select
                                value={selectedCard.orderEffect ?? 'none'}
                                onChange={(e) => {
                                  const next = [...selectedFaction.cards];
                                  next[selectedCardIdx] = {
                                    ...selectedCard,
                                    orderEffect: e.target.value as OrderEffectType,
                                  };
                                  updateFactionLocal({
                                    ...selectedFaction,
                                    cards: next,
                                  });
                                }}
                                className="min-w-0 flex-1 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                              >
                                <option value="none">Tanpa Order</option>
                                <option value="damage_enemy">Serang Lawan (-Val)</option>
                                <option value="buff_ally">Perkuat Sekutu (+Val)</option>
                                <option value="armor_self">+Val Armor & Shield</option>
                                <option value="grant_tp_ally">Beri +Val TP Sekutu</option>
                                <option value="clone_self">Klon Diri (Power Val)</option>
                                <option value="last_stand_scorch">Pengorbanan Terakhir (Scorch Area Sekarat)</option>
                                <option value="temporal_stasis">Temporal Stasis (Bekukan & Kunci 1 Baris Lawan)</option>
                                <option value="execute_enemy">Eksekusi Langsung 1 Unit Lawan (Shuten-dōji)</option>
                              </select>
                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={selectedCard.orderValue ?? 2}
                                onChange={(e) => {
                                  const next = [...selectedFaction.cards];
                                  next[selectedCardIdx] = {
                                    ...selectedCard,
                                    orderValue: Math.max(1, Number(e.target.value) || 2),
                                  };
                                  updateFactionLocal({
                                    ...selectedFaction,
                                    cards: next,
                                  });
                                }}
                                className="w-14 shrink-0 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                              />
                            </div>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <label className="block text-[#C084FC] font-semibold truncate">
                              Deathwish (Wasiat Terakhir)
                            </label>
                            <div className="flex items-center gap-1 min-w-0">
                              <select
                                value={selectedCard.deathwishEffect ?? 'none'}
                                onChange={(e) => {
                                  const next = [...selectedFaction.cards];
                                  next[selectedCardIdx] = {
                                    ...selectedCard,
                                    deathwishEffect: e.target.value as DeathwishEffectType,
                                  };
                                  updateFactionLocal({
                                    ...selectedFaction,
                                    cards: next,
                                  });
                                }}
                                className="min-w-0 flex-1 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                              >
                                <option value="none">Tanpa Deathwish</option>
                                <option value="buff_neighbors">Buff Tetangga (+Val)</option>
                                <option value="damage_enemy_top">Serang Terkuat (-Val)</option>
                                <option value="draw_card">Tarik Kartu (+Val)</option>
                                <option value="summon_graveyard">Bangkitkan Kuburan (≤Val)</option>
                                <option value="grant_tp_neighbors">Beri +Val TP Tetangga</option>
                              </select>
                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={selectedCard.deathwishValue ?? 2}
                                onChange={(e) => {
                                  const next = [...selectedFaction.cards];
                                  next[selectedCardIdx] = {
                                    ...selectedCard,
                                    deathwishValue: Math.max(1, Number(e.target.value) || 2),
                                  };
                                  updateFactionLocal({
                                    ...selectedFaction,
                                    cards: next,
                                  });
                                }}
                                className="w-14 shrink-0 rounded bg-[#FFFDF7] text-[#141313] px-1.5 py-1 text-[11px]"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="rounded border border-[#3C332B] bg-[#181616] p-2 space-y-1">
                          <label className="block text-[#FDE68A] font-semibold">
                            Efek VFX Kustom (Mode Wilayah &amp; Duel)
                          </label>
                          <select
                            value={selectedCard.vfxPresetId ?? ''}
                            onChange={(e) => {
                              const next = [...selectedFaction.cards];
                              next[selectedCardIdx] = {
                                ...selectedCard,
                                vfxPresetId: e.target.value || undefined,
                              };
                              updateFactionLocal({
                                ...selectedFaction,
                                cards: next,
                              });
                            }}
                            className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                          >
                            <option value="">Otomatis (Ikuti Mapping Efek Global)</option>
                            {vfxLibrary.presets.map((vp) => (
                              <option key={vp.id} value={vp.id}>
                                {vp.name} ({vp.shape} · {vp.animationStyle})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[#D9D9D9]/80 mb-1">
                            Layer 1: Gambar Karakter
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              value={selectedCard.artImageUrl ?? ''}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  artImageUrl: e.target.value,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              placeholder="/uploads/art/..."
                              className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                            <label className="rounded bg-[#7E2422] hover:bg-[#551414] px-2.5 py-1.5 text-[#FFFDF7] cursor-pointer shrink-0">
                              Upload
                              <input
                                type="file"
                                accept="image/png,image/webp,image/jpeg"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const url = await uploadImage('art', f);
                                  if (url) {
                                    const next = [...selectedFaction.cards];
                                    next[selectedCardIdx] = {
                                      ...selectedCard,
                                      artImageUrl: url,
                                    };
                                    updateFactionLocal({
                                      ...selectedFaction,
                                      cards: next,
                                    });
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[#D9D9D9]/80 mb-1">
                            Layer 2: Border Khusus Kartu (Opsional)
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              value={selectedCard.borderImageUrl ?? ''}
                              onChange={(e) => {
                                const next = [...selectedFaction.cards];
                                next[selectedCardIdx] = {
                                  ...selectedCard,
                                  borderImageUrl: e.target.value,
                                };
                                updateFactionLocal({
                                  ...selectedFaction,
                                  cards: next,
                                });
                              }}
                              placeholder="Kosong = pakai default faksi"
                              className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                            />
                            <label className="rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2.5 py-1.5 text-[#FFFDF7] cursor-pointer shrink-0">
                              Upload
                              <input
                                type="file"
                                accept="image/png,image/webp,image/jpeg"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const url = await uploadImage('borders', f);
                                  if (url) {
                                    const next = [...selectedFaction.cards];
                                    next[selectedCardIdx] = {
                                      ...selectedCard,
                                      borderImageUrl: url,
                                    };
                                    updateFactionLocal({
                                      ...selectedFaction,
                                      cards: next,
                                    });
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        <div className="rounded-lg border border-[#3C3C3C]/80 bg-[#181515] p-2.5 space-y-2">
                          <div className="text-[11px] font-semibold text-[#38BDF8]">
                            SFX Khusus Kartu (Opsional — menimpa SFX Elemen & Global)
                          </div>
                          {(
                            [
                              { key: 'playSfxUrl', label: 'Saat Dimainkan / Skill Masuk' },
                              { key: 'orderSfxUrl', label: 'Saat Order Aktif' },
                              { key: 'deathwishSfxUrl', label: 'Saat Deathwish Terpicu' },
                            ] as const
                          ).map(({ key, label }) => {
                            const val = selectedCard[key] ?? '';
                            return (
                              <div key={key} className="space-y-1">
                                <div className="text-[10px] text-[#D9D9D9]/80">{label}</div>
                                <div className="flex gap-1.5">
                                  <input
                                    value={val}
                                    onChange={(e) => {
                                      const next = [...selectedFaction.cards];
                                      next[selectedCardIdx] = {
                                        ...selectedCard,
                                        [key]: e.target.value,
                                      };
                                      updateFactionLocal({
                                        ...selectedFaction,
                                        cards: next,
                                      });
                                    }}
                                    placeholder="Kosong = pakai Elemen/Global"
                                    className="flex-1 rounded bg-[#FFFDF7] text-[#141313] px-2 py-1 text-[11px]"
                                  />
                                  {val && (
                                    <button
                                      type="button"
                                      data-sfx="none"
                                      onClick={() => sfx.previewUrl(val)}
                                      className="p-1 rounded bg-[#1B2228] border border-[#38BDF8]/60 text-[#BAE6FD] cursor-pointer"
                                      title={`Test ${label}`}
                                    >
                                      <Play className="w-3 h-3" />
                                    </button>
                                  )}
                                  <label className="rounded bg-[#3C3C3C] hover:bg-[#5F5F5F] px-2 py-1 text-[#FFFDF7] cursor-pointer shrink-0">
                                    Upload
                                    <input
                                      type="file"
                                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                                      className="hidden"
                                      onChange={async (e) => {
                                        const f = e.target.files?.[0];
                                        if (!f) return;
                                        const url = await uploadAudio(f);
                                        if (url) {
                                          const next = [...selectedFaction.cards];
                                          next[selectedCardIdx] = {
                                            ...selectedCard,
                                            [key]: url,
                                          };
                                          updateFactionLocal({
                                            ...selectedFaction,
                                            cards: next,
                                          });
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div>
                          <label className="block text-[#D9D9D9]/80 mb-1">
                            Deskripsi
                          </label>
                          <textarea
                            rows={2}
                            value={selectedCard.description}
                            onChange={(e) => {
                              const next = [...selectedFaction.cards];
                              next[selectedCardIdx] = {
                                ...selectedCard,
                                description: e.target.value,
                              };
                              updateFactionLocal({
                                ...selectedFaction,
                                cards: next,
                              });
                            }}
                            className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                          />
                        </div>

                        <div>
                          <label className="block text-[#FDE68A]/90 mb-1">
                            Latar Belakang Karakter (Lore)
                          </label>
                          <textarea
                            rows={3}
                            value={selectedCard.lore ?? ''}
                            onChange={(e) => {
                              const next = [...selectedFaction.cards];
                              next[selectedCardIdx] = {
                                ...selectedCard,
                                lore: e.target.value || undefined,
                              };
                              updateFactionLocal({
                                ...selectedFaction,
                                cards: next,
                              });
                            }}
                            placeholder="Kisah latar belakang karakter, hubungan dengan tokoh lain, atau sejarahnya di semesta ini..."
                            className="w-full rounded bg-[#FFFDF7] text-[#141313] px-2.5 py-1.5"
                          />
                        </div>
                      </div>

                      {/* Live Card Preview */}
                      <div className="sm:col-span-5 lg:sticky lg:top-0 self-start flex flex-col items-center justify-start bg-[#191616] border border-[#551414] rounded-xl p-4 space-y-2">
                        <span className="text-[10px] uppercase tracking-widest text-[#D9D9D9]/70 font-semibold">
                          Live Shader & 3D Holo Preview
                        </span>
                        <div className="w-48">
                          <CardView
                            card={selectedCard}
                            faction={selectedFaction}
                            enableWebGLShader
                            enableHologram
                            interactive
                            fxEnabled
                          />
                        </div>
                        <p className="text-[11px] text-center text-[#D9D9D9]/80">
                          {selectedCard.description}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
        )}
          </div>
        </main>
      </div>
      <Suspense fallback={null}>
        {showCodex && (
          <CodexModal
            open={showCodex}
            onClose={() => setShowCodex(false)}
            contextLabel="Admin Codex"
          />
        )}
      </Suspense>
    </div>
  );
}
