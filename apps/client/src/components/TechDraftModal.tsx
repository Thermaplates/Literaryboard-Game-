import { useEffect, useState } from 'react';
import { Clock, Cpu, Sparkles, CheckCircle2 } from 'lucide-react';
import type { ClientGameState, TechCardId } from '@aetherboard/shared';
import { CrimsonStar } from './GothicOrnaments';

interface TechDraftModalProps {
  state: ClientGameState;
  onPickTech: (techId: TechCardId) => void;
}

export function TechDraftModal({ state, onPickTech }: TechDraftModalProps) {
  const cq = state.conquest;
  const [secondsLeft, setSecondsLeft] = useState(15);

  useEffect(() => {
    if (!state.phaseDeadline) return;
    const tick = () => {
      setSecondsLeft(
        Math.max(0, Math.ceil((state.phaseDeadline! - Date.now()) / 1000))
      );
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [state.phaseDeadline]);

  if (!cq) return null;

  const isEliminated = cq.eliminatedSeats.includes(state.viewerSeatId);
  const offers = cq.techOffers[state.viewerSeatId] ?? [];
  const pickedId = cq.techPicked[state.viewerSeatId];

  return (
    <div className="fixed inset-0 z-50 bg-[#0D0B0C]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94dvh] bg-[#141313] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]">
        {/* Sticky Header */}
        <div className="shrink-0 px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313] flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-quill italic uppercase tracking-widest text-[#D4A351]">
              <CrimsonStar className="w-2.5 h-2.5" />
              <span>Persiapan Ronde {state.round}/{state.config.maxRounds ?? cq.settings.defaultMaxRounds}</span>
            </div>
            <h2 className="font-gothic text-xl sm:text-3xl text-[#FFFDF7] leading-none mt-0.5">
              Dekrit Teknologi &amp; Rampasan Faksi
            </h2>
            <p className="text-[11px] sm:text-xs text-[#D9D9D9]/80 mt-0.5 short-ls-hide">
              Pilih 1 teknologi atau rampasan kartu lintas-faksi sebelum Dewan Wilayah dibuka.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {cq.settings.techTreeEnabled !== false && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#241B12] border border-[#D4A351]/70 text-[#FDE68A] text-[11px] font-mono font-bold">
                TP: {cq.techPoints?.[state.viewerSeatId] ?? 0} • Ev:{' '}
                {cq.eventTechStats?.[state.viewerSeatId]?.length ?? 0}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#2B1212] border border-[#7E2422] text-[#FFFDF7] text-xs font-mono font-bold">
              <Clock className="w-3.5 h-3.5 text-[#FCA5A5]" />
              {state.phaseDeadline ? `${secondsLeft}s` : 'Waktu Bebas'}
            </span>
          </div>
        </div>

        {/* Scrollable Middle Offers */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-5">
          {isEliminated ? (
            <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-6 text-center text-sm text-[#D9D9D9]/80">
              Wilayah Anda sudah habis. Anda menyaksikan pilihan teknologi para Lord yang masih bertahan...
            </div>
          ) : (
            <div className="grid grid-cols-1 landscape:grid-cols-3 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {offers.map((tech) => {
                const isChosen = pickedId === tech.id;
                const disabled = Boolean(pickedId);
                return (
                  <button
                    key={tech.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onPickTech(tech.id)}
                    className={`text-left rounded-xl border-2 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 transition ${
                      isChosen
                        ? 'bg-[#211A14] border-[#D4A351] ring-2 ring-[#D4A351]/60 shadow-xl'
                        : disabled
                          ? 'bg-[#171515] border-[#3C3C3C] opacity-55 cursor-default'
                          : 'bg-[#181515] border-[#551414] hover:border-[#D4A351] hover:-translate-y-1 cursor-pointer shadow-lg'
                    }`}
                  >
                    <div className="space-y-1.5 sm:space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7E2422] text-[#FFFDF7]">
                          <Cpu className="w-3 h-3" />
                          {tech.badge}
                        </span>
                        {isChosen && (
                          <CheckCircle2 className="w-4 h-4 text-[#86EFAC]" />
                        )}
                      </div>
                      <h3 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-tight">
                        {tech.name}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-[#D9D9D9]/85 leading-relaxed">
                        {tech.description}
                      </p>
                    </div>

                    <div
                      className={`text-center py-1.5 rounded-lg text-xs font-semibold ${
                        isChosen
                          ? 'bg-[#143320] border border-[#4ADE80]/60 text-[#86EFAC]'
                          : 'bg-[#141313] border border-[#3C3C3C] text-[#D4A351]'
                      }`}
                    >
                      {isChosen ? 'Terpilih ✓' : 'Pilih Teknologi'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Status Footer */}
        <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 py-2 sm:py-2.5 short-ls-compact-py border-t border-[#551414] bg-[#161314]">
          <span className="inline-flex items-center gap-1 text-[11px] text-[#D9D9D9]/75">
            <Sparkles className="w-3.5 h-3.5 text-[#D4A351]" />
            Status Lord:
          </span>
          {state.turnOrder.map((sId) => {
            const p = state.players[sId];
            if (!p || cq.eliminatedSeats.includes(sId)) return null;
            const done = Boolean(cq.techPicked[sId]);
            return (
              <span
                key={sId}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                  done
                    ? 'bg-[#4B6352] text-[#FFFDF7]'
                    : 'bg-[#3C3C3C] text-[#D9D9D9]'
                }`}
              >
                {p.name} {done ? '✓' : '...'}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
