import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Biohazard,
  BookOpen,
  Coins,
  Crown,
  EyeOff,
  Feather,
  Flame,
  Heart,
  Lock,
  Megaphone,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  CHAMPION_ROLE_INNATE_PASSIVE,
  CHAMPION_ROLE_META,
  CHAMPION_RUNE_RECIPES,
  MAX_EQUIPPED_GEAR_SLOTS,
  computePlayerGearTotals,
  findRuneCombineRecipe,
  formatEquipmentStatsSummary,
  getBaseRuneId,
  getCardRuneSlotTier,
  getCraftedRuneMeta,
  getEffectiveCardCost,
  getEquipmentSellPrice,
  getRuneTier,
  getUpgradedRuneId,
  inferCardComboColor,
  resolveEquipmentItem,
  resolveExpeditionItemMeta,
  resolveRunPassiveMeta,
  resolveRuneMeta,
  type ChampionItemId,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRuneId,
  type ChampionSkillCard,
} from '@aetherboard/shared';
import { EquipmentIcon } from './EquipmentIcon';
import { SkillDescriptionRich } from './SkillDescriptionRich';
import { SpatialGridPanel, type SpatialBagItem } from './SpatialGridPanel';
import { getSkillArtImgStyle } from './skillArtStyle';

interface ExpeditionInventoryModalProps {
  state: ChampionRoomState;
  me: ChampionPlayerState;
  initialTab?: 'gear' | 'runes' | 'deck';
  /** When set (e.g. from Battle Console Tas/Rune/Deck buttons), focuses directly on that screen */
  lockedTab?: 'gear' | 'runes' | 'deck';
  onClose: () => void;
  onUseItem: (itemId: ChampionItemId) => void;
  onSocketInventoryRune: (
    runeId: ChampionRuneId,
    targetCardId: string,
    runeIndex: number
  ) => void;
  onEquipGear?: (equipmentId: string, bagIndex?: number) => void;
  onUnequipGear?: (slotIndex: number) => void;
  onSellGear?: (source: 'equipped' | 'bag', index: number) => void;
  onSellItem?: (itemId: ChampionItemId) => void;
  onSellRune?: (runeId: ChampionRuneId, runeIndex: number) => void;
  onShareGear?: (targetSeatId: string, bagIndex: number) => void;
  onFuseRunes?: (runeId: ChampionRuneId) => void;
  onCombineRunes?: (runeIndices: number[]) => void;
  onUnsocketRune?: (cardId: string, runeIndex: number) => void;
}

type BackpackFilter = 'all' | 'item' | 'phys' | 'magic' | 'deff' | 'rune';

type BackpackGridEntry =
  | { kind: 'item'; itemId: ChampionItemId; quantity: number }
  | { kind: 'gear'; equipmentId: string; bagIndex: number }
  | { kind: 'rune'; runeId: ChampionRuneId; runeIndex: number };

type BackpackSelection =
  | { source: 'equipped'; slotIndex: number; equipmentId: string }
  | { source: 'bag'; entry: BackpackGridEntry };

function getCardArt(card: ChampionSkillCard): string {
  if (card.artUrl) return card.artUrl;
  if (card.category === 'defend') return '/uploads/art/1797411102466_shield.webp';
  if (card.category === 'attack') return '/uploads/art/1797410775024_slash.webp';
  return '/uploads/art/1797411408615_Ascend.webp';
}

