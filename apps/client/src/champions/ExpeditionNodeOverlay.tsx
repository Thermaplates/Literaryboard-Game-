import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Backpack,
  Biohazard,
  Check,
  Coins,
  Compass,
  Crown,
  Flame,
  Hammer,
  Heart,
  Leaf,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Store,
  Sword,
  Swords,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  CHAMPION_EQUIPMENT_CATALOG,
  getAllEquipmentCatalog,
  CHAMPION_ROLE_META,
  CHAMPION_RUNES,
  MAX_EQUIPPED_GEAR_SLOTS,
  RARITY_META,
  formatEquipmentStatsSummary,
  getEffectiveCardCost,
  getEquipmentBuildsInto,
  getEquipmentCraftingPlan,
  getEquipmentSellPrice,
  getUpgradedRuneId,
  inferCardComboColor,
  resolveEquipmentItem,
  resolveExpeditionItemMeta,
  resolveRunPassiveMeta,
  resolveRuneMeta,
  type ChampionEquipmentCategory,
  type ChampionEquipmentTier,
  type ChampionItemId,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRuneId,
  type ChampionSkillCard,
  type ExpeditionBossPreview,
  type ExpeditionMerchantOffer,
  type ExpeditionNodeType,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';
import { getSkillArtImgStyle } from './skillArtStyle';
import { EquipmentIcon } from './EquipmentIcon';
import { ExpeditionWireframeScreens } from './ExpeditionWireframeScreens';

