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
  ShieldAlert,
  Sparkles,
  Store,
  Sword,
  Skull,
  Trash2,
} from 'lucide-react';
import {
  CHAMPION_COMBO_META,
  CHAMPION_COST_META,
  CHAMPION_RUNES,
  CHAMPION_RUN_PASSIVES,
  getEffectiveCardCost,
  inferCardComboColor,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRuneId,
  type ChampionSkillCard,
  type ExpeditionNodeType,
} from '@aetherboard/shared';

interface ExpeditionNodeOverlayProps {
  state: ChampionRoomState;
  me?: ChampionPlayerState;
  onClaimRewardCard: (cardId: string) => void;
  onClaimRewardRune: (runeId: ChampionRuneId, targetCardId: string) => void;
  onClaimRewardPassive: (passiveId: string) => void;
  onProceedToPaths: () => void;
  onChoosePath: (choiceId: string) => void;
  onCampfireAction: (
    action: 'rest' | 'upgrade' | 'socket_rune',
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onEventChoice: (choiceId: string) => void;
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
    case 'boss':
      return <Crown className={className} />;
    default:
      return <Sword className={className} />;
  }
}

const LANE_LABELS: Record<'left' | 'center' | 'right', string> = {
  left: 'Jalur Kiri',
  center: 'Jalur Tengah',
  right: 'Jalur Kanan',
};

const DANGER_BADGE: Record<'safe' | 'normal' | 'high' | 'boss', { label: string; cls: string }> = {
  safe: {
    label: 'SAFE ZONE',
    cls: 'bg-[#0F2C24] border-[#34D399]/50 text-[#6EE7B7]',
  },
  normal: {
    label: 'STANDAR',
    cls: 'bg-[#1D1827] border-white/20 text-zinc-200',
  },
  high: {
    label: 'ELITE · BERBAHAYA',
    cls: 'bg-[#351713] border-[#FB923C]/50 text-[#FDBA74]',
  },
  boss: {
    label: 'BOSS WILAYAH',
    cls: 'bg-[#3B1018] border-[#F43F5E]/60 text-[#FDA4AF]',
  },
};

