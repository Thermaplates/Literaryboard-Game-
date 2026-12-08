import { useEffect, useMemo, useState } from 'react';
import { Ban, Check, Lock, Search, ShieldAlert, Timer } from 'lucide-react';
import {
  isRitualOnlyCard,
  isThereIsNoGodCard,
  THE_NULL_CARD_ID,
  type CardDefinition,
  type ClientGameState,
} from '@aetherboard/shared';
import { CardView } from './CardView';

interface BanDraftModalProps {
  state: ClientGameState;
  actionError?: string | null;
  onSubmitBan: (cardId: string | null, confirm: boolean) => void;
  onLeave?: () => void;
}

export function BanDraftModal({
  state,
  actionError,
  onSubmitBan,
  onLeave,
}: BanDraftModalProps) {
  const isSpectator = state.viewerSeatId === 'spectator';
  const [search, setSearch] = useState('');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    () => state.banDraft?.picks[state.viewerSeatId] ?? null
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  const secondsLeft = state.phaseDeadline
    ? Math.max(0, Math.ceil((state.phaseDeadline - now) / 1000))
    : 30;

  const isConfirmed = Boolean(
    state.banDraft?.confirmedSeats.includes(state.viewerSeatId)
  );

  const preBanned = useMemo(
    () => new Set(state.config.bannedCardIds ?? []),
    [state.config.bannedCardIds]
  );

  const candidateCards = useMemo(() => {
    const entries: Array<{
      card: CardDefinition;
      factionId: string;
      factionName: string;
      unbannable: boolean;
    }> = [];
    const seen = new Set<string>();
    const isAllOfOne = Boolean(state.config.allOfOne);

    const factionList = isAllOfOne
      ? Object.values(state.factionsSnapshot).filter(
          (f) => f.id !== 'npc_goblin_horde' && f.cards.length > 0
        )
      : state.turnOrder
          .filter((seatId) => seatId !== state.viewerSeatId)
          .map((seatId) => state.factionsSnapshot[state.players[seatId]?.factionId ?? ''])
          .filter((f): f is NonNullable<typeof f> => Boolean(f));

    for (const fac of factionList) {
      for (const card of fac.cards) {
        if (card.conquestOnly || seen.has(card.id) || preBanned.has(card.id)) {
          continue;
        }
        seen.add(card.id);
        const unbannable =
          isThereIsNoGodCard(card.id) ||
          card.id === THE_NULL_CARD_ID ||
          isRitualOnlyCard(card);
        entries.push({
          card,
          factionId: fac.id,
          factionName: fac.authorName,
          unbannable,
        });
      }
    }

    const q = search.trim().toLowerCase();
    return entries
      .filter(
        (entry) =>
          !q ||
          entry.card.name.toLowerCase().includes(q) ||
          entry.factionName.toLowerCase().includes(q) ||
          entry.card.description.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.unbannable !== b.unbannable) return a.unbannable ? 1 : -1;
        return b.card.power - a.card.power;
      });
  }, [state, preBanned, search]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0D0B0C]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94dvh] rounded-2xl border-2 border-[#A6834B]/70 bg-[#141313] shadow-2xl flex flex-col overflow-hidden">
        {/* Header + Live Timer Bar */}
        <div className="shrink-0 bg-gradient-to-r from-[#241214] via-[#1A1415] to-[#141313] border-b border-[#3C3C3C]">
          <div className="px-4 sm:px-6 py-2 sm:py-3 short-ls-compact-py flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#2B1212] border border-[#E06D6B]/70 flex items-center justify-center shrink-0">
                <Ban className="w-4 h-4 text-[#E06D6B]" />
              </div>
              <div className="min-w-0">
                <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-none">
                  Fase Ban Kartu (30 Detik)
                </h2>
                <p className="text-[11px] sm:text-xs text-[#D9D9D9]/80 mt-0.5 short-ls-hide">
                  Setiap pemain dapat mem-ban maksimal 1 kartu lawan sebelum Mulligan.{' '}
                  <span className="text-[#FDE68A] font-semibold">
                    There is No God &amp; The Null tidak dapat di-ban.
                  </span>
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 rounded-lg border border-[#7E2422] bg-[#2B1212] px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs sm:text-sm font-mono font-bold text-[#FFFDF7] shrink-0">
              <Timer className="w-4 h-4 text-[#FCA5A5]" />
              <span>{secondsLeft}s</span>
            </div>
          </div>
          <div className="h-1 w-full bg-[#2A1516] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#7E2422] via-[#EF4444] to-[#FDE68A] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, (secondsLeft / 30) * 100))}%` }}
            />
          </div>
        </div>

        {/* Seat confirmation pills & search */}
        <div className="shrink-0 px-4 sm:px-6 py-1.5 sm:py-2.5 border-b border-[#2C2828] bg-[#161414] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {state.turnOrder.map((seatId) => {
              const p = state.players[seatId];
              if (!p) return null;
              const done = state.banDraft?.confirmedSeats.includes(seatId);
              const pickedId = state.banDraft?.picks[seatId];
              return (
                <span
                  key={seatId}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                    done
                      ? 'border-[#4B6352] bg-[#17221B] text-[#BBF7D0]'
                      : 'border-[#A6834B]/60 bg-[#241D14] text-[#FDE68A]'
                  }`}
                >
                  {done ? <Check className="w-2.5 h-2.5" /> : <Timer className="w-2.5 h-2.5" />}
                  <span>{p.name}</span>
                  {done && !pickedId && (
                    <span className="text-[#D9D9D9]/65">(Lewat)</span>
                  )}
                </span>
              );
            })}
          </div>

          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#D9D9D9]/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kartu atau efek..."
              className="w-full rounded-md border border-[#3C3C3C] bg-[#0F0E0E] pl-8 pr-3 py-1 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#A6834B]"
            />
          </div>
        </div>

        {actionError && (
          <div className="mx-4 sm:mx-6 mt-2 rounded border border-[#7E2422] bg-[#551414]/60 px-3 py-1.5 text-xs text-[#FECACA] flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Cards Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-2.5 sm:p-4">
          {candidateCards.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#D9D9D9]/70">
              Tidak ada kartu lawan yang cocok dengan pencarianmu.
            </div>
          ) : (
            <div className="grid grid-cols-3 landscape:grid-cols-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
              {candidateCards.map(({ card, factionId, factionName, unbannable }) => {
                const faction = state.factionsSnapshot[factionId];
                const isSelected = selectedCardId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={unbannable || isConfirmed}
                    onClick={() =>
                      setSelectedCardId((prev) => (prev === card.id ? null : card.id))
                    }
                    className={`relative rounded-xl border p-1.5 text-left transition flex flex-col gap-1 ${
                      unbannable
                        ? 'border-[#6D28D9]/50 bg-[#171222]/60 opacity-65 cursor-not-allowed'
                        : isSelected
                          ? 'border-[#EF4444] bg-[#2D1214] ring-2 ring-[#EF4444]/70 cursor-pointer'
                          : isConfirmed
                            ? 'border-[#3C3C3C] bg-[#181515]/70 opacity-70 cursor-not-allowed'
                            : 'border-[#3C3C3C] bg-[#181515] hover:border-[#A6834B] cursor-pointer'
                    }`}
                  >
                    <div className="w-full flex justify-center">
                      <div className="w-16 sm:w-20">
                        <CardView
                          card={card}
                          faction={faction}
                          compact
                          fxEnabled={false}
                          enableHologram={false}
                        />
                      </div>
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#FFFDF7] truncate">
                        {card.name}
                      </div>
                      <div className="text-[8px] sm:text-[9px] text-[#D9D9D9]/70 truncate">
                        {factionName} • {card.power}P
                      </div>
                      <p className="text-[8px] sm:text-[9px] text-[#D9D9D9]/75 line-clamp-1 leading-snug">
                        {card.description}
                      </p>
                    </div>
                    {unbannable && (
                      <span className="mt-auto inline-flex items-center justify-center gap-1 rounded bg-[#3B1764] border border-[#C084FC]/60 px-1.5 py-0.5 text-[9px] font-bold text-[#F5D0FE]">
                        <Lock className="w-2.5 h-2.5" />
                        Kebal Ban
                      </span>
                    )}
                    {isSelected && (
                      <span className="mt-auto inline-flex items-center justify-center gap-1 rounded bg-[#7E2422] px-1.5 py-0.5 text-[9px] font-bold text-[#FFFDF7]">
                        <Ban className="w-2.5 h-2.5" />
                        Dipilih untuk Ban
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-2 sm:py-3 short-ls-compact-py border-t border-[#3C3C3C] bg-[#181515] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[#D9D9D9]/80">
            {isSpectator
              ? 'Mode Penonton — menunggu para pemain mengonfirmasi ban kartu...'
              : isConfirmed
                ? 'Pilihan ban Anda sudah terkunci — menunggu pemain lain...'
                : selectedCardId
                  ? `Target ban: ${
                      candidateCards.find((c) => c.card.id === selectedCardId)?.card
                        .name ?? selectedCardId
                    }`
                  : 'Belum memilih kartu untuk di-ban.'}
          </div>

          <div className="flex items-center gap-2">
            {isSpectator ? (
              onLeave && (
                <button
                  type="button"
                  onClick={onLeave}
                  className="rounded-lg border border-[#3C3C3C] bg-[#141313] hover:bg-[#551414]/40 px-3.5 py-2 text-xs font-semibold text-[#D9D9D9] cursor-pointer"
                >
                  Keluar Menonton
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  disabled={isConfirmed}
                  onClick={() => onSubmitBan(null, true)}
                  className="rounded-lg border border-[#3C3C3C] bg-[#141313] hover:bg-[#221F1F] px-3.5 py-2 text-xs font-semibold text-[#D9D9D9] disabled:opacity-50 cursor-pointer"
                >
                  Lewati (Tanpa Ban)
                </button>
                <button
                  type="button"
                  disabled={isConfirmed || !selectedCardId}
                  onClick={() => onSubmitBan(selectedCardId, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7E2422] hover:bg-[#991B1B] px-4 py-2 text-xs font-bold text-[#FFFDF7] disabled:opacity-45 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Konfirmasi Ban
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
