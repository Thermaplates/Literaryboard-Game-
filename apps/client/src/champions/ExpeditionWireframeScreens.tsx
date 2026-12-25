import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Coins,
  Compass,
  Crown,
  Flame,
  Hammer,
  Heart,
  Shield,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHAMPION_RUNES,
  MAX_EQUIPPED_GEAR_SLOTS,
  formatEquipmentStatsSummary,
  getAllEquipmentCatalog,
  getCardRuneSlotTier,
  getEffectiveCardCost,
  getEquipmentCraftingPlan,
  getEquipmentGridSize,
  getEquipmentSellPrice,
  getRuneTier,
  resolveEquipmentItem,
  resolveExpeditionItemMeta,
  resolveRunPassiveMeta,
  resolveRuneMeta,
  type CampfireActionKind,
  type ChampionEquipmentCategory,
  type ChampionItemId,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRuneId,
  type ChampionSkillCard,
  type ExpeditionMerchantOffer,
} from '@aetherboard/shared';
import { EquipmentIcon } from './EquipmentIcon';
import { SpatialGridPanel, type SpatialBagItem } from './SpatialGridPanel';
import { getSkillArtImgStyle } from './skillArtStyle';

export interface ExpeditionWireframeScreensProps {
  state: ChampionRoomState;
  me: ChampionPlayerState;
  isHost: boolean;
  isSpectator: boolean;
  isDungeonPoi?: boolean;
  timerRemainingSec?: number | null;
  uniqueDeckCards: { card: ChampionSkillCard; count: number }[];
  onClaimRewardCard: (cardId: string) => void;
  onClaimRewardRune: (runeId: ChampionRuneId, targetCardId: string) => void;
  onClaimRewardPassive: (passiveId: string) => void;
  onClaimRewardGear?: (equipmentId: string) => void;
  onBuyEquipment?: (equipmentId: string, autoEquip?: boolean) => void;
  onUnequipGear?: (slotIndex: number) => void;
  onSellGear?: (source: 'equipped' | 'bag', index: number) => void;
  onSellItem?: (itemId: ChampionItemId) => void;
  onSellRune?: (runeId: ChampionRuneId, runeIndex: number) => void;
  onProceedToPaths: () => void;
  onCampfireAction: (
    action: CampfireActionKind,
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onRuneForgeUnsocket?: (targetCardId: string, runeIndex: number) => void;
  onEventChoice: (choiceId: string) => void;
  onToggleNodeReady: () => void;
}

function getCardFallbackArt(card: ChampionSkillCard): string {
  if (card.artUrl) return card.artUrl;
  if (card.category === 'defend') return '/uploads/art/1797411102466_shield.webp';
  if (card.category === 'attack') return '/uploads/art/1797410775024_slash.webp';
  return '/uploads/art/1797411408615_Ascend.webp';
}

export const ExpeditionWireframeScreens: React.FC<ExpeditionWireframeScreensProps> = ({
  state,
  me,
  isHost,
  isSpectator,
  isDungeonPoi: isDungeonPoiProp,
  timerRemainingSec = null,
  uniqueDeckCards,
  onClaimRewardCard,
  onClaimRewardRune,
  onClaimRewardPassive,
  onClaimRewardGear,
  onBuyEquipment,
  onUnequipGear,
  onSellGear,
  onSellItem,
  onSellRune,
  onProceedToPaths,
  onCampfireAction,
  onMerchantBuy,
  onRuneForgeApply,
  onRuneForgeUnsocket,
  onEventChoice,
  onToggleNodeReady,
}) => {
  const exp = state.expedition!;
  const isDungeonPoi = isDungeonPoiProp ?? Boolean(state.dungeon && state.phase === 'dungeon_explore');

  // Shared Deck Target Card
  const [targetCardId, setTargetCardId] = useState<string>('');
  const resolvedTargetCardId =
    targetCardId && uniqueDeckCards.some((d) => d.card.id === targetCardId)
      ? targetCardId
      : uniqueDeckCards[0]?.card.id ?? '';
  const resolvedTargetCard =
    uniqueDeckCards.find((d) => d.card.id === resolvedTargetCardId)?.card ?? null;

  // === MERCHANT & SMITH STATE ===
  const [shopTab, setShopTab] = useState<'merchant' | 'smith'>('merchant');
  const [smithCat, setSmithCat] = useState<
    'all' | 'ready_craft' | ChampionEquipmentCategory | 'legendary'
  >('all');
  const [smithSellTab, setSmithSellTab] = useState<'item' | 'rune'>('item');
  const [selectedShopDetail, setSelectedShopDetail] = useState<
    | { kind: 'equip'; equipmentId: string; equippedSlotIdx?: number }
    | { kind: 'offer'; offer: ExpeditionMerchantOffer }
    | null
  >(null);

  // === RUNE FORGE (MEJA RUNE) STATE ===
  const [selectedPedestalIdx, setSelectedPedestalIdx] = useState<number>(0);

  // === SAFE ZONE (CAMPFIRE) STATE ===
  const [safeSection, setSafeSection] = useState<
    'rest' | 'consumable' | 'upgrade' | 'rune' | 'reincarnation'
  >('rest');

  // === REWARD STATE ===
  const [rewardTab, setRewardTab] = useState<'card' | 'drop' | 'rune' | 'passive'>('card');
  const [selectedSpatialItem, setSelectedSpatialItem] = useState<{
    source: 'tas' | 'drop';
    item: SpatialBagItem;
  } | null>(null);

  const players = useMemo(
    () => state.playerOrder.map((id) => state.players[id]).filter(Boolean),
    [state.playerOrder, state.players]
  );
  const readyMap = exp.readyToProceedSeats ?? {};
  const readyCount = players.filter((p) => readyMap[p.seatId]).length;
  const amReady = Boolean(readyMap[me.seatId]);

  const ownedAllGearIds = useMemo(
    () => [...(me.equippedGearIds ?? []), ...(me.gearInventoryIds ?? [])],
    [me.equippedGearIds, me.gearInventoryIds]
  );

  const readySmithCraftIds = useMemo(() => {
    const hasDisc = me.runPassiveIds.includes('merchant_greed');
    const ready = new Set<string>();
    for (const item of getAllEquipmentCatalog()) {
      const plan = getEquipmentCraftingPlan(item.id, ownedAllGearIds, hasDisc);
      if (plan.isCraftOnly && plan.allComponentsOwned) {
        ready.add(item.id);
      }
    }
    return ready;
  }, [ownedAllGearIds, me.runPassiveIds]);

  const smithEquipmentList = useMemo(() => {
    const all = getAllEquipmentCatalog();
    return all.filter((item) => {
      if (smithCat === 'ready_craft') return readySmithCraftIds.has(item.id);
      if (smithCat === 'legendary') return item.tier === 'legendary';
      if (smithCat !== 'all' && item.category !== smithCat) return false;
      return true;
    });
  }, [smithCat, readySmithCraftIds]);

  const renderProceedButton = (label: string) => {
    if (isDungeonPoi) {
      return (
        <button
          type="button"
          onClick={onProceedToPaths}
          className="px-3.5 py-1.5 rounded-[2px] border border-[#C9A66B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-bold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer inline-flex items-center gap-1.5"
        >
          Tutup & Kembali
          <X className="w-3.5 h-3.5" />
        </button>
      );
    }
    if (isHost) {
      return (
        <button
          type="button"
          onClick={onProceedToPaths}
          className="px-4 py-1.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider text-[#FFFDF7] cursor-pointer inline-flex items-center gap-1.5 shadow-[2px_2px_0_#000]"
        >
          {label}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled={isSpectator}
        onClick={onToggleNodeReady}
        className={`px-3.5 py-1.5 rounded-[2px] border font-condensed font-bold text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5 ${
          amReady
            ? 'border-[#4ADE80] bg-[#143320] text-[#86EFAC]'
            : 'border-[#C9A66B] bg-[#211915] text-[#F4D98B]'
        }`}
      >
        <Check className="w-3.5 h-3.5" />
        {amReady ? `Siap (${readyCount}/${players.length})` : `Tandai Siap (${readyCount}/${players.length})`}
      </button>
    );
  };

  // =========================================================================
  // 1. MERCHANT & SMITH (WIREFRAME IMAGE 1)
  // =========================================================================
  if (state.phase === 'merchant') {
    const hasDiscount = me.runPassiveIds.includes('merchant_greed');
    const equippedIds = me.equippedGearIds ?? [];
    const bagItems = (me.items ?? []).filter((it) => it.quantity > 0);
    const bagRunes = me.runeInventory ?? [];

    const passiveOffers = exp.merchantOffers.filter(
      (o) => o.kind === 'passive' || o.kind === 'card' || o.kind === 'heal' || o.kind === 'remove_card'
    );
    const itemOffers = exp.merchantOffers.filter((o) => o.kind === 'item' || o.kind === 'rune');

    return (
      <div
        className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#0B0908] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,9,8,0.88), rgba(8,6,6,0.96)), url('/ui/bg-expedition.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Minimal Top Header */}
        <header className="shrink-0 h-11 sm:h-12 px-3 sm:px-5 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Store className="w-4 h-4 text-[#F4D98B] shrink-0" />
            <span className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.14em] text-[#FFFDF7] truncate">
              {shopTab === 'merchant' ? 'Merchant' : 'Smith · Forge Equipment'}
            </span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#C9A66B]">
              Lantai {exp.currentStage}/{exp.totalStages}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {timerRemainingSec !== null && timerRemainingSec > 0 && (
              <span className="font-mono text-[11px] text-[#FCD34D]">{timerRemainingSec}s</span>
            )}
            {renderProceedButton('Tinggalkan Toko')}
          </div>
        </header>

        {/* Main Wireframe Body: Left Sidebar (Merchant/Smith + Gold Profile) | Right Main Frame | Optional Detail Popover */}
        <main className="flex-1 min-h-0 p-2.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-4 overflow-hidden max-w-[1440px] w-full mx-auto">
          {/* LEFT SIDEBAR (2.5 cols -> md:col-span-3) */}
          <aside className="md:col-span-3 flex flex-row md:flex-col justify-between gap-2 min-h-0 shrink-0">
            {/* Merchant / Smith Vertical Tabs */}
            <div className="flex flex-row md:flex-col gap-1.5 flex-1 md:flex-none">
              <button
                type="button"
                onClick={() => {
                  setShopTab('merchant');
                  setSelectedShopDetail(null);
                }}
                className={`flex-1 md:flex-none px-3 py-2 sm:py-2.5 rounded-[2px] border text-left font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition flex items-center justify-between ${
                  shopTab === 'merchant'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7] shadow-[2px_2px_0_#000]'
                    : 'border-[#4A3E33] bg-[#161210] text-[#A89E8E] hover:border-[#C9A66B]'
                }`}
              >
                <span>Merchant</span>
                <Store className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShopTab('smith');
                  setSelectedShopDetail(null);
                }}
                className={`flex-1 md:flex-none px-3 py-2 sm:py-2.5 rounded-[2px] border text-left font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition flex items-center justify-between ${
                  shopTab === 'smith'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7] shadow-[2px_2px_0_#000]'
                    : 'border-[#4A3E33] bg-[#161210] text-[#A89E8E] hover:border-[#C9A66B]'
                }`}
              >
                <span>Smith</span>
                <Hammer className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Bottom-Left: Gold Profile Player Box */}
            <div className="rounded-[2px] border border-[#C9A66B]/60 bg-[#15110F]/95 p-2.5 sm:p-3 flex items-center md:flex-col md:items-stretch gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-[2px] border border-[#C9A66B]/60 overflow-hidden bg-[#0D0A09] shrink-0">
                  {me.artUrl ? (
                    <img src={me.artUrl} alt={me.championName} className="w-full h-full object-cover object-top" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#C9A66B]">
                      <Crown className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-condensed font-extrabold text-xs sm:text-sm uppercase text-[#FFFDF7] truncate">
                    {me.championName}
                  </div>
                  <div className="font-mono text-[10px] text-[#A89E8E] truncate">
                    HP {me.hp.toLocaleString('id-ID')}/{me.maxHp.toLocaleString('id-ID')}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 md:pt-2 md:border-t md:border-white/10">
                <div className="flex items-center gap-1 text-[#FACC15] font-mono text-xs sm:text-sm font-bold">
                  <Coins className="w-3.5 h-3.5" />
                  {me.gold.toLocaleString('id-ID')} G
                </div>
                {hasDiscount && (
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-[#143320] border border-[#4ADE80]/50 font-mono text-[9px] text-[#86EFAC]">
                    -20%
                  </span>
                )}
              </div>
            </div>
          </aside>

          {/* CENTER MAIN BOX (md:col-span-6 when detail open, else md:col-span-9) */}
          <section
            className={`${
              selectedShopDetail ? 'md:col-span-6' : 'md:col-span-9'
            } min-h-0 rounded-[2px] border border-[#C9A66B]/65 bg-[#14100E]/95 p-2.5 sm:p-3.5 flex flex-col gap-2.5 overflow-hidden`}
          >
            {shopTab === 'smith' ? (
              <>
                {/* Top Center Filter Bar */}
                <div className="flex flex-wrap items-center justify-center gap-1 shrink-0 pb-1.5 border-b border-white/10">
                  {(
                    [
                      ['all', 'Semua'],
                      ['ready_craft', `★ Siap Craft (${readySmithCraftIds.size})`],
                      ['attack', 'Attack'],
                      ['magic', 'Magic'],
                      ['defense', 'Defense'],
                      ['legendary', 'Legendary'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSmithCat(id)}
                      className={`px-2.5 py-1 rounded-[2px] border font-condensed font-bold text-[10.5px] sm:text-xs uppercase tracking-wider cursor-pointer transition ${
                        smithCat === id
                          ? 'border-[#F4D98B] bg-[#302016] text-[#FFFDF7]'
                          : id === 'ready_craft' && readySmithCraftIds.size > 0
                            ? 'border-[#4ADE80] bg-[#132C1E] text-[#86EFAC]'
                            : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E] hover:text-[#FFFDF7]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Split: Left (2x3 Equipped Slots + Bottom Jual Item/Rune) | Right (4-col Equipment Grid) */}
                <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 gap-3 overflow-hidden">
                  {/* Left: 2x3 Equipped Slots + Jual */}
                  <div className="sm:col-span-5 flex flex-col justify-between gap-2 min-h-0">
                    <div>
                      <div className="font-condensed font-bold text-[10.5px] uppercase tracking-wider text-[#C9A66B] mb-1.5">
                        Slot Terpasang ({equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 max-w-[160px]">
                        {Array.from({ length: MAX_EQUIPPED_GEAR_SLOTS }, (_, slotIdx) => {
                          const eqId = equippedIds[slotIdx];
                          const eq = eqId ? resolveEquipmentItem(eqId) : null;
                          const isSel =
                            selectedShopDetail?.kind === 'equip' &&
                            selectedShopDetail.equippedSlotIdx === slotIdx;
                          return (
                            <button
                              key={`smith-slot-${slotIdx}`}
                              type="button"
                              disabled={!eq}
                              onClick={() =>
                                eq &&
                                setSelectedShopDetail({
                                  kind: 'equip',
                                  equipmentId: eq.id,
                                  equippedSlotIdx: slotIdx,
                                })
                              }
                              style={{ borderColor: isSel ? '#FFFDF7' : eq ? eq.color : undefined }}
                              className={`aspect-square rounded-[2px] border flex flex-col items-center justify-center p-1 transition ${
                                eq
                                  ? 'bg-[#201815] cursor-pointer hover:brightness-125'
                                  : 'border-[#3A3129] bg-[#0F0C0B] text-[#5C5145] cursor-default'
                              }`}
                            >
                              {eq ? (
                                <>
                                  <EquipmentIcon item={eq} className="w-7 h-7" />
                                  <span className="font-mono text-[8px] truncate w-full text-center text-[#EFE6D5]/80">
                                    {eq.name.split(' ')[0]}
                                  </span>
                                </>
                              ) : (
                                <span className="font-condensed text-[9px] uppercase">Slot</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bottom-left: Jual Item / Rune */}
                    <div className="rounded-[2px] border border-[#4A3E33] bg-[#100D0C] p-2 space-y-1.5 shrink-0">
                      <div className="flex items-center justify-between">
                        <span className="font-condensed font-bold text-[10.5px] uppercase tracking-wider text-[#F4D98B]">
                          Jual Cepat
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSmithSellTab('item')}
                            className={`px-1.5 py-0.5 rounded-[2px] border font-condensed font-bold text-[9.5px] uppercase cursor-pointer ${
                              smithSellTab === 'item'
                                ? 'border-[#F4D98B] bg-[#2D1F15] text-[#FFFDF7]'
                                : 'border-[#3B322A] bg-[#15110F] text-[#A89E8E]'
                            }`}
                          >
                            Item ({bagItems.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setSmithSellTab('rune')}
                            className={`px-1.5 py-0.5 rounded-[2px] border font-condensed font-bold text-[9.5px] uppercase cursor-pointer ${
                              smithSellTab === 'rune'
                                ? 'border-[#F4D98B] bg-[#2D1F15] text-[#FFFDF7]'
                                : 'border-[#3B322A] bg-[#15110F] text-[#A89E8E]'
                            }`}
                          >
                            Rune ({bagRunes.length})
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-0.5">
                        {smithSellTab === 'item' ? (
                          bagItems.length === 0 ? (
                            <span className="text-[10px] text-[#7A6F62] italic">Tidak ada item.</span>
                          ) : (
                            bagItems.map((it) => {
                              const meta = resolveExpeditionItemMeta(it.itemId);
                              const sellVal = Math.max(15, Math.round(meta.price * 0.5));
                              return (
                                <button
                                  key={`sell-it-${it.itemId}`}
                                  type="button"
                                  disabled={!onSellItem || isSpectator}
                                  onClick={() => onSellItem?.(it.itemId)}
                                  title={`Jual ${meta.name} (+${sellVal}G)`}
                                  className="shrink-0 w-12 h-12 rounded-[2px] border border-[#5B4834] hover:border-[#FCA5A5] bg-[#191412] flex flex-col items-center justify-center p-1 cursor-pointer disabled:opacity-45"
                                >
                                  <span className="font-condensed font-bold text-[9px] text-[#EFE6D5] truncate w-full text-center">
                                    {meta.name.split(' ')[0]}
                                  </span>
                                  <span className="font-mono text-[8.5px] text-[#FACC15]">+{sellVal}G</span>
                                </button>
                              );
                            })
                          )
                        ) : bagRunes.length === 0 ? (
                          <span className="text-[10px] text-[#7A6F62] italic">Tidak ada rune.</span>
                        ) : (
                          bagRunes.map((rId, rIdx) => {
                            const rm = resolveRuneMeta(rId);
                            const sellVal = Math.max(25, Math.round(rm.price * 0.5));
                            return (
                              <button
                                key={`sell-rn-${rId}-${rIdx}`}
                                type="button"
                                disabled={!onSellRune || isSpectator}
                                onClick={() => onSellRune?.(rId, rIdx)}
                                title={`Jual ${rm.name} (+${sellVal}G)`}
                                style={{ borderColor: `${rm.color}88` }}
                                className="shrink-0 w-12 h-12 rounded-[2px] border hover:border-[#FCA5A5] bg-[#1B1322] flex flex-col items-center justify-center p-1 cursor-pointer disabled:opacity-45"
                              >
                                <Sparkles className="w-3.5 h-3.5" style={{ color: rm.color }} />
                                <span className="font-mono text-[8.5px] text-[#FACC15]">+{sellVal}G</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: 4-Column Equipment Grid */}
                  <div className="sm:col-span-7 min-h-0 overflow-y-auto slim-scroll pr-1">
                    <div className="grid grid-cols-4 gap-1.5">
                      {smithEquipmentList.map((eq) => {
                        const plan = getEquipmentCraftingPlan(
                          eq.id,
                          [...(me.equippedGearIds ?? []), ...(me.gearInventoryIds ?? [])],
                          hasDiscount
                        );
                        const effectiveCost = plan.isCraftOnly
                          ? plan.combineCost
                          : hasDiscount
                            ? Math.round(eq.price * 0.8)
                            : eq.price;
                        const isSel =
                          selectedShopDetail?.kind === 'equip' &&
                          selectedShopDetail.equipmentId === eq.id &&
                          selectedShopDetail.equippedSlotIdx === undefined;
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            onClick={() =>
                              setSelectedShopDetail({ kind: 'equip', equipmentId: eq.id })
                            }
                            style={{ borderColor: isSel ? '#FFFDF7' : `${eq.color}99` }}
                            className={`relative aspect-square rounded-[2px] border bg-[#191412] flex flex-col items-center justify-center p-1 cursor-pointer transition ${
                              isSel
                                ? 'border-2 shadow-[0_0_10px_rgba(244,217,139,0.5)]'
                                : 'hover:brightness-125'
                            }`}
                          >
                            <EquipmentIcon item={eq} className="w-7 h-7 sm:w-8 sm:h-8" />
                            <span className="mt-0.5 font-mono text-[8.5px] text-[#FACC15] font-bold">
                              {effectiveCost}G
                            </span>
                            {readySmithCraftIds.has(eq.id) ? (
                              <span className="absolute top-0.5 left-0.5 px-1 rounded-[1px] bg-[#14532D] border border-[#4ADE80] font-mono text-[7px] font-bold text-[#DCFCE7]">
                                CRAFT
                              </span>
                            ) : eq.tier === 'legendary' ? (
                              <span className="absolute top-0.5 right-0.5 text-[8px] font-mono text-[#FACC15]">
                                ★
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* MERCHANT TAB: Left Passive 5-row list | Right Item 4-col Grid */
              <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 gap-3 overflow-hidden">
                {/* Left: Pasive / Layanan (5 horizontal bars) */}
                <div className="sm:col-span-6 min-h-0 flex flex-col gap-1.5">
                  <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B] text-center">
                    Pasive & Jasa
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto slim-scroll space-y-1.5 pr-0.5">
                    {passiveOffers.map((offer) => {
                      const sold = !offer.unlimited && offer.soldToSeats?.includes(me.seatId);
                      const price = hasDiscount ? Math.round(offer.price * 0.8) : offer.price;
                      const isSel =
                        selectedShopDetail?.kind === 'offer' &&
                        selectedShopDetail.offer.id === offer.id;
                      return (
                        <button
                          key={offer.id}
                          type="button"
                          onClick={() => setSelectedShopDetail({ kind: 'offer', offer })}
                          className={`w-full text-left px-3 py-2.5 rounded-[2px] border flex items-center justify-between gap-2 cursor-pointer transition ${
                            sold
                              ? 'border-[#332B24] bg-[#100D0C] opacity-45'
                              : isSel
                                ? 'border-[#F4D98B] bg-[#2B1D16]'
                                : 'border-[#544434] bg-[#191412] hover:border-[#C9A66B]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-condensed font-bold text-xs sm:text-sm uppercase text-[#FFFDF7] truncate">
                              {offer.title}
                            </div>
                            <div className="text-[10px] text-[#A89E8E] truncate">
                              {offer.description}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#FACC15] shrink-0">
                            {sold ? 'TERBELI' : `${price}G`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Item & Rune (4-col Grid) */}
                <div className="sm:col-span-6 min-h-0 flex flex-col gap-1.5">
                  <div className="font-condensed font-bold text-xs uppercase tracking-[0.16em] text-[#C9A66B] text-center">
                    Item & Rune
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto slim-scroll pr-0.5">
                    <div className="grid grid-cols-4 gap-1.5">
                      {Array.from({ length: Math.max(16, itemOffers.length) }, (_, idx) => {
                        const offer = itemOffers[idx];
                        if (!offer) {
                          return (
                            <div
                              key={`m-empty-${idx}`}
                              className="aspect-square rounded-[2px] border border-[#352C24]/70 bg-[#0F0C0B]/80"
                            />
                          );
                        }
                        const sold = !offer.unlimited && offer.soldToSeats?.includes(me.seatId);
                        const price = hasDiscount ? Math.round(offer.price * 0.8) : offer.price;
                        const isSel =
                          selectedShopDetail?.kind === 'offer' &&
                          selectedShopDetail.offer.id === offer.id;
                        const color =
                          offer.kind === 'rune' && offer.runeId
                            ? resolveRuneMeta(offer.runeId).color
                            : offer.itemId
                              ? resolveExpeditionItemMeta(offer.itemId).color
                              : '#F4D98B';
                        return (
                          <button
                            key={offer.id}
                            type="button"
                            onClick={() => setSelectedShopDetail({ kind: 'offer', offer })}
                            style={{ borderColor: isSel ? '#FFFDF7' : `${color}AA` }}
                            className={`aspect-square rounded-[2px] border bg-[#191412] flex flex-col items-center justify-center p-1 cursor-pointer transition ${
                              sold ? 'opacity-40 grayscale' : 'hover:brightness-125'
                            } ${isSel ? 'border-2 shadow-[0_0_10px_rgba(244,217,139,0.5)]' : ''}`}
                          >
                            <Sparkles className="w-5 h-5" style={{ color }} />
                            <span className="mt-0.5 font-condensed font-bold text-[8.5px] uppercase text-[#FFFDF7] truncate w-full text-center">
                              {offer.title.split(' ')[0]}
                            </span>
                            <span className="font-mono text-[8.5px] text-[#FACC15]">
                              {sold ? '✓' : `${price}G`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* RIGHT DETAIL POPOVER PANEL (Wireframe Image 1 right box: Icon | Name, Rarity, Type, Recipe, Desk) */}
          {selectedShopDetail && (
            <aside className="md:col-span-3 min-h-0 rounded-[2px] border border-[#F4D98B]/80 bg-[#171210]/98 p-3 flex flex-col justify-between gap-2.5 overflow-y-auto slim-scroll">
              {selectedShopDetail.kind === 'equip' ? (() => {
                const eq = resolveEquipmentItem(selectedShopDetail.equipmentId);
                const plan = getEquipmentCraftingPlan(
                  eq.id,
                  [...(me.equippedGearIds ?? []), ...(me.gearInventoryIds ?? [])],
                  hasDiscount
                );
                const effectiveCost = plan.isCraftOnly
                  ? plan.combineCost
                  : hasDiscount
                    ? Math.round(eq.price * 0.8)
                    : eq.price;
                const ownedCompCount = plan.components.filter((c) => c.owned).length;
                const canAffordCraft = plan.isCraftOnly
                  ? plan.allComponentsOwned && me.gold >= effectiveCost
                  : me.gold >= effectiveCost;
                const size = getEquipmentGridSize(eq);
                const isEquipped = selectedShopDetail.equippedSlotIdx !== undefined;
                const sellVal = getEquipmentSellPrice(eq);
                return (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <div
                          style={{ borderColor: eq.color }}
                          className="w-14 h-14 rounded-[2px] border-2 bg-[#0F0C0B] flex items-center justify-center shrink-0"
                        >
                          <EquipmentIcon item={eq} className="w-10 h-10" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-condensed font-extrabold text-sm sm:text-base uppercase leading-tight"
                            style={{ color: eq.color }}
                          >
                            {eq.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#C9A66B] uppercase mt-0.5">
                            {eq.tier} · {eq.category} · Grid {size.w}×{size.h}
                          </div>
                          <div className="font-mono text-xs text-[#FACC15] font-bold mt-0.5">
                            {isEquipped ? `Jual: +${sellVal}G` : `${effectiveCost} Gold`}
                          </div>
                        </div>
                      </div>

                      {plan.components.length > 0 && (
                        <div className="rounded-[2px] border border-[#4A3E33] bg-[#100D0C] p-2 space-y-1">
                          <div className="font-condensed font-bold text-[10px] uppercase tracking-wider text-[#F4D98B]">
                            Resep Craft ({ownedCompCount}/{plan.components.length} dimiliki)
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {plan.components.map((comp, i) => (
                              <span
                                key={`${comp.item.id}-${i}`}
                                className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9.5px] ${
                                  comp.owned
                                    ? 'border-[#4ADE80]/60 bg-[#12261A] text-[#86EFAC]'
                                    : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E]'
                                }`}
                              >
                                {comp.item.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="text-[11px] text-[#EFE6D5]/90 leading-relaxed space-y-1">
                        <div className="font-mono text-[10.5px] text-[#86EFAC]">
                          {formatEquipmentStatsSummary(eq.stats).join(' · ')}
                        </div>
                        {eq.uniquePassive && (
                          <p className="text-[#F4D98B]/90">
                            <strong className="uppercase">{eq.uniquePassive.name}:</strong>{' '}
                            {eq.uniquePassive.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                      {isEquipped ? (
                        <div className="flex gap-1.5">
                          {onUnequipGear && (
                            <button
                              type="button"
                              onClick={() => {
                                onUnequipGear(selectedShopDetail.equippedSlotIdx!);
                                setSelectedShopDetail(null);
                              }}
                              className="flex-1 py-1.5 rounded-[2px] border border-[#C9A66B] bg-[#211915] font-condensed font-bold text-xs uppercase text-[#F4D98B] cursor-pointer"
                            >
                              Lepas
                            </button>
                          )}
                          {onSellGear && (
                            <button
                              type="button"
                              onClick={() => {
                                onSellGear('equipped', selectedShopDetail.equippedSlotIdx!);
                                setSelectedShopDetail(null);
                              }}
                              className="flex-1 py-1.5 rounded-[2px] border border-[#F43F5E] bg-[#3B1218] font-condensed font-bold text-xs uppercase text-[#FECACA] cursor-pointer"
                            >
                              Jual (+{sellVal}G)
                            </button>
                          )}
                        </div>
                      ) : (
                        onBuyEquipment && (
                          <button
                            type="button"
                            disabled={isSpectator || !canAffordCraft}
                            onClick={() => onBuyEquipment(eq.id, true)}
                            className="w-full py-2 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                          >
                            {plan.isCraftOnly ? 'Craft Equipment' : 'Beli & Pasang'} ({effectiveCost}G)
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedShopDetail(null)}
                        className="w-full py-1 rounded-[2px] border border-[#4A3E33] bg-[#14100E] font-condensed text-[11px] uppercase text-[#A89E8E] cursor-pointer"
                      >
                        Tutup Detail
                      </button>
                    </div>
                  </>
                );
              })() : (() => {
                const offer = selectedShopDetail.offer;
                const sold = !offer.unlimited && offer.soldToSeats?.includes(me.seatId);
                const price = hasDiscount ? Math.round(offer.price * 0.8) : offer.price;
                const needsTargetCard = offer.kind === 'remove_card' || offer.kind === 'rune';
                return (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="w-12 h-12 rounded-[2px] border border-[#C9A66B] bg-[#0F0C0B] flex items-center justify-center shrink-0 text-[#F4D98B]">
                          <Sparkles className="w-6 h-6" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-condensed font-extrabold text-sm sm:text-base uppercase text-[#FFFDF7]">
                            {offer.title}
                          </div>
                          <div className="font-mono text-[10px] text-[#C9A66B] uppercase">
                            {offer.kind}
                          </div>
                          <div className="font-mono text-xs text-[#FACC15] font-bold">
                            {price} Gold
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#EFE6D5]/85 leading-relaxed">
                        {offer.description}
                      </p>

                      {needsTargetCard && (
                        <div className="space-y-1">
                          <div className="font-condensed font-bold text-[10px] uppercase text-[#C9A66B]">
                            Target Kartu:
                          </div>
                          <select
                            value={resolvedTargetCardId}
                            onChange={(e) => setTargetCardId(e.target.value)}
                            className="w-full rounded-[2px] border border-[#C9A66B]/60 bg-[#0F0C0B] px-2 py-1 text-xs text-[#FFFDF7]"
                          >
                            {offer.kind === 'rune' && <option value="__bag__">Simpan ke Tas</option>}
                            {uniqueDeckCards.map(({ card }) => (
                              <option key={card.id} value={card.id}>
                                {card.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        disabled={isSpectator || sold || me.gold < price}
                        onClick={() =>
                          onMerchantBuy(offer.id, needsTargetCard ? resolvedTargetCardId : undefined)
                        }
                        className="w-full py-2 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                      >
                        {sold ? 'Sudah Dibeli' : `Beli (${price}G)`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedShopDetail(null)}
                        className="w-full py-1 rounded-[2px] border border-[#4A3E33] bg-[#14100E] font-condensed text-[11px] uppercase text-[#A89E8E] cursor-pointer"
                      >
                        Tutup Detail
                      </button>
                    </div>
                  </>
                );
              })()}
            </aside>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // 2. ALTAR / EVENT (WIREFRAME IMAGE 2 LEFT: 3 WIDE HORIZONTAL BARS)
  // =========================================================================
  if (state.phase === 'event' && exp.activeEvent) {
    const evt = exp.activeEvent;
    const myOutcome = evt.resolvedBySeats?.[me.seatId];

    return (
      <div
        className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#0B0908] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,9,8,0.88), rgba(8,6,6,0.96)), url('/ui/bg-expedition.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <header className="shrink-0 h-11 sm:h-12 px-4 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#C084FC]" />
            <span className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.14em] text-[#FFFDF7]">
              Altar Peristiwa · Lantai {exp.currentStage}
            </span>
          </div>
          {renderProceedButton('Lanjutkan')}
        </header>

        <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 sm:px-10 py-6 max-w-[920px] w-full mx-auto gap-5 overflow-y-auto">
          <div className="text-center space-y-1.5 max-w-2xl">
            <h1 className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7]">{evt.title}</h1>
            <p className="font-quill italic text-xs sm:text-sm text-[#EFE6D5]/80 leading-relaxed">
              {evt.description}
            </p>
          </div>

          {myOutcome ? (
            <div className="w-full rounded-[2px] border border-[#4ADE80]/60 bg-[#122219]/95 p-5 text-center space-y-2">
              <div className="font-condensed font-extrabold text-sm uppercase tracking-widest text-[#86EFAC]">
                Pilihan Diterima
              </div>
              <p className="text-sm sm:text-base text-[#FFFDF7]">{myOutcome}</p>
            </div>
          ) : (
            <div className="w-full space-y-3">
              {evt.choices.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  disabled={isSpectator}
                  onClick={() => onEventChoice(ch.id)}
                  className="w-full text-left px-4 sm:px-6 py-4 rounded-[2px] border border-[#C9A66B]/70 hover:border-[#FFFDF7] bg-[#171210]/95 hover:bg-[#241915] transition cursor-pointer flex items-center justify-between gap-4 shadow-[3px_3px_0_#000] disabled:opacity-45"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-[2px] border border-[#C9A66B]/60 bg-[#0F0C0B] font-mono text-xs font-bold text-[#F4D98B] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-wider text-[#FFFDF7]">
                        {ch.label}
                      </div>
                      <div className="text-xs text-[#C9A66B]/85 mt-0.5">{ch.hint}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#F4D98B] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // 3. MEJA RUNE / RUNE FORGE (WIREFRAME IMAGE 2 CENTER: 5 STAGGERED DIAMONDS | DESKRIPSI RUNE)
  // =========================================================================
  if (state.phase === 'rune_forge') {
    const forgeRunes =
      exp.forgeRunes.length > 0 ? exp.forgeRunes : CHAMPION_RUNES.slice(0, 3).map((r) => r.id);
    const alreadyForged = Boolean(exp.forgeUsedBySeats?.[me.seatId]);
    const cardInstalled = resolvedTargetCard?.runes ?? [];

    // 5 diamond slots: 0..2 left column (3 forge runes), 3..4 right staggered column (installed runes on selected card)
    const pedestalSlots: Array<{
      slotIdx: number;
      source: 'forge' | 'installed';
      runeId: ChampionRuneId | null;
      installedIndex?: number;
    }> = [
      { slotIdx: 0, source: 'forge', runeId: forgeRunes[0] ?? null },
      { slotIdx: 1, source: 'forge', runeId: forgeRunes[1] ?? null },
      { slotIdx: 2, source: 'forge', runeId: forgeRunes[2] ?? null },
      { slotIdx: 3, source: 'installed', runeId: cardInstalled[0] ?? null, installedIndex: 0 },
      { slotIdx: 4, source: 'installed', runeId: cardInstalled[1] ?? null, installedIndex: 1 },
    ];

    const activeSlot = pedestalSlots[selectedPedestalIdx] ?? pedestalSlots[0];
    const activeRuneMeta = activeSlot?.runeId ? resolveRuneMeta(activeSlot.runeId) : null;

    return (
      <div
        className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#0B0908] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,9,8,0.88), rgba(8,6,6,0.96)), url('/ui/bg-expedition.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <header className="shrink-0 h-11 sm:h-12 px-4 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C084FC]" />
            <span className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.14em] text-[#FFFDF7]">
              Meja Rune · Altar Tempa
            </span>
          </div>
          {renderProceedButton('Tinggalkan Altar')}
        </header>

        <main className="flex-1 min-h-0 p-3 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 max-w-[1280px] w-full mx-auto overflow-hidden">
          {/* LEFT HALF: 5 Staggered Diamond Pedestal (3 left + 2 right) */}
          <section className="md:col-span-5 flex items-center justify-center">
            <div className="flex items-center gap-10 sm:gap-14">
              {/* Left 3 Diamonds (Altar Runes) */}
              <div className="flex flex-col gap-8 sm:gap-10">
                {pedestalSlots.slice(0, 3).map((slot) => {
                  const rm = slot.runeId ? resolveRuneMeta(slot.runeId) : null;
                  const isSel = selectedPedestalIdx === slot.slotIdx;
                  return (
                    <button
                      key={`ped-${slot.slotIdx}`}
                      type="button"
                      onClick={() => setSelectedPedestalIdx(slot.slotIdx)}
                      style={{ borderColor: isSel ? '#FFFDF7' : rm ? rm.color : '#4A3E33' }}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rotate-45 rounded-[2px] border-2 bg-[#1A1320] flex items-center justify-center cursor-pointer transition ${
                        isSel
                          ? 'scale-110 shadow-[0_0_20px_rgba(244,217,139,0.55)]'
                          : 'hover:brightness-125'
                      } ${alreadyForged ? 'opacity-50' : ''}`}
                    >
                      <div className="-rotate-45 flex flex-col items-center">
                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: rm?.color ?? '#7A6F62' }} />
                        <span className="font-mono text-[8.5px] font-bold mt-0.5" style={{ color: rm?.color }}>
                          {rm ? rm.shortTag.slice(0, 6) : '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right 2 Staggered Diamonds (Installed Runes on Target Card for Cabut) */}
              <div className="flex flex-col gap-10 sm:gap-12">
                {pedestalSlots.slice(3, 5).map((slot) => {
                  const rm = slot.runeId ? resolveRuneMeta(slot.runeId) : null;
                  const isSel = selectedPedestalIdx === slot.slotIdx;
                  return (
                    <button
                      key={`ped-${slot.slotIdx}`}
                      type="button"
                      onClick={() => setSelectedPedestalIdx(slot.slotIdx)}
                      style={{ borderColor: isSel ? '#FFFDF7' : rm ? rm.color : '#4A3E33' }}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rotate-45 rounded-[2px] border-2 bg-[#14100E] flex items-center justify-center cursor-pointer transition ${
                        isSel
                          ? 'scale-110 shadow-[0_0_20px_rgba(192,132,252,0.5)]'
                          : 'hover:brightness-125'
                      }`}
                    >
                      <div className="-rotate-45 flex flex-col items-center">
                        <Sparkles className="w-5 h-5" style={{ color: rm?.color ?? '#5C5145' }} />
                        <span className="font-mono text-[8px] uppercase text-[#A89E8E] mt-0.5">
                          {rm ? rm.shortTag.slice(0, 6) : 'Slot'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RIGHT HALF: Large Deskripsi Rune + Target Skill + Action Panel */}
          <section className="md:col-span-7 min-h-0 rounded-[2px] border border-[#C9A66B]/65 bg-[#15110F]/95 p-4 sm:p-6 flex flex-col justify-between gap-4 overflow-y-auto slim-scroll">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[#C9A66B]">
                    {activeSlot.source === 'forge' ? 'Rune Altar (Gratis 1x)' : 'Rune Terpasang di Skill'}
                  </div>
                  <h2
                    className="font-gothic text-xl sm:text-2xl mt-0.5"
                    style={{ color: activeRuneMeta?.color ?? '#A89E8E' }}
                  >
                    {activeRuneMeta ? activeRuneMeta.name : 'Slot Rune Kosong'}
                  </h2>
                </div>
                {activeRuneMeta && (
                  <span className="px-2 py-0.5 rounded-[2px] border border-[#C9A66B]/50 font-mono text-xs text-[#F4D98B]">
                    T{getRuneTier(activeRuneMeta.id)}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[#EFE6D5]/90 leading-relaxed min-h-[48px]">
                {activeRuneMeta
                  ? activeRuneMeta.description
                  : 'Pilih salah satu permata Rune di sebelah kiri untuk melihat efeknya atau memasang/mencabut Rune.'}
              </p>

              {/* Target Skill Selector */}
              <div className="space-y-1.5 pt-2">
                <div className="font-condensed font-bold text-xs uppercase tracking-wider text-[#C9A66B]">
                  Pilih Skill Target ({uniqueDeckCards.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto slim-scroll pr-1">
                  {uniqueDeckCards.map(({ card }) => {
                    const active = card.id === resolvedTargetCardId;
                    const sTier = getCardRuneSlotTier(card);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setTargetCardId(card.id)}
                        className={`text-left px-2 py-1.5 rounded-[2px] border cursor-pointer transition ${
                          active
                            ? 'border-[#F4D98B] bg-[#2B1D16] text-[#FFFDF7]'
                            : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E] hover:border-[#C9A66B]'
                        }`}
                      >
                        <div className="font-condensed font-bold text-xs uppercase truncate">
                          {card.name}
                        </div>
                        <div className="font-mono text-[9.5px] text-[#C9A66B]">
                          Rune {(card.runes ?? []).length}/{sTier.maxSlots}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
              {activeSlot.source === 'forge' && activeSlot.runeId ? (
                <>
                  <button
                    type="button"
                    disabled={alreadyForged || isSpectator || !resolvedTargetCardId}
                    onClick={() => onRuneForgeApply(activeSlot.runeId!, resolvedTargetCardId)}
                    className="flex-1 py-2.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                  >
                    {alreadyForged ? 'Sudah Diambil' : 'Pasang ke Skill'}
                  </button>
                  <button
                    type="button"
                    disabled={alreadyForged || isSpectator}
                    onClick={() => onRuneForgeApply(activeSlot.runeId!, '__bag__')}
                    className="px-4 py-2.5 rounded-[2px] border border-[#C9A66B] bg-[#211915] hover:bg-[#2F231C] disabled:opacity-40 font-condensed font-bold text-xs sm:text-sm uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                  >
                    Simpan ke Tas
                  </button>
                </>
              ) : activeSlot.source === 'installed' &&
                activeSlot.runeId &&
                onRuneForgeUnsocket &&
                resolvedTargetCardId ? (
                <button
                  type="button"
                  disabled={isSpectator}
                  onClick={() =>
                    onRuneForgeUnsocket(resolvedTargetCardId, activeSlot.installedIndex ?? 0)
                  }
                  className="flex-1 py-2.5 rounded-[2px] border border-[#F43F5E] bg-[#3B1218] hover:bg-[#4F1820] font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider text-[#FECACA] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  Cabut Rune ke Tas
                </button>
              ) : null}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // 4. SAFE ZONE / CAMPFIRE (WIREFRAME IMAGE 2 RIGHT: 5 STACKED MENU BUTTONS LEFT + CONTEXT RIGHT)
  // =========================================================================
  if (state.phase === 'campfire') {
    const forgeRunes =
      exp.forgeRunes.length > 0 ? exp.forgeRunes : CHAMPION_RUNES.slice(0, 3).map((r) => r.id);
    const usedSet = new Set(me.campfireUsedActions ?? []);
    const restDone = usedSet.has('rest');
    const consumableDone = usedSet.has('take_consumable');
    const upgradeDone = usedSet.has('upgrade');
    const runeDone = usedSet.has('socket_rune');
    const safeConsumable = resolveExpeditionItemMeta(exp.campfireConsumableId ?? 'potion_crimson');
    const healPreview = Math.round((me.maxHp * exp.config.campfireHealPct) / 100);

    const safeMenuItems = [
      {
        id: 'rest' as const,
        label: `Istirahat (+${exp.config.campfireHealPct}% HP)`,
        done: restDone,
        icon: <Heart className="w-4 h-4 text-[#FCA5A5]" />,
      },
      {
        id: 'consumable' as const,
        label: `Ambil Item: ${safeConsumable.name}`,
        done: consumableDone,
        icon: <Sparkles className="w-4 h-4 text-[#86EFAC]" />,
      },
      {
        id: 'upgrade' as const,
        label: 'Upgrade Kartu (+1)',
        done: upgradeDone,
        icon: <Hammer className="w-4 h-4 text-[#F4D98B]" />,
      },
      {
        id: 'rune' as const,
        label: 'Pasang / Ambil Rune',
        done: runeDone,
        icon: <Sparkles className="w-4 h-4 text-[#C084FC]" />,
      },
      {
        id: 'reincarnation' as const,
        label: exp.checkpointStage && !exp.checkpointUsed
          ? `Reincarnation Aktif (L${exp.checkpointStage})`
          : exp.checkpointUsed
            ? 'Reincarnation Terpakai'
            : 'Pasang Reincarnation Stone',
        done: Boolean(exp.checkpointUsed || (exp.checkpointStage && !exp.checkpointUsed)),
        icon: <Flame className="w-4 h-4 text-[#F59E0B]" />,
      },
    ];

    return (
      <div
        className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#0B0908] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,9,8,0.85), rgba(8,6,6,0.95)), url('/ui/bg-expedition.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <header className="shrink-0 h-11 sm:h-12 px-4 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#F59E0B]" />
            <span className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.14em] text-[#FFFDF7]">
              Safe Zone · Lantai {exp.currentStage}
            </span>
            <span className="font-mono text-[10px] text-[#86EFAC]">({usedSet.size}/4 Selesai)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSpectator}
              onClick={() => onCampfireAction('swap_row')}
              className="px-2.5 py-1 rounded-[2px] border border-[#6E5229] bg-[#1A1513] font-condensed font-bold text-[11px] uppercase text-[#F4D98B] cursor-pointer inline-flex items-center gap-1"
            >
              <Shield className="w-3 h-3" />
              Baris: {me.row === 'front' ? 'DEPAN' : 'BELAKANG'}
            </button>
            {renderProceedButton('Padamkan Api & Lanjut')}
          </div>
        </header>

        <main className="flex-1 min-h-0 p-3 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 max-w-[1280px] w-full mx-auto overflow-hidden">
          {/* LEFT PANEL: Framed 5 Stacked Vertical Options (matching Wireframe Frame 6) */}
          <section className="md:col-span-4 rounded-[2px] border border-[#C9A66B]/65 bg-[#15110F]/95 p-3 flex flex-col justify-center gap-2">
            {safeMenuItems.map((item) => {
              const active = safeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSafeSection(item.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-[2px] border flex items-center justify-between gap-2 cursor-pointer transition ${
                    active
                      ? 'border-[#F4D98B] bg-[#2D1D16] text-[#FFFDF7] shadow-[2px_2px_0_#000]'
                      : 'border-[#4A3E33] bg-[#181311] text-[#EFE6D5]/85 hover:border-[#C9A66B]'
                  } ${item.done ? 'opacity-65' : ''}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="font-condensed font-extrabold text-xs sm:text-sm uppercase tracking-wider truncate">
                      {item.label}
                    </span>
                  </span>
                  {item.done && <Check className="w-4 h-4 text-[#86EFAC] shrink-0" />}
                </button>
              );
            })}
          </section>

          {/* RIGHT PANEL: Contextual Action Detail */}
          <section className="md:col-span-8 min-h-0 rounded-[2px] border border-[#C9A66B]/55 bg-[#14100E]/92 p-4 sm:p-6 flex flex-col justify-between gap-4 overflow-y-auto slim-scroll">
            {safeSection === 'rest' && (
              <div className="my-auto text-center space-y-3 max-w-md mx-auto">
                <Heart className="w-10 h-10 text-[#FCA5A5] mx-auto" />
                <h2 className="font-gothic text-2xl text-[#FFFDF7]">Beristirahat di Api Unggun</h2>
                <p className="text-xs sm:text-sm text-[#EFE6D5]/80">
                  Pulihkan <strong className="text-[#86EFAC]">+{healPreview.toLocaleString('id-ID')} HP</strong> ({exp.config.campfireHealPct}% Max HP). Hanya dapat digunakan 1x di Safe Zone lantai ini.
                </p>
                <button
                  type="button"
                  disabled={restDone || me.downed || isSpectator}
                  onClick={() => onCampfireAction('rest')}
                  className="px-6 py-2.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-sm uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                >
                  {restDone ? '✓ Sudah Heal di Lantai Ini' : 'Pulihkan HP Sekarang'}
                </button>
              </div>
            )}

            {safeSection === 'consumable' && (
              <div className="my-auto text-center space-y-3 max-w-md mx-auto">
                <Sparkles className="w-10 h-10 mx-auto" style={{ color: safeConsumable.color }} />
                <h2 className="font-gothic text-2xl text-[#FFFDF7]">{safeConsumable.name}</h2>
                <p className="text-xs sm:text-sm text-[#EFE6D5]/80">{safeConsumable.description}</p>
                <button
                  type="button"
                  disabled={consumableDone || isSpectator}
                  onClick={() => onCampfireAction('take_consumable')}
                  className="px-6 py-2.5 rounded-[2px] border border-[#86EFAC] bg-[#14532D] hover:bg-[#166534] disabled:opacity-40 font-condensed font-extrabold text-sm uppercase tracking-wider text-[#DCFCE7] cursor-pointer"
                >
                  {consumableDone ? '✓ Consumable Sudah Diambil' : 'Ambil ke Tas (Gratis)'}
                </button>
              </div>
            )}

            {safeSection === 'upgrade' && (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                <div>
                  <h2 className="font-gothic text-xl text-[#F4D98B] mb-2">Pilih Kartu untuk Upgrade (+1)</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto slim-scroll">
                    {uniqueDeckCards.map(({ card }) => {
                      const active = card.id === resolvedTargetCardId;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setTargetCardId(card.id)}
                          className={`text-left p-2 rounded-[2px] border cursor-pointer transition ${
                            active
                              ? 'border-[#F4D98B] bg-[#2B1D16]'
                              : 'border-[#4A3E33] bg-[#181311] hover:border-[#C9A66B]'
                          }`}
                        >
                          <div className="font-condensed font-bold text-xs uppercase text-[#FFFDF7] truncate">
                            {card.name} {card.upgradeLevel ? `+${card.upgradeLevel}` : ''}
                          </div>
                          <div className="font-mono text-[10px] text-[#C9A66B]">
                            {getEffectiveCardCost(card)} EN
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={upgradeDone || isSpectator || !resolvedTargetCardId}
                  onClick={() => onCampfireAction('upgrade', resolvedTargetCardId)}
                  className="w-full py-2.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-sm uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                >
                  {upgradeDone ? '✓ Sudah Upgrade di Lantai Ini' : 'Tempa Upgrade +1 (+25% Efek)'}
                </button>
              </div>
            )}

            {safeSection === 'rune' && (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <h2 className="font-gothic text-xl text-[#C084FC]">Pilih 1 Rune Gratis Safe Zone</h2>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#C9A66B] font-condensed uppercase">Target Skill:</span>
                    <select
                      value={resolvedTargetCardId}
                      onChange={(e) => setTargetCardId(e.target.value)}
                      className="rounded-[2px] border border-[#C9A66B]/60 bg-[#0F0C0B] px-2 py-1 text-xs text-[#FFFDF7]"
                    >
                      {uniqueDeckCards.map(({ card }) => (
                        <option key={card.id} value={card.id}>
                          {card.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {forgeRunes.map((rId) => {
                      const rm = resolveRuneMeta(rId);
                      return (
                        <div
                          key={rId}
                          style={{ borderColor: `${rm.color}88` }}
                          className="rounded-[2px] border bg-[#191418] p-2.5 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="font-condensed font-extrabold text-sm uppercase" style={{ color: rm.color }}>
                              {rm.name}
                            </div>
                            <p className="text-[11px] text-[#EFE6D5]/80 mt-1">{rm.description}</p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={runeDone || isSpectator || !resolvedTargetCardId}
                              onClick={() => onCampfireAction('socket_rune', resolvedTargetCardId, rId)}
                              className="flex-1 py-1 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] font-condensed font-bold text-[11px] uppercase text-[#FFFDF7] cursor-pointer disabled:opacity-40"
                            >
                              Pasang
                            </button>
                            <button
                              type="button"
                              disabled={runeDone || isSpectator}
                              onClick={() => onCampfireAction('socket_rune', '__bag__', rId)}
                              className="px-2.5 py-1 rounded-[2px] border border-[#C9A66B] bg-[#211915] font-condensed font-bold text-[11px] uppercase text-[#F4D98B] cursor-pointer disabled:opacity-40"
                            >
                              Tas
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {safeSection === 'reincarnation' && (
              <div className="my-auto text-center space-y-3 max-w-md mx-auto">
                <Flame className="w-10 h-10 text-[#F59E0B] mx-auto" />
                <h2 className="font-gothic text-2xl text-[#FFFDF7]">Reincarnation Stone</h2>
                <p className="text-xs sm:text-sm text-[#EFE6D5]/80">
                  Simpan titik kebangkitan di Lantai {exp.currentStage}. Jika seluruh tim tumbang, kalian akan bangkit kembali di titik ini (1x per ekspedisi).
                </p>
                <button
                  type="button"
                  disabled={
                    isSpectator ||
                    Boolean(exp.checkpointUsed) ||
                    Boolean(exp.checkpointStage && !exp.checkpointUsed)
                  }
                  onClick={() => onCampfireAction('reincarnation_stone')}
                  className="px-6 py-2.5 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-extrabold text-sm uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                >
                  {exp.checkpointStage && !exp.checkpointUsed
                    ? `✓ Checkpoint Aktif di Lantai ${exp.checkpointStage}`
                    : exp.checkpointUsed
                      ? 'Sudah Digunakan'
                      : 'Aktifkan Reincarnation Stone'}
                </button>
              </div>
            )}
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // 5. REWARD: KARTU TAMBAHAN (FULL CENTERED) + SPATIAL GRID DROP (IMAGE 3: TAS 8x6 | DROP 8x6)
  // =========================================================================
  if (state.phase === 'reward' && exp.reward) {
    const reward = exp.reward;
    const hasCards = reward.cardChoices.length > 0;
    const hasDrops =
      (reward.gearChoices?.length ?? 0) > 0 || (reward.droppedItemIds?.length ?? 0) > 0;
    const hasRunes = reward.runeChoices.length > 0;
    const hasPassives = reward.passiveChoices.length > 0;

    const activeRewardTab =
      rewardTab === 'card' && !hasCards
        ? hasDrops
          ? 'drop'
          : hasRunes
            ? 'rune'
            : 'passive'
        : rewardTab === 'drop' && !hasDrops
          ? 'card'
          : rewardTab === 'rune' && !hasRunes
            ? 'card'
            : rewardTab === 'passive' && !hasPassives
              ? 'card'
              : rewardTab;

    const myClaimedCard = reward.claimedCardBySeats[me.seatId];
    const myClaimedGear = reward.claimedGearBySeats?.[me.seatId];
    const myClaimedRune = reward.claimedRuneBySeats[me.seatId];
    const myClaimedPassive = reward.claimedPassiveBySeats[me.seatId];

    // Build Left 8x6 Tas items
    const tasSpatialItems: SpatialBagItem[] = [
      ...(me.gearInventoryIds ?? []).map((eqId, idx) => ({
        key: `tas-gear-${eqId}-${idx}`,
        kind: 'gear' as const,
        equipmentId: eqId,
        bagIndex: idx,
      })),
      ...(me.items ?? [])
        .filter((it) => it.quantity > 0)
        .map((it) => ({
          key: `tas-item-${it.itemId}`,
          kind: 'item' as const,
          itemId: it.itemId,
          quantity: it.quantity,
        })),
      ...(me.runeInventory ?? []).map((rId, idx) => ({
        key: `tas-rune-${rId}-${idx}`,
        kind: 'rune' as const,
        runeId: rId,
        runeIndex: idx,
      })),
    ];

    // Build Right 8x6 Item Drop / Equipment items
    const dropSpatialItems: SpatialBagItem[] = [
      ...(reward.gearChoices ?? []).map((eqId, idx) => ({
        key: `drop-gear-${eqId}-${idx}`,
        kind: 'gear' as const,
        equipmentId: eqId,
        claimed: myClaimedGear === eqId,
      })),
      ...(reward.droppedItemIds ?? []).map((itemId, idx) => ({
        key: `drop-item-${itemId}-${idx}`,
        kind: 'item' as const,
        itemId,
        quantity: 1,
        claimed: true, // dropped consumables are already auto-added to bag
      })),
      ...(reward.runeChoices ?? []).map((rId, idx) => ({
        key: `drop-rune-${rId}-${idx}`,
        kind: 'rune' as const,
        runeId: rId,
        claimed: myClaimedRune === rId,
      })),
    ];

    return (
      <div
        className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#0B0908] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,9,8,0.88), rgba(8,6,6,0.96)), url('/ui/bg-expedition.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <header className="shrink-0 h-11 sm:h-12 px-3 sm:px-5 border-b border-[#C9A66B]/45 bg-[#120E0D]/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {hasCards && (
              <button
                type="button"
                onClick={() => setRewardTab('card')}
                className={`px-2.5 py-1 rounded-[2px] border font-condensed font-bold text-xs uppercase tracking-wider cursor-pointer ${
                  activeRewardTab === 'card'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                    : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E]'
                }`}
              >
                Kartu {myClaimedCard ? '✓' : ''}
              </button>
            )}
            {hasDrops && (
              <button
                type="button"
                onClick={() => setRewardTab('drop')}
                className={`px-2.5 py-1 rounded-[2px] border font-condensed font-bold text-xs uppercase tracking-wider cursor-pointer ${
                  activeRewardTab === 'drop'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                    : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E]'
                }`}
              >
                Drop Equipment {myClaimedGear ? '✓' : ''}
              </button>
            )}
            {hasRunes && (
              <button
                type="button"
                onClick={() => setRewardTab('rune')}
                className={`px-2.5 py-1 rounded-[2px] border font-condensed font-bold text-xs uppercase tracking-wider cursor-pointer ${
                  activeRewardTab === 'rune'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                    : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E]'
                }`}
              >
                Rune {myClaimedRune ? '✓' : ''}
              </button>
            )}
            {hasPassives && (
              <button
                type="button"
                onClick={() => setRewardTab('passive')}
                className={`px-2.5 py-1 rounded-[2px] border font-condensed font-bold text-xs uppercase tracking-wider cursor-pointer ${
                  activeRewardTab === 'passive'
                    ? 'border-[#F4D98B] bg-[#7E1E1C] text-[#FFFDF7]'
                    : 'border-[#4A3E33] bg-[#181311] text-[#A89E8E]'
                }`}
              >
                Passive {myClaimedPassive ? '✓' : ''}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-[#FACC15]">
              +{reward.goldGained}G
            </span>
            {renderProceedButton('Lanjut Ekspedisi')}
          </div>
        </header>

        {/* TAB 1: FULL-SCREEN CENTERED KARTU TAMBAHAN */}
        {activeRewardTab === 'card' && (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-8 gap-4 overflow-y-auto">
            <div className="text-center">
              <h1 className="font-gothic text-2xl sm:text-3xl text-[#FFFDF7]">
                Pilih 1 Kartu Tambahan
              </h1>
              <p className="font-mono text-xs text-[#C9A66B]">
                {myClaimedCard ? '✓ Kartu sudah ditambahkan ke Deck' : 'Klik kartu untuk mengambil'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[900px] w-full">
              {reward.cardChoices.map((cid) => {
                const card = state.cardCatalog[cid];
                if (!card) return null;
                const picked = myClaimedCard === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    disabled={Boolean(myClaimedCard) || isSpectator}
                    onClick={() => onClaimRewardCard(cid)}
                    className={`group text-left rounded-[2px] border-2 bg-[#161210] overflow-hidden flex flex-col transition cursor-pointer disabled:cursor-default ${
                      picked
                        ? 'border-[#4ADE80] shadow-[0_0_24px_rgba(74,222,128,0.45)]'
                        : myClaimedCard
                          ? 'border-[#3A3129] opacity-45'
                          : 'border-[#C9A66B]/80 hover:border-[#FFFDF7] hover:-translate-y-1 shadow-[4px_4px_0_#000]'
                    }`}
                  >
                    <div className="relative h-36 sm:h-44 bg-[#0D0A09] overflow-hidden">
                      <img
                        src={getCardFallbackArt(card)}
                        alt={card.name}
                        style={getSkillArtImgStyle(card)}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-[2px] bg-black/85 border border-[#C9A66B] font-mono text-xs font-bold text-[#F4D98B]">
                        {getEffectiveCardCost(card)} EN
                      </span>
                      {picked && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-[2px] bg-[#14532D] border border-[#4ADE80] font-mono text-[10px] text-[#86EFAC]">
                          ✓ DIAMBIL
                        </span>
                      )}
                    </div>
                    <div className="p-3 space-y-1.5 flex-1">
                      <div className="font-condensed font-extrabold text-base uppercase text-[#FFFDF7]">
                        {card.name}
                      </div>
                      <p className="text-xs text-[#EFE6D5]/80 leading-relaxed line-clamp-3">
                        {card.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </main>
        )}

        {/* TAB 2: WIREFRAME IMAGE 3 — SIDE-BY-SIDE 8x6 TAS | 8x6 ITEM DROP / EQUIPMENT */}
        {activeRewardTab === 'drop' && (
          <main className="flex-1 min-h-0 p-3 sm:p-5 flex flex-col gap-3 max-w-[1400px] w-full mx-auto overflow-hidden">
            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto slim-scroll">
              {/* LEFT: 8x6 TAS */}
              <section className="flex flex-col gap-1.5 min-h-0">
                <div className="flex items-center justify-between">
                  <h2 className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.16em] text-[#F4D98B]">
                    Tas ({tasSpatialItems.length})
                  </h2>
                  <span className="font-mono text-[10px] text-[#A89E8E]">Grid 8×6</span>
                </div>
                <div className="rounded-[2px] border border-[#C9A66B]/60 bg-[#14100E]/95 p-2">
                  <SpatialGridPanel
                    items={tasSpatialItems}
                    cols={8}
                    minRows={6}
                    selectedKey={
                      selectedSpatialItem?.source === 'tas' ? selectedSpatialItem.item.key : null
                    }
                    onSelect={(item) => setSelectedSpatialItem({ source: 'tas', item })}
                    emptyLabel="Tas Kosong"
                  />
                </div>
              </section>

              {/* RIGHT: 8x6 ITEM DROP / EQUIPMENT */}
              <section className="flex flex-col gap-1.5 min-h-0">
                <div className="flex items-center justify-between">
                  <h2 className="font-condensed font-extrabold text-sm sm:text-base uppercase tracking-[0.16em] text-[#86EFAC]">
                    Item Drop / Equipment
                  </h2>
                  <span className="font-mono text-[10px] text-[#C9A66B]">
                    {myClaimedGear ? '✓ 1 Equipment Diambil' : 'Klik item untuk ambil'}
                  </span>
                </div>
                <div className="rounded-[2px] border border-[#86EFAC]/55 bg-[#121614]/95 p-2">
                  <SpatialGridPanel
                    items={dropSpatialItems}
                    cols={8}
                    minRows={6}
                    selectedKey={
                      selectedSpatialItem?.source === 'drop' ? selectedSpatialItem.item.key : null
                    }
                    onSelect={(item) => setSelectedSpatialItem({ source: 'drop', item })}
                    emptyLabel="Tidak ada drop tersisa"
                  />
                </div>
              </section>
            </div>

            {/* Bottom Selected Item Action Bar */}
            {selectedSpatialItem && (
              <div className="shrink-0 rounded-[2px] border border-[#F4D98B]/75 bg-[#171210]/98 p-3 flex flex-wrap items-center justify-between gap-3">
                {selectedSpatialItem.item.kind === 'gear' ? (() => {
                  const eq = resolveEquipmentItem(selectedSpatialItem.item.equipmentId);
                  const sz = getEquipmentGridSize(eq);
                  const canClaim =
                    selectedSpatialItem.source === 'drop' && !myClaimedGear && Boolean(onClaimRewardGear);
                  return (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          style={{ borderColor: eq.color }}
                          className="w-11 h-11 rounded-[2px] border bg-[#0F0C0B] flex items-center justify-center shrink-0"
                        >
                          <EquipmentIcon item={eq} className="w-8 h-8" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-condensed font-extrabold text-sm uppercase" style={{ color: eq.color }}>
                            {eq.name} <span className="font-mono text-[10px] text-[#C9A66B]">({sz.w}×{sz.h})</span>
                          </div>
                          <div className="text-xs text-[#EFE6D5]/85 truncate">
                            {formatEquipmentStatsSummary(eq.stats).join(' · ')}
                          </div>
                        </div>
                      </div>
                      {canClaim && (
                        <button
                          type="button"
                          disabled={isSpectator}
                          onClick={() => onClaimRewardGear?.(eq.id)}
                          className="px-4 py-2 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-extrabold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                        >
                          Ambil ke Tas
                        </button>
                      )}
                    </>
                  );
                })() : selectedSpatialItem.item.kind === 'rune' ? (() => {
                  const rm = resolveRuneMeta(selectedSpatialItem.item.runeId);
                  const canClaim = selectedSpatialItem.source === 'drop' && !myClaimedRune;
                  return (
                    <>
                      <div className="min-w-0">
                        <div className="font-condensed font-extrabold text-sm uppercase" style={{ color: rm.color }}>
                          {rm.name} (1×1)
                        </div>
                        <div className="text-xs text-[#EFE6D5]/80">{rm.description}</div>
                      </div>
                      {canClaim && (
                        <button
                          type="button"
                          disabled={isSpectator}
                          onClick={() => onClaimRewardRune(rm.id, '__bag__')}
                          className="px-4 py-2 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] font-condensed font-extrabold text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
                        >
                          Ambil Rune ke Tas
                        </button>
                      )}
                    </>
                  );
                })() : (() => {
                  const im = resolveExpeditionItemMeta(selectedSpatialItem.item.itemId);
                  return (
                    <div className="min-w-0">
                      <div className="font-condensed font-extrabold text-sm uppercase" style={{ color: im.color }}>
                        {im.name}
                      </div>
                      <div className="text-xs text-[#EFE6D5]/80">{im.description}</div>
                    </div>
                  );
                })()}
              </div>
            )}
          </main>
        )}

        {/* TAB 3: RUNE REWARD */}
        {activeRewardTab === 'rune' && (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 gap-4 overflow-y-auto">
            <h1 className="font-gothic text-2xl text-[#C084FC]">Pilih 1 Rune Hadiah</h1>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-[820px] w-full">
              {reward.runeChoices.map((rId) => {
                const rm = resolveRuneMeta(rId);
                const picked = myClaimedRune === rId;
                return (
                  <div
                    key={rId}
                    style={{ borderColor: picked ? '#4ADE80' : `${rm.color}99` }}
                    className="rounded-[2px] border-2 bg-[#191320] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="font-condensed font-extrabold text-base uppercase" style={{ color: rm.color }}>
                        {rm.name}
                      </div>
                      <p className="text-xs text-[#EFE6D5]/80 mt-1">{rm.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(myClaimedRune) || isSpectator}
                      onClick={() => onClaimRewardRune(rId, '__bag__')}
                      className="w-full py-2 rounded-[2px] border border-[#F4D98B] bg-[#7E1E1C] hover:bg-[#992523] disabled:opacity-40 font-condensed font-bold text-xs uppercase text-[#FFFDF7] cursor-pointer"
                    >
                      {picked ? '✓ Diambil' : 'Ambil ke Tas'}
                    </button>
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* TAB 4: PASSIVE REWARD */}
        {activeRewardTab === 'passive' && (
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 gap-4 overflow-y-auto">
            <h1 className="font-gothic text-2xl text-[#F4D98B]">Pilih 1 Warisan Passive</h1>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-[860px] w-full">
              {reward.passiveChoices.map((pid) => {
                const pm = resolveRunPassiveMeta(pid);
                const picked = myClaimedPassive === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    disabled={Boolean(myClaimedPassive) || isSpectator}
                    onClick={() => onClaimRewardPassive(pid)}
                    style={{ borderColor: picked ? '#4ADE80' : `${pm.color}99` }}
                    className="text-left rounded-[2px] border-2 bg-[#161210] p-4 space-y-2 cursor-pointer disabled:opacity-55 hover:-translate-y-0.5 transition"
                  >
                    <div className="font-condensed font-extrabold text-base uppercase" style={{ color: pm.color }}>
                      {pm.name}
                    </div>
                    <p className="text-xs text-[#EFE6D5]/80 leading-relaxed">{pm.description}</p>
                  </button>
                );
              })}
            </div>
          </main>
        )}
      </div>
    );
  }

  return null;
};
