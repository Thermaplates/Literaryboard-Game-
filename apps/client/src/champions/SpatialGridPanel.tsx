import React, { useEffect, useMemo, useState } from 'react';
import {
  Biohazard,
  EyeOff,
  Feather,
  Flame,
  Heart,
  Megaphone,
  RotateCw,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import {
  getConsumableGridSize,
  getEquipmentGridSize,
  getRuneGridSize,
  getRuneTier,
  packSpatialGrid,
  resolveEquipmentItem,
  resolveExpeditionItemMeta,
  resolveRuneMeta,
  type ChampionItemId,
  type ChampionRuneId,
} from '@aetherboard/shared';
import { EquipmentIcon } from './EquipmentIcon';

export type SpatialBagItem =
  | {
      key: string;
      kind: 'gear';
      equipmentId: string;
      bagIndex?: number;
      claimed?: boolean;
    }
  | {
      key: string;
      kind: 'item';
      itemId: ChampionItemId;
      quantity?: number;
      claimed?: boolean;
    }
  | {
      key: string;
      kind: 'rune';
      runeId: ChampionRuneId;
      runeIndex?: number;
      claimed?: boolean;
    };

interface SpatialGridPanelProps {
  items: SpatialBagItem[];
  cols?: number;
  minRows?: number;
  selectedKey?: string | null;
  onSelect: (item: SpatialBagItem) => void;
  emptyLabel?: string;
}

function renderConsumableIcon(itemId: ChampionItemId, className: string) {
  switch (itemId) {
    case 'potion_crimson':
      return <Heart className={className} />;
    case 'elixir_mana':
      return <Zap className={className} />;
    case 'scroll_haste':
      return <Wind className={className} />;
    case 'talisman_aegis':
      return <Shield className={className} />;
    case 'vial_venom':
      return <Biohazard className={className} />;
    case 'orb_cleanse':
      return <Sparkles className={className} />;
    case 'bomb_inferno':
      return <Flame className={className} />;
    case 'draught_fury':
      return <Swords className={className} />;
    case 'scroll_frostnova':
      return <Snowflake className={className} />;
    case 'elixir_regen':
      return <Heart className={className} />;
    case 'smoke_veil':
      return <EyeOff className={className} />;
    case 'horn_rally':
      return <Megaphone className={className} />;
    case 'phoenix_feather':
      return <Feather className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export const SpatialGridPanel: React.FC<SpatialGridPanelProps> = ({
  items,
  cols = 8,
  minRows = 6,
  selectedKey = null,
  onSelect,
  emptyLabel,
}) => {
  const [rotatedKeys, setRotatedKeys] = useState<Record<string, boolean>>({});

  const toggleRotateSelected = () => {
    if (!selectedKey) return;
    setRotatedKeys((prev) => ({ ...prev, [selectedKey]: !prev[selectedKey] }));
  };

  // Keyboard shortcut 'R' rotates currently selected spatial item (Resident Evil 4 / Tarkov style)
  useEffect(() => {
    if (!selectedKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        setRotatedKeys((prev) => ({ ...prev, [selectedKey]: !prev[selectedKey] }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedKey]);

  const packed = useMemo(() => {
    const entries = items.map((item) => {
      let size =
        item.kind === 'gear'
          ? getEquipmentGridSize(resolveEquipmentItem(item.equipmentId))
          : item.kind === 'item'
            ? getConsumableGridSize(item.itemId)
            : getRuneGridSize();
      if (rotatedKeys[item.key] && size.w !== size.h) {
        size = { w: size.h, h: size.w };
      }
      return { item, size };
    });
    return packSpatialGrid<SpatialBagItem>(entries, cols, minRows);
  }, [items, cols, minRows, rotatedKeys]);

  const selectedPlacement = selectedKey
    ? packed.placements.find((p) => p.item.key === selectedKey)
    : null;
  const canRotateSelected = Boolean(
    selectedPlacement && selectedPlacement.w !== selectedPlacement.h
  );

  const totalBgCells = cols * packed.rows;

  return (
    <div className="relative w-full space-y-1.5">
      {canRotateSelected && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={toggleRotateSelected}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#C9A66B]/70 bg-[#211915] hover:border-[#F4D98B] font-condensed font-bold text-[10px] uppercase tracking-wider text-[#F4D98B] cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
            Putar 90° (R)
          </button>
        </div>
      )}
      <div className="relative w-full">
      {/* Underlying empty grid cells */}
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${packed.rows}, minmax(34px, 1fr))`,
        }}
      >
        {Array.from({ length: totalBgCells }, (_, idx) => (
          <div
            key={`bg-${idx}`}
            className="aspect-square rounded-[2px] border border-[#352C24]/75 bg-[#0F0C0B]/85"
          />
        ))}
      </div>

      {/* Multi-cell item overlay matching exact grid coordinates */}
      <div
        className="pointer-events-none absolute inset-0 grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${packed.rows}, minmax(34px, 1fr))`,
        }}
      >
        {packed.placements.map(({ item, x, y, w, h }) => {
          const isSelected = selectedKey === item.key;
          const gridStyle: React.CSSProperties = {
            gridColumn: `${x + 1} / span ${w}`,
            gridRow: `${y + 1} / span ${h}`,
          };

          if (item.kind === 'gear') {
            const meta = resolveEquipmentItem(item.equipmentId);
            const isTall = h >= 3 && w === 1;
            const isSquareLarge = w >= 2 && h >= 2;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect(item)}
                title={`${meta.name} (${w}×${h})`}
                style={{
                  ...gridStyle,
                  borderColor: isSelected ? '#FFFDF7' : `${meta.color}CC`,
                }}
                className={`pointer-events-auto relative rounded-[2px] border bg-gradient-to-b from-[#211915] to-[#120E0D] flex flex-col items-center justify-center p-1 overflow-hidden cursor-pointer transition ${
                  item.claimed ? 'opacity-40 grayscale' : ''
                } ${
                  isSelected
                    ? 'border-2 shadow-[0_0_12px_rgba(244,217,139,0.55)] z-10'
                    : 'hover:brightness-125'
                }`}
              >
                <EquipmentIcon
                  item={meta}
                  className={
                    isSquareLarge
                      ? 'w-10 h-10 sm:w-12 sm:h-12'
                      : isTall
                        ? 'w-8 h-8 sm:w-9 sm:h-9'
                        : 'w-6 h-6 sm:w-7 sm:h-7'
                  }
                />
                {(isSquareLarge || isTall) && (
                  <span
                    className="mt-1 font-condensed font-bold text-[8.5px] sm:text-[9.5px] uppercase leading-tight text-center line-clamp-2 px-0.5"
                    style={{ color: meta.color }}
                  >
                    {meta.name}
                  </span>
                )}
                <span className="absolute top-0.5 left-0.5 px-1 rounded-[1px] bg-black/75 font-mono text-[7.5px] text-[#C9A66B]">
                  {w}×{h}
                </span>
                {item.claimed && (
                  <span className="absolute inset-x-0 bottom-0.5 text-center font-mono text-[8px] font-bold text-[#86EFAC] bg-black/80">
                    ✓
                  </span>
                )}
              </button>
            );
          }

          if (item.kind === 'item') {
            const meta = resolveExpeditionItemMeta(item.itemId);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect(item)}
                title={`${meta.name} (${w}×${h})`}
                style={{
                  ...gridStyle,
                  borderColor: isSelected ? '#FFFDF7' : `${meta.color}AA`,
                }}
                className={`pointer-events-auto relative rounded-[2px] border bg-gradient-to-b from-[#1A211C] to-[#101512] flex flex-col items-center justify-center p-1 overflow-hidden cursor-pointer transition ${
                  item.claimed ? 'opacity-40 grayscale' : ''
                } ${
                  isSelected
                    ? 'border-2 shadow-[0_0_12px_rgba(134,239,172,0.55)] z-10'
                    : 'hover:brightness-125'
                }`}
              >
                <span style={{ color: meta.color }}>
                  {renderConsumableIcon(item.itemId, h >= 2 ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-4 h-4 sm:w-5 sm:h-5')}
                </span>
                {h >= 2 && (
                  <span className="mt-0.5 font-condensed font-bold text-[8px] uppercase text-[#EFE6D5]/90 text-center line-clamp-1 px-0.5">
                    {meta.name.split(' ')[0]}
                  </span>
                )}
                <span className="absolute top-0.5 left-0.5 px-0.5 rounded-[1px] bg-black/75 font-mono text-[7px] text-[#86EFAC]">
                  {w}×{h}
                </span>
                {item.quantity && item.quantity > 1 && (
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded-[1px] bg-black/85 font-mono text-[8.5px] font-bold text-[#FFFDF7]">
                    x{item.quantity}
                  </span>
                )}
              </button>
            );
          }

          // Rune (1x1)
          const rm = resolveRuneMeta(item.runeId);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item)}
              title={`${rm.name} (1×1)`}
              style={{
                ...gridStyle,
                borderColor: isSelected ? '#FFFDF7' : `${rm.color}AA`,
              }}
              className={`pointer-events-auto relative rounded-[2px] border bg-[#1B1322] flex flex-col items-center justify-center cursor-pointer transition ${
                item.claimed ? 'opacity-40 grayscale' : ''
              } ${
                isSelected
                  ? 'border-2 shadow-[0_0_12px_rgba(216,180,254,0.6)] z-10'
                  : 'hover:brightness-125'
              }`}
            >
              <Sparkles className="w-4 h-4" style={{ color: rm.color }} />
              <span className="font-mono text-[7.5px] font-bold leading-none mt-0.5" style={{ color: rm.color }}>
                {rm.craftOnly ? `★T${getRuneTier(item.runeId)}` : `T${getRuneTier(item.runeId)}`}
              </span>
            </button>
          );
        })}
      </div>

      {items.length === 0 && emptyLabel && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="px-3 py-1 rounded-[2px] bg-[#0B0908]/85 border border-[#4A3E33] font-condensed text-xs uppercase tracking-wider text-[#A89E8E]">
            {emptyLabel}
          </span>
        </div>
      )}
      </div>
    </div>
  );
};