export const ExpeditionNodeOverlay: React.FC<ExpeditionNodeOverlayProps> = ({
  state,
  me,
  onClaimRewardCard,
  onClaimRewardRune,
  onClaimRewardPassive,
  onProceedToPaths,
  onChoosePath,
  onCampfireAction,
  onMerchantBuy,
  onRuneForgeApply,
  onEventChoice,
}) => {
  const exp = state.expedition;
  const isHost = me?.seatId === state.hostSeatId;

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

  const [selectedTargetCardId, setSelectedTargetCardId] = useState<string>('');
  const resolvedTargetCardId =
    selectedTargetCardId && uniqueDeckCards.some((d) => d.card.id === selectedTargetCardId)
      ? selectedTargetCardId
      : uniqueDeckCards[0]?.card.id ?? '';

  if (!exp || !me) return null;

  const renderCardBadges = (card: ChampionSkillCard) => {
    const costMeta = CHAMPION_COST_META[card.costType ?? 'mana'];
    const comboColor = inferCardComboColor(card);
    const comboMeta = CHAMPION_COMBO_META[comboColor];
    const effectiveCost = getEffectiveCardCost(card);
    const upgradeLvl = card.upgradeLevel ?? 0;

    return (
      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono">
        <span className={`px-1.5 py-0.5 rounded border font-bold ${costMeta.bgCls}`}>
          {card.isXCost ? `X ${costMeta.shortUnit}` : `${effectiveCost} ${costMeta.shortUnit}`}
        </span>
        <div className="flex items-center gap-1">
          {upgradeLvl > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#2B2210] border border-[#FACC15]/50 text-[#FDE047] font-bold">
              +{upgradeLvl}
            </span>
          )}
          <span className={`px-1.5 py-0.5 rounded border font-bold ${comboMeta.badgeCls}`}>
            {comboMeta.attrTag} +{card.comboValue ?? 1}
          </span>
        </div>
      </div>
    );
  };

  const renderDeckTargetSelector = (title: string, filterUpgradeable = false) => {
    const candidates = filterUpgradeable
      ? uniqueDeckCards.filter((d) => (d.card.upgradeLevel ?? 0) < 3)
      : uniqueDeckCards;
    return (
      <div className="rounded-lg border border-white/10 bg-[#120F18] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-display uppercase tracking-wider text-[#F4D98B]">
            {title}
          </span>
          <span className="text-[10px] font-mono text-zinc-400">
            {candidates.length} kartu tersedia di deck
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-[104px] overflow-y-auto pr-1">
          {candidates.map(({ card, count }) => {
            const active = resolvedTargetCardId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedTargetCardId(card.id)}
                className={`px-2 py-1 rounded border text-left text-[11px] transition-colors flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#2C2111] border-[#F4D98B] text-[#F4D98B]'
                    : 'bg-[#181420] border-white/10 text-zinc-300 hover:border-white/30'
                }`}
              >
                <span className="font-medium truncate max-w-[140px]">{card.name}</span>
                {(card.upgradeLevel ?? 0) > 0 && (
                  <span className="text-[10px] font-mono text-[#FDE047]">
                    +{card.upgradeLevel}
                  </span>
                )}
                {(card.runes?.length ?? 0) > 0 && (
                  <span className="text-[9px] font-mono text-[#38BDF8]">
                    [{card.runes!.length}R]
                  </span>
                )}
                {count > 1 && <span className="text-[10px] text-zinc-500">x{count}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderHostProceedFooter = (label = 'Lanjut Pilih Jalur Berikutnya') => (
    <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
      <div className="text-xs text-zinc-400">
        Tahap <span className="text-[#F4D98B] font-mono">{exp.currentStage}/{exp.totalStages}</span> · HP{' '}
        <span className="text-rose-300 font-mono">
          {me.hp.toLocaleString('id-ID')}/{me.maxHp.toLocaleString('id-ID')}
        </span>{' '}
        · Gold <span className="text-amber-300 font-mono">{me.gold}</span>
      </div>
      {isHost ? (
        <button
          type="button"
          onClick={onProceedToPaths}
          className="px-4 py-2 rounded-lg bg-[#C5A059] hover:bg-[#D4AF6A] text-[#0D0A0E] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition-colors shadow"
        >
          <span>{label}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      ) : (
        <span className="text-xs font-mono text-amber-200/80">
          Menunggu Host melanjutkan perjalanan...
        </span>
      )}
    </div>
  );

  // 1. PATH SELECT (3-BRANCH RANDOM)
  if (state.phase === 'path_select') {
    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-5 flex items-center justify-center">
        <div className="w-full max-w-5xl rounded-xl border border-[#C5A059]/35 bg-[#0E0B13]/95 p-5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-white/10">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#C5A059]">
                Peta Cabang Ekspedisi · Menuju Tahap {exp.currentStage + 1} / {exp.totalStages}
              </div>
              <h2 className="font-display text-xl text-[#F4D98B] tracking-wide">
                Pilih 1 dari 3 Jalur Perjalanan
              </h2>
            </div>
            <div className="text-xs font-mono text-zinc-400">
              {isHost
                ? 'Klik salah satu jalur di bawah untuk melangkah'
                : 'Menunggu Host memilih jalur...'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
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
                  className={`group text-left rounded-xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                    isBoss
                      ? 'bg-[#1B0E14] border-[#F43F5E]/45 hover:border-[#F43F5E]'
                      : isSafe
                      ? 'bg-[#0E1A1B] border-[#34D399]/40 hover:border-[#34D399]'
                      : 'bg-[#14111C] border-white/15 hover:border-[#F4D98B]'
                  } ${!isHost ? 'opacity-80 cursor-default' : 'hover:-translate-y-0.5 cursor-pointer'}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        {LANE_LABELS[choice.lane]}
                      </span>
                      <span className={`text-[9px] font-mono px-2 py-0.5 rounded border ${danger.cls}`}>
                        {danger.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 rounded-lg bg-[#09070C] border border-white/15 flex items-center justify-center shrink-0 text-[#F4D98B]">
                        {renderNodeIcon(choice.nodeType, 'w-5 h-5')}
                      </div>
                      <div>
                        <h3 className="font-display text-base text-zinc-100 group-hover:text-[#F4D98B] transition-colors">
                          {choice.title}
                        </h3>
                        <p className="text-xs text-zinc-400 leading-snug mt-0.5">
                          {choice.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">{choice.rewardHint}</span>
                    {isHost && (
                      <span className="font-display text-[#F4D98B] uppercase tracking-wider text-[10px] flex items-center gap-1">
                        Pilih <ArrowRight className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 2. POST-BATTLE REWARDS
  if (state.phase === 'reward' && exp.reward) {
    const reward = exp.reward;
    const claimedCardId = reward.claimedCardBySeats[me.seatId];
    const claimedRuneId = reward.claimedRuneBySeats[me.seatId];
    const claimedPassiveId = reward.claimedPassiveBySeats[me.seatId];

    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex items-start justify-center">
        <div className="w-full max-w-5xl rounded-xl border border-[#C5A059]/35 bg-[#0E0B13]/95 p-5 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-emerald-400">
                Pertempuran Dimenangkan · Tahap {exp.currentStage}
              </div>
              <h2 className="font-display text-xl text-[#F4D98B]">
                Rampasan & Hadiah Ekspedisi
              </h2>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#221A0D] border border-[#FACC15]/40 px-3 py-1.5 text-sm font-mono text-[#FDE047]">
              <Coins className="w-4 h-4" />
              <span>+{reward.goldGained} Gold Diterima</span>
            </div>
          </div>

          {/* Card choices */}
          {reward.cardChoices.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-display uppercase tracking-wider text-zinc-200">
                  Pilih 1 Kartu Baru ke Deck (Lintas Champion)
                </span>
                {claimedCardId && (
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Kartu diambil
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {reward.cardChoices.map((cardId) => {
                  const card = state.cardCatalog[cardId];
                  if (!card) return null;
                  const isPicked = claimedCardId === cardId;
                  return (
                    <button
                      key={cardId}
                      type="button"
                      disabled={Boolean(claimedCardId)}
                      onClick={() => onClaimRewardCard(cardId)}
                      className={`text-left rounded-xl border p-3 transition-all flex flex-col justify-between gap-2 ${
                        isPicked
                          ? 'bg-[#13261D] border-emerald-400'
                          : claimedCardId
                          ? 'bg-[#120F17] border-white/10 opacity-50'
                          : 'bg-[#16121D] border-white/15 hover:border-[#F4D98B] cursor-pointer'
                      }`}
                    >
                      <div className="space-y-1.5">
                        {renderCardBadges(card)}
                        <div className="font-display text-sm text-[#F4D98B] leading-tight">
                          {card.name}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          {card.category} · {card.sourceChampionName ?? 'Lintas Panteon'}
                        </div>
                        <p className="text-xs text-zinc-300 leading-snug">{card.description}</p>
                      </div>
                      <div className="pt-2 border-t border-white/10 text-[11px] font-mono text-[#C5A059]">
                        {isPicked
                          ? '✓ Sudah Ditambahkan'
                          : claimedCardId
                          ? 'Terkunci'
                          : '+ Tambah ke Deck'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rune choices */}
          {reward.runeChoices.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display uppercase tracking-wider text-sky-300">
                  Hadiah Rune / Gem (Pasang ke Kartu di Deck)
                </span>
                {claimedRuneId && (
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Rune terpasang
                  </span>
                )}
              </div>
              {!claimedRuneId && renderDeckTargetSelector('1. Pilih Kartu Target untuk Rune')}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {reward.runeChoices.map((runeId) => {
                  const rune = CHAMPION_RUNES.find((r) => r.id === runeId);
                  if (!rune) return null;
                  const isPicked = claimedRuneId === runeId;
                  return (
                    <button
                      key={runeId}
                      type="button"
                      disabled={Boolean(claimedRuneId) || !resolvedTargetCardId}
                      onClick={() => onClaimRewardRune(runeId, resolvedTargetCardId)}
                      className={`text-left rounded-lg border p-2.5 transition-colors ${
                        isPicked
                          ? 'bg-[#12242E] border-sky-400'
                          : claimedRuneId
                          ? 'bg-[#120F17] border-white/10 opacity-50'
                          : 'bg-[#15121D] border-white/15 hover:border-sky-300 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-display text-xs" style={{ color: rune.color }}>
                          {rune.name}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{rune.shortTag}</span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-snug">{rune.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Passive choices */}
          {reward.passiveChoices.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display uppercase tracking-wider text-purple-300">
                  Warisan Passive Lintas Dewa
                </span>
                {claimedPassiveId && (
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Passive aktif
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {reward.passiveChoices.map((pid) => {
                  const p = CHAMPION_RUN_PASSIVES.find((item) => item.id === pid);
                  if (!p) return null;
                  const isPicked = claimedPassiveId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={Boolean(claimedPassiveId)}
                      onClick={() => onClaimRewardPassive(pid)}
                      className={`text-left rounded-lg border p-3 transition-colors ${
                        isPicked
                          ? 'bg-[#20132E] border-purple-400'
                          : claimedPassiveId
                          ? 'bg-[#120F17] border-white/10 opacity-50'
                          : 'bg-[#16121F] border-white/15 hover:border-purple-300 cursor-pointer'
                      }`}
                    >
                      <div className="font-display text-sm mb-1" style={{ color: p.color }}>
                        {p.name}
                      </div>
                      <p className="text-xs text-zinc-300 leading-snug">{p.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {renderHostProceedFooter('Selesai & Pilih Jalur')}
        </div>
      </div>
    );
  }

  // 3. CAMPFIRE SAFE ZONE
  if (state.phase === 'campfire') {
    const forgeRunes = exp.forgeRunes.length > 0 ? exp.forgeRunes : CHAMPION_RUNES.slice(0, 3).map((r) => r.id);
    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex items-center justify-center">
        <div className="w-full max-w-4xl rounded-xl border border-amber-500/35 bg-[#0E0B13]/95 p-5 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#28160C] border border-amber-500/40 flex items-center justify-center text-amber-400">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400">
                  Safe Zone · Api Unggun
                </div>
                <h2 className="font-display text-xl text-[#F4D98B]">
                  Pulihkan Tenaga atau Perkuat Dekmu
                </h2>
              </div>
            </div>
            {me.campfireActionDone && (
              <span className="px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-400/50 text-xs font-mono text-emerald-300">
                ✓ Aksi Api Unggun Selesai
              </span>
            )}
          </div>

          {!me.campfireActionDone && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onCampfireAction('rest')}
                  className="text-left rounded-xl border border-rose-400/35 bg-[#1D1115] hover:border-rose-300 p-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-rose-300 font-display text-base mb-1">
                    <Heart className="w-4 h-4" />
                    <span>Istirahat di Api Unggun</span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Pulihkan <span className="text-rose-200 font-mono">+{exp.config.campfireHealPct}% Max HP</span>{' '}
                    ({Math.round((me.maxHp * exp.config.campfireHealPct) / 100).toLocaleString('id-ID')} HP) untuk melanjutkan ekspedisi.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!resolvedTargetCardId}
                  onClick={() => onCampfireAction('upgrade', resolvedTargetCardId)}
                  className="text-left rounded-xl border border-amber-400/35 bg-[#1C160E] hover:border-amber-300 disabled:opacity-50 p-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#F4D98B] font-display text-base mb-1">
                    <Hammer className="w-4 h-4" />
                    <span>Tempa Upgrade Kartu (+1 s/d +3)</span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    Naikkan level kartu terpilih (+25% skala damage/block/heal, serta diskon -1 biaya di +2).
                  </p>
                </button>
              </div>

              {renderDeckTargetSelector('Pilih Kartu Target (Untuk Upgrade atau Pasang Rune)', false)}

              <div className="pt-1">
                <div className="text-[11px] font-display uppercase tracking-wider text-sky-300 mb-2">
                  Atau Pasang 1 Rune Gratis ke Kartu Terpilih:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {forgeRunes.map((runeId) => {
                    const rune = CHAMPION_RUNES.find((r) => r.id === runeId);
                    if (!rune) return null;
                    return (
                      <button
                        key={runeId}
                        type="button"
                        disabled={!resolvedTargetCardId}
                        onClick={() => onCampfireAction('socket_rune', resolvedTargetCardId, runeId)}
                        className="text-left rounded-lg border border-white/15 bg-[#14121D] hover:border-sky-300 p-2.5 transition-colors cursor-pointer"
                      >
                        <div className="font-display text-xs mb-1" style={{ color: rune.color }}>
                          {rune.name}
                        </div>
                        <p className="text-[11px] text-zinc-300 leading-snug">{rune.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {renderHostProceedFooter('Padamkan Api & Lanjut Pilih Jalur')}
        </div>
      </div>
    );
  }

  // 4. MERCHANT SHOP
  if (state.phase === 'merchant') {
    const needsCardSelector = exp.merchantOffers.some(
      (o) => o.kind === 'rune' || o.kind === 'remove_card'
    );
    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex items-start justify-center">
        <div className="w-full max-w-5xl rounded-xl border border-[#C5A059]/35 bg-[#0E0B13]/95 p-5 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#1A1624] border border-[#FACC15]/40 flex items-center justify-center text-[#FACC15]">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-[#C5A059]">
                  Safe Zone · Pasar Pengembara
                </div>
                <h2 className="font-display text-xl text-[#F4D98B]">
                  Beli Kartu Lintas Champion, Rune, atau Hapus Kartu
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-[#221A0D] border border-[#FACC15]/40 px-3 py-1.5 text-sm font-mono text-[#FDE047]">
              <Coins className="w-4 h-4" />
              <span>Gold Kamu: {me.gold}</span>
            </div>
          </div>

          {needsCardSelector &&
            renderDeckTargetSelector('Kartu Target (Dipakai saat membeli Rune atau Hapus Kartu)')}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {exp.merchantOffers.map((offer) => {
              const sold = offer.soldToSeats?.includes(me.seatId) ?? false;
              const canAfford = me.gold >= offer.price;
              const offerCard = offer.cardId ? state.cardCatalog[offer.cardId] : undefined;
              const needsTarget = offer.kind === 'rune' || offer.kind === 'remove_card';
              return (
                <div
                  key={offer.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                    sold
                      ? 'bg-[#110E16] border-white/10 opacity-50'
                      : 'bg-[#16121F] border-white/15'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                      <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">
                        {offer.kind === 'remove_card' ? 'Hapus Kartu' : offer.kind}
                      </span>
                      <span className="text-[#FDE047] font-bold flex items-center gap-1">
                        <Coins className="w-3 h-3" /> {offer.price}
                      </span>
                    </div>
                    {offerCard && renderCardBadges(offerCard)}
                    <div className="font-display text-sm text-[#F4D98B] flex items-center gap-1.5">
                      {offer.kind === 'remove_card' && <Trash2 className="w-3.5 h-3.5 text-rose-400" />}
                      <span>{offer.title}</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-snug">{offer.description}</p>
                  </div>

                  <button
                    type="button"
                    disabled={sold || !canAfford || (needsTarget && !resolvedTargetCardId)}
                    onClick={() =>
                      onMerchantBuy(offer.id, needsTarget ? resolvedTargetCardId : undefined)
                    }
                    className={`w-full py-1.5 rounded-lg text-xs font-display uppercase tracking-wider transition-colors ${
                      sold
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                        : canAfford
                        ? 'bg-[#C5A059] hover:bg-[#D4AF6A] text-[#0D0A0E] font-bold cursor-pointer'
                        : 'bg-white/5 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {sold ? '✓ Dibeli' : canAfford ? `Beli (${offer.price}G)` : 'Gold Kurang'}
                  </button>
                </div>
              );
            })}
          </div>

          {renderHostProceedFooter('Tinggalkan Pasar & Lanjut Pilih Jalur')}
        </div>
      </div>
    );
  }

  // 5. RUNE FORGE ALTAR
  if (state.phase === 'rune_forge') {
    const used = exp.forgeUsedBySeats?.[me.seatId] ?? false;
    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex items-center justify-center">
        <div className="w-full max-w-4xl rounded-xl border border-sky-400/35 bg-[#0E0B13]/95 p-5 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#0E1E2B] border border-sky-400/40 flex items-center justify-center text-sky-300">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-sky-300">
                  Safe Zone · Altar Rune Kuno
                </div>
                <h2 className="font-display text-xl text-[#F4D98B]">
                  Tempa 1 Rune Gratis ke Kartu Deck
                </h2>
              </div>
            </div>
            {used && (
              <span className="px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-400/50 text-xs font-mono text-emerald-300">
                ✓ Rune Sudah Ditempa
              </span>
            )}
          </div>

          {!used && (
            <>
              {renderDeckTargetSelector('1. Pilih Kartu Target untuk Pemasangan Rune')}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {exp.forgeRunes.map((runeId) => {
                  const rune = CHAMPION_RUNES.find((r) => r.id === runeId);
                  if (!rune) return null;
                  return (
                    <button
                      key={runeId}
                      type="button"
                      disabled={!resolvedTargetCardId}
                      onClick={() => onRuneForgeApply(runeId, resolvedTargetCardId)}
                      className="text-left rounded-xl border border-white/15 bg-[#15121F] hover:border-sky-300 p-4 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm" style={{ color: rune.color }}>
                          {rune.name}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{rune.shortTag}</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-snug">{rune.description}</p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {renderHostProceedFooter('Lanjut Pilih Jalur')}
        </div>
      </div>
    );
  }

  // 6. RANDOM NARRATIVE EVENT
  if (state.phase === 'event' && exp.activeEvent) {
    const evt = exp.activeEvent;
    const chosenId = evt.resolvedBySeats?.[me.seatId];
    return (
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 py-4 flex items-center justify-center">
        <div className="w-full max-w-3xl rounded-xl border border-purple-400/35 bg-[#0E0B13]/95 p-5 shadow-2xl space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-white/10">
            <div className="w-10 h-10 rounded-lg bg-[#1F132C] border border-purple-400/40 flex items-center justify-center text-purple-300">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-purple-300">
                Event Perjalanan · Tahap {exp.currentStage}
              </div>
              <h2 className="font-display text-xl text-[#F4D98B]">{evt.title}</h2>
            </div>
          </div>

          <p className="text-sm text-zinc-200 leading-relaxed bg-[#14101B] border border-white/10 rounded-lg p-3.5">
            {evt.description}
          </p>

          <div className="space-y-2.5">
            {evt.choices.map((choice) => {
              const isChosen = chosenId === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={Boolean(chosenId)}
                  onClick={() => onEventChoice(choice.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex flex-wrap items-center justify-between gap-2 ${
                    isChosen
                      ? 'bg-[#1D1629] border-purple-400'
                      : chosenId
                      ? 'bg-[#120F17] border-white/10 opacity-50'
                      : 'bg-[#16121F] border-white/15 hover:border-[#F4D98B] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="font-display text-sm text-[#F4D98B]">{choice.label}</div>
                    <div className="text-xs text-zinc-400 mt-0.5">{choice.hint}</div>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-300">
                    {isChosen ? '✓ Dipilih' : chosenId ? '-' : 'Pilih →'}
                  </span>
                </button>
              );
            })}
          </div>

          {chosenId && renderHostProceedFooter('Lanjut Pilih Jalur')}
        </div>
      </div>
    );
  }

  return null;
};
