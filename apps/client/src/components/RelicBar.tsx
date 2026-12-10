import { Sparkles } from 'lucide-react';
import { RELIC_CATALOG, type RelicId } from '@aetherboard/shared';

interface RelicBarProps {
  activeRelic?: RelicId | null;
  relicChoices?: RelicId[];
  onPickRelic?: (relicId: RelicId) => void;
}

export function RelicBar({
  activeRelic,
  relicChoices,
  onPickRelic,
}: RelicBarProps) {
  const hasChoices = Boolean(relicChoices && relicChoices.length > 0 && onPickRelic);
  const activeMeta = activeRelic ? RELIC_CATALOG[activeRelic] : null;

  if (!hasChoices && !activeMeta) return null;

  if (hasChoices && relicChoices && onPickRelic) {
    return (
      <div className="shrink-0 rounded-lg border border-[#D4A351]/70 bg-[#1B1512]/95 px-2.5 py-1.5 flex flex-wrap items-center gap-2 shadow-lg">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#FDE68A] shrink-0">
          <Sparkles className="w-3 h-3 text-[#D4A351]" />
          Pilih Relic Ronde Ini:
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {relicChoices.map((id) => {
            const meta = RELIC_CATALOG[id];
            if (!meta) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onPickRelic(id)}
                title={meta.description}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#A6834B]/70 bg-[#251C16] hover:border-[#FDE68A] hover:bg-[#33261C] px-2 py-1 text-[10px] font-semibold text-[#FFFDF7] transition cursor-pointer"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.name}</span>
                <span className="text-[9px] text-[#FDE68A]/80">({meta.badge})</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (!activeMeta) return null;

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-full border border-[#A6834B]/60 bg-[#191512]/90 px-2.5 py-0.5 text-[10px] font-semibold text-[#FDE68A]"
      title={`Relic Aktif: ${activeMeta.name} — ${activeMeta.description}`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: activeMeta.color }}
      />
      <span>Relic: {activeMeta.name}</span>
      <span className="text-[#D9D9D9]/70">({activeMeta.badge})</span>
    </div>
  );
}
