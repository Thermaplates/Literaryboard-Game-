import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  CHAMPION_ROLES,
  CHAMPION_ROLE_META,
  DEFAULT_BATTLE_ARENAS,
  DEFAULT_CHAMPIONS_CONFIG,
  DEFAULT_EXPEDITION_CONFIG,
  DEFAULT_VFX_PRESETS,
  RARITY_META,
  buildChampionsRoster,
  buildEncountersFromFactions,
  sanitizeExpeditionConfig,
  validateChampionsConfig,
  validateFormula,
  type BattleArenaAtmosphere,
  type BattleArenaConfig,
  type BattleArenaFloorPattern,
  type ChampionCardCategory,
  type ChampionCardTarget,
  type ChampionComboColor,
  type ChampionCostType,
  type ChampionDamageType,
  type ChampionEncounter,
  type ChampionEnemyTemplate,
  type ChampionEquipmentCategory,
  type ChampionEquipmentItem,
  type ChampionEquipmentTier,
  type ChampionExpeditionConfig,
  type ChampionOverride,
  type ChampionRageUltimate,
  type ChampionRarity,
  type ChampionRole,
  type ChampionSkillCard,
  type ChampionStatusKind,
  type ChampionUltimateCinematicEvent,
  type ChampionsConfig,
  type CustomVfxPreset,
  type DungeonPoiKind,
  type FactionDefinition,
  type PixelSpriteAsset,
  type PixelSpriteKind,
} from '@aetherboard/shared';
import { AstraArtPickerField } from './AstraArtPickerField';
import { SkillCardArtFramer } from './SkillCardArtFramer';
import { PixelSpriteStudioEditor } from './PixelSpriteStudioEditor';
import { getSkillArtImgStyle } from '../champions/skillArtStyle';
import { BattleArena25DStage } from '../champions/BattleArena25DStage';
import {
  BossCinematicIntroOverlay,
  type BossCutscenePhase,
} from '../champions/BossCinematicIntroOverlay';
import { UltimateCinematicOverlay } from '../champions/UltimateCinematicOverlay';
import { BattlePixelUnitCanvas } from '../champions/dungeon/BattlePixelUnitCanvas';

interface ChampionsStudioPanelProps {
  config: ChampionsConfig;
  factions: FactionDefinition[];
  vfxPresets?: CustomVfxPreset[];
  onChange: (next: ChampionsConfig) => void;
  onSave: (next: ChampionsConfig) => Promise<void>;
  onReset: () => Promise<void>;
  uploadArtImage: (file: File) => Promise<string | null>;
}

const CATEGORIES: ChampionCardCategory[] = ['attack', 'defend', 'skill', 'spell'];
const TARGETS: Array<{ value: ChampionCardTarget; label: string }> = [
  { value: 'single_enemy', label: '1 Musuh (Depan dulu kecuali Tembus)' },
  { value: 'front_enemy', label: '1 Musuh Baris Depan' },
  { value: 'enemy_chosen_row', label: '1 Baris Pilihan (Depan ATAU Belakang)' },
  { value: 'enemy_front_row', label: 'Semua Musuh Baris Depan' },
  { value: 'enemy_back_row', label: 'Semua Musuh Baris Belakang' },
  { value: 'all_enemies', label: 'Semua Musuh (Area)' },
  { value: 'self', label: 'Diri Sendiri' },
  { value: 'single_ally', label: '1 Sekutu Pilihan' },
  { value: 'all_allies', label: 'Semua Sekutu' },
];

const DAMAGE_TYPES: Array<{ value: ChampionDamageType; label: string }> = [
  { value: 'physical', label: 'Physical (Mitigasi Armor)' },
  { value: 'magic', label: 'Magic (Mitigasi Magic Resist)' },
  { value: 'true', label: 'True Damage (Tembus Armor & MRES)' },
];
const STATUSES: Array<{ value: '' | ChampionStatusKind; label: string }> = [
  { value: '', label: 'Tanpa Status' },
  { value: 'burning', label: 'Burning (-5% MaxHP/ronde)' },
  { value: 'poisoned', label: 'Poisoned (-4% MaxHP/ronde)' },
  { value: 'bleeding', label: 'Bleeding (-4% MaxHP/ronde)' },
  { value: 'frozen', label: 'Frozen (-25% atk musuh)' },
  { value: 'stunned', label: 'Stunned (Lewati giliran)' },
  { value: 'weakened', label: 'Weakened (-25% dmg)' },
  { value: 'vulnerable', label: 'Vulnerable (+25% dmg masuk)' },
  { value: 'blessed', label: 'Blessed (+25% dmg/block)' },
  { value: 'cursed', label: 'Cursed (-25% block)' },
  { value: 'shielded', label: 'Shielded (Block bertahan 25%)' },
  { value: 'thorns', label: 'Thorns (Pantulkan 30% serangan)' },
  { value: 'regen', label: 'Regen (+6% MaxHP/ronde)' },
  { value: 'enraged', label: 'Enraged (+35% ATK, +20% DMG masuk)' },
  { value: 'silenced', label: 'Silenced (Blokir Spell/Ultimate/Buff)' },
  { value: 'marked', label: 'Marked (+35% DMG masuk)' },
  { value: 'stealth', label: 'Stealth (Hindari 1 serangan)' },
  { value: 'taunt', label: 'Taunt (Tarik serangan tunggal musuh)' },
];

