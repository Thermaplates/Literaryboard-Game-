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
  getEffectiveCardCost,
  getEquipmentSellPrice,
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
}) => {
  const [tab, setTab] = useState<'gear' | 'items' | 'runes' | 'deck'>('gear');

  const equippedIds = me.equippedGearIds ?? [];
  const gearBagIds = me.gearInventoryIds ?? [];
  const gearTotals = useMemo(() => computePlayerGearTotals(equippedIds), [equippedIds]);
  const gearStatBadges = useMemo(
    () => formatEquipmentStatsSummary(gearTotals.stats),
    [gearTotals.stats]
  );
  const canManageGear =
    state.phase === 'merchant' ||
    state.phase === 'campfire' ||
    state.phase === 'reward' ||
    state.phase === 'path_select';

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
      className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        className="grimoire-dialog w-full max-w-4xl max-h-[86dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="grimoire-dialog-header px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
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
              Equipment ({equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-3 py-1 rounded-sm border text-[10.5px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
              tab === 'items'
                ? 'border-[#F4D98B] bg-[#312214] text-[#FFFDF7]'
                : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70 hover:border-[#C9A66B]/55'
            }`}
          >
            <Backpack className="w-3.5 h-3.5 text-[#F4D98B]" />
            <span>Item ({totalItemQty})</span>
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
              Rune ({bagRunes.length} Tas · {socketedRuneCount} Terpasang)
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
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3.5 space-y-3">
          {/* TAB 0: MOBA EQUIPMENT BUILD (6 SLOTS + BAG) */}
          {tab === 'gear' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs uppercase tracking-wider text-[#FACC15]">
                    Active Build Slots ({equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS})
                  </span>
                  {!canManageGear && (
                    <span className="text-[10px] font-mono text-[#FCA5A5]">
                      Locked during battle / event
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {Array.from({ length: MAX_EQUIPPED_GEAR_SLOTS }, (_, slotIdx) => {
                    const gid = equippedIds[slotIdx];
                    if (!gid) {
                      return (
                        <div
                          key={`empty_${slotIdx}`}
                          className="rounded-sm border border-dashed border-[#3C332B] bg-[#131010] p-2 min-h-[104px] flex flex-col items-center justify-center text-center text-[10px] font-mono text-[#EFE6D5]/35"
                        >
                          <span>Slot {slotIdx + 1}</span>
                          <span className="text-[9px]">Empty</span>
                        </div>
                      );
                    }
                    const item = resolveEquipmentItem(gid);
                    const statsList = formatEquipmentStatsSummary(item.stats);
                    const sellPrice = getEquipmentSellPrice(item);
                    return (
                      <div
                        key={`${gid}_${slotIdx}`}
                        style={{ borderColor: `${item.color}88` }}
                        className="rounded-sm border-2 bg-[#161312] p-2 flex flex-col justify-between gap-1.5 min-h-[104px]"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1 text-[8px] font-display uppercase">
                            <span style={{ color: item.color }}>{item.category}</span>
                            <span className="text-[#EFE6D5]/55">{item.tier}</span>
                          </div>
                          <div className="font-gothic text-xs text-[#FFFDF7] leading-tight line-clamp-2">
                            {item.name}
                          </div>
                          <div className="flex flex-wrap gap-0.5 text-[8px] font-mono text-[#F4D98B]">
                            {statsList.slice(0, 3).map((s) => (
                              <span
                                key={s}
                                className="px-1 rounded-sm bg-[#211A15] border border-white/10"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                        {canManageGear && (
                          <div className="flex gap-1 pt-1 border-t border-white/10">
                            {onUnequipGear && (
                              <button
                                type="button"
                                onClick={() => onUnequipGear(slotIdx)}
                                className="flex-1 py-0.5 rounded-sm border border-[#60A5FA]/50 bg-[#14202C] text-[8.5px] font-display uppercase text-[#BAE6FD] cursor-pointer"
                              >
                                Bag
                              </button>
                            )}
                            {onSellGear && (
                              <button
                                type="button"
                                onClick={() => onSellGear('equipped', slotIdx)}
                                className="px-1.5 py-0.5 rounded-sm border border-[#C9A66B]/55 bg-[#231910] text-[8.5px] font-mono text-[#FDE047] cursor-pointer"
                              >
                                +{sellPrice}G
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Aggregated Stats & Unique Passives */}
              <div className="rounded-sm border border-[#C9A66B]/35 bg-[#141110] p-2.5 space-y-2">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                  Total Build Stats
                </div>
                {gearStatBadges.length === 0 ? (
                  <div className="text-xs font-quill italic text-[#EFE6D5]/60">
                    No equipment equipped yet. Visit the Wandering Merchant Armory or defeat Elite/Boss enemies to build your 6-item loadout.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {gearStatBadges.map((b) => (
                      <span
                        key={b}
                        className="px-2 py-0.5 rounded-sm border border-[#C9A66B]/45 bg-[#211812] text-[10px] font-mono font-bold text-[#F4D98B]"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                )}
                {Object.keys(gearTotals.passives).length > 0 && (
                  <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-1.5">
                    {Object.entries(gearTotals.passives).map(([type, info]) => (
                      <span
                        key={type}
                        className="px-2 py-0.5 rounded-sm border border-[#C084FC]/50 bg-[#22152E] text-[9.5px] font-mono text-[#E9D5FF]"
                      >
                        Unique: {info?.name} ({info?.value})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Gear Bag */}
              <div className="space-y-2 pt-1 border-t border-[#C9A66B]/25">
                <span className="font-display text-xs uppercase tracking-wider text-[#93C5FD] block">
                  Gear Bag ({gearBagIds.length})
                </span>
                {gearBagIds.length === 0 ? (
                  <div className="text-xs font-quill italic text-[#EFE6D5]/60">
                    Gear bag is empty.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {gearBagIds.map((gid, bagIdx) => {
                      const item = resolveEquipmentItem(gid);
                      const statsList = formatEquipmentStatsSummary(item.stats);
                      const sellPrice = getEquipmentSellPrice(item);
                      const full = equippedIds.length >= MAX_EQUIPPED_GEAR_SLOTS;
                      return (
                        <div
                          key={`${gid}_${bagIdx}`}
                          style={{ borderColor: `${item.color}66` }}
                          className="rounded-sm border bg-[#161312] p-2.5 flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1 text-[8.5px] font-display uppercase">
                              <span style={{ color: item.color }}>
                                {item.category} · {item.tier}
                              </span>
                              <span className="text-[#FDE047] font-mono">{item.shortTag}</span>
                            </div>
                            <div className="font-gothic text-sm text-[#FFFDF7]">{item.name}</div>
                            <div className="flex flex-wrap gap-1 text-[9px] font-mono text-[#F4D98B]">
                              {statsList.map((s) => (
                                <span
                                  key={s}
                                  className="px-1 rounded-sm bg-[#211A15] border border-white/10"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                            {item.uniquePassive && (
                              <p className="font-quill italic text-[10.5px] text-[#E9D5FF]/85 leading-snug">
                                Unique — {item.uniquePassive.name}: {item.uniquePassive.description}
                              </p>
                            )}
                          </div>
                          {canManageGear && (
                            <div className="flex gap-1.5 pt-1 border-t border-white/10">
                              {onEquipGear && (
                                <button
                                  type="button"
                                  disabled={full}
                                  onClick={() => onEquipGear(item.id, bagIdx)}
                                  className="flex-1 py-1 rounded-sm wax-seal-btn text-[9.5px] font-display uppercase text-[#FFFDF7] cursor-pointer disabled:opacity-40"
                                >
                                  {full ? 'Slots Full' : 'Equip'}
                                </button>
                              )}
                              {onSellGear && (
                                <button
                                  type="button"
                                  onClick={() => onSellGear('bag', bagIdx)}
                                  className="px-2.5 py-1 rounded-sm border border-[#C9A66B]/55 bg-[#231910] text-[9.5px] font-mono text-[#FDE047] cursor-pointer"
                                >
                                  Sell +{sellPrice}G
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 1: ITEMS */}
          {tab === 'items' && (
            items.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Backpack className="w-10 h-10 text-[#C9A66B]/45 mx-auto" />
                <div className="font-gothic text-xl text-[#EFE6D5]/80">Item Bag Empty</div>
                <p className="font-quill italic text-xs text-[#EFE6D5]/60">
                  Dapatkan item konsumsi dari kemenangan stage, Elite/Boss, atau Pasar Pengembara.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {items.map((entry) => {
                  const meta = resolveExpeditionItemMeta(entry.itemId);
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
                      key={entry.itemId}
                      style={{ borderColor: `${meta.color}66` }}
                      className="rounded-sm border bg-[#161312] p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            style={{ color: meta.color }}
                            className="inline-flex items-center gap-1.5 font-gothic text-base"
                          >
                            {renderItemIcon(meta.id, 'w-4 h-4 shrink-0')}
                            {meta.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-sm bg-[#241A0F] border border-[#C9A66B]/55 font-mono text-[10px] font-bold text-[#FDE047]">
                            x{entry.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[8.5px] font-display uppercase tracking-wider">
                          <span className="px-1.5 py-0.5 rounded-sm bg-[#211A16] border border-white/10 text-[#EFE6D5]/80">
                            {meta.shortTag}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-sm border ${
                              meta.battleOnly
                                ? 'bg-[#2C1414] border-[#F43F5E]/40 text-[#FDA4AF]'
                                : 'bg-[#12261B] border-[#4ADE80]/40 text-[#86EFAC]'
                            }`}
                          >
                            {meta.battleOnly ? 'Khusus Battle' : 'Kapan Saja'}
                          </span>
                        </div>
                        <p className="font-quill italic text-xs text-[#EFE6D5]/80 leading-snug">
                          {meta.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onUseItem(meta.id)}
                        className={`w-full py-1.5 rounded-sm text-[10.5px] font-display uppercase tracking-wider transition-colors ${
                          disabled
                            ? 'bg-[#1D1817] border border-[#3C332B] text-[#EFE6D5]/40 cursor-not-allowed'
                            : canReviveWithFeather
                              ? 'border border-[#FB923C] bg-[#3B190B] hover:bg-[#522310] text-[#FED7AA] cursor-pointer'
                              : 'wax-seal-btn text-[#FFFDF7] cursor-pointer'
                        }`}
                      >
                        {blockedOutOfBattle
                          ? 'Battle Only'
                          : blockedWhileDowned
                            ? 'Requires Phoenix Feather'
                            : cantActInBattle
                              ? 'Unavailable'
                              : canReviveWithFeather
                                ? 'Revive with Phoenix Feather'
                                : 'Use Item'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 2: RUNES (BAG + SOCKETED) */}
          {tab === 'runes' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs uppercase tracking-wider text-[#F4D98B]">
                    Rune di Tas ({bagRunes.length} Siap Pasang)
                  </span>
                </div>

                {bagRunes.length === 0 ? (
                  <div className="rounded-sm border border-[#3C332B] bg-[#141110] p-3 text-xs font-quill italic text-[#EFE6D5]/65">
                    Belum ada Rune tersimpan di tas. Gunakan opsi &ldquo;Simpan ke Tas&rdquo; saat mendapat Rune di Hadiah, Api Unggun, Altar Rune, atau Pasar.
                  </div>
                ) : (
                  <>
                    <div className="rounded-sm border border-[#3C332B] bg-[#141110] p-2">
                      <div className="text-[9.5px] font-display uppercase tracking-wider text-[#C9A66B] mb-1.5">
                        1. Select Target Card in Deck:
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 max-h-[110px] overflow-y-auto slim-scroll pr-0.5">
                        {uniqueDeckCards.map(({ card, count }) => {
                          const active = resolvedTargetCardId === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() => setSelectedCardId(card.id)}
                              className={`shrink-0 px-1.5 py-1 rounded-sm border text-[10px] flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-[#2C2014] border-[#F4D98B] text-[#FFFDF7]'
                                  : 'bg-[#191514] border-[#3C332B] text-[#EFE6D5]/80 hover:border-[#C9A66B]/60'
                              }`}
                            >
                              <img
                                src={getCardArt(card)}
                                alt={card.name}
                                style={getSkillArtImgStyle(card)}
                                className="w-5 h-5 rounded-sm object-cover border border-[#C9A66B]/40"
                              />
                              <span className="font-gothic text-[11px] max-w-[92px] truncate">
                                {card.name}
                              </span>
                              {(card.runes?.length ?? 0) > 0 && (
                                <span
                                  className={`text-[8.5px] font-mono ${
                                    card.runes!.length >= 2 ? 'text-[#FCD34D]' : 'text-[#93C5FD]'
                                  }`}
                                >
                                  [{card.runes!.length}/2R]
                                </span>
                              )}
                              {count > 1 && (
                                <span className="text-[9px] font-mono text-[#C9A66B]/70">
                                  x{count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {bagRunes.map((rid, idx) => {
                        const rune = resolveRuneMeta(rid);
                        return (
                          <div
                            key={`${rid}_${idx}`}
                            style={{ borderColor: `${rune.color}66` }}
                            className="rounded-sm border bg-[#161312] p-2.5 flex flex-col justify-between gap-2"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-gothic text-sm" style={{ color: rune.color }}>
                                  {rune.name}
                                </span>
                                <span className="text-[9px] font-mono text-[#C9A66B]">
                                  {rune.shortTag}
                                </span>
                              </div>
                              <p className="font-quill italic text-[11px] text-[#EFE6D5]/80 leading-snug">
                                {rune.description}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!resolvedTargetCardId}
                              onClick={() =>
                                onSocketInventoryRune(rid, resolvedTargetCardId, idx)
                              }
                              className="w-full py-1 rounded-sm wax-seal-btn text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-45"
                            >
                              Pasang ke Kartu Terpilih
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Socketed Cards */}
              <div className="pt-2 border-t border-[#C9A66B]/25 space-y-2">
                <span className="font-display text-xs uppercase tracking-wider text-[#93C5FD] block">
                  Kartu Ber-Rune / Di-Upgrade ({socketedCards.length})
                </span>
                {socketedCards.length === 0 ? (
                  <div className="text-xs font-quill italic text-[#EFE6D5]/60">
                    Belum ada kartu dengan Rune terpasang atau Upgrade.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {socketedCards.map(({ card, count }) => (
                      <div
                        key={card.id}
                        className="rounded-sm border border-[#4A6B82]/55 bg-[#151314] p-2 flex items-start gap-2"
                      >
                        <img
                          src={getCardArt(card)}
                          alt={card.name}
                          style={getSkillArtImgStyle(card)}
                          className="w-11 h-12 rounded-sm object-cover border border-[#C9A66B]/45 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-gothic text-sm text-[#FFFDF7] truncate">
                              {card.name} {count > 1 ? `x${count}` : ''}
                            </span>
                            {(card.upgradeLevel ?? 0) > 0 && (
                              <span className="px-1 rounded-sm bg-[#2B2210] border border-[#C9A66B]/60 text-[9px] font-mono text-[#FDE047]">
                                +{card.upgradeLevel}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {(card.runes ?? []).map((rid, rIdx) => {
                              const rm = resolveRuneMeta(rid);
                              return (
                                <span
                                  key={`${rid}_${rIdx}`}
                                  title={rm.description}
                                  style={{ borderColor: `${rm.color}77`, color: rm.color }}
                                  className="px-1.5 py-0.5 rounded-sm border bg-[#1B1721] text-[9px] font-mono"
                                >
                                  {rm.name} ({rm.shortTag})
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PASSIVES & FULL DECK */}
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
                  Isi Dek Saat Ini ({me.deckCardIds.length} Kartu)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {uniqueDeckCards.map(({ card, count }) => {
                    const costMeta = CHAMPION_COST_META[card.costType ?? 'mana'];
                    const comboMeta = CHAMPION_COMBO_META[inferCardComboColor(card)];
                    return (
                      <div
                        key={card.id}
                        className="rounded-sm border border-[#3C332B] bg-[#161312] p-2 flex items-start gap-2"
                      >
                        <img
                          src={getCardArt(card)}
                          alt={card.name}
                          style={getSkillArtImgStyle(card)}
                          className="w-10 h-12 rounded-sm object-cover border border-[#C9A66B]/45 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1 text-[8.5px] font-mono">
                            <span className={`px-1 rounded-sm border ${costMeta.bgCls}`}>
                              {card.isXCost
                                ? `X ${costMeta.shortUnit}`
                                : `${getEffectiveCardCost(card)} ${costMeta.shortUnit}`}
                            </span>
                            <span className={`px-1 rounded-sm border ${comboMeta.badgeCls}`}>
                              {comboMeta.attrTag}+{card.comboValue ?? 1}
                            </span>
                          </div>
                          <div className="font-gothic text-[13px] text-[#FFFDF7] truncate">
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
                          {(card.runes?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {card.runes!.map((rid, ri) => {
                                const rm = resolveRuneMeta(rid);
                                return (
                                  <span
                                    key={`${rid}_${ri}`}
                                    style={{ color: rm.color }}
                                    className="text-[8.5px] font-mono"
                                  >
                                    [{rm.shortTag}]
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
