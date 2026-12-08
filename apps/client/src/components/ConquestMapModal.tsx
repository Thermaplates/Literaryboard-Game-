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
      className="fixed inset-0 z-50 bg-[#141313]/92 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={viewOnly ? onClose : undefined}
    >
      <div
        className="w-full max-w-6xl h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] min-h-0 bg-[#0D0B0C] border-2 border-[#A6834B]/75 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7] sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ultra-Slim Diablo-Style Top HUD Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-1.5 sm:py-2 short-ls-compact-py border-b border-[#551414]/80 bg-gradient-to-r from-[#1A1213] via-[#131112] to-[#1A1213]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#7E2422] text-[10px] font-bold uppercase tracking-wider text-[#FFFDF7] shrink-0">
              R{state.round}/{state.config.maxRounds ?? cq.settings.defaultMaxRounds}
            </span>
            <h2 className="font-gothic text-base sm:text-xl text-[#FDE68A] leading-none truncate">
              {viewOnly ? 'Peta Wilayah' : 'Dewan & Peta Wilayah'}
            </h2>
            <span className="hidden sm:inline text-[10px] text-[#D9D9D9]/65 truncate">
              • {cq.territories.length} Wilayah
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!isEliminated && onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-semibold border bg-[#211A14] border-[#D4A351]/80 text-[#FDE68A] hover:bg-[#2F241A] cursor-pointer"
                title="Buka Toko Wilayah"
              >
                <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{state.config.isPractice ? '∞ 99k' : `${myGold}G`}</span>
              </button>
            )}
            {state.turnOrder.length > 2 && !isEliminated && onOpenShareCard && (
              <button
                type="button"
                onClick={onOpenShareCard}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] sm:text-xs font-semibold border cursor-pointer ${
                  sharesLeft > 0
                    ? 'bg-[#211A14] border-[#D4A351] text-[#FDE68A] hover:bg-[#2F241A]'
                    : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]/75'
                }`}
                title="Berbagi 1 kartu ke Lord lain"
              >
                <Gift className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{sharesLeft}/1</span>
              </button>
            )}
            {!viewOnly && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-mono font-bold ${
                  state.phaseDeadline
                    ? 'bg-[#7E2422] text-[#FFFDF7]'
                    : 'bg-[#1B1919] border border-[#A6834B]/60 text-[#FDE68A]'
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
                className="p-1.5 rounded-lg bg-[#141313] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body: Full-Bleed War Map (7 cols) + Gold-Framed Territory Dossier (5 cols) */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 landscape:grid-rows-1 md:grid md:grid-cols-12 md:grid-rows-1 overflow-y-auto overscroll-contain landscape:overflow-hidden md:overflow-hidden slim-scroll">
          {/* Interactive Territory Map */}
          <div className="shrink-0 landscape:shrink md:shrink min-h-0 min-w-0 landscape:col-span-7 md:col-span-7 landscape:overflow-y-auto md:overflow-y-auto slim-scroll p-2 sm:p-3 flex flex-col justify-between gap-2 bg-[#0D0B0C]">
            <div
              className={`relative flex-none w-full overflow-hidden rounded-xl border border-[#7E2422]/60 bg-[#100E0F] shadow-[inset_0_0_40px_rgba(85,20,20,0.45)] ${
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
                          ? '#D4A351'
                          : showTerritoryLabels
                            ? ownerColor
                            : '#0D0B0C',
                      backgroundColor: showTerritoryLabels ? undefined : ownerColor,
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
                          <span className="absolute -bottom-1 -left-1 grid h-4 min-w-4 place-items-center rounded-full border border-[#0D0B0C] bg-[#7E2422] px-1 text-[8px] font-black text-white shadow">
                            {votes}
                          </span>
                        )}
                        <span className="sr-only">{t.name}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Lord Territory Standings */}
            <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto slim-scroll pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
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
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] ${
                      elim
                        ? 'bg-[#121111] border-[#3C3C3C]/50 opacity-45 line-through'
                        : isCoalTarget
                          ? 'bg-[#2B1414] border-[#E06D6B]'
                          : 'bg-[#181515] border-[#3C3C3C]'
                    }`}
                  >
                    <FactionOwnerMark
                      faction={faction}
                      fallbackLabel={String(state.turnOrder.indexOf(sId) + 1)}
                      color={getSeatColor(sId)}
                      className="h-4 w-4"
                    />
                    <span className="font-semibold text-[#FFFDF7]">
                      <span className="sr-only">Pemain {state.turnOrder.indexOf(sId) + 1}: </span>
                      {p.name}
                    </span>
                    <span className="font-mono text-[#D4A351]">
                      🏰 {terrCount}
                    </span>
                    {votedTerritory && (
                      <span
                        className="inline-flex max-w-[140px] items-center gap-1 rounded bg-[#211A14] px-1.5 py-0.5 text-[9px] text-[#FDE68A]"
                        title={`Vote untuk ${votedTerritory.name}`}
                      >
                        <Vote className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{votedTerritory.name}</span>
                      </span>
                    )}
                    {!viewOnly && !elim && (
                      <span
                        className={`text-[9px] px-1 rounded ${
                          voted
                            ? 'bg-[#4B6352] text-[#FFFDF7]'
                            : 'bg-[#3C3C3C] text-[#D9D9D9]'
                        }`}
                      >
                        {voted ? 'Vote ✓' : '...'}
                      </span>
                    )}
                    {isCoalTarget && (
                      <span className="text-[8px] font-bold px-1 rounded bg-[#7E2422] text-[#FFFDF7]">
                        TARGET KOALISI
                      </span>
                    )}
                    {!viewOnly && !isEliminated && !elim && sId !== state.viewerSeatId && onMarkCoalition && (
                      <button
                        type="button"
                        onClick={() => onMarkCoalition(sId)}
                        title="Tandai sebagai Target Koalisi (+2 poin bagi penyerang jika disepakati ≥2 Lord)"
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer transition ${
                          markedByMe
                            ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                            : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9] hover:border-[#E06D6B]'
                        }`}
                      >
                        <Crosshair className="w-2.5 h-2.5" />
                        <span>{coalCount > 0 ? coalCount : 'Koalisi'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Diablo-Style Gold-Framed Territory Dossier + Quick Diplomacy */}
          <div className="shrink-0 landscape:shrink md:shrink min-w-0 landscape:col-span-5 md:col-span-5 p-2 sm:p-3 flex flex-col gap-2 bg-[#141212] border-l border-[#A6834B]/30 landscape:overflow-y-auto md:overflow-y-auto slim-scroll">
            {selectedTerritory && (
              <div className="rounded-xl border border-[#A6834B]/70 bg-[#191514] p-2.5 space-y-2 shadow-lg">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#D4A351]">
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
                      className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0 ${
                        myVote === selectedTerritory.id
                          ? 'bg-[#4B6352] text-[#FFFDF7]'
                          : 'bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7]'
                      }`}
                    >
                      <Vote className="w-3.5 h-3.5" />
                      {myVote === selectedTerritory.id ? 'Dipilih ✓' : 'Vote Serang'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded bg-[#141313] border border-[#3C3C3C] p-2">
                    <div className="text-[9px] text-[#D9D9D9]/70">Pemilik Saat Ini</div>
                    <div className="font-semibold text-[#FFFDF7] mt-0.5 flex items-center gap-1">
                      <Shield className="w-3 h-3 text-[#A6834B]" />
                      {selectedTerritory.ownerSeatId
                        ? state.players[selectedTerritory.ownerSeatId]?.name ?? 'Lord'
                        : 'Wilayah Netral (Kosong)'}
                    </div>
                  </div>
                  <div className="rounded bg-[#141313] border border-[#3C3C3C] p-2">
                    <div className="text-[9px] text-[#D9D9D9]/70">Efek Arena</div>
                    <div className="font-semibold text-[#FFFDF7] mt-0.5 flex items-center gap-1">
                      <Swords className="w-3 h-3 text-[#E06D6B]" />
                      {ARENAS[selectedTerritory.arena].name}
                    </div>
                  </div>
                </div>

                {selectedTerritory.bgmUrl && (
                  <div className="flex items-center gap-1.5 rounded bg-[#211A14] border border-[#A6834B]/50 px-2.5 py-2 text-[10px] text-[#FDE68A]">
                    <Music className="w-3.5 h-3.5 shrink-0" />
                    Lagu wilayah ini diputar saat menjadi arena aktif.
                  </div>
                )}

                <div className="rounded bg-[#141313] border border-[#551414]/80 px-2.5 py-2 text-[11px]">
                  <span className="font-semibold text-[#D4A351]">
                    Pasif Pemilik ({selectedTerritory.passiveLabel}):
                  </span>{' '}
                  <span className="text-[#D9D9D9]">
                    {selectedTerritory.passiveDesc}
                  </span>
                </div>
                {selectedTerritory.ownerSeatId && (
                  <div className="text-[10px] text-[#7AA384]">
                    ✦ Bonus Tuan Rumah: Pemilik mendapat +{cq.settings.defenderBonus} poin pada unit pertamanya bila wilayah ini diserang.
                  </div>
                )}
              </div>
            )}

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