interface ExpeditionNodeOverlayProps {
  state: ChampionRoomState;
  me?: ChampionPlayerState;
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
  onChoosePath: (choiceId: string) => void;
  onCampfireAction: (
    action: 'rest' | 'upgrade' | 'socket_rune' | 'take_consumable' | 'swap_row' | 'reincarnation_stone',
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onRuneForgeUnsocket?: (targetCardId: string, runeIndex: number) => void;
  onRuneForgeFuseOnCard?: (targetCardId: string, runeId: ChampionRuneId) => void;
  onEventChoice: (choiceId: string) => void;
  onToggleNodeReady: () => void;
  onOpenInventory: () => void;
  onShareGold?: (targetSeatId: string, amount: number) => void;
  isSpectator?: boolean;
  isDungeonPoi?: boolean;
  timerRemainingSec?: number | null;
}

function renderNodeIcon(type: ExpeditionNodeType, className: string) {
  switch (type) {
    case 'elite':
      return <ShieldAlert className={className} />;
    case 'campfire':
      return <Flame className={className} />;
    case 'merchant':
      return <Store className={className} />;
    case 'rune_forge':
      return <Sparkles className={className} />;
    case 'event':
      return <Compass className={className} />;
    case 'mid_boss':
      return <Skull className={className} />;
    case 'late_boss':
      return <Flame className={className} />;
    case 'boss':
      return <Crown className={className} />;
    default:
      return <Sword className={className} />;
  }
}

const LANE_LABELS: Record<'left' | 'center' | 'right', string> = {
  left: 'Left Path',
  center: 'Center Path',
  right: 'Right Path',
};

const DANGER_BADGE: Record<'safe' | 'normal' | 'high' | 'boss', { label: string; cls: string }> = {
  safe: {
    label: 'SAFE ZONE',
    cls: 'bg-[#12261E] border-[#4ADE80]/55 text-[#86EFAC]',
  },
  normal: {
    label: 'STANDARD',
    cls: 'bg-[#1E1916] border-[#C9A66B]/45 text-[#EFE6D5]',
  },
  high: {
    label: 'ELITE',
    cls: 'bg-[#2F1912] border-[#F59E0B]/60 text-[#FCD34D]',
  },
  boss: {
    label: 'REALM BOSS',
    cls: 'bg-[#361114] border-[#F43F5E]/70 text-[#FDA4AF]',
  },
};

function getCardFallbackArt(card: ChampionSkillCard): string {
  if (card.artUrl) return card.artUrl;
  if (card.category === 'defend') return '/uploads/art/1797411102466_shield.webp';
  if (card.category === 'attack') return '/uploads/art/1797410775024_slash.webp';
  return '/uploads/art/1797411408615_Ascend.webp';
}

function formatCardFormulaPreview(card: ChampionSkillCard): string {
  return [
    card.damageFormula ? `DMG ${card.damageFormula}` : '',
    card.magicDamageFormula ? `MAG ${card.magicDamageFormula}` : '',
    card.blockFormula ? `BLK ${card.blockFormula}` : '',
    card.healFormula ? `HEAL ${card.healFormula}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const ExpeditionNodeOverlay: React.FC<ExpeditionNodeOverlayProps> = ({
  state,
  me,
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
  onChoosePath,
  onCampfireAction,
  onMerchantBuy,
  onRuneForgeApply,
  onRuneForgeUnsocket,
  onRuneForgeFuseOnCard,
  onEventChoice,
  onToggleNodeReady,
  onOpenInventory,
  onShareGold,
  isSpectator = false,
  isDungeonPoi = false,
  timerRemainingSec = null,
}) => {
  const exp = state.expedition;
  const isHost = me?.seatId === state.hostSeatId;
  const players = useMemo(
    () => state.playerOrder.map((id) => state.players[id]).filter(Boolean),
    [state.playerOrder, state.players]
  );

  // Deduplicated deck list for compact Rune / Upgrade / Purge selectors
  const uniqueDeckCards = useMemo(() => {
    if (!me) return [] as { card: ChampionSkillCard; count: number }[];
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
  }, [me, state.cardCatalog]);

  const deckSummary = useMemo(() => {
    let upgraded = 0;
    let runesTotal = 0;
    if (me) {
      for (const cid of me.deckCardIds) {
        const c = state.cardCatalog[cid];
        if (!c) continue;
        if ((c.upgradeLevel ?? 0) > 0) upgraded += 1;
        runesTotal += c.runes?.length ?? 0;
      }
    }
    return {
      total: me?.deckCardIds.length ?? 0,
      upgraded,
      runesTotal,
    };
  }, [me, state.cardCatalog]);

  const [selectedTargetCardId, setSelectedTargetCardId] = useState<string>('');
  const resolvedTargetCardId =
    selectedTargetCardId && uniqueDeckCards.some((d) => d.card.id === selectedTargetCardId)
      ? selectedTargetCardId
      : uniqueDeckCards[0]?.card.id ?? '';

  const [rewardTab, setRewardTab] = useState<'card' | 'rune' | 'passive' | 'gear'>('card');
  const [pendingMerchantOffer, setPendingMerchantOffer] =
    useState<ExpeditionMerchantOffer | null>(null);
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false);
  const [merchantView, setMerchantView] = useState<'offers' | 'armory'>('offers');
  const [armoryCategory, setArmoryCategory] = useState<'all' | ChampionEquipmentCategory>('all');
  const [armoryTier, setArmoryTier] = useState<'all' | ChampionEquipmentTier>('all');
  const [armoryStatFilter, setArmoryStatFilter] = useState<
    'all' | 'crit' | 'lifesteal' | 'pen' | 'anti_ls' | 'tank' | 'energy'
  >('all');
  const [armorySearch, setArmorySearch] = useState('');
  const [selectedArmoryItemId, setSelectedArmoryItemId] = useState<string>('eq_atk_56');
  const [armoryMobilePane, setArmoryMobilePane] = useState<'grid' | 'craft'>('grid');

  const filteredArmoryItems = useMemo(() => {
    const q = armorySearch.trim().toLowerCase();
    return getAllEquipmentCatalog().filter((item) => {
      if (armoryCategory !== 'all' && item.category !== armoryCategory) return false;
      if (armoryTier !== 'all' && item.tier !== armoryTier) return false;
      if (armoryStatFilter !== 'all') {
        const s = item.stats;
        if (armoryStatFilter === 'crit' && !s.critChancePct && !s.critDamagePct) return false;
        if (armoryStatFilter === 'lifesteal' && !s.lifestealPct && !s.spellVampPct) return false;
        if (armoryStatFilter === 'pen' && !s.armorPenPct && !s.magicPenPct) return false;
        if (armoryStatFilter === 'anti_ls' && !s.grievousWoundsPct) return false;
        if (armoryStatFilter === 'tank' && !s.maxHpFlat && !s.armorFlat && !s.magicResistFlat && !s.damageReductionPct)
          return false;
        if (armoryStatFilter === 'energy' && !s.bonusEnergy && !s.bonusEssencePerTurn) return false;
      }
      if (q) {
        const hit =
          item.name.toLowerCase().includes(q) ||
          item.shortTag.toLowerCase().includes(q) ||
          (item.uniquePassive?.name.toLowerCase().includes(q) ?? false) ||
          (item.uniquePassive?.description.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [armoryCategory, armoryTier, armoryStatFilter, armorySearch]);

  const reward = exp?.reward;
  const claimedCardId = me && reward ? reward.claimedCardBySeats[me.seatId] : undefined;
  const claimedRuneId = me && reward ? reward.claimedRuneBySeats[me.seatId] : undefined;
  const claimedPassiveId = me && reward ? reward.claimedPassiveBySeats[me.seatId] : undefined;
  const claimedGearId = me && reward ? reward.claimedGearBySeats?.[me.seatId] : undefined;

  useEffect(() => {
    if (state.phase !== 'merchant') {
      setPendingMerchantOffer(null);
    }
  }, [state.phase]);

  // Auto-advance reward step tab cleanly so the center panel stays zero-scroll
  useEffect(() => {
    if (state.phase !== 'reward' || !reward) return;
    if (rewardTab === 'card' && claimedCardId) {
      if (reward.runeChoices.length > 0 && !claimedRuneId) setRewardTab('rune');
      else if (reward.passiveChoices.length > 0 && !claimedPassiveId) setRewardTab('passive');
    } else if (rewardTab === 'rune' && claimedRuneId) {
      if (reward.passiveChoices.length > 0 && !claimedPassiveId) setRewardTab('passive');
    }
  }, [state.phase, reward, rewardTab, claimedCardId, claimedRuneId, claimedPassiveId]);

  useEffect(() => {
    if (state.phase === 'reward') {
      setRewardTab('card');
    }
  }, [state.phase, exp?.currentStage]);

  if (!exp || !me) return null;

  if (
    state.phase === 'merchant' ||
    state.phase === 'campfire' ||
    state.phase === 'rune_forge' ||
    state.phase === 'event' ||
    state.phase === 'reward'
  ) {
    return (
      <ExpeditionWireframeScreens
        state={state}
        me={me}
        isHost={isHost}
        isSpectator={isSpectator}
        isDungeonPoi={isDungeonPoi}
        timerRemainingSec={timerRemainingSec}
        uniqueDeckCards={uniqueDeckCards}
        onClaimRewardCard={onClaimRewardCard}
        onClaimRewardRune={onClaimRewardRune}
        onClaimRewardPassive={onClaimRewardPassive}
        onClaimRewardGear={onClaimRewardGear}
        onBuyEquipment={onBuyEquipment}
        onUnequipGear={onUnequipGear}
        onSellGear={onSellGear}
        onSellItem={onSellItem}
        onSellRune={onSellRune}
        onProceedToPaths={onProceedToPaths}
        onCampfireAction={onCampfireAction}
        onMerchantBuy={onMerchantBuy}
        onRuneForgeApply={onRuneForgeApply}
        onRuneForgeUnsocket={onRuneForgeUnsocket}
        onEventChoice={onEventChoice}
        onToggleNodeReady={onToggleNodeReady}
      />
    );
  }

  const renderCardBadges = (card: ChampionSkillCard) => {
    const costMeta = CHAMPION_COST_META[card.costType ?? 'mana'];
    const comboColor = inferCardComboColor(card);
    const comboMeta = CHAMPION_COMBO_META[comboColor];
    const effectiveCost = getEffectiveCardCost(card);
    const upgradeLvl = card.upgradeLevel ?? 0;

    return (
      <div className="flex items-center justify-between gap-1 text-[9px] font-mono">
        <span className={`px-1.5 py-0.5 rounded-sm border font-bold leading-none ${costMeta.bgCls}`}>
          {card.isXCost ? `X ${costMeta.shortUnit}` : `${effectiveCost} ${costMeta.shortUnit}`}
        </span>
        <div className="flex items-center gap-1">
          {upgradeLvl > 0 && (
            <span className="px-1 py-0.5 rounded-sm bg-[#2B2210] border border-[#C9A66B]/60 text-[#FDE047] font-bold leading-none">
              +{upgradeLvl}
            </span>
          )}
          <span className={`px-1 py-0.5 rounded-sm border font-bold leading-none ${comboMeta.badgeCls}`}>
            {comboMeta.attrTag}+{card.comboValue ?? 1}
          </span>
        </div>
      </div>
    );
  };

  const renderDeckTargetSelector = (title: string) => (
    <div className="rounded-sm border border-[#A6834B]/40 bg-[#120F0F] px-2 py-1.5 shrink-0 shadow-[inset_0_1px_0_rgba(244,217,139,0.08)]">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[9.5px] font-display uppercase tracking-wider text-[#F4D98B]">
          {title}
        </span>
        <span className="text-[8.5px] font-mono text-[#C9A66B]/75">
          {uniqueDeckCards.length} kartu
        </span>
      </div>
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto slim-scroll pb-0.5">
        {uniqueDeckCards.map(({ card, count }) => {
          const active = resolvedTargetCardId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setSelectedTargetCardId(card.id)}
              className={`shrink-0 px-1.5 py-1 rounded-sm border text-left text-[10px] transition-colors flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-[#2C2014] border-[#F4D98B] text-[#FFFDF7]'
                  : 'bg-[#191514] border-[#3C332B] text-[#EFE6D5]/80 hover:border-[#C9A66B]/60'
              }`}
            >
              <img
                src={getCardFallbackArt(card)}
                alt={card.name}
                style={getSkillArtImgStyle(card)}
                className="w-5 h-5 rounded-sm object-cover border border-[#C9A66B]/40 shrink-0"
              />
              <span className="font-gothic text-[11px] truncate max-w-[92px]">{card.name}</span>
              {(card.upgradeLevel ?? 0) > 0 && (
                <span className="text-[9px] font-mono text-[#FDE047]">+{card.upgradeLevel}</span>
              )}
              {(card.runes?.length ?? 0) > 0 && (
                <span
                  className={`text-[8.5px] font-mono ${
                    card.runes!.length >= 2 ? 'text-[#FCD34D]' : 'text-[#93C5FD]'
                  }`}
                >
                  [{card.runes!.length}/2R]
                </span>
              )}
              {count > 1 && <span className="text-[9px] font-mono text-[#C9A66B]/70">x{count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderHostProceedFooter = (label = 'Lanjut Pilih Jalur') => {
    const effectiveLabel = state.dungeon
      ? state.dungeon.enemyPacks.some((p) => p.id === state.dungeon?.activeBattlePackId && p.isBoss)
        ? 'Lanjut Lantai Berikutnya'
        : 'Kembali ke Dungeon'
      : label;
    const connectedPlayers = players.filter((p) => p.connected);
    const readySeats = exp.readyToProceedSeats ?? {};
    const isMyReady = Boolean(readySeats[me.seatId]);
    const waitingOthers = connectedPlayers.filter(
      (p) => p.seatId !== me.seatId && !readySeats[p.seatId]
    );
    const readyCount = connectedPlayers.filter((p) => Boolean(readySeats[p.seatId])).length;
    const isEventUnresolved =
      state.phase === 'event' && !exp.activeEvent?.resolvedBySeats?.[me.seatId];
    const isHostBlockedByEvent = isHost && isEventUnresolved;
    const canHostProceed = waitingOthers.length === 0 && !isHostBlockedByEvent;
    const readyBtnLabel =
      state.phase === 'merchant'
        ? isMyReady
          ? 'Sudah Siap ✓ (Belanja Lagi)'
          : 'Selesai Belanja (Siap)'
        : isMyReady
          ? 'Sudah Siap ✓ (Batal)'
          : 'Siap Lanjut';

    return (
      <div className="shrink-0 px-3.5 py-2 border-t border-[#C9A66B]/30 bg-[#120F0E] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#EFE6D5]/80">
          <span>
            Stage <strong className="text-[#F4D98B]">{exp.currentStage}/{exp.totalStages}</strong>
          </span>
          {timerRemainingSec !== null && timerRemainingSec >= 0 && (
            <span className="px-1.5 py-0.5 rounded-sm border border-[#F59E0B]/60 bg-[#2A1D0D] text-[#FDE047] font-mono text-[10px]">
              ⏱ {timerRemainingSec}s
            </span>
          )}
          {connectedPlayers.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 pl-2 border-l border-[#C9A66B]/25">
              {connectedPlayers.map((p) => {
                const pReady = Boolean(readySeats[p.seatId]);
                return (
                  <span
                    key={p.seatId}
                    className={`px-1.5 py-0.5 rounded-sm border text-[9.5px] font-display uppercase tracking-wider ${
                      pReady
                        ? 'bg-[#13261B] border-[#4ADE80]/55 text-[#86EFAC]'
                        : 'bg-[#261B12] border-[#F59E0B]/50 text-[#FCD34D]'
                    }`}
                  >
                    {p.playerName} {pReady ? '✓' : '…'}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isHost && (
            <button
              type="button"
              disabled={isEventUnresolved}
              onClick={onToggleNodeReady}
              className={`px-3 py-1.5 rounded-sm border font-display text-[10.5px] uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isMyReady
                  ? 'border-[#4ADE80]/70 bg-[#14261B] text-[#86EFAC] hover:bg-[#1A3324]'
                  : 'wax-seal-btn text-[#FFFDF7]'
              }`}
            >
              {isEventUnresolved ? 'Pilih Event Dulu' : readyBtnLabel}
            </button>
          )}

          {isHost && connectedPlayers.length > 1 && !canHostProceed && (
            <button
              type="button"
              disabled={isEventUnresolved}
              onClick={onToggleNodeReady}
              className={`px-2.5 py-1.5 rounded-sm border font-display text-[10px] uppercase tracking-wider cursor-pointer disabled:opacity-45 ${
                isMyReady
                  ? 'border-[#4ADE80]/70 bg-[#14261B] text-[#86EFAC]'
                  : 'border-[#C9A66B]/55 bg-[#201815] text-[#F4D98B] hover:border-[#F4D98B]'
              }`}
            >
              {isMyReady ? 'Sudah Siap ✓' : 'Tandai Siap'}
            </button>
          )}

          {isHost && (
            <button
              type="button"
              disabled={!canHostProceed}
              onClick={onProceedToPaths}
              className={`px-4 py-1.5 rounded-sm font-display font-bold text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 transition-colors ${
                !canHostProceed
                  ? 'bg-[#1B1615] border border-[#3C332B] text-[#EFE6D5]/45 cursor-not-allowed'
                  : isMyReady || state.phase === 'merchant'
                    ? 'wax-seal-btn text-[#FFFDF7] cursor-pointer'
                    : 'border border-[#C9A66B]/70 bg-[#261B14] hover:bg-[#332419] text-[#F4D98B] cursor-pointer'
              }`}
            >
              <span>
                {isHostBlockedByEvent
                  ? 'Pilih Event Dulu'
                  : waitingOthers.length > 0
                    ? `Menunggu Pemain (${readyCount}/${connectedPlayers.length} Siap)`
                    : isMyReady || state.phase === 'merchant'
                      ? effectiveLabel
                      : state.dungeon
                        ? effectiveLabel
                        : 'Lewati & Lanjut'}
              </span>
              {canHostProceed && <ArrowRight className="w-3.5 h-3.5 text-[#F4D98B]" />}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderBossCard = (
    tierLabel: string,
    tierColor: string,
    borderColor: string,
    boss?: ExpeditionBossPreview
  ) => {
    if (!boss) return null;
    const cleared = exp.currentStage > boss.stage || (exp.currentStage === boss.stage && state.phase === 'reward');
    const isNow = exp.currentStage === boss.stage && state.phase !== 'reward';
    return (
      <div
        style={{ borderColor: cleared ? '#4ADE8066' : borderColor }}
        className={`rounded-sm border bg-[#161312] p-1.5 flex items-center gap-2 ${
          cleared ? 'opacity-65' : ''
        }`}
      >
        <div className="w-10 h-12 rounded-sm overflow-hidden border border-[#C9A66B]/45 bg-[#0D0B0B] shrink-0">
          {boss.artUrl ? (
            <img src={boss.artUrl} alt={boss.name} className="w-full h-full object-cover object-top" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#C9A66B]">
              <Skull className="w-4 h-4" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1 text-[8px] font-display uppercase tracking-wider">
            <span style={{ color: tierColor }}>{tierLabel}</span>
            <span className="font-mono text-[#EFE6D5]/70">Stg {boss.stage}</span>
          </div>
          <div className="font-gothic text-[13px] text-[#FFFDF7] leading-tight truncate">
            {boss.name}
          </div>
          <div className="text-[9px] font-mono text-[#C9A66B]/80 flex items-center justify-between">
            <span>{boss.rarity ? boss.rarity.toUpperCase() : 'BOSS'}</span>
            {cleared ? (
              <span className="text-[#86EFAC]">✓ Tumbang</span>
            ) : isNow ? (
              <span className="text-[#FCA5A5]">Aktif</span>
            ) : boss.maxHp ? (
              <span>{Math.round(boss.maxHp / 1000)}K HP</span>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  // ================= CENTER STAGE CONTENT PER PHASE =================
  const renderCenterContent = () => {
    // 1. PATH SELECT (3-BRANCH)
    if (state.phase === 'path_select') {
      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <CrimsonStar className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                  Expedition Branch Map · Stage {exp.currentStage + 1}/{exp.totalStages}
                </div>
                <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                  Choose 1 of 3 Paths
                </h2>
              </div>
            </div>
            <span className="hidden sm:inline text-[10px] font-quill italic text-[#EFE6D5]/75">
              {isHost ? 'Klik jalur untuk melangkah' : 'Menunggu Host...'}
            </span>
          </div>

          <div className="flex-1 min-h-0 p-2 sm:p-3 flex flex-col justify-start sm:justify-center overflow-y-auto slim-scroll">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
              {exp.pathChoices.map((choice) => {
                const danger = DANGER_BADGE[choice.dangerLevel];
                const isSafe = choice.dangerLevel === 'safe';
                const isBoss = choice.dangerLevel === 'boss';
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onChoosePath(choice.id)}
                    className={`group text-left rounded-sm border p-2.5 sm:p-3.5 transition-all flex flex-col justify-between gap-2 shadow-[inset_0_1px_0_rgba(244,217,139,0.1)] ${
                      isBoss
                        ? 'bg-gradient-to-b from-[#261215] to-[#160C0E] border-[#991B1B] hover:border-[#F4D98B]'
                        : isSafe
                          ? 'bg-gradient-to-b from-[#16211B] to-[#0F1512] border-[#3F6B52] hover:border-[#F4D98B]'
                          : 'bg-gradient-to-b from-[#1C1614] to-[#120F0E] border-[#6E5229]/80 hover:border-[#F4D98B]'
                    } ${!isHost ? 'opacity-80 cursor-default' : 'hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(0,0,0,0.75)] cursor-pointer'}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[9px] font-display uppercase tracking-[0.18em] text-[#C9A66B]">
                          {LANE_LABELS[choice.lane]}
                        </span>
                        <span className={`text-[8.5px] font-mono px-1.5 py-0.5 rounded-sm border ${danger.cls}`}>
                          {danger.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-2.5">
                        <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-sm bg-[#0F0C0C] border border-[#C9A66B]/55 flex items-center justify-center shrink-0 text-[#F4D98B]">
                          {renderNodeIcon(choice.nodeType, 'w-4 h-4 sm:w-5 sm:h-5')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-gothic text-base sm:text-lg text-[#FFFDF7] group-hover:text-[#F4D98B] leading-tight truncate">
                            {choice.title}
                          </h3>
                          <p className="font-quill italic text-[10px] sm:text-[11px] text-[#EFE6D5]/75 line-clamp-1 sm:line-clamp-2 leading-snug mt-0.5">
                            {choice.subtitle}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#C9A66B]/25 flex items-center justify-between text-[10px]">
                      <span className="font-mono text-[#EFE6D5]/75 truncate">{choice.rewardHint}</span>
                      {isHost && (
                        <span className="font-display text-[#F4D98B] uppercase tracking-wider text-[9px] flex items-center gap-1 shrink-0">
                          Pilih <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 px-3.5 py-2 border-t border-[#C9A66B]/30 bg-[#120F0E] flex items-center justify-between text-[10px] font-quill italic text-[#EFE6D5]/70">
            <span>Mid-Boss (Epic) · Late-Boss (Legendary) · Final Boss (Mythic)</span>
            <span className="font-mono not-italic text-[#C9A66B]">
              {exp.currentStage}/{exp.totalStages} Selesai
            </span>
          </div>
        </>
      );
    }

    // 2. POST-BATTLE REWARD + SCOREBOARD (TABBED ZERO-SCROLL)
    if (state.phase === 'reward' && reward) {
      const stats = reward.stageStats ?? exp.lastStageStats;
      const hasRunes = reward.runeChoices.length > 0;
      const hasPassives = reward.passiveChoices.length > 0;
      const hasGear = (reward.gearChoices?.length ?? 0) > 0;
      const activeTab =
        rewardTab === 'rune' && !hasRunes
          ? 'card'
          : rewardTab === 'passive' && !hasPassives
            ? 'card'
            : rewardTab === 'gear' && !hasGear
              ? 'card'
              : rewardTab;

      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <CrimsonStar className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#86EFAC]">
                  Victory · Stage {exp.currentStage}
                </div>
                <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                  Scoreboard &amp; War Spoils
                </h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(reward.droppedItemIds ?? []).map((iid, idx) => {
                const im = resolveExpeditionItemMeta(iid);
                return (
                  <button
                    key={`${iid}_${idx}`}
                    type="button"
                    onClick={onOpenInventory}
                    style={{ borderColor: `${im.color}77`, color: im.color }}
                    className="flex items-center gap-1 rounded-sm bg-[#1A1415] border px-2 py-1 text-[10.5px] font-mono cursor-pointer hover:brightness-110"
                    title="Masuk ke Tas Ekspedisi — klik untuk membuka"
                  >
                    <Backpack className="w-3 h-3" />
                    <span>+1 {im.name}</span>
                  </button>
                );
              })}
              {(reward.droppedGearIds ?? []).map((gid, idx) => {
                const gm = resolveEquipmentItem(gid);
                return (
                  <button
                    key={`${gid}_${idx}`}
                    type="button"
                    onClick={onOpenInventory}
                    style={{ borderColor: `${gm.color}77`, color: gm.color }}
                    className="flex items-center gap-1 rounded-sm bg-[#1A1415] border px-2 py-1 text-[10.5px] font-mono cursor-pointer hover:brightness-110"
                    title="Sent to Gear Bag — click to open"
                  >
                    <Swords className="w-3 h-3" />
                    <span>+1 {gm.name}</span>
                  </button>
                );
              })}
              <div className="flex items-center gap-1.5 rounded-sm bg-[#241A0F] border border-[#C9A66B]/65 px-2.5 py-1 text-xs font-mono text-[#FDE047]">
                <Coins className="w-3.5 h-3.5" />
                <span>+{reward.goldGained} Gold</span>
              </div>
            </div>
          </div>

          <div className="champ-ls-panel flex-1 min-h-0 p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden">
            {/* Compact Combat Scoreboard Plaque */}
            {stats && (
              <div className="champ-ls-compact-stats shrink-0 grid grid-cols-3 sm:grid-cols-6 gap-1.5 rounded-sm border border-[#C9A66B]/35 bg-[#151110] p-1.5 text-center">
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Total DMG</div>
                  <div className="font-mono text-xs font-bold text-[#F4D98B]">
                    {stats.totalDamageDealt.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Hit Tertinggi</div>
                  <div className="font-mono text-xs font-bold text-[#FCA5A5]">
                    {stats.highestHit.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Block Total</div>
                  <div className="font-mono text-xs font-bold text-[#93C5FD]">
                    {stats.totalBlockGained.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Heal Total</div>
                  <div className="font-mono text-xs font-bold text-[#86EFAC]">
                    {stats.totalHealingDone.toLocaleString('id-ID')}
                  </div>
                </div>
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Ronde</div>
                  <div className="font-mono text-xs font-bold text-[#FFFDF7]">
                    {stats.roundsTaken}
                  </div>
                </div>
                <div>
                  <div className="text-[8px] font-display uppercase text-[#C9A66B]">Kartu</div>
                  <div className="font-mono text-xs font-bold text-[#E9D5FF]">
                    {stats.cardsPlayed}
                  </div>
                </div>
              </div>
            )}

            {/* Step Tabs (Zero Scroll Switcher) */}
            <div className="shrink-0 flex flex-wrap items-center gap-1.5 border-b border-[#C9A66B]/25 pb-1.5">
              <button
                type="button"
                onClick={() => setRewardTab('card')}
                className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'card'
                    ? 'border-[#F4D98B] bg-[#312214] text-[#FFFDF7]'
                    : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70 hover:border-[#C9A66B]/50'
                }`}
              >
                {claimedCardId && <Check className="w-3 h-3 text-[#86EFAC]" />}
                <span>1. Choose Card ({reward.cardChoices.length})</span>
              </button>

              {hasRunes && (
                <button
                  type="button"
                  onClick={() => setRewardTab('rune')}
                  className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'rune'
                      ? 'border-[#93C5FD] bg-[#162532] text-[#FFFDF7]'
                      : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70 hover:border-[#C9A66B]/50'
                  }`}
                >
                  {claimedRuneId && <Check className="w-3 h-3 text-[#86EFAC]" />}
                  <span>2. Imbue Rune ({reward.runeChoices.length})</span>
                </button>
              )}

              {hasPassives && (
                <button
                  type="button"
                  onClick={() => setRewardTab('passive')}
                  className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'passive'
                      ? 'border-[#C084FC] bg-[#261632] text-[#FFFDF7]'
                      : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70 hover:border-[#C9A66B]/50'
                  }`}
                >
                  {claimedPassiveId && <Check className="w-3 h-3 text-[#86EFAC]" />}
                  <span>3. Run Passive ({reward.passiveChoices.length})</span>
                </button>
              )}

              {hasGear && (
                <button
                  type="button"
                  onClick={() => setRewardTab('gear')}
                  className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'gear'
                      ? 'border-[#FACC15] bg-[#2D2212] text-[#FEF08A]'
                      : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70 hover:border-[#C9A66B]/50'
                  }`}
                >
                  {claimedGearId && <Check className="w-3 h-3 text-[#86EFAC]" />}
                  <span>4. Equipment Drop ({reward.gearChoices!.length})</span>
                </button>
              )}
            </div>

            {/* Active Tab Body */}
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto slim-scroll pr-0.5">
              {activeTab === 'card' && (
                <div className="champ-ls-reward-grid grid grid-cols-3 gap-1.5 sm:gap-2.5 h-full max-h-[340px]">
                  {reward.cardChoices.map((cardId) => {
                    const card = state.cardCatalog[cardId];
                    if (!card) return null;
                    const isPicked = claimedCardId === cardId;
                    const artSrc = getCardFallbackArt(card);
                    const preview = formatCardFormulaPreview(card);
                    return (
                      <button
                        key={cardId}
                        type="button"
                        disabled={Boolean(claimedCardId)}
                        onClick={() => onClaimRewardCard(cardId)}
                        className={`text-left rounded-sm border-2 bg-[#161312] flex flex-col overflow-hidden transition-all ${
                          isPicked
                            ? 'border-[#86EFAC] shadow-[0_0_20px_rgba(74,222,128,0.22)]'
                            : claimedCardId
                              ? 'border-[#3C332B] opacity-45'
                              : 'border-[#6E5229]/80 hover:border-[#F4D98B] hover:-translate-y-0.5 cursor-pointer'
                        }`}
                      >
                        <div className="px-2 py-1 bg-[#211915] border-b border-[#C9A66B]/25 shrink-0">
                          {renderCardBadges(card)}
                        </div>
                        <div className="champ-ls-reward-art relative flex-1 min-h-[60px] sm:min-h-[100px] max-h-[82px] sm:max-h-[155px] bg-[#0D0B0B] overflow-hidden border-b border-[#C9A66B]/25">
                          <img
                            src={artSrc}
                            alt={card.name}
                            style={getSkillArtImgStyle(card)}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#161312] to-transparent" />
                          <span className="absolute bottom-1 left-2 text-[8.5px] font-display uppercase tracking-wider text-[#C9A66B]">
                            {card.category} · {card.sourceChampionName ?? 'Lintas Panteon'}
                          </span>
                        </div>
                        <div className="p-1.5 sm:p-2 flex flex-col gap-0.5 sm:gap-1 shrink-0">
                          <div className="font-gothic text-sm sm:text-base text-[#FFFDF7] leading-tight truncate">
                            {card.name}
                          </div>
                          <p className="champ-ls-hide font-quill italic text-[11px] text-[#EFE6D5]/78 line-clamp-2 leading-snug">
                            {card.description}
                          </p>
                          {preview && (
                            <div className="text-[8.5px] sm:text-[9px] font-mono text-[#C9A66B] truncate pt-0.5 border-t border-white/10">
                              {preview}
                            </div>
                          )}
                          <div className="pt-0.5 sm:pt-1 text-[9.5px] sm:text-[10px] font-display uppercase tracking-wider text-center rounded-sm py-0.5 bg-[#241B14] border border-[#C9A66B]/35 text-[#F4D98B]">
                            {isPicked
                              ? '✓ Ditambahkan ke Deck'
                              : claimedCardId
                                ? 'Sudah Memilih'
                                : '+ Ambil Kartu'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'rune' && hasRunes && (
                <div className="flex flex-col gap-2 min-h-0">
                  {!claimedRuneId &&
                    renderDeckTargetSelector('1. Select Target Card in Deck for Rune')}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {reward.runeChoices.map((runeId) => {
                      const rune = resolveRuneMeta(runeId);
                      const isPicked = claimedRuneId === runeId;
                      return (
                        <div
                          key={runeId}
                          className={`text-left rounded-sm border-2 p-3 transition-colors flex flex-col justify-between gap-2 ${
                            isPicked
                              ? 'bg-[#12262E] border-[#93C5FD]'
                              : claimedRuneId
                                ? 'bg-[#141110] border-[#3C332B] opacity-45'
                                : 'bg-[#181415] border-[#4A6B82]/70'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-gothic text-base" style={{ color: rune.color }}>
                                {rune.name}
                              </span>
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm border border-white/15 text-[#EFE6D5]/80">
                                {rune.shortTag}
                              </span>
                            </div>
                            <p className="font-quill italic text-xs text-[#EFE6D5]/80 leading-snug">
                              {rune.description}
                            </p>
                          </div>
                          {isPicked ? (
                            <div className="text-[10px] font-display uppercase tracking-wider text-[#86EFAC] border-t border-white/10 pt-1.5">
                              ✓ Diklaim
                            </div>
                          ) : claimedRuneId ? (
                            <div className="text-[10px] font-display uppercase tracking-wider text-[#EFE6D5]/40 border-t border-white/10 pt-1.5">
                              Terkunci
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 border-t border-white/10 pt-1.5">
                              <button
                                type="button"
                                disabled={!resolvedTargetCardId}
                                onClick={() => onClaimRewardRune(runeId, resolvedTargetCardId)}
                                className="flex-1 py-1 rounded-sm wax-seal-btn text-[9.5px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-45"
                              >
                                Pasang
                              </button>
                              <button
                                type="button"
                                onClick={() => onClaimRewardRune(runeId, '__bag__')}
                                className="px-2 py-1 rounded-sm border border-[#C9A66B]/55 bg-[#201815] hover:border-[#F4D98B] text-[9.5px] font-display uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                              >
                                Simpan ke Tas
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'passive' && hasPassives && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {reward.passiveChoices.map((pid) => {
                    const p = resolveRunPassiveMeta(pid);
                    const isPicked = claimedPassiveId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        disabled={Boolean(claimedPassiveId)}
                        onClick={() => onClaimRewardPassive(pid)}
                        className={`text-left rounded-sm border-2 p-3 transition-colors flex flex-col justify-between gap-2 ${
                          isPicked
                            ? 'bg-[#23152E] border-[#C084FC]'
                            : claimedPassiveId
                              ? 'bg-[#141110] border-[#3C332B] opacity-45'
                              : 'bg-[#18131B] border-[#6E4A7E]/75 hover:border-[#F4D98B] cursor-pointer'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="font-gothic text-lg" style={{ color: p.color }}>
                            {p.name}
                          </div>
                          <p className="font-quill italic text-xs text-[#EFE6D5]/80 leading-snug">
                            {p.description}
                          </p>
                        </div>
                        <div className="text-[10px] font-display uppercase tracking-wider text-[#E9D5FF] border-t border-white/10 pt-1.5">
                          {isPicked ? '✓ Aktif' : claimedPassiveId ? 'Terkunci' : 'Aktifkan Passive →'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'gear' && hasGear && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {reward.gearChoices!.map((gid) => {
                    const item = resolveEquipmentItem(gid);
                    const isPicked = claimedGearId === gid;
                    const statBadges = formatEquipmentStatsSummary(item.stats);
                    return (
                      <button
                        key={gid}
                        type="button"
                        disabled={Boolean(claimedGearId) || isSpectator}
                        onClick={() => onClaimRewardGear?.(gid)}
                        style={{ borderColor: isPicked ? '#86EFAC' : `${item.color}99` }}
                        className={`text-left rounded-sm border-2 bg-[#161312] p-3 transition-colors flex flex-col justify-between gap-2 ${
                          claimedGearId && !isPicked
                            ? 'opacity-45'
                            : !claimedGearId
                              ? 'hover:brightness-110 cursor-pointer'
                              : ''
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <EquipmentIcon
                              item={item}
                              className="w-10 h-10 rounded-sm border border-white/15 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between text-[9px] font-display uppercase">
                                <span style={{ color: item.color }}>
                                  {item.category} · {item.tier}
                                </span>
                                <span className="font-mono text-[#FDE047]">{item.shortTag}</span>
                              </div>
                              <div className="font-gothic text-base text-[#FFFDF7] leading-tight truncate">
                                {item.name}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1 text-[9.5px] font-mono text-[#F4D98B]">
                            {statBadges.map((s) => (
                              <span
                                key={s}
                                className="px-1.5 py-0.5 rounded-sm bg-[#211A15] border border-white/10"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                          {item.uniquePassive && (
                            <p className="font-quill italic text-xs text-[#E9D5FF]/85 leading-snug">
                              Unique — {item.uniquePassive.name}: {item.uniquePassive.description}
                            </p>
                          )}
                        </div>
                        <div className="text-[10px] font-display uppercase tracking-wider text-center rounded-sm py-1 bg-[#241B14] border border-[#C9A66B]/40 text-[#F4D98B]">
                          {isPicked
                            ? '✓ Claimed'
                            : claimedGearId
                              ? 'Locked'
                              : (me.equippedGearIds?.length ?? 0) < MAX_EQUIPPED_GEAR_SLOTS
                                ? '+ Equip Item'
                                : '+ Send to Bag'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {renderHostProceedFooter('Selesai & Pilih Jalur')}
        </>
      );
    }

    // 3. CAMPFIRE SAFE ZONE (MULTI-ACTION PER FLOOR)
    if (state.phase === 'campfire') {
      const forgeRunes =
        exp.forgeRunes.length > 0 ? exp.forgeRunes : CHAMPION_RUNES.slice(0, 3).map((r) => r.id);
      const usedSet = new Set(me.campfireUsedActions ?? []);
      const restDone = usedSet.has('rest');
      const upgradeDone = usedSet.has('upgrade');
      const runeDone = usedSet.has('socket_rune');
      const consumableDone = usedSet.has('take_consumable');
      const allDone = restDone && upgradeDone && runeDone && consumableDone;
      const safeConsumable = resolveExpeditionItemMeta(
        exp.campfireConsumableId ?? 'potion_crimson'
      );
      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#F59E0B]" />
              <div>
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#FCD34D]">
                  Safe Zone · Campfire (Masing-masing 1x per Lantai)
                </div>
                <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                  Pulihkan, Ambil Item, Upgrade & Tempa Rune
                </h2>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-[#1A1512] border border-[#C9A66B]/45 text-[10px] font-mono text-[#F4D98B]">
              {usedSet.size}/4 Selesai
            </span>
          </div>

          <div className="flex-1 min-h-0 p-2 sm:p-3 flex flex-col justify-start gap-1.5 sm:gap-2 overflow-y-auto slim-scroll">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 shrink-0">
              <button
                type="button"
                disabled={me.downed || isSpectator || restDone}
                onClick={() => onCampfireAction('rest')}
                className="text-left rounded-sm border border-[#7E2422] hover:border-[#F4D98B] disabled:opacity-45 disabled:cursor-not-allowed bg-gradient-to-b from-[#251314] to-[#170E0E] p-2 transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(244,217,139,0.1)]"
              >
                <div className="flex items-center justify-between gap-1 text-[#FCA5A5] font-gothic text-sm mb-0.5">
                  <span className="flex items-center gap-1 truncate">
                    <Heart className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Rest +{exp.config.campfireHealPct}%</span>
                  </span>
                  {restDone && <span className="text-[9px] font-mono text-[#86EFAC]">✓</span>}
                </div>
                <p className="font-quill italic text-[10px] text-[#EFE6D5]/75 line-clamp-1">
                  {restDone
                    ? 'Sudah digunakan'
                    : me.downed
                      ? 'Need Phoenix Feather'
                      : `+${Math.round((me.maxHp * exp.config.campfireHealPct) / 100).toLocaleString('id-ID')} HP`}
                </p>
              </button>

              <button
                type="button"
                disabled={isSpectator || consumableDone}
                onClick={() => onCampfireAction('take_consumable')}
                className="text-left rounded-sm border border-[#2F6B4E] hover:border-[#86EFAC] disabled:opacity-45 disabled:cursor-not-allowed bg-gradient-to-b from-[#13241B] to-[#0E1813] p-2 transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(134,239,172,0.1)]"
              >
                <div className="flex items-center justify-between gap-1 text-[#86EFAC] font-gothic text-sm mb-0.5">
                  <span className="flex items-center gap-1 truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{safeConsumable.name}</span>
                  </span>
                  {consumableDone && <span className="text-[9px] font-mono text-[#86EFAC]">✓</span>}
                </div>
                <p className="font-quill italic text-[10px] text-[#EFE6D5]/75 line-clamp-1">
                  {consumableDone ? 'Sudah diambil' : 'Ambil Consumable gratis'}
                </p>
              </button>

              <button
                type="button"
                disabled={isSpectator || upgradeDone}
                onClick={() => onCampfireAction('upgrade', resolvedTargetCardId)}
                className="text-left rounded-sm border border-[#A6834B]/80 hover:border-[#F4D98B] bg-gradient-to-b from-[#251C14] to-[#17120E] disabled:opacity-45 disabled:cursor-not-allowed p-2 transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(244,217,139,0.12)]"
              >
                <div className="flex items-center justify-between gap-1 text-[#F4D98B] font-gothic text-sm mb-0.5">
                  <span className="flex items-center gap-1 truncate">
                    <Hammer className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Forge +1</span>
                  </span>
                  {upgradeDone && <span className="text-[9px] font-mono text-[#86EFAC]">✓</span>}
                </div>
                <p className="font-quill italic text-[10px] text-[#EFE6D5]/75 line-clamp-1">
                  {upgradeDone ? 'Sudah upgrade' : '+25% efek kartu target'}
                </p>
              </button>

              <button
                type="button"
                disabled={isSpectator}
                onClick={() => onCampfireAction('swap_row')}
                className="text-left rounded-sm border border-[#6E5229]/75 hover:border-[#F4D98B] bg-gradient-to-b from-[#1B1816] to-[#12100F] disabled:opacity-45 p-2 transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(244,217,139,0.08)]"
              >
                <div className="flex items-center gap-1.5 text-[#EFE6D5] font-gothic text-sm mb-0.5">
                  <Shield className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" />
                  <span className="truncate">Swap Row</span>
                </div>
                <p className="font-mono text-[9.5px] text-[#C9A66B] truncate">
                  Now: {me.row === 'front' ? 'FRONT' : 'BACK'}
                </p>
              </button>

              <button
                type="button"
                disabled={
                  isSpectator ||
                  Boolean(exp.checkpointUsed) ||
                  (Boolean(exp.checkpointStage) && !exp.checkpointUsed)
                }
                onClick={() => onCampfireAction('reincarnation_stone')}
                className={`text-left rounded-sm border p-2 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-[inset_0_1px_0_rgba(244,217,139,0.1)] ${
                  exp.checkpointStage && !exp.checkpointUsed
                    ? 'border-[#4ADE80]/70 bg-gradient-to-b from-[#13241A] to-[#0D1711] text-[#86EFAC]'
                    : exp.checkpointUsed
                      ? 'border-[#3C332B] bg-[#151211] text-[#EFE6D5]/45'
                      : 'border-[#C9A66B]/80 bg-gradient-to-b from-[#2A1B16] to-[#18100E] hover:border-[#F4D98B] text-[#F4D98B]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-gothic text-sm mb-0.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Reincarnation</span>
                </div>
                <p className="font-mono text-[9.5px] opacity-85 truncate">
                  {exp.checkpointStage && !exp.checkpointUsed
                    ? `Active · S${exp.checkpointStage}`
                    : exp.checkpointUsed
                      ? 'Used (0 left)'
                      : 'Set Checkpoint'}
                </p>
              </button>
            </div>

            {(!upgradeDone || !runeDone) && renderDeckTargetSelector('Target Card')}

            <div className="shrink-0">
              <div className="flex items-center justify-between text-[9px] font-display uppercase tracking-wider text-[#C9A66B] mb-1">
                <span>Free Rune Forge (1x per Lantai):</span>
                {runeDone && <span className="text-[#86EFAC] font-mono">✓ Sudah diambil</span>}
              </div>
              <div className={`grid grid-cols-3 gap-1.5 ${runeDone ? 'opacity-45 pointer-events-none' : ''}`}>
                {forgeRunes.map((runeId) => {
                  const rune = resolveRuneMeta(runeId);
                  return (
                    <div
                      key={runeId}
                      className="text-left rounded-sm border border-[#6E5229]/65 bg-gradient-to-b from-[#1A1513] to-[#120F0E] p-1.5 sm:p-2 flex flex-col justify-between gap-1 shadow-[inset_0_1px_0_rgba(244,217,139,0.08)]"
                    >
                      <div>
                        <div className="font-gothic text-xs sm:text-sm truncate" style={{ color: rune.color }}>
                          {rune.name}
                        </div>
                        <p className="font-quill italic text-[9.5px] sm:text-[10.5px] text-[#EFE6D5]/75 line-clamp-1">
                          {rune.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 pt-1 border-t border-white/10">
                        <button
                          type="button"
                          disabled={!resolvedTargetCardId || runeDone || isSpectator}
                          onClick={() =>
                            onCampfireAction('socket_rune', resolvedTargetCardId, runeId)
                          }
                          className="flex-1 py-0.5 rounded-sm wax-seal-btn text-[8.5px] font-display uppercase text-[#FFFDF7] cursor-pointer disabled:opacity-45"
                        >
                          Pasang
                        </button>
                        <button
                          type="button"
                          disabled={runeDone || isSpectator}
                          onClick={() => onCampfireAction('socket_rune', '__bag__', runeId)}
                          className="px-1.5 py-0.5 rounded-sm border border-[#C9A66B]/55 bg-[#201815] text-[8.5px] font-display uppercase text-[#F4D98B] cursor-pointer disabled:opacity-45"
                        >
                          Tas
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {allDone && (
              <div className="text-center text-[11px] font-mono text-[#86EFAC] pt-1">
                ✓ Semua opsi Safe Zone lantai ini telah selesai digunakan.
              </div>
            )}
          </div>

          {renderHostProceedFooter('Padamkan Api & Lanjut')}
        </>
      );
    }

    // 4. MERCHANT SHOP (SPECIAL OFFERS + 210-ITEM MOBA ARMORY)
    if (state.phase === 'merchant') {
      const hasMerchantDiscount = me.runPassiveIds.includes('merchant_greed');
      const equippedIds = me.equippedGearIds ?? [];
      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Store className="w-4 h-4 text-[#F4D98B] shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                  Safe Zone · Wandering Merchant
                </div>
                <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none truncate">
                  {merchantView === 'armory'
                    ? 'MOBA Armory (210 Build Items)'
                    : 'Cross-Champion Cards, Runes & Elixirs'}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5 rounded-sm bg-[#241A0F] border border-[#C9A66B]/65 px-2.5 py-1 text-xs font-mono text-[#FDE047] shrink-0">
              <Coins className="w-3.5 h-3.5" />
              <span>{me.gold} G</span>
              {hasMerchantDiscount && (
                <span className="ml-0.5 px-1 rounded-sm bg-[#12261B] border border-[#4ADE80]/45 text-[9px] text-[#86EFAC]">
                  -20%
                </span>
              )}
            </div>
          </div>

          {/* Merchant Sub-Tabs */}
          <div className="shrink-0 px-2.5 pt-2 pb-1.5 border-b border-[#C9A66B]/25 bg-[#13100F] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMerchantView('offers')}
                className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer ${
                  merchantView === 'offers'
                    ? 'border-[#F4D98B] bg-[#312214] text-[#FFFDF7]'
                    : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
                }`}
              >
                Special Offers ({exp.merchantOffers.length})
              </button>
              <button
                type="button"
                onClick={() => setMerchantView('armory')}
                className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                  merchantView === 'armory'
                    ? 'border-[#FACC15] bg-[#2D2212] text-[#FEF08A]'
                    : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
                }`}
              >
                <Swords className="w-3 h-3" />
                <span>MOBA Armory (210)</span>
              </button>
            </div>
            <span className="text-[10px] font-mono text-[#FACC15]">
              Build: {equippedIds.length}/{MAX_EQUIPPED_GEAR_SLOTS}
            </span>
          </div>

          {merchantView === 'offers' ? (
            <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2 overflow-y-auto slim-scroll">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 content-start">
              {exp.merchantOffers.map((offer) => {
                const sold = !offer.unlimited && (offer.soldToSeats?.includes(me.seatId) ?? false);
                const finalPrice = hasMerchantDiscount
                  ? Math.round(offer.price * 0.8)
                  : offer.price;
                const isDiscounted = hasMerchantDiscount && finalPrice < offer.price;
                const canAfford = me.gold >= finalPrice;
                const offerCard = offer.cardId ? state.cardCatalog[offer.cardId] : undefined;
                const needsTarget = offer.kind === 'rune' || offer.kind === 'remove_card';
                const targetBlocked = needsTarget && uniqueDeckCards.length === 0;
                const ownedQty = offer.itemId
                  ? me.items?.find((it) => it.itemId === offer.itemId)?.quantity ?? 0
                  : 0;
                const isPhoenixOffer = offer.itemId === 'phoenix_feather';
                return (
                  <div
                    key={offer.id}
                    className={`rounded-sm border bg-[#161312] p-2.5 flex flex-col justify-between gap-2 ${
                      sold
                        ? 'border-[#3C332B] opacity-45'
                        : isPhoenixOffer
                          ? 'border-[#FB923C]/75'
                          : 'border-[#6E5229]/75'
                    }`}
                  >
                    <div className="space-y-1 min-h-0">
                      <div className="flex items-center justify-between gap-1 text-[9px] font-mono uppercase">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="px-1 py-0.5 rounded-sm bg-[#211A16] border border-[#C9A66B]/30 text-[#C9A66B]">
                            {offer.kind === 'remove_card' ? 'Hapus' : offer.kind}
                          </span>
                          {offer.unlimited && (
                            <span className="px-1 py-0.5 rounded-sm bg-[#2E1A0E] border border-[#FB923C]/55 text-[#FDBA74] font-bold">
                              ∞ Unlimited
                            </span>
                          )}
                          {offer.itemId && ownedQty > 0 && (
                            <span className="px-1 py-0.5 rounded-sm bg-[#1A2024] border border-[#60A5FA]/40 text-[#BAE6FD]">
                              Bag: x{ownedQty}
                            </span>
                          )}
                        </div>
                        <span className="text-[#FDE047] font-bold flex items-center gap-1">
                          <Coins className="w-2.5 h-2.5" />
                          {isDiscounted && (
                            <span className="line-through text-[#EFE6D5]/45 font-normal">
                              {offer.price}
                            </span>
                          )}
                          <span>{finalPrice}</span>
                        </span>
                      </div>

                      {offerCard && (
                        <div className="flex items-center gap-2">
                          <img
                            src={getCardFallbackArt(offerCard)}
                            alt={offerCard.name}
                            style={getSkillArtImgStyle(offerCard)}
                            className="w-10 h-10 rounded-sm object-cover border border-[#C9A66B]/50 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            {renderCardBadges(offerCard)}
                            <div className="font-gothic text-[13px] text-[#FFFDF7] truncate leading-tight">
                              {offer.title}
                            </div>
                          </div>
                        </div>
                      )}

                      {!offerCard && (
                        <div className="font-gothic text-sm text-[#F4D98B] flex items-center gap-1 truncate">
                          {offer.kind === 'remove_card' && (
                            <Trash2 className="w-3.5 h-3.5 text-[#FCA5A5] shrink-0" />
                          )}
                          <span className="truncate">{offer.title}</span>
                        </div>
                      )}

                      <p className="font-quill italic text-[10.5px] text-[#EFE6D5]/75 line-clamp-2 leading-snug">
                        {offer.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={sold || !canAfford || isSpectator || targetBlocked}
                        onClick={() => {
                          if (needsTarget) {
                            setPendingMerchantOffer(offer);
                          } else {
                            onMerchantBuy(offer.id);
                          }
                        }}
                        className={`flex-1 py-1.5 rounded-sm text-[10px] font-display uppercase tracking-wider transition-colors ${
                          sold
                            ? 'bg-[#152D1E] text-[#86EFAC] border border-[#4ADE80]/40'
                            : canAfford && !isSpectator && !targetBlocked
                              ? 'wax-seal-btn text-[#FFFDF7] cursor-pointer'
                              : 'bg-[#1D1817] text-[#EFE6D5]/40 border border-[#3C332B] cursor-not-allowed'
                        }`}
                      >
                        {sold
                          ? '✓ Dibeli'
                          : !canAfford
                            ? 'Gold Kurang'
                            : needsTarget
                              ? `Select Card · ${finalPrice}G`
                              : `Beli · ${finalPrice}G`}
                      </button>
                      {offer.kind === 'rune' && !sold && (
                        <button
                          type="button"
                          disabled={!canAfford || isSpectator}
                          onClick={() => onMerchantBuy(offer.id, '__bag__')}
                          title="Simpan Rune langsung ke Tas Ekspedisi"
                          className="px-2.5 py-1.5 rounded-sm border border-[#C9A66B]/55 bg-[#201815] hover:border-[#F4D98B] text-[9.5px] font-display uppercase text-[#F4D98B] cursor-pointer disabled:opacity-40"
                        >
                          Tas
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          ) : (() => {
            const allOwnedGearIds = [...(me.gearInventoryIds ?? []), ...equippedIds];
            const selectedItem = resolveEquipmentItem(
              filteredArmoryItems.some((it) => it.id === selectedArmoryItemId)
                ? selectedArmoryItemId
                : filteredArmoryItems[0]?.id ?? selectedArmoryItemId
            );
            const craftPlan = getEquipmentCraftingPlan(
              selectedItem.id,
              allOwnedGearIds,
              hasMerchantDiscount
            );
            const buildsInto = getEquipmentBuildsInto(selectedItem.id);
            const selStatBadges = formatEquipmentStatsSummary(selectedItem.stats);
            const selPrice = craftPlan.isCraftOnly
              ? craftPlan.combineCost
              : hasMerchantDiscount
                ? Math.round(selectedItem.price * 0.8)
                : selectedItem.price;
            const slotsFull = equippedIds.length >= MAX_EQUIPPED_GEAR_SLOTS;
            const canBuyOrCraft =
              !isSpectator &&
              me.gold >= selPrice &&
              (!craftPlan.isCraftOnly || craftPlan.allComponentsOwned);

            return (
              <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2 overflow-hidden">
                {/* Compact 6-Slot Equipped Bar + Bag Counter */}
                <div className="champ-ls-hide shrink-0 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {Array.from({ length: MAX_EQUIPPED_GEAR_SLOTS }, (_, slotIdx) => {
                    const gid = equippedIds[slotIdx];
                    if (!gid) {
                      return (
                        <div
                          key={`mslot_${slotIdx}`}
                          className="rounded-sm border border-dashed border-[#3C332B] bg-[#131010] px-1.5 py-1 text-center text-[8.5px] font-mono text-[#EFE6D5]/35 flex items-center justify-center"
                        >
                          Slot {slotIdx + 1}
                        </div>
                      );
                    }
                    const eq = resolveEquipmentItem(gid);
                    const sellPrice = getEquipmentSellPrice(eq);
                    return (
                      <div
                        key={`${gid}_${slotIdx}`}
                        style={{ borderColor: `${eq.color}88` }}
                        onClick={() => setSelectedArmoryItemId(eq.id)}
                        className="rounded-sm border bg-[#191514] px-1.5 py-1 flex items-center justify-between gap-1 min-w-0 cursor-pointer hover:brightness-110"
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          <EquipmentIcon item={eq} className="w-5 h-5 rounded-[2px] shrink-0" />
                          <span
                            title={eq.name}
                            style={{ color: eq.color }}
                            className="text-[8.5px] font-bold truncate"
                          >
                            {eq.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onSellGear && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSellGear('equipped', slotIdx);
                              }}
                              title={`Sell for +${sellPrice}G`}
                              className="px-1 rounded-sm bg-[#2A1E10] text-[7.5px] font-mono text-[#FDE047] cursor-pointer"
                            >
                              +{sellPrice}
                            </button>
                          )}
                          {onUnequipGear && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnequipGear(slotIdx);
                              }}
                              title="Move to Bag"
                              className="px-0.5 text-[#93C5FD] text-[9px] cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Mobile Shop Pane Switcher (< md portrait only) */}
                <div className="md:hidden shrink-0 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setArmoryMobilePane('grid')}
                    className={`flex-1 py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer ${
                      armoryMobilePane === 'grid'
                        ? 'border-[#F4D98B] bg-[#2B1F14] text-[#FFFDF7]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Browse Items ({filteredArmoryItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setArmoryMobilePane('craft')}
                    className={`flex-1 py-1 rounded-sm border text-[9.5px] font-display uppercase tracking-wider cursor-pointer truncate px-2 ${
                      armoryMobilePane === 'craft'
                        ? 'border-[#FACC15] bg-[#2D2212] text-[#FEF08A]'
                        : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/65'
                    }`}
                  >
                    Inspect / Craft: {selectedItem.name}
                  </button>
                </div>

                {/* LoL-Style 3-Panel Shop: Left Filters | Center Icon Grid | Right Crafting Tree & Inspector */}
                <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-2 overflow-hidden">
                  {/* LEFT SIDEBAR: Category & Stat Filters */}
                  <div
                    className={`${
                      armoryMobilePane === 'grid' ? 'flex' : 'hidden md:flex'
                    } shrink-0 md:col-span-3 rounded-sm border border-[#C9A66B]/30 bg-[#110F0F] p-2 flex-col gap-1.5 overflow-y-auto slim-scroll`}
                  >
                    <div className="relative">
                      <Search className="w-3 h-3 text-[#C9A66B] absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={armorySearch}
                        onChange={(e) => setArmorySearch(e.target.value)}
                        placeholder="Search item..."
                        className="w-full rounded-sm bg-[#0C0A0A] border border-[#3C332B] pl-6 pr-2 py-1 text-[10px] text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
                      />
                    </div>

                    <div className="flex lg:flex-col gap-1 overflow-x-auto slim-scroll">
                      {([
                        { id: 'all', label: 'All Items (210)' },
                        { id: 'attack', label: 'Attack (70)' },
                        { id: 'magic', label: 'Magic (70)' },
                        { id: 'defense', label: 'Defense (70)' },
                      ] as const).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setArmoryCategory(cat.id)}
                          className={`px-2 py-1 rounded-sm border text-left text-[9.5px] font-display uppercase tracking-wider shrink-0 cursor-pointer ${
                            armoryCategory === cat.id
                              ? 'border-[#F4D98B] bg-[#2B1F14] text-[#FFFDF7]'
                              : 'border-[#3C332B] bg-[#161312] text-[#EFE6D5]/70'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 pt-1 border-t border-white/10">
                      <select
                        value={armoryTier}
                        onChange={(e) =>
                          setArmoryTier(e.target.value as 'all' | ChampionEquipmentTier)
                        }
                        className="rounded-sm bg-[#0C0A0A] border border-[#3C332B] px-2 py-1 text-[10px] text-[#EFE6D5]"
                      >
                        <option value="all">All Tiers</option>
                        <option value="common">Common</option>
                        <option value="rare">Rare</option>
                        <option value="epic">Epic</option>
                        <option value="legendary">Legendary (Craft)</option>
                      </select>

                      <select
                        value={armoryStatFilter}
                        onChange={(e) =>
                          setArmoryStatFilter(
                            e.target.value as
                              | 'all'
                              | 'crit'
                              | 'lifesteal'
                              | 'pen'
                              | 'anti_ls'
                              | 'tank'
                              | 'energy'
                          )
                        }
                        className="rounded-sm bg-[#0C0A0A] border border-[#3C332B] px-2 py-1 text-[10px] text-[#EFE6D5]"
                      >
                        <option value="all">All Stats</option>
                        <option value="crit">Crit Rate / DMG</option>
                        <option value="lifesteal">Lifesteal / Spell Vamp</option>
                        <option value="pen">Armor / Magic Pen</option>
                        <option value="anti_ls">Anti-Lifesteal</option>
                        <option value="tank">HP / Armor / DR</option>
                        <option value="energy">Bonus Energy / Essence</option>
                      </select>
                    </div>
                  </div>

                  {/* CENTER: ICON TILE GRID (LoL Shop Grid) */}
                  <div
                    className={`${
                      armoryMobilePane === 'grid' ? 'block' : 'hidden md:block'
                    } flex-1 min-h-0 md:col-span-5 rounded-sm border border-[#C9A66B]/30 bg-[#0E0C0C] p-1.5 sm:p-2 overflow-y-auto slim-scroll`}
                  >
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 content-start">
                      {filteredArmoryItems.map((item) => {
                        const isSel = selectedItem.id === item.id;
                        const isOwned = allOwnedGearIds.includes(item.id);
                        const plan = getEquipmentCraftingPlan(
                          item.id,
                          allOwnedGearIds,
                          hasMerchantDiscount
                        );
                        const displayPrice = plan.isCraftOnly
                          ? plan.combineCost
                          : hasMerchantDiscount
                            ? Math.round(item.price * 0.8)
                            : item.price;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedArmoryItemId(item.id);
                              setArmoryMobilePane('craft');
                            }}
                            style={{ borderColor: isSel ? '#FFFDF7' : `${item.color}77` }}
                            className={`relative rounded-sm border-2 bg-[#161312] p-1 flex flex-col items-center gap-0.5 transition cursor-pointer ${
                              isSel ? 'ring-2 ring-[#FACC15] bg-[#241C16]' : 'hover:brightness-125'
                            }`}
                            title={item.name}
                          >
                            <EquipmentIcon item={item} className="w-10 h-10 rounded-[3px]" />
                            {isOwned && (
                              <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] border border-black" />
                            )}
                            {plan.isCraftOnly && (
                              <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/85 text-[6.5px] font-mono font-bold text-[#FACC15]">
                                CRAFT
                              </span>
                            )}
                            <span className="text-[9px] font-mono font-bold text-[#FDE047] leading-none">
                              {plan.isCraftOnly ? `+${displayPrice}G` : `${displayPrice}G`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* RIGHT: SELECTED ITEM + CRAFTING TREE (Builds From / Builds Into) */}
                  <div
                    className={`${
                      armoryMobilePane === 'craft' ? 'flex' : 'hidden md:flex'
                    } flex-1 min-h-0 md:col-span-4 rounded-sm border border-[#C9A66B]/40 bg-[#120F0F] p-2 flex-col justify-between gap-1.5 overflow-y-auto slim-scroll`}
                  >
                    <div className="space-y-2">
                      {/* Header */}
                      <div className="flex items-start gap-2.5">
                        <EquipmentIcon
                          item={selectedItem}
                          className="w-12 h-12 rounded-sm border border-white/15 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1 text-[8.5px] font-display uppercase">
                            <span style={{ color: selectedItem.color }}>
                              {selectedItem.tier} · {selectedItem.shortTag}
                            </span>
                            <span className="font-mono text-[#FDE047] font-bold">
                              {craftPlan.isCraftOnly
                                ? `Combine +${selPrice}G`
                                : `${selPrice}G`}
                            </span>
                          </div>
                          <div className="font-gothic text-base text-[#FFFDF7] leading-tight">
                            {selectedItem.name}
                          </div>
                        </div>
                      </div>

                      {/* Stats & Passive */}
                      <div className="flex flex-wrap gap-1 text-[8.5px] font-mono text-[#F4D98B]">
                        {selStatBadges.map((s) => (
                          <span
                            key={s}
                            className="px-1.5 py-0.5 rounded-sm bg-[#211A15] border border-white/10"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                      {selectedItem.uniquePassive && (
                        <p className="font-quill italic text-[10.5px] text-[#E9D5FF]/90 leading-snug border-t border-white/10 pt-1.5">
                          Unique — {selectedItem.uniquePassive.name}:{' '}
                          {selectedItem.uniquePassive.description}
                        </p>
                      )}

                      {/* CRAFTING RECIPE TREE (Builds From) */}
                      {craftPlan.isCraftOnly && (
                        <div className="rounded-sm border border-[#FACC15]/45 bg-[#1B1610] p-2 space-y-1.5">
                          <div className="text-[9px] font-display uppercase tracking-wider text-[#FACC15]">
                            Crafting Recipe (Required Components)
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {craftPlan.components.map((comp, ci) => (
                              <button
                                key={`${comp.item.id}_${ci}`}
                                type="button"
                                onClick={() => setSelectedArmoryItemId(comp.item.id)}
                                style={{
                                  borderColor: comp.owned ? '#4ADE80' : `${comp.item.color}66`,
                                }}
                                className={`rounded-sm border p-1.5 flex items-center gap-1.5 text-left cursor-pointer ${
                                  comp.owned ? 'bg-[#102618]' : 'bg-[#161312] hover:brightness-125'
                                }`}
                              >
                                <EquipmentIcon
                                  item={comp.item}
                                  className="w-7 h-7 rounded-[2px] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-[8.5px] font-bold text-[#FFFDF7] truncate">
                                    {comp.item.name}
                                  </div>
                                  <div
                                    className={`text-[8px] font-mono ${
                                      comp.owned ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                                    }`}
                                  >
                                    {comp.owned ? '✓ Owned' : `Need · ${comp.item.price}G`}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* BUILDS INTO (for Common / Rare / Epic components) */}
                      {buildsInto.length > 0 && (
                        <div className="rounded-sm border border-[#3C332B] bg-[#161312] p-2 space-y-1">
                          <div className="text-[8.5px] font-display uppercase tracking-wider text-[#C9A66B]">
                            Builds Into Legendary
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {buildsInto.map((targetLeg) => (
                              <button
                                key={targetLeg.id}
                                type="button"
                                onClick={() => setSelectedArmoryItemId(targetLeg.id)}
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#FACC15]/45 bg-[#211A12] hover:border-[#FACC15] text-[8.5px] text-[#FEF08A] cursor-pointer"
                              >
                                <EquipmentIcon
                                  item={targetLeg}
                                  className="w-4 h-4 rounded-[2px] shrink-0"
                                />
                                <span className="truncate max-w-[110px]">{targetLeg.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* BUY / CRAFT ACTION BUTTONS */}
                    <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                      <button
                        type="button"
                        disabled={!canBuyOrCraft}
                        onClick={() => onBuyEquipment?.(selectedItem.id, !slotsFull)}
                        className={`flex-1 py-1.5 rounded-sm text-[10px] font-display uppercase tracking-wider ${
                          canBuyOrCraft
                            ? 'wax-seal-btn text-[#FFFDF7] cursor-pointer'
                            : 'bg-[#1D1817] text-[#EFE6D5]/40 border border-[#3C332B] cursor-not-allowed'
                        }`}
                      >
                        {craftPlan.isCraftOnly
                          ? !craftPlan.allComponentsOwned
                            ? 'Missing Components'
                            : me.gold < selPrice
                              ? `Need ${selPrice}G`
                              : `Craft Legendary · ${selPrice}G`
                          : me.gold < selPrice
                            ? `Low Gold (${selPrice}G)`
                            : slotsFull
                              ? `Buy to Bag · ${selPrice}G`
                              : `Buy & Equip · ${selPrice}G`}
                      </button>
                      {!slotsFull && (
                        <button
                          type="button"
                          disabled={!canBuyOrCraft}
                          onClick={() => onBuyEquipment?.(selectedItem.id, false)}
                          title="Send directly to Gear Bag"
                          className="px-2.5 py-1.5 rounded-sm border border-[#C9A66B]/55 bg-[#201815] text-[9.5px] font-display uppercase text-[#F4D98B] cursor-pointer disabled:opacity-40"
                        >
                          Bag
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {renderHostProceedFooter('Leave Merchant & Continue')}
        </>
      );
    }

    // 5. RUNE FORGE ALTAR
    if (state.phase === 'rune_forge') {
      const used = exp.forgeUsedBySeats?.[me.seatId] ?? false;
      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#93C5FD]" />
              <div>
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#93C5FD]">
                  Safe Zone · Ancient Rune Forge
                </div>
                <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                  Imbue 1 Free Rune onto a Deck Card
                </h2>
              </div>
            </div>
            {used && (
              <span className="px-2 py-0.5 rounded-sm bg-[#152D1E] border border-[#86EFAC]/55 text-[10px] font-mono text-[#86EFAC]">
                ✓ Sudah Ditempa
              </span>
            )}
          </div>

          <div className="flex-1 min-h-0 p-3 flex flex-col justify-start sm:justify-center gap-3 overflow-y-auto slim-scroll">
            {used ? (
              <div className="text-center space-y-2 py-6">
                <Sparkles className="w-10 h-10 text-[#93C5FD] mx-auto" />
                <div className="font-gothic text-2xl text-[#FFFDF7]">Rune Imbued</div>
                <p className="font-quill italic text-sm text-[#EFE6D5]/75">
                  Kekuatan baru sudah terukir di dalam dekmu.
                </p>
              </div>
            ) : (
              <>
                {renderDeckTargetSelector('1. Select Target Card for Rune Socket')}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {exp.forgeRunes.map((runeId) => {
                    const rune = resolveRuneMeta(runeId);
                    return (
                      <div
                        key={runeId}
                        className="text-left rounded-sm border-2 border-[#4A6B82]/70 bg-[#161314] p-3 flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-gothic text-base" style={{ color: rune.color }}>
                              {rune.name}
                            </span>
                            <span className="text-[9px] font-mono text-[#C9A66B]">{rune.shortTag}</span>
                          </div>
                          <p className="font-quill italic text-xs text-[#EFE6D5]/80 leading-snug">
                            {rune.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 border-t border-white/10 pt-1.5">
                          <button
                            type="button"
                            disabled={!resolvedTargetCardId}
                            onClick={() => onRuneForgeApply(runeId, resolvedTargetCardId)}
                            className="flex-1 py-1 rounded-sm wax-seal-btn text-[9.5px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-45"
                          >
                            Pasang
                          </button>
                          <button
                            type="button"
                            onClick={() => onRuneForgeApply(runeId, '__bag__')}
                            className="px-2 py-1 rounded-sm border border-[#C9A66B]/55 bg-[#201815] hover:border-[#F4D98B] text-[9.5px] font-display uppercase tracking-wider text-[#F4D98B] cursor-pointer"
                          >
                            Simpan ke Tas
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Kelola Rune pada Kartu Skill: Cabut ke Tas & Gabung/Upgrade Langsung */}
            {(() => {
              const seen = new Set<string>();
              const socketedCards = me.deckCardIds
                .map((cid) => state.cardCatalog[cid])
                .filter((c): c is ChampionSkillCard => {
                  if (!c || seen.has(c.id) || !c.runes || c.runes.length === 0) return false;
                  seen.add(c.id);
                  return true;
                });
              if (socketedCards.length === 0) return null;
              const bagRunes = me.runeInventory ?? [];
              return (
                <div className="rounded-sm border border-[#A6834B]/45 bg-[#120F10] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-display uppercase tracking-wider text-[#F4D98B]">
                      Kelola Rune pada Skill (Cabut &amp; Gabung Langsung)
                    </span>
                    <span className="text-[9px] font-mono text-[#EFE6D5]/65">
                      Tas Rune: {bagRunes.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {socketedCards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-sm border border-[#3C332B] bg-[#181414] p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-gothic text-sm text-[#FFFDF7] truncate">
                            {card.name}
                          </span>
                          <span className="text-[9px] font-mono text-[#C9A66B] shrink-0">
                            {card.runes?.length ?? 0} Rune
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(card.runes ?? []).map((rid, rIdx) => {
                            const rm = resolveRuneMeta(rid);
                            const upgId = getUpgradedRuneId(rid);
                            const sameOnCard = (card.runes ?? []).filter((x) => x === rid).length >= 2;
                            const hasInBag = bagRunes.includes(rid);
                            const canFuse = Boolean(upgId && (sameOnCard || hasInBag));
                            return (
                              <div
                                key={`${card.id}_${rid}_${rIdx}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-white/15 bg-[#0F0C0C] text-[9.5px]"
                              >
                                <span style={{ color: rm.color }} className="font-display">
                                  {rm.name}
                                </span>
                                {canFuse && onRuneForgeFuseOnCard && (
                                  <button
                                    type="button"
                                    onClick={() => onRuneForgeFuseOnCard(card.id, rid)}
                                    className="px-1 py-px rounded-sm bg-[#2E1065] border border-[#C084FC]/70 text-[#F3E8FF] text-[8.5px] font-display uppercase cursor-pointer hover:bg-[#4C1D95]"
                                    title="Gabungkan 2 Rune identik langsung menjadi tier lebih tinggi"
                                  >
                                    ⬆ Gabung
                                  </button>
                                )}
                                {onRuneForgeUnsocket && (
                                  <button
                                    type="button"
                                    onClick={() => onRuneForgeUnsocket(card.id, rIdx)}
                                    className="px-1 py-px rounded-sm bg-[#2C1014] border border-[#F43F5E]/60 text-[#FECACA] text-[8.5px] font-display uppercase cursor-pointer hover:bg-[#451119]"
                                    title="Cabut Rune ini dan simpan kembali ke Tas Rune"
                                  >
                                    Cabut
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {renderHostProceedFooter('Lanjut Pilih Jalur')}
        </>
      );
    }

    // 6. RANDOM NARRATIVE EVENT
    if (state.phase === 'event' && exp.activeEvent) {
      const evt = exp.activeEvent;
      const chosenId = evt.resolvedBySeats?.[me.seatId];
      return (
        <>
          <div className="grimoire-dialog-header px-3.5 py-2 flex items-center gap-2 shrink-0">
            <Compass className="w-4 h-4 text-[#C084FC]" />
            <div>
              <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#D8B4FE]">
                Chronicle Event · Stage {exp.currentStage}
              </div>
              <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none">
                {evt.title}
              </h2>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-3.5 flex flex-col justify-start sm:justify-center gap-3 overflow-y-auto slim-scroll">
            <p className="font-quill italic text-sm text-[#EFE6D5]/90 leading-relaxed bg-[#141010] border border-[#C9A66B]/30 rounded-sm p-3">
              &ldquo;{evt.description}&rdquo;
            </p>
            <FiligreeDivider />
            <div className="space-y-2">
              {evt.choices.map((choice) => {
                const isChosen = chosenId === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={Boolean(chosenId)}
                    onClick={() => onEventChoice(choice.id)}
                    className={`w-full text-left rounded-sm border p-3 transition-colors flex items-center justify-between gap-2 ${
                      isChosen
                        ? 'bg-[#23152E] border-[#C084FC]'
                        : chosenId
                          ? 'bg-[#141110] border-[#3C332B] opacity-45'
                          : 'bg-[#191514] border-[#6E5229]/75 hover:border-[#F4D98B] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="font-gothic text-base text-[#F4D98B]">{choice.label}</div>
                      <div className="font-quill italic text-xs text-[#EFE6D5]/75 mt-0.5">
                        {choice.hint}
                      </div>
                    </div>
                    <span className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B] shrink-0">
                      {isChosen ? '✓ Dipilih' : chosenId ? '-' : 'Pilih →'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {renderHostProceedFooter('Lanjut Pilih Jalur')}
        </>
      );
    }

    return null;
  };

  const myHpPct = Math.max(0, Math.min(100, (me.hp / Math.max(1, me.maxHp)) * 100));
  const myRole = CHAMPION_ROLE_META[me.role];
  const myRarityColor = RARITY_META[me.rarity]?.color ?? '#C9A66B';
  const lastStats = exp.lastStageStats;

  return (
    <div className="relative z-20 flex-1 min-h-0 overflow-hidden safe-x-pad px-2 sm:px-3.5 py-1.5 sm:py-2 flex flex-col lg:flex-row items-stretch gap-2 lg:gap-2.5 max-w-[1600px] w-full mx-auto">
      {/* MOBILE-ONLY COMPACT STATUS STRIP & COLLAPSIBLE PARTY/BOSS INFO */}
      <div className="lg:hidden champ-ls-hide shrink-0 grimoire-dialog flex flex-col overflow-hidden">
        <div className="px-2 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {me.artUrl ? (
              <img
                src={me.artUrl}
                alt={me.championName}
                style={{ borderColor: myRarityColor }}
                className="w-8 h-8 rounded-sm border object-cover object-top shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-sm border border-[#C9A66B]/60 bg-[#141110] flex items-center justify-center shrink-0">
                <Swords className="w-4 h-4 text-[#C9A66B]" />
              </div>
            )}
            <div className="min-w-0 flex-1 max-w-[140px]">
              <div className="flex items-center justify-between gap-1 text-[10px] leading-none mb-1">
                <span className="font-gothic text-[#FFFDF7] truncate">{me.championName}</span>
                <span className="font-mono text-[8.5px] text-[#FCA5A5] shrink-0">
                  {Math.round(myHpPct)}%
                </span>
              </div>
              <div className="h-1.5 rounded-sm bg-[#141313] border border-[#C9A66B]/50 overflow-hidden">
                <div
                  style={{ width: `${myHpPct}%` }}
                  className="h-full bg-gradient-to-r from-[#551414] to-[#B91C1C]"
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono shrink-0">
              <span className="px-1.5 py-0.5 rounded-sm bg-[#21180E] border border-[#C9A66B]/45 text-[#FDE047] inline-flex items-center gap-0.5">
                <Coins className="w-2.5 h-2.5" />
                {me.gold}
              </span>
              <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-sm bg-[#112119] border border-[#4ADE80]/35 text-[#86EFAC] items-center gap-0.5">
                <Leaf className="w-2.5 h-2.5" />
                {me.essence}
              </span>
              <span className="px-1.5 py-0.5 rounded-sm bg-[#241D11] border border-[#FACC15]/45 text-[#FDE047] inline-flex items-center gap-0.5">
                <Swords className="w-2.5 h-2.5" />
                {me.equippedGearIds?.length ?? 0}/{MAX_EQUIPPED_GEAR_SLOTS}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenInventory}
              className="px-2 py-1 rounded-sm border border-[#C9A66B]/60 bg-[#201815] text-[9.5px] font-display uppercase text-[#F4D98B] flex items-center gap-1 cursor-pointer"
            >
              <Backpack className="w-3 h-3" />
              <span>
                {(me.items ?? []).reduce((s, it) => s + (it.quantity || 0), 0) +
                  (me.runeInventory?.length ?? 0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileInfoOpen((v) => !v)}
              className="px-2 py-1 rounded-sm border border-[#3C332B] bg-[#171312] text-[9.5px] font-display uppercase text-[#EFE6D5] flex items-center gap-0.5 cursor-pointer"
            >
              <span>Info</span>
              {mobileInfoOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {mobileInfoOpen && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#C9A66B]/25 space-y-2 max-h-[42dvh] overflow-y-auto slim-scroll">
            {players.length > 1 && (
              <div className="space-y-1">
                <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
                  Sekutu Party ({players.length - 1})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {players
                    .filter((p) => p.seatId !== me.seatId)
                    .map((ally) => {
                      const pct = Math.max(
                        0,
                        Math.min(100, (ally.hp / Math.max(1, ally.maxHp)) * 100)
                      );
                      return (
                        <div
                          key={ally.seatId}
                          className="rounded-sm border border-[#3C332B] bg-[#161312] p-1.5 flex items-center gap-2"
                        >
                          {ally.artUrl && (
                            <img
                              src={ally.artUrl}
                              alt={ally.championName}
                              className="w-7 h-7 rounded-sm object-cover object-top border border-[#C9A66B]/40 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] gap-1">
                              <span className="font-gothic text-[#FFFDF7] truncate">
                                {ally.championName}
                              </span>
                              <span className="font-mono text-[9px] text-[#FDE047] shrink-0">
                                {ally.gold}G
                              </span>
                            </div>
                            <div className="h-1.5 rounded-sm bg-[#0D0B0B] overflow-hidden border border-[#C9A66B]/30">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full bg-[#B91C1C]"
                              />
                            </div>
                          </div>
                          {!isSpectator &&
                            onShareGold &&
                            (state.phase === 'campfire' || state.phase === 'merchant') &&
                            me.gold >= 50 && (
                              <button
                                type="button"
                                onClick={() => onShareGold(ally.seatId, 50)}
                                className="px-2 py-1 rounded-sm border border-[#C9A66B]/45 bg-[#221A10] text-[8.5px] font-display uppercase text-[#FDE047] cursor-pointer shrink-0"
                              >
                                +50G
                              </button>
                            )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B] flex items-center gap-1">
                <Crown className="w-3 h-3 text-[#F4D98B]" /> Expedition Boss Targets
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {renderBossCard(
                  'Mid-Boss',
                  '#E9D5FF',
                  '#C084FC88',
                  exp.bossPreviews?.midBoss
                )}
                {renderBossCard(
                  'Late-Boss',
                  '#FCD34D',
                  '#F59E0B88',
                  exp.bossPreviews?.lateBoss
                )}
                {renderBossCard(
                  'Final Boss',
                  '#FDA4AF',
                  '#F43F5E99',
                  exp.bossPreviews?.finalBoss
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* LEFT WING: Party Champion Card, HP, Gold & Resources */}
      <aside className="hidden lg:flex w-[228px] xl:w-[252px] shrink-0 grimoire-dialog flex-col overflow-hidden">
        <div className="grimoire-dialog-header px-3 py-1.5 flex items-center justify-between shrink-0">
          <span className="font-display text-[10px] uppercase tracking-[0.16em] text-[#FFFDF7]">
            Party ({players.length})
          </span>
          <span className="text-[9px] font-mono text-[#F4D98B]">{me.row.toUpperCase()}</span>
        </div>

        <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2 overflow-hidden">
          {/* Active Hero Framed Portrait */}
          <div
            style={{ borderColor: myRarityColor }}
            className="relative rounded-sm border-2 bg-[#141110] overflow-hidden h-[138px] xl:h-[158px] shrink-0"
          >
            {me.artUrl ? (
              <img
                src={me.artUrl}
                alt={me.championName}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#C9A66B]">
                <Swords className="w-8 h-8" />
              </div>
            )}
            <span
              style={{ borderColor: myRole?.color, color: myRole?.color }}
              className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-black/85 border text-[8px] font-display uppercase"
            >
              {myRole?.label ?? me.role}
            </span>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-2">
              <div className="font-gothic text-base text-[#FFFDF7] leading-none truncate">
                {me.championName}
              </div>
              <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B] truncate mt-0.5">
                {me.factionName}
              </div>
            </div>
          </div>

          {/* HP Gauge */}
          <div className="space-y-1 shrink-0">
            <div className="flex items-center justify-between text-[9px] font-display uppercase tracking-wider">
              <span className="text-[#FCA5A5] flex items-center gap-1">
                <Heart className="w-2.5 h-2.5" /> Darah
              </span>
              <span className="font-mono text-[#FFFDF7]">
                {me.hp.toLocaleString('id-ID')}/{me.maxHp.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="h-2.5 rounded-sm bg-[#141313] border border-[#C9A66B]/55 overflow-hidden">
              <div
                style={{ width: `${myHpPct}%` }}
                className="h-full bg-gradient-to-r from-[#551414] to-[#B91C1C] transition-all"
              />
            </div>
          </div>

          {/* Core Stats & Gold */}
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono shrink-0">
            <div className="rounded-sm bg-[#21180E] border border-[#C9A66B]/45 px-2 py-1 flex items-center justify-between text-[#FDE047]">
              <Coins className="w-3 h-3" />
              <span>{me.gold}</span>
            </div>
            <div className="rounded-sm bg-[#112119] border border-[#4ADE80]/35 px-2 py-1 flex items-center justify-between text-[#86EFAC]">
              <Leaf className="w-3 h-3" />
              <span>{me.essence} ES</span>
            </div>
            <div className="rounded-sm bg-[#171312] border border-[#3C332B] px-2 py-1 flex items-center justify-between text-[#EFE6D5]">
              <Swords className="w-3 h-3 text-[#FCA5A5]" />
              <span>+{me.attackBonusPct}%</span>
            </div>
            <div className="rounded-sm bg-[#171312] border border-[#3C332B] px-2 py-1 flex items-center justify-between text-[#EFE6D5]">
              <Shield className="w-3 h-3 text-[#93C5FD]" />
              <span>{me.armor}</span>
            </div>
          </div>

          <div className="rounded-sm bg-[#241D11] border border-[#FACC15]/45 px-2 py-1 text-[10px] font-mono text-[#FDE047] flex items-center justify-between shrink-0">
            <span className="flex items-center gap-1">
              <Swords className="w-3 h-3" /> Build Gear
            </span>
            <span>
              {me.equippedGearIds?.length ?? 0}/{MAX_EQUIPPED_GEAR_SLOTS}
            </span>
          </div>

          {me.poisonStacks > 0 && (
            <div className="rounded-sm bg-[#1B2610] border border-[#A3E635]/40 px-2 py-1 text-[10px] font-mono text-[#D9F99D] flex items-center justify-between shrink-0">
              <span className="flex items-center gap-1">
                <Biohazard className="w-3 h-3" /> Poison
              </span>
              <span>{me.poisonStacks}</span>
            </div>
          )}

          {/* Other Party Members */}
          {players.length > 1 && (
            <div className="pt-1.5 border-t border-[#C9A66B]/25 space-y-1.5 overflow-hidden flex-1 min-h-0">
              <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
                Allies
              </div>
              {players
                .filter((p) => p.seatId !== me.seatId)
                .slice(0, 3)
                .map((ally) => {
                  const pct = Math.max(0, Math.min(100, (ally.hp / Math.max(1, ally.maxHp)) * 100));
                  return (
                    <div
                      key={ally.seatId}
                      className="rounded-sm border border-[#3C332B] bg-[#161312] p-1.5 flex items-center gap-1.5"
                    >
                      {ally.artUrl && (
                        <img
                          src={ally.artUrl}
                          alt={ally.championName}
                          className="w-7 h-7 rounded-sm object-cover object-top border border-[#C9A66B]/40 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px] gap-1">
                          <span className="font-gothic text-[#FFFDF7] truncate flex items-center gap-1">
                            {ally.championName}
                            {!ally.connected && (
                              <span className="px-1 rounded-sm bg-[#3A270B] border border-[#F59E0B] text-[#FDE68A] text-[7px] font-display uppercase shrink-0">
                                Off
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[9px] text-[#FDE047] shrink-0">{ally.gold}G</span>
                        </div>
                        <div className="h-1.5 rounded-sm bg-[#0D0B0B] overflow-hidden border border-[#C9A66B]/30">
                          <div style={{ width: `${pct}%` }} className="h-full bg-[#B91C1C]" />
                        </div>
                        {!isSpectator &&
                          onShareGold &&
                          (state.phase === 'campfire' || state.phase === 'merchant') &&
                          me.gold >= 50 && (
                            <button
                              type="button"
                              onClick={() => onShareGold(ally.seatId, 50)}
                              className="w-full mt-1 py-0.5 rounded-sm border border-[#C9A66B]/45 bg-[#221A10] hover:border-[#FACC15] text-[8.5px] font-display uppercase text-[#FDE047] cursor-pointer"
                            >
                              Kirim 50G
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Active Passives at bottom */}
          {me.runPassiveIds.length > 0 && (
            <div className="mt-auto pt-1.5 border-t border-[#C9A66B]/25 shrink-0">
              <div className="text-[8.5px] font-display uppercase tracking-wider text-[#C9A66B] mb-1">
                Passive Aktif ({me.runPassiveIds.length})
              </div>
              <div className="flex flex-wrap gap-1">
                {me.runPassiveIds.slice(0, 4).map((pid) => {
                  const meta = resolveRunPassiveMeta(pid);
                  return (
                    <span
                      key={pid}
                      title={meta.description}
                      style={{ borderColor: `${meta.color}66`, color: meta.color }}
                      className="px-1.5 py-0.5 rounded-sm border bg-[#191413] text-[8.5px] font-display uppercase"
                    >
                      {meta.name.split(' ')[0]}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* CENTER MAIN GRIMOIRE STAGE */}
      <main className="flex-1 min-w-0 min-h-0 grimoire-dialog flex flex-col overflow-hidden">
        {renderCenterContent()}
      </main>

      {/* RIGHT WING: Boss Tier Hierarchy & Last Stage Summary */}
      <aside className="hidden lg:flex w-[228px] xl:w-[252px] shrink-0 grimoire-dialog flex-col overflow-hidden">
        <div className="grimoire-dialog-header px-3 py-1.5 flex items-center justify-between shrink-0">
          <span className="font-display text-[10px] uppercase tracking-[0.16em] text-[#FFFDF7]">
            Boss Targets
          </span>
          <Crown className="w-3.5 h-3.5 text-[#F4D98B]" />
        </div>

        <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2 overflow-hidden">
          <div className="space-y-1.5 shrink-0">
            {renderBossCard(
              'Mid-Boss',
              '#E9D5FF',
              '#C084FC88',
              exp.bossPreviews?.midBoss
            )}
            {renderBossCard(
              'Late-Boss',
              '#FCD34D',
              '#F59E0B88',
              exp.bossPreviews?.lateBoss
            )}
            {renderBossCard(
              'Final Boss',
              '#FDA4AF',
              '#F43F5E99',
              exp.bossPreviews?.finalBoss
            )}
          </div>

          <FiligreeDivider />

          <div className="space-y-1.5 shrink-0">
            <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
              Deck &amp; Runes
            </div>
            <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-mono">
              <div className="rounded-sm bg-[#161312] border border-[#3C332B] py-1">
                <div className="text-[8px] text-[#EFE6D5]/60">KARTU</div>
                <div className="font-bold text-[#FFFDF7]">{deckSummary.total}</div>
              </div>
              <div className="rounded-sm bg-[#161312] border border-[#3C332B] py-1">
                <div className="text-[8px] text-[#FDE047]/80">UPG</div>
                <div className="font-bold text-[#FDE047]">{deckSummary.upgraded}</div>
              </div>
              <div className="rounded-sm bg-[#161312] border border-[#3C332B] py-1">
                <div className="text-[8px] text-[#93C5FD]/80">RUNE</div>
                <div className="font-bold text-[#93C5FD]">{deckSummary.runesTotal}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenInventory}
              className="w-full py-1.5 px-2 rounded-sm border border-[#C9A66B]/60 bg-[#201815] hover:border-[#F4D98B] text-[10px] font-display uppercase tracking-wider text-[#F4D98B] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Backpack className="w-3.5 h-3.5" />
              <span>
                Buka Tas ({(me.items ?? []).reduce((s, it) => s + (it.quantity || 0), 0)} Item · {me.runeInventory?.length ?? 0} Rune)
              </span>
            </button>
          </div>

          {lastStats && (
            <div className="mt-auto pt-2 border-t border-[#C9A66B]/25 space-y-1 shrink-0">
              <div className="text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
                Stage {lastStats.stage} Score
              </div>
              <div className="rounded-sm bg-[#161312] border border-[#3C332B] p-2 space-y-1 text-[10px] font-mono">
                <div className="flex justify-between">
                  <span className="text-[#EFE6D5]/70">Total DMG</span>
                  <span className="text-[#F4D98B] font-bold">
                    {lastStats.totalDamageDealt.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#EFE6D5]/70">Hit Max</span>
                  <span className="text-[#FCA5A5] font-bold">
                    {lastStats.highestHit.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#EFE6D5]/70">Ronde / Kartu</span>
                  <span className="text-[#FFFDF7]">
                    {lastStats.roundsTaken} / {lastStats.cardsPlayed}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* MERCHANT CARD PICKER MODAL (remove_card / rune) */}
      {pendingMerchantOffer && (
        <div
          className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-2.5 sm:p-4"
          onClick={() => setPendingMerchantOffer(null)}
        >
          <div
            className="grimoire-dialog w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grimoire-dialog-header px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {pendingMerchantOffer.kind === 'remove_card' ? (
                  <Trash2 className="w-4 h-4 text-[#FCA5A5] shrink-0" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#93C5FD] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                    Wandering Merchant · Card Selection
                  </div>
                  <h3 className="font-gothic text-lg text-[#FFFDF7] leading-none truncate">
                    {pendingMerchantOffer.kind === 'remove_card'
                      ? 'Select a Card to Remove from Deck'
                      : `Select Target Card for ${pendingMerchantOffer.title}`}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingMerchantOffer(null)}
                aria-label="Tutup pilihan kartu"
                className="p-1.5 rounded-sm border border-[#551414] bg-[#241213] hover:bg-[#3A1718] text-[#FCA5A5] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-3 overflow-y-auto slim-scroll max-h-[62dvh]">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {uniqueDeckCards.map(({ card, count }) => {
                  const runeCount = card.runes?.length ?? 0;
                  const isRuneFull =
                    pendingMerchantOffer.kind === 'rune' && runeCount >= 2;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={isRuneFull}
                      onClick={() => {
                        onMerchantBuy(pendingMerchantOffer.id, card.id);
                        setPendingMerchantOffer(null);
                      }}
                      className={`text-left rounded-sm border-2 bg-[#161312] p-2 flex flex-col gap-1.5 transition-all ${
                        isRuneFull
                          ? 'border-[#3C332B] opacity-45 cursor-not-allowed'
                          : pendingMerchantOffer.kind === 'remove_card'
                            ? 'border-[#6E5229]/75 hover:border-[#F43F5E] hover:-translate-y-0.5 cursor-pointer'
                            : 'border-[#4A6B82]/75 hover:border-[#F4D98B] hover:-translate-y-0.5 cursor-pointer'
                      }`}
                    >
                      {renderCardBadges(card)}
                      <div className="flex items-center gap-2">
                        <img
                          src={getCardFallbackArt(card)}
                          alt={card.name}
                          style={getSkillArtImgStyle(card)}
                          className="w-11 h-12 rounded-sm object-cover border border-[#C9A66B]/45 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-gothic text-[13px] text-[#FFFDF7] leading-tight truncate">
                            {card.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[8.5px] font-mono">
                            <span className="text-[#C9A66B]">x{count}</span>
                            {(card.upgradeLevel ?? 0) > 0 && (
                              <span className="text-[#FDE047]">+{card.upgradeLevel}</span>
                            )}
                            {runeCount > 0 && (
                              <span
                                className={
                                  runeCount >= 2 ? 'text-[#FCD34D]' : 'text-[#93C5FD]'
                                }
                              >
                                [{runeCount}/2R]
                              </span>
                            )}
                          </div>
                          {isRuneFull && (
                            <span className="inline-block px-1 py-px rounded-sm bg-[#3B1018] border border-[#F43F5E]/50 text-[8px] font-display uppercase text-[#FDA4AF]">
                              Penuh (2/2)
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 px-3.5 py-2 border-t border-[#C9A66B]/30 bg-[#120F0E] flex items-center justify-between gap-2">
              <span className="text-[10px] font-quill italic text-[#EFE6D5]/70">
                {uniqueDeckCards.length} jenis kartu di dek
              </span>
              <button
                type="button"
                onClick={() => setPendingMerchantOffer(null)}
                className="px-3.5 py-1.5 rounded-sm border border-[#A6834B]/55 bg-[#1B1615] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#EFE6D5] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
