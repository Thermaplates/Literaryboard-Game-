import { useEffect, useState } from 'react';
import {
  Clock,
  Crosshair,
  Crown,
  Gift,
  MapPin,
  MessageSquare,
  Music,
  Send,
  Shield,
  ShoppingBag,
  Swords,
  Vote,
  X,
} from 'lucide-react';
import {
  ARENAS,
  type ClientGameState,
  type FactionDefinition,
  type TerritoryNode,
} from '@aetherboard/shared';

interface ConquestMapModalProps {
  state: ClientGameState;
  viewOnly?: boolean;
  onClose?: () => void;
  onCastVote: (territoryId: string) => void;
  onSendDiplomacy: (text: string, targetTerritoryId?: string) => void;
  onMarkCoalition?: (targetSeatId: string) => void;
  onOpenShareCard?: () => void;
  sharesLeft?: number;
  onOpenShop?: () => void;
  myGold?: number;
}

const SEAT_COLORS = [
  '#E06D6B',
  '#38BDF8',
  '#A78BFA',
  '#22C55E',
  '#FACC15',
  '#FB923C',
];

interface FactionOwnerMarkProps {
  faction?: FactionDefinition;
  fallbackLabel: string;
  color: string;
  className: string;
}

function FactionOwnerMark({
  faction,
  fallbackLabel,
  color,
  className,
}: FactionOwnerMarkProps) {
  const logoUrl =
    faction?.emblemImageUrl ??
    faction?.leader?.artImageUrl ??
    faction?.bannerImageUrl;
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedLogoUrl(null);
  }, [logoUrl]);

  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-white/60 text-[8px] font-black text-white ${className}`}
      style={{ backgroundColor: color }}
    >
      {logoUrl && failedLogoUrl !== logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedLogoUrl(logoUrl)}
        />
      ) : (
        fallbackLabel
      )}
    </span>
  );
}

export function ConquestMapModal({
  state,
  viewOnly = false,
  onClose,
  onCastVote,
  onSendDiplomacy,
  onMarkCoalition,
  onOpenShareCard,
  sharesLeft = 0,
  onOpenShop,
  myGold = 0,
}: ConquestMapModalProps) {
  const cq = state.conquest;
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string>(
    () => cq?.votes[state.viewerSeatId] ?? cq?.territories[0]?.id ?? ''
  );

  useEffect(() => {
    if (viewOnly || !state.phaseDeadline) return;
    const tick = () => {
      setSecondsLeft(
        Math.max(0, Math.ceil((state.phaseDeadline! - Date.now()) / 1000))
      );
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [viewOnly, state.phaseDeadline]);

  if (!cq) return null;

  const isEliminated = cq.eliminatedSeats.includes(state.viewerSeatId);
  const myVote = cq.votes[state.viewerSeatId];
  const selectedTerritory: TerritoryNode | undefined =
    cq.territories.find((t) => t.id === selectedTerritoryId) ??
    cq.territories[0];
  const showTerritoryLabels =
    cq.settings.customMap?.enabled
      ? cq.settings.customMap.showTerritoryLabels === true &&
        cq.territories.length <= 6
      : true;

  const getSeatColor = (seatId: string | null): string => {
    if (!seatId) return '#64748B';
    const idx = state.turnOrder.indexOf(seatId);
    return SEAT_COLORS[(idx >= 0 ? idx : 0) % SEAT_COLORS.length];
  };

  const voteCounts: Record<string, number> = {};
  for (const tid of Object.values(cq.votes)) {
    voteCounts[tid] = (voteCounts[tid] ?? 0) + 1;
  }
  const coalitionCounts: Record<string, number> = {};
  for (const targetSeat of Object.values(cq.coalitionVotes ?? {})) {
    coalitionCounts[targetSeat] = (coalitionCounts[targetSeat] ?? 0) + 1;
  }
  const myCoalitionMark = cq.coalitionVotes?.[state.viewerSeatId];

  const quickLines = [
    selectedTerritory
      ? `Serang ${selectedTerritory.name}!`
      : 'Serang wilayah tengah!',
    'Fokus hantam Lord terkuat!',
    'Jangan serang wilayahku ronde ini!',
    'Ayo kerjasama tumbangkan Goblin!',
  ];
  const customMapImageUrl =
    cq.settings.customMap?.enabled
      ? cq.settings.customMap.backgroundImageUrl
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-2 sm:p-4"
      onClick={viewOnly ? onClose : undefined}
    >
      <div
        className="w-full max-w-6xl h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] min-h-0 grimoire-dialog animate-reveal-pop flex flex-col overflow-hidden text-[#EFE6D5] sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ultra-Slim Grimoire War-Table Top HUD Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 short-ls-compact-py grimoire-dialog-header">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-[2px] bg-[#6A1B1A] border border-[#C9A66B]/70 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFFDF7] shrink-0">
              R{state.round}/{state.config.maxRounds ?? cq.settings.defaultMaxRounds}
            </span>
            <h2 className="font-display text-sm sm:text-lg uppercase tracking-[0.14em] text-[#EFE6D5] leading-none truncate">
              {viewOnly ? 'Peta Wilayah' : 'Dewan Perang · Peta Wilayah'}
            </h2>
            <span className="hidden sm:inline font-quill italic text-xs text-[#C9A66B]/85 truncate">
              · {cq.territories.length} Wilayah
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!isEliminated && onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] font-display text-[10px] uppercase tracking-[0.12em] border bg-[#1B1613] border-[#C9A66B]/65 text-[#EFE6D5] hover:border-[#C9A66B] cursor-pointer"
                title="Buka Toko Wilayah"
              >
                <ShoppingBag className="w-3 h-3 text-[#C9A66B]" />
                <span>{state.config.isPractice ? '∞' : `${myGold}G`}</span>
              </button>
            )}
            {state.turnOrder.length > 2 && !isEliminated && onOpenShareCard && (
              <button
                type="button"
                onClick={onOpenShareCard}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[2px] font-display text-[10px] uppercase tracking-[0.12em] border cursor-pointer ${
                  sharesLeft > 0
                    ? 'bg-[#1B1613] border-[#C9A66B]/65 text-[#EFE6D5] hover:border-[#C9A66B]'
                    : 'bg-[#141211] border-[#3C3C3C] text-[#D9D2C5]/60'
                }`}
                title="Berbagi 1 kartu ke Lord lain"
              >
                <Gift className="w-3 h-3 text-[#C9A66B]" />
                <span>{sharesLeft}/1</span>
              </button>
            )}
            {!viewOnly && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] font-display text-[10px] font-bold uppercase tracking-[0.12em] border ${
                  state.phaseDeadline
                    ? 'bg-[#6A1B1A] border-[#C9A66B]/75 text-[#FFFDF7]'
                    : 'bg-[#161413] border-[#C9A66B]/45 text-[#C9A66B]'
                }`}
              >
                <Clock className="w-3 h-3" />
                {state.phaseDeadline ? `${secondsLeft}s` : 'Bebas'}
              </span>
            )}
            {viewOnly && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="grimoire-close-btn"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body: Full-Bleed War Map (7 cols) + Gold-Framed Territory Dossier (5 cols) */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 landscape:grid-rows-1 md:grid md:grid-cols-12 md:grid-rows-1 overflow-y-auto overscroll-contain landscape:overflow-hidden md:overflow-hidden slim-scroll">
          {/* Interactive Territory Map + Dominance Bar + Territory Index (Zero Empty Void) */}
          <div className="shrink-0 landscape:shrink md:shrink min-h-0 min-w-0 landscape:col-span-7 md:col-span-7 landscape:overflow-y-auto md:overflow-y-auto slim-scroll p-2 sm:p-3 flex flex-col gap-2.5 bg-[#0D0B0C]">
            <div
              className={`relative flex-none w-full overflow-hidden rounded-[2px] border border-[#C9A66B]/35 bg-[#100E0F] shadow-[inset_0_0_40px_rgba(20,14,12,0.75)] ${
                customMapImageUrl
                  ? ''
                  : 'min-h-[200px] sm:min-h-[240px] aspect-[9/8]'
              }`}
            >
              {customMapImageUrl && (
                <img
                  src={customMapImageUrl}
                  alt=""
                  className="block h-auto w-full opacity-60"
                />
              )}
              {customMapImageUrl && (
                <div className="absolute inset-0 bg-black/35 pointer-events-none" />
              )}
              {/* Compass / Orbit Rings SVG */}
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#A6834B"
                  strokeWidth="0.35"
                  strokeDasharray="1.5 1.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="17"
                  fill="none"
                  stroke="#7E2422"
                  strokeWidth="0.35"
                />
                {cq.territories.map((t) => (
                  <line
                    key={`ln_${t.id}`}
                    x1="50"
                    y1="50"
                    x2={t.x}
                    y2={t.y}
                    stroke="#551414"
                    strokeWidth="0.3"
                  />
                ))}
              </svg>

              {/* Territory Nodes */}
              {cq.territories.map((t) => {
                const owner = t.ownerSeatId ? state.players[t.ownerSeatId] : null;
                const ownerFaction = owner?.factionId
                  ? state.factionsSnapshot[owner.factionId]
                  : undefined;
                const ownerColor = getSeatColor(t.ownerSeatId);
                const isSelected = selectedTerritory?.id === t.id;
                const isVotedByMe = myVote === t.id;
                const isContested = cq.contestedTerritoryId === t.id;
                const votes = voteCounts[t.id] ?? 0;
                const ownerTurnIndex = t.ownerSeatId
                  ? state.turnOrder.indexOf(t.ownerSeatId)
                  : -1;
                const playerPinLabel =
                  ownerTurnIndex >= 0
                    ? String(ownerTurnIndex + 1)
                    : owner
                      ? '?'
                      : 'N';
                const markerSize = showTerritoryLabels
                  ? 'w-[76px] sm:w-[104px] rounded-lg px-1.5 py-1 text-left bg-[#161414]/95'
                  : 'grid h-9 w-9 place-items-center rounded-full p-0 text-[10px] font-black text-white';

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTerritoryId(t.id)}
                    style={{
                      left: `${t.x}%`,
                      top: `${t.y}%`,
                      borderColor: isSelected
                        ? '#FFFDF7'
                        : isVotedByMe
                          ? '#C9A66B'
                          : showTerritoryLabels
                            ? ownerColor
                            : owner
                              ? ownerColor
                              : 'rgba(201,166,107,0.65)',
                      backgroundColor: showTerritoryLabels
                        ? undefined
                        : owner
                          ? ownerColor
                          : '#181513',
                    }}
                    aria-label={`${t.name}, ${owner?.name ?? 'Netral'}${ownerTurnIndex >= 0 ? `, pemain ${ownerTurnIndex + 1}` : ''}${t.isCapitalOf ? ', ibu kota' : ''}`}
                    title={`${t.name} · Pemilik: ${owner?.name ?? 'Netral'}${ownerTurnIndex >= 0 ? ` · Pemain ${ownerTurnIndex + 1}` : ''}${t.isCapitalOf ? ' · Ibu kota' : ''}${votes > 0 ? ` · ${votes} vote` : ''}`}
                    data-map-side={t.x < 20 ? 'left' : t.x > 80 ? 'right' : 'center'}
                    className={`conquest-map-node -translate-x-1/2 -translate-y-1/2 absolute z-10 border-2 transition cursor-pointer shadow-lg ${markerSize} ${
                      isVotedByMe
                        ? 'ring-2 ring-[#D4A351] scale-105'
                        : isContested
                          ? 'ring-2 ring-[#E06D6B] scale-105'
                          : isSelected
                            ? 'scale-105'
                            : 'hover:scale-105'
                    }`}
                  >
                    {showTerritoryLabels ? (
                      <>
                        <div className="flex items-center justify-between gap-1">
                          <FactionOwnerMark
                            faction={ownerFaction}
                            fallbackLabel={playerPinLabel}
                            color={ownerColor}
                            className="h-4 w-4"
                          />
                          <span className="text-[9px] font-bold truncate flex-1 text-[#FFFDF7]">
                            {t.name}
                          </span>
                          {t.isCapitalOf && (
                            <Crown className="w-2.5 h-2.5 text-[#D4A351] shrink-0" />
                          )}
                          {t.bgmUrl && (
                            <Music
                              className="w-2.5 h-2.5 text-[#FDE68A] shrink-0"
                              aria-label="Memiliki lagu arena"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[8px] mt-0.5 text-[#D9D9D9]/80">
                          <span className="truncate max-w-[60px]">
                            {owner ? owner.name : 'Netral'}
                          </span>
                          {votes > 0 && (
                            <span className="px-1 rounded bg-[#7E2422] text-[#FFFDF7] font-mono font-bold">
                              {votes}v
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <FactionOwnerMark
                          faction={ownerFaction}
                          fallbackLabel={playerPinLabel}
                          color={ownerColor}
                          className="h-full w-full border-0 text-[10px]"
                        />
                        {t.isCapitalOf && (
                          <Crown className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-[#100E0F] p-0.5 text-[#FDE68A] shadow" />
                        )}
                        {votes > 0 && (
                          <span className="absolute -bottom-1 -left-1 grid h-4 min-w-4 place-items-center rounded-[2px] border border-[#C9A66B] bg-[#6A1B1A] px-1 text-[8px] font-display font-bold text-white shadow">
                            {votes}
                          </span>
                        )}
                        {(isSelected || isContested) && (
                          <span className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-[2px] border border-[#C9A66B]/70 bg-[#110F0E]/95 px-1.5 py-0.5 font-display text-[8px] uppercase tracking-[0.12em] text-[#EFE6D5] shadow-lg">
                            {t.name}
                          </span>
                        )}
                        <span className="sr-only">{t.name}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* War Dominance Progress Strip */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]">
                <span>Dominasi Wilayah</span>
                <span className="text-[#D9D2C5]/65">
                  Netral: {cq.territories.filter((t) => !t.ownerSeatId).length}/{cq.territories.length}
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-[2px] border border-[#C9A66B]/25 bg-[#171413]">
                {state.turnOrder.map((sId) => {
                  const cnt = cq.territories.filter((t) => t.ownerSeatId === sId).length;
                  if (cnt === 0) return null;
                  const pct = (cnt / Math.max(1, cq.territories.length)) * 100;
                  return (
                    <div
                      key={`dom_${sId}`}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: getSeatColor(sId),
                      }}
                      title={`${state.players[sId]?.name ?? 'Lord'}: ${cnt} wilayah`}
                      className="h-full border-r border-[#0D0B0C]/70 transition-all duration-300"
                    />
                  );
                })}
              </div>
            </div>

            {/* Quick Territory Index (Fills space below map with 1-click navigation) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]/85">
                <span>Daftar Wilayah ({cq.territories.length})</span>
                <span className="font-quill italic normal-case tracking-normal text-[11px] text-[#D9D2C5]/55">
                  Ketuk kota untuk inspeksi / vote
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {cq.territories.map((t) => {
                  const owner = t.ownerSeatId ? state.players[t.ownerSeatId] : null;
                  const isSel = selectedTerritory?.id === t.id;
                  const vCount = voteCounts[t.id] ?? 0;
                  return (
                    <button
                      key={`idx_${t.id}`}
                      type="button"
                      onClick={() => setSelectedTerritoryId(t.id)}
                      className={`flex items-center justify-between gap-1.5 rounded-[2px] border px-2 py-1.5 text-left transition cursor-pointer ${
                        isSel
                          ? 'border-[#C9A66B] bg-[#221716] text-[#FFFDF7]'
                          : 'border-[#C9A66B]/18 bg-[#141211] text-[#D9D2C5]/85 hover:border-[#C9A66B]/55'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rotate-45 shrink-0"
                          style={{
                            backgroundColor: owner
                              ? getSeatColor(t.ownerSeatId)
                              : '#5F5A54',
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-display uppercase tracking-[0.06em] truncate leading-tight">
                            {t.name}
                          </div>
                          <div className="text-[9px] font-quill italic text-[#D9D2C5]/60 truncate">
                            {owner ? owner.name : 'Netral'} · {t.passiveLabel}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {t.isCapitalOf && (
                          <Crown className="w-2.5 h-2.5 text-[#C9A66B]" />
                        )}
                        {vCount > 0 && (
                          <span className="rounded-[2px] bg-[#6A1B1A] border border-[#C9A66B]/70 px-1 text-[8px] font-display font-bold text-[#FFFDF7]">
                            {vCount}V
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lord Territory Standings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-[#C9A66B]/18">
              {state.turnOrder.map((sId) => {
                const p = state.players[sId];
                if (!p) return null;
                const elim = cq.eliminatedSeats.includes(sId);
                const terrCount = cq.territories.filter(
                  (t) => t.ownerSeatId === sId
                ).length;
                const voted = Boolean(cq.votes[sId]);
                const votedTerritory = cq.territories.find(
                  (territory) => territory.id === cq.votes[sId]
                );
                const coalCount = coalitionCounts[sId] ?? 0;
                const isCoalTarget = cq.coalitionTargetSeatId === sId;
                const markedByMe = myCoalitionMark === sId;
                const faction = state.factionsSnapshot[p.factionId];
                return (
                  <div
                    key={sId}
                    className={`flex items-center justify-between gap-1.5 rounded-[2px] border px-2 py-1.5 text-[10px] ${
                      elim
                        ? 'bg-[#121111] border-[#3C3C3C]/50 opacity-45 line-through'
                        : isCoalTarget
                          ? 'bg-[#261414] border-[#A3312E]'
                          : 'bg-[#151312] border-[#C9A66B]/22'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FactionOwnerMark
                        faction={faction}
                        fallbackLabel={String(state.turnOrder.indexOf(sId) + 1)}
                        color={getSeatColor(sId)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="font-display uppercase tracking-[0.06em] text-[#EFE6D5] truncate">
                        <span className="sr-only">Pemain {state.turnOrder.indexOf(sId) + 1}: </span>
                        {p.name}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-display text-[#C9A66B] shrink-0">
                        <Crown className="w-2.5 h-2.5" />
                        {terrCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {votedTerritory && (
                        <span
                          className="inline-flex max-w-[100px] items-center gap-1 rounded-[2px] bg-[#1D1714] border border-[#C9A66B]/30 px-1.5 py-0.5 text-[9px] text-[#C9A66B]"
                          title={`Vote untuk ${votedTerritory.name}`}
                        >
                          <Vote className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{votedTerritory.name}</span>
                        </span>
                      )}
                      {!viewOnly && !elim && (
                        <span
                          className={`font-display text-[8px] uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] border ${
                            voted
                              ? 'bg-[#241B14] border-[#C9A66B]/65 text-[#C9A66B]'
                              : 'bg-[#181615] border-[#3C3C3C] text-[#9E9489]'
                          }`}
                        >
                          {voted ? 'Siap' : '...'}
                        </span>
                      )}
                      {isCoalTarget && (
                        <span className="text-[8px] font-display uppercase px-1 rounded-[2px] bg-[#6A1B1A] text-[#FFFDF7]">
                          Koalisi
                        </span>
                      )}
                      {!viewOnly && !isEliminated && !elim && sId !== state.viewerSeatId && onMarkCoalition && (
                        <button
                          type="button"
                          onClick={() => onMarkCoalition(sId)}
                          title="Tandai sebagai Target Koalisi (+2 poin bagi penyerang jika disepakati ≥2 Lord)"
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[2px] text-[9px] font-display uppercase border cursor-pointer transition ${
                            markedByMe
                              ? 'bg-[#6A1B1A] border-[#C9A66B] text-[#FFFDF7]'
                              : 'bg-[#141313] border-[#C9A66B]/25 text-[#D9D2C5] hover:border-[#C9A66B]'
                          }`}
                        >
                          <Crosshair className="w-2.5 h-2.5" />
                          <span>{coalCount > 0 ? coalCount : 'Koalisi'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Territory Dossier + Your Active Passives + Diplomacy */}
          <div className="shrink-0 landscape:shrink md:shrink min-w-0 landscape:col-span-5 md:col-span-5 p-2 sm:p-3 flex flex-col gap-2.5 bg-[#131110] border-l border-[#C9A66B]/22 landscape:overflow-y-auto md:overflow-y-auto slim-scroll">
            {selectedTerritory && (
              <div className="grimoire-frame rounded-[2px] p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.18em] text-[#C9A66B]">
                      <MapPin className="w-3 h-3" />
                      Wilayah {selectedTerritory.regionLabel}
                    </div>
                    <h3 className="font-gothic text-xl text-[#FFFDF7] leading-tight">
                      {selectedTerritory.name}
                    </h3>
                  </div>
                  {!viewOnly && !isEliminated && (
                    <button
                      type="button"
                      onClick={() => onCastVote(selectedTerritory.id)}
                      className={`inline-flex items-center gap-1 rounded-[2px] border px-3 py-1.5 font-display text-[11px] uppercase tracking-[0.12em] cursor-pointer shrink-0 transition ${
                        myVote === selectedTerritory.id
                          ? 'bg-[#241B14] border-[#C9A66B] text-[#C9A66B]'
                          : 'bg-[#6A1B1A] hover:bg-[#7E2422] border-[#C9A66B]/80 text-[#FFFDF7]'
                      }`}
                    >
                      <Vote className="w-3.5 h-3.5" />
                      {myVote === selectedTerritory.id ? 'Dipilih' : 'Vote Serang'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-[2px] bg-[#141211] border border-[#C9A66B]/20 p-2">
                    <div className="text-[9px] font-display uppercase tracking-wider text-[#D9D2C5]/60">Pemilik</div>
                    <div className="font-medium text-[#EFE6D5] mt-0.5 flex items-center gap-1">
                      <Shield className="w-3 h-3 text-[#C9A66B]" />
                      {selectedTerritory.ownerSeatId
                        ? state.players[selectedTerritory.ownerSeatId]?.name ?? 'Lord'
                        : 'Wilayah Netral'}
                    </div>
                  </div>
                  <div className="rounded-[2px] bg-[#141211] border border-[#C9A66B]/20 p-2">
                    <div className="text-[9px] font-display uppercase tracking-wider text-[#D9D2C5]/60">Efek Arena</div>
                    <div className="font-medium text-[#EFE6D5] mt-0.5 flex items-center gap-1">
                      <Swords className="w-3 h-3 text-[#C9A66B]" />
                      {ARENAS[selectedTerritory.arena].name}
                    </div>
                  </div>
                </div>

                {selectedTerritory.bgmUrl && (
                  <div className="flex items-center gap-1.5 rounded-[2px] bg-[#1C1612] border border-[#C9A66B]/35 px-2.5 py-1.5 text-[10px] text-[#C9A66B]">
                    <Music className="w-3.5 h-3.5 shrink-0" />
                    Lagu wilayah ini diputar saat menjadi arena aktif.
                  </div>
                )}

                <div className="border-l-2 border-[#C9A66B]/70 bg-[#151211] pl-2.5 pr-2 py-1.5 text-[11px]">
                  <span className="font-display text-[10px] uppercase tracking-wider text-[#C9A66B]">
                    Pasif ({selectedTerritory.passiveLabel}):
                  </span>{' '}
                  <span className="font-quill text-xs text-[#EFE6D5]/90">
                    {selectedTerritory.passiveDesc}
                  </span>
                </div>
                {selectedTerritory.ownerSeatId && (
                  <div className="font-quill italic text-xs text-[#C9A66B]/85">
                    Bonus Tuan Rumah: Pemilik mendapat +{cq.settings.defenderBonus} poin pada unit pertamanya bila wilayah ini diserang.
                  </div>
                )}
              </div>
            )}

            {/* Your Active Territory Passives Summary */}
            {(() => {
              const myOwned = cq.territories.filter(
                (t) => t.ownerSeatId === state.viewerSeatId
              );
              if (myOwned.length === 0) return null;
              return (
                <div className="rounded-[2px] border border-[#C9A66B]/25 bg-[#151312] px-2.5 py-2 space-y-1">
                  <div className="font-display text-[9px] uppercase tracking-[0.18em] text-[#C9A66B] flex items-center justify-between">
                    <span>Pasif Wilayah Aktif Anda</span>
                    <span>{myOwned.length} Wilayah</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {myOwned.map((t) => (
                      <button
                        key={`own_${t.id}`}
                        type="button"
                        onClick={() => setSelectedTerritoryId(t.id)}
                        title={t.passiveDesc}
                        className="antique-tag px-1.5 py-0.5 text-[9px] hover:border-[#C9A66B] cursor-pointer"
                      >
                        <Crown className="w-2.5 h-2.5 text-[#C9A66B]" />
                        <span className="normal-case tracking-normal text-[#EFE6D5]">{t.name}</span>
                        <span className="text-[#C9A66B]">({t.passiveLabel})</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Council Diplomacy Box */}
            <div className="flex-1 min-h-[160px] rounded-lg border border-[#551414] bg-[#141313] p-3 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D4A351] border-b border-[#3C3C3C] pb-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Meja Diplomasi Cepat
              </div>

              <div className="flex-1 max-h-36 overflow-y-auto slim-scroll space-y-1 text-[11px]">
                {cq.diplomacyLog.length === 0 ? (
                  <div className="text-[#5F5F5F] font-quill italic">
                    Belum ada pesan diplomasi. Ajak Lord lain membidik wilayah tertentu!
                  </div>
                ) : (
                  cq.diplomacyLog.map((d) => (
                    <div key={d.id} className="leading-snug">
                      <strong style={{ color: getSeatColor(d.seatId) }}>
                        {d.senderName}:
                      </strong>{' '}
                      <span className="text-[#D9D9D9]">{d.text}</span>
                    </div>
                  ))
                )}
              </div>

              {!isEliminated && (
                <div className="grid grid-cols-2 gap-1 pt-1 border-t border-[#3C3C3C]">
                  {quickLines.map((line) => (
                    <button
                      key={line}
                      type="button"
                      onClick={() =>
                        onSendDiplomacy(line, selectedTerritory?.id)
                      }
                      className="inline-flex items-center justify-between gap-1 rounded bg-[#1B1717] hover:bg-[#7E2422]/40 border border-[#3C3C3C] px-2 py-1 text-[10px] text-[#FFFDF7] cursor-pointer text-left truncate"
                    >
                      <span className="truncate">{line}</span>
                      <Send className="w-2.5 h-2.5 text-[#D4A351] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
