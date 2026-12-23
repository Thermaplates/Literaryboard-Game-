import { useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Copy,
  Crown,
  Link2,
  Play,
  Settings2,
  Shield,
  Sparkles,
  Swords,
  Timer,
  X,
} from 'lucide-react';
import {
  CHAMPION_ROLE_META,
  RARITY_META,
  type ChampionEncounter,
  type ChampionRoomState,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { GothicAssetButton } from '../components/GothicAssetButton';
import { ScreenOrientationControl } from '../components/ScreenOrientationControl';
import type { ChampionsProfile } from './championsProfile';

interface ChampionsPartyScreenProps {
  roomState: ChampionRoomState;
  roster: ResolvedChampion[];
  encounters: ChampionEncounter[];
  profile?: ChampionsProfile;
  error: string | null;
  onLeaveRoom: () => void;
  onOpenChampionSelect: () => void;
  onOpenVault: () => void;
  onSetRow: (row: 'front' | 'back') => void;
  onSetEncounter: (encounterId: string) => void;
  onSetAscension?: (level: number) => void;
  onSetTurnTimer?: (seconds: number) => void;
  onToggleReady: () => void;
  onStartBattle: () => void;
  onKickPlayer: (seatId: string) => void;
}

const MAX_PARTY_SLOTS = 6;

export function ChampionsPartyScreen({
  roomState,
  roster,
  encounters,
  profile,
  error,
  onLeaveRoom,
  onOpenChampionSelect,
  onOpenVault,
  onSetRow,
  onSetEncounter,
  onSetAscension,
  onSetTurnTimer,
  onToggleReady,
  onStartBattle,
  onKickPlayer,
}: ChampionsPartyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const me = roomState.players[roomState.viewerSeatId];
  const isHost = Boolean(me?.isHost);
  const allPlayers = roomState.playerOrder
    .map((id) => roomState.players[id])
    .filter(Boolean);
  const allReady = allPlayers.every((p) => p.isHost || p.ready);

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(roomState.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/champions?room=${roomState.roomCode}`
        : roomState.roomCode;
    void navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="relative h-[100dvh] w-full bg-[#110D0C] text-[#EFE6D5] flex flex-col overflow-hidden select-none">
      {/* Custom Gothic Astrolabe Background */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/ui/bg-expedition.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 65% at 50% 45%, rgba(28,18,16,0.45) 0%, rgba(12,9,8,0.82) 70%, #0A0807 100%)',
          }}
        />
      </div>

      {/* ============================================================
          TOP BAR (CLEAN SINGLE ROW MATCHING MOCKUP)
          ============================================================ */}
      <header className="relative z-30 shrink-0 border-b border-[#C9A66B]/35 bg-[#120E0D]/95 safe-x-pad safe-top-pad px-2.5 sm:px-5 h-12 sm:h-14 [@media(max-height:540px)]:h-10 flex items-center justify-between gap-2">
        {/* Left: Keluar + Expedition Title + Room Code + Copy Link */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border border-[#6E5B43]/70 bg-[#1B1513] hover:border-[#C9A66B] text-[10px] sm:text-xs [@media(max-height:540px)]:text-[10px] font-condensed font-bold uppercase tracking-[0.14em] text-[#E6D6B8] hover:text-[#FFFDF7] cursor-pointer shrink-0 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C9A66B]" />
            <span className="hidden sm:inline">Keluar</span>
          </button>

          <h1 className="font-gothic text-base sm:text-2xl [@media(max-height:540px)]:text-base text-[#FFFDF7] leading-none truncate">
            {roomState.encounterName}
          </h1>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Salin Kode Room"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#C9A66B]/55 bg-[#1B1513] hover:border-[#F4D98B] font-mono text-[10px] sm:text-xs [@media(max-height:540px)]:text-[10px] text-[#F4D98B] cursor-pointer shrink-0 transition"
          >
            <span>{roomState.roomCode}</span>
            {copiedCode ? (
              <Check className="w-3 h-3 text-[#86EFAC]" />
            ) : (
              <Copy className="w-3 h-3 opacity-80" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            title="Salin Link Undangan"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border border-[#6E5B43]/65 bg-[#191412] hover:border-[#C9A66B] text-[10px] sm:text-[11px] font-condensed font-bold uppercase tracking-[0.14em] text-[#E6D6B8] cursor-pointer shrink-0 transition"
          >
            {copiedLink ? (
              <Check className="w-3 h-3 text-[#86EFAC]" />
            ) : (
              <Link2 className="w-3 h-3 text-[#C9A66B]" />
            )}
            <span>{copiedLink ? 'Tersalin' : 'Salin Link'}</span>
          </button>
        </div>

        {/* Right: Ascension / Settings + Vault + Formasi Party Badge */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ScreenOrientationControl />

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border text-[10px] sm:text-xs [@media(max-height:540px)]:text-[10px] font-condensed font-bold uppercase tracking-[0.12em] cursor-pointer transition ${
              settingsOpen
                ? 'border-[#F4D98B] bg-[#2D2016] text-[#FFFDF7]'
                : 'border-[#6E5B43]/70 bg-[#181311] hover:border-[#C9A66B] text-[#F4D98B]'
            }`}
            title={isHost ? 'Atur Ascension, Timer & Ekspedisi' : 'Info Ascension & Pengaturan'}
          >
            {isHost && <Settings2 className="w-3 h-3 text-[#C9A66B]" />}
            <span>Ascension Lv.{roomState.ascensionLevel ?? 0}</span>
          </button>

          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1 px-2 sm:px-3 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border border-[#6E5B43]/70 bg-[#181311] hover:border-[#C9A66B] text-[10px] sm:text-xs [@media(max-height:540px)]:text-[10px] font-condensed font-bold uppercase tracking-[0.12em] text-[#E6D6B8] cursor-pointer transition"
          >
            <Sparkles className="w-3 h-3 text-[#C9A66B]" />
            <span className="hidden sm:inline">Vault</span>
          </button>

          <div className="hidden md:inline-flex items-center px-2.5 py-1 [@media(max-height:540px)]:py-0.5 rounded-[2px] border border-[#6E5B43]/65 bg-[#161210] text-[10px] sm:text-xs [@media(max-height:540px)]:text-[10px] font-condensed font-bold uppercase tracking-[0.12em] text-[#E6D6B8]">
            Formasi Party ({allPlayers.length}/{MAX_PARTY_SLOTS} Pemain)
          </div>
        </div>
      </header>

      {/* Host Raid Settings Popover (Ascension, Anti-AFK Timer, Encounter Switcher) */}
      {settingsOpen && (
        <div className="relative z-40">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setSettingsOpen(false)}
          />
          <div className="absolute right-3 sm:right-6 top-2 w-[min(92vw,340px)] bg-[#15110F] border border-[#C9A66B]/80 rounded-[2px] p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.9)] space-y-3">
            <div className="flex items-center justify-between border-b border-[#C9A66B]/25 pb-2">
              <span className="font-condensed font-bold text-sm uppercase tracking-[0.14em] text-[#F4D98B]">
                Pengaturan Ekspedisi
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-[#C9A66B] hover:text-[#FFFDF7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-condensed font-bold uppercase tracking-[0.16em] text-[#C9A66B]">
                Ekspedisi Aktif
              </div>
              {isHost ? (
                <select
                  value={roomState.encounterId}
                  onChange={(e) => onSetEncounter(e.target.value)}
                  className="w-full rounded-[2px] bg-[#110D0C] border border-[#6E5B43]/80 px-2.5 py-1.5 text-xs text-[#FFFDF7]"
                >
                  {encounters.map((enc) => (
                    <option key={enc.id} value={enc.id}>
                      {enc.name} ({enc.difficulty.toUpperCase()})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-xs text-[#FFFDF7] font-medium">
                  {roomState.encounterName}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="text-[10px] font-condensed font-bold uppercase tracking-[0.14em] text-[#FDE047] flex items-center gap-1">
                  <Crown className="w-3 h-3" /> Ascension
                </div>
                {isHost && onSetAscension ? (
                  <select
                    value={roomState.ascensionLevel ?? 0}
                    onChange={(e) => onSetAscension(Number(e.target.value))}
                    className="w-full rounded-[2px] bg-[#110D0C] border border-[#C9A66B]/55 px-2 py-1.5 text-xs font-mono text-[#FDE047]"
                  >
                    {Array.from(
                      { length: Math.min(10, (profile?.maxAscensionUnlocked ?? 0) + 1) },
                      (_, i) => (
                        <option key={i} value={i}>
                          Lv.{i} {i === 0 ? '(Normal)' : `(+${i * 10}% HP)`}
                        </option>
                      )
                    )}
                  </select>
                ) : (
                  <div className="text-xs font-mono text-[#FDE047]">
                    Lv.{roomState.ascensionLevel ?? 0}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-condensed font-bold uppercase tracking-[0.14em] text-[#93C5FD] flex items-center gap-1">
                  <Timer className="w-3 h-3" /> Anti-AFK
                </div>
                {isHost && onSetTurnTimer ? (
                  <select
                    value={roomState.turnTimerSeconds ?? 0}
                    onChange={(e) => onSetTurnTimer(Number(e.target.value))}
                    className="w-full rounded-[2px] bg-[#110D0C] border border-[#60A5FA]/55 px-2 py-1.5 text-xs font-mono text-[#DBEAFE]"
                  >
                    <option value={0}>Mati</option>
                    <option value={60}>60 Detik</option>
                    <option value={90}>90 Detik</option>
                  </select>
                ) : (
                  <div className="text-xs font-mono text-[#DBEAFE]">
                    {(roomState.turnTimerSeconds ?? 0) > 0
                      ? `${roomState.turnTimerSeconds}s`
                      : 'Mati'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="relative z-20 mx-3 sm:mx-6 mt-2 rounded-[2px] border border-[#F43F5E]/75 bg-[#2A1315]/95 px-3 py-1.5 text-xs text-[#FECACA]">
          {error}
        </div>
      )}

      {/* ============================================================
          CENTER STAGE: 6 VERTICAL PARTY SLOTS (6x1 DESKTOP/LS, 3x2 PORTRAIT)
          ============================================================ */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1480px] mx-auto safe-x-pad safe-bottom-pad px-3 sm:px-6 lg:px-10 py-2.5 sm:py-5 [@media(max-height:540px)]:py-2 flex flex-col justify-between gap-2.5 sm:gap-5 [@media(max-height:540px)]:gap-2 overflow-hidden">
        <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-2 md:grid-cols-6 md:grid-rows-1 gap-2 sm:gap-3.5 [@media(max-height:540px)]:gap-2">
          {Array.from({ length: MAX_PARTY_SLOTS }, (_, slotIdx) => {
            const p = allPlayers[slotIdx];

            if (!p) {
              return (
                <button
                  key={`empty-${slotIdx}`}
                  type="button"
                  onClick={handleCopyLink}
                  title="Klik untuk menyalin link undangan"
                  className="group relative h-full min-h-0 rounded-[4px] border border-[#3E3328]/70 bg-[#14100E]/75 hover:border-[#C9A66B]/55 hover:bg-[#1A1411]/85 p-1.5 sm:p-2.5 flex flex-col cursor-pointer transition"
                >
                  <div className="flex-1 w-full rounded-[2px] border border-dashed border-[#6E5B43]/35 group-hover:border-[#C9A66B]/55 flex flex-col items-center justify-center gap-1 px-2 text-center">
                    <span className="text-xl sm:text-3xl [@media(max-height:540px)]:text-lg font-light text-[#8E7C66] group-hover:text-[#F4D98B] leading-none">
                      +
                    </span>
                    <span className="font-condensed font-bold text-[10px] sm:text-sm [@media(max-height:540px)]:text-[10px] uppercase tracking-[0.14em] text-[#9B8C7A]">
                      Slot Kosong
                    </span>
                    <span className="hidden sm:block [@media(max-height:540px)]:hidden text-[10px] text-[#7A6E60]">
                      Menunggu Pemain...
                    </span>
                  </div>
                </button>
              );
            }

            const champ = roster.find((c) => c.cardId === p.championCardId);
            const isMe = p.seatId === me?.seatId;
            const roleMeta = champ ? CHAMPION_ROLE_META[champ.role] : null;
            const rarityMeta = champ ? RARITY_META[champ.rarity] : null;
            const starCount = champ?.rarity === 'mythic' ? 6 : 5;
            const isFront = p.row === 'front';

            const fireDelay = `${slotIdx * 95}ms`;

            return (
              <div
                key={`${p.seatId}-${p.championCardId}`}
                className="relative h-full min-h-0 rounded-[4px] overflow-hidden"
              >
                {/* Fire-Printed Card Body (sweeps in from top to bottom) */}
                <div
                  style={{ animationDelay: fireDelay }}
                  className={`animate-party-fire-print relative h-full w-full rounded-[4px] overflow-hidden bg-[#15110F] flex flex-col justify-between transition ${
                    isMe
                      ? 'border-[1.5px] border-[#F4D98B] shadow-[0_0_26px_rgba(244,217,139,0.22)]'
                      : 'border border-[#5A4B3C]/80'
                  }`}
                >
                {/* Full-Bleed Champion Portrait Background */}
                {champ?.artUrl ? (
                  <img
                    src={champ.artUrl}
                    alt={p.championName}
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="pointer-events-none absolute inset-0 bg-[#1B1513] flex items-center justify-center">
                    <Swords className="w-12 h-12 text-[#C9A66B]/20" />
                  </div>
                )}

                {/* Rich Dark Bottom Gradient Scrim */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to bottom, rgba(12,9,8,0.45) 0%, rgba(12,9,8,0.06) 28%, rgba(12,9,8,0.52) 60%, rgba(11,8,7,0.96) 84%, #0B0807 100%)',
                  }}
                />

                {/* TOP ROW: HOST Ribbon / Ready Status (Left) + DEPAN/BELAKANG Row Tag (Right) */}
                <div className="relative z-20 flex items-start justify-between gap-1 px-2 pt-0 sm:px-2.5">
                  <div className="flex items-center gap-1">
                    {p.isHost ? (
                      <div
                        className="px-1.5 sm:px-2 pt-1 pb-2 bg-gradient-to-b from-[#E5C17B] to-[#A6834B] text-[#14100E] flex flex-col items-center shadow-md"
                        style={{
                          clipPath: 'polygon(0 0, 100% 0, 100% 82%, 50% 100%, 0 82%)',
                        }}
                      >
                        <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
                        <span className="font-condensed font-extrabold text-[8px] sm:text-[9px] uppercase tracking-wider leading-none mt-0.5">
                          Host
                        </span>
                      </div>
                    ) : (
                      <span
                        className={`mt-1.5 px-1.5 py-0.5 rounded-[2px] border text-[8.5px] sm:text-[9.5px] font-condensed font-bold uppercase tracking-wider ${
                          !p.connected
                            ? 'bg-[#2B190B]/90 border-[#F59E0B]/70 text-[#FCD34D]'
                            : p.ready
                              ? 'bg-[#102619]/90 border-[#4ADE80]/70 text-[#86EFAC]'
                              : 'bg-[#221A14]/90 border-[#C9A66B]/50 text-[#E6D6B8]'
                        }`}
                      >
                        {!p.connected ? 'Offline' : p.ready ? 'Siap' : 'Tunggu'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 pt-1.5">
                    {isMe && me?.allowRowSwap ? (
                      <button
                        type="button"
                        onClick={() => onSetRow(isFront ? 'back' : 'front')}
                        title="Klik untuk pindah baris Depan / Belakang"
                        className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-[2px] border text-[8.5px] sm:text-[10px] font-condensed font-extrabold uppercase tracking-[0.1em] cursor-pointer transition ${
                          isFront
                            ? 'bg-[#7E1E1C]/95 border-[#E06D6B]/70 text-[#FFFDF7] hover:bg-[#992523]'
                            : 'bg-[#1B3A5C]/95 border-[#60A5FA]/70 text-[#E0F2FE] hover:bg-[#234C78]'
                        }`}
                      >
                        <span>{isFront ? 'Depan' : 'Belakang'}</span>
                        <ArrowLeftRight className="w-2.5 h-2.5 opacity-85" />
                      </button>
                    ) : (
                      <span
                        className={`px-1.5 sm:px-2 py-0.5 rounded-[2px] border text-[8.5px] sm:text-[10px] font-condensed font-extrabold uppercase tracking-[0.1em] ${
                          isFront
                            ? 'bg-[#7E1E1C]/90 border-[#E06D6B]/60 text-[#FFFDF7]'
                            : 'bg-[#1B3A5C]/90 border-[#60A5FA]/60 text-[#E0F2FE]'
                        }`}
                      >
                        {isFront ? 'Depan' : 'Belakang'}
                      </span>
                    )}

                    {isHost && !isMe && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.seatId)}
                        title="Keluarkan pemain"
                        className="p-0.5 rounded-[2px] bg-black/75 border border-[#7E2422] text-[#FCA5A5] hover:bg-[#7E2422] hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* LOWER SECTION: TRANSPARENT FACTION BADGE + HP + NAME + ROLE + RARITY */}
                <div className="relative z-20 px-2 pb-2 sm:px-3 sm:pb-3 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:pb-1.5 flex flex-col gap-1 sm:gap-1.5 [@media(max-height:540px)]:gap-0.5">
                  {/* Transparent Faction Emblem Watermark centered above HP bar */}
                  <div className="pointer-events-none flex items-center justify-center mb-0.5 sm:mb-1 [@media(max-height:540px)]:mb-0">
                    <div
                      className="w-11 h-11 sm:w-16 sm:h-16 [@media(max-height:540px)]:w-9 [@media(max-height:540px)]:h-9 rounded-full overflow-hidden flex items-center justify-center opacity-55"
                      style={{
                        WebkitMaskImage:
                          'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 76%)',
                        maskImage:
                          'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 76%)',
                      }}
                    >
                      {champ?.factionEmblemUrl ? (
                        <img
                          src={champ.factionEmblemUrl}
                          alt={champ.factionName}
                          className="w-full h-full rounded-full object-cover scale-[1.08] mix-blend-screen"
                        />
                      ) : (
                        <Shield className="w-9 h-9 sm:w-12 sm:h-12 text-[#E5C17B]/75" />
                      )}
                    </div>
                  </div>

                  {/* HP Readout + Antique-Gold Bar */}
                  <div className="space-y-0.5">
                    <div className="font-mono text-[9.5px] sm:text-[11px] [@media(max-height:540px)]:text-[9px] font-bold text-[#EFE6D5]/95 leading-none">
                      {p.maxHp.toLocaleString('id-ID')} HP
                    </div>
                    <div className="h-1 sm:h-1.5 w-full rounded-full bg-[#2A221B] overflow-hidden">
                      <div className="h-full w-full rounded-full bg-gradient-to-r from-[#A6834B] via-[#D6B170] to-[#F4D98B]" />
                    </div>
                  </div>

                  {/* Champion Name + Player Name + Role Text */}
                  <div className="min-w-0 pt-0.5">
                    <div className="font-gothic text-sm sm:text-xl [@media(max-height:540px)]:text-sm text-[#FFFDF7] leading-tight truncate">
                      {p.championName}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[9.5px] sm:text-xs [@media(max-height:540px)]:text-[9.5px] leading-tight mt-0.5">
                      <span className="text-[#C9BEAE] truncate">{p.playerName}</span>
                      {roleMeta && (
                        <span
                          style={{ color: roleMeta.color }}
                          className="shrink-0 font-condensed font-extrabold uppercase tracking-[0.1em]"
                        >
                          {roleMeta.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Rarity Tag + Stars (+ Quick Change Hero on own card) */}
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className="px-1.5 py-px rounded-[2px] border text-[8px] sm:text-[9.5px] [@media(max-height:540px)]:text-[8px] font-condensed font-extrabold uppercase tracking-[0.1em] shrink-0"
                        style={{
                          borderColor: rarityMeta?.color ?? '#C9A66B',
                          color: rarityMeta?.color ?? '#F4D98B',
                          backgroundColor: 'rgba(20,15,13,0.88)',
                        }}
                      >
                        {rarityMeta?.label ?? 'LEGEND'}
                      </span>
                      <span className="hidden sm:inline [@media(max-height:540px)]:hidden text-[9px] tracking-[1px] text-[#E5C17B] truncate">
                        {'★'.repeat(starCount)}
                      </span>
                    </div>

                    {isMe && (
                      <button
                        type="button"
                        onClick={onOpenChampionSelect}
                        className="px-1.5 py-0.5 rounded-[2px] border border-[#C9A66B]/65 bg-[#241A15]/95 hover:bg-[#38251C] text-[8px] sm:text-[9px] font-condensed font-bold uppercase tracking-wider text-[#F4D98B] cursor-pointer shrink-0 transition"
                      >
                        Ganti
                      </button>
                    )}
                  </div>
                </div>
                </div>

                {/* Molten Fire-Print Sweeping Line (Top to Bottom) */}
                <div
                  style={{ animationDelay: fireDelay }}
                  className="animate-party-fire-line pointer-events-none absolute inset-x-0 z-30 -translate-y-1/2"
                >
                  {/* Soft Crimson-Orange Scorch Trail Above & Below */}
                  <div
                    className="h-10 w-full"
                    style={{
                      background:
                        'linear-gradient(to bottom, transparent 0%, rgba(220,38,38,0.55) 32%, rgba(249,115,22,0.92) 50%, rgba(254,240,138,0.95) 56%, rgba(234,88,12,0.45) 75%, transparent 100%)',
                    }}
                  />
                  {/* Razor-Hot Molten Core Line */}
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2.5px] bg-gradient-to-r from-[#F97316] via-[#FEF9C3] to-[#F97316] shadow-[0_0_14px_#F97316,0_0_24px_#DC2626]" />
                </div>
              </div>
            );
          })}
        </div>

        {/* ============================================================
            BOTTOM CENTERED ACTION BAR (MULAI RAID / SIAP)
            ============================================================ */}
        <div className="shrink-0 flex items-center justify-center gap-2.5 sm:gap-4 pt-0.5">
          {isHost ? (
            <GothicAssetButton
              type="button"
              variant="crimson"
              disabled={!allReady || allPlayers.length === 0}
              onClick={onStartBattle}
              className="w-[240px] sm:w-[340px] [@media(max-height:540px)]:w-[230px] h-11 sm:h-[54px] [@media(max-height:540px)]:h-10 px-8 !font-condensed !font-extrabold text-lg sm:text-2xl [@media(max-height:540px)]:text-base !tracking-[0.2em]"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current text-[#FFFDF7]" />
              <span>{allPlayers.length === 1 ? 'Mulai Raid' : `Mulai Raid (${allPlayers.length}P)`}</span>
            </GothicAssetButton>
          ) : (
            <GothicAssetButton
              type="button"
              variant={me?.ready ? 'obsidian' : 'crimson'}
              onClick={onToggleReady}
              className="w-[240px] sm:w-[320px] [@media(max-height:540px)]:w-[220px] h-11 sm:h-[54px] [@media(max-height:540px)]:h-10 px-8 !font-condensed !font-extrabold text-lg sm:text-2xl [@media(max-height:540px)]:text-base !tracking-[0.2em]"
            >
              {me?.ready ? (
                <>
                  <Check className="w-5 h-5 text-[#86EFAC]" />
                  <span className="text-[#86EFAC]">Siap</span>
                </>
              ) : (
                <span>Siap Raid</span>
              )}
            </GothicAssetButton>
          )}
        </div>
      </main>
    </div>
  );
}
