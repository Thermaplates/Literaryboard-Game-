import { useState } from 'react';
import {
  Check,
  Coins,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  SHOP_CATALOG,
  type ClientGameState,
  type ShopItemId,
} from '@aetherboard/shared';

interface ShopModalProps {
  state: ClientGameState;
  onClose: () => void;
  onBuyItem: (itemId: ShopItemId) => void;
}

export function ShopModal({ state, onClose, onBuyItem }: ShopModalProps) {
  const cq = state.conquest;
  const [selectedItemId, setSelectedItemId] = useState<ShopItemId>(
    () => SHOP_CATALOG[0].id
  );

  if (!cq) return null;

  const isEliminated = cq.eliminatedSeats.includes(state.viewerSeatId);
  const isPractice = Boolean(state.config.isPractice);
  const myGold = isPractice ? 99999 : (cq.gold?.[state.viewerSeatId] ?? 0);
  const roundBonus = cq.shopRoundBonus?.[state.viewerSeatId] ?? 0;
  const pendingFortress = cq.shopPendingFortress?.[state.viewerSeatId] ?? 0;
  const tomeBought = Boolean(cq.shopTomeBoughtThisRound?.[state.viewerSeatId]);

  const canShopPhase =
    state.phase === 'council_vote' ||
    state.phase === 'playing' ||
    state.phase === 'round_summary' ||
    state.phase === 'tech_draft';

  const selectedItem =
    SHOP_CATALOG.find((i) => i.id === selectedItemId) ?? SHOP_CATALOG[0];

  const getItemBuyState = (item: (typeof SHOP_CATALOG)[number]) => {
    const blockedBattle = Boolean(item.battleOnly && state.phase !== 'playing');
    const blockedOnce = Boolean(item.oncePerRound && tomeBought);
    const notEnoughGold = !isPractice && myGold < item.cost;
    const disabled =
      isEliminated || !canShopPhase || blockedBattle || blockedOnce || notEnoughGold;
    const label = isEliminated
      ? 'Tereliminasi'
      : !canShopPhase
        ? 'Fase Tidak Valid'
        : blockedBattle
          ? 'Khusus Tempur'
          : blockedOnce
            ? 'Sudah Dibeli ✓'
            : notEnoughGold
              ? `Kurang Koin (${item.cost})`
              : `BAYAR ${isPractice ? 0 : item.cost}`;
    return { blockedOnce, disabled, label };
  };

  const selectedState = getItemBuyState(selectedItem);

  return (
    <div
      className="fixed inset-0 z-[65] bg-[#0B090A]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] bg-[#0F0D0E] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Store Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:py-2.5 short-ls-compact-py border-b border-[#A6834B]/35 bg-gradient-to-r from-[#1A1314] via-[#131112] to-[#1A1314]">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-gothic text-xl sm:text-2xl text-[#FDE68A] tracking-wider uppercase leading-none">
              TOKO PERANG
            </h2>
            <span className="hidden sm:inline text-[11px] font-quill italic text-[#D9D9D9]/70 truncate">
              Perbekalan &amp; Relik Lord — Ronde {state.round}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(roundBonus > 0 || pendingFortress > 0) && (
              <div className="hidden md:flex items-center gap-1.5 text-[10px]">
                {roundBonus > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#211A14] border border-[#D4A351]/60 text-[#FDE68A]">
                    <Swords className="w-3 h-3" />+{roundBonus}
                  </span>
                )}
                {pendingFortress > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#182128] border border-[#38BDF8]/60 text-[#BAE6FD]">
                    <Shield className="w-3 h-3" />Zirah {pendingFortress}x
                  </span>
                )}
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C1611] border border-[#D4A351] text-[#FDE68A] text-xs font-mono font-bold">
              <Coins className="w-3.5 h-3.5 text-[#D4A351]" />
              {isPractice ? '∞ 99.999G' : `${myGold}`}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Middle Item Showcase Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-2.5 sm:p-4">
          {isEliminated ? (
            <div className="rounded-xl border border-[#3C3C3C] bg-[#161314] p-6 text-center text-sm text-[#D9D9D9]/75">
              Lord yang telah tereliminasi tidak dapat berbelanja di Toko Wilayah.
            </div>
          ) : (
            <div className="grid grid-cols-2 landscape:grid-cols-4 sm:grid-cols-4 gap-2 sm:gap-3">
              {SHOP_CATALOG.map((item) => {
                const isSelected = selectedItem.id === item.id;
                const { blockedOnce, disabled } = getItemBuyState(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`group rounded-xl border p-2.5 sm:p-3 text-center flex flex-col items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#261D15] to-[#141112] border-[#D4A351] ring-1 ring-[#D4A351]/70 shadow-[0_0_16px_rgba(212,163,81,0.18)]'
                        : 'bg-[#141213] border-[#3C3C3C]/85 hover:border-[#A6834B]/70'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[9px]">
                      <span className="px-1.5 py-0.5 rounded bg-[#211819] border border-[#551414] text-[#FDE68A] font-bold uppercase tracking-wider truncate">
                        {item.badge}
                      </span>
                      {blockedOnce && <Check className="w-3 h-3 text-[#86EFAC] shrink-0" />}
                    </div>

                    <div
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center transition ${
                        isSelected
                          ? 'bg-[#2A1F14] border-[#D4A351] text-[#FDE68A]'
                          : 'bg-[#181515] border-[#3C3C3C] text-[#A6834B]'
                      }`}
                    >
                      <Sparkles className="w-5 h-5" />
                    </div>

                    <div className="w-full space-y-1">
                      <div className="font-gothic text-sm sm:text-base text-[#FFFDF7] leading-tight line-clamp-1">
                        {item.name}
                      </div>
                      <div
                        className={`inline-flex items-center justify-center gap-1 text-[11px] font-mono font-bold ${
                          disabled && !blockedOnce ? 'text-[#94A3B8]' : 'text-[#FDE68A]'
                        }`}
                      >
                        <Coins className="w-3 h-3 text-[#D4A351]" />
                        <span>{item.cost}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Split Spotlight + Ornate Purchase Box (Reference Image 2) */}
        {!isEliminated && (
          <div className="shrink-0 border-t border-[#A6834B]/45 bg-[#121011] px-3 sm:px-4 py-2 sm:py-3 short-ls-compact-py grid grid-cols-1 landscape:grid-cols-12 sm:grid-cols-12 gap-2.5 items-center">
            <div className="landscape:col-span-7 sm:col-span-7 flex items-center gap-3 rounded-xl border border-[#3C3C3C] bg-[#161314] px-3 py-2 min-w-0">
              <div className="w-10 h-10 rounded-lg border border-[#D4A351]/70 bg-[#231B12] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5 text-[#FDE68A]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-gothic text-base sm:text-lg text-[#FDE68A] truncate">
                    {selectedItem.name}
                  </h3>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#551414]/60 text-[#FFFDF7] shrink-0">
                    {selectedItem.badge}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-[#D9D9D9]/85 line-clamp-2 leading-snug mt-0.5">
                  {selectedItem.description}
                </p>
              </div>
            </div>

            <div className="landscape:col-span-5 sm:col-span-5 flex items-center justify-between gap-3 rounded-xl border border-[#3C3C3C] bg-[#161314] px-3 py-2">
              <div className="text-left">
                <div className="text-[9px] uppercase tracking-widest text-[#D9D9D9]/65 font-semibold">
                  Harga Item
                </div>
                <div className="inline-flex items-center gap-1 font-mono text-sm sm:text-base font-extrabold text-[#FDE68A]">
                  <Coins className="w-4 h-4 text-[#D4A351]" />
                  <span>{selectedItem.cost} Koin</span>
                </div>
              </div>
              <button
                type="button"
                disabled={selectedState.disabled}
                onClick={() => onBuyItem(selectedItem.id)}
                className={`px-4 sm:px-6 py-2 rounded-lg font-gothic tracking-wider text-sm border transition shrink-0 ${
                  selectedState.blockedOnce
                    ? 'bg-[#143320] border-[#4ADE80]/60 text-[#86EFAC] cursor-default'
                    : selectedState.disabled
                      ? 'bg-[#221F1F] border-[#3C3C3C] text-[#7A7570] cursor-not-allowed'
                      : 'bg-gradient-to-r from-[#551414] via-[#7E2422] to-[#92400E] hover:brightness-110 border-[#D4A351] text-[#FFFDF7] cursor-pointer shadow-lg'
                }`}
              >
                {selectedState.label}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
