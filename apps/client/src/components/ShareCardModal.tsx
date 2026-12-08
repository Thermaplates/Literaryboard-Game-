import { useEffect, useMemo, useState } from 'react';
import { Gift, Send, ShieldAlert, Sparkles, Users, X } from 'lucide-react';
import {
  ELEMENT_META,
  findCardInFactions,
  type ClientGameState,
} from '@aetherboard/shared';
import { CardView } from './CardView';

interface ShareCardModalProps {
  state: ClientGameState;
  initialCardUid?: string | null;
  fxEnabled?: boolean;
  onClose: () => void;
  onShareCard: (targetSeatId: string, cardUid: string) => void;
}

const MAX_SHARES_PER_ROUND = 1;
const MAX_RECEIVER_HAND_SIZE = 10;

export function ShareCardModal({
  state,
  initialCardUid,
  fxEnabled = true,
  onClose,
  onShareCard,
}: ShareCardModalProps) {
  const cq = state.conquest;
  const me = state.players[state.viewerSeatId];
  const hand = me?.hand ?? [];
  const isEliminated = Boolean(cq?.eliminatedSeats.includes(state.viewerSeatId));
  const usedThisRound = cq?.cardSharesUsedThisRound?.[state.viewerSeatId] ?? 0;
  const sharesLeft = Math.max(0, MAX_SHARES_PER_ROUND - usedThisRound);
  const maxReceiverHand = state.config.allOfOne ? 16 : MAX_RECEIVER_HAND_SIZE;

  const recipients = useMemo(() => {
    return state.turnOrder
      .filter((id) => id !== state.viewerSeatId && !cq?.eliminatedSeats.includes(id))
      .map((id) => {
        const player = state.players[id];
        const passedInBattle = state.phase === 'playing' && Boolean(player?.passed);
        const handFull = (player?.handCount ?? 0) >= maxReceiverHand;
        const eligible = Boolean(player) && !passedInBattle && !handFull;
        const reason = passedInBattle
          ? 'Sudah Pass'
          : handFull
            ? `Tangan penuh (${maxReceiverHand}/${maxReceiverHand})`
            : null;
        return {
          seatId: id,
          player,
          faction: player ? state.factionsSnapshot[player.factionId] : undefined,
          eligible,
          reason,
        };
      });
  }, [state.turnOrder, state.viewerSeatId, state.players, state.factionsSnapshot, state.phase, cq?.eliminatedSeats, maxReceiverHand]);

  const [targetSeatId, setTargetSeatId] = useState<string>(() => {
    const first = recipients.find((r) => r.eligible) ?? recipients[0];
    return first?.seatId ?? '';
  });

  const [selectedCardUid, setSelectedCardUid] = useState<string>(() => {
    if (initialCardUid && hand.some((c) => c.uid === initialCardUid)) {
      return initialCardUid;
    }
    return hand[0]?.uid ?? '';
  });

  useEffect(() => {
    if (!recipients.some((r) => r.seatId === targetSeatId && r.eligible)) {
      const next = recipients.find((r) => r.eligible);
      if (next) setTargetSeatId(next.seatId);
    }
  }, [recipients, targetSeatId]);

  useEffect(() => {
    if (!hand.some((c) => c.uid === selectedCardUid)) {
      setSelectedCardUid(hand[0]?.uid ?? '');
    }
  }, [hand, selectedCardUid]);

  if (!cq || !me) return null;

  const selectedRecipient = recipients.find((r) => r.seatId === targetSeatId);
  const selectedInst = hand.find((c) => c.uid === selectedCardUid);
  const selectedResolved = selectedInst
    ? findCardInFactions(state.factionsSnapshot, selectedInst.cardId, me.factionId)
    : null;

  const senderBlockedReason = isEliminated
    ? 'Lord tereliminasi tidak bisa berbagi kartu.'
    : state.phase !== 'playing' && state.phase !== 'council_vote'
      ? 'Berbagi kartu hanya tersedia saat Dewan Wilayah atau Pertempuran.'
      : state.phase === 'playing' && me.passed
        ? 'Anda sudah Pass pada ronde ini.'
        : sharesLeft <= 0
          ? 'Kuota berbagi kartu ronde ini sudah digunakan (1/1).'
          : hand.length === 0
            ? 'Tidak ada kartu di tangan untuk dibagikan.'
            : null;

  const canConfirm =
    !senderBlockedReason &&
    Boolean(selectedRecipient?.eligible) &&
    Boolean(selectedInst) &&
    Boolean(targetSeatId);

  const shareHistory = [...(cq.cardShareHistory ?? [])].reverse();

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#141313]/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[94dvh] bg-[#141313] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-quill italic uppercase tracking-widest text-[#D4A351]">
              <Gift className="w-3.5 h-3.5" />
              <span>Diplomasi Antar Lord (3–6 Pemain)</span>
            </div>
            <h2 className="font-gothic text-xl sm:text-2xl text-[#FFFDF7] leading-none mt-0.5">
              Berbagi Kartu Rahasia
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                sharesLeft > 0
                  ? 'bg-[#211A14] border-[#D4A351] text-[#FDE68A]'
                  : 'bg-[#181515] border-[#3C3C3C] text-[#94A3B8]'
              }`}
            >
              Kuota Ronde: {sharesLeft}/{MAX_SHARES_PER_ROUND}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 space-y-4">
          {senderBlockedReason && (
            <div className="rounded-lg border border-[#7E2422] bg-[#551414]/35 px-3 py-2 text-xs text-[#FCA5A5] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{senderBlockedReason}</span>
            </div>
          )}

          {/* Step 1: Recipient */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#D4A351] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>1. Pilih Lord Penerima</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {recipients.map(({ seatId, player, faction, eligible, reason }) => {
                const isSelected = targetSeatId === seatId;
                const isCoalition = cq.coalitionTargetSeatId === seatId;
                return (
                  <button
                    key={seatId}
                    type="button"
                    disabled={!eligible}
                    onClick={() => setTargetSeatId(seatId)}
                    className={`rounded-lg border p-2.5 text-left transition ${
                      !eligible
                        ? 'opacity-45 bg-[#161414] border-[#2C2C2C] cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#211A14] border-[#D4A351] ring-1 ring-[#D4A351] cursor-pointer'
                          : 'bg-[#181515] border-[#3C3C3C] hover:border-[#A6834B]/70 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#FFFDF7] truncate">
                        {player?.name ?? seatId}
                      </span>
                      <span className="text-[10px] font-mono text-[#D9D9D9]/75 shrink-0">
                        {player?.handCount ?? 0}/{maxReceiverHand} kartu
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-1">
                      <span className="text-[10px] text-[#D4A351]/85 truncate">
                        {faction?.authorName ?? 'Faksi'}
                      </span>
                      {isCoalition && (
                        <span className="px-1 rounded bg-[#7E2422] text-[9px] font-bold text-[#FFFDF7]">
                          KOALISI
                        </span>
                      )}
                    </div>
                    {reason && (
                      <div className="text-[10px] text-[#FCA5A5] mt-1">{reason}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Card from Hand */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#D4A351] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>2. Pilih Kartu dari Tangan Anda ({hand.length})</span>
            </div>

            {hand.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#3C3C3C] p-4 text-center text-xs text-[#94A3B8]">
                Tangan Anda kosong.
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {hand.map((inst) => {
                  const res = findCardInFactions(
                    state.factionsSnapshot,
                    inst.cardId,
                    me.factionId
                  );
                  if (!res) return null;
                  const isSelected = selectedCardUid === inst.uid;
                  return (
                    <button
                      key={inst.uid}
                      type="button"
                      onClick={() => setSelectedCardUid(inst.uid)}
                      className={`rounded-lg transition cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#D4A351] -translate-y-0.5 shadow-lg'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <CardView
                        card={res.card}
                        faction={res.faction}
                        fxEnabled={fxEnabled}
                        compact
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {selectedResolved && (
              <div className="rounded-lg border border-[#551414] bg-[#181515] px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-gothic text-base text-[#FFFDF7]">
                    {selectedResolved.card.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#7E2422] font-mono text-[10px] font-bold">
                    {selectedResolved.card.power}
                  </span>
                  <span
                    className="text-[11px] font-semibold"
                    style={{
                      color: ELEMENT_META[selectedResolved.card.element]?.color,
                    }}
                  >
                    {ELEMENT_META[selectedResolved.card.element]?.label}
                  </span>
                </div>
                <p className="text-[11px] text-[#D9D9D9]/85">
                  {selectedResolved.card.description}
                </p>
              </div>
            )}
          </div>

          {/* Share History */}
          {shareHistory.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#3C3C3C]/70">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#D9D9D9]/70">
                Riwayat Berbagi Kartu
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto slim-scroll">
                {shareHistory.map((entry) => {
                  const fromName = state.players[entry.fromSeatId]?.name ?? entry.fromSeatId;
                  const toName = state.players[entry.toSeatId]?.name ?? entry.toSeatId;
                  const resolved = entry.cardId
                    ? findCardInFactions(state.factionsSnapshot, entry.cardId)
                    : null;
                  return (
                    <div
                      key={entry.id}
                      className="rounded border border-[#3C3C3C]/80 bg-[#181515] px-2.5 py-1 text-[11px] flex items-center justify-between gap-2"
                    >
                      <span className="text-[#D9D9D9]">
                        <strong className="text-[#FFFDF7]">{fromName}</strong> →{' '}
                        <strong className="text-[#FFFDF7]">{toName}</strong>:{' '}
                        <span className="text-[#FDE68A]">
                          {resolved ? resolved.card.name : '1 kartu rahasia'}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono text-[#94A3B8] shrink-0">
                        R{entry.round}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-t border-[#551414] bg-[#181515]">
          <span className="text-[11px] text-[#D9D9D9]/75">
            Hanya pengirim & penerima yang melihat isi kartu. Bebas dipakai tanpa memakan giliran.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#3C3C3C] bg-[#141313] px-3 py-1.5 text-xs text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => {
                if (!canConfirm) return;
                onShareCard(targetSeatId, selectedCardUid);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] disabled:bg-[#3C3C3C] disabled:text-[#94A3B8] px-4 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {selectedResolved && selectedRecipient
                  ? `Kirim ${selectedResolved.card.name} ke ${selectedRecipient.player?.name ?? ''}`
                  : 'Kirim Kartu'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
