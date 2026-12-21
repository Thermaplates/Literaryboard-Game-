import React, { useMemo, useState } from 'react';
import {
  Backpack,
  Biohazard,
  BookOpen,
  EyeOff,
  Feather,
  Flame,
  Heart,
  Megaphone,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  MAX_EQUIPPED_GEAR_SLOTS,
  computePlayerGearTotals,
  formatEquipmentStatsSummary,
  getCardRuneSlotTier,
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
import { CrimsonStar } from '../components/GothicOrnaments';
import { EquipmentIcon } from './EquipmentIcon';
import { SkillDescriptionRich } from './SkillDescriptionRich';
import { getSkillArtImgStyle } from './skillArtStyle';

interface ExpeditionInventoryModalProps {
  state: ChampionRoomState;
  me: ChampionPlayerState;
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
}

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
}) => {
  const [tab, setTab] = useState<'gear' | 'runes' | 'deck'>('gear');
  const [bagFilter, setBagFilter] = useState<'all' | 'attack' | 'magic' | 'defense' | 'consumables'>('all');
  const [selectedSlot, setSelectedSlot] = useState<{
    source: 'equipped' | 'bag' | 'consumable';
    index: number;
  } | null>(null);
  const [selectedRuneIndex, setSelectedRuneIndex] = useState<number>(0);
  const [mobileGearPane, setMobileGearPane] = useState<'bag' | 'loadout'>('bag');
  const [mobileRunePane, setMobileRunePane] = useState<'bag' | 'sockets'>('bag');

  const equippedIds = me.equippedGearIds ?? [];
  const gearBagIds = me.gearInventoryIds ?? [];
  const gearTotals = useMemo(() => computePlayerGearTotals(equippedIds), [equippedIds]);
  const gearStatBadges = useMemo(
    () => formatEquipmentStatsSummary(gearTotals.stats),
    [gearTotals.stats]
  );
  const canManageGear = state.phase !== 'battle' && state.phase !== 'lobby';
  const atMerchant =
    state.phase === 'merchant' ||
    state.dungeon?.players?.[me.seatId]?.activePoiKind === 'merchant';

  const items = me.items ?? [];
  const bagRunes = me.runeInventory ?? [];
  const totalItemQty = items.reduce((sum, it) => sum + (it.quantity || 0), 0);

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

  const socketedCards = useMemo(
    () =>
      uniqueDeckCards.filter(
        ({ card }) => (card.runes?.length ?? 0) > 0 || (card.upgradeLevel ?? 0) > 0
      ),
    [uniqueDeckCards]
  );

  const socketedRuneCount = useMemo(
    () =>
      socketedCards.reduce((sum, { card }) => sum + (card.runes?.length ?? 0), 0),
    [socketedCards]
  );

  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const resolvedTargetCardId =
    selectedCardId && uniqueDeckCards.some((d) => d.card.id === selectedCardId)
      ? selectedCardId
      : uniqueDeckCards[0]?.card.id ?? '';

  const inBattle = state.phase === 'battle';
  const downedAllyExists = state.playerOrder.some((id) => state.players[id]?.downed);

  return (
    <div
      className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-0 sm:p-3"
      onClick={onClose}
    >
      <div
        className="champ-modal-sheet grimoire-dialog w-full max-w-5xl max-h-[100dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="grimoire-dialog-header safe-x-pad safe-top-pad px-3 sm:px-4 pb-2 sm:py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <CrimsonStar className="w-4 h-4 shrink-0" />
            <Backpack className="w-4 h-4 text-[#F4D98B] shrink-0" />
            <div className="min-w-0">
              <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                Expedition Bag · {me.championName}
              </div>
              <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                Items, Runes &amp; Deck Inventory
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm border border-[#551414] bg-[#241213] hover:bg-[#3A1718] text-[#FCA5A5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-3.5 py-2 border-b border-[#C9A66B]/25 bg-[#13100F] flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`px-3 py-1 rounded-sm border text-[10.5px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
              tab === 'gear'
                ? 'border-[#FACC15] bg-[#2D2212] text-[#FEF08A]'
                : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70 hover:border-[#C9A66B]/55'
            }`}
          >
            <Swords className="w-3.5 h-3.5 text-[#FACC15]" />
            <span>
              Gear &amp; Items ({equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS} · {totalItemQty} Item)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('runes')}
            className={`px-3 py-1 rounded-sm border text-[10.5px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
              tab === 'runes'
                ? 'border-[#93C5FD] bg-[#142532] text-[#FFFDF7]'
                : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70 hover:border-[#C9A66B]/55'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#93C5FD]" />
            <span>
              Rune Tree ({bagRunes.length} Tas · {socketedRuneCount} Terpasang)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('deck')}
            className={`px-3 py-1 rounded-sm border text-[10.5px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
              tab === 'deck'
                ? 'border-[#C084FC] bg-[#251530] text-[#FFFDF7]'
                : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70 hover:border-[#C9A66B]/55'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#E9D5FF]" />
            <span>
              Passive &amp; Dek ({me.runPassiveIds.length} · {me.deckCardIds.length})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll safe-x-pad safe-bottom-pad p-2.5 sm:p-3.5 space-y-3">
          {/* TAB 0: UNIFIED GEAR & ITEMS (WITCHER 3-COLUMN RPG INVENTORY) */}
          {tab === 'gear' && (() => {
            const filteredBag =
              bagFilter === 'consumables'
                ? []
                : gearBagIds
                    .map((gid, bagIdx) => ({ gid, bagIdx, item: resolveEquipmentItem(gid) }))
                    .filter((entry) => bagFilter === 'all' || entry.item.category === bagFilter);

            const activeSelection = (() => {
              if (selectedSlot?.source === 'consumable' && items[selectedSlot.index]) {
                return {
                  source: 'consumable' as const,
                  index: selectedSlot.index,
                  entry: items[selectedSlot.index],
                };
              }
              if (selectedSlot?.source === 'equipped' && equippedIds[selectedSlot.index]) {
                return {
                  source: 'equipped' as const,
                  index: selectedSlot.index,
                  item: resolveEquipmentItem(equippedIds[selectedSlot.index]),
                };
              }
              if (selectedSlot?.source === 'bag' && gearBagIds[selectedSlot.index]) {
                return {
                  source: 'bag' as const,
                  index: selectedSlot.index,
                  item: resolveEquipmentItem(gearBagIds[selectedSlot.index]),
                };
              }
              if (bagFilter === 'consumables' && items[0]) {
                return { source: 'consumable' as const, index: 0, entry: items[0] };
              }
              if (equippedIds[0]) {
                return { source: 'equipped' as const, index: 0, item: resolveEquipmentItem(equippedIds[0]) };
              }
              if (gearBagIds[0]) {
                return { source: 'bag' as const, index: 0, item: resolveEquipmentItem(gearBagIds[0]) };
              }
              if (items[0]) {
                return { source: 'consumable' as const, index: 0, entry: items[0] };
              }
              return null;
            })();

            const charStats = [
              { label: 'HP', val: `${me.hp.toLocaleString('id-ID')}/${me.maxHp.toLocaleString('id-ID')}`, color: '#86EFAC' },
              { label: 'ATK', val: me.physicalAttack.toLocaleString('id-ID'), color: '#FCA5A5' },
              { label: 'MAG', val: me.magicPower.toLocaleString('id-ID'), color: '#C4B5FD' },
              { label: 'ARMOR', val: me.armor.toLocaleString('id-ID'), color: '#93C5FD' },
              { label: 'M.RES', val: me.magicResist.toLocaleString('id-ID'), color: '#A5B4FC' },
              { label: 'CRIT', val: `${me.critChancePct}% (${Math.round(me.critMultiplier * 100) + gearTotals.stats.critDamagePct}%)`, color: '#FDE047' },
              { label: 'LIFESTEAL', val: `${me.lifestealPct}%`, color: '#FB7185' },
              { label: 'SPELL VAMP', val: `${gearTotals.stats.spellVampPct}%`, color: '#E879F9' },
              { label: 'ARM PEN', val: `${gearTotals.stats.armorPenPct}%`, color: '#F87171' },
              { label: 'MAG PEN', val: `${gearTotals.stats.magicPenPct}%`, color: '#818CF8' },
              { label: 'DMG RED', val: `${gearTotals.stats.damageReductionPct}%`, color: '#60A5FA' },
              { label: 'ANTI-LS', val: `${gearTotals.stats.grievousWoundsPct}%`, color: '#F43F5E' },
            ];

            return (
              <div className="flex flex-col gap-2">
                {/* Mobile Zero-Scroll Sub-View Switcher (< md portrait only) */}
                <div className="md:hidden grid grid-cols-2 gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileGearPane('bag')}
                    className={`py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer ${
                      mobileGearPane === 'bag'
                        ? 'border-[#F4D98B] bg-[#2B1F14] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Bag &amp; Items ({gearBagIds.length + totalItemQty})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileGearPane('loadout')}
                    className={`py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer ${
                      mobileGearPane === 'loadout'
                        ? 'border-[#FACC15] bg-[#2D2212] text-[#FEF08A]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Loadout ({equippedIds.length}/6) &amp; Stats
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-3">
                {/* LEFT COLUMN: RPG BAG GRID + SELECTED ITEM INSPECTOR */}
                <div
                  className={`${
                    mobileGearPane === 'bag' ? 'flex' : 'hidden md:flex'
                  } md:col-span-5 rounded-sm border border-[#C9A66B]/40 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-2`}
                >
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span className="font-display text-[10.5px] uppercase tracking-wider text-[#F4D98B]">
                      Bag ({gearBagIds.length} Gear · {totalItemQty} Item)
                    </span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'attack', label: 'Atk' },
                        { id: 'magic', label: 'Mag' },
                        { id: 'defense', label: 'Def' },
                        { id: 'consumables', label: `Item (${items.length})` },
                      ] as const).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setBagFilter(cat.id)}
                          className={`px-1.5 py-0.5 rounded-sm text-[8.5px] font-display uppercase border cursor-pointer ${
                            bagFilter === cat.id
                              ? 'border-[#F4D98B] bg-[#2B1F14] text-[#FFFDF7]'
                              : 'border-[#3C332B] bg-[#171312] text-[#EFE6D5]/60'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Square RPG Icon Grid (Equipment + Consumables together) */}
                  <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5 min-h-[156px] max-h-[210px] overflow-y-auto slim-scroll p-1 rounded-sm bg-[#0C0A0A] border border-white/10 content-start">
                    {filteredBag.map(({ gid, bagIdx, item }) => {
                      const isSel =
                        activeSelection?.source === 'bag' && activeSelection.index === bagIdx;
                      return (
                        <button
                          key={`${gid}_${bagIdx}`}
                          type="button"
                          onClick={() => setSelectedSlot({ source: 'bag', index: bagIdx })}
                          style={{ borderColor: isSel ? '#FFFDF7' : `${item.color}88` }}
                          className={`relative aspect-square rounded-sm border-2 bg-[#161312] p-0.5 transition cursor-pointer ${
                            isSel ? 'ring-2 ring-[#FACC15] scale-[1.03]' : 'hover:brightness-125'
                          }`}
                          title={item.name}
                        >
                          <EquipmentIcon item={item} className="w-full h-full rounded-[3px]" />
                          <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/85 text-[7px] font-mono font-bold text-[#FDE047] leading-tight">
                            {item.shortTag.slice(0, 4)}
                          </span>
                        </button>
                      );
                    })}
                    {(bagFilter === 'all' || bagFilter === 'consumables') &&
                      items.map((entry, itemIdx) => {
                        const meta = resolveExpeditionItemMeta(entry.itemId);
                        const isSel =
                          activeSelection?.source === 'consumable' && activeSelection.index === itemIdx;
                        return (
                          <button
                            key={`cons_${entry.itemId}`}
                            type="button"
                            onClick={() => setSelectedSlot({ source: 'consumable', index: itemIdx })}
                            style={{ borderColor: isSel ? '#FFFDF7' : `${meta.color}88` }}
                            className={`relative aspect-square rounded-sm border-2 bg-[#171316] flex items-center justify-center transition cursor-pointer ${
                              isSel ? 'ring-2 ring-[#FACC15] scale-[1.03]' : 'hover:brightness-125'
                            }`}
                            title={`${meta.name} (x${entry.quantity})`}
                          >
                            {renderItemIcon(meta.id, 'w-6 h-6 text-[#F4D98B]')}
                            <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/90 text-[7.5px] font-mono font-bold text-[#FDE047] leading-tight">
                              x{entry.quantity}
                            </span>
                          </button>
                        );
                      })}
                    {Array.from(
                      {
                        length: Math.max(
                          0,
                          18 -
                            filteredBag.length -
                            (bagFilter === 'all' || bagFilter === 'consumables' ? items.length : 0)
                        ),
                      },
                      (_, emptyIdx) => (
                        <div
                          key={`bag_empty_${emptyIdx}`}
                          className="aspect-square rounded-sm border border-[#2A231E] bg-[#110E0E]/70"
                        />
                      )
                    )}
                  </div>

                  {/* Selected Item / Consumable Inspector */}
                  {activeSelection?.source === 'consumable' ? (() => {
                    const meta = resolveExpeditionItemMeta(activeSelection.entry.itemId);
                    const blockedOutOfBattle = meta.battleOnly && !inBattle;
                    const blockedWhileDowned = me.downed && meta.id !== 'phoenix_feather';
                    const cantActInBattle =
                      inBattle &&
                      ((me.downed && meta.id !== 'phoenix_feather') ||
                        (!me.downed && me.endTurnReady));
                    const disabled = blockedOutOfBattle || blockedWhileDowned || cantActInBattle;
                    const canReviveWithFeather =
                      meta.id === 'phoenix_feather' && (me.downed || downedAllyExists);
                    return (
                      <div
                        style={{ borderColor: `${meta.color}77` }}
                        className="rounded-sm border bg-[#161312] p-2.5 space-y-2"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-11 h-11 rounded-sm border border-white/15 bg-[#1C1618] flex items-center justify-center shrink-0">
                            {renderItemIcon(meta.id, 'w-6 h-6 text-[#F4D98B]')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1 text-[8.5px] font-display uppercase">
                              <span style={{ color: meta.color }}>
                                {meta.battleOnly ? 'Battle Item' : 'Anytime'} · {meta.shortTag}
                              </span>
                              <span className="font-mono text-[#FDE047]">
                                x{activeSelection.entry.quantity}
                              </span>
                            </div>
                            <div className="font-gothic text-base text-[#FFFDF7] leading-tight truncate">
                              {meta.name}
                            </div>
                          </div>
                        </div>
                        <p className="font-quill italic text-[10.5px] text-[#EFE6D5]/85 leading-snug border-t border-white/10 pt-1.5">
                          {meta.description}
                        </p>
                        <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onUseItem(meta.id)}
                            className={`flex-1 py-1.5 rounded-sm text-[10px] font-display uppercase tracking-wider ${
                              disabled
                                ? 'bg-[#1D1817] border border-[#3C332B] text-[#EFE6D5]/40 cursor-not-allowed'
                                : canReviveWithFeather
                                  ? 'border border-[#FB923C] bg-[#3B190B] hover:bg-[#522310] text-[#FED7AA] cursor-pointer'
                                  : 'wax-seal-btn text-[#FFFDF7] cursor-pointer'
                            }`}
                          >
                            {blockedOutOfBattle
                              ? 'Khusus Battle'
                              : blockedWhileDowned
                                ? 'Butuh Phoenix Feather'
                                : cantActInBattle
                                  ? 'Tidak Tersedia'
                                  : canReviveWithFeather
                                    ? 'Bangkitkan (Phoenix)'
                                    : 'Pakai Item'}
                          </button>
                          {onSellItem && (() => {
                            const baseSell =
                              meta.id === 'phoenix_feather'
                                ? 1500
                                : Math.round(((meta.price ?? 60) * 2.6) / 10) * 10;
                            const itemRefund = Math.max(25, Math.round(baseSell * 0.6));
                            return (
                              <button
                                type="button"
                                disabled={!atMerchant}
                                onClick={() => onSellItem(meta.id)}
                                title={
                                  atMerchant
                                    ? `Jual 1x ${meta.name} seharga +${itemRefund} Gold`
                                    : 'Hanya bisa dijual saat di Merchant'
                                }
                                className={`px-2.5 py-1.5 rounded-sm border text-[9.5px] font-mono font-bold ${
                                  atMerchant
                                    ? 'border-[#C9A66B]/60 bg-[#231910] text-[#FDE047] cursor-pointer hover:border-[#FDE047]'
                                    : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/35 cursor-not-allowed'
                                }`}
                              >
                                {atMerchant ? `Jual +${itemRefund}G` : 'Jual (Merchant)'}
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })() : activeSelection ? (() => {
                    const sel = activeSelection.item;
                    const selStats = formatEquipmentStatsSummary(sel.stats);
                    const sellPrice = getEquipmentSellPrice(sel);
                    const slotsFull = equippedIds.length >= MAX_EQUIPPED_GEAR_SLOTS;
                    return (
                      <div
                        style={{ borderColor: `${sel.color}77` }}
                        className="rounded-sm border bg-[#161312] p-2.5 space-y-2"
                      >
                        <div className="flex items-start gap-2.5">
                          <EquipmentIcon
                            item={sel}
                            className="w-11 h-11 rounded-sm border border-white/15 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1 text-[8.5px] font-display uppercase">
                              <span style={{ color: sel.color }}>
                                {sel.tier} · {sel.category}
                              </span>
                              <span className="font-mono text-[#FDE047]">
                                {activeSelection.source === 'equipped' ? 'EQUIPPED' : 'IN BAG'} · {sel.price}G
                              </span>
                            </div>
                            <div className="font-gothic text-base text-[#FFFDF7] leading-tight truncate">
                              {sel.name}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1 text-[8.5px] font-mono text-[#F4D98B]">
                              {selStats.map((s) => (
                                <span
                                  key={s}
                                  className="px-1 rounded-sm bg-[#211A15] border border-white/10"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        {sel.uniquePassive && (
                          <p className="font-quill italic text-[10.5px] text-[#E9D5FF]/90 leading-snug border-t border-white/10 pt-1.5">
                            Unique — {sel.uniquePassive.name}: {sel.uniquePassive.description}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                          {activeSelection.source === 'bag' && onEquipGear && (
                            <button
                              type="button"
                              disabled={!canManageGear || slotsFull}
                              onClick={() => onEquipGear(sel.id, activeSelection.index)}
                              className="flex-1 py-1.5 rounded-sm wax-seal-btn text-[9.5px] font-display uppercase text-[#FFFDF7] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {!canManageGear
                                ? 'Luar Battle'
                                : slotsFull
                                  ? 'Slot Penuh (6/6)'
                                  : 'Equip'}
                            </button>
                          )}
                          {activeSelection.source === 'equipped' && onUnequipGear && (
                            <button
                              type="button"
                              disabled={!canManageGear}
                              onClick={() => onUnequipGear(activeSelection.index)}
                              className="flex-1 py-1.5 rounded-sm border border-[#60A5FA]/55 bg-[#14202C] text-[9.5px] font-display uppercase text-[#BAE6FD] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Lepas ke Tas
                            </button>
                          )}
                          {onSellGear && (
                            <button
                              type="button"
                              disabled={!atMerchant}
                              onClick={() => onSellGear(activeSelection.source, activeSelection.index)}
                              title={
                                atMerchant
                                  ? `Jual ${sel.name} seharga +${sellPrice} Gold`
                                  : 'Penjualan equipment hanya tersedia saat di Merchant'
                              }
                              className={`px-3 py-1.5 rounded-sm border text-[9.5px] font-mono font-bold ${
                                atMerchant
                                  ? 'border-[#C9A66B]/60 bg-[#231910] text-[#FDE047] cursor-pointer hover:border-[#FDE047]'
                                  : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/35 cursor-not-allowed'
                              }`}
                            >
                              {atMerchant ? `Jual +${sellPrice}G` : 'Jual (Merchant)'}
                            </button>
                          )}
                        </div>
                        {activeSelection.source === 'bag' &&
                          canManageGear &&
                          onShareGear &&
                          state.playerOrder.length > 1 && (
                            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
                              <span className="text-[8.5px] font-display uppercase text-[#93C5FD]">
                                Kirim ke Teman:
                              </span>
                              {state.playerOrder
                                .filter((sid) => sid !== me.seatId)
                                .map((sid) => {
                                  const ally = state.players[sid];
                                  if (!ally) return null;
                                  return (
                                    <button
                                      key={sid}
                                      type="button"
                                      onClick={() => onShareGear(sid, activeSelection.index)}
                                      className="px-1.5 py-0.5 rounded-sm border border-[#60A5FA]/50 bg-[#101C2C] hover:border-[#93C5FD] text-[8.5px] font-display text-[#BAE6FD] cursor-pointer"
                                    >
                                      → {ally.playerName}
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                      </div>
                    );
                  })() : (
                    <div className="rounded-sm border border-[#3C332B] bg-[#161312] p-3 text-xs font-quill italic text-[#EFE6D5]/55">
                      Select an equipment item to inspect stats, passive, equip, or sell.
                    </div>
                  )}
                </div>

                {/* CENTER COLUMN: 6 EQUIPPED SLOTS + CONSUMABLES */}
                <div
                  className={`${
                    mobileGearPane === 'loadout' ? 'flex' : 'hidden md:flex'
                  } md:col-span-4 rounded-sm border border-[#C9A66B]/40 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-2`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[10.5px] uppercase tracking-wider text-[#FACC15]">
                      Equipped Loadout ({equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS})
                    </span>
                    {!canManageGear && (
                      <span className="text-[8.5px] font-mono text-[#FCA5A5]">Battle Lock</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {Array.from({ length: MAX_EQUIPPED_GEAR_SLOTS }, (_, slotIdx) => {
                      const gid = equippedIds[slotIdx];
                      if (!gid) {
                        return (
                          <div
                            key={`empty_${slotIdx}`}
                            className="rounded-sm border border-dashed border-[#3C332B] bg-[#0E0C0C] p-2 h-[74px] flex flex-col items-center justify-center text-center text-[9.5px] font-mono text-[#EFE6D5]/30"
                          >
                            <span>Slot {slotIdx + 1}</span>
                            <span className="text-[8px]">Empty</span>
                          </div>
                        );
                      }
                      const item = resolveEquipmentItem(gid);
                      const isSel =
                        activeSelection?.source === 'equipped' && activeSelection.index === slotIdx;
                      return (
                        <button
                          key={`${gid}_${slotIdx}`}
                          type="button"
                          onClick={() => setSelectedSlot({ source: 'equipped', index: slotIdx })}
                          style={{ borderColor: isSel ? '#FFFDF7' : `${item.color}88` }}
                          className={`rounded-sm border-2 bg-[#161312] p-1.5 h-[74px] flex items-center gap-2 text-left transition cursor-pointer ${
                            isSel ? 'ring-2 ring-[#FACC15]' : 'hover:brightness-110'
                          }`}
                        >
                          <EquipmentIcon
                            item={item}
                            className="w-11 h-11 rounded-sm border border-white/10 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              style={{ color: item.color }}
                              className="text-[7.5px] font-display uppercase truncate"
                            >
                              {item.tier}
                            </div>
                            <div className="font-gothic text-xs text-[#FFFDF7] leading-tight line-clamp-2">
                              {item.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Consumables Strip */}
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] font-display uppercase text-[#C9A66B]">
                      <span>Quick Consumables ({totalItemQty})</span>
                      <button
                        type="button"
                        onClick={() => setBagFilter('consumables')}
                        className="text-[8.5px] text-[#93C5FD] underline cursor-pointer"
                      >
                        Filter Items
                      </button>
                    </div>
                    {items.length === 0 ? (
                      <div className="text-[10px] font-quill italic text-[#EFE6D5]/45">
                        No consumables in bag.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {items.slice(0, 4).map((entry, cIdx) => {
                          const meta = resolveExpeditionItemMeta(entry.itemId);
                          return (
                            <button
                              key={entry.itemId}
                              type="button"
                              onClick={() => setSelectedSlot({ source: 'consumable', index: cIdx })}
                              className="rounded-sm border border-[#3C332B] bg-[#161312] px-2 py-1 flex items-center gap-1.5 text-left hover:border-[#C9A66B]/60 cursor-pointer"
                            >
                              {renderItemIcon(meta.id, 'w-3.5 h-3.5 text-[#F4D98B] shrink-0')}
                              <span className="text-[9.5px] text-[#FFFDF7] truncate flex-1">
                                {meta.name}
                              </span>
                              <span className="text-[9px] font-mono text-[#FDE047]">
                                x{entry.quantity}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {gearStatBadges.length > 0 && (
                    <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                      {gearStatBadges.slice(0, 8).map((b) => (
                        <span
                          key={b}
                          className="px-1.5 py-0.5 rounded-sm border border-[#C9A66B]/35 bg-[#1D1612] text-[8.5px] font-mono text-[#F4D98B]"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: CHAMPION PORTRAIT & LIVE MOBA STATS (WITCHER CHARACTER PANEL) */}
                <div
                  className={`${
                    mobileGearPane === 'loadout' ? 'flex' : 'hidden md:flex'
                  } md:col-span-3 rounded-sm border border-[#C9A66B]/40 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-1.5 sm:gap-2`}
                >
                  <div className="hidden lg:block relative h-36 rounded-sm overflow-hidden border border-[#C9A66B]/50 bg-[#0A0808]">
                    {me.artUrl ? (
                      <img
                        src={me.artUrl}
                        alt={me.championName}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Swords className="w-10 h-10 text-[#C9A66B]/40" />
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-2">
                      <div className="font-gothic text-base text-[#FFFDF7] leading-none truncate">
                        {me.championName}
                      </div>
                      <div className="text-[8.5px] font-display uppercase text-[#F4D98B] mt-0.5">
                        {me.role.toUpperCase()}
                        {me.subRole && me.subRole !== me.role ? ` / ${me.subRole.toUpperCase()}` : ''} ·{' '}
                        {me.gold.toLocaleString('id-ID')}G
                      </div>
                    </div>
                  </div>

                  <div className="text-[9.5px] font-display uppercase tracking-wider text-[#C9A66B]">
                    Character Stats
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-2 gap-1 text-[9px] sm:text-[9.5px]">
                    {charStats.map((st) => (
                      <div
                        key={st.label}
                        className="rounded-sm border border-[#2C2520] bg-[#161312] px-1.5 py-0.5 sm:py-1 flex items-center justify-between gap-1"
                      >
                        <span className="text-[7.5px] sm:text-[8px] font-display text-[#EFE6D5]/60">{st.label}</span>
                        <span className="font-mono font-bold truncate" style={{ color: st.color }}>
                          {st.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: RUNE TREE & SOCKETING (RPG 3-COLUMN UI) */}
          {tab === 'runes' && (() => {
            const safeRuneIdx =
              selectedRuneIndex >= 0 && selectedRuneIndex < bagRunes.length ? selectedRuneIndex : 0;
            const activeRuneId = bagRunes[safeRuneIdx];
            const activeRuneMeta = activeRuneId ? resolveRuneMeta(activeRuneId) : null;
            const activeRuneTier = activeRuneId ? getRuneTier(activeRuneId) : 1;
            const upgradedRuneId = activeRuneId ? getUpgradedRuneId(activeRuneId) : null;
            const upgradedRuneMeta = upgradedRuneId ? resolveRuneMeta(upgradedRuneId) : null;
            const sameRuneCount = activeRuneId
              ? bagRunes.filter((r) => r === activeRuneId).length
              : 0;

            const targetCardEntry = uniqueDeckCards.find((d) => d.card.id === resolvedTargetCardId);
            const targetCard = targetCardEntry?.card;
            const targetSlotTier = targetCard ? getCardRuneSlotTier(targetCard) : null;
            const targetSocketCount = targetCard?.runes?.length ?? 0;

            return (
              <div className="flex flex-col gap-2">
                <div className="md:hidden grid grid-cols-2 gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileRunePane('bag')}
                    className={`py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer ${
                      mobileRunePane === 'bag'
                        ? 'border-[#93C5FD] bg-[#142532] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Rune Bag ({bagRunes.length}) &amp; Fuse
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileRunePane('sockets')}
                    className={`py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer ${
                      mobileRunePane === 'sockets'
                        ? 'border-[#F4D98B] bg-[#2B1F14] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Skill Sockets &amp; Tree
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-3">
                {/* LEFT COLUMN: RUNE BAG GRID + FUSE UPGRADE */}
                <div
                  className={`${
                    mobileRunePane === 'bag' ? 'flex' : 'hidden md:flex'
                  } md:col-span-4 rounded-sm border border-[#93C5FD]/35 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-2`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[10.5px] uppercase tracking-wider text-[#93C5FD]">
                      Rune Bag ({bagRunes.length})
                    </span>
                    <span className="text-[8.5px] font-mono text-[#C9A66B]">
                      2x Same = Upgrade
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 min-h-[140px] max-h-[200px] overflow-y-auto slim-scroll p-1 rounded-sm bg-[#0C0A0A] border border-white/10 content-start">
                    {bagRunes.map((rid, idx) => {
                      const rm = resolveRuneMeta(rid);
                      const rTier = getRuneTier(rid);
                      const isSel = idx === safeRuneIdx;
                      return (
                        <button
                          key={`${rid}_${idx}`}
                          type="button"
                          onClick={() => setSelectedRuneIndex(idx)}
                          style={{ borderColor: isSel ? '#FFFDF7' : `${rm.color}88` }}
                          className={`relative aspect-square rounded-sm border-2 bg-[#16131A] flex flex-col items-center justify-center p-1 cursor-pointer transition ${
                            isSel ? 'ring-2 ring-[#93C5FD] scale-[1.03]' : 'hover:brightness-125'
                          }`}
                          title={rm.name}
                        >
                          <Sparkles className="w-4 h-4" style={{ color: rm.color }} />
                          <span
                            className="text-[7px] font-mono font-bold mt-0.5 truncate max-w-full"
                            style={{ color: rm.color }}
                          >
                            {rm.shortTag.slice(0, 5)}
                          </span>
                          {rTier > 1 && (
                            <span className="absolute top-0.5 right-0.5 px-1 rounded bg-black/90 text-[6.5px] font-mono font-bold text-[#FACC15]">
                              +{rTier - 1}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {Array.from({ length: Math.max(0, 15 - bagRunes.length) }, (_, ei) => (
                      <div
                        key={`rune_empty_${ei}`}
                        className="aspect-square rounded-sm border border-[#24212C] bg-[#100E14]/70"
                      />
                    ))}
                  </div>

                  {activeRuneMeta && activeRuneId ? (
                    <div
                      style={{ borderColor: `${activeRuneMeta.color}77` }}
                      className="rounded-sm border bg-[#16131A] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-gothic text-sm" style={{ color: activeRuneMeta.color }}>
                          {activeRuneMeta.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/60 text-[8.5px] font-mono text-[#FDE047]">
                          Lv.{activeRuneTier}/3 · {sameRuneCount}x in Bag
                        </span>
                      </div>
                      <p className="font-quill italic text-[10.5px] text-[#EFE6D5]/85 leading-snug">
                        {activeRuneMeta.description}
                      </p>
                      <div className="flex flex-col gap-1.5 pt-1 border-t border-white/10">
                        <button
                          type="button"
                          disabled={!resolvedTargetCardId || !targetSlotTier || targetSocketCount >= targetSlotTier.maxSlots}
                          onClick={() => onSocketInventoryRune(activeRuneId, resolvedTargetCardId, safeRuneIdx)}
                          className="w-full py-1.5 rounded-sm wax-seal-btn text-[9.5px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-40"
                        >
                          {targetSlotTier && targetSocketCount >= targetSlotTier.maxSlots
                            ? `Slot Kartu Penuh (${targetSocketCount}/${targetSlotTier.maxSlots})`
                            : 'Pasang ke Kartu Terpilih'}
                        </button>
                        {upgradedRuneMeta && onFuseRunes && (
                          <button
                            type="button"
                            disabled={sameRuneCount < 2}
                            onClick={() => onFuseRunes(activeRuneId)}
                            className={`w-full py-1.5 rounded-sm border text-[9.5px] font-display uppercase tracking-wider ${
                              sameRuneCount >= 2
                                ? 'border-[#FACC15] bg-[#2D2212] hover:bg-[#3A2C16] text-[#FEF08A] cursor-pointer'
                                : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/40 cursor-not-allowed'
                            }`}
                          >
                            {sameRuneCount >= 2
                              ? `✦ Fuse 2x → ${upgradedRuneMeta.name}`
                              : `Butuh 2x untuk Upgrade (${sameRuneCount}/2)`}
                          </button>
                        )}
                        {onSellRune && (() => {
                          const tMult = activeRuneTier === 3 ? 2.4 : activeRuneTier === 2 ? 1.6 : 1;
                          const runeRefund = Math.max(
                            45,
                            Math.round((activeRuneMeta.price * 2.6 * tMult * 0.6) / 5) * 5
                          );
                          return (
                            <button
                              type="button"
                              disabled={!atMerchant}
                              onClick={() => onSellRune(activeRuneId, safeRuneIdx)}
                              title={
                                atMerchant
                                  ? `Jual ${activeRuneMeta.name} seharga +${runeRefund} Gold`
                                  : 'Penjualan Rune hanya tersedia saat di Merchant'
                              }
                              className={`w-full py-1.5 rounded-sm border text-[9.5px] font-mono font-bold ${
                                atMerchant
                                  ? 'border-[#C9A66B]/60 bg-[#231910] text-[#FDE047] cursor-pointer hover:border-[#FDE047]'
                                  : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/35 cursor-not-allowed'
                              }`}
                            >
                              {atMerchant ? `Jual Rune +${runeRefund}G` : 'Jual Rune (Merchant)'}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-sm border border-[#3C332B] bg-[#141110] p-3 text-xs font-quill italic text-[#EFE6D5]/60">
                      Rune di tas kosong. Simpan Rune ke Tas saat mendapat hadiah atau beli di Merchant.
                    </div>
                  )}
                </div>

                {/* CENTER COLUMN: TARGET SKILL CARD & RUNE SOCKETS (1 BIASA / 2 LANGKA / 3 UNIK) */}
                <div
                  className={`${
                    mobileRunePane === 'sockets' ? 'flex' : 'hidden md:flex'
                  } md:col-span-4 rounded-sm border border-[#C9A66B]/35 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-2`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[10.5px] uppercase tracking-wider text-[#F4D98B]">
                      Target Skill Sockets
                    </span>
                    <span className="text-[8px] font-mono text-[#EFE6D5]/65">
                      Biasa:1 · Langka:2 · Unik:3
                    </span>
                  </div>

                  <div className="space-y-1 max-h-[160px] overflow-y-auto slim-scroll pr-0.5">
                    {uniqueDeckCards.map(({ card, count }) => {
                      const active = resolvedTargetCardId === card.id;
                      const tierInfo = getCardRuneSlotTier(card);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setSelectedCardId(card.id)}
                          className={`w-full px-2 py-1.5 rounded-sm border text-left flex items-center gap-2 cursor-pointer ${
                            active
                              ? 'bg-[#2C2014] border-[#F4D98B] text-[#FFFDF7]'
                              : 'bg-[#171413] border-[#3C332B] text-[#EFE6D5]/80 hover:border-[#C9A66B]/60'
                          }`}
                        >
                          <img
                            src={getCardArt(card)}
                            alt={card.name}
                            style={getSkillArtImgStyle(card)}
                            className="w-7 h-7 rounded-sm object-cover border border-[#C9A66B]/40 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-gothic text-xs truncate">
                              {card.name} {count > 1 ? `x${count}` : ''}
                            </div>
                            <div className="text-[8px] font-mono flex items-center gap-1.5">
                              <span style={{ color: tierInfo.color }}>{tierInfo.label}</span>
                              <span className="text-[#93C5FD]">
                                [{card.runes?.length ?? 0}/{tierInfo.maxSlots} Rune]
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {targetCard && targetSlotTier && (
                    <div className="rounded-sm border border-[#C9A66B]/40 bg-[#161312] p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-gothic text-sm text-[#FFFDF7] truncate">
                          {targetCard.name}
                        </span>
                        <span
                          style={{ borderColor: targetSlotTier.color, color: targetSlotTier.color }}
                          className="px-1.5 py-0.5 rounded-sm border text-[8px] font-display uppercase"
                        >
                          {targetSlotTier.label} · {targetSlotTier.maxSlots} Slot
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {Array.from({ length: targetSlotTier.maxSlots }, (_, sIdx) => {
                          const rid = targetCard.runes?.[sIdx];
                          if (!rid) {
                            return (
                              <div
                                key={`rs_${sIdx}`}
                                className="rounded-sm border border-dashed border-[#3C332B] bg-[#0E0C0C] p-2 text-center text-[8.5px] font-mono text-[#EFE6D5]/35"
                              >
                                Slot {sIdx + 1}
                              </div>
                            );
                          }
                          const rm = resolveRuneMeta(rid);
                          return (
                            <div
                              key={`${rid}_${sIdx}`}
                              style={{ borderColor: `${rm.color}88` }}
                              className="rounded-sm border bg-[#1B1722] p-1.5 text-center"
                              title={rm.description}
                            >
                              <div className="text-[8.5px] font-bold truncate" style={{ color: rm.color }}>
                                {rm.shortTag}
                              </div>
                              <div className="text-[7.5px] text-[#EFE6D5]/75 truncate">{rm.name}</div>
                            </div>
                          );
                        })}
                      </div>

                      <SkillDescriptionRich
                        card={targetCard}
                        role={me.role}
                        className="text-[10px] leading-snug text-[#EFE6D5]/85 border-t border-white/10 pt-1.5"
                      />
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: RUNE UPGRADE TREE & SOCKETED LIST */}
                <div
                  className={`${
                    mobileRunePane === 'sockets' ? 'flex' : 'hidden md:flex'
                  } md:col-span-4 rounded-sm border border-[#93C5FD]/35 bg-[#120F0F] p-2 sm:p-2.5 flex-col gap-2`}
                >
                  <div className="font-display text-[10.5px] uppercase tracking-wider text-[#FACC15]">
                    Rune Upgrade Tree
                  </div>

                  {activeRuneId ? (() => {
                    const baseId = getUpgradedRuneId(activeRuneId)
                      ? (activeRuneId.replace(/__(2|3)$/, '') as ChampionRuneId)
                      : (activeRuneId.replace(/__(2|3)$/, '') as ChampionRuneId);
                    const lv1 = resolveRuneMeta(baseId);
                    const lv2 = resolveRuneMeta(`${baseId}__2`);
                    const lv3 = resolveRuneMeta(`${baseId}__3`);
                    return (
                      <div className="space-y-1.5">
                        {[
                          { tier: 1, meta: lv1, note: 'Base (1.0x Efek)' },
                          { tier: 2, meta: lv2, note: 'Fuse 2x Lv.1 (+50% Efek)' },
                          { tier: 3, meta: lv3, note: 'Fuse 2x Lv.2 (+100% Efek)' },
                        ].map((node) => {
                          const isCurrent = activeRuneTier === node.tier;
                          return (
                            <div
                              key={node.tier}
                              style={{ borderColor: isCurrent ? '#FACC15' : `${node.meta.color}55` }}
                              className={`rounded-sm border p-2 ${
                                isCurrent ? 'bg-[#221C14]' : 'bg-[#16131A]'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[9px] font-mono">
                                <span style={{ color: node.meta.color }} className="font-bold">
                                  Lv.{node.tier} · {node.meta.name}
                                </span>
                                <span className="text-[#FDE047]">{node.note}</span>
                              </div>
                              <p className="text-[9.5px] text-[#EFE6D5]/75 mt-0.5 leading-snug">
                                {node.meta.description}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })() : (
                    <div className="rounded-sm border border-[#3C332B] bg-[#161312] p-2.5 text-[10.5px] text-[#EFE6D5]/65">
                      Pilih Rune di Tas untuk melihat pohon upgrade Lv.1 → Lv.2 → Lv.3.
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-white/10 space-y-1.5">
                    <div className="text-[9.5px] font-display uppercase text-[#93C5FD]">
                      Kartu Ber-Rune ({socketedCards.length})
                    </div>
                    <div className="max-h-[140px] overflow-y-auto slim-scroll space-y-1">
                      {socketedCards.map(({ card }) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setSelectedCardId(card.id)}
                          className="w-full rounded-sm border border-[#3C332B] bg-[#151314] px-2 py-1 text-left flex items-center justify-between gap-1 hover:border-[#93C5FD]/60 cursor-pointer"
                        >
                          <span className="font-gothic text-xs text-[#FFFDF7] truncate">
                            {card.name}
                          </span>
                          <span className="text-[8.5px] font-mono text-[#93C5FD] shrink-0">
                            {(card.runes ?? []).map((r) => resolveRuneMeta(r).shortTag).join(', ')}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 2: PASSIVES & FULL DECK WITH READABLE MLBB-STYLE DESCRIPTIONS */}
          {tab === 'deck' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="font-display text-xs uppercase tracking-wider text-[#E9D5FF] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#C084FC]" />
                  Passive Ekspedisi Aktif ({me.runPassiveIds.length})
                </span>
                {me.runPassiveIds.length === 0 ? (
                  <div className="text-xs font-quill italic text-[#EFE6D5]/60">
                    Belum ada Run Passive. Raih dari Elite, Boss, Event, atau Pasar Pengembara.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {me.runPassiveIds.map((pid) => {
                      const p = resolveRunPassiveMeta(pid);
                      return (
                        <div
                          key={pid}
                          style={{ borderColor: `${p.color}66` }}
                          className="rounded-sm border bg-[#161318] p-2.5"
                        >
                          <div className="font-gothic text-sm" style={{ color: p.color }}>
                            {p.name}
                          </div>
                          <p className="font-quill italic text-[11px] text-[#EFE6D5]/80 mt-0.5">
                            {p.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#C9A66B]/25 space-y-2">
                <span className="font-display text-xs uppercase tracking-wider text-[#F4D98B] block">
                  Skill &amp; Isi Dek Saat Ini ({me.deckCardIds.length} Kartu)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {uniqueDeckCards.map(({ card, count }) => {
                    const costMeta = CHAMPION_COST_META[card.costType ?? 'mana'];
                    const comboMeta = CHAMPION_COMBO_META[inferCardComboColor(card)];
                    const tierInfo = getCardRuneSlotTier(card);
                    return (
                      <div
                        key={card.id}
                        className="rounded-sm border border-[#3C332B] bg-[#161312] p-2.5 flex items-start gap-2.5"
                      >
                        <img
                          src={getCardArt(card)}
                          alt={card.name}
                          style={getSkillArtImgStyle(card)}
                          className="w-12 h-14 rounded-sm object-cover border border-[#C9A66B]/45 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1 text-[8.5px] font-mono flex-wrap">
                            <div className="flex items-center gap-1">
                              <span className={`px-1 rounded-sm border ${costMeta.bgCls}`}>
                                {card.isXCost
                                  ? `X ${costMeta.shortUnit}`
                                  : `${getEffectiveCardCost(card)} ${costMeta.shortUnit}`}
                              </span>
                              <span
                                style={{ borderColor: `${tierInfo.color}66`, color: tierInfo.color }}
                                className="px-1 rounded-sm border bg-black/50 uppercase"
                              >
                                {tierInfo.label} · {card.runes?.length ?? 0}/{tierInfo.maxSlots}R
                              </span>
                            </div>
                            <span className={`px-1 rounded-sm border ${comboMeta.badgeCls}`}>
                              {comboMeta.attrTag}+{card.comboValue ?? 1}
                            </span>
                          </div>
                          <div className="font-gothic text-sm text-[#FFFDF7] truncate">
                            {card.name}{' '}
                            {(card.upgradeLevel ?? 0) > 0 && (
                              <span className="text-[#FDE047] font-mono text-[10px]">
                                +{card.upgradeLevel}
                              </span>
                            )}
                            {count > 1 && (
                              <span className="text-[#C9A66B]/75 font-mono text-[10px]">
                                {' '}x{count}
                              </span>
                            )}
                          </div>
                          <SkillDescriptionRich
                            card={card}
                            role={me.role}
                            className="text-[10.5px] leading-snug text-[#EFE6D5]/90"
                          />
                          {(card.runes?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {card.runes!.map((rid, ri) => {
                                const rm = resolveRuneMeta(rid);
                                return (
                                  <span
                                    key={`${rid}_${ri}`}
                                    style={{ color: rm.color, borderColor: `${rm.color}55` }}
                                    className="px-1 rounded-sm border bg-[#1B1721] text-[8.5px] font-mono"
                                  >
                                    {rm.name}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
