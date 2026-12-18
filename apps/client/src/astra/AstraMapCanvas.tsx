import { useRef, useState, type MouseEvent } from 'react';
import { EyeOff, Grid3X3, MapPin, Move, Shield, X, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  AstraMap,
  AstraMapPing,
  AstraStatusEffectDef,
  AstraToken,
} from '@aetherboard/shared';
import { CrimsonStar } from '../components/GothicOrnaments';

export interface AstraHudPrefs {
  showGrid: boolean;
  showTokenNames: boolean;
  showHpBars: boolean;
  compactHud: boolean;
  showRightDock: boolean;
  diceSfx: boolean;
}

interface AstraMapCanvasProps {
  map: AstraMap;
  viewerId: string;
  isGm: boolean;
  combatActive: boolean;
  activeTokenId?: string | null;
  selectedTokenId: string | null;
  fogBrushActive: boolean;
  pingMode: boolean;
  pings: AstraMapPing[];
  hudPrefs: AstraHudPrefs;
  statusDefs: AstraStatusEffectDef[];
  onSelectToken: (tokenId: string | null) => void;
  onMoveToken: (tokenId: string, x: number, y: number) => void;
  onToggleFogCell: (cellKey: string) => void;
  onPingMap: (x: number, y: number) => void;
}

export function AstraMapCanvas({
  map,
  viewerId,
  isGm,
  combatActive,
  activeTokenId,
  selectedTokenId,
  fogBrushActive,
  pingMode,
  pings,
  hudPrefs,
  statusDefs,
  onSelectToken,
  onMoveToken,
  onToggleFogCell,
  onPingMap,
}: AstraMapCanvasProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);

  const selectedToken = map.tokens.find((t) => t.id === selectedTokenId) ?? null;
  const fogSet = new Set(map.fogCells);

  const canMoveToken = (tok: AstraToken) => isGm || tok.ownerId === viewerId;

  const handleBoardClick = (e: MouseEvent<HTMLDivElement>) => {
    const el = boardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;

    if (pingMode || e.altKey) {
      onPingMap(Number((relX * 100).toFixed(2)), Number((relY * 100).toFixed(2)));
      return;
    }

    const gx = Math.max(0, Math.min(map.gridCols - 1, Math.floor(relX * map.gridCols)));
    const gy = Math.max(0, Math.min(map.gridRows - 1, Math.floor(relY * map.gridRows)));

    if (fogBrushActive && isGm) {
      onToggleFogCell(`${gx},${gy}`);
      return;
    }

    if (!selectedToken || !canMoveToken(selectedToken)) return;

    if (map.movementMode === 'grid') {
      onMoveToken(selectedToken.id, gx, gy);
    } else {
      onMoveToken(selectedToken.id, relX * 100, relY * 100);
    }
  };

  return (
    <div className="relative flex-1 bg-obsidian-grain overflow-hidden flex flex-col">
      {/* War-Table Map HUD */}
      <div className="px-3.5 py-2 border-b border-[#A6834B]/25 bg-[#141313]/95 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2.5">
          <CrimsonStar className="w-2.5 h-2.5" />
          <span className="font-display uppercase tracking-[0.16em] text-[#FFFDF7]">
            {map.name}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#A6834B]/30 bg-[#181514] text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
            {map.movementMode === 'grid' ? (
              <>
                <Grid3X3 className="w-3 h-3" />
                Grid {map.gridType === 'hex' ? 'Hex' : 'Square'} ({map.gridCols}×{map.gridRows})
              </>
            ) : (
              <>
                <Move className="w-3 h-3" />
                Gerak Bebas
              </>
            )}
          </span>
          {fogBrushActive && isGm && (
            <span className="px-2 py-0.5 rounded-sm bg-[#7E2422]/45 border border-[#C9A66B]/60 text-[#FFFDF7] text-[10px] font-display uppercase tracking-wider">
              Kuas Fog Aktif
            </span>
          )}
          {pingMode && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#C9A66B]/20 border border-[#C9A66B] text-[#FFFDF7] text-[10px] font-display uppercase tracking-wider">
              <MapPin className="w-3 h-3 text-[#C9A66B]" />
              Mode Ping Peta (Atau Alt+Klik)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {selectedToken && (
            <span className="font-quill italic text-xs text-[#C9A66B] mr-2 hidden sm:inline">
              Target/Aktif: <strong className="text-[#FFFDF7]">{selectedToken.name}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="p-1 rounded-sm border border-[#A6834B]/30 bg-[#181514] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer"
            title="Perkecil Peta"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono w-10 text-center text-[#C9A66B]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            className="p-1 rounded-sm border border-[#A6834B]/30 bg-[#181514] hover:border-[#C9A66B] text-[#EFE6D5] cursor-pointer"
            title="Perbesar Peta"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Floating Target / Unit Inspector Frame */}
      {selectedToken && (
        <div className="pointer-events-auto absolute top-11 left-3 z-30 w-64 rounded-sm border border-[#A6834B]/60 bg-[#141313]/94 backdrop-blur-md p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)]">
          <div className="flex items-start gap-2.5">
            <div
              style={{ borderColor: selectedToken.color }}
              className="w-12 h-12 rounded-sm border-2 bg-[#1A1715] overflow-hidden shrink-0 flex items-center justify-center"
            >
              {selectedToken.portraitUrl ? (
                <img
                  src={selectedToken.portraitUrl}
                  alt={selectedToken.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-gothic text-lg text-[#FFFDF7]">
                  {selectedToken.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1">
                <div className="font-gothic text-sm text-[#FFFDF7] truncate leading-tight">
                  {selectedToken.name}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectToken(null)}
                  className="text-[#EFE6D5]/60 hover:text-[#FFFDF7] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="font-quill italic text-[11px] text-[#C9A66B] truncate">
                {selectedToken.species || selectedToken.kind}
                {selectedToken.title ? ` • ${selectedToken.title}` : ''}
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[10px] font-display">
                <span className="text-[#FFFDF7]">
                  HP {selectedToken.hp}/{selectedToken.maxHp}
                </span>
                <span className="text-[#C9A66B]">AC {selectedToken.armorRating}</span>
                <span className="text-[#EFE6D5]/70">SPD {selectedToken.movementSpeed}</span>
              </div>
              <div className="mt-1 w-full h-1.5 rounded-sm bg-black border border-[#A6834B]/30 overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, (selectedToken.hp / Math.max(1, selectedToken.maxHp)) * 100))}%`,
                  }}
                  className="h-full bg-[#7E2422]"
                />
              </div>
            </div>
          </div>

          {selectedToken.conditions.length > 0 && (
            <div className="mt-2 pt-1.5 border-t border-[#A6834B]/20 flex flex-wrap gap-1">
              {selectedToken.conditions.map((cond, idx) => {
                const def = statusDefs.find((s) => s.id === cond.id);
                return (
                  <span
                    key={`${cond.id}_${idx}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#7E2422] bg-[#551414]/60 text-[9px] font-display uppercase text-[#FFFDF7]"
                  >
                    {def?.artUrl && (
                      <img src={def.artUrl} alt={def.name} className="w-3 h-3 rounded-sm object-cover" />
                    )}
                    {def?.name ?? cond.id} ({cond.remainingRounds}r)
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tabletop Canvas */}
      <div className="flex-1 overflow-auto p-3 sm:p-4 flex items-center justify-center tabletop-surface">
        <div
          ref={boardRef}
          onClick={handleBoardClick}
          style={{
            width: `${Math.round(920 * zoom)}px`,
            aspectRatio: `${map.gridCols} / ${map.gridRows}`,
          }}
          className="relative shrink-0 rounded-sm border-2 border-[#A6834B]/50 bg-[#141313] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.85)] select-none cursor-crosshair"
        >
          {map.imageUrl ? (
            <img
              src={map.imageUrl}
              alt={map.name}
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(166,131,75,0.12),rgba(20,19,19,0.96))] pointer-events-none" />
          )}

          {/* Subtle Cartographic Vignette */}
          <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_48px_rgba(12,10,10,0.65)]" />

          {/* Grid & Fog Overlay */}
          <div
            style={{
              gridTemplateColumns: `repeat(${map.gridCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${map.gridRows}, minmax(0, 1fr))`,
            }}
            className="absolute inset-0 grid"
          >
            {Array.from({ length: map.gridRows * map.gridCols }).map((_, idx) => {
              const gx = idx % map.gridCols;
              const gy = Math.floor(idx / map.gridCols);
              const cellKey = `${gx},${gy}`;
              const fogged = fogSet.has(cellKey);

              let inMoveRange = false;
              if (
                combatActive &&
                map.movementMode === 'grid' &&
                selectedToken &&
                canMoveToken(selectedToken)
              ) {
                const dist = Math.max(
                  Math.abs(gx - selectedToken.x),
                  Math.abs(gy - selectedToken.y)
                );
                inMoveRange = dist > 0 && dist <= selectedToken.movementSpeed;
              }

              return (
                <div
                  key={cellKey}
                  className={`relative ${
                    hudPrefs.showGrid && map.movementMode === 'grid'
                      ? map.gridType === 'hex'
                        ? 'border border-[#FFFDF7]/10 rounded-full'
                        : 'border border-[#FFFDF7]/10'
                      : ''
                  } ${inMoveRange ? 'bg-[#C9A66B]/18' : ''} ${
                    fogged
                      ? isGm
                        ? 'bg-[#0C0B0B]/60 backdrop-blur-[1px]'
                        : 'bg-[#0A0909]/96'
                      : ''
                  }`}
                />
              );
            })}
          </div>

          {/* Map Ping Ripples */}
          {pings.map((p) => (
            <div
              key={p.id}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-40 flex flex-col items-center"
            >
              <span className="w-10 h-10 rounded-full border-2 border-[#C9A66B] bg-[#7E2422]/30 animate-ping" />
              <span className="mt-1 px-1.5 py-0.5 rounded-sm bg-[#141313]/90 border border-[#C9A66B]/60 text-[9px] font-display uppercase tracking-wider text-[#FFFDF7] whitespace-nowrap">
                {p.actorName}
              </span>
            </div>
          ))}

          {/* Tokens Layer (with Portrait/Monster Artwork) */}
          {map.tokens.map((tok) => {
            const leftPct =
              map.movementMode === 'grid'
                ? ((tok.x + 0.5) / map.gridCols) * 100
                : tok.x;
            const topPct =
              map.movementMode === 'grid'
                ? ((tok.y + 0.5) / map.gridRows) * 100
                : tok.y;
            const isSelected = tok.id === selectedTokenId;
            const isActiveTurn = tok.id === activeTokenId;
            const hpPct = Math.max(0, Math.min(100, (tok.hp / Math.max(1, tok.maxHp)) * 100));

            return (
              <button
                key={tok.id}
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectToken(isSelected ? null : tok.id);
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer transition-all duration-150 ${
                  isSelected ? 'z-30 scale-110' : isActiveTurn ? 'z-20' : 'z-10'
                }`}
                title={`${tok.name} • HP ${tok.hp}/${tok.maxHp} • Armor ${tok.armorRating}`}
              >
                <div
                  style={{ borderColor: tok.color }}
                  className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 bg-[#141313] overflow-hidden flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] ${
                    isSelected
                      ? 'ring-2 ring-[#FFFDF7] ring-offset-2 ring-offset-[#141313]'
                      : isActiveTurn
                        ? 'ring-2 ring-[#C9A66B] animate-pulse'
                        : ''
                  } ${tok.hp <= 0 ? 'grayscale opacity-60' : ''}`}
                >
                  {tok.portraitUrl ? (
                    <img
                      src={tok.portraitUrl}
                      alt={tok.name}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-gothic text-sm text-[#FFFDF7]">
                      {tok.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  {tok.visibility !== 'public' && (
                    <span className="absolute top-0 left-0 bg-[#551414] rounded-full p-0.5 border border-[#C9A66B]">
                      <EyeOff className="w-2.5 h-2.5 text-[#FFFDF7]" />
                    </span>
                  )}
                </div>

                {/* Armor Badge */}
                <span className="absolute -top-1 -right-1 px-1 rounded-sm bg-[#141313] border border-[#A6834B]/60 text-[9px] font-display text-[#C9A66B] flex items-center gap-0.5">
                  <Shield className="w-2 h-2" />
                  {tok.armorRating}
                </span>

                {/* HP Bar */}
                {hudPrefs.showHpBars && (
                  <div className="mt-0.5 w-12 h-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/40 overflow-hidden mx-auto">
                    <div
                      style={{ width: `${hpPct}%` }}
                      className={`h-full ${
                        hpPct > 50 ? 'bg-[#5B8A68]' : hpPct > 20 ? 'bg-[#C9A66B]' : 'bg-[#7E2422]'
                      }`}
                    />
                  </div>
                )}

                {hudPrefs.showTokenNames && (
                  <div className="mt-0.5 px-1.5 py-0.5 rounded-sm bg-[#141313]/92 border border-[#A6834B]/35 font-display text-[9px] uppercase tracking-wider text-[#FFFDF7] whitespace-nowrap max-w-[100px] truncate mx-auto">
                    {tok.name}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
