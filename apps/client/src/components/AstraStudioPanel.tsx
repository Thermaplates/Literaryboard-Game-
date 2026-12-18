import { useEffect, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  Download,
  Flame,
  Globe,
  Package,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  ASTRA_ATTRIBUTES,
  validateFormula,
  type AstraAttributeKey,
  type AstraBattleCard,
  type AstraBattleCardCategory,
  type AstraBattleCardTarget,
  type AstraCampaignSummary,
  type AstraClassDef,
  type AstraContentCatalog,
  type AstraCreatureTemplate,
  type AstraDamageType,
  type AstraItem,
  type AstraItemCategory,
  type AstraItemRarity,
  type AstraMagicSchool,
  type AstraOriginDef,
  type AstraRaceDef,
  type AstraRuleset,
  type AstraSkillCategory,
  type AstraSkillDef,
  type AstraSkillRank,
  type AstraSpell,
  type AstraStatusEffectDef,
} from '@aetherboard/shared';

import { AstraArtPickerField } from './AstraArtPickerField';

interface AstraStudioPanelProps {
  catalog: AstraContentCatalog;
  onChange: (next: AstraContentCatalog) => void;
  onSave: (next: AstraContentCatalog) => Promise<void>;
  onReset: () => Promise<void>;
  uploadMapImage: (file: File) => Promise<string | null>;
  uploadArtImage: (file: File) => Promise<string | null>;
  adminHeaders: (json?: boolean) => HeadersInit;
}

type StudioSubTab =
  | 'rulesets'
  | 'battleCards'
  | 'races'
  | 'classes'
  | 'origins'
  | 'skills'
  | 'items'
  | 'spells'
  | 'creatures'
  | 'statuses'
  | 'campaigns';

const SUB_TABS: Array<{ id: StudioSubTab; label: string; icon: typeof Crown }> = [
  { id: 'rulesets', label: 'Rulesets & Formula', icon: BookOpen },
  { id: 'battleCards', label: 'Kartu Battle', icon: Swords },
  { id: 'races', label: 'Ras', icon: Shield },
  { id: 'classes', label: 'Kelas', icon: Swords },
  { id: 'origins', label: 'Origin & Dunia', icon: Globe },
  { id: 'skills', label: 'Skill', icon: Compass },
  { id: 'items', label: 'Item & Gear', icon: Package },
  { id: 'spells', label: 'Sihir', icon: Wand2 },
  { id: 'creatures', label: 'Bestiary', icon: Skull },
  { id: 'statuses', label: 'Status Effect', icon: Flame },
  { id: 'campaigns', label: 'Campaign Aktif', icon: Crown },
];

const BATTLE_CATEGORIES: AstraBattleCardCategory[] = ['attack', 'defend', 'skill', 'spell'];
const BATTLE_TARGETS: AstraBattleCardTarget[] = [
  'single_enemy',
  'all_enemies',
  'self',
  'single_ally',
  'all_allies',
];

const DAMAGE_TYPES: AstraDamageType[] = [
  'physical',
  'slashing',
  'piercing',
  'bludgeoning',
  'fire',
  'ice',
  'lightning',
  'poison',
  'holy',
  'shadow',
  'arcane',
];

const MAGIC_SCHOOLS: AstraMagicSchool[] = [
  'elemental',
  'arcane',
  'divine',
  'necromancy',
  'illusion',
  'summoning',
  'enchantment',
  'transmutation',
];

const ITEM_CATEGORIES: AstraItemCategory[] = [
  'weapon',
  'armor',
  'shield',
  'accessory',
  'consumable',
  'material',
  'quest_item',
  'magical_item',
  'miscellaneous',
];

const ITEM_RARITIES: AstraItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const SKILL_CATEGORIES: AstraSkillCategory[] = ['physical', 'combat', 'knowledge', 'social', 'survival'];
const SKILL_RANKS: AstraSkillRank[] = ['untrained', 'novice', 'adept', 'expert', 'master'];

