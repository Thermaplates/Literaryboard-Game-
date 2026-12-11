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
      <div className="shrink-0 grimoire-frame rounded-[2px] px-2.5 py-1.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C9A66B] shrink-0">
          <Sparkles className="w-3 h-3 text-[#C9A66B]" strokeWidth={1.6} />
          Relic Ronde Ini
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
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#C9A66B]/35 bg-[#191614] hover:border-[#C9A66B] hover:bg-[#241E1A] px-2 py-1 text-[10px] font-medium text-[#EFE6D5] transition cursor-pointer"
              >
                <span
                  className="w-1.5 h-1.5 rotate-45 shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.name}</span>
                <span className="text-[9px] text-[#C9A66B]/85">[{meta.badge}]</span>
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
      className="antique-tag px-2 py-0.5 text-[10px] font-medium"
      title={`Relic Aktif: ${activeMeta.name} — ${activeMeta.description}`}
    >
      <span
        className="w-1.5 h-1.5 rotate-45 shrink-0"
        style={{ backgroundColor: activeMeta.color }}
      />
      <span className="tracking-normal normal-case text-[#EFE6D5]">
        {activeMeta.name}
      </span>
      <span className="text-[9px] text-[#C9A66B]/85">{activeMeta.badge}</span>
    </div>
  );
}
