import { Sparkles, X } from 'lucide-react';
import type { CardDefinition, FactionDefinition } from '@aetherboard/shared';
import { CardView } from './CardView';

export interface CardPickerCandidate {
  key: string;
  cardUid?: string;
  cardId: string;
  sourceSeatId?: string;
  sourceLabel: string;
  def: CardDefinition;
  faction?: FactionDefinition;
}

interface CardPickerModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  candidates: CardPickerCandidate[];
  fxEnabled?: boolean;
  onSelect: (candidate: CardPickerCandidate) => void;
  onCancel: () => void;
}

/**
 * Reusable interactive card picker modal for deck summoning, faction summoning,
 * and manual graveyard revival (own or opponent's).
 */
export function CardPickerModal({
  open,
  title,
  subtitle,
  candidates,
  fxEnabled = true,
  onSelect,
  onCancel,
}: CardPickerModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0D0B0C]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] bg-[#141313] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D4A351] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-gothic text-lg sm:text-xl leading-none truncate">
                {title}
              </h3>
              <p className="text-[11px] text-[#D9D9D9]/80 mt-0.5 truncate short-ls-hide">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1F1A1A] hover:bg-[#551414] border border-[#3C3C3C] text-xs text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Batal
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4">
          <div className="grid grid-cols-2 landscape:grid-cols-4 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3">
            {candidates.map((cand) => (
              <button
                key={cand.key}
                type="button"
                onClick={() => onSelect(cand)}
                className="group text-left rounded-lg border border-[#3C3C3C] hover:border-[#D4A351] bg-[#181515] hover:bg-[#231B16] p-2 space-y-1.5 transition cursor-pointer flex flex-col"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2B2218] border border-[#A6834B]/70 text-[#FDE68A] truncate">
                    {cand.sourceLabel}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#7AA384] shrink-0">
                    {cand.def.power}P
                  </span>
                </div>

                <div className="w-full max-w-[118px] mx-auto group-hover:-translate-y-0.5 transition">
                  <CardView
                    card={cand.def}
                    faction={cand.faction}
                    fxEnabled={fxEnabled}
                    interactive={false}
                    compact
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="font-gothic text-sm text-[#FFFDF7] leading-tight truncate">
                    {cand.def.name}
                  </div>
                  <p className="text-[10px] text-[#D9D9D9]/75 line-clamp-2 leading-snug">
                    {cand.def.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