function renderItemIcon(itemId: ChampionItemId, className: string) {
  switch (itemId) {
    case 'potion_crimson':
      return <Heart className={className} />;
    case 'elixir_mana':
      return <Zap className={className} />;
    case 'scroll_haste':
      return <Wind className={className} />;
    case 'talisman_aegis':
      return <Shield className={className} />;
    case 'vial_venom':
      return <Biohazard className={className} />;
    case 'orb_cleanse':
      return <Sparkles className={className} />;
    case 'bomb_inferno':
      return <Flame className={className} />;
    case 'draught_fury':
      return <Swords className={className} />;
    case 'scroll_frostnova':
      return <Snowflake className={className} />;
    case 'elixir_regen':
      return <Heart className={className} />;
    case 'smoke_veil':
      return <EyeOff className={className} />;
    case 'horn_rally':
      return <Megaphone className={className} />;
    case 'phoenix_feather':
      return <Feather className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export const ExpeditionInventoryModal: React.FC<ExpeditionInventoryModalProps> = ({
  state,
  me,
  initialTab = 'gear',
  lockedTab,
  onClose,
  onUseItem,
  onSocketInventoryRune,
  onEquipGear,
  onUnequipGear,
  onSellGear,
  onSellItem,
  onSellRune,
  onShareGear,
  onFuseRunes,
  onCombineRunes,
  onUnsocketRune,
}) => {
  const [screen, setScreen] = useState<'gear' | 'runes' | 'deck'>(lockedTab ?? initialTab);
  const activeScreen = lockedTab ?? screen;

  // === BACKPACK STATE ===
  const [bagFilter, setBagFilter] = useState<BackpackFilter>('all');
  const [backpackSelection, setBackpackSelection] = useState<BackpackSelection | null>(null);

  // === RUNE SCREEN STATE ===
  const [selectedBagRuneIdx, setSelectedBagRuneIdx] = useState<number | null>(null);
  const [selectedRuneSkillId, setSelectedRuneSkillId] = useState<string>('');
  const [selectedSocketIdx, setSelectedSocketIdx] = useState<number>(0);
  const [runePopupMode, setRunePopupMode] = useState<'rune' | 'skill' | null>(null);
  const [runeCombineMode, setRuneCombineMode] = useState(false);
  const [combineIndices, setCombineIndices] = useState<number[]>([]);
  const [showRecipeBook, setShowRecipeBook] = useState(false);

  // === DECK & PASSIVE STATE ===
  const [deckSubTab, setDeckSubTab] = useState<'skill' | 'passive'>('skill');
  const [selectedDeckIndex, setSelectedDeckIndex] = useState<number>(0);

  const equippedIds = me.equippedGearIds ?? [];
  const gearBagIds = me.gearInventoryIds ?? [];
  const items = (me.items ?? []).filter((it) => (it.quantity || 0) > 0);
  const bagRunes = me.runeInventory ?? [];

  const gearTotals = useMemo(() => computePlayerGearTotals(equippedIds), [equippedIds]);
  const inBattle = state.phase === 'battle';
  const canManageGear = state.phase !== 'battle' && state.phase !== 'lobby';
  const atMerchant =
    state.phase === 'merchant' ||
    state.dungeon?.players?.[me.seatId]?.activePoiKind === 'merchant';
  const teammates = useMemo(
    () =>
      state.playerOrder
        .map((sid) => state.players[sid])
        .filter((p): p is ChampionPlayerState => Boolean(p && p.seatId !== me.seatId)),
    [state.playerOrder, state.players, me.seatId]
  );

  const uniqueDeckCards = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of me.deckCardIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const list: { card: ChampionSkillCard; count: number }[] = [];
    for (const [id, count] of counts.entries()) {
      const card = state.cardCatalog[id];
      if (card) list.push({ card, count });
    }
    return list;
  }, [me.deckCardIds, state.cardCatalog]);

  const passiveEntries = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      tag: string;
      description: string;
      color: string;
    }> = [];
    const roleMeta = CHAMPION_ROLE_META[me.role];
    const rolePassive = CHAMPION_ROLE_INNATE_PASSIVE[me.role];
    if (rolePassive) {
      list.push({
        id: 'innate_role',
        name: `${roleMeta?.label ?? me.role} — ${rolePassive.title}`,
        tag: 'Pasif Role',
        description: rolePassive.summary,
        color: roleMeta?.color ?? '#F4D98B',
      });
    }
    if (me.passiveName) {
      list.push({
        id: 'innate_champ',
        name: me.passiveName,
        tag: 'Pasif Hero',
        description: me.passiveDesc || 'Pasif bawaan Champion.',
        color: '#F4D98B',
      });
    }
    for (const pid of me.runPassiveIds ?? []) {
      const meta = resolveRunPassiveMeta(pid);
      if (meta) {
        list.push({
          id: pid,
          name: meta.name,
          tag: 'Relik Ekspedisi',
          description: meta.description,
          color: '#C084FC',
        });
      }
    }
    return list;
  }, [me.role, me.passiveName, me.passiveDesc, me.runPassiveIds]);

  // Unified Backpack Grid Entries filtered by [All, Item, Phys, Magic, Deff, Rune]
  const backpackEntries = useMemo(() => {
    const list: BackpackGridEntry[] = [];
    if (bagFilter === 'all' || bagFilter === 'item') {
      for (const it of items) {
        list.push({ kind: 'item', itemId: it.itemId, quantity: it.quantity });
      }
    }
    if (
      bagFilter === 'all' ||
      bagFilter === 'phys' ||
      bagFilter === 'magic' ||
      bagFilter === 'deff'
    ) {
      gearBagIds.forEach((eqId, bagIndex) => {
        const eq = resolveEquipmentItem(eqId);
        if (!eq) return;
        if (bagFilter === 'phys' && eq.category !== 'attack') return;
        if (bagFilter === 'magic' && eq.category !== 'magic') return;
        if (bagFilter === 'deff' && eq.category !== 'defense') return;
        list.push({ kind: 'gear', equipmentId: eqId, bagIndex });
      });
    }
    if (bagFilter === 'all' || bagFilter === 'rune') {
      bagRunes.forEach((runeId, runeIndex) => {
        list.push({ kind: 'rune', runeId, runeIndex });
      });
    }
    return list;
  }, [bagFilter, items, gearBagIds, bagRunes]);

  const resolvedRuneSkill = useMemo(() => {
    return (
      uniqueDeckCards.find((d) => d.card.id === selectedRuneSkillId) ??
      uniqueDeckCards[0] ??
      null
    );
  }, [uniqueDeckCards, selectedRuneSkillId]);

  const roleMeta = CHAMPION_ROLE_META[me.role];
  const subRoleMeta = me.subRole && me.subRole !== me.role ? CHAMPION_ROLE_META[me.subRole] : null;

  // Derived MOBA-style combat stats for the Backpack Status panel
  const effAtkPct = (me.attackBonusPct ?? 0) + (gearTotals.stats.attackPct ?? 0);
  const effMagicPct = gearTotals.stats.magicPct ?? 0;
  const effDefPct = (me.defenseBonusPct ?? 0) + (gearTotals.stats.defensePct ?? 0);
  const effCrit = (me.critChancePct ?? 0) + (gearTotals.stats.critChancePct ?? 0);
  const effLifesteal = (me.lifestealPct ?? 0) + (gearTotals.stats.lifestealPct ?? 0);
  const effDmgRed = gearTotals.stats.damageReductionPct ?? 0;

  const screenTitle =
    activeScreen === 'gear'
      ? 'Backpack'
      : activeScreen === 'runes'
        ? 'Rune'
        : deckSubTab === 'passive'
          ? 'Passive'
          : 'Deck & Skill';

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen bg-[#110D0C] text-[#EFE6D5] flex flex-col overflow-hidden select-none">
      {/* Full-Screen Custom Gothic Astrolabe Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/ui/bg-expedition.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,10,9,0.88) 0%, rgba(14,10,9,0.78) 55%, rgba(10,8,7,0.92) 100%)',
          }}
        />
      </div>

      {/* ============================================================
          SLIM FULL-SCREEN HEADER
          ============================================================ */}
      <header className="relative z-20 shrink-0 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 safe-x-pad safe-top-pad px-3 sm:px-6 h-11 sm:h-12 [@media(max-height:540px)]:h-9 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border border-[#6E5B43]/75 bg-[#1B1513] hover:border-[#F4D98B] text-[10.5px] sm:text-xs font-condensed font-bold uppercase tracking-[0.14em] text-[#F4D98B] cursor-pointer shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </button>
          <h1 className="font-condensed font-extrabold text-lg sm:text-2xl [@media(max-height:540px)]:text-base uppercase tracking-[0.12em] text-[#FFFDF7] truncate">
            {screenTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Quick-Switch Buttons ONLY when opened outside Battle (e.g. Dungeon Explore single Tas button) */}
          {!lockedTab && (
            <div className="flex items-center gap-1">
              {([
                { id: 'gear', label: 'Tas' },
                { id: 'runes', label: 'Rune' },
                { id: 'deck', label: 'Deck' },
              ] as const).map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setScreen(nav.id);
                    setBackpackSelection(null);
                    setRunePopupMode(null);
                  }}
                  className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-[2px] border text-[10px] sm:text-xs font-condensed font-bold uppercase tracking-[0.14em] cursor-pointer transition ${
                    activeScreen === nav.id
                      ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                      : 'border-[#5A4B3C]/70 bg-[#181311] text-[#C9BEAE] hover:border-[#C9A66B]'
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 font-mono text-[10px] sm:text-xs">
            <span className="px-2 py-0.5 rounded-[2px] border border-[#C9A66B]/55 bg-[#1B1510] text-[#FACC15] font-bold inline-flex items-center gap-1">
              <Coins className="w-3 h-3" />
              {me.gold}
            </span>
            <span className="px-2 py-0.5 rounded-[2px] border border-[#34D399]/50 bg-[#101C16] text-[#6EE7B7] font-bold">
              ✦ {me.essence ?? 0}
            </span>
          </div>
        </div>
      </header>

      {/* ============================================================
          VIEW 1: BACKPACK FULL SCREEN (WIREFRAME 1 + WIREFRAME 2 POPUP)
          ============================================================ */}
      {activeScreen === 'gear' && (
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto safe-x-pad safe-bottom-pad p-2.5 sm:p-5 [@media(max-height:540px)]:p-2 flex flex-col md:flex-row gap-3 sm:gap-5 [@media(max-height:540px)]:gap-2.5 overflow-hidden">
          {/* LEFT: FILTER BAR + 8-COL BACKPACK GRID */}
          <section className="flex-1 md:w-[54%] min-w-0 min-h-0 flex flex-col gap-2 [@media(max-height:540px)]:gap-1.5">
            {/* Filter Pills: All | Item | Phys | Magic | Deff | Rune */}
            <div className="shrink-0 flex flex-wrap items-center gap-1 sm:gap-1.5">
              {([
                { id: 'all', label: 'All' },
                { id: 'item', label: 'Item' },
                { id: 'phys', label: 'Phys' },
                { id: 'magic', label: 'Magic' },
                { id: 'deff', label: 'Deff' },
                { id: 'rune', label: 'Rune' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setBagFilter(f.id);
                    setBackpackSelection(null);
                  }}
                  className={`px-2.5 sm:px-3.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border font-condensed font-bold text-[10.5px] sm:text-xs [@media(max-height:540px)]:text-[10px] uppercase tracking-[0.14em] cursor-pointer transition ${
                    bagFilter === f.id
                      ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                      : 'border-[#5A4B3C]/75 bg-[#171210]/95 text-[#C9BEAE] hover:border-[#C9A66B]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* 8x6 Spatial Inventory Grid (Sword 1x3, Armor/Shield 2x2, Potion 1x2, Rune 1x1) */}
            <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/92 p-2 sm:p-3 [@media(max-height:540px)]:p-1.5 overflow-y-auto slim-scroll">
              {(() => {
                const spatialItems: SpatialBagItem[] = backpackEntries.map((entry) => {
                  if (entry.kind === 'item') {
                    return {
                      key: `item-${entry.itemId}`,
                      kind: 'item',
                      itemId: entry.itemId,
                      quantity: entry.quantity,
                    };
                  }
                  if (entry.kind === 'gear') {
                    return {
                      key: `gear-${entry.equipmentId}-${entry.bagIndex}`,
                      kind: 'gear',
                      equipmentId: entry.equipmentId,
                      bagIndex: entry.bagIndex,
                    };
                  }
                  return {
                    key: `rune-${entry.runeId}-${entry.runeIndex}`,
                    kind: 'rune',
                    runeId: entry.runeId,
                    runeIndex: entry.runeIndex,
                  };
                });

                const selectedSpatialKey =
                  backpackSelection?.source === 'bag'
                    ? backpackSelection.entry.kind === 'item'
                      ? `item-${backpackSelection.entry.itemId}`
                      : backpackSelection.entry.kind === 'gear'
                        ? `gear-${backpackSelection.entry.equipmentId}-${backpackSelection.entry.bagIndex}`
                        : `rune-${backpackSelection.entry.runeId}-${backpackSelection.entry.runeIndex}`
                    : null;

                return (
                  <SpatialGridPanel
                    items={spatialItems}
                    cols={8}
                    minRows={6}
                    selectedKey={selectedSpatialKey}
                    emptyLabel="Tas Kosong"
                    onSelect={(sp) => {
                      if (sp.kind === 'item') {
                        setBackpackSelection({
                          source: 'bag',
                          entry: { kind: 'item', itemId: sp.itemId, quantity: sp.quantity ?? 1 },
                        });
                      } else if (sp.kind === 'gear') {
                        setBackpackSelection({
                          source: 'bag',
                          entry: {
                            kind: 'gear',
                            equipmentId: sp.equipmentId,
                            bagIndex: sp.bagIndex ?? 0,
                          },
                        });
                      } else {
                        setBackpackSelection({
                          source: 'bag',
                          entry: {
                            kind: 'rune',
                            runeId: sp.runeId,
                            runeIndex: sp.runeIndex ?? 0,
                          },
                        });
                      }
                    }}
                  />
                );
              })()}
            </div>
          </section>

          {/* RIGHT: 6 VERTICAL EQUIPMENT SLOTS + HERO PORTRAIT CARD + STATUS PANEL */}
          <section className="relative md:w-[46%] min-w-0 min-h-0 flex gap-2 sm:gap-3 [@media(max-height:540px)]:gap-2 shrink-0 md:shrink">
            {/* Wireframe 2: Anchored Item Detail Popup appearing right to the LEFT of the 6 Equipment Slots! */}
            {backpackSelection && (() => {
              let title = '';
              let typeLabel = '';
              let goldVal = 0;
              let desc = '';
              let iconNode: React.ReactNode = null;
              let actionNodes: React.ReactNode = null;

              if (backpackSelection.source === 'equipped') {
                const eq = resolveEquipmentItem(backpackSelection.equipmentId);
                if (!eq) return null;
                title = eq.name;
                typeLabel = `${eq.category.toUpperCase()} · ${eq.tier.toUpperCase()} (Terpasang)`;
                goldVal = getEquipmentSellPrice(eq);
                const statTxt = formatEquipmentStatsSummary(eq.stats).join(' · ');
                desc = [statTxt, eq.uniquePassive ? `${eq.uniquePassive.name}: ${eq.uniquePassive.description}` : '']
                  .filter(Boolean)
                  .join('\n');
                iconNode = <EquipmentIcon item={eq} className="w-8 h-8" />;
                actionNodes = (
                  <>
                    {canManageGear && onUnequipGear && (
                      <button
                        type="button"
                        onClick={() => {
                          onUnequipGear(backpackSelection.slotIndex);
                          setBackpackSelection(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#C9A66B] bg-[#291E16] hover:bg-[#3A291D] font-condensed font-bold text-xs uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                      >
                        Lepas
                      </button>
                    )}
                    {atMerchant && onSellGear && (
                      <button
                        type="button"
                        onClick={() => {
                          onSellGear('equipped', backpackSelection.slotIndex);
                          setBackpackSelection(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#FACC15]/70 bg-[#2B2210] hover:bg-[#3C2F14] font-condensed font-bold text-xs uppercase tracking-wider text-[#FDE047] cursor-pointer"
                      >
                        Jual (+{goldVal}G)
                      </button>
                    )}
                  </>
                );
              } else if (backpackSelection.entry.kind === 'item') {
                const it = backpackSelection.entry;
                const meta = resolveExpeditionItemMeta(it.itemId);
                title = `${meta.name} (x${it.quantity})`;
                typeLabel = 'CONSUMABLE ITEM';
                goldVal = Math.max(15, Math.round((meta.price ?? 40) * 0.5));
                desc = meta.description;
                iconNode = renderItemIcon(it.itemId, 'w-7 h-7 text-[#F4D98B]');
                actionNodes = (
                  <>
                    <button
                      type="button"
                      disabled={!inBattle && it.itemId !== 'potion_crimson' && it.itemId !== 'elixir_regen'}
                      onClick={() => {
                        onUseItem(it.itemId);
                        if (it.quantity <= 1) setBackpackSelection(null);
                      }}
                      className="px-3 py-1 rounded-[2px] border border-[#4ADE80]/75 bg-[#132C1E] hover:bg-[#1B422D] font-condensed font-bold text-xs uppercase tracking-wider text-[#86EFAC] cursor-pointer disabled:opacity-45"
                    >
                      Pakai
                    </button>
                    {atMerchant && onSellItem && (
                      <button
                        type="button"
                        onClick={() => {
                          onSellItem(it.itemId);
                          if (it.quantity <= 1) setBackpackSelection(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#FACC15]/70 bg-[#2B2210] hover:bg-[#3C2F14] font-condensed font-bold text-xs uppercase tracking-wider text-[#FDE047] cursor-pointer"
                      >
                        Jual (+{goldVal}G)
                      </button>
                    )}
                  </>
                );
              } else if (backpackSelection.entry.kind === 'gear') {
                const ge = backpackSelection.entry;
                const eq = resolveEquipmentItem(ge.equipmentId);
                if (!eq) return null;
                title = eq.name;
                typeLabel = `${eq.category.toUpperCase()} · ${eq.tier.toUpperCase()}`;
                goldVal = getEquipmentSellPrice(eq);
                const statTxt = formatEquipmentStatsSummary(eq.stats).join(' · ');
                desc = [statTxt, eq.uniquePassive ? `${eq.uniquePassive.name}: ${eq.uniquePassive.description}` : '']
                  .filter(Boolean)
                  .join('\n');
                iconNode = <EquipmentIcon item={eq} className="w-8 h-8" />;
                actionNodes = (
                  <>
                    {canManageGear && onEquipGear && (
                      <button
                        type="button"
                        disabled={equippedIds.length >= MAX_EQUIPPED_GEAR_SLOTS}
                        onClick={() => {
                          onEquipGear(ge.equipmentId, ge.bagIndex);
                          setBackpackSelection(null);
                        }}
                        className="px-3 py-1 rounded-[2px] border border-[#C9A66B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-bold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-45"
                      >
                        Equip
                      </button>
                    )}
                    {atMerchant && onSellGear && (
                      <button
                        type="button"
                        onClick={() => {
                          onSellGear('bag', ge.bagIndex);
                          setBackpackSelection(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#FACC15]/70 bg-[#2B2210] hover:bg-[#3C2F14] font-condensed font-bold text-xs uppercase tracking-wider text-[#FDE047] cursor-pointer"
                      >
                        Jual (+{goldVal}G)
                      </button>
                    )}
                    {canManageGear && onShareGear && teammates.length > 0 && (
                      <div className="flex items-center gap-1">
                        {teammates.slice(0, 2).map((tm) => (
                          <button
                            key={tm.seatId}
                            type="button"
                            onClick={() => {
                              onShareGear(tm.seatId, ge.bagIndex);
                              setBackpackSelection(null);
                            }}
                            title={`Kirim ke ${tm.playerName}`}
                            className="px-2 py-1 rounded-[2px] border border-[#60A5FA]/65 bg-[#122230] hover:bg-[#1A3348] font-condensed font-bold text-[10px] uppercase text-[#BAE6FD] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Users className="w-3 h-3" />
                            {tm.playerName.slice(0, 6)}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
              } else {
                const re = backpackSelection.entry;
                const rm = resolveRuneMeta(re.runeId);
                const tier = getRuneTier(re.runeId);
                title = rm.name;
                typeLabel = `RUNE TIER ${tier} (${rm.shortTag})`;
                goldVal = tier * 45;
                desc = rm.description;
                iconNode = <Sparkles className="w-7 h-7" style={{ color: rm.color }} />;
                actionNodes = (
                  <>
                    {!lockedTab && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBagRuneIdx(re.runeIndex);
                          setScreen('runes');
                          setBackpackSelection(null);
                        }}
                        className="px-3 py-1 rounded-[2px] border border-[#C084FC]/80 bg-[#241430] hover:bg-[#331B45] font-condensed font-bold text-xs uppercase tracking-wider text-[#E9D5FF] cursor-pointer"
                      >
                        Pasang di Rune
                      </button>
                    )}
                    {atMerchant && onSellRune && (
                      <button
                        type="button"
                        onClick={() => {
                          onSellRune(re.runeId, re.runeIndex);
                          setBackpackSelection(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#FACC15]/70 bg-[#2B2210] hover:bg-[#3C2F14] font-condensed font-bold text-xs uppercase tracking-wider text-[#FDE047] cursor-pointer"
                      >
                        Jual (+{goldVal}G)
                      </button>
                    )}
                  </>
                );
              }

              return (
                <div className="fixed md:absolute inset-x-3 bottom-3 md:inset-x-auto md:bottom-auto md:right-[calc(100%+12px)] md:top-1/2 md:-translate-y-1/2 z-40 md:w-[310px] bg-[#161210]/98 border border-[#C9A66B] rounded-[2px] p-3 shadow-[0_16px_42px_rgba(0,0,0,0.92)] space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 shrink-0 rounded-[2px] border border-[#C9A66B]/70 bg-[#1D1614] flex items-center justify-center">
                      {iconNode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-wide text-[#FFFDF7] leading-tight">
                          {title}
                        </div>
                        <button
                          type="button"
                          onClick={() => setBackpackSelection(null)}
                          className="text-[#C9A66B] hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-[10px] font-condensed font-bold uppercase tracking-wider text-[#C9A66B] mt-0.5">
                        {typeLabel}
                      </div>
                      <div className="text-[10.5px] font-mono text-[#FACC15] mt-0.5">
                        Gold: {goldVal}G
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#EFE6D5]/88 leading-snug whitespace-pre-line border-t border-white/10 pt-2">
                    {desc}
                  </p>
                  {actionNodes && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">{actionNodes}</div>
                  )}
                </div>
              );
            })()}

            {/* Vertical Column of 6 Equipped Gear Slots */}
            <div className="shrink-0 flex flex-col justify-between gap-1.5 [@media(max-height:540px)]:gap-1">
              {Array.from({ length: MAX_EQUIPPED_GEAR_SLOTS }, (_, slotIdx) => {
                const eqId = equippedIds[slotIdx];
                const eq = eqId ? resolveEquipmentItem(eqId) : null;
                const isSelected =
                  backpackSelection?.source === 'equipped' &&
                  backpackSelection.slotIndex === slotIdx;

                return (
                  <button
                    key={`eq-slot-${slotIdx}`}
                    type="button"
                    onClick={() => {
                      if (eq && eqId) {
                        setBackpackSelection({
                          source: 'equipped',
                          slotIndex: slotIdx,
                          equipmentId: eqId,
                        });
                      }
                    }}
                    title={eq ? eq.name : `Slot Equipment ${slotIdx + 1} (Kosong)`}
                    style={{ borderColor: isSelected ? '#FFFDF7' : eq ? eq.color : undefined }}
                    className={`w-11 h-11 sm:w-14 sm:h-14 [@media(max-height:540px)]:w-9 [@media(max-height:540px)]:h-9 rounded-[2px] border flex items-center justify-center cursor-pointer transition ${
                      isSelected
                        ? 'border-2 bg-[#2C2017] shadow-[2px_2px_0_#000]'
                        : eq
                          ? 'bg-[#1B1513] hover:brightness-125'
                          : 'border-[#5A4B3C]/65 bg-[#14100E]/90 text-[#6E6256]'
                    }`}
                  >
                    {eq ? (
                      <EquipmentIcon item={eq} className="w-7 h-7 sm:w-8 sm:h-8" />
                    ) : (
                      <span className="font-condensed font-bold text-[9px] uppercase">Slot</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right Stack: Portrait/Name/Role/PWR (Top) + Status Stats (Bottom) */}
            <div className="flex-1 min-w-0 flex flex-col gap-2 sm:gap-3 [@media(max-height:540px)]:gap-1.5 overflow-hidden">
              {/* Top: Hero Identity Card */}
              <div className="shrink-0 rounded-[2px] border border-[#C9A66B]/65 bg-[#161210]/95 p-2.5 sm:p-3.5 [@media(max-height:540px)]:p-2 flex items-center gap-3">
                <div className="w-12 h-12 sm:w-16 sm:h-16 [@media(max-height:540px)]:w-10 [@media(max-height:540px)]:h-10 rounded-[2px] border border-[#C9A66B]/80 bg-[#0E0B0A] overflow-hidden shrink-0">
                  {me.artUrl ? (
                    <img
                      src={me.artUrl}
                      alt={me.championName}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#C9A66B]/40">
                      <Crown className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-gothic text-base sm:text-xl [@media(max-height:540px)]:text-sm text-[#FFFDF7] leading-tight truncate">
                    {me.championName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] sm:text-xs font-condensed font-bold uppercase tracking-wider">
                    <span style={{ color: roleMeta?.color ?? '#F4D98B' }}>
                      {roleMeta?.label ?? me.role}
                      {subRoleMeta ? ` / ${subRoleMeta.label}` : ''}
                    </span>
                    <span className="text-[#C9A66B]">·</span>
                    <span className="font-mono text-[#F4D98B]">
                      PWR {Math.max(me.physicalAttack, me.magicPower).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom: Combat Status Panel */}
              <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/95 p-2.5 sm:p-3.5 [@media(max-height:540px)]:p-2 flex flex-col overflow-y-auto slim-scroll">
                <div className="font-condensed font-bold text-xs sm:text-sm uppercase tracking-[0.16em] text-[#E6D6B8] border-b border-[#C9A66B]/25 pb-1 mb-2 shrink-0">
                  Status
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] sm:text-xs">
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">HP</span>
                    <span className="font-mono text-[#86EFAC] font-bold">
                      {me.hp.toLocaleString('id-ID')}/{me.maxHp.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Mana Max</span>
                    <span className="font-mono text-[#F4D98B] font-bold">{me.maxEnergy} EN</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Phys ATK</span>
                    <span className="font-mono text-[#FCA5A5] font-bold">
                      {me.physicalAttack.toLocaleString('id-ID')}
                      {effAtkPct > 0 ? ` (+${effAtkPct}%)` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Magic PWR</span>
                    <span className="font-mono text-[#93C5FD] font-bold">
                      {me.magicPower.toLocaleString('id-ID')}
                      {effMagicPct > 0 ? ` (+${effMagicPct}%)` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Armor</span>
                    <span className="font-mono text-[#E6D6B8] font-bold">
                      {me.armor.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Magic Res</span>
                    <span className="font-mono text-[#C4B5FD] font-bold">
                      {me.magicResist.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Crit Rate</span>
                    <span className="font-mono text-[#FACC15] font-bold">{effCrit}%</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-1">
                    <span className="text-[#A89E8E]">Lifesteal</span>
                    <span className="font-mono text-[#FDA4AF] font-bold">{effLifesteal}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A89E8E]">Bonus Def</span>
                    <span className="font-mono text-[#93C5FD] font-bold">+{effDefPct}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A89E8E]">DMG Red</span>
                    <span className="font-mono text-[#86EFAC] font-bold">{effDmgRed}%</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ============================================================
          VIEW 2: RUNE FULL SCREEN (WIREFRAME 3: 6-COL RUNE GRID | SKILL LIST | DIAMOND RUNE TREE)
          ============================================================ */}
      {activeScreen === 'runes' && (() => {
        const activeSkill = resolvedRuneSkill?.card ?? null;
        const slotInfo = activeSkill ? getCardRuneSlotTier(activeSkill) : { maxSlots: 1, label: 'Biasa' };
        const installedRunes = activeSkill?.runes ?? [];
        const safeSocketIdx = Math.min(selectedSocketIdx, Math.max(0, slotInfo.maxSlots - 1));
        const installedAtSocket = installedRunes[safeSocketIdx] ?? null;
        const selectedBagRuneId =
          selectedBagRuneIdx !== null ? bagRunes[selectedBagRuneIdx] ?? null : null;

        // Evolution preview branch (3 tiers for the currently focused rune)
        const focusRuneId = installedAtSocket ?? selectedBagRuneId;
        const tier2Id = focusRuneId ? getUpgradedRuneId(focusRuneId) : null;
        const tier3Id = tier2Id ? getUpgradedRuneId(tier2Id) : null;
        const branchRunes = [focusRuneId, tier2Id, tier3Id];

        const sameBagRuneCount = selectedBagRuneId
          ? bagRunes.filter((r) => r === selectedBagRuneId).length
          : 0;

        // Validated combine selection (2 or 3 bag runes -> exclusive Craft-Only Rune)
        const validCombineIndices = combineIndices.filter(
          (i) => i >= 0 && i < bagRunes.length && !getCraftedRuneMeta(bagRunes[i])
        );
        const selectedCombineIds = validCombineIndices.map((i) => bagRunes[i]);
        const matchedCombineRecipe = findRuneCombineRecipe(selectedCombineIds);
        const matchedCraftMeta = matchedCombineRecipe
          ? resolveRuneMeta(matchedCombineRecipe.resultRuneId)
          : null;

        // Helper: find matching bag indices for a recipe (for 1-click auto-pick & 1-click direct craft!)
        const findBagIndicesForRecipe = (ingredients: ChampionRuneId[]): number[] | null => {
          const picked: number[] = [];
          const used = new Set<number>();
          for (const req of ingredients) {
            const foundIdx = bagRunes.findIndex(
              (rId, i) => !used.has(i) && !getCraftedRuneMeta(rId) && getBaseRuneId(rId) === req
            );
            if (foundIdx < 0) return null;
            used.add(foundIdx);
            picked.push(foundIdx);
          }
          return picked;
        };

        const readyCraftableCount = CHAMPION_RUNE_RECIPES.filter((rec) =>
          Boolean(findBagIndicesForRecipe(rec.ingredients))
        ).length;

        return (
          <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto safe-x-pad safe-bottom-pad p-2.5 sm:p-5 [@media(max-height:540px)]:p-2 grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-4 overflow-hidden">
            {/* COL 1 (4 cols): 6-Column Rune Inventory Grid + Craft-Only Combine Tray */}
            <section className="md:col-span-4 min-h-0 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1.5 shrink-0">
                <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B]">
                  Rune ({bagRunes.length})
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRuneCombineMode(false);
                      setShowRecipeBook(false);
                    }}
                    className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-condensed font-bold uppercase tracking-wider cursor-pointer transition ${
                      !runeCombineMode && !showRecipeBook
                        ? 'border-[#F4D98B] bg-[#302016] text-[#FFFDF7]'
                        : 'border-[#4A3E33] bg-[#14100E] text-[#A89E8E] hover:text-[#FFFDF7]'
                    }`}
                  >
                    Pasang
                  </button>
                  {onCombineRunes && (
                    <button
                      type="button"
                      onClick={() => {
                        setRuneCombineMode(true);
                        setShowRecipeBook(false);
                      }}
                      className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-condensed font-bold uppercase tracking-wider cursor-pointer transition ${
                        runeCombineMode && !showRecipeBook
                          ? 'border-[#C9A66B] bg-[#5C1515] text-[#FFFDF7] shadow-[2px_2px_0_#000]'
                          : 'border-[#5C3A36] bg-[#1B1212] text-[#E6C9A2] hover:border-[#C9A66B]'
                      }`}
                    >
                      Combine
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRecipeBook((v) => !v)}
                    className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-condensed font-bold uppercase tracking-wider cursor-pointer transition ${
                      showRecipeBook
                        ? 'border-[#F4D98B] bg-[#2C220D] text-[#F4D98B] shadow-[2px_2px_0_#000]'
                        : readyCraftableCount > 0
                          ? 'border-[#7DA87B] bg-[#1A2B20] text-[#CFE3CC]'
                          : 'border-[#4A3E33] bg-[#14100E] text-[#C9A66B] hover:border-[#F4D98B]'
                    }`}
                  >
                    {readyCraftableCount > 0 ? `Siap Craft (${readyCraftableCount})` : 'Resep'}
                  </button>
                </div>
              </div>

              {showRecipeBook ? (
                <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/95 p-2 overflow-y-auto slim-scroll space-y-1.5">
                  <div className="text-[10px] font-condensed uppercase tracking-wider text-[#FDE047] pb-1 border-b border-[#C9A66B]/30">
                    Resep Craft-Only (Hanya dari Combine 2 / 3 Rune)
                  </div>
                  {CHAMPION_RUNE_RECIPES.map((rec) => {
                    const resMeta = resolveRuneMeta(rec.resultRuneId);
                    const autoIndices = findBagIndicesForRecipe(rec.ingredients);
                    const canCraft = Boolean(autoIndices && onCombineRunes);
                    return (
                      <div
                        key={rec.id}
                        className={`rounded-[2px] border p-2 transition ${
                          canCraft
                            ? 'border-[#7DA87B]/80 bg-[#18241C]'
                            : 'border-[#3E342B] bg-[#171311]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: resMeta.color }} />
                            <span
                              className="font-condensed font-bold text-xs uppercase truncate"
                              style={{ color: resMeta.color }}
                            >
                              {resMeta.name}
                            </span>
                            <span className="text-[8.5px] font-mono px-1 py-0.2 rounded-[2px] border border-[#C9A66B]/40 text-[#F4D98B] shrink-0">
                              {rec.ingredients.length}R
                            </span>
                          </div>
                          {canCraft && autoIndices && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onCombineRunes?.(autoIndices);
                                  setCombineIndices([]);
                                }}
                                className="px-2 py-0.5 rounded-[2px] border border-[#FACC15] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-extrabold text-[10px] uppercase text-[#FEF08A] cursor-pointer"
                              >
                                Craft!
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCombineIndices(autoIndices);
                                  setRuneCombineMode(true);
                                  setShowRecipeBook(false);
                                }}
                                className="px-1.5 py-0.5 rounded-[2px] border border-[#7DA87B] bg-[#1D3326] hover:bg-[#264232] font-condensed font-bold text-[10px] uppercase text-[#DCECD9] cursor-pointer"
                              >
                                Pilih
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {rec.ingredients.map((ingId, idx) => {
                            const ingMeta = resolveRuneMeta(ingId);
                            const owned = bagRunes.some(
                              (b) => !getCraftedRuneMeta(b) && getBaseRuneId(b) === ingId
                            );
                            return (
                              <span
                                key={`${rec.id}-ing-${idx}`}
                                className={`text-[9px] font-mono px-1.5 py-0.5 rounded-[2px] border ${
                                  owned
                                    ? 'border-[#7DA87B]/65 bg-[#16241B] text-[#CFE3CC]'
                                    : 'border-[#3B322A] bg-[#100D0C] text-[#A89E8E]'
                                }`}
                              >
                                {ingMeta.name.replace(' Rune', '')}
                              </span>
                            );
                          })}
                        </div>
                        <p className="text-[9.5px] text-[#EFE6D5]/75 leading-snug mt-1">
                          {resMeta.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/92 p-2 overflow-y-auto slim-scroll">
                    <div className="grid grid-cols-6 gap-1.5">
                      {Array.from({ length: Math.max(30, Math.ceil(bagRunes.length / 6) * 6) }, (_, idx) => {
                        const rId = bagRunes[idx];
                        if (!rId) {
                          return (
                            <div
                              key={`rune-empty-${idx}`}
                              className="aspect-square rounded-[2px] border border-[#352C24]/75 bg-[#0F0C0B]/85"
                            />
                          );
                        }
                        const rm = resolveRuneMeta(rId);
                        const isCrafted = Boolean(rm.craftOnly);
                        const combineSlotNum = validCombineIndices.indexOf(idx);
                        const inCombine = runeCombineMode && combineSlotNum >= 0;
                        const selected = runeCombineMode ? inCombine : selectedBagRuneIdx === idx;
                        return (
                          <button
                            key={`bag-rune-${rId}-${idx}`}
                            type="button"
                            onClick={() => {
                              if (runeCombineMode) {
                                if (isCrafted) return;
                                setCombineIndices((prev) => {
                                  if (prev.includes(idx)) return prev.filter((i) => i !== idx);
                                  if (prev.length >= 3) return prev;
                                  return [...prev, idx];
                                });
                              } else {
                                setSelectedBagRuneIdx(idx);
                                setRunePopupMode('rune');
                              }
                            }}
                            title={
                              runeCombineMode && isCrafted
                                ? `${rm.name} (Craft-Only — tidak bisa digabung lagi)`
                                : rm.name
                            }
                            style={{ borderColor: selected ? '#FFFDF7' : `${rm.color}AA` }}
                            className={`relative aspect-square rounded-[2px] border bg-[#191413] flex flex-col items-center justify-center transition ${
                              runeCombineMode && isCrafted
                                ? 'opacity-35 cursor-not-allowed'
                                : 'cursor-pointer'
                            } ${
                              selected
                                ? 'border-2 shadow-[2px_2px_0_#000] scale-105'
                                : 'hover:brightness-125'
                            }`}
                          >
                            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: rm.color }} />
                            <span
                              className="font-mono text-[8px] font-bold leading-none mt-0.5"
                              style={{ color: rm.color }}
                            >
                              {isCrafted ? `C·T${getRuneTier(rId)}` : `T${getRuneTier(rId)}`}
                            </span>
                            {inCombine && (
                              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-[2px] bg-[#8B1A1A] border border-[#F4D98B] text-[#FFFDF7] font-mono text-[9px] font-bold flex items-center justify-center shadow-[1px_1px_0_#000]">
                                {combineSlotNum + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Combine Craft Tray when Combine Mode is active */}
                  {runeCombineMode && onCombineRunes && (
                    <div className="shrink-0 rounded-[2px] border border-[#C9A66B]/75 bg-[#1B1211]/95 p-2 space-y-1.5 shadow-[2px_2px_0_#000]">
                      <div className="flex items-center justify-between text-[10px] font-condensed uppercase tracking-wider">
                        <span className="text-[#F4D98B] font-bold">
                          Combine Craft ({validCombineIndices.length}/3 Rune)
                        </span>
                        {validCombineIndices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCombineIndices([])}
                            className="text-[9.5px] font-mono text-[#A89E8E] hover:text-[#FFFDF7] cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2].map((slot) => {
                          const bIdx = validCombineIndices[slot];
                          const rId = bIdx !== undefined ? bagRunes[bIdx] : null;
                          const rm = rId ? resolveRuneMeta(rId) : null;
                          return (
                            <div
                              key={`comb-slot-${slot}`}
                              style={{ borderColor: rm ? rm.color : undefined }}
                              className={`flex-1 min-w-0 px-1.5 py-1 rounded-[2px] border text-center ${
                                rm
                                  ? 'bg-[#261816]'
                                  : 'border-[#3E332B] bg-[#120E0D] text-[#7A6F64]'
                              }`}
                            >
                              <div
                                className="font-condensed font-bold text-[10px] uppercase truncate"
                                style={{ color: rm ? rm.color : undefined }}
                              >
                                {rm ? rm.name.replace(' Rune', '') : `Slot ${slot + 1}`}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {matchedCraftMeta ? (
                        <div className="rounded-[2px] border border-[#C9A66B] bg-[#261C0D] p-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="font-condensed font-extrabold text-xs uppercase truncate"
                              style={{ color: matchedCraftMeta.color }}
                            >
                              {matchedCraftMeta.name}
                            </div>
                            <div className="text-[9.5px] text-[#EFE6D5]/80 line-clamp-1">
                              {matchedCraftMeta.description}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onCombineRunes(validCombineIndices);
                              setCombineIndices([]);
                            }}
                            className="px-2.5 py-1.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-extrabold text-[11px] uppercase tracking-wider text-[#FFFDF7] cursor-pointer shrink-0 shadow-[2px_2px_0_#000]"
                          >
                            Craft!
                          </button>
                        </div>
                      ) : (
                        <div className="text-[10px] text-[#C9A66B]/85 font-quill italic">
                          Pilih 2 atau 3 Rune yang cocok — atau buka tab <strong className="text-[#FDE047] not-italic">Resep</strong> untuk lihat kombinasi Craft-Only.
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* COL 2 (3 cols): Vertical Skill List */}
            <section className="md:col-span-3 min-h-0 flex flex-col gap-1.5">
              <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B] shrink-0">
                Skill ({uniqueDeckCards.length})
              </div>
              <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/92 p-2 overflow-y-auto slim-scroll space-y-1.5">
                {uniqueDeckCards.map(({ card, count }) => {
                  const active = activeSkill?.id === card.id;
                  const sTier = getCardRuneSlotTier(card);
                  const used = (card.runes ?? []).length;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        setSelectedRuneSkillId(card.id);
                        setSelectedSocketIdx(0);
                      }}
                      className={`w-full text-left p-2 rounded-[2px] border flex items-center gap-2 cursor-pointer transition ${
                        active
                          ? 'border-[#F4D98B] bg-[#291C16]'
                          : 'border-[#4A3E33]/70 bg-[#181311] hover:border-[#C9A66B]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-[2px] overflow-hidden border border-[#C9A66B]/50 bg-[#0D0A09] shrink-0">
                        <img
                          src={getCardArt(card)}
                          alt={card.name}
                          style={getSkillArtImgStyle(card)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-condensed font-bold text-xs sm:text-sm uppercase text-[#FFFDF7] truncate leading-tight">
                          {card.name}
                        </div>
                        <div className="flex items-center justify-between text-[9.5px] font-mono text-[#C9A66B] mt-0.5">
                          <span>
                            {getEffectiveCardCost(card)} EN · x{count}
                          </span>
                          <span>
                            Rune {used}/{sTier.maxSlots}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* COL 3 (5 cols): Diamond Rune Tree + Switch/Unequip + Skill Box */}
            <section className="relative md:col-span-5 min-h-0 rounded-[2px] border border-[#C9A66B]/65 bg-[#15110F]/95 p-3 sm:p-4 flex flex-col justify-between overflow-hidden">
              {/* Top Row: Switch / Unequip buttons (Left) + Active Skill Icon Box (Right) */}
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div className="space-y-1.5">
                  <div className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-wider text-[#FFFDF7]">
                    {activeSkill?.name ?? 'Pilih Skill'}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={
                        !activeSkill ||
                        !selectedBagRuneId ||
                        selectedBagRuneIdx === null ||
                        installedRunes.length >= slotInfo.maxSlots
                      }
                      onClick={() => {
                        if (activeSkill && selectedBagRuneId && selectedBagRuneIdx !== null) {
                          onSocketInventoryRune(selectedBagRuneId, activeSkill.id, selectedBagRuneIdx);
                          setSelectedBagRuneIdx(null);
                          setRunePopupMode(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-[2px] border border-[#C9A66B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-bold text-[10.5px] sm:text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      Switch / Pasang
                    </button>
                    {onUnsocketRune && (
                      <button
                        type="button"
                        disabled={!activeSkill || !installedAtSocket}
                        onClick={() => {
                          if (activeSkill && installedAtSocket) {
                            onUnsocketRune(activeSkill.id, safeSocketIdx);
                          }
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#6E5B43] bg-[#1E1714] hover:border-[#FCA5A5] font-condensed font-bold text-[10.5px] sm:text-xs uppercase tracking-wider text-[#E6D6B8] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Unequip
                      </button>
                    )}
                    {onFuseRunes && selectedBagRuneId && sameBagRuneCount >= 2 && getUpgradedRuneId(selectedBagRuneId) && (
                      <button
                        type="button"
                        onClick={() => {
                          onFuseRunes(selectedBagRuneId);
                          setSelectedBagRuneIdx(null);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[#FACC15] bg-[#2D210E] hover:bg-[#3F2E12] font-condensed font-bold text-[10.5px] sm:text-xs uppercase tracking-wider text-[#FDE047] cursor-pointer"
                      >
                        Upgrade (2→1)
                      </button>
                    )}
                  </div>
                </div>

                {/* Top-Right Active Skill Box (Click to view Skill Detail Popup!) */}
                {activeSkill && (
                  <button
                    type="button"
                    onClick={() => setRunePopupMode((m) => (m === 'skill' ? null : 'skill'))}
                    title="Klik untuk detail Skill"
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-[2px] border-2 border-[#C9A66B] hover:border-[#FFFDF7] bg-[#0E0B0A] overflow-hidden shrink-0 cursor-pointer transition"
                  >
                    <img
                      src={getCardArt(activeSkill)}
                      alt={activeSkill.name}
                      style={getSkillArtImgStyle(activeSkill)}
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}
              </div>

              {/* Center: Connected Diamond Rune Tree (3 Sockets Left -> 3 Evolution Branch Nodes Right) */}
              <div className="relative flex-1 min-h-0 flex items-center justify-center my-2">
                <div className="relative w-full max-w-[360px] h-full max-h-[270px] flex items-center justify-between px-4 sm:px-8">
                  {/* Connecting Tree Lines SVG */}
                  <svg
                    viewBox="0 0 320 220"
                    className="pointer-events-none absolute inset-0 w-full h-full"
                    preserveAspectRatio="none"
                  >
                    {/* Vertical left socket spine */}
                    <line x1="68" y1="36" x2="68" y2="184" stroke="#C9A66B" strokeWidth="1.5" opacity="0.55" />
                    {/* Horizontal branch from center socket to right 3 evolution nodes */}
                    <line x1="88" y1="110" x2="155" y2="110" stroke="#C9A66B" strokeWidth="1.5" opacity="0.65" />
                    <line x1="155" y1="110" x2="242" y2="36" stroke="#C9A66B" strokeWidth="1.5" opacity="0.55" />
                    <line x1="155" y1="110" x2="242" y2="110" stroke="#C9A66B" strokeWidth="1.5" opacity="0.65" />
                    <line x1="155" y1="110" x2="242" y2="184" stroke="#C9A66B" strokeWidth="1.5" opacity="0.55" />
                  </svg>

                  {/* Left Column: 3 Diamond Skill Rune Sockets */}
                  <div className="relative z-10 flex flex-col justify-between h-full py-2">
                    {[0, 1, 2].map((sIdx) => {
                      const unlocked = sIdx < slotInfo.maxSlots;
                      const rId = installedRunes[sIdx] ?? null;
                      const rm = rId ? resolveRuneMeta(rId) : null;
                      const isSel = safeSocketIdx === sIdx;
                      return (
                        <button
                          key={`sock-${sIdx}`}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            setSelectedSocketIdx(sIdx);
                            if (rId) setRunePopupMode('rune');
                          }}
                          title={
                            !unlocked
                              ? 'Slot terkunci (khusus kartu Langka/Unik)'
                              : rm
                                ? rm.name
                                : `Slot Rune ${sIdx + 1} (Kosong)`
                          }
                          style={{
                            borderColor: isSel ? '#FFFDF7' : rm ? rm.color : undefined,
                          }}
                          className={`w-11 h-11 sm:w-12 sm:h-12 rotate-45 rounded-[2px] border flex items-center justify-center transition ${
                            !unlocked
                              ? 'border-[#3A3129] bg-[#0F0C0B] opacity-45 cursor-not-allowed'
                              : isSel
                                ? 'border-2 bg-[#2B1D16] shadow-[2px_2px_0_#000] cursor-pointer scale-110'
                                : 'border-[#C9A66B]/75 bg-[#1A1412] hover:border-[#F4D98B] cursor-pointer'
                          }`}
                        >
                          <span className="-rotate-45 flex flex-col items-center justify-center">
                            {!unlocked ? (
                              <Lock className="w-3.5 h-3.5 text-[#7A6E60]" />
                            ) : rm ? (
                              <>
                                <Sparkles className="w-4 h-4" style={{ color: rm.color }} />
                                <span
                                  className="font-mono text-[7px] font-bold leading-none"
                                  style={{ color: rm.color }}
                                >
                                  {rm.shortTag}
                                </span>
                              </>
                            ) : (
                              <span className="font-condensed font-bold text-[9px] uppercase text-[#C9A66B]/75">
                                Rune
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Column: 3 Diamond Tier/Evolution Preview Nodes */}
                  <div className="relative z-10 flex flex-col justify-between h-full py-2">
                    {branchRunes.map((bId, bIdx) => {
                      const rm = bId ? resolveRuneMeta(bId) : null;
                      return (
                        <div
                          key={`branch-${bIdx}`}
                          title={rm ? `${rm.name}: ${rm.description}` : `Tier ${bIdx + 1}`}
                          style={{ borderColor: rm ? `${rm.color}BB` : undefined }}
                          className={`w-11 h-11 sm:w-12 sm:h-12 rotate-45 rounded-[2px] border flex items-center justify-center ${
                            rm ? 'bg-[#1B1522]' : 'border-[#4A3E33]/65 bg-[#120E0D]'
                          }`}
                        >
                          <span className="-rotate-45 flex flex-col items-center justify-center">
                            {rm ? (
                              <>
                                <Sparkles className="w-3.5 h-3.5" style={{ color: rm.color }} />
                                <span
                                  className="font-mono text-[7.5px] font-bold leading-none"
                                  style={{ color: rm.color }}
                                >
                                  T{bIdx + 1}
                                </span>
                              </>
                            ) : (
                              <span className="font-condensed font-bold text-[8.5px] uppercase text-[#6E6256]">
                                T{bIdx + 1}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Compact Detail Popup (matches Wireframe 3 Right Side: Rune Popup / Skill Popup) */}
              {runePopupMode === 'rune' && focusRuneId && (() => {
                const rm = resolveRuneMeta(focusRuneId);
                const tier = getRuneTier(focusRuneId);
                return (
                  <div className="shrink-0 rounded-[2px] border border-[#C9A66B]/85 bg-[#120E0D]/98 p-2.5 flex items-start gap-2.5">
                    <div
                      className="w-10 h-10 rounded-[2px] border flex items-center justify-center shrink-0 bg-[#1B1522]"
                      style={{ borderColor: rm.color }}
                    >
                      <Sparkles className="w-5 h-5" style={{ color: rm.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-condensed font-extrabold text-xs sm:text-sm uppercase text-[#FFFDF7] truncate">
                          {rm.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRunePopupMode(null)}
                          className="text-[#C9A66B] hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[9.5px] font-mono text-[#C9A66B]">
                        Tier {tier} · {rm.shortTag} · Gold {tier * 45}G
                      </div>
                      <p className="text-[10.5px] text-[#EFE6D5]/85 leading-snug mt-0.5">
                        {rm.description}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {runePopupMode === 'skill' && activeSkill && (
                <div className="shrink-0 rounded-[2px] border border-[#C9A66B]/85 bg-[#120E0D]/98 p-2.5 flex items-start gap-2.5">
                  <div className="w-10 h-10 rounded-[2px] border border-[#C9A66B]/70 overflow-hidden shrink-0">
                    <img
                      src={getCardArt(activeSkill)}
                      alt={activeSkill.name}
                      style={getSkillArtImgStyle(activeSkill)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-condensed font-extrabold text-xs sm:text-sm uppercase text-[#FFFDF7] truncate">
                        {activeSkill.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRunePopupMode(null)}
                        className="text-[#C9A66B] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[9.5px] font-mono text-[#C9A66B]">
                      Rune: {installedRunes.length}/{slotInfo.maxSlots} · {activeSkill.category.toUpperCase()} · {getEffectiveCardCost(activeSkill)} EN
                    </div>
                    <div className="text-[10.5px] text-[#EFE6D5]/85 leading-snug mt-0.5">
                      <SkillDescriptionRich card={activeSkill} role={me.role} />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </main>
        );
      })()}

      {/* ============================================================
          VIEW 3: DECK & PASSIVE FULL SCREEN (WIREFRAME 4: IDENTICAL 2-COL LAYOUT)
          ============================================================ */}
      {activeScreen === 'deck' && (() => {
        const listLen = deckSubTab === 'skill' ? uniqueDeckCards.length : passiveEntries.length;
        const safeIdx = Math.min(selectedDeckIndex, Math.max(0, listLen - 1));
        const selectedSkillEntry = deckSubTab === 'skill' ? uniqueDeckCards[safeIdx] ?? null : null;
        const selectedPassiveEntry = deckSubTab === 'passive' ? passiveEntries[safeIdx] ?? null : null;

        return (
          <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto safe-x-pad safe-bottom-pad p-2.5 sm:p-5 [@media(max-height:540px)]:p-2 flex flex-col md:flex-row gap-3 sm:gap-5 overflow-hidden">
            {/* LEFT COLUMN: Vertical List of Skills OR Passives */}
            <section className="md:w-[44%] min-w-0 min-h-0 flex-1 md:flex-none flex flex-col rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/92 p-2.5 sm:p-3 overflow-y-auto slim-scroll gap-1.5 sm:gap-2">
              {deckSubTab === 'skill' ? (
                uniqueDeckCards.map(({ card, count }, idx) => {
                  const active = idx === safeIdx;
                  const costMeta = CHAMPION_COST_META[card.costType ?? 'mana'];
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setSelectedDeckIndex(idx)}
                      className={`w-full text-left px-3 py-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 cursor-pointer transition ${
                        active
                          ? 'border-[#F4D98B] bg-[#291C16] shadow-[2px_2px_0_#000]'
                          : 'border-[#4A3E33]/75 bg-[#181311] hover:border-[#C9A66B]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-[2px] border border-[#C9A66B]/55 overflow-hidden shrink-0 bg-[#0D0A09]">
                          <img
                            src={getCardArt(card)}
                            alt={card.name}
                            style={getSkillArtImgStyle(card)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-condensed font-bold text-sm sm:text-base uppercase text-[#FFFDF7] truncate leading-tight">
                            {card.name}
                          </div>
                          <div className="text-[10px] font-mono text-[#C9A66B]">
                            {card.category.toUpperCase()} · x{count}
                            {(card.runes?.length ?? 0) > 0 ? ` · ${card.runes!.length} Rune` : ''}
                          </div>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-[2px] border font-mono text-[10px] font-bold shrink-0 ${costMeta.bgCls}`}>
                        {card.isXCost ? `X ${costMeta.shortUnit}` : `${getEffectiveCardCost(card)} ${costMeta.shortUnit}`}
                      </span>
                    </button>
                  );
                })
              ) : (
                passiveEntries.map((ps, idx) => {
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={ps.id}
                      type="button"
                      onClick={() => setSelectedDeckIndex(idx)}
                      className={`w-full text-left px-3 py-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 cursor-pointer transition ${
                        active
                          ? 'border-[#F4D98B] bg-[#291C16] shadow-[2px_2px_0_#000]'
                          : 'border-[#4A3E33]/75 bg-[#181311] hover:border-[#C9A66B]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 bg-[#1B1418]"
                          style={{ borderColor: `${ps.color}99` }}
                        >
                          <BookOpen className="w-4 h-4" style={{ color: ps.color }} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-condensed font-bold text-sm sm:text-base uppercase text-[#FFFDF7] truncate leading-tight">
                            {ps.name}
                          </div>
                          <div
                            className="text-[10px] font-condensed font-bold uppercase tracking-wider"
                            style={{ color: ps.color }}
                          >
                            {ps.tag}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </section>

            {/* RIGHT COLUMN: Top Filter Bar (SKILL / PASSIVE) + Detail Panel */}
            <section className="md:flex-1 min-w-0 min-h-0 flex flex-col gap-2 sm:gap-2.5 overflow-hidden">
              {/* Top Filter Bar matching Wireframe 4 */}
              <div className="shrink-0 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDeckSubTab('skill');
                    setSelectedDeckIndex(0);
                  }}
                  className={`py-1.5 sm:py-2 rounded-[2px] border font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-[0.16em] cursor-pointer transition ${
                    deckSubTab === 'skill'
                      ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                      : 'border-[#5A4B3C]/75 bg-[#171210]/95 text-[#C9BEAE] hover:border-[#C9A66B]'
                  }`}
                >
                  Skill ({uniqueDeckCards.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeckSubTab('passive');
                    setSelectedDeckIndex(0);
                  }}
                  className={`py-1.5 sm:py-2 rounded-[2px] border font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-[0.16em] cursor-pointer transition ${
                    deckSubTab === 'passive'
                      ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                      : 'border-[#5A4B3C]/75 bg-[#171210]/95 text-[#C9BEAE] hover:border-[#C9A66B]'
                  }`}
                >
                  Passive ({passiveEntries.length})
                </button>
              </div>

              {/* Detail Panel (Identical structure for Skill & Passive) */}
              <div className="flex-1 min-h-0 rounded-[2px] border border-[#C9A66B]/70 bg-[#15110F]/95 p-4 sm:p-6 overflow-y-auto slim-scroll flex flex-col gap-4">
                {deckSubTab === 'skill' && selectedSkillEntry ? (() => {
                  const { card, count } = selectedSkillEntry;
                  const comboMeta = CHAMPION_COMBO_META[inferCardComboColor(card)];
                  return (
                    <>
                      <div className="flex items-start justify-between gap-4 border-b border-[#C9A66B]/25 pb-4">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h2 className="font-condensed font-extrabold text-2xl sm:text-3xl uppercase tracking-[0.06em] text-[#FFFDF7] leading-none">
                            {card.name}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] sm:text-xs font-mono">
                            <span className="px-2 py-0.5 rounded-[2px] bg-[#7E1E1C] text-[#FFFDF7] font-bold">
                              {card.isXCost ? 'X EN' : `${getEffectiveCardCost(card)} EN`}
                            </span>
                            <span className="px-2 py-0.5 rounded-[2px] bg-[#241B16] border border-[#C9A66B]/55 text-[#F4D98B] uppercase">
                              {card.category}
                            </span>
                            <span className="px-2 py-0.5 rounded-[2px] bg-[#1A1513] border border-[#5A4B3C] text-[#E6D6B8]">
                              Salinan: x{count}
                            </span>
                            <span className={`px-2 py-0.5 rounded-[2px] border ${comboMeta.badgeCls}`}>
                              {comboMeta.attrTag}+{card.comboValue ?? 1}
                            </span>
                          </div>
                        </div>
                        <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-[2px] border-2 border-[#C9A66B]/80 overflow-hidden shrink-0 bg-[#0D0A09] shadow-lg">
                          <img
                            src={getCardArt(card)}
                            alt={card.name}
                            style={getSkillArtImgStyle(card)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B]">
                          Deskripsi Skill
                        </div>
                        <div className="text-sm sm:text-base text-[#EFE6D5]/95 leading-relaxed">
                          <SkillDescriptionRich card={card} role={me.role} />
                        </div>

                        {(card.runes?.length ?? 0) > 0 && (
                          <div className="pt-3 border-t border-white/10 space-y-1.5">
                            <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C084FC]">
                              Rune Terpasang ({card.runes!.length})
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {card.runes!.map((rid, idx) => {
                                const rm = resolveRuneMeta(rid);
                                return (
                                  <div
                                    key={`${rid}-${idx}`}
                                    style={{ borderColor: rm.color }}
                                    className="px-2.5 py-1 rounded-[2px] border bg-[#191420] text-xs"
                                  >
                                    <span className="font-bold" style={{ color: rm.color }}>
                                      {rm.name}
                                    </span>{' '}
                                    <span className="text-[#EFE6D5]/80">— {rm.description}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  );
                })() : deckSubTab === 'passive' && selectedPassiveEntry ? (
                  <>
                    <div className="flex items-start justify-between gap-4 border-b border-[#C9A66B]/25 pb-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h2 className="font-condensed font-extrabold text-2xl sm:text-3xl uppercase tracking-[0.06em] text-[#FFFDF7] leading-none">
                          {selectedPassiveEntry.name}
                        </h2>
                        <span
                          style={{
                            borderColor: selectedPassiveEntry.color,
                            color: selectedPassiveEntry.color,
                          }}
                          className="inline-block px-2.5 py-0.5 rounded-[2px] border bg-[#1B1418] font-condensed font-bold text-xs uppercase tracking-wider"
                        >
                          {selectedPassiveEntry.tag}
                        </span>
                      </div>
                      <div
                        className="w-20 h-20 sm:w-28 sm:h-28 rounded-[2px] border-2 flex items-center justify-center shrink-0 bg-[#1A1318] shadow-lg"
                        style={{ borderColor: selectedPassiveEntry.color }}
                      >
                        <BookOpen className="w-10 h-10 sm:w-12 sm:h-12" style={{ color: selectedPassiveEntry.color }} />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B]">
                        Deskripsi Passive
                      </div>
                      <p className="text-sm sm:text-base text-[#EFE6D5]/95 leading-relaxed">
                        {selectedPassiveEntry.description}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-sm text-[#A89E8E]">
                    Belum ada data untuk ditampilkan.
                  </div>
                )}
              </div>
            </section>
          </main>
        );
      })()}
    </div>
  );
};