export function AstraStudioPanel({
  catalog,
  onChange,
  onSave,
  onReset,
  uploadMapImage,
  uploadArtImage,
  adminHeaders,
}: AstraStudioPanelProps) {
  const [subTab, setSubTab] = useState<StudioSubTab>('rulesets');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [campaigns, setCampaigns] = useState<AstraCampaignSummary[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);

  const switchTab = (next: StudioSubTab) => {
    setSubTab(next);
    setSelectedIdx(0);
    if (next === 'campaigns') {
      void loadCampaigns();
    }
  };

  const loadCampaigns = async () => {
    setLoadingCampaigns(true);
    try {
      const res = await fetch('/api/admin/astra/campaigns', {
        headers: adminHeaders(false),
      });
      if (res.ok) {
        const d = (await res.json()) as { campaigns?: AstraCampaignSummary[] };
        setCampaigns(d.campaigns ?? []);
      }
    } finally {
      setLoadingCampaigns(false);
    }
  };

  useEffect(() => {
    if (subTab === 'campaigns') {
      void loadCampaigns();
    }
  }, [subTab]);

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await onSave(catalog);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCatalog = () => {
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astra_catalog_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCatalog = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AstraContentCatalog;
      if (parsed && Array.isArray(parsed.rulesets)) {
        onChange(parsed);
      }
    } catch {
      // ignore invalid JSON
    } finally {
      e.target.value = '';
    }
  };

  const inputCls =
    'w-full px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/30 focus:border-[#C9A66B] outline-none text-xs text-[#FFFDF7]';
  const labelCls = 'text-[10px] font-display uppercase tracking-wider text-[#C9A66B]';

  // Helper to update array items immutably
  const patchListItem = <T,>(
    key: keyof Pick<
      AstraContentCatalog,
      | 'rulesets'
      | 'battleCards'
      | 'races'
      | 'classes'
      | 'origins'
      | 'skills'
      | 'items'
      | 'spells'
      | 'creatures'
      | 'statusEffects'
    >,
    idx: number,
    patch: Partial<T>
  ) => {
    const list = [...(catalog[key] as unknown as T[])];
    list[idx] = { ...list[idx], ...patch };
    onChange({ ...catalog, [key]: list });
  };

  const removeListItem = (
    key: keyof Pick<
      AstraContentCatalog,
      | 'rulesets'
      | 'battleCards'
      | 'races'
      | 'classes'
      | 'origins'
      | 'skills'
      | 'items'
      | 'spells'
      | 'creatures'
      | 'statusEffects'
    >,
    idx: number
  ) => {
    const list = [...(catalog[key] as unknown[])];
    list.splice(idx, 1);
    onChange({ ...catalog, [key]: list });
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const activeRuleset: AstraRuleset | undefined = catalog.rulesets[selectedIdx];
  const activeBattleCard: AstraBattleCard | undefined = (catalog.battleCards ?? [])[selectedIdx];
  const activeRace: AstraRaceDef | undefined = catalog.races[selectedIdx];
  const activeClass: AstraClassDef | undefined = catalog.classes[selectedIdx];
  const activeOrigin: AstraOriginDef | undefined = catalog.origins[selectedIdx];
  const activeSkill: AstraSkillDef | undefined = catalog.skills[selectedIdx];
  const activeItem: AstraItem | undefined = catalog.items[selectedIdx];
  const activeSpell: AstraSpell | undefined = catalog.spells[selectedIdx];
  const activeCreature: AstraCreatureTemplate | undefined = catalog.creatures[selectedIdx];
  const activeStatus: AstraStatusEffectDef | undefined = catalog.statusEffects[selectedIdx];

  return (
    <div className="space-y-4 text-xs text-[#EFE6D5]">
      {/* Studio Action Bar */}
      <div className="rounded-sm border border-[#A6834B]/35 bg-[#161413] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C9A66B]" />
            <h2 className="font-display text-base uppercase tracking-[0.14em] text-[#FFFDF7]">
              Project ASTRA — Dynamic World &amp; Ruleset Forge
            </h2>
          </div>
          <p className="font-quill italic text-sm text-[#EFE6D5]/70">
            Ubah ruleset, formula dadu, ras, kelas, origin, skill, item, sihir, monster &amp; status secara dinamis — langsung aktif di meja roleplay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#A6834B]/35 bg-[#141313] hover:border-[#C9A66B] text-[11px] font-display uppercase tracking-wider cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C9A66B]" />
            Export Katalog
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#A6834B]/35 bg-[#141313] hover:border-[#C9A66B] text-[11px] font-display uppercase tracking-wider cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#8BB4CE]" />
            Import
            <input type="file" accept="application/json" onChange={handleImportCatalog} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => void onReset()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#7E2422] bg-[#141313] text-[#E06D6B] hover:bg-[#551414]/40 text-[11px] font-display uppercase tracking-wider cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Bawaan
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveClick()}
            className="wax-seal-btn inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-display uppercase tracking-[0.14em] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Katalog ASTRA'}
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#A6834B]/25 pb-2">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer transition ${
                active
                  ? 'border-[#C9A66B] bg-[#7E2422] text-[#FFFDF7]'
                  : 'border-[#A6834B]/25 bg-[#161413] text-[#EFE6D5]/70 hover:border-[#A6834B]/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. RULESETS & FORMULAS */}
      {subTab === 'rulesets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraRuleset = {
                  ...catalog.rulesets[0],
                  id: `custom_ruleset_${Date.now().toString(36)}`,
                  name: 'Custom Ruleset Baru',
                  version: '1.0.0',
                  description: 'Aturan homebrew kustom dari Admin Studio.',
                };
                onChange({ ...catalog, rulesets: [...catalog.rulesets, next] });
                setSelectedIdx(catalog.rulesets.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Ruleset
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.rulesets.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2.5 rounded-sm border cursor-pointer ${
                    selectedIdx === i
                      ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                      : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{r.name}</div>
                  <div className="text-[10px] font-mono text-[#C9A66B]">
                    {r.id} • v{r.version}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {activeRuleset && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
                  Edit Ruleset: {activeRuleset.name}
                </h3>
                {catalog.rulesets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeListItem('rulesets', selectedIdx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Hapus
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>ID Ruleset</label>
                  <input
                    className={inputCls}
                    value={activeRuleset.id}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { id: e.target.value.trim() })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Nama Ruleset</label>
                  <input
                    className={inputCls}
                    value={activeRuleset.name}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { name: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Versi (Semver)</label>
                  <input
                    className={inputCls}
                    value={activeRuleset.version}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { version: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Deskripsi</label>
                <input
                  className={inputCls}
                  value={activeRuleset.description}
                  onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className={labelCls}>Min Atribut</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.attributeMin}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { attributeMin: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Max Atribut</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.attributeMax}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { attributeMax: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Poin Awal Karakter</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.startingPointBudget}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { startingPointBudget: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>AP Per Giliran</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.actionPointsPerTurn}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { actionPointsPerTurn: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Level Maks</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.maxLevel}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { maxLevel: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Max Skill Rank</label>
                  <select
                    className={inputCls}
                    value={activeRuleset.maxSkillRank}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { maxSkillRank: e.target.value as AstraSkillRank })}
                  >
                    {SKILL_RANKS.map((rk) => (
                      <option key={rk} value={rk}>{rk}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Batas Gagal Death Save</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={activeRuleset.deathSaveFailureLimit}
                    onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { deathSaveFailureLimit: Number(e.target.value) })}
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeRuleset.permadeath}
                      onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { permadeath: e.target.checked })}
                    />
                    Permadeath Aktif
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeRuleset.allowFreeInteractions}
                      onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { allowFreeInteractions: e.target.checked })}
                    />
                    Free Interaction
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#A6834B]/20">
                {(
                  [
                    ['hpFormula', 'Formula HP'],
                    ['mpFormula', 'Formula MP'],
                    ['spFormula', 'Formula Stamina (SP)'],
                    ['initiativeFormula', 'Formula Inisiatif'],
                  ] as const
                ).map(([field, title]) => {
                  const val = activeRuleset[field];
                  const check = validateFormula(val);
                  return (
                    <div key={field}>
                      <div className="flex items-center justify-between">
                        <label className={labelCls}>{title}</label>
                        <span className={`text-[9px] font-mono ${check.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {check.valid ? 'VALID' : check.error}
                        </span>
                      </div>
                      <input
                        className={`${inputCls} font-mono`}
                        value={val}
                        onChange={(e) => patchListItem<AstraRuleset>('rulesets', selectedIdx, { [field]: e.target.value })}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1B. BATTLE CARDS */}
      {subTab === 'battleCards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraBattleCard = {
                  id: `card_${Date.now().toString(36)}`,
                  name: 'Kartu Battle Baru',
                  category: 'attack',
                  rarity: 'uncommon',
                  energyCost: 1,
                  target: 'single_enemy',
                  classId: 'any',
                  damageFormula: '1d8+STR',
                  damageType: 'slashing',
                  description: 'Serangan kartu hybrid baru.',
                };
                const existing = catalog.battleCards ?? [];
                onChange({ ...catalog, battleCards: [...existing, next] });
                setSelectedIdx(existing.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Kartu Battle
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {(catalog.battleCards ?? []).map((card, i) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i
                      ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                      : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs flex justify-between">
                    <span>{card.name}</span>
                    <span className="font-mono text-[#C9A66B]">{card.energyCost}E</span>
                  </div>
                  <div className="text-[10px] text-[#C9A66B]">
                    {card.category} • {card.classId || 'any'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {activeBattleCard && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">
                  Edit Kartu Battle: {activeBattleCard.name}
                </h3>
                {(catalog.battleCards ?? []).length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeListItem('battleCards', selectedIdx)}
                    className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>ID Kartu</label>
                  <input className={inputCls} value={activeBattleCard.id} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { id: e.target.value.trim() })} />
                </div>
                <div>
                  <label className={labelCls}>Nama Kartu</label>
                  <input className={inputCls} value={activeBattleCard.name} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { name: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>Kategori</label>
                  <select className={inputCls} value={activeBattleCard.category} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { category: e.target.value as AstraBattleCardCategory })}>
                    {BATTLE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Energy Cost</label>
                  <input type="number" className={inputCls} value={activeBattleCard.energyCost} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { energyCost: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls}>Target</label>
                  <select className={inputCls} value={activeBattleCard.target} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { target: e.target.value as AstraBattleCardTarget })}>
                    {BATTLE_TARGETS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Khusus Kelas</label>
                  <select className={inputCls} value={activeBattleCard.classId ?? 'any'} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { classId: e.target.value })}>
                    <option value="any">Semua Kelas (any)</option>
                    {catalog.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Formula Damage</label>
                  <input className={`${inputCls} font-mono`} placeholder="1d8+STR" value={activeBattleCard.damageFormula ?? ''} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { damageFormula: e.target.value || undefined })} />
                </div>
                <div>
                  <label className={labelCls}>Formula Block</label>
                  <input className={`${inputCls} font-mono`} placeholder="5+VIT" value={activeBattleCard.blockFormula ?? ''} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { blockFormula: e.target.value || undefined })} />
                </div>
                <div>
                  <label className={labelCls}>Formula Heal</label>
                  <input className={`${inputCls} font-mono`} placeholder="1d8+WIS" value={activeBattleCard.healFormula ?? ''} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { healFormula: e.target.value || undefined })} />
                </div>
                <div>
                  <label className={labelCls}>Tarik Kartu (+Draw)</label>
                  <input type="number" className={inputCls} value={activeBattleCard.drawCards ?? 0} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { drawCards: Number(e.target.value) || undefined })} />
                </div>
                <div>
                  <label className={labelCls}>Tambah Energy (+E)</label>
                  <input type="number" className={inputCls} value={activeBattleCard.gainEnergy ?? 0} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { gainEnergy: Number(e.target.value) || undefined })} />
                </div>
                <div>
                  <label className={labelCls}>Tempel Status</label>
                  <select className={inputCls} value={activeBattleCard.applyStatus ?? ''} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { applyStatus: e.target.value || undefined })}>
                    <option value="">-- Tidak Ada --</option>
                    {catalog.statusEffects.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                  </select>
                </div>
              </div>
              <AstraArtPickerField
                label="Artwork Kartu Pertempuran"
                value={activeBattleCard.artUrl}
                onChange={(url) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div>
                <label className={labelCls}>Deskripsi Kartu</label>
                <textarea rows={2} className={inputCls} value={activeBattleCard.description} onChange={(e) => patchListItem<AstraBattleCard>('battleCards', selectedIdx, { description: e.target.value })} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. RACES */}
      {subTab === 'races' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraRaceDef = {
                  id: `race_${Date.now().toString(36)}`,
                  name: 'Ras Kustom Baru',
                  summary: 'Deskripsi keunikan ras di dunia Benua Vilia.',
                  attributeModifiers: { STR: 1 },
                  baseSpeed: 6,
                  traits: ['Trait Khusus'],
                  resistances: [],
                };
                onChange({ ...catalog, races: [...catalog.races, next] });
                setSelectedIdx(catalog.races.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Ras
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.races.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2.5 rounded-sm border cursor-pointer ${
                    selectedIdx === i
                      ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                      : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{r.name}</div>
                  <div className="text-[10px] font-mono text-[#C9A66B]">Speed {r.baseSpeed}</div>
                </button>
              ))}
            </div>
          </div>

          {activeRace && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Ras: {activeRace.name}</h3>
                {catalog.races.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeListItem('races', selectedIdx)}
                    className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>ID Ras</label>
                  <input className={inputCls} value={activeRace.id} onChange={(e) => patchListItem<AstraRaceDef>('races', selectedIdx, { id: e.target.value.trim() })} />
                </div>
                <div>
                  <label className={labelCls}>Nama Ras</label>
                  <input className={inputCls} value={activeRace.name} onChange={(e) => patchListItem<AstraRaceDef>('races', selectedIdx, { name: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>Base Speed</label>
                  <input type="number" className={inputCls} value={activeRace.baseSpeed} onChange={(e) => patchListItem<AstraRaceDef>('races', selectedIdx, { baseSpeed: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Deskripsi</label>
                <textarea rows={2} className={inputCls} value={activeRace.summary} onChange={(e) => patchListItem<AstraRaceDef>('races', selectedIdx, { summary: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Bonus Atribut Ras</label>
                <div className="grid grid-cols-7 gap-2 mt-1">
                  {ASTRA_ATTRIBUTES.map((a) => (
                    <div key={a.key}>
                      <div className="text-[9px] text-center text-[#C9A66B]">{a.abbr}</div>
                      <input
                        type="number"
                        className={`${inputCls} text-center`}
                        value={activeRace.attributeModifiers[a.key] ?? 0}
                        onChange={(e) =>
                          patchListItem<AstraRaceDef>('races', selectedIdx, {
                            attributeModifiers: {
                              ...activeRace.attributeModifiers,
                              [a.key]: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
              <AstraArtPickerField
                label="Gambar / Emblem Ras"
                value={activeRace.artUrl}
                onChange={(url) => patchListItem<AstraRaceDef>('races', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div>
                <label className={labelCls}>Traits (pisahkan dengan koma)</label>
                <input
                  className={inputCls}
                  value={activeRace.traits.join(', ')}
                  onChange={(e) =>
                    patchListItem<AstraRaceDef>('races', selectedIdx, {
                      traits: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Resistansi Tipe Damage</label>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {DAMAGE_TYPES.map((dt) => {
                    const has = activeRace.resistances.includes(dt);
                    return (
                      <button
                        key={dt}
                        type="button"
                        onClick={() =>
                          patchListItem<AstraRaceDef>('races', selectedIdx, {
                            resistances: has
                              ? activeRace.resistances.filter((r) => r !== dt)
                              : [...activeRace.resistances, dt],
                          })
                        }
                        className={`px-2 py-0.5 rounded-sm border text-[10px] uppercase cursor-pointer ${
                          has ? 'border-[#C9A66B] bg-[#7E2422]/40 text-[#FFFDF7]' : 'border-white/10 bg-[#141313] text-[#EFE6D5]/60'
                        }`}
                      >
                        {dt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. CLASSES */}
      {subTab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraClassDef = {
                  id: `class_${Date.now().toString(36)}`,
                  name: 'Kelas Kustom Baru',
                  summary: 'Arketipe pejuang baru di dunia ASTRA.',
                  primaryAttributes: ['STR', 'AGI'],
                  startingSkills: catalog.skills.slice(0, 2).map((s) => s.id),
                  startingEquipmentIds: catalog.items.slice(0, 2).map((i) => i.id),
                  startingSpellIds: [],
                  passiveAbility: 'Pasif Khusus Kelas',
                  activeAbility: {
                    name: 'Serangan Ikonik',
                    description: 'Serangan kustom berdaya tinggi.',
                    apCost: 1,
                    mpCost: 0,
                    formula: '1d8+STR',
                    damageType: 'slashing',
                  },
                };
                onChange({ ...catalog, classes: [...catalog.classes, next] });
                setSelectedIdx(catalog.classes.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Kelas
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.classes.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2.5 rounded-sm border cursor-pointer ${
                    selectedIdx === i
                      ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                      : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{c.name}</div>
                  <div className="text-[10px] font-mono text-[#C9A66B]">{c.primaryAttributes.join(' / ')}</div>
                </button>
              ))}
            </div>
          </div>

          {activeClass && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Kelas: {activeClass.name}</h3>
                {catalog.classes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeListItem('classes', selectedIdx)}
                    className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>ID Kelas</label>
                  <input className={inputCls} value={activeClass.id} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { id: e.target.value.trim() })} />
                </div>
                <div>
                  <label className={labelCls}>Nama Kelas</label>
                  <input className={inputCls} value={activeClass.name} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { name: e.target.value })} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Deskripsi Kelas</label>
                <textarea rows={2} className={inputCls} value={activeClass.summary} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { summary: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <AstraArtPickerField
                  label="Portrait / Emblem Kelas"
                  value={activeClass.artUrl}
                  onChange={(url) => patchListItem<AstraClassDef>('classes', selectedIdx, { artUrl: url || undefined })}
                  onUploadFile={uploadArtImage}
                />
                <AstraArtPickerField
                  label="Ikon / Art Active Ability"
                  value={activeClass.activeAbility.artUrl}
                  onChange={(url) =>
                    patchListItem<AstraClassDef>('classes', selectedIdx, {
                      activeAbility: { ...activeClass.activeAbility, artUrl: url || undefined },
                    })
                  }
                  onUploadFile={uploadArtImage}
                />
              </div>
              <div>
                <label className={labelCls}>Pasif Kelas</label>
                <input className={inputCls} value={activeClass.passiveAbility} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { passiveAbility: e.target.value })} />
              </div>
              <div className="p-3 rounded-sm border border-[#A6834B]/20 bg-[#141313] space-y-2">
                <div className="text-[10px] font-display uppercase text-[#C9A66B]">Active Ability Kelas</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input className={inputCls} placeholder="Nama" value={activeClass.activeAbility.name} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { activeAbility: { ...activeClass.activeAbility, name: e.target.value } })} />
                  <input className={`${inputCls} font-mono`} placeholder="Formula (1d10+STR)" value={activeClass.activeAbility.formula} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { activeAbility: { ...activeClass.activeAbility, formula: e.target.value } })} />
                  <input type="number" className={inputCls} placeholder="AP" value={activeClass.activeAbility.apCost} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { activeAbility: { ...activeClass.activeAbility, apCost: Number(e.target.value) } })} />
                  <input type="number" className={inputCls} placeholder="MP" value={activeClass.activeAbility.mpCost} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { activeAbility: { ...activeClass.activeAbility, mpCost: Number(e.target.value) } })} />
                </div>
                <input className={inputCls} placeholder="Deskripsi skill aktif..." value={activeClass.activeAbility.description} onChange={(e) => patchListItem<AstraClassDef>('classes', selectedIdx, { activeAbility: { ...activeClass.activeAbility, description: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>Skill Awal Kelas</label>
                <div className="flex flex-wrap gap-1 mt-1">
                  {catalog.skills.map((s) => {
                    const has = activeClass.startingSkills.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          patchListItem<AstraClassDef>('classes', selectedIdx, {
                            startingSkills: has
                              ? activeClass.startingSkills.filter((id) => id !== s.id)
                              : [...activeClass.startingSkills, s.id],
                          })
                        }
                        className={`px-2 py-0.5 rounded-sm border text-[10px] cursor-pointer ${
                          has ? 'border-[#C9A66B] bg-[#7E2422]/40 text-[#FFFDF7]' : 'border-white/10 bg-[#141313] text-[#EFE6D5]/60'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className={labelCls}>Equipment Awal Kelas</label>
                <div className="flex flex-wrap gap-1 mt-1">
                  {catalog.items.map((it) => {
                    const has = activeClass.startingEquipmentIds.includes(it.id);
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() =>
                          patchListItem<AstraClassDef>('classes', selectedIdx, {
                            startingEquipmentIds: has
                              ? activeClass.startingEquipmentIds.filter((id) => id !== it.id)
                              : [...activeClass.startingEquipmentIds, it.id],
                          })
                        }
                        className={`px-2 py-0.5 rounded-sm border text-[10px] cursor-pointer ${
                          has ? 'border-[#C9A66B] bg-[#7E2422]/40 text-[#FFFDF7]' : 'border-white/10 bg-[#141313] text-[#EFE6D5]/60'
                        }`}
                      >
                        {it.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className={labelCls}>Mantra Awal Kelas</label>
                <div className="flex flex-wrap gap-1 mt-1">
                  {catalog.spells.map((sp) => {
                    const has = activeClass.startingSpellIds.includes(sp.id);
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() =>
                          patchListItem<AstraClassDef>('classes', selectedIdx, {
                            startingSpellIds: has
                              ? activeClass.startingSpellIds.filter((id) => id !== sp.id)
                              : [...activeClass.startingSpellIds, sp.id],
                          })
                        }
                        className={`px-2 py-0.5 rounded-sm border text-[10px] cursor-pointer ${
                          has ? 'border-[#C9A66B] bg-[#7E2422]/40 text-[#FFFDF7]' : 'border-white/10 bg-[#141313] text-[#EFE6D5]/60'
                        }`}
                      >
                        {sp.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. ORIGINS & DEFAULT WORLD */}
      {subTab === 'origins' && (
        <div className="space-y-4">
          <div className="border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3">
            <h3 className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
              Konfigurasi Dunia &amp; Peta Default Campaign Baru
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Nama Dunia</label>
                <input className={inputCls} value={catalog.defaultWorld.worldName} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, worldName: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>Wilayah Awal</label>
                <input className={inputCls} value={catalog.defaultWorld.currentRegion} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, currentRegion: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>Lokasi Awal</label>
                <input className={inputCls} value={catalog.defaultWorld.locationName} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, locationName: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>Waktu &amp; Cuaca</label>
                <input className={inputCls} value={catalog.defaultWorld.timeOfDay} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, timeOfDay: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>Cuaca</label>
                <input className={inputCls} value={catalog.defaultWorld.weather} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, weather: e.target.value } })} />
              </div>
              <div>
                <label className={labelCls}>URL Peta Default</label>
                <div className="flex gap-1.5">
                  <input className={inputCls} value={catalog.defaultMapUrl} onChange={(e) => onChange({ ...catalog, defaultMapUrl: e.target.value })} />
                  <label className="px-2.5 py-1.5 rounded-sm border border-[#A6834B]/40 bg-[#141313] cursor-pointer text-[10px] whitespace-nowrap">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = await uploadMapImage(file);
                        if (url) onChange({ ...catalog, defaultMapUrl: url });
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
              <div>
                <label className={labelCls}>Situasi Politik / Prolog Dunia</label>
                <textarea rows={2} className={inputCls} value={catalog.defaultWorld.politicalState} onChange={(e) => onChange({ ...catalog, defaultWorld: { ...catalog.defaultWorld, politicalState: e.target.value } })} />
              </div>
              <AstraArtPickerField
                label="Background Panggung Pertempuran Deckbuilder (Default)"
                value={catalog.defaultBattleBgUrl}
                onChange={(url) => onChange({ ...catalog, defaultBattleBgUrl: url })}
                onUploadFile={uploadArtImage}
              />
            </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  const next: AstraOriginDef = {
                    id: `origin_${Date.now().toString(36)}`,
                    name: 'Origin Kustom Baru',
                    region: 'Benua Vilia',
                    summary: 'Latar belakang wilayah asal tokoh.',
                    bonusSkillId: catalog.skills[0]?.id ?? 'survival',
                    startingRelicName: 'Relik Kustom',
                    startingRelicDesc: 'Pusaka peninggalan wilayah asal.',
                  };
                  onChange({ ...catalog, origins: [...catalog.origins, next] });
                  setSelectedIdx(catalog.origins.length);
                }}
                className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Origin
              </button>
              <div className="space-y-1 max-h-[42vh] lg:max-h-[calc(100vh-22rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
                {catalog.origins.map((o, i) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedIdx(i)}
                    className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                      selectedIdx === i
                        ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                        : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                    }`}
                  >
                    <div className="font-display text-xs">{o.name}</div>
                    <div className="text-[10px] text-[#C9A66B]">{o.region}</div>
                  </button>
                ))}
              </div>
            </div>

            {activeOrigin && (
              <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
                <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                  <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Origin: {activeOrigin.name}</h3>
                  {catalog.origins.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeListItem('origins', selectedIdx)}
                      className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Nama Origin</label>
                    <input className={inputCls} value={activeOrigin.name} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { name: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Region</label>
                    <input className={inputCls} value={activeOrigin.region} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { region: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Bonus Skill</label>
                    <select className={inputCls} value={activeOrigin.bonusSkillId} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { bonusSkillId: e.target.value })}>
                      {catalog.skills.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Relik Awal</label>
                    <input className={inputCls} value={activeOrigin.startingRelicName} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { startingRelicName: e.target.value })} />
                  </div>
                </div>
                <AstraArtPickerField
                  label="Emblem / Art Origin"
                  value={activeOrigin.artUrl}
                  onChange={(url) => patchListItem<AstraOriginDef>('origins', selectedIdx, { artUrl: url || undefined })}
                  onUploadFile={uploadArtImage}
                />
                <div>
                  <label className={labelCls}>Deskripsi Relik</label>
                  <input className={inputCls} value={activeOrigin.startingRelicDesc} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { startingRelicDesc: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>Lore Origin</label>
                  <textarea rows={2} className={inputCls} value={activeOrigin.summary} onChange={(e) => patchListItem<AstraOriginDef>('origins', selectedIdx, { summary: e.target.value })} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. SKILLS */}
      {subTab === 'skills' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraSkillDef = {
                  id: `skill_${Date.now().toString(36)}`,
                  name: 'Skill Baru',
                  category: 'knowledge',
                  primaryAttribute: 'INT',
                  description: 'Deskripsi kegunaan skill baru.',
                };
                onChange({ ...catalog, skills: [...catalog.skills, next] });
                setSelectedIdx(catalog.skills.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Skill
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.skills.map((sk, i) => (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]' : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{sk.name}</div>
                  <div className="text-[10px] text-[#C9A66B]">{sk.category} • {sk.primaryAttribute}</div>
                </button>
              ))}
            </div>
          </div>

          {activeSkill && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Skill: {activeSkill.name}</h3>
                {catalog.skills.length > 1 && (
                  <button type="button" onClick={() => removeListItem('skills', selectedIdx)} className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer">Hapus</button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className={labelCls}>ID Skill</label><input className={inputCls} value={activeSkill.id} onChange={(e) => patchListItem<AstraSkillDef>('skills', selectedIdx, { id: e.target.value.trim() })} /></div>
                <div><label className={labelCls}>Nama Skill</label><input className={inputCls} value={activeSkill.name} onChange={(e) => patchListItem<AstraSkillDef>('skills', selectedIdx, { name: e.target.value })} /></div>
                <div>
                  <label className={labelCls}>Kategori</label>
                  <select className={inputCls} value={activeSkill.category} onChange={(e) => patchListItem<AstraSkillDef>('skills', selectedIdx, { category: e.target.value as AstraSkillCategory })}>
                    {SKILL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Atribut Utama</label>
                  <select className={inputCls} value={activeSkill.primaryAttribute} onChange={(e) => patchListItem<AstraSkillDef>('skills', selectedIdx, { primaryAttribute: e.target.value as AstraAttributeKey })}>
                    {ASTRA_ATTRIBUTES.map((a) => <option key={a.key} value={a.key}>{a.abbr} — {a.name}</option>)}
                  </select>
                </div>
              </div>
              <AstraArtPickerField
                label="Ikon / Gambar Skill"
                value={activeSkill.artUrl}
                onChange={(url) => patchListItem<AstraSkillDef>('skills', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div><label className={labelCls}>Deskripsi</label><textarea rows={2} className={inputCls} value={activeSkill.description} onChange={(e) => patchListItem<AstraSkillDef>('skills', selectedIdx, { description: e.target.value })} /></div>
            </div>
          )}
        </div>
      )}

      {/* 6. ITEMS */}
      {subTab === 'items' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraItem = {
                  id: `item_${Date.now().toString(36)}`,
                  name: 'Senjata / Item Baru',
                  category: 'weapon',
                  rarity: 'uncommon',
                  weight: 2,
                  durability: 100,
                  damageFormula: '1d8+STR',
                  damageType: 'slashing',
                  quantity: 1,
                  equipped: true,
                };
                onChange({ ...catalog, items: [...catalog.items, next] });
                setSelectedIdx(catalog.items.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Item
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.items.map((it, i) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]' : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{it.name}</div>
                  <div className="text-[10px] text-[#C9A66B]">{it.category} • {it.rarity}</div>
                </button>
              ))}
            </div>
          </div>

          {activeItem && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Item: {activeItem.name}</h3>
                <button type="button" onClick={() => removeListItem('items', selectedIdx)} className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer">Hapus</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className={labelCls}>ID Item</label><input className={inputCls} value={activeItem.id} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { id: e.target.value.trim() })} /></div>
                <div><label className={labelCls}>Nama Item</label><input className={inputCls} value={activeItem.name} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { name: e.target.value })} /></div>
                <div>
                  <label className={labelCls}>Kategori</label>
                  <select className={inputCls} value={activeItem.category} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { category: e.target.value as AstraItemCategory })}>
                    {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Rarity</label>
                  <select className={inputCls} value={activeItem.rarity} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { rarity: e.target.value as AstraItemRarity })}>
                    {ITEM_RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div><label className={labelCls}>Formula Damage</label><input className={`${inputCls} font-mono`} placeholder="1d8+STR" value={activeItem.damageFormula ?? ''} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { damageFormula: e.target.value || undefined })} /></div>
                <div><label className={labelCls}>Armor Bonus</label><input type="number" className={inputCls} value={activeItem.armorBonus ?? 0} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { armorBonus: Number(e.target.value) || undefined })} /></div>
                <div><label className={labelCls}>Formula Heal</label><input className={`${inputCls} font-mono`} placeholder="2d4+2" value={activeItem.healFormula ?? ''} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { healFormula: e.target.value || undefined })} /></div>
                <div><label className={labelCls}>Restore MP</label><input type="number" className={inputCls} value={activeItem.manaRestore ?? 0} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { manaRestore: Number(e.target.value) || undefined })} /></div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input type="checkbox" checked={Boolean(activeItem.equipped)} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { equipped: e.target.checked })} />
                    Terpasang Otomatis
                  </label>
                </div>
              </div>
              <AstraArtPickerField
                label="Gambar / Ikon Item"
                value={activeItem.artUrl}
                onChange={(url) => patchListItem<AstraItem>('items', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div><label className={labelCls}>Efek Khusus</label><input className={inputCls} value={activeItem.specialEffect ?? ''} onChange={(e) => patchListItem<AstraItem>('items', selectedIdx, { specialEffect: e.target.value || undefined })} /></div>
            </div>
          )}
        </div>
      )}

      {/* 7. SPELLS */}
      {subTab === 'spells' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraSpell = {
                  id: `spell_${Date.now().toString(36)}`,
                  name: 'Mantra Baru',
                  description: 'Deskripsi efek mantra ASTRA.',
                  school: 'arcane',
                  manaCost: 4,
                  apCost: 1,
                  range: 6,
                  duration: 'Instant',
                  targetType: 'single',
                  damageFormula: '1d10+INT',
                  damageType: 'arcane',
                };
                onChange({ ...catalog, spells: [...catalog.spells, next] });
                setSelectedIdx(catalog.spells.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Mantra
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.spells.map((sp, i) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]' : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{sp.name}</div>
                  <div className="text-[10px] text-[#C9A66B]">{sp.school} • {sp.manaCost} MP</div>
                </button>
              ))}
            </div>
          </div>

          {activeSpell && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Mantra: {activeSpell.name}</h3>
                <button type="button" onClick={() => removeListItem('spells', selectedIdx)} className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer">Hapus</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className={labelCls}>ID Mantra</label><input className={inputCls} value={activeSpell.id} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { id: e.target.value.trim() })} /></div>
                <div><label className={labelCls}>Nama Mantra</label><input className={inputCls} value={activeSpell.name} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { name: e.target.value })} /></div>
                <div>
                  <label className={labelCls}>Aliran Sihir</label>
                  <select className={inputCls} value={activeSpell.school} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { school: e.target.value as AstraMagicSchool })}>
                    {MAGIC_SCHOOLS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div><label className={labelCls}>Mana Cost</label><input type="number" className={inputCls} value={activeSpell.manaCost} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { manaCost: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>AP Cost</label><input type="number" className={inputCls} value={activeSpell.apCost} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { apCost: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Range (Petak)</label><input type="number" className={inputCls} value={activeSpell.range} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { range: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Formula Damage</label><input className={`${inputCls} font-mono`} value={activeSpell.damageFormula ?? ''} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { damageFormula: e.target.value || undefined })} /></div>
                <div><label className={labelCls}>Formula Heal</label><input className={`${inputCls} font-mono`} value={activeSpell.healFormula ?? ''} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { healFormula: e.target.value || undefined })} /></div>
                <div>
                  <label className={labelCls}>Tempelkan Status</label>
                  <select className={inputCls} value={activeSpell.applyStatus ?? ''} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { applyStatus: e.target.value || undefined })}>
                    <option value="">-- Tidak Ada --</option>
                    {catalog.statusEffects.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                  </select>
                </div>
              </div>
              <AstraArtPickerField
                label="Ikon / Gambar Mantra Sihir"
                value={activeSpell.artUrl}
                onChange={(url) => patchListItem<AstraSpell>('spells', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div><label className={labelCls}>Deskripsi</label><textarea rows={2} className={inputCls} value={activeSpell.description} onChange={(e) => patchListItem<AstraSpell>('spells', selectedIdx, { description: e.target.value })} /></div>
            </div>
          )}
        </div>
      )}

      {/* 8. CREATURES */}
      {subTab === 'creatures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraCreatureTemplate = {
                  id: `creature_${Date.now().toString(36)}`,
                  name: 'Makhluk Kustom Baru',
                  title: 'Penghuni Malam',
                  species: 'Aberration',
                  color: '#7E2422',
                  maxHp: 35,
                  armorRating: 2,
                  movementSpeed: 6,
                  agiModifier: 2,
                  attackFormula: '1d10+2',
                  damageType: 'shadow',
                  abilities: ['Serangan Malam'],
                };
                onChange({ ...catalog, creatures: [...catalog.creatures, next] });
                setSelectedIdx(catalog.creatures.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Creature / NPC
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.creatures.map((cr, i) => (
                <button
                  key={cr.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]' : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{cr.name}</div>
                  <div className="text-[10px] text-[#C9A66B]">HP {cr.maxHp} • AC {cr.armorRating} • {cr.attackFormula}</div>
                </button>
              ))}
            </div>
          </div>

          {activeCreature && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Creature: {activeCreature.name}</h3>
                <button type="button" onClick={() => removeListItem('creatures', selectedIdx)} className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer">Hapus</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className={labelCls}>ID Template</label><input className={inputCls} value={activeCreature.id} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { id: e.target.value.trim() })} /></div>
                <div><label className={labelCls}>Nama Makhluk</label><input className={inputCls} value={activeCreature.name} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { name: e.target.value })} /></div>
                <div><label className={labelCls}>Gelar / Subjudul</label><input className={inputCls} value={activeCreature.title} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { title: e.target.value })} /></div>
                <div><label className={labelCls}>Spesies</label><input className={inputCls} value={activeCreature.species} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { species: e.target.value })} /></div>
                <div><label className={labelCls}>Max HP</label><input type="number" className={inputCls} value={activeCreature.maxHp} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { maxHp: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Armor Rating</label><input type="number" className={inputCls} value={activeCreature.armorRating} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { armorRating: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Movement Speed</label><input type="number" className={inputCls} value={activeCreature.movementSpeed} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { movementSpeed: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>AGI Modifier</label><input type="number" className={inputCls} value={activeCreature.agiModifier} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { agiModifier: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Formula Serang</label><input className={`${inputCls} font-mono`} value={activeCreature.attackFormula} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { attackFormula: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <AstraArtPickerField
                  label="Artwork / Token Monster & NPC (Tampil di Peta)"
                  value={activeCreature.artUrl}
                  onChange={(url) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { artUrl: url || undefined })}
                  onUploadFile={uploadArtImage}
                />
                <div>
                  <label className={labelCls}>Warna Bingkai Token</label>
                  <input type="color" className="h-9 w-20 bg-transparent cursor-pointer block mt-1" value={activeCreature.color} onChange={(e) => patchListItem<AstraCreatureTemplate>('creatures', selectedIdx, { color: e.target.value })} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 9. STATUS EFFECTS */}
      {subTab === 'statuses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 border border-[#A6834B]/25 bg-[#161413] rounded-sm p-3 space-y-2">
            <button
              type="button"
              onClick={() => {
                const next: AstraStatusEffectDef = {
                  id: `status_${Date.now().toString(36)}`,
                  name: 'Status Baru',
                  description: 'Efek kondisi kustom per ronde.',
                  defaultDuration: 2,
                  tickDamage: 2,
                  armorPenalty: 0,
                  attackModifier: 0,
                  blocksActions: false,
                  blocksSpells: false,
                };
                onChange({ ...catalog, statusEffects: [...catalog.statusEffects, next] });
                setSelectedIdx(catalog.statusEffects.length);
              }}
              className="wax-seal-btn w-full py-1.5 font-display text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Status Effect
            </button>
            <div className="space-y-1 max-h-[50vh] lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto slim-scroll admin-scroll-pane pr-1">
              {catalog.statusEffects.map((st, i) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedIdx(i)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    selectedIdx === i ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]' : 'border-[#A6834B]/15 bg-[#141313] text-[#EFE6D5]/75'
                  }`}
                >
                  <div className="font-display text-xs">{st.name}</div>
                  <div className="text-[10px] text-[#C9A66B]">{st.defaultDuration} Ronde • Tick {st.tickDamage} dmg</div>
                </button>
              ))}
            </div>
          </div>

          {activeStatus && (
            <div className="lg:col-span-8 border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3 lg:max-h-[calc(100vh-15.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5">
              <div className="flex items-center justify-between border-b border-[#A6834B]/20 pb-2">
                <h3 className="font-display text-sm uppercase text-[#FFFDF7]">Edit Status: {activeStatus.name}</h3>
                {catalog.statusEffects.length > 1 && (
                  <button type="button" onClick={() => removeListItem('statusEffects', selectedIdx)} className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer">Hapus</button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className={labelCls}>ID Status</label><input className={inputCls} value={activeStatus.id} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { id: e.target.value.trim() })} /></div>
                <div><label className={labelCls}>Nama Status</label><input className={inputCls} value={activeStatus.name} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { name: e.target.value })} /></div>
                <div><label className={labelCls}>Durasi Default (Ronde)</label><input type="number" className={inputCls} value={activeStatus.defaultDuration} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { defaultDuration: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Damage Per Giliran</label><input type="number" className={inputCls} value={activeStatus.tickDamage} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { tickDamage: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Penalti Armor</label><input type="number" className={inputCls} value={activeStatus.armorPenalty} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { armorPenalty: Number(e.target.value) })} /></div>
                <div><label className={labelCls}>Modifier Serangan</label><input type="number" className={inputCls} value={activeStatus.attackModifier} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { attackModifier: Number(e.target.value) })} /></div>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="checkbox" checked={activeStatus.blocksActions} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { blocksActions: e.target.checked })} />
                  Memblokir Aksi &amp; Gerak
                </label>
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="checkbox" checked={activeStatus.blocksSpells} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { blocksSpells: e.target.checked })} />
                  Memblokir Mantra Sihir
                </label>
              </div>
              <AstraArtPickerField
                label="Ikon Status Effect"
                value={activeStatus.artUrl}
                onChange={(url) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { artUrl: url || undefined })}
                onUploadFile={uploadArtImage}
              />
              <div><label className={labelCls}>Deskripsi</label><textarea rows={2} className={inputCls} value={activeStatus.description} onChange={(e) => patchListItem<AstraStatusEffectDef>('statusEffects', selectedIdx, { description: e.target.value })} /></div>
            </div>
          )}
        </div>
      )}

      {/* 10. ACTIVE CAMPAIGNS MONITOR */}
      {subTab === 'campaigns' && (
        <div className="border border-[#A6834B]/30 bg-[#161413] rounded-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm uppercase text-[#FFFDF7]">
              Seluruh Campaign ASTRA di Server ({campaigns.length})
            </h3>
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              className="px-3 py-1 rounded-sm border border-[#A6834B]/35 bg-[#141313] text-[10px] font-display uppercase cursor-pointer"
            >
              {loadingCampaigns ? 'Memuat...' : 'Refresh'}
            </button>
          </div>
          {campaigns.length === 0 ? (
            <div className="p-6 text-center font-quill italic text-sm text-[#EFE6D5]/60">
              Belum ada campaign ASTRA aktif tersimpan di server.
            </div>
          ) : (
            <div className="divide-y divide-[#A6834B]/20 border border-[#A6834B]/20">
              {campaigns.map((c) => (
                <div key={c.id} className="p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display text-sm text-[#FFFDF7]">
                      {c.title} <span className="text-[10px] font-mono text-[#C9A66B]">({c.inviteCode})</span>
                    </div>
                    <div className="text-[11px] text-[#EFE6D5]/65">
                      {c.memberCount} Anggota • {c.characterCount} Karakter • {c.rulesetName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(`/api/admin/astra/campaigns/${encodeURIComponent(c.id)}`, {
                        method: 'DELETE',
                        headers: adminHeaders(false),
                      });
                      if (r.ok) void loadCampaigns();
                    }}
                    className="px-2.5 py-1 rounded-sm border border-[#7E2422] text-[#E06D6B] text-[10px] font-display uppercase cursor-pointer"
                  >
                    Hapus Campaign
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
