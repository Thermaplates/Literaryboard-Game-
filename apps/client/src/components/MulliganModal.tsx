import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Sparkles } from 'lucide-react';
import {
  findCardInFactions,
  type CardInstance,
  type FactionDefinition,
} from '@aetherboard/shared';
import { CardBackView } from './CardBackView';
import { CardView } from './CardView';
import { CrimsonStar, ThornyMedallion } from './GothicOrnaments';

interface MulliganModalProps {
  hand: CardInstance[];
  factionId: string;
  factionsSnapshot: Record<string, FactionDefinition>;
  swapsLeft: number;
  maxSwaps?: number;
  allOfOne?: boolean;
  firstTurnBonus?: boolean;
  done: boolean;
  deadline: number | null;
  opponentDone: boolean;
  fxEnabled?: boolean;
  onSwap: (cardUid: string) => void;
  onConfirm: () => void;
}

export function MulliganModal({
  hand,
  factionId,
  factionsSnapshot,
  swapsLeft,
  maxSwaps = 2,
  allOfOne = false,
  firstTurnBonus = false,
  done,
  deadline,
  opponentDone,
  fxEnabled = true,
  onSwap,
  onConfirm,
}: MulliganModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [revealedCount, setRevealedCount] = useState(() =>
    fxEnabled ? 0 : hand.length
  );
  const [freshSwapUids, setFreshSwapUids] = useState<Set<string>>(
    () => new Set()
  );
  const prevUidsRef = useRef<string[]>(hand.map((c) => c.uid));

  const myFaction = factionsSnapshot[factionId];

  useEffect(() => {
    const update = () => {
      if (!deadline) {
        setSecondsLeft(0);
        return;
      }
      setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [deadline]);

  // Sequential 1-by-1 3D card flip reveal on deck preparation entry
  useEffect(() => {
    if (!fxEnabled) {
      setRevealedCount(hand.length);
      return;
    }
    if (revealedCount >= hand.length) return;
    const t = setTimeout(() => {
      setRevealedCount((c) => Math.min(hand.length, c + 1));
    }, hand.length > 8 ? 120 : 230);
    return () => clearTimeout(t);
  }, [fxEnabled, revealedCount, hand.length]);

  // Detect newly swapped card UIDs to play a fresh 3D flip on that slot
  useEffect(() => {
    const prevSet = new Set(prevUidsRef.current);
    const added = hand.map((c) => c.uid).filter((uid) => !prevSet.has(uid));
    prevUidsRef.current = hand.map((c) => c.uid);
    if (added.length > 0 && fxEnabled) {
      setFreshSwapUids((prev) => {
        const next = new Set(prev);
        for (const u of added) next.add(u);
        return next;
      });
    }
  }, [hand, fxEnabled]);

  const allRevealed = revealedCount >= hand.length;

  return (
    <div className="fixed inset-0 z-50 bg-[#0D0B0C]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94dvh] bg-[#141313] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Sticky Top Mulligan HUD */}
        <div className="shrink-0 px-3 sm:px-4 py-1.5 sm:py-2.5 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313] flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-quill italic tracking-widest uppercase text-[#D4A351]">
              <CrimsonStar className="w-2 h-2" />
              <span>Persiapan Ronde 1</span>
              {allOfOne && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#D4A351] text-[#141313] font-sans not-italic font-bold text-[9px]">
                  ✦ ALL OF ONE ({hand.length})
                </span>
              )}
              {firstTurnBonus && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#1C2A23] border border-[#6EE7B7]/60 text-[#6EE7B7] font-sans not-italic font-bold text-[9px]">
                  +1 Giliran Pertama
                </span>
              )}
            </div>
            <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-none mt-0.5">
              Fase Mulligan
            </h2>
            <p className="text-[10px] sm:text-xs text-[#D9D9D9]/80 mt-0.5 short-ls-hide">
              Ketuk kartu untuk menukarnya dengan kartu lain dari deck (maksimal {maxSwaps}x).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!allRevealed && (
              <button
                type="button"
                onClick={() => setRevealedCount(hand.length)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1F1B1B] hover:bg-[#2B2222] border border-[#A6834B]/70 text-[10px] text-[#D4A351] cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Buka Semua
              </button>
            )}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] sm:text-xs text-[#D9D9D9]">Tukar</span>
              <ThornyMedallion size="sm">{swapsLeft}/{maxSwaps}</ThornyMedallion>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2B1212] border border-[#7E2422] text-[#FFFDF7] text-[11px] font-mono font-bold">
              <Clock className="w-3 h-3 text-[#FCA5A5]" />
              {secondsLeft}s
            </span>
          </div>
        </div>

        {/* Scrollable Compact Card Stage (Low-FX) */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-2.5 sm:p-3.5">
          <div
            className={`relative grid gap-2 sm:gap-2.5 ${
              hand.length > 8
                ? 'grid-cols-3 landscape:grid-cols-6 sm:grid-cols-4 md:grid-cols-6'
                : 'grid-cols-3 landscape:grid-cols-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'
            }`}
          >
            {hand.map((inst, idx) => {
              const resolved = findCardInFactions(
                factionsSnapshot,
                inst.cardId,
                factionId
              );
              if (!resolved) return null;
              const isRevealed = !fxEnabled || idx < revealedCount || freshSwapUids.has(inst.uid);
              const canSwap = !done && swapsLeft > 0 && isRevealed;

              return (
                <button
                  key={inst.uid}
                  type="button"
                  disabled={!canSwap}
                  onClick={() => onSwap(inst.uid)}
                  className={`group text-left rounded-xl p-1.5 border transition flex flex-col gap-1 bg-[#1B1818] ${
                    canSwap
                      ? 'border-[#551414] hover:border-[#D4A351] cursor-pointer shadow'
                      : 'border-[#3C3C3C] opacity-75 cursor-default'
                  }`}
                >
                  <div className="relative w-full max-w-[92px] sm:max-w-[112px] mx-auto aspect-[3/4]">
                    {!isRevealed ? (
                      <CardBackView faction={myFaction} compact />
                    ) : (
                      <CardView
                        card={resolved.card}
                        faction={resolved.faction}
                        enableHologram={false}
                        fxEnabled={false}
                        compact
                      />
                    )}
                  </div>

                  <p className="text-[9px] sm:text-[10px] text-[#D9D9D9]/80 line-clamp-1 leading-tight px-0.5">
                    {isRevealed ? resolved.card.name : 'Menyingkap...'}
                  </p>
                  {canSwap && (
                    <div className="mt-auto inline-flex items-center justify-center gap-1 text-[9px] font-semibold text-[#FDE68A] bg-[#551414]/85 border border-[#7E2422] rounded py-0.5">
                      <RefreshCw className="w-2.5 h-2.5" />
                      Tukar
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky Bottom Command Bar */}
        <div className="shrink-0 px-3 sm:px-4 py-1.5 sm:py-2.5 short-ls-compact-py border-t border-[#551414] bg-[#161314] flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] sm:text-xs text-[#D9D9D9]/80">
            {done
              ? opponentDone
                ? 'Kedua pemain selesai. Memulai ronde...'
                : 'Tangan dikonfirmasi. Menunggu lawan...'
              : 'Klik Konfirmasi Tangan jika dek awal sudah sesuai.'}
          </p>
          <button
            type="button"
            disabled={done}
            onClick={onConfirm}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7E2422] to-[#92400E] hover:brightness-110 border border-[#D4A351] disabled:bg-none disabled:bg-[#2A2626] disabled:border-[#3C3C3C] disabled:text-[#D9D9D9]/55 text-[#FFFDF7] font-bold px-4 py-1.5 sm:py-2 text-xs sm:text-sm transition cursor-pointer shadow-lg"
          >
            <CheckCircle2 className="w-4 h-4" />
            {done ? 'Menunggu Lawan...' : 'Konfirmasi Tangan'}
          </button>
        </div>
      </div>
    </div>
  );
}