export function ChampionsStudioPanel({
  config,
  factions,
  vfxPresets = DEFAULT_VFX_PRESETS,
  onChange,
  onSave,
  onReset,
  uploadArtImage,
}: ChampionsStudioPanelProps) {
  const [subTab, setSubTab] = useState<'champions' | 'encounters' | 'arenas' | 'sprites' | 'items' | 'settings'>('champions');
  const [selectedArenaId, setSelectedArenaId] = useState<string>(
    () => config.battleArenas?.[0]?.id ?? DEFAULT_BATTLE_ARENAS[0].id
  );
  const [previewHeroSpriteId, setPreviewHeroSpriteId] = useState<string>('');
  const [previewEnemySpriteId, setPreviewEnemySpriteId] = useState<string>('');
  const [previewParallax, setPreviewParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [previewDashPhase, setPreviewDashPhase] = useState<'idle' | 'dash_in' | 'strike' | 'dash_back'>('idle');
  const [previewEnemyHit, setPreviewEnemyHit] = useState(false);
  const [previewTriggerSeq, setPreviewTriggerSeq] = useState(0);
  const [previewPartySize, setPreviewPartySize] = useState<1 | 2 | 4 | 6>(2);
  const [previewBossIntroOpen, setPreviewBossIntroOpen] = useState(false);
  const [previewBossCamPhase, setPreviewBossCamPhase] = useState<'settled' | BossCutscenePhase>('settled');
  const [previewUltEvent, setPreviewUltEvent] =
    useState<ChampionUltimateCinematicEvent | null>(null);
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<'all' | ChampionRarity>('all');
  const [customFilter, setCustomFilter] = useState<'all' | 'custom' | 'auto'>('all');
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [selectedEncId, setSelectedEncId] = useState<string>(
    () => config.encounters[0]?.id ?? ''
  );
  const [editingPixelSpriteId, setEditingPixelSpriteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importNotice, setImportNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const roster = useMemo(() => buildChampionsRoster(factions, config), [factions, config]);
  const mergedEncounters = useMemo(
    () => buildEncountersFromFactions(factions, config),
    [factions, config]
  );

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((c) => {
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      if (customFilter === 'custom' && !c.isCustomized) return false;
      if (customFilter === 'auto' && c.isCustomized) return false;
      if (q) {
        const hit =
          c.name.toLowerCase().includes(q) ||
          c.factionName.toLowerCase().includes(q) ||
          c.cardId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [roster, search, rarityFilter, customFilter]);

  const activeChamp =
    roster.find((c) => c.cardId === selectedCardId) ??
    filteredRoster[0] ??
    roster[0];

  const activeOverride: ChampionOverride = activeChamp
    ? config.championOverrides[activeChamp.cardId] ?? {}
    : {};

  const activeEncounter: ChampionEncounter | undefined =
    mergedEncounters.find((e) => e.id === selectedEncId) ?? mergedEncounters[0];
  const isEncounterOverridden = Boolean(
    activeEncounter && config.encounters.some((e) => e.id === activeEncounter.id)
  );

  const validation = useMemo(() => validateChampionsConfig(config), [config]);

  const updateOverride = (cardId: string, patch: Partial<ChampionOverride>) => {
    const existing = config.championOverrides[cardId] ?? {};
    onChange({
      ...config,
      championOverrides: {
        ...config.championOverrides,
        [cardId]: { ...existing, ...patch },
      },
    });
  };

  const clearOverride = (cardId: string) => {
    const nextOverrides = { ...config.championOverrides };
    delete nextOverrides[cardId];
    onChange({ ...config, championOverrides: nextOverrides });
  };

  const cloneAutoCardsToCustom = () => {
    if (!activeChamp) return;
    updateOverride(activeChamp.cardId, {
      skillCards: structuredClone(activeChamp.skillCards),
    });
  };

  const addSkillCard = () => {
    if (!activeChamp) return;
    const baseCards =
      activeOverride.skillCards && activeOverride.skillCards.length > 0
        ? structuredClone(activeOverride.skillCards)
        : structuredClone(activeChamp.skillCards);
    baseCards.push({
      id: `${activeChamp.cardId}_c_${Date.now().toString(36)}`,
      name: `Jurus Baru ${baseCards.length + 1}`,
      category: 'skill',
      energyCost: 1,
      target: 'single_enemy',
      damageFormula: '1d8+PWR',
      pierceFrontRow: activeChamp.preferredRow === 'back',
      copiesInDeck: 1,
      artUrl: activeChamp.artUrl,
      description: 'Kartu skill kustom dari Creator Studio.',
    });
    updateOverride(activeChamp.cardId, { skillCards: baseCards });
  };

  const updateSkillCardAt = (idx: number, patch: Partial<ChampionSkillCard>) => {
    if (!activeChamp || !activeOverride.skillCards) return;
    const targetCard = activeOverride.skillCards[idx];
    const nextCards = activeOverride.skillCards.map((sc, i) =>
      i === idx ? { ...sc, ...patch } : sc
    );
    const hasArtReset = 'artUrl' in patch && targetCard && activeOverride.skillCardArtOverrides;
    const hasFramePatch =
      ('artPositionX' in patch || 'artPositionY' in patch || 'artScale' in patch) &&
      targetCard &&
      activeOverride.skillCardArtFrames?.[targetCard.id];
    if (hasArtReset || hasFramePatch) {
      const nextArtMap = hasArtReset
        ? { ...activeOverride.skillCardArtOverrides }
        : activeOverride.skillCardArtOverrides;
      if (hasArtReset && nextArtMap && targetCard) {
        delete nextArtMap[targetCard.id];
      }
      const nextFrameMap = hasFramePatch
        ? { ...activeOverride.skillCardArtFrames }
        : activeOverride.skillCardArtFrames;
      if (hasFramePatch && nextFrameMap && targetCard) {
        delete nextFrameMap[targetCard.id];
      }
      updateOverride(activeChamp.cardId, {
        skillCards: nextCards,
        skillCardArtOverrides: nextArtMap,
        skillCardArtFrames: nextFrameMap,
      });
      return;
    }
    updateOverride(activeChamp.cardId, { skillCards: nextCards });
  };

  const moveSkillCardAt = (idx: number, delta: -1 | 1) => {
    if (!activeChamp || !activeOverride.skillCards) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= activeOverride.skillCards.length) return;
    const nextCards = [...activeOverride.skillCards];
    const [moved] = nextCards.splice(idx, 1);
    nextCards.splice(nextIdx, 0, moved);
    updateOverride(activeChamp.cardId, { skillCards: nextCards });
  };

  const setSkillCardArtFrame = (
    championCardId: string,
    skillCardId: string,
    frame: { artPositionX: number; artPositionY: number; artScale: number }
  ) => {
    const existing = config.championOverrides[championCardId]?.skillCardArtFrames ?? {};
    updateOverride(championCardId, {
      skillCardArtFrames: {
        ...existing,
        [skillCardId]: {
          x: frame.artPositionX,
          y: frame.artPositionY,
          scale: frame.artScale,
        },
      },
    });
  };

  const setSkillCardArtOverride = (
    championCardId: string,
    skillCardId: string,
    url: string
  ) => {
    const existing = config.championOverrides[championCardId]?.skillCardArtOverrides ?? {};
    const nextMap = { ...existing };
    if (url.trim()) {
      nextMap[skillCardId] = url.trim();
    } else {
      delete nextMap[skillCardId];
    }
    updateOverride(championCardId, { skillCardArtOverrides: nextMap });
  };

  const setSkillCardVfxOverride = (
    championCardId: string,
    skillCardId: string,
    presetId: string
  ) => {
    const existing = config.championOverrides[championCardId]?.skillCardVfxOverrides ?? {};
    const nextMap = { ...existing };
    if (presetId.trim()) {
      nextMap[skillCardId] = presetId.trim();
    } else {
      delete nextMap[skillCardId];
    }
    updateOverride(championCardId, { skillCardVfxOverrides: nextMap });
  };

  const duplicateSkillCardAt = (idx: number) => {
    if (!activeOverride.skillCards) return;
    const src = activeOverride.skillCards[idx];
    if (!src) return;
    const clone: ChampionSkillCard = {
      ...structuredClone(src),
      id: `${src.id}_copy_${Date.now().toString(36)}`,
      name: `${src.name} (Salinan)`,
    };
    const next = [...activeOverride.skillCards];
    next.splice(idx + 1, 0, clone);
    updateOverride(activeChamp.cardId, { skillCards: next });
  };

  const deleteSkillCardAt = (idx: number) => {
    if (!activeOverride.skillCards) return;
    updateOverride(activeChamp.cardId, {
      skillCards: activeOverride.skillCards.filter((_, i) => i !== idx),
    });
  };

  const updateEncounter = (encId: string, updater: (enc: ChampionEncounter) => ChampionEncounter) => {
    onChange({
      ...config,
      encounters: config.encounters.map((e) => (e.id === encId ? updater(e) : e)),
    });
  };

  const updateExpeditionConfig = (
    encId: string,
    patch: Partial<ChampionExpeditionConfig>
  ) => {
    updateEncounter(encId, (enc) => ({
      ...enc,
      expeditionConfig: sanitizeExpeditionConfig({
        ...(enc.expeditionConfig ?? DEFAULT_EXPEDITION_CONFIG),
        ...patch,
      }),
    }));
  };

  const handleAddEncounter = () => {
    const newId = `enc_${Date.now().toString(36)}`;
    const created: ChampionEncounter = {
      id: newId,
      name: 'Ekspedisi Baru',
      difficulty: 'normal',
      description: 'Misi baru Champions Raid.',
      expeditionConfig: { ...DEFAULT_EXPEDITION_CONFIG },
      waves: [
        {
          waveNumber: 1,
          name: 'Gelombang I',
          enemies: [
            {
              id: `en_${Date.now().toString(36)}`,
              name: 'Penjaga Bayangan',
              row: 'front',
              maxHp: 60,
              armor: 3,
              intentPattern: [
                { kind: 'attack', label: 'Serangan', value: 12, formula: '1d8+7' },
              ],
            },
          ],
        },
      ],
    };
    onChange({
      ...config,
      encounters: [...config.encounters, created],
    });
    setSelectedEncId(newId);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(config);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `champions_config_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportNotice(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed) ||
        'factions' in (parsed as Record<string, unknown>)
      ) {
        setImportNotice({
          kind: 'err',
          text: 'File ini bukan champions_config.json (terdeteksi format Faksi/Array). Gunakan file export Champions Studio.',
        });
        return;
      }
      const raw = parsed as Partial<ChampionsConfig>;
      const hasChampionsShape =
        typeof raw.championOverrides === 'object' ||
        Array.isArray(raw.encounters) ||
        Array.isArray(raw.pixelSprites) ||
        Array.isArray(raw.battleArenas);
      if (!hasChampionsShape) {
        setImportNotice({
          kind: 'err',
          text: 'Struktur JSON tidak dikenali sebagai konfigurasi Champions.',
        });
        return;
      }

      const merged: ChampionsConfig = {
        ...DEFAULT_CHAMPIONS_CONFIG,
        ...raw,
        championOverrides: raw.championOverrides ?? {},
        encounters: Array.isArray(raw.encounters) ? raw.encounters : [],
        pixelSprites: Array.isArray(raw.pixelSprites) ? raw.pixelSprites : [],
        battleArenas: Array.isArray(raw.battleArenas)
          ? raw.battleArenas
          : DEFAULT_CHAMPIONS_CONFIG.battleArenas,
        customEquipment: Array.isArray(raw.customEquipment) ? raw.customEquipment : [],
      };

      onChange(merged);
      setSaving(true);
      try {
        await onSave(merged);
        setImportNotice({
          kind: 'ok',
          text: `Berhasil import & simpan "${file.name}" (${Object.keys(merged.championOverrides).length} override hero, ${(merged.pixelSprites ?? []).length} pixel sprite, ${(merged.customEquipment ?? []).length} item kustom).`,
        });
      } finally {
        setSaving(false);
      }
    } catch (err) {
      setImportNotice({
        kind: 'err',
        text: `Gagal membaca JSON: ${err instanceof Error ? err.message : 'Format JSON rusak'}`,
      });
    }
  };

  return (
    <div className="space-y-4">
      {previewUltEvent && (
        <UltimateCinematicOverlay
          event={previewUltEvent}
          onComplete={() => setPreviewUltEvent(null)}
        />
      )}

      {/* Header Bar */}
      <div className="grimoire-dialog p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
            <Swords className="w-3.5 h-3.5" />
            <span>Champions Raid Studio (Mythic – Epic Vault)</span>
          </div>
          <p className="font-quill italic text-xs sm:text-sm text-[#EFE6D5]/80">
            Atur statistik Champion, kartu skill bawaan, gelombang boss, dan latar arena. Total {roster.length} Champion aktif terdeteksi dari Vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#4ADE80]/60 bg-[#13241A] hover:border-[#86EFAC] text-xs text-[#DCFCE7] cursor-pointer disabled:opacity-45"
          >
            <Upload className="w-3.5 h-3.5 text-[#86EFAC]" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#3C332B] bg-[#161312] hover:border-[#C9A66B] text-xs text-[#EFE6D5] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C9A66B]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset seluruh konfigurasi Champions & Boss Waves ke bawaan?')) {
                void onReset();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#551414] bg-[#221213] hover:bg-[#3A1718] text-xs text-[#FCA5A5] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={saving || !validation.valid}
            onClick={() => void handleSave()}
            className="wax-seal-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-sm text-xs font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5 text-[#F4D98B]" />
            {saving ? 'Menyimpan...' : 'Simpan Champions'}
          </button>
        </div>
      </div>

      {importNotice && (
        <div
          className={`rounded-sm border p-3 text-xs flex items-center justify-between gap-2 ${
            importNotice.kind === 'ok'
              ? 'border-[#4ADE80]/70 bg-[#12261A] text-[#DCFCE7]'
              : 'border-[#F43F5E]/80 bg-[#2C1214] text-[#FECACA]'
          }`}
        >
          <span>{importNotice.text}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {!validation.valid && (
        <div className="rounded-sm border border-[#F43F5E]/80 bg-[#2C1214] p-3 text-xs text-[#FECACA] space-y-1">
          <div className="font-bold">Konfigurasi belum valid (tidak dapat disimpan):</div>
          <ul className="list-disc pl-4 space-y-0.5">
            {validation.errors.slice(0, 6).map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'champions' as const, label: `Champions & Kartu Skill (${roster.length})` },
          { id: 'encounters' as const, label: `Encounter & Boss Waves (${mergedEncounters.length})` },
          { id: 'arenas' as const, label: `Arena 2.5D (${(config.battleArenas ?? []).length})` },
          { id: 'sprites' as const, label: `Pixel Sprites 2D (${(config.pixelSprites ?? []).length})` },
          { id: 'items' as const, label: `Custom Items (${(config.customEquipment ?? []).length})` },
          { id: 'settings' as const, label: 'Latar Arena & Variabel Formula' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 rounded-sm border text-xs font-display uppercase tracking-wider cursor-pointer ${
              subTab === t.id
                ? 'border-[#C9A66B] bg-[#551414] text-[#FFFDF7]'
                : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/80 hover:border-[#A6834B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* =========================================
          SUB-TAB 1: CHAMPIONS & SKILL CARDS
         ========================================= */}
      {subTab === 'champions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left list */}
          <div className="lg:col-span-4 grimoire-dialog p-3 space-y-3 flex flex-col max-h-[55vh] lg:h-[calc(100vh-14.5rem)]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Champion / Faksi..."
                className="w-full rounded-sm bg-[#121010] border border-[#3C332B] pl-8 pr-2.5 py-1.5 text-xs text-[#FFFDF7]"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(['all', 'mythic', 'legendary', 'epic'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`px-2 py-1 rounded-sm text-[10px] font-display uppercase border cursor-pointer ${
                    rarityFilter === r
                      ? 'border-[#C9A66B] bg-[#551414] text-[#FFFDF7]'
                      : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                  }`}
                >
                  {r === 'all' ? 'Semua' : RARITY_META[r].label}
                </button>
              ))}
              {(['all', 'custom', 'auto'] as const).map((cf) => (
                <button
                  key={cf}
                  type="button"
                  onClick={() => setCustomFilter(cf)}
                  className={`px-2 py-1 rounded-sm text-[10px] font-display uppercase border cursor-pointer ${
                    customFilter === cf
                      ? 'border-[#F4D98B] bg-[#2D2118] text-[#F4D98B]'
                      : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                  }`}
                >
                  {cf === 'all' ? 'Semua' : cf === 'custom' ? 'Kustom' : 'Auto'}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll admin-scroll-pane space-y-1.5 pr-1">
              {filteredRoster.map((c) => {
                const selected = activeChamp?.cardId === c.cardId;
                return (
                  <button
                    key={c.cardId}
                    type="button"
                    onClick={() => setSelectedCardId(c.cardId)}
                    className={`w-full p-2 rounded-sm border text-left flex items-center gap-2.5 cursor-pointer transition ${
                      selected
                        ? 'border-[#F4D98B] bg-[#261B1A]'
                        : 'border-[#2E2723] bg-[#151211] hover:border-[#A6834B]/60'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-sm bg-[#0E0C0C] border border-white/15 overflow-hidden shrink-0">
                      {c.artUrl ? (
                        <img src={c.artUrl} alt={c.name} className="w-full h-full object-cover object-top" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Swords className="w-4 h-4 text-[#C9A66B]/40" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-gothic text-sm text-[#FFFDF7] truncate">
                          {c.name}
                        </span>
                        {c.isCustomized && (
                          <span className="text-[8px] px-1 py-0.5 rounded-sm bg-[#332512] text-[#F4D98B] border border-[#C9A66B]/50 shrink-0">
                            Kustom
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-[#EFE6D5]/70 truncate">
                        <span style={{ color: RARITY_META[c.rarity].color }}>
                          {RARITY_META[c.rarity].label}
                        </span>
                        <span>· {c.preferredRow === 'front' ? 'Depan' : 'Belakang'}</span>
                        {!c.enabled && <span className="text-[#F43F5E]">(Nonaktif)</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Editor */}
          <div className="lg:col-span-8 space-y-4 lg:max-h-[calc(100vh-14.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
            {!activeChamp ? (
              <div className="grimoire-dialog p-8 text-center font-quill italic text-sm text-[#EFE6D5]/60">
                Tidak ada kartu Mythic, Legendary, atau Epic yang ditemukan di Vault.
              </div>
            ) : (
              <>
                {/* Champion Stats Override */}
                <div className="grimoire-dialog p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div>
                      <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                        {activeChamp.factionName} · {RARITY_META[activeChamp.rarity].label} · Role {CHAMPION_ROLE_META[activeChamp.role].label} · CP {activeChamp.combatPowerScore.toLocaleString('id-ID')}
                      </div>
                      <h3 className="font-gothic text-2xl text-[#FFFDF7]">{activeChamp.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#EFE6D5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeOverride.enabled !== false}
                          onChange={(e) =>
                            updateOverride(activeChamp.cardId, { enabled: e.target.checked })
                          }
                        />
                        Aktif di Mode Raid
                      </label>
                      {activeChamp.isCustomized && (
                        <button
                          type="button"
                          onClick={() => clearOverride(activeChamp.cardId)}
                          className="px-2.5 py-1 rounded-sm border border-[#551414] bg-[#221213] text-[10px] font-display uppercase text-[#FCA5A5] cursor-pointer"
                        >
                          Hapus Semua Override
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Role Champion</span>
                      <select
                        value={activeOverride.role ?? activeChamp.role}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            role: e.target.value as ChampionRole,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#F4D98B]"
                      >
                        {CHAMPION_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {CHAMPION_ROLE_META[r].label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Max HP</span>
                      <input
                        type="number"
                        min={10}
                        value={activeOverride.maxHp ?? activeChamp.maxHp}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            maxHp: Number(e.target.value) || activeChamp.maxHp,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Armor</span>
                      <input
                        type="number"
                        min={0}
                        value={activeOverride.armor ?? activeChamp.armor}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            armor: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Max Energy</span>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={activeOverride.maxEnergy ?? activeChamp.maxEnergy}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            maxEnergy: Math.max(1, Math.min(8, Number(e.target.value) || 3)),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Baris Formasi</span>
                      <select
                        value={activeOverride.preferredRow ?? activeChamp.preferredRow}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            preferredRow: e.target.value === 'back' ? 'back' : 'front',
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      >
                        <option value="front">Baris Depan (Garda)</option>
                        <option value="back">Baris Belakang</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Pixel Sprite 2D</span>
                      <select
                        value={activeOverride.pixelSpriteId ?? activeChamp.pixelSpriteId ?? ''}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            pixelSpriteId: e.target.value || undefined,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      >
                        <option value="">Default Pixel Role ({activeChamp.role.toUpperCase()})</option>
                        {(config.pixelSprites ?? []).map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            [{sp.kind.toUpperCase()}] {sp.name} ({sp.frameWidth}x{sp.frameHeight} · {sp.cols}x{sp.rows})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#F4D98B]">Jarak Serang (2.5D Battle)</span>
                      <select
                        value={activeOverride.attackRange ?? ''}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            attackRange: (e.target.value || undefined) as 'melee' | 'ranged' | undefined,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      >
                        <option value="">
                          Otomatis Role ({activeChamp.attackRange === 'melee' ? 'Jarak Dekat · Dash' : 'Jarak Jauh · Diam'})
                        </option>
                        <option value="melee">⚔ Jarak Dekat (Lari ke Musuh &amp; Tebas)</option>
                        <option value="ranged">🏹 Jarak Jauh (Tetap di Formasi &amp; Tembak/Cast)</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Bonus ATK %</span>
                      <input
                        type="number"
                        value={activeOverride.attackBonusPct ?? activeChamp.attackBonusPct}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            attackBonusPct: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Bonus DEF/HEAL %</span>
                      <input
                        type="number"
                        value={activeOverride.defenseBonusPct ?? activeChamp.defenseBonusPct}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            defenseBonusPct: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Crit Chance %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={activeOverride.critChancePct ?? activeChamp.critChancePct}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            critChancePct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Lifesteal %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={activeOverride.lifestealPct ?? activeChamp.lifestealPct}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            lifestealPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                        Physical ATK (ATK)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={activeOverride.physicalAttack ?? activeChamp.physicalAttack}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            physicalAttack: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                        Magic Power (MAG)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={activeOverride.magicPower ?? activeChamp.magicPower}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            magicPower: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                        Magic Resist (MRES)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={activeOverride.magicResist ?? activeChamp.magicResist}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, {
                            magicResist: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                  </div>

                  <div className="text-[11px] font-quill italic text-[#C9A66B]/90">
                    Efek Bawaan Role {CHAMPION_ROLE_META[activeOverride.role ?? activeChamp.role].label}:{' '}
                    {CHAMPION_ROLE_META[activeOverride.role ?? activeChamp.role].bonusSummary}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] font-display uppercase text-[#C9A66B]">Nama Pasif</span>
                      <input
                        type="text"
                        value={activeOverride.passiveName ?? activeChamp.passiveName}
                        onChange={(e) =>
                          updateOverride(activeChamp.cardId, { passiveName: e.target.value })
                        }
                        className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                      />
                    </label>
                    <label className="space-y-1 text-xs flex items-end pb-1">
                      <span className="inline-flex items-center gap-2 cursor-pointer text-xs text-[#EFE6D5]">
                        <input
                          type="checkbox"
                          checked={activeOverride.allowRowSwap ?? activeChamp.allowRowSwap}
                          onChange={(e) =>
                            updateOverride(activeChamp.cardId, { allowRowSwap: e.target.checked })
                          }
                        />
                        Izinkan pemain memindahkan baris di Lobi
                      </span>
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="text-[10px] font-display uppercase text-[#C9A66B]">Deskripsi Pasif</span>
                    <input
                      type="text"
                      value={activeOverride.passiveDesc ?? activeChamp.passiveDesc}
                      onChange={(e) =>
                        updateOverride(activeChamp.cardId, { passiveDesc: e.target.value })
                      }
                      className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                    />
                  </label>

                  <AstraArtPickerField
                    label="Artwork Champion Khusus (kosongkan untuk memakai artwork kartu Vault)"
                    value={activeOverride.customArtUrl ?? ''}
                    onChange={(url) => updateOverride(activeChamp.cardId, { customArtUrl: url })}
                    onUploadFile={uploadArtImage}
                  />
                </div>

                {/* Rage Ultimate Editor (Separate from Power Card — Rage + Cooldown + Cinematic Cut-in) */}
                {(() => {
                  const activeUlt: ChampionRageUltimate =
                    activeOverride.rageUltimate ?? activeChamp.rageUltimate;
                  const globalUltEnabled = config.enableRageUltimate !== false;
                  const heroUltEnabled = activeUlt.enabled !== false;
                  const patchUlt = (patch: Partial<ChampionRageUltimate>) => {
                    updateOverride(activeChamp.cardId, {
                      rageUltimate: {
                        ...activeUlt,
                        ...patch,
                      },
                    });
                  };
                  return (
                    <div className="grimoire-dialog p-4 space-y-3 border-[#F43F5E]/45">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display text-sm uppercase tracking-wider text-[#FECDD3] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[#FACC15]" />
                            Rage Ultimate Khusus (Cinematic Cut-in + Cooldown)
                          </h4>
                          <p className="text-[11px] text-[#EFE6D5]/70">
                            {!globalUltEnabled
                              ? 'Dinonaktifkan secara global untuk seluruh mode Champions.'
                              : !heroUltEnabled
                                ? 'Dinonaktifkan khusus untuk Champion ini (Orb Rage tidak muncul di battle).'
                                : activeOverride.rageUltimate
                                  ? 'Mode Kustom Aktif — terpisah dari Kartu Power, memakai Poin Rage & Cooldown.'
                                  : 'Memakai bawaan role otomatis. Ubah kolom di bawah untuk mengkustomisasi.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-[#C9A66B]/50 bg-[#151110] text-[11px] text-[#EFE6D5] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={globalUltEnabled}
                              onChange={(e) =>
                                onChange({ ...config, enableRageUltimate: e.target.checked })
                              }
                              className="accent-[#FACC15]"
                            />
                            <span>Global Aktif</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-[#F43F5E]/55 bg-[#201014] text-[11px] text-[#FECDD3] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={heroUltEnabled}
                              onChange={(e) => patchUlt({ enabled: e.target.checked })}
                              className="accent-[#F43F5E]"
                            />
                            <span>Pakai di Hero Ini</span>
                          </label>
                          <button
                            type="button"
                            disabled={!globalUltEnabled || !heroUltEnabled}
                            onClick={() =>
                              setPreviewUltEvent({
                                seq: Date.now(),
                                seatId: 'preview',
                                championName: activeChamp.name,
                                artUrl:
                                  activeUlt.cutinArtUrl ||
                                  activeOverride.customArtUrl ||
                                  activeChamp.artUrl,
                                element: activeChamp.element,
                                ultimateName: activeUlt.name,
                                tagline: activeUlt.tagline || 'RAGE UNLEASHED!',
                                damageType: activeUlt.damageType,
                                createdAt: Date.now(),
                              })
                            }
                            className="px-3 py-1.5 rounded-sm border border-[#FACC15]/80 bg-[#3B1016] hover:bg-[#52151E] disabled:opacity-40 text-xs font-display uppercase tracking-wider text-[#FEF08A] cursor-pointer"
                          >
                            ▶ Preview Cut-in
                          </button>
                          {activeOverride.rageUltimate && (
                            <button
                              type="button"
                              onClick={() =>
                                updateOverride(activeChamp.cardId, { rageUltimate: undefined })
                              }
                              className="px-2.5 py-1.5 rounded-sm border border-[#551414] bg-[#221213] text-xs font-display uppercase text-[#FCA5A5] cursor-pointer"
                            >
                              Reset Default
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Nama Ultimate
                          </span>
                          <input
                            type="text"
                            value={activeUlt.name}
                            onChange={(e) => patchUlt({ name: e.target.value })}
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Tagline Cinematic (Teriakan Ultimate)
                          </span>
                          <input
                            type="text"
                            value={activeUlt.tagline ?? ''}
                            onChange={(e) => patchUlt({ tagline: e.target.value })}
                            placeholder="Contoh: HANCURKAN SEMUANYA!"
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1 text-xs">
                        <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                          Deskripsi Efek Ultimate
                        </span>
                        <input
                          type="text"
                          value={activeUlt.description}
                          onChange={(e) => patchUlt({ description: e.target.value })}
                          className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                        />
                      </label>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#F4D98B]">
                            Rage Cost
                          </span>
                          <input
                            type="number"
                            min={20}
                            max={300}
                            value={activeUlt.rageCost}
                            onChange={(e) =>
                              patchUlt({
                                rageCost: Math.max(20, Math.min(300, Number(e.target.value) || 100)),
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7] font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#F4D98B]">
                            Cooldown (Ronde)
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={activeUlt.cooldownRounds}
                            onChange={(e) =>
                              patchUlt({
                                cooldownRounds: Math.max(
                                  1,
                                  Math.min(10, Number(e.target.value) || 3)
                                ),
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7] font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#FCA5A5]">
                            Skala DMG (×)
                          </span>
                          <input
                            type="number"
                            step={0.2}
                            min={0}
                            max={20}
                            value={activeUlt.powerMultiplier}
                            onChange={(e) =>
                              patchUlt({
                                powerMultiplier: Math.max(
                                  0,
                                  Math.min(20, Number(e.target.value) || 0)
                                ),
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7] font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#86EFAC]">
                            Heal Party %
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeUlt.healPct ?? 0}
                            onChange={(e) =>
                              patchUlt({
                                healPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7] font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#93C5FD]">
                            Shield Party %
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={activeUlt.shieldPct ?? 0}
                            onChange={(e) =>
                              patchUlt({
                                shieldPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7] font-mono"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Tipe Damage
                          </span>
                          <select
                            value={activeUlt.damageType}
                            onChange={(e) =>
                              patchUlt({ damageType: e.target.value as ChampionDamageType })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                          >
                            {DAMAGE_TYPES.map((dt) => (
                              <option key={dt.value} value={dt.value}>
                                {dt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Target
                          </span>
                          <select
                            value={activeUlt.target}
                            onChange={(e) =>
                              patchUlt({
                                target: e.target.value as ChampionRageUltimate['target'],
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                          >
                            <option value="all_enemies">Semua Musuh (AoE)</option>
                            <option value="single_enemy">1 Musuh Target</option>
                            <option value="all_allies">Semua Sekutu (Buff/Heal)</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Status Efek
                          </span>
                          <select
                            value={activeUlt.applyStatus ?? ''}
                            onChange={(e) =>
                              patchUlt({
                                applyStatus: (e.target.value || undefined) as
                                  | ChampionStatusKind
                                  | undefined,
                              })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                          >
                            {STATUSES.map((st) => (
                              <option key={st.value} value={st.value}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                            Preset VFX Ultimate
                          </span>
                          <select
                            value={activeUlt.vfxPresetId ?? ''}
                            onChange={(e) =>
                              patchUlt({ vfxPresetId: e.target.value || undefined })
                            }
                            className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                          >
                            <option value="">Default Ultimate VFX</option>
                            {vfxPresets.map((vp) => (
                              <option key={vp.id} value={vp.id}>
                                {vp.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <AstraArtPickerField
                        label="Artwork Cut-in Cinematic Khusus (opsional, default memakai artwork Champion)"
                        value={activeUlt.cutinArtUrl ?? ''}
                        onChange={(url) => patchUlt({ cutinArtUrl: url || undefined })}
                        onUploadFile={uploadArtImage}
                      />
                    </div>
                  );
                })()}

                {/* Skill Deck Editor */}
                <div className="grimoire-dialog p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-sm uppercase tracking-wider text-[#F4D98B] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4" />
                        Dek Kartu Skill ({activeChamp.skillCards.length} Jenis Kartu)
                      </h4>
                      <p className="text-[11px] text-[#EFE6D5]/70">
                        {activeOverride.skillCards && activeOverride.skillCards.length > 0
                          ? 'Mode Kustom Aktif — setiap kartu dapat diubah formulanya & artworknya.'
                          : 'Sedang menggunakan kartu hasil Auto-Generate. Klik Kustomisasi untuk mengedit dek Champion ini.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(!activeOverride.skillCards || activeOverride.skillCards.length === 0) ? (
                        <button
                          type="button"
                          onClick={cloneAutoCardsToCustom}
                          className="px-3 py-1.5 rounded-sm border border-[#C9A66B] bg-[#2D2118] hover:bg-[#3F2E21] text-xs font-display uppercase text-[#F4D98B] cursor-pointer"
                        >
                          Kustomisasi Kartu Skill
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateOverride(activeChamp.cardId, { skillCards: undefined })}
                          className="px-3 py-1.5 rounded-sm border border-[#551414] bg-[#221213] text-xs font-display uppercase text-[#FCA5A5] cursor-pointer"
                        >
                          Reset ke Auto-Generate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={addSkillCard}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-[#86EFAC]/50 bg-[#152D1E] text-xs font-display uppercase text-[#86EFAC] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Kartu
                      </button>
                    </div>
                  </div>

                  {!activeOverride.skillCards || activeOverride.skillCards.length === 0 ? (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                      {activeChamp.skillCards.map((sc) => {
                        const overrideArt = activeOverride.skillCardArtOverrides?.[sc.id] ?? '';
                        return (
                          <div
                            key={sc.id}
                            className="p-3 rounded-sm border border-[#3C332B] bg-[#151211] space-y-2.5"
                          >
                            <div className="flex items-start gap-2.5">
                              {sc.artUrl && (
                                <div className="w-16 h-20 rounded-sm overflow-hidden border border-[#C9A66B]/50 bg-[#0D0B0B] shrink-0">
                                  <img
                                    src={sc.artUrl}
                                    alt={sc.name}
                                    style={getSkillArtImgStyle(sc)}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-gothic text-base text-[#FFFDF7] truncate">
                                    {sc.name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-sm bg-[#551414] text-[10px] font-mono text-[#F4D98B] shrink-0">
                                    {sc.energyCost} EN · x{sc.copiesInDeck ?? 1}
                                  </span>
                                </div>
                                <div className="text-[10px] font-display uppercase text-[#C9A66B]">
                                  {sc.category} · {sc.target} {sc.pierceFrontRow ? '· Tembus Baris' : ''}
                                </div>
                                <div className="text-[11px] font-mono text-[#FCA5A5]">
                                  {[
                                    sc.damageFormula ? `DMG ${sc.damageFormula}` : '',
                                    sc.blockFormula ? `BLK ${sc.blockFormula}` : '',
                                    sc.healFormula ? `HEAL ${sc.healFormula}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' | ')}
                                </div>
                              </div>
                            </div>
                            <p className="text-xs text-[#EFE6D5]/75">{sc.description}</p>
                            <div className="pt-2 border-t border-white/10 space-y-1.5">
                              <AstraArtPickerField
                                label="Gambar Kartu Skill (Upload / Galeri)"
                                value={overrideArt}
                                onChange={(url) =>
                                  setSkillCardArtOverride(activeChamp.cardId, sc.id, url)
                                }
                                onUploadFile={uploadArtImage}
                              />
                              <label className="block space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">
                                  Animasi VFX Skill (Low 2D / Med 2D+ / High Pixi)
                                </span>
                                <select
                                  value={
                                    activeOverride.skillCardVfxOverrides?.[sc.id] ?? ''
                                  }
                                  onChange={(e) =>
                                    setSkillCardVfxOverride(
                                      activeChamp.cardId,
                                      sc.id,
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                >
                                  <option value="">Otomatis (Ikuti Mapping Kategori)</option>
                                  {vfxPresets.map((vp) => (
                                    <option key={vp.id} value={vp.id}>
                                      {vp.name} ({vp.shape})
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {overrideArt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSkillCardArtOverride(activeChamp.cardId, sc.id, '')
                                  }
                                  className="text-[10px] font-display uppercase text-[#FCA5A5] hover:underline cursor-pointer"
                                >
                                  Reset ke Gambar Bawaan Champion
                                </button>
                              )}
                              {sc.artUrl && (
                                <SkillCardArtFramer
                                  card={sc}
                                  artUrl={sc.artUrl}
                                  onChange={(frame) =>
                                    setSkillCardArtFrame(activeChamp.cardId, sc.id, frame)
                                  }
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeOverride.skillCards.map((sc, idx) => {
                        const dmgCheck = sc.damageFormula?.trim()
                          ? validateFormula(sc.damageFormula)
                          : { valid: true };
                        const blkCheck = sc.blockFormula?.trim()
                          ? validateFormula(sc.blockFormula)
                          : { valid: true };
                        const healCheck = sc.healFormula?.trim()
                          ? validateFormula(sc.healFormula)
                          : { valid: true };

                        return (
                          <div
                            key={sc.id}
                            className="p-3.5 rounded-sm border border-[#A6834B]/50 bg-[#151211] space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-display text-xs uppercase tracking-wider text-[#F4D98B]">
                                Kartu #{idx + 1} · {sc.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveSkillCardAt(idx, -1)}
                                  className="p-1.5 rounded-sm border border-[#3C332B] hover:border-[#C9A66B] text-[#EFE6D5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                                  title="Geser ke atas"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx >= (activeOverride.skillCards?.length ?? 1) - 1}
                                  onClick={() => moveSkillCardAt(idx, 1)}
                                  className="p-1.5 rounded-sm border border-[#3C332B] hover:border-[#C9A66B] text-[#EFE6D5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                                  title="Geser ke bawah"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => duplicateSkillCardAt(idx)}
                                  className="p-1.5 rounded-sm border border-[#3C332B] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer"
                                  title="Duplikat kartu"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteSkillCardAt(idx)}
                                  className="p-1.5 rounded-sm border border-[#551414] bg-[#241213] text-[#FCA5A5] cursor-pointer"
                                  title="Hapus kartu"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                              <label className="space-y-1 text-xs sm:col-span-2">
                                <span className="text-[10px] text-[#C9A66B]">Nama Kartu</span>
                                <input
                                  type="text"
                                  value={sc.name}
                                  onChange={(e) => updateSkillCardAt(idx, { name: e.target.value })}
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                />
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Kategori</span>
                                <select
                                  value={sc.category}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      category: e.target.value as ChampionCardCategory,
                                    })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                >
                                  {CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat.toUpperCase()}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">Cost EN</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={10}
                                    value={sc.energyCost}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        energyCost: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  />
                                </label>
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">Jumlah/Dek</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={5}
                                    value={sc.copiesInDeck ?? 1}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        copiesInDeck: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  />
                                </label>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <label className="space-y-1 text-xs sm:col-span-2">
                                <span className="text-[10px] text-[#C9A66B]">Target</span>
                                <select
                                  value={sc.target}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      target: e.target.value as ChampionCardTarget,
                                    })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                >
                                  {TARGETS.map((t) => (
                                    <option key={t.value} value={t.value}>
                                      {t.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex items-end pb-1 gap-2 text-xs text-[#EFE6D5] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(sc.pierceFrontRow)}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { pierceFrontRow: e.target.checked })
                                  }
                                />
                                Tembus Garda Depan
                              </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-sm border border-[#A6834B]/30 bg-[#141110] p-2.5">
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">
                                  Tipe Damage Utama
                                </span>
                                <select
                                  value={sc.damageType ?? 'physical'}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      damageType: e.target.value as ChampionDamageType,
                                    })
                                  }
                                  className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                                >
                                  {DAMAGE_TYPES.map((dt) => (
                                    <option key={dt.value} value={dt.value}>
                                      {dt.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">
                                  Formula Damage Magic (Opsional / Konversi)
                                </span>
                                <input
                                  type="text"
                                  value={sc.magicDamageFormula ?? ''}
                                  placeholder="cth: MAG * 2 + 1d10 * 40"
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      magicDamageFormula: e.target.value || undefined,
                                    })
                                  }
                                  className={`w-full rounded-sm bg-[#121010] border px-2 py-1.5 font-mono text-xs text-[#FFFDF7] ${
                                    sc.magicDamageFormula &&
                                    !validateFormula(sc.magicDamageFormula).valid
                                      ? 'border-[#F43F5E]'
                                      : 'border-[#3C332B]'
                                  }`}
                                />
                              </label>
                              <label className="flex items-center gap-2 text-xs text-[#FDE68A] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(sc.isPowerCard)}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { isPowerCard: e.target.checked })
                                  }
                                />
                                ★ Jadikan Kartu Power / Ultimate
                              </label>
                              <label className="flex items-center gap-2 text-xs text-[#FCA5A5] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(sc.convertMagicToPhysical)}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      convertMagicToPhysical: e.target.checked,
                                    })
                                  }
                                />
                                Konversi Magic → Physical Damage
                              </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Formula Damage</span>
                                <input
                                  type="text"
                                  placeholder="mis. 1d8+PWR"
                                  value={sc.damageFormula ?? ''}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { damageFormula: e.target.value })
                                  }
                                  className={`w-full rounded-sm bg-[#100E0E] border px-2 py-1 text-xs font-mono text-[#FFFDF7] ${
                                    dmgCheck.valid ? 'border-[#3C332B]' : 'border-[#F43F5E]'
                                  }`}
                                />
                                {!dmgCheck.valid && (
                                  <span className="text-[10px] text-[#FCA5A5]">{dmgCheck.error}</span>
                                )}
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Formula Block</span>
                                <input
                                  type="text"
                                  placeholder="mis. 1d6+ARM"
                                  value={sc.blockFormula ?? ''}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { blockFormula: e.target.value })
                                  }
                                  className={`w-full rounded-sm bg-[#100E0E] border px-2 py-1 text-xs font-mono text-[#FFFDF7] ${
                                    blkCheck.valid ? 'border-[#3C332B]' : 'border-[#F43F5E]'
                                  }`}
                                />
                                {!blkCheck.valid && (
                                  <span className="text-[10px] text-[#FCA5A5]">{blkCheck.error}</span>
                                )}
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Formula Heal</span>
                                <input
                                  type="text"
                                  placeholder="mis. 1d6+3"
                                  value={sc.healFormula ?? ''}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { healFormula: e.target.value })
                                  }
                                  className={`w-full rounded-sm bg-[#100E0E] border px-2 py-1 text-xs font-mono text-[#FFFDF7] ${
                                    healCheck.valid ? 'border-[#3C332B]' : 'border-[#F43F5E]'
                                  }`}
                                />
                                {!healCheck.valid && (
                                  <span className="text-[10px] text-[#FCA5A5]">{healCheck.error}</span>
                                )}
                              </label>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Draw Kartu</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={5}
                                  value={sc.drawCards ?? 0}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { drawCards: Number(e.target.value) || 0 })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                />
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">+Energy</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={5}
                                  value={sc.gainEnergy ?? 0}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, { gainEnergy: Number(e.target.value) || 0 })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                />
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Status Efek</span>
                                <select
                                  value={sc.applyStatus ?? ''}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      applyStatus: (e.target.value || undefined) as
                                        | ChampionStatusKind
                                        | undefined,
                                    })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                >
                                  {STATUSES.map((st) => (
                                    <option key={st.value} value={st.value}>
                                      {st.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1 text-xs">
                                <span className="text-[10px] text-[#C9A66B]">Durasi Status</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={6}
                                  value={sc.statusDuration ?? 2}
                                  onChange={(e) =>
                                    updateSkillCardAt(idx, {
                                      statusDuration: Math.max(1, Number(e.target.value) || 2),
                                    })
                                  }
                                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                />
                              </label>
                            </div>

                            {/* Mekanik Ancient Gods: Cost, Kombo Api & Burn */}
                            <div className="rounded-sm border border-[#A6834B]/30 bg-[#131015] p-2.5 space-y-2">
                              <div className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
                                Mekanik Ancient Gods (Cost, Kombo Api &amp; Burn)
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">Jenis Biaya</span>
                                  <select
                                    value={sc.costType ?? 'mana'}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        costType: e.target.value as ChampionCostType,
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  >
                                    {(Object.keys(CHAMPION_COST_META) as ChampionCostType[]).map(
                                      (ct) => (
                                        <option key={ct} value={ct}>
                                          {CHAMPION_COST_META[ct].label}
                                        </option>
                                      )
                                    )}
                                  </select>
                                </label>
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">Warna Api</span>
                                  <select
                                    value={sc.comboColor ?? ''}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        comboColor: (e.target.value || undefined) as
                                          | ChampionComboColor
                                          | undefined,
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  >
                                    <option value="">Otomatis</option>
                                    {(Object.keys(CHAMPION_COMBO_META) as ChampionComboColor[]).map(
                                      (cc) => (
                                        <option key={cc} value={cc}>
                                          {CHAMPION_COMBO_META[cc].label}
                                        </option>
                                      )
                                    )}
                                  </select>
                                </label>
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">Poin Kombo</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={5}
                                    value={sc.comboValue ?? 1}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        comboValue: Math.max(
                                          1,
                                          Math.min(5, Number(e.target.value) || 1)
                                        ),
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  />
                                </label>
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">+Earth Essence</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={5}
                                    value={sc.gainEssence ?? 0}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        gainEssence: Math.max(
                                          0,
                                          Math.min(5, Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  />
                                </label>
                                <label className="space-y-1 text-xs">
                                  <span className="text-[10px] text-[#C9A66B]">+Poison Diri</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={20}
                                    value={sc.gainSelfPoison ?? 0}
                                    onChange={(e) =>
                                      updateSkillCardAt(idx, {
                                        gainSelfPoison: Math.max(
                                          0,
                                          Math.min(20, Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                                  />
                                </label>
                                <div className="flex flex-col justify-center gap-1.5 pt-1">
                                  <label className="flex items-center gap-1.5 text-[11px] text-[#FDE047] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(sc.isXCost)}
                                      onChange={(e) =>
                                        updateSkillCardAt(idx, { isXCost: e.target.checked })
                                      }
                                    />
                                    Kartu X-Cost
                                  </label>
                                  <label className="flex items-center gap-1.5 text-[11px] text-[#FDA4AF] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(sc.burnAfterPlay)}
                                      onChange={(e) =>
                                        updateSkillCardAt(idx, { burnAfterPlay: e.target.checked })
                                      }
                                    />
                                    Burn setelah pakai
                                  </label>
                                </div>
                              </div>
                            </div>

                            <label className="block space-y-1 text-xs">
                              <span className="text-[10px] text-[#C9A66B]">Deskripsi Kartu</span>
                              <input
                                type="text"
                                value={sc.description}
                                onChange={(e) =>
                                  updateSkillCardAt(idx, { description: e.target.value })
                                }
                                className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                              />
                            </label>

                            <AstraArtPickerField
                              label="Artwork Kartu Skill"
                              value={sc.artUrl ?? ''}
                              onChange={(url) => updateSkillCardAt(idx, { artUrl: url })}
                              onUploadFile={uploadArtImage}
                            />

                            <label className="block space-y-1 text-xs">
                              <span className="text-[10px] text-[#C9A66B]">
                                Animasi VFX Skill (Low 2D / Med 2D+ / High Pixi)
                              </span>
                              <select
                                value={sc.vfxPresetId ?? ''}
                                onChange={(e) =>
                                  updateSkillCardAt(idx, {
                                    vfxPresetId: e.target.value || undefined,
                                  })
                                }
                                className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                              >
                                <option value="">Otomatis (Ikuti Mapping Kategori)</option>
                                {vfxPresets.map((vp) => (
                                  <option key={vp.id} value={vp.id}>
                                    {vp.name} ({vp.shape})
                                  </option>
                                ))}
                              </select>
                            </label>

                            {(sc.artUrl || activeChamp.artUrl) && (
                              <SkillCardArtFramer
                                card={sc}
                                artUrl={sc.artUrl || activeChamp.artUrl}
                                onChange={(frame) => updateSkillCardAt(idx, frame)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =========================================
          SUB-TAB 2: ENCOUNTERS & BOSS WAVES
         ========================================= */}
      {subTab === 'encounters' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 grimoire-dialog p-3 space-y-2.5 flex flex-col max-h-[55vh] lg:h-[calc(100vh-14.5rem)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display uppercase tracking-wider text-[#C9A66B]">
                Daftar Ekspedisi ({mergedEncounters.length})
              </span>
              <button
                type="button"
                onClick={handleAddEncounter}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#86EFAC]/50 bg-[#152D1E] text-[10px] font-display uppercase text-[#86EFAC] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Baru
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll admin-scroll-pane space-y-1.5 pr-1">
              {mergedEncounters.map((enc) => {
                const isCustom = config.encounters.some((e) => e.id === enc.id);
                return (
                  <button
                    key={enc.id}
                    type="button"
                    onClick={() => setSelectedEncId(enc.id)}
                    className={`w-full p-2.5 rounded-sm border text-left cursor-pointer ${
                      activeEncounter?.id === enc.id
                        ? 'border-[#F4D98B] bg-[#261B1A]'
                        : 'border-[#2E2723] bg-[#151211]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-gothic text-base text-[#FFFDF7] truncate">{enc.name}</span>
                      {isCustom ? (
                        <span className="text-[8px] px-1 py-0.5 rounded-sm bg-[#332512] text-[#F4D98B] border border-[#C9A66B]/50 shrink-0">
                          Kustom
                        </span>
                      ) : enc.category === 'raid_boss' ? (
                        <span className="text-[8px] px-1 py-0.5 rounded-sm bg-[#450A0A] text-[#FECACA] border border-[#F43F5E]/60 shrink-0">
                          Boss
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] font-mono text-[#C9A66B]">
                      {enc.difficulty.toUpperCase()} ·{' '}
                      {enc.expeditionConfig?.totalStages ??
                        (enc.category === 'raid_boss' ? 20 : 22)}{' '}
                      Stage · {enc.waves.length} Template Wave
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4 lg:max-h-[calc(100vh-14.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
            {activeEncounter && !isEncounterOverridden ? (
              <div className="grimoire-dialog p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                      Auto-Generated dari Faksi Vault ({activeEncounter.difficulty.toUpperCase()})
                    </div>
                    <h3 className="font-gothic text-2xl text-[#FFFDF7]">{activeEncounter.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        encounters: [
                          ...config.encounters,
                          { ...structuredClone(activeEncounter), isAutoGenerated: false },
                        ],
                      })
                    }
                    className="px-3 py-1.5 rounded-sm border border-[#C9A66B] bg-[#2D2118] hover:bg-[#3F2E21] text-xs font-display uppercase text-[#F4D98B] cursor-pointer"
                  >
                    Kustomisasi Ekspedisi &amp; Jalur
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-[#1B1612] border border-[#C9A66B]/40 text-[#F4D98B]">
                    Total Stage:{' '}
                    {activeEncounter.expeditionConfig?.totalStages ??
                      (activeEncounter.category === 'raid_boss' ? 20 : 22)}
                  </span>
                  <span className="px-2 py-0.5 rounded-sm bg-[#1B1612] border border-[#C084FC]/40 text-[#E9D5FF]">
                    Mid-Boss (Epic):{' '}
                    {activeEncounter.expeditionConfig?.midBossStage ?? 'Off'}
                  </span>
                  <span className="px-2 py-0.5 rounded-sm bg-[#1B1612] border border-[#F59E0B]/40 text-[#FCD34D]">
                    Late-Boss (Legend):{' '}
                    {activeEncounter.expeditionConfig?.lateBossStage ?? 'Off'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1B1612] border border-white/15 text-zinc-300">
                    Draw/Ronde:{' '}
                    {activeEncounter.expeditionConfig?.drawPerTurn ??
                      DEFAULT_EXPEDITION_CONFIG.drawPerTurn}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1B1612] border border-white/15 text-zinc-300">
                    Peluang Safe Zone:{' '}
                    {activeEncounter.expeditionConfig?.safeZoneChancePct ??
                      DEFAULT_EXPEDITION_CONFIG.safeZoneChancePct}
                    %
                  </span>
                </div>
                <p className="font-quill italic text-sm text-[#EFE6D5]/80">
                  {activeEncounter.description}
                </p>
                <div className="space-y-3">
                  {activeEncounter.waves.map((w) => (
                    <div
                      key={w.waveNumber}
                      className="p-3 rounded-sm border border-[#3C332B] bg-[#151211] space-y-2"
                    >
                      <div className="text-xs font-display uppercase text-[#F4D98B]">
                        {w.name}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {w.enemies.map((en) => (
                          <div
                            key={en.id}
                            className="p-2 rounded-sm border border-white/10 bg-[#100E0E] flex items-center gap-2.5"
                          >
                            {en.artUrl && (
                              <img
                                src={en.artUrl}
                                alt={en.name}
                                className="w-10 h-10 rounded-sm object-cover object-top shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-gothic text-sm text-[#FFFDF7] truncate">
                                {en.name} {en.isBoss ? '★ BOSS' : ''}
                              </div>
                              <div className="text-[10px] font-mono text-[#EFE6D5]/75">
                                {en.row.toUpperCase()} · {en.maxHp.toLocaleString('id-ID')} HP · {en.armor.toLocaleString('id-ID')} ARM
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeEncounter ? (
              <div className="grimoire-dialog p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-gothic text-2xl text-[#FFFDF7]">{activeEncounter.name}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        encounters: config.encounters.filter(
                          (e) => e.id !== activeEncounter.id
                        ),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#551414] bg-[#241213] text-[10px] font-display uppercase text-[#FCA5A5] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    {activeEncounter.id.startsWith('enc_faction_') ||
                    activeEncounter.id.startsWith('enc_boss_')
                      ? 'Reset ke Auto-Generate'
                      : 'Hapus Encounter'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[10px] text-[#C9A66B]">Nama Encounter</span>
                    <input
                      type="text"
                      value={activeEncounter.name}
                      onChange={(e) =>
                        updateEncounter(activeEncounter.id, (enc) => ({
                          ...enc,
                          name: e.target.value,
                        }))
                      }
                      className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[10px] text-[#C9A66B]">Kesulitan</span>
                    <select
                      value={activeEncounter.difficulty}
                      onChange={(e) =>
                        updateEncounter(activeEncounter.id, (enc) => ({
                          ...enc,
                          difficulty: e.target.value as ChampionEncounter['difficulty'],
                        }))
                      }
                      className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                    >
                      <option value="normal">Normal</option>
                      <option value="hard">Hard</option>
                      <option value="nightmare">Nightmare</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-[10px] text-[#C9A66B]">Deskripsi</span>
                  <input
                    type="text"
                    value={activeEncounter.description}
                    onChange={(e) =>
                      updateEncounter(activeEncounter.id, (enc) => ({
                        ...enc,
                        description: e.target.value,
                      }))
                    }
                    className="w-full rounded-sm bg-[#121010] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                  />
                </label>

                <AstraArtPickerField
                  label="Latar Arena Khusus Encounter"
                  value={activeEncounter.battleBgUrl ?? ''}
                  onChange={(url) =>
                    updateEncounter(activeEncounter.id, (enc) => ({
                      ...enc,
                      battleBgUrl: url,
                    }))
                  }
                  onUploadFile={uploadArtImage}
                />

                {/* Pilihan Arena 2.5D Khusus Encounter Ini */}
                <label className="block space-y-1 text-xs">
                  <span className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
                    Arena Battle 2.5D (Khusus Ekspedisi Ini)
                  </span>
                  <select
                    value={activeEncounter.battleArenaId ?? ''}
                    onChange={(e) =>
                      updateEncounter(activeEncounter.id, (enc) => ({
                        ...enc,
                        battleArenaId: e.target.value || undefined,
                      }))
                    }
                    className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                  >
                    <option value="">Otomatis (Ikuti Default Arena / Bioma Faksi)</option>
                    <optgroup label="Arena Kustom Admin">
                      {(config.battleArenas ?? []).map((ar) => (
                        <option key={ar.id} value={ar.id}>
                          ★ {ar.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Preset Bawaan 2.5D">
                      {DEFAULT_BATTLE_ARENAS.map((ar) => (
                        <option key={ar.id} value={ar.id}>
                          {ar.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                {/* Konfigurasi Ekspedisi Roguelike (Ancient Gods) */}
                {(() => {
                  const expCfg = sanitizeExpeditionConfig(
                    activeEncounter.expeditionConfig ?? DEFAULT_EXPEDITION_CONFIG
                  );
                  return (
                    <div className="rounded-sm border border-[#C9A66B]/35 bg-[#131016] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                        <div>
                          <div className="font-display text-xs uppercase tracking-wider text-[#F4D98B]">
                            Konfigurasi Ekspedisi Roguelike (Ancient Gods)
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Atur panjang ekspedisi (5–30 stage), frekuensi Safe Zone / Elite / Event, serta jumlah kartu yang ditahan &amp; ditarik setiap giliran.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateEncounter(activeEncounter.id, (enc) => ({
                              ...enc,
                              expeditionConfig: { ...DEFAULT_EXPEDITION_CONFIG },
                            }))
                          }
                          className="px-2 py-1 rounded-sm border border-white/15 bg-[#1B1721] hover:border-[#C9A66B] text-[10px] font-mono text-zinc-300 cursor-pointer"
                        >
                          Reset Default (22 Stage)
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Total Stage (5–30)</span>
                          <input
                            type="number"
                            min={5}
                            max={30}
                            value={expCfg.totalStages}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                totalStages: Number(e.target.value) || 22,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Mid-Boss (0=Off)</span>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(3, expCfg.totalStages - 2)}
                            value={expCfg.midBossStage ?? 0}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                midBossStage: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Late-Boss (0=Off)</span>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(4, expCfg.totalStages - 2)}
                            value={expCfg.lateBossStage ?? 0}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                lateBossStage: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Gold Awal</span>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={expCfg.startingGold}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                startingGold: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Tangan Awal (3–8)</span>
                          <input
                            type="number"
                            min={3}
                            max={8}
                            value={expCfg.initialHandSize}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                initialHandSize: Number(e.target.value) || 5,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Draw/Ronde (1–5)</span>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={expCfg.drawPerTurn}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                drawPerTurn: Number(e.target.value) || 2,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Maks Tangan (5–12)</span>
                          <input
                            type="number"
                            min={5}
                            max={12}
                            value={expCfg.maxHandSize}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                maxHandSize: Number(e.target.value) || 10,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Safe Zone % (5–50)</span>
                          <input
                            type="number"
                            min={5}
                            max={50}
                            value={expCfg.safeZoneChancePct}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                safeZoneChancePct: Number(e.target.value) || 24,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Elite % (0–50)</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={expCfg.eliteChancePct}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                eliteChancePct: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Event % (0–45)</span>
                          <input
                            type="number"
                            min={0}
                            max={45}
                            value={expCfg.eventChancePct}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                eventChancePct: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-[10px] text-[#C9A66B]">Heal Campfire %</span>
                          <input
                            type="number"
                            min={15}
                            max={100}
                            value={expCfg.campfireHealPct}
                            onChange={(e) =>
                              updateExpeditionConfig(activeEncounter.id, {
                                campfireHealPct: Number(e.target.value) || 40,
                              })
                            }
                            className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="font-display text-xs uppercase tracking-wider text-[#F4D98B]">
                    Gelombang Musuh ({activeEncounter.waves.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateEncounter(activeEncounter.id, (enc) => ({
                        ...enc,
                        waves: [
                          ...enc.waves,
                          {
                            waveNumber: enc.waves.length + 1,
                            name: `Gelombang ${enc.waves.length + 1}`,
                            enemies: [
                              {
                                id: `en_${Date.now().toString(36)}`,
                                name: 'Penjaga Baru',
                                row: 'front',
                                maxHp: 70,
                                armor: 3,
                                intentPattern: [
                                  { kind: 'attack', label: 'Serangan', value: 12, formula: '1d8+8' },
                                ],
                              },
                            ],
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#86EFAC]/50 bg-[#152D1E] text-[10px] font-display uppercase text-[#86EFAC] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Tambah Wave
                  </button>
                </div>

                {activeEncounter.waves.map((wave, wIdx) => (
                  <div
                    key={`${wave.waveNumber}_${wIdx}`}
                    className="p-3.5 rounded-sm border border-[#A6834B]/45 bg-[#151211] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={wave.name}
                        onChange={(e) =>
                          updateEncounter(activeEncounter.id, (enc) => ({
                            ...enc,
                            waves: enc.waves.map((w, wi) =>
                              wi === wIdx ? { ...w, name: e.target.value } : w
                            ),
                          }))
                        }
                        className="rounded-sm bg-[#100E0E] border border-[#3C332B] px-2.5 py-1 text-xs font-semibold text-[#FFFDF7]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateEncounter(activeEncounter.id, (enc) => ({
                              ...enc,
                              waves: enc.waves.map((w, wi) =>
                                wi === wIdx
                                  ? {
                                      ...w,
                                      enemies: [
                                        ...w.enemies,
                                        {
                                          id: `en_${Date.now().toString(36)}`,
                                          name: 'Musuh Baru',
                                          row: 'front',
                                          maxHp: 65,
                                          armor: 2,
                                          intentPattern: [
                                            {
                                              kind: 'attack',
                                              label: 'Serang',
                                              value: 12,
                                              formula: '1d6+8',
                                            },
                                          ],
                                        },
                                      ],
                                    }
                                  : w
                              ),
                            }))
                          }
                          className="px-2 py-1 rounded-sm border border-[#C9A66B]/50 text-[10px] text-[#F4D98B] cursor-pointer"
                        >
                          + Musuh
                        </button>
                        {activeEncounter.waves.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateEncounter(activeEncounter.id, (enc) => ({
                                ...enc,
                                waves: enc.waves
                                  .filter((_, wi) => wi !== wIdx)
                                  .map((w, idx) => ({ ...w, waveNumber: idx + 1 })),
                              }))
                            }
                            className="px-2 py-1 rounded-sm border border-[#551414] text-[10px] text-[#FCA5A5] cursor-pointer"
                          >
                            Hapus Wave
                          </button>
                        )}
                      </div>
                    </div>

                    {wave.enemies.map((en: ChampionEnemyTemplate, eIdx: number) => {
                      const updateEnemy = (patch: Partial<ChampionEnemyTemplate>) => {
                        updateEncounter(activeEncounter.id, (enc) => ({
                          ...enc,
                          waves: enc.waves.map((w, wi) =>
                            wi === wIdx
                              ? {
                                  ...w,
                                  enemies: w.enemies.map((item, ei) =>
                                    ei === eIdx ? { ...item, ...patch } : item
                                  ),
                                }
                              : w
                          ),
                        }));
                      };

                      return (
                        <div
                          key={`${en.id}_${eIdx}`}
                          className="p-3 rounded-sm border border-[#3C332B] bg-[#100E0E] space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-display uppercase text-[#E06D6B]">
                              Musuh #{eIdx + 1} · {en.row === 'front' ? 'Baris Depan' : 'Baris Belakang'}
                            </span>
                            {wave.enemies.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateEncounter(activeEncounter.id, (enc) => ({
                                    ...enc,
                                    waves: enc.waves.map((w, wi) =>
                                      wi === wIdx
                                        ? {
                                            ...w,
                                            enemies: w.enemies.filter((_, ei) => ei !== eIdx),
                                          }
                                        : w
                                    ),
                                  }))
                                }
                                className="text-[10px] text-[#FCA5A5] cursor-pointer"
                              >
                                Hapus
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <input
                              type="text"
                              value={en.name}
                              onChange={(e) => updateEnemy({ name: e.target.value })}
                              placeholder="Nama Musuh"
                              className="col-span-2 rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                            />
                            <select
                              value={en.row}
                              onChange={(e) =>
                                updateEnemy({ row: e.target.value === 'back' ? 'back' : 'front' })
                              }
                              className="rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                            >
                              <option value="front">Depan</option>
                              <option value="back">Belakang</option>
                            </select>
                            <input
                              type="number"
                              min={5}
                              value={en.maxHp}
                              onChange={(e) =>
                                updateEnemy({ maxHp: Math.max(5, Number(e.target.value) || 30) })
                              }
                              placeholder="HP"
                              className="rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                            />
                            <input
                              type="number"
                              min={0}
                              value={en.armor}
                              onChange={(e) =>
                                updateEnemy({ armor: Math.max(0, Number(e.target.value) || 0) })
                              }
                              placeholder="Armor"
                              className="rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <label className="inline-flex items-center gap-1.5 text-[#EFE6D5] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(en.isBoss)}
                                onChange={(e) => updateEnemy({ isBoss: e.target.checked })}
                              />
                              Boss Wave
                            </label>
                            <input
                              type="text"
                              value={en.intentPattern[0]?.label ?? ''}
                              onChange={(e) => {
                                const first = en.intentPattern[0] ?? {
                                  kind: 'attack',
                                  label: 'Serangan',
                                  value: 12,
                                };
                                updateEnemy({
                                  intentPattern: [
                                    { ...first, label: e.target.value },
                                    ...en.intentPattern.slice(1),
                                  ],
                                });
                              }}
                              placeholder="Nama Aksi Utama"
                              className="rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs text-[#FFFDF7]"
                            />
                            <input
                              type="text"
                              value={en.intentPattern[0]?.formula ?? ''}
                              onChange={(e) => {
                                const first = en.intentPattern[0] ?? {
                                  kind: 'attack',
                                  label: 'Serangan',
                                  value: 12,
                                };
                                updateEnemy({
                                  intentPattern: [
                                    { ...first, formula: e.target.value },
                                    ...en.intentPattern.slice(1),
                                  ],
                                });
                              }}
                              placeholder="Formula (mis. 2d6+8)"
                              className="rounded-sm bg-[#161312] border border-[#3C332B] px-2 py-1 text-xs font-mono text-[#FFFDF7]"
                            />
                          </div>

                          <AstraArtPickerField
                            label="Artwork Musuh"
                            value={en.artUrl ?? ''}
                            onChange={(url) => updateEnemy({ artUrl: url })}
                            onUploadFile={uploadArtImage}
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="block space-y-1 text-xs">
                              <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                                Pixel Sprite 2D (Patrol / Battle)
                              </span>
                              <select
                                value={en.pixelSpriteId ?? ''}
                                onChange={(e) =>
                                  updateEnemy({ pixelSpriteId: e.target.value || undefined })
                                }
                                className="w-full rounded-sm bg-[#161312] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                              >
                                <option value="">
                                  Default Pixel ({en.isBoss ? 'BOSS' : 'ENEMY'})
                                </option>
                                {(config.pixelSprites ?? []).map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    [{sp.kind.toUpperCase()}] {sp.name} ({sp.frameWidth}x{sp.frameHeight} · {sp.cols}x{sp.rows})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="block space-y-1 text-xs">
                              <span className="text-[10px] font-display uppercase text-[#F4D98B]">
                                Jarak Serang Musuh (2.5D)
                              </span>
                              <select
                                value={en.attackRange ?? ''}
                                onChange={(e) =>
                                  updateEnemy({
                                    attackRange: (e.target.value || undefined) as 'melee' | 'ranged' | undefined,
                                  })
                                }
                                className="w-full rounded-sm bg-[#161312] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                              >
                                <option value="">
                                  Otomatis Baris ({en.row === 'front' ? 'Jarak Dekat · Dash' : 'Jarak Jauh · Diam'})
                                </option>
                                <option value="melee">⚔ Jarak Dekat (Lari ke Player &amp; Tebas)</option>
                                <option value="ranged">🏹 Jarak Jauh (Tetap di Formasi &amp; Tembak)</option>
                              </select>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* =========================================
          SUB-TAB 3: SETTINGS & FORMULA GUIDE
         ========================================= */}
      {subTab === 'settings' && (
        <div className="grimoire-dialog p-5 space-y-4 lg:max-h-[calc(100vh-14.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
          <div className="flex items-center gap-2 text-sm font-display uppercase tracking-wider text-[#F4D98B]">
            <ImageIcon className="w-4 h-4" />
            <span>Pengaturan Global Panggung Champions</span>
          </div>
          <AstraArtPickerField
            label="Latar Belakang Panggung Pertempuran Default"
            value={config.defaultBattleBgUrl ?? ''}
            onChange={(url) => onChange({ ...config, defaultBattleBgUrl: url })}
            onUploadFile={uploadArtImage}
          />
          <div className="pt-2 border-t border-white/10 space-y-3">
            <div>
              <div className="text-xs font-display uppercase tracking-wider text-[#F4D98B]">
                Gambar Default Kartu Skill per Kategori
              </div>
              <p className="text-[11px] text-[#EFE6D5]/70">
                Opsional: atur gambar seragam per jenis kartu (Attack / Defend / Skill / Spell) jika kartu tidak memakai gambar khusus per Champion.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CATEGORIES.map((cat) => (
                <AstraArtPickerField
                  key={cat}
                  label={`Default Kategori ${cat.toUpperCase()}`}
                  value={config.defaultCategoryArtUrls?.[cat] ?? ''}
                  onChange={(url) =>
                    onChange({
                      ...config,
                      defaultCategoryArtUrls: {
                        ...(config.defaultCategoryArtUrls ?? {}),
                        [cat]: url,
                      },
                    })
                  }
                  onUploadFile={uploadArtImage}
                />
              ))}
            </div>
          </div>
          <div className="rounded-sm border border-[#A6834B]/40 bg-[#151211] p-4 space-y-2 text-xs text-[#EFE6D5]/80">
            <div className="flex items-center gap-1.5 font-display uppercase tracking-wider text-[#C9A66B]">
              <Shield className="w-3.5 h-3.5" />
              Variabel Formula Aman yang Didukung
            </div>
            <p className="font-mono text-[11px] text-[#F4D98B]">
              PWR (Power asli kartu Vault 100–2.000), ATK (Physical Attack), MAG (Magic Power), ARM (Armor), MRES (Magic Resist), HP, MAX_HP, BLK (Block saat ini), WAVE (nomor gelombang) + notasi dadu (d4, d6, d8, d10, d12, d20, d100). Contoh: ATK * 3 + 2d10 * 55 atau MAG * 2 + 1d10 * 40.
            </p>
            <p className="font-quill italic text-xs text-[#EFE6D5]/65">
              Default fallback jika konfigurasi kosong memakai preset versi {DEFAULT_CHAMPIONS_CONFIG.version}.
            </p>
          </div>
        </div>
      )}

      {/* =========================================
          SUB-TAB: PIXEL SPRITES 2D LIBRARY
         ========================================= */}
      {subTab === 'sprites' && (
        <div className="grimoire-dialog p-4 border-[#A6834B]/55 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-display uppercase tracking-wider text-[#F4D98B]">
                Library Multi Pixel Sprite Sheet (Dungeon 2D)
              </div>
              <p className="text-[11px] text-[#EFE6D5]/70">
                Upload sprite sheet PNG pixel art (1 baris otomatis flip kiri/kanan, atau 4 baris arah Down/Left/Right/Up ala RPG Maker). Jangan lupa tekan "Simpan Champions" di kanan atas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const list = [...(config.pixelSprites ?? [])];
                const newAsset: PixelSpriteAsset = {
                  id: `px_${Date.now().toString(36)}`,
                  name: `Pixel Sprite #${list.length + 1}`,
                  kind: 'hero',
                  url: '',
                  frameWidth: 32,
                  frameHeight: 32,
                  cols: 4,
                  rows: 4,
                  fps: 7,
                  scale: 1,
                };
                onChange({ ...config, pixelSprites: [newAsset, ...list] });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#F4D98B] bg-[#3B2614] text-xs font-display uppercase text-[#FFFDF7] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Sprite Pixel
            </button>
          </div>

          <div className="rounded-sm border border-[#A6834B]/40 bg-[#120F0E] p-3 space-y-2">
            <div className="text-[11px] font-display uppercase tracking-wider text-[#F4D98B]">
              Mapping Pixel Sprite Properti Dungeon (POI)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              {(
                [
                  ['campfire', 'Api Unggun (Campfire)'],
                  ['merchant', 'Pedagang (Merchant)'],
                  ['chest', 'Peti Harta (Chest)'],
                  ['secret_vault', 'Brankas Rahasia (Vault)'],
                  ['rune_forge', 'Altar Rune (Forge)'],
                  ['event', 'Altar Event Misterius'],
                  ['healing_fountain', 'Mata Air Suci'],
                  ['exit_portal', 'Portal Lantai Berikutnya'],
                  ['boss_altar', 'Altar Boss'],
                ] as Array<[DungeonPoiKind, string]>
              ).map(([poiKind, poiLabel]) => (
                <label key={poiKind} className="space-y-0.5">
                  <span className="text-[10px] font-display uppercase text-[#C9A66B]">
                    {poiLabel}
                  </span>
                  <select
                    value={config.dungeonPoiSprites?.[poiKind] ?? ''}
                    onChange={(e) => {
                      const nextMap = { ...(config.dungeonPoiSprites ?? {}) };
                      if (e.target.value) nextMap[poiKind] = e.target.value;
                      else delete nextMap[poiKind];
                      onChange({ ...config, dungeonPoiSprites: nextMap });
                    }}
                    className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[11px] text-[#FFFDF7]"
                  >
                    <option value="">Default Pixel Bawaan</option>
                    {(config.pixelSprites ?? []).map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        [{sp.kind.toUpperCase()}] {sp.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          {(config.pixelSprites ?? []).length === 0 ? (
            <div className="rounded-sm border border-dashed border-[#A6834B]/40 p-6 text-center text-xs text-[#EFE6D5]/60">
              Belum ada sprite pixel kustom. Dungeon otomatis memakai sprite pixel bawaan per role sampai Anda menambahkan sprite kustom di sini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[62vh] overflow-y-auto slim-scroll pr-1">
              {(config.pixelSprites ?? []).map((sp, idx) => {
                const patchSprite = (patch: Partial<PixelSpriteAsset>) => {
                  const next = [...(config.pixelSprites ?? [])];
                  next[idx] = { ...sp, ...patch };
                  onChange({ ...config, pixelSprites: next });
                };
                return (
                  <div
                    key={sp.id}
                    className="rounded-sm border border-[#3C332B] bg-[#141110] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={sp.name}
                        onChange={(e) => patchSprite({ name: e.target.value })}
                        className="flex-1 rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-xs font-display text-[#FFFDF7]"
                        placeholder="Nama Sprite"
                      />
                      <select
                        value={sp.kind}
                        onChange={(e) => patchSprite({ kind: e.target.value as PixelSpriteKind })}
                        className="rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[11px] text-[#F4D98B]"
                      >
                        <option value="hero">Hero</option>
                        <option value="enemy">Enemy</option>
                        <option value="boss">Boss</option>
                        <option value="prop">Prop</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (config.pixelSprites ?? []).filter((x) => x.id !== sp.id);
                          onChange({ ...config, pixelSprites: next });
                        }}
                        className="p-1.5 rounded-sm border border-[#F43F5E]/40 text-[#FDA4AF] hover:bg-[#3B1018] cursor-pointer"
                        title="Hapus Sprite"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <AstraArtPickerField
                      label="Sprite Sheet PNG"
                      value={sp.url}
                      onChange={(url) => patchSprite({ url })}
                      onUploadFile={uploadArtImage}
                    />

                    {sp.url && (
                      <div className="flex items-center justify-between gap-3 p-2 rounded-sm bg-[#0B0909] border border-white/10">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={sp.url}
                            alt={sp.name}
                            className="max-h-16 w-auto object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                          <div className="text-[10px] font-mono text-[#EFE6D5]/70">
                            ID: {sp.id}
                            <br />
                            Grid: {sp.cols}×{sp.rows} ({sp.frameWidth}×{sp.frameHeight}px)
                            {sp.dirAnims && (
                              <>
                                <br />
                                <span className="text-[#86EFAC]">✓ Animasi Arah Kustom Aktif</span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingPixelSpriteId(sp.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-[#FACC15]/75 bg-[#362614] hover:bg-[#4B351B] text-[10px] font-display uppercase text-[#FEF08A] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Studio Arah &amp; Flip
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[10px]">
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">FW (px)</span>
                        <input
                          type="number"
                          min={8}
                          value={sp.frameWidth}
                          onChange={(e) => patchSprite({ frameWidth: Math.max(8, Number(e.target.value) || 32) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">FH (px)</span>
                        <input
                          type="number"
                          min={8}
                          value={sp.frameHeight}
                          onChange={(e) => patchSprite({ frameHeight: Math.max(8, Number(e.target.value) || 32) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Cols</span>
                        <input
                          type="number"
                          min={1}
                          value={sp.cols}
                          onChange={(e) => patchSprite({ cols: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Rows</span>
                        <input
                          type="number"
                          min={1}
                          value={sp.rows}
                          onChange={(e) => patchSprite({ rows: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">FPS</span>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={sp.fps}
                          onChange={(e) => patchSprite({ fps: Math.max(1, Math.min(24, Number(e.target.value) || 6)) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Scale</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0.5}
                          max={3}
                          value={sp.scale ?? 1}
                          onChange={(e) => patchSprite({ scale: Math.max(0.5, Math.min(3, Number(e.target.value) || 1)) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================
          SUB-TAB: CUSTOM EQUIPMENT ITEMS
         ========================================= */}
      {subTab === 'items' && (
        <div className="grimoire-dialog p-4 border-[#A6834B]/55 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-display uppercase tracking-wider text-[#F4D98B]">
                Custom Equipment &amp; Relic Items (Merchant Armory)
              </div>
              <p className="text-[11px] text-[#EFE6D5]/70">
                Buat item equipment kustom lengkap dengan icon pixel/gambar, harga Gold, tier, dan stats MOBA. Item akan otomatis tersedia di Toko Merchant dan Tas!
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const list = [...(config.customEquipment ?? [])];
                const newItem: ChampionEquipmentItem = {
                  id: `eq_custom_${Date.now().toString(36)}`,
                  name: `Relic Kustom #${list.length + 1}`,
                  category: 'attack',
                  tier: 'epic',
                  price: 1100,
                  color: '#C084FC',
                  shortTag: 'CUSTOM',
                  stats: { attackPct: 20, maxHpFlat: 900, critChancePct: 10 },
                };
                onChange({ ...config, customEquipment: [newItem, ...list] });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#F4D98B] bg-[#3B2614] text-xs font-display uppercase text-[#FFFDF7] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Item Kustom
            </button>
          </div>

          {(config.customEquipment ?? []).length === 0 ? (
            <div className="rounded-sm border border-dashed border-[#A6834B]/40 p-6 text-center text-xs text-[#EFE6D5]/60">
              Belum ada Equipment Kustom. Klik &ldquo;Tambah Item Kustom&rdquo; untuk menambahkan item baru dengan icon &amp; stats buatanmu sendiri.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[62vh] overflow-y-auto slim-scroll pr-1">
              {(config.customEquipment ?? []).map((item, idx) => {
                const patchItem = (patch: Partial<ChampionEquipmentItem>) => {
                  const next = [...(config.customEquipment ?? [])];
                  const merged = { ...item, ...patch };
                  if (patch.tier) {
                    merged.color =
                      patch.tier === 'legendary'
                        ? '#FACC15'
                        : patch.tier === 'epic'
                          ? '#C084FC'
                          : patch.tier === 'rare'
                            ? '#60A5FA'
                            : '#D6D3D1';
                  }
                  next[idx] = merged;
                  onChange({ ...config, customEquipment: next });
                };
                const patchStat = (key: keyof ChampionEquipmentItem['stats'], val: number) => {
                  patchItem({
                    stats: {
                      ...item.stats,
                      [key]: val || undefined,
                    },
                  });
                };
                return (
                  <div
                    key={item.id}
                    className="rounded-sm border border-[#3C332B] bg-[#141110] p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => patchItem({ name: e.target.value })}
                        className="flex-1 rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-xs font-display text-[#FFFDF7]"
                        placeholder="Nama Equipment"
                      />
                      <select
                        value={item.category}
                        onChange={(e) =>
                          patchItem({ category: e.target.value as ChampionEquipmentCategory })
                        }
                        className="rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[11px] text-[#F4D98B]"
                      >
                        <option value="attack">Attack</option>
                        <option value="magic">Magic</option>
                        <option value="defense">Defense</option>
                      </select>
                      <select
                        value={item.tier}
                        onChange={(e) =>
                          patchItem({ tier: e.target.value as ChampionEquipmentTier })
                        }
                        className="rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[11px] text-[#C084FC]"
                      >
                        <option value="common">Common</option>
                        <option value="rare">Rare</option>
                        <option value="epic">Epic</option>
                        <option value="legendary">Legendary</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (config.customEquipment ?? []).filter(
                            (x) => x.id !== item.id
                          );
                          onChange({ ...config, customEquipment: next });
                        }}
                        className="p-1.5 rounded-sm border border-[#F43F5E]/40 text-[#FDA4AF] hover:bg-[#3B1018] cursor-pointer"
                        title="Hapus Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Harga (Gold)</span>
                        <input
                          type="number"
                          min={50}
                          step={10}
                          value={item.price}
                          onChange={(e) =>
                            patchItem({ price: Math.max(50, Number(e.target.value) || 200) })
                          }
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[#FDE047] font-mono"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Short Tag</span>
                        <input
                          type="text"
                          value={item.shortTag}
                          onChange={(e) => patchItem({ shortTag: e.target.value.slice(0, 10) })}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-2 py-1 text-[#FFFDF7]"
                        />
                      </label>
                    </div>

                    <AstraArtPickerField
                      label="Icon Item Kustom (Opsional, PNG/Pixel)"
                      value={item.iconUrl ?? ''}
                      onChange={(url) => patchItem({ iconUrl: url || undefined })}
                      onUploadFile={uploadArtImage}
                    />

                    <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">ATK %</span>
                        <input
                          type="number"
                          value={item.stats.attackPct ?? 0}
                          onChange={(e) => patchStat('attackPct', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">MAG %</span>
                        <input
                          type="number"
                          value={item.stats.magicPct ?? 0}
                          onChange={(e) => patchStat('magicPct', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">DEF %</span>
                        <input
                          type="number"
                          value={item.stats.defensePct ?? 0}
                          onChange={(e) => patchStat('defensePct', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">+HP</span>
                        <input
                          type="number"
                          step={100}
                          value={item.stats.maxHpFlat ?? 0}
                          onChange={(e) => patchStat('maxHpFlat', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">+ARM</span>
                        <input
                          type="number"
                          value={item.stats.armorFlat ?? 0}
                          onChange={(e) => patchStat('armorFlat', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">Crit %</span>
                        <input
                          type="number"
                          value={item.stats.critChancePct ?? 0}
                          onChange={(e) => patchStat('critChancePct', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">LS %</span>
                        <input
                          type="number"
                          value={item.stats.lifestealPct ?? 0}
                          onChange={(e) => patchStat('lifestealPct', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[#C9A66B]">+EN</span>
                        <input
                          type="number"
                          min={0}
                          max={3}
                          value={item.stats.bonusEnergy ?? 0}
                          onChange={(e) => patchStat('bonusEnergy', Number(e.target.value) || 0)}
                          className="w-full rounded-sm bg-[#0E0C0C] border border-[#3C332B] px-1.5 py-1 text-[#FFFDF7]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: CUSTOM 2.5D BATTLE ARENAS */}
      {subTab === 'arenas' && (() => {
        const customArenas = config.battleArenas ?? [];
        const allArenas = [...customArenas, ...DEFAULT_BATTLE_ARENAS];
        const activeArena =
          allArenas.find((a) => a.id === selectedArenaId) ?? allArenas[0];
        const customIdx = customArenas.findIndex((a) => a.id === activeArena?.id);
        const isCustom = customIdx >= 0;

        const updateArena = (patch: Partial<BattleArenaConfig>) => {
          if (!activeArena) return;
          if (isCustom) {
            const next = [...customArenas];
            next[customIdx] = { ...next[customIdx], ...patch };
            onChange({ ...config, battleArenas: next });
          } else {
            // Auto-clone preset into custom arena on first edit
            const cloned: BattleArenaConfig = {
              ...structuredClone(activeArena),
              ...patch,
              id: `arena_custom_${Date.now().toString(36)}`,
              name: `${activeArena.name.replace(' (Default)', '')} (Custom)`,
            };
            onChange({ ...config, battleArenas: [cloned, ...customArenas] });
            setSelectedArenaId(cloned.id);
          }
        };

        const createNewArena = (fromPreset?: BattleArenaConfig) => {
          const base = fromPreset ?? DEFAULT_BATTLE_ARENAS[0];
          const created: BattleArenaConfig = {
            ...structuredClone(base),
            id: `arena_custom_${Date.now().toString(36)}`,
            name: fromPreset
              ? `${fromPreset.name.replace(' (Default)', '')} Copy`
              : `Custom Arena 2.5D #${customArenas.length + 1}`,
          };
          onChange({ ...config, battleArenas: [created, ...customArenas] });
          setSelectedArenaId(created.id);
        };

        const deleteArena = (id: string) => {
          const next = customArenas.filter((a) => a.id !== id);
          const nextDefault =
            config.defaultBattleArenaId === id ? '' : config.defaultBattleArenaId;
          onChange({
            ...config,
            battleArenas: next,
            defaultBattleArenaId: nextDefault,
          });
          setSelectedArenaId(next[0]?.id ?? DEFAULT_BATTLE_ARENAS[0].id);
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Sidebar: Arena List */}
            <div className="lg:col-span-4 grimoire-dialog p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-display text-xs uppercase tracking-wider text-[#F4D98B]">
                    Daftar Arena 2.5D
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Kustomisasi latar langit, lantai 3D miring, pola rune &amp; partikel.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => createNewArena()}
                  className="wax-seal-btn px-2.5 py-1.5 rounded-sm text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F4D98B]" />
                  Arena Baru
                </button>
              </div>

              <label className="block space-y-1 text-xs pt-1 border-t border-white/10">
                <span className="text-[10px] text-[#C9A66B] font-display uppercase">
                  Arena Default Global
                </span>
                <select
                  value={config.defaultBattleArenaId ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      defaultBattleArenaId: e.target.value || '',
                    })
                  }
                  className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                >
                  <option value="">Otomatis (Cocokkan Bioma Faksi)</option>
                  {allArenas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {customArenas.some((c) => c.id === a.id) ? '★ ' : ''}
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5 max-h-[460px] overflow-y-auto slim-scroll pr-1">
                {customArenas.length > 0 && (
                  <div className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B] pt-1">
                    Arena Kustom ({customArenas.length})
                  </div>
                )}
                {customArenas.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedArenaId(a.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-sm border transition cursor-pointer flex items-center justify-between gap-2 ${
                      activeArena?.id === a.id
                        ? 'border-[#F4D98B] bg-[#261C15] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#141111] text-zinc-300 hover:border-[#C9A66B]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 rounded-sm border border-white/25 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${a.skyBottomColor}, ${a.horizonGlowColor})`,
                        }}
                      />
                      <span className="text-xs font-semibold truncate">{a.name}</span>
                    </div>
                    {config.defaultBattleArenaId === a.id && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm bg-[#332614] text-[#F4D98B] shrink-0">
                        DEFAULT
                      </span>
                    )}
                  </button>
                ))}

                <div className="text-[10px] font-display uppercase tracking-wider text-zinc-400 pt-2">
                  Preset Bawaan ({DEFAULT_BATTLE_ARENAS.length})
                </div>
                {DEFAULT_BATTLE_ARENAS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedArenaId(a.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-sm border transition cursor-pointer flex items-center justify-between gap-2 ${
                      activeArena?.id === a.id
                        ? 'border-[#F4D98B] bg-[#261C15] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#141111] text-zinc-300 hover:border-[#C9A66B]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 rounded-sm border border-white/25 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${a.skyBottomColor}, ${a.horizonGlowColor})`,
                        }}
                      />
                      <span className="text-xs truncate">{a.name}</span>
                    </div>
                    <span className="text-[9px] font-mono text-zinc-500 shrink-0">PRESET</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Right Editor + Live 2.5D Preview */}
            {activeArena && (
              <div className="lg:col-span-8 grimoire-dialog p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <div className="font-gothic text-lg text-[#FFFDF7]">
                      {activeArena.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {isCustom
                        ? 'Arena Kustom · perubahan langsung terlihat di Live Preview 2.5D di bawah.'
                        : 'Preset Bawaan · mengedit slider/warna di bawah akan otomatis meng-clone menjadi Arena Kustom baru.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => createNewArena(activeArena)}
                      className="px-2.5 py-1.5 rounded-sm border border-[#3C332B] bg-[#181414] hover:border-[#C9A66B] text-[11px] text-[#EFE6D5] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#C9A66B]" />
                      Duplikat
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => deleteArena(activeArena.id)}
                        className="px-2.5 py-1.5 rounded-sm border border-[#7E2422] bg-[#291314] hover:bg-[#3B181A] text-[11px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {/* Live 2.5D Arena Preview (Interactive Parallax + Real Pixel Sprites + Test Melee Dash) */}
                {(() => {
                  const allSprites = config.pixelSprites ?? [];
                  const heroCandidates = allSprites.filter((s) => s.kind === 'hero' || s.battleUrl);
                  const enemyCandidates = allSprites.filter(
                    (s) => s.kind === 'enemy' || s.kind === 'boss' || s.battleUrl
                  );
                  const sampleHero =
                    allSprites.find((s) => s.id === previewHeroSpriteId) ??
                    heroCandidates[0] ??
                    allSprites[0];
                  const sampleEnemy =
                    allSprites.find((s) => s.id === previewEnemySpriteId) ??
                    enemyCandidates[0] ??
                    allSprites[1] ??
                    allSprites[0];
                  const charTilt = activeArena.characterTiltDeg ?? 0;
                  const charScale = activeArena.characterScale ?? 1;
                  const charOffsetY = activeArena.characterOffsetY ?? 0;
                  const backRowOffsetY = activeArena.backRowOffsetY ?? -14;
                  const backRowScale = activeArena.backRowScale ?? 0.9;
                  const centerGapPx = activeArena.centerGapPx ?? 20;

                  const heroBackCount = previewPartySize === 1 ? 0 : previewPartySize === 2 ? 1 : previewPartySize === 4 ? 2 : 3;
                  const heroFrontCount = previewPartySize === 1 ? 1 : previewPartySize === 2 ? 1 : previewPartySize === 4 ? 2 : 3;
                  const enemyFrontCount = heroFrontCount;
                  const enemyBackCount = heroBackCount;
                  const previewUnitPx = previewPartySize >= 6 ? 84 : previewPartySize >= 4 ? 94 : 108;
                  const isPreviewOts = activeArena.cameraMode === 'boss_ots';
                  const previewOtsBossScale = activeArena.bossOtsBossScale ?? 1.6;
                  const previewOtsHeroScale = activeArena.bossOtsHeroScale ?? 1.24;
                  const heroHasBackIdle = Boolean(
                    sampleHero &&
                      ((sampleHero.dirAnims?.idle_up?.frames?.length ?? 0) > 0 ||
                        (sampleHero.dirAnims?.up?.frames?.length ?? 0) > 0)
                  );
                  const previewHeroOtsAnim = heroHasBackIdle
                    ? (sampleHero?.dirAnims?.idle_up?.frames?.length ?? 0) > 0
                      ? 'idle_up'
                      : 'up'
                    : 'battle_idle';

                  const runPreviewBossCinematic = () => {
                    updateArena({ cameraMode: 'boss_ots' });
                    setPreviewBossCamPhase('enter');
                    setPreviewBossIntroOpen(true);
                  };

                  const previewRigTransform =
                    previewBossCamPhase === 'enter' || previewBossCamPhase === 'focus'
                      ? 'scale(1.28) translate3d(3%, 4%, 0)'
                      : `translateY(${Math.round(charOffsetY * 0.5)}px) scale(1)`;

                  const runPreviewMeleeTest = () => {
                    if (previewDashPhase !== 'idle') return;
                    setPreviewDashPhase('dash_in');
                    setPreviewTriggerSeq((v) => v + 1);
                    window.setTimeout(() => {
                      setPreviewDashPhase('strike');
                      setPreviewTriggerSeq((v) => v + 1);
                    }, 260);
                    window.setTimeout(() => {
                      setPreviewEnemyHit(true);
                      setPreviewTriggerSeq((v) => v + 1);
                    }, 380);
                    window.setTimeout(() => {
                      setPreviewEnemyHit(false);
                      setPreviewDashPhase('dash_back');
                      setPreviewTriggerSeq((v) => v + 1);
                    }, 760);
                    window.setTimeout(() => {
                      setPreviewDashPhase('idle');
                    }, 1020);
                  };

                  return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1.5">
                            <span className="text-[#C9A66B]">Sample Hero:</span>
                            <select
                              value={sampleHero?.id ?? ''}
                              onChange={(e) => setPreviewHeroSpriteId(e.target.value)}
                              className="rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-[11px] text-[#FFFDF7]"
                            >
                              {allSprites.length === 0 && <option value="">(Belum ada sprite)</option>}
                              {allSprites.map((sp) => (
                                <option key={sp.id} value={sp.id}>
                                  {sp.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex items-center gap-1.5">
                            <span className="text-[#FCA5A5]">Sample Musuh:</span>
                            <select
                              value={sampleEnemy?.id ?? ''}
                              onChange={(e) => setPreviewEnemySpriteId(e.target.value)}
                              className="rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1 text-[11px] text-[#FFFDF7]"
                            >
                              {allSprites.length === 0 && <option value="">(Belum ada sprite)</option>}
                              {allSprites.map((sp) => (
                                <option key={sp.id} value={sp.id}>
                                  {sp.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="flex items-center gap-1 rounded-sm border border-[#3C332B] bg-[#100E0E] p-0.5">
                            {([1, 2, 4, 6] as const).map((cnt) => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setPreviewPartySize(cnt)}
                                className={`px-1.5 py-0.5 rounded-sm text-[10px] font-mono cursor-pointer transition ${
                                  previewPartySize === cnt
                                    ? 'bg-[#362614] text-[#F4D98B] border border-[#C9A66B]/60'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {cnt}v{cnt}
                                {cnt === 6 ? ' Maks' : ''}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="flex items-center gap-0.5 rounded-sm border border-[#3C332B] bg-[#100E0E] p-0.5">
                            <button
                              type="button"
                              onClick={() => updateArena({ cameraMode: 'side_25d' })}
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-display uppercase cursor-pointer transition ${
                                !isPreviewOts
                                  ? 'bg-[#362614] text-[#F4D98B] border border-[#C9A66B]/60'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              Side 2.5D
                            </button>
                            <button
                              type="button"
                              onClick={() => updateArena({ cameraMode: 'boss_ots' })}
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-display uppercase cursor-pointer transition ${
                                isPreviewOts
                                  ? 'bg-[#551414] text-[#FECDD3] border border-[#F43F5E]/70'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              Boss OTS (Belakang)
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={runPreviewBossCinematic}
                            disabled={previewBossIntroOpen}
                            className="px-2.5 py-1 rounded-sm border border-[#F43F5E]/80 bg-[#3B1016] hover:bg-[#52151E] text-[10px] font-display uppercase tracking-wider text-[#FECDD3] cursor-pointer disabled:opacity-50"
                          >
                            ▶ Cinematic Boss Intro
                          </button>
                          <button
                            type="button"
                            onClick={runPreviewMeleeTest}
                            disabled={previewDashPhase !== 'idle'}
                            className="px-2.5 py-1 rounded-sm border border-[#F4D98B]/70 bg-[#2C2012] hover:bg-[#3D2C18] text-[10px] font-display uppercase tracking-wider text-[#FEF08A] cursor-pointer disabled:opacity-50"
                          >
                            ▶ Test Melee Dash &amp; Hit
                          </button>
                        </div>
                      </div>

                      <div
                        onPointerMove={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
                          const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
                          setPreviewParallax({ x: nx, y: ny });
                        }}
                        onPointerLeave={() => setPreviewParallax({ x: 0, y: 0 })}
                        className="relative h-[280px] sm:h-[330px] w-full rounded-sm border border-[#C9A66B]/45 overflow-visible bg-[#0A0808] shadow-inner cursor-crosshair"
                      >
                        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-sm">
                          <BattleArena25DStage
                            arena={activeArena}
                            previewMode={true}
                            parallaxInput={previewParallax}
                          />
                        </div>
                        {previewBossIntroOpen && (
                          <BossCinematicIntroOverlay
                            bossName={sampleEnemy?.name ?? 'Colossal Realm Boss'}
                            bossTitle="Lord of the Abyssal Sanctum"
                            bossMaxHp={185000}
                            style={activeArena.bossCutsceneStyle ?? 'dark_souls'}
                            stageLabel="REALM BOSS ENCOUNTER"
                            contained={true}
                            onPhaseChange={(ph) => setPreviewBossCamPhase(ph)}
                            onPullbackStart={() => setPreviewBossCamPhase('pullback')}
                            onComplete={() => {
                              setPreviewBossCamPhase('settled');
                              setPreviewBossIntroOpen(false);
                            }}
                          />
                        )}
                        {isPreviewOts ? (
                          /* LIVE PREVIEW: OVER-THE-SHOULDER BOSS CAMERA */
                          <div
                            className="relative z-10 h-full w-full overflow-hidden rounded-sm transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                            style={{
                              transform: previewRigTransform,
                            }}
                          >
                            {/* Colossal Boss Center-Far */}
                            <div
                              className="absolute top-[10%] left-1/2 -translate-x-1/2 flex flex-col items-center origin-bottom z-10"
                              style={{
                                transform: `translateX(-45%) scale(${(previewOtsBossScale * 0.92).toFixed(2)})`,
                              }}
                            >
                              <div className="mb-1 px-2.5 py-0.5 rounded-[2px] border border-[#F43F5E]/80 bg-[#1B090C]/90 text-[9px] font-condensed font-extrabold uppercase tracking-widest text-[#FECDD3] -skew-x-6 shadow-[2px_2px_0_#000]">
                                {sampleEnemy?.name ?? 'REALM BOSS'}
                              </div>
                              {sampleEnemy ? (
                                <div style={{ width: 120, height: 120 }}>
                                  <BattlePixelUnitCanvas
                                    sprite={sampleEnemy}
                                    animKey={previewEnemyHit ? 'battle_hit' : 'battle_idle'}
                                    triggerKey={previewTriggerSeq}
                                    facingLeft={true}
                                  />
                                </div>
                              ) : (
                                <div className="w-24 h-28 rounded-sm border-2 border-[#F43F5E] bg-[#3B0D14]/75 flex items-center justify-center text-xs font-display text-[#FECDD3]">
                                  BOSS
                                </div>
                              )}
                            </div>

                            {/* Foreground Bottom-Left Heroes (Behind-Player View) */}
                            <div
                              className="absolute left-3 sm:left-8 bottom-2 z-20 flex items-end gap-1 sm:gap-2 origin-bottom-left"
                              style={{
                                transform: `scale(${(previewOtsHeroScale * 0.85).toFixed(2)})`,
                              }}
                            >
                              {Array.from({ length: previewPartySize }).map((_, idx) => (
                                <div
                                  key={`ots_prev_h_${idx}`}
                                  style={{
                                    transform: `translateY(${idx % 2 === 0 ? 0 : -10}px)`,
                                    zIndex: 20 + idx,
                                  }}
                                >
                                  {sampleHero ? (
                                    <div style={{ width: previewUnitPx, height: previewUnitPx }}>
                                      <BattlePixelUnitCanvas
                                        sprite={sampleHero}
                                        animKey={
                                          idx === 0 && previewDashPhase === 'strike'
                                            ? 'battle_attack'
                                            : previewHeroOtsAnim
                                        }
                                        triggerKey={previewTriggerSeq}
                                      />
                                    </div>
                                  ) : (
                                    <div className="w-10 h-14 rounded-sm border border-[#F4D98B] bg-[#2D1C12]/80 flex items-center justify-center text-[9px] font-mono text-[#F4D98B]">
                                      P{idx + 1}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                        /* Classic JRPG Staggered Vertical Diagonal Formation (1v1 up to 6v6!) */
                        <div
                          className="relative z-10 h-full w-full flex flex-nowrap items-end justify-center gap-4 sm:gap-8 px-4 sm:px-8 pb-4 overflow-visible"
                          style={{
                            perspective: '700px',
                            transform: `translateY(${Math.round(charOffsetY * 0.65)}px)`,
                          }}
                        >
                          {/* Ally Back (JRPG Diagonal Column /) */}
                          {heroBackCount > 0 && (
                            <div
                              className="flex flex-col items-center justify-end -space-y-8 sm:-space-y-9 origin-bottom shrink-0"
                              style={{
                                transform: `translateY(${backRowOffsetY}px) scale(${backRowScale})`,
                              }}
                            >
                              {Array.from({ length: heroBackCount }).map((_, i) => {
                                const mid = (heroBackCount - 1) / 2;
                                const sx = Math.round((mid - i) * 18);
                                const ds = 1 + (i - mid) * 0.06;
                                return (
                                  <div
                                    key={`hb_${i}`}
                                    className="flex flex-col items-center origin-bottom shrink-0"
                                    style={{
                                      transform: `translateX(${sx}px) scale(${(charScale * ds).toFixed(3)}) rotateX(${charTilt}deg)`,
                                      zIndex: 10 + i,
                                    }}
                                  >
                                    {sampleHero ? (
                                      <div style={{ width: previewUnitPx, height: previewUnitPx }}>
                                        <BattlePixelUnitCanvas sprite={sampleHero} animKey="battle_idle" />
                                      </div>
                                    ) : (
                                      <div className="w-8 h-11 rounded-sm border border-[#60A5FA]/70 bg-[#1E3A8A]/45 flex items-center justify-center text-[8px] font-mono text-[#BFDBFE]">
                                        B{i + 1}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Ally Front (JRPG Diagonal Column / — middle/top unit runs & strikes!) */}
                          <div className="flex flex-col items-center justify-end -space-y-8 sm:-space-y-9 origin-bottom z-20 shrink-0">
                            {Array.from({ length: heroFrontCount }).map((_, i) => {
                              const mid = (heroFrontCount - 1) / 2;
                              const sx = Math.round((mid - i) * 18);
                              const ds = 1 + (i - mid) * 0.06;
                              const isRunner = i === Math.floor(heroFrontCount / 2);
                              const dashOffset =
                                isRunner && (previewDashPhase === 'dash_in' || previewDashPhase === 'strike')
                                  ? Math.min(200, 96 + Math.round(centerGapPx * 0.85))
                                  : 0;
                              return (
                                <div
                                  key={`hf_${i}`}
                                  className="flex flex-col items-center transition-transform duration-[260ms] ease-out origin-bottom shrink-0"
                                  style={{
                                    transform: `translate3d(${sx + dashOffset}px, 4px, 0) scale(${(charScale * ds).toFixed(3)}) rotateX(${charTilt}deg)`,
                                    zIndex: isRunner && previewDashPhase !== 'idle' ? 40 : 10 + i,
                                  }}
                                >
                                  {sampleHero ? (
                                    <div style={{ width: previewUnitPx, height: previewUnitPx }}>
                                      <BattlePixelUnitCanvas
                                        sprite={sampleHero}
                                        animKey={
                                          isRunner
                                            ? previewDashPhase === 'dash_in' || previewDashPhase === 'dash_back'
                                              ? 'battle_run'
                                              : previewDashPhase === 'strike'
                                                ? 'battle_attack'
                                                : 'battle_idle'
                                            : 'battle_idle'
                                        }
                                        facingLeft={isRunner && previewDashPhase === 'dash_back'}
                                        triggerKey={isRunner ? previewTriggerSeq : 0}
                                      />
                                    </div>
                                  ) : (
                                    <div className="w-9 h-12 rounded-sm border border-[#F4D98B]/80 bg-[#78350F]/45 flex items-center justify-center text-[8px] font-mono text-[#FEF08A]">
                                      H{i + 1}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Center Gap */}
                          <div
                            className="shrink-0"
                            style={{ width: `${Math.max(16, Math.round(centerGapPx * 0.85))}px` }}
                          />

                          {/* Enemy Front (Mirrored JRPG Diagonal Column \ — hit shake on INNER div!) */}
                          <div className="flex flex-col items-center justify-end -space-y-8 sm:-space-y-9 origin-bottom shrink-0">
                            {Array.from({ length: enemyFrontCount }).map((_, i) => {
                              const mid = (enemyFrontCount - 1) / 2;
                              const sx = Math.round((i - mid) * 18);
                              const ds = 1 + (i - mid) * 0.06;
                              const isHitTarget = i === Math.floor(enemyFrontCount / 2) && previewEnemyHit;
                              return (
                                <div
                                  key={`ef_${i}`}
                                  className="flex flex-col items-center origin-bottom shrink-0"
                                  style={{
                                    transform: `translate3d(${sx}px, 4px, 0) scale(${(charScale * ds).toFixed(3)}) rotateX(${charTilt}deg)`,
                                    zIndex: 10 + i,
                                  }}
                                >
                                  <div className={isHitTarget ? 'animate-champ-hit-shake' : ''}>
                                    {sampleEnemy ? (
                                      <div style={{ width: previewUnitPx, height: previewUnitPx }}>
                                        <BattlePixelUnitCanvas
                                          sprite={sampleEnemy}
                                          animKey={isHitTarget ? 'battle_hit' : 'battle_idle'}
                                          facingLeft={true}
                                          triggerKey={i === Math.floor(enemyFrontCount / 2) ? previewTriggerSeq : 0}
                                        />
                                      </div>
                                    ) : (
                                      <div className="w-9 h-12 rounded-sm border border-[#F43F5E]/80 bg-[#881337]/45 flex items-center justify-center text-[8px] font-mono text-[#FECDD3]">
                                        E{i + 1}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Enemy Back / Boss (Mirrored JRPG Diagonal Column \) */}
                          {enemyBackCount > 0 && (
                            <div
                              className="flex flex-col items-center justify-end -space-y-8 sm:-space-y-9 origin-bottom shrink-0"
                              style={{
                                transform: `translateY(${backRowOffsetY}px) scale(${backRowScale})`,
                              }}
                            >
                              {Array.from({ length: enemyBackCount }).map((_, i) => {
                                const mid = (enemyBackCount - 1) / 2;
                                const sx = Math.round((i - mid) * 18);
                                const ds = 1 + (i - mid) * 0.06;
                                return (
                                  <div
                                    key={`eb_${i}`}
                                    className="flex flex-col items-center origin-bottom shrink-0"
                                    style={{
                                      transform: `translateX(${sx}px) scale(${(charScale * ds).toFixed(3)}) rotateX(${charTilt}deg)`,
                                      zIndex: 10 + i,
                                    }}
                                  >
                                    {sampleEnemy ? (
                                      <div style={{ width: previewUnitPx, height: previewUnitPx }}>
                                        <BattlePixelUnitCanvas
                                          sprite={sampleEnemy}
                                          animKey="battle_idle"
                                          facingLeft={true}
                                        />
                                      </div>
                                    ) : (
                                      <div className="w-8 h-11 rounded-sm border border-[#C084FC]/70 bg-[#581C87]/45 flex items-center justify-center text-[8px] font-mono text-[#E9D5FF]">
                                        B{i + 1}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        )}
                        <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-sm bg-black/75 border border-[#C9A66B]/40 text-[9px] font-mono text-[#F4D98B]">
                          {isPreviewOts
                            ? `BOSS OTS (${previewPartySize} Hero) · Boss ${previewOtsBossScale.toFixed(2)}× · Hero ${previewOtsHeroScale.toFixed(2)}×`
                            : `LIVE 2.5D (${previewPartySize}v${previewPartySize}) · Skala ${charScale.toFixed(2)}× · Y ${charOffsetY}px · Tilt ${charTilt}°`}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Boss OTS Camera & Cinematic Intro Controls */}
                <div className="rounded-sm border border-[#F43F5E]/40 bg-[#1B0E11]/85 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-display uppercase tracking-widest text-[#FECDD3]">
                      Kamera Boss OTS (Belakang Player) &amp; Transisi Cinematic
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#EFE6D5]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeArena.bossOtsAuto ?? true}
                          onChange={(e) => updateArena({ bossOtsAuto: e.target.checked })}
                          className="accent-[#F43F5E]"
                        />
                        <span>Auto OTS di Boss Battle</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeArena.bossOtsCameraPullback ?? true}
                          onChange={(e) => updateArena({ bossOtsCameraPullback: e.target.checked })}
                          className="accent-[#F43F5E]"
                        />
                        <span>Animasi Letterbox &amp; Kamera Mundur</span>
                      </label>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="text-[#C9A66B] font-display uppercase mr-1">Gaya Cutscene Boss:</span>
                    {(
                      [
                        ['dark_souls', 'Dark Souls (Fog Gate & HP Bar)'],
                        ['octopath', 'Octopath HD-2D (Spotlight & Plaque)'],
                        ['metaphor', 'Metaphor (Crimson Slash)'],
                      ] as const
                    ).map(([styleId, label]) => {
                      const active = (activeArena.bossCutsceneStyle ?? 'dark_souls') === styleId;
                      return (
                        <button
                          key={styleId}
                          type="button"
                          onClick={() => updateArena({ bossCutsceneStyle: styleId })}
                          className={`px-2 py-1 rounded-sm border font-display uppercase tracking-wider text-[10px] cursor-pointer transition ${
                            active
                              ? 'border-[#F4D98B] bg-[#551414] text-[#FFFDF7]'
                              : 'border-[#3C332B] bg-[#120E0E] text-[#D9D2C5]/75 hover:border-[#C9A66B]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] font-mono text-[#FECDD3]">
                        <span>Skala Boss (OTS)</span>
                        <span>{(activeArena.bossOtsBossScale ?? 1.6).toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={1.15}
                        max={2.2}
                        step={0.05}
                        value={activeArena.bossOtsBossScale ?? 1.6}
                        onChange={(e) =>
                          updateArena({ bossOtsBossScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#F43F5E]"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] font-mono text-[#F4D98B]">
                        <span>Skala Hero Depan (OTS)</span>
                        <span>{(activeArena.bossOtsHeroScale ?? 1.24).toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={0.9}
                        max={1.7}
                        step={0.04}
                        value={activeArena.bossOtsHeroScale ?? 1.24}
                        onChange={(e) =>
                          updateArena({ bossOtsHeroScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#F4D98B]"
                      />
                    </label>
                  </div>
                </div>

                {/* Controls Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[10px] text-[#C9A66B] font-display uppercase">Nama Arena</span>
                    <input
                      type="text"
                      value={activeArena.name}
                      onChange={(e) => updateArena({ name: e.target.value })}
                      className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] text-[#C9A66B] font-display uppercase">Pola Lantai 3D</span>
                      <select
                        value={activeArena.floorPattern ?? 'runic_circle'}
                        onChange={(e) =>
                          updateArena({
                            floorPattern: e.target.value as BattleArenaFloorPattern,
                          })
                        }
                        className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                      >
                        <option value="runic_circle">Runic Circle + Stone</option>
                        <option value="stone_grid">Stone Tile Grid</option>
                        <option value="hex_tiles">Astral Hex Lattice</option>
                        <option value="clean">Clean / Smooth</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[10px] text-[#C9A66B] font-display uppercase">Atmosfer Partikel</span>
                      <select
                        value={activeArena.atmosphere}
                        onChange={(e) =>
                          updateArena({
                            atmosphere: e.target.value as BattleArenaAtmosphere,
                          })
                        }
                        className="w-full rounded-sm bg-[#100E0E] border border-[#3C332B] px-2 py-1.5 text-xs text-[#FFFDF7]"
                      >
                        <option value="embers">Embers (Bara Api)</option>
                        <option value="snow">Snow (Salju)</option>
                        <option value="void_motes">Void Motes (Kosmik)</option>
                        <option value="mist">Mist (Kabut Abyss)</option>
                        <option value="petals">Petals (Kelopak)</option>
                        <option value="none">Tanpa Partikel</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* Image Uploads: Sky Backdrop, Midground Parallax & 3D Floor Texture */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <AstraArtPickerField
                    label="Langit / Backdrop Jauh (Opsional)"
                    value={activeArena.backdropUrl ?? ''}
                    onChange={(url) => updateArena({ backdropUrl: url })}
                    onUploadFile={uploadArtImage}
                  />
                  <AstraArtPickerField
                    label="Midground Parallax (Pilar/Reruntuhan PNG)"
                    value={activeArena.midgroundUrl ?? ''}
                    onChange={(url) => updateArena({ midgroundUrl: url })}
                    onUploadFile={uploadArtImage}
                  />
                  <AstraArtPickerField
                    label="Tekstur Lantai 3D Berulang (PNG/JPG)"
                    value={activeArena.floorTextureUrl ?? ''}
                    onChange={(url) => updateArena({ floorTextureUrl: url })}
                    onUploadFile={uploadArtImage}
                  />
                </div>

                {/* 2.5D Perspective, Parallax & Character Tilt Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-sm border border-white/10 bg-[#131011] p-3">
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Tinggi Horizon</span>
                      <span className="font-mono text-[#FFFDF7]">{activeArena.horizonPct ?? 46}%</span>
                    </div>
                    <input
                      type="range"
                      min={28}
                      max={70}
                      value={activeArena.horizonPct ?? 46}
                      onChange={(e) => updateArena({ horizonPct: Number(e.target.value) })}
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Kemiringan Lantai</span>
                      <span className="font-mono text-[#FFFDF7]">{activeArena.floorTiltDeg ?? 58}°</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={74}
                      value={activeArena.floorTiltDeg ?? 58}
                      onChange={(e) => updateArena({ floorTiltDeg: Number(e.target.value) })}
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Kekuatan Parallax</span>
                      <span className="font-mono text-[#FFFDF7]">{activeArena.parallaxStrength ?? 35}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activeArena.parallaxStrength ?? 35}
                      onChange={(e) => updateArena({ parallaxStrength: Number(e.target.value) })}
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Kemiringan Karakter</span>
                      <span className="font-mono text-[#FFFDF7]">{activeArena.characterTiltDeg ?? 0}°</span>
                    </div>
                    <input
                      type="range"
                      min={-18}
                      max={18}
                      value={activeArena.characterTiltDeg ?? 0}
                      onChange={(e) => updateArena({ characterTiltDeg: Number(e.target.value) })}
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#C9A66B]">
                      <span>Vignette Gelap</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {Math.round((activeArena.vignetteOpacity ?? 0.65) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={95}
                      value={Math.round((activeArena.vignetteOpacity ?? 0.65) * 100)}
                      onChange={(e) =>
                        updateArena({ vignetteOpacity: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#C9A66B]"
                    />
                  </label>
                </div>

                {/* Character Size & Formation Placement Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-sm border border-[#C9A66B]/25 bg-[#151112] p-3">
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#F4D98B]">
                      <span>Ukuran Karakter</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {(activeArena.characterScale ?? 1).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={240}
                      value={Math.round((activeArena.characterScale ?? 1) * 100)}
                      onChange={(e) =>
                        updateArena({ characterScale: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#F4D98B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#F4D98B]">
                      <span>Posisi Y Formasi</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activeArena.characterOffsetY ?? 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      value={activeArena.characterOffsetY ?? 0}
                      onChange={(e) =>
                        updateArena({ characterOffsetY: Number(e.target.value) })
                      }
                      className="w-full accent-[#F4D98B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#F4D98B]">
                      <span>Tinggi Baris Belakang</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activeArena.backRowOffsetY ?? -14}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={15}
                      value={activeArena.backRowOffsetY ?? -14}
                      onChange={(e) =>
                        updateArena({ backRowOffsetY: Number(e.target.value) })
                      }
                      className="w-full accent-[#F4D98B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#F4D98B]">
                      <span>Skala Baris Belakang</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {Math.round((activeArena.backRowScale ?? 0.9) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={105}
                      value={Math.round((activeArena.backRowScale ?? 0.9) * 100)}
                      onChange={(e) =>
                        updateArena({ backRowScale: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#F4D98B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <div className="flex justify-between text-[10px] text-[#F4D98B]">
                      <span>Jarak Tengah Arena</span>
                      <span className="font-mono text-[#FFFDF7]">
                        {activeArena.centerGapPx ?? 20}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={120}
                      value={activeArena.centerGapPx ?? 20}
                      onChange={(e) =>
                        updateArena({ centerGapPx: Number(e.target.value) })
                      }
                      className="w-full accent-[#F4D98B]"
                    />
                  </label>
                </div>

                {/* Color Palette */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  {(
                    [
                      ['skyTopColor', 'Langit Atas'],
                      ['skyBottomColor', 'Langit Bawah'],
                      ['horizonGlowColor', 'Cahaya Horizon'],
                      ['floorPrimaryColor', 'Warna Lantai'],
                      ['floorGridColor', 'Garis / Rune'],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex flex-col gap-1 rounded-sm border border-[#3C332B] bg-[#120F0F] p-2"
                    >
                      <span className="text-[10px] text-[#C9A66B]">{label}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={activeArena[field]}
                          onChange={(e) => updateArena({ [field]: e.target.value })}
                          className="w-7 h-6 rounded-sm bg-transparent border border-white/20 cursor-pointer"
                        />
                        <span className="font-mono text-[10px] text-zinc-300">
                          {activeArena[field]}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Pixel Sprite Studio Modal (VFX-Studio-Style Dynamic Frame & Flip X Editor) */}
      {editingPixelSpriteId && (() => {
        const spIdx = (config.pixelSprites ?? []).findIndex((x) => x.id === editingPixelSpriteId);
        const target = spIdx >= 0 ? (config.pixelSprites ?? [])[spIdx] : undefined;
        if (!target) return null;
        return (
          <PixelSpriteStudioEditor
            sprite={target}
            uploadArtImage={uploadArtImage}
            onChange={(nextSp) => {
              const nextList = [...(config.pixelSprites ?? [])];
              nextList[spIdx] = nextSp;
              onChange({ ...config, pixelSprites: nextList });
            }}
            onClose={() => setEditingPixelSpriteId(null)}
          />
        );
      })()}
    </div>
  );
}
