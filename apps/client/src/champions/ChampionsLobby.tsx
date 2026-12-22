import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Copy,
  Crown,
  Eye,
  Flame,
  Link2,
  Lock,
  LogIn,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  CHAMPION_ROLES,
  CHAMPION_ROLE_META,
  ELEMENT_META,
  RARITY_META,
  type ChampionEncounter,
  type ChampionRarity,
  type ChampionRole,
  type ChampionRoomState,
  type ChampionSkillCard,
  type ChampionsSoloSaveSnapshot,
  type PixelSpriteAsset,
  type PublicChampionRoomListing,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';
import { ScreenOrientationControl } from '../components/ScreenOrientationControl';
import { ChampionsVaultModal } from './ChampionsVaultModal';
import { ChampionsHistoryModal } from './ChampionsHistoryModal';
import type { ChampionsProfile } from './championsProfile';
import { getSkillArtImgStyle } from './skillArtStyle';
import { SkillDescriptionRich } from './SkillDescriptionRich';

interface ChampionsLobbyProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  initialRoomCode?: string;
  roster: ResolvedChampion[];
  encounters: ChampionEncounter[];
  pixelSprites?: PixelSpriteAsset[];
  openRooms: PublicChampionRoomListing[];
  roomsLoading: boolean;
  roomState: ChampionRoomState | null;
  busy: boolean;
  error: string | null;
  savedSession?: { token: string; roomCode: string } | null;
  onRejoinSaved?: () => void;
  onDismissSavedSession?: () => void;
  profile?: ChampionsProfile;
  soloSave?: ChampionsSoloSaveSnapshot | null;
  onResumeSoloSave?: () => void;
  onDeleteSoloSave?: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (encounterId: string, roomPassword?: string) => void;
  onJoinRoom: (roomCode: string, roomPassword?: string, spectate?: boolean) => void;
  onLeaveRoom: () => void;
  onBackToHome: () => void;
  onSelectChampion: (cardId: string) => void;
  onSetRow: (row: 'front' | 'back') => void;
  onSetEncounter: (encounterId: string) => void;
  onSetAscension?: (level: number) => void;
  onSetTurnTimer?: (seconds: number) => void;
  onToggleReady: () => void;
  onStartBattle: () => void;
  onKickPlayer: (seatId: string) => void;
}

const RARITY_BORDER: Record<ChampionRarity, string> = {
  mythic: 'border-[#F43F5E]',
  legendary: 'border-[#FACC15]',
  epic: 'border-[#C084FC]',
};

const DIFFICULTY_BADGE: Record<ChampionEncounter['difficulty'], string> = {
  normal: 'text-[#86EFAC] border-[#86EFAC]/50 bg-[#16291D]',
  hard: 'text-[#FACC15] border-[#FACC15]/50 bg-[#2D2212]',
  nightmare: 'text-[#FCA5A5] border-[#F43F5E]/60 bg-[#2B1215]',
};

export function ChampionsLobby({
  playerName,
  onChangePlayerName,
  initialRoomCode,
  roster,
  encounters,
  pixelSprites = [],
  openRooms,
  roomsLoading,
  roomState,
  busy,
  error,
  savedSession,
  onRejoinSaved,
  onDismissSavedSession,
  profile,
  soloSave,
  onResumeSoloSave,
  onDeleteSoloSave,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onBackToHome,
  onSelectChampion,
  onSetRow,
  onSetEncounter,
  onSetAscension,
  onSetTurnTimer,
  onToggleReady,
  onStartBattle,
  onKickPlayer,
}: ChampionsLobbyProps) {
  const [selectedHubEncounterId, setSelectedHubEncounterId] = useState<string>(
    () => encounters[0]?.id ?? ''
  );
  const [encCategoryFilter, setEncCategoryFilter] = useState<'all' | 'faction' | 'raid_boss'>('all');
  const [encSearch, setEncSearch] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState(
    () => (initialRoomCode ?? '').trim().toUpperCase()
  );
  const [createPassword, setCreatePassword] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<'all' | ChampionRarity>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | ChampionRole>('all');
  const [rowFilter, setRowFilter] = useState<'all' | 'front' | 'back'>('all');
  const [factionFilter, setFactionFilter] = useState<string>('all');
  const [vaultOpen, setVaultOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mobileLobbyTab, setMobileLobbyTab] = useState<'champions' | 'party'>('champions');
  const [mobileHubTab, setMobileHubTab] = useState<'create' | 'join'>('create');

  const factions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of roster) {
      map.set(c.factionId, c.factionName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((c) => {
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      if (roleFilter !== 'all' && c.role !== roleFilter) return false;
      if (rowFilter !== 'all' && c.preferredRow !== rowFilter) return false;
      if (factionFilter !== 'all' && c.factionId !== factionFilter) return false;
      if (q) {
        const match =
          c.name.toLowerCase().includes(q) ||
          c.factionName.toLowerCase().includes(q) ||
          c.element.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [roster, search, rarityFilter, roleFilter, rowFilter, factionFilter]);

  const filteredEncounters = useMemo(() => {
    const q = encSearch.trim().toLowerCase();
    return encounters.filter((enc) => {
      if (encCategoryFilter === 'faction' && enc.category !== 'faction') return false;
      if (encCategoryFilter === 'raid_boss' && enc.category !== 'raid_boss') return false;
      if (q) {
        const hit =
          enc.name.toLowerCase().includes(q) ||
          enc.description.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [encounters, encCategoryFilter, encSearch]);

  const effectiveHubEncId = selectedHubEncounterId || filteredEncounters[0]?.id || encounters[0]?.id || '';

  // ==========================================
  // VIEW 1: ENTRY HUB (CREATE / JOIN 1-6P RAID)
  // ==========================================
  if (!roomState) {
    return (
      <div className="h-[100dvh] lg:min-h-[100dvh] lg:h-auto bg-obsidian-grain text-[#EFE6D5] flex flex-col overflow-hidden lg:overflow-visible">
        <header className="border-b border-[#C9A66B]/35 bg-[#121010]/95 safe-x-pad safe-top-pad champ-ls-hud px-3 sm:px-6 pb-1.5 sm:py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-sm border border-[#A6834B]/50 bg-[#1B1615] hover:border-[#C9A66B] text-[11px] sm:text-xs font-display uppercase tracking-wider text-[#EFE6D5] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#C9A66B]" />
              <span className="hidden sm:inline">Beranda</span>
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                <CrimsonStar className="w-3 h-3" />
                <span>Vault Deckbuilder Co-op · 1–6 Players</span>
              </div>
              <h1 className="font-gothic text-lg sm:text-3xl text-[#FFFDF7] leading-none truncate">
                Champions Raid Vilia
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ScreenOrientationControl />
            {profile && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-sm border border-[#A6834B]/55 bg-[#1B1615] hover:border-[#F4D98B] text-[10px] sm:text-xs font-display uppercase tracking-wider text-[#FDE047] cursor-pointer"
                title="Hall of Fame"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hall of Fame</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setVaultOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-sm border border-[#C9A66B]/70 bg-[#261A18] hover:bg-[#3A2320] text-[10px] sm:text-xs font-display uppercase tracking-wider text-[#F4D98B] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Vault Champions</span>
              <span className="sm:hidden">Vault</span>
              <span>({roster.length})</span>
            </button>
          </div>
        </header>

        {historyOpen && profile && (
          <ChampionsHistoryModal
            profile={profile}
            onClose={() => setHistoryOpen(false)}
          />
        )}

        {vaultOpen && (
          <ChampionsVaultModal
            roster={roster}
            encounters={encounters}
            pixelSprites={pixelSprites}
            onClose={() => setVaultOpen(false)}
          />
        )}

        <main className="champ-ls-hub-gap flex-1 min-h-0 max-w-6xl w-full mx-auto safe-x-pad safe-bottom-pad p-2 sm:p-5 flex flex-col gap-2 sm:gap-4 overflow-hidden lg:overflow-visible">
          {error && (
            <div className="rounded-sm border border-[#F43F5E]/70 bg-[#2A1315] px-4 py-2.5 text-xs text-[#FECACA]">
              {error}
            </div>
          )}

          {soloSave && onResumeSoloSave && (
            <div className="grimoire-frame rounded-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-[#4ADE80]/60 bg-[#121F18]/95">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[10px] font-display uppercase tracking-[0.2em] text-[#86EFAC]">
                  Saved Solo Run
                </div>
                <p className="text-xs text-[#EFE6D5]/90 truncate">
                  {soloSave.encounterName} ·{' '}
                  <span className="font-mono text-[#F4D98B]">
                    Stage {soloSave.expedition.currentStage}/{soloSave.expedition.totalStages}
                  </span>{' '}
                  · {soloSave.player.championName}
                  {soloSave.ascensionLevel > 0 ? ` · ASC ${soloSave.ascensionLevel}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onResumeSoloSave}
                  className="rounded-sm bg-[#184B32] border border-[#4ADE80]/75 hover:bg-[#206040] text-[#FFFDF7] font-display text-[11px] uppercase tracking-wider px-3.5 py-1.5 cursor-pointer disabled:opacity-50"
                >
                  Lanjutkan
                </button>
                {onDeleteSoloSave && (
                  <button
                    type="button"
                    onClick={onDeleteSoloSave}
                    className="rounded-sm border border-[#3C332B] bg-[#161312] hover:bg-[#241E1C] text-[11px] text-[#D9D2C5]/80 hover:text-[#FCA5A5] px-2.5 py-1.5 cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          )}

          {savedSession && onRejoinSaved && (
            <div className="grimoire-frame rounded-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-[#C9A66B]/70 bg-[#211A14]/95">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[10px] font-display uppercase tracking-[0.2em] text-[#F4D98B]">
                  Sesi Ekspedisi Aktif
                </div>
                <p className="text-xs text-[#EFE6D5]/90 truncate">
                  Kursi Anda di Room{' '}
                  <span className="font-mono font-bold text-[#FACC15]">
                    {savedSession.roomCode}
                  </span>{' '}
                  masih tersimpan (batas sambung ulang 180 detik).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRejoinSaved}
                  className="rounded-sm bg-[#7E2422] border border-[#C9A66B]/80 hover:bg-[#962B28] text-[#FFFDF7] font-display text-[11px] uppercase tracking-wider px-3.5 py-1.5 cursor-pointer disabled:opacity-50"
                >
                  Gabung Ulang
                </button>
                {onDismissSavedSession && (
                  <button
                    type="button"
                    onClick={onDismissSavedSession}
                    className="rounded-sm border border-[#3C332B] bg-[#161312] hover:bg-[#241E1C] text-[11px] text-[#D9D2C5]/80 hover:text-[#FFFDF7] px-2.5 py-1.5 cursor-pointer"
                  >
                    Tutup
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="champ-ls-panel grimoire-dialog p-2.5 sm:p-4 flex flex-row items-center justify-between gap-2 sm:gap-3 shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
                Explorer Identity
              </div>
              <p className="champ-ls-hide font-quill italic text-sm text-[#EFE6D5]/80">
                Gunakan Champion Mythic, Legendary &amp; Epic dari Vault dalam formasi Baris Depan &amp; Belakang.
              </p>
            </div>
            <input
              type="text"
              value={playerName}
              maxLength={24}
              onChange={(e) => onChangePlayerName(e.target.value)}
              placeholder="Nama Pemain..."
              className="w-44 sm:w-64 shrink-0 rounded-sm bg-[#121010] border border-[#A6834B]/60 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm text-[#FFFDF7] focus:outline-none focus:border-[#F4D98B]"
            />
          </div>

          {/* Mobile Hub Tab Switcher (< md) */}
          <div className="md:hidden shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileHubTab('create')}
              className={`flex-1 py-1.5 rounded-sm border text-[10.5px] font-display uppercase tracking-wider cursor-pointer ${
                mobileHubTab === 'create'
                  ? 'border-[#F4D98B] bg-[#2E1F14] text-[#FFFDF7]'
                  : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
              }`}
            >
              Create Expedition
            </button>
            <button
              type="button"
              onClick={() => setMobileHubTab('join')}
              className={`flex-1 py-1.5 rounded-sm border text-[10.5px] font-display uppercase tracking-wider cursor-pointer ${
                mobileHubTab === 'join'
                  ? 'border-[#F4D98B] bg-[#2E1F14] text-[#FFFDF7]'
                  : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
              }`}
            >
              Join Raid ({openRooms.length})
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-2.5 sm:gap-4">
            {/* Create Expedition Room */}
            <section
              className={`${
                mobileHubTab === 'create' ? 'flex' : 'hidden md:flex'
              } champ-ls-panel flex-1 min-h-0 flex-col md:col-span-7 grimoire-dialog p-2.5 sm:p-4 gap-2 sm:gap-3 overflow-hidden`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-[#C9A66B]" />
                  <h2 className="font-display text-base uppercase tracking-[0.15em] text-[#FFFDF7]">
                    Create New Expedition (1–6P)
                  </h2>
                </div>
                <span className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                  Solo / Co-op
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={encSearch}
                    onChange={(e) => setEncSearch(e.target.value)}
                    placeholder="Cari ekspedisi faksi atau Raid Boss..."
                    className="w-full rounded-sm bg-[#121010] border border-[#3C332B] pl-8 pr-2.5 py-1.5 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {([
                    { id: 'all', label: `Semua (${encounters.length})` },
                    { id: 'faction', label: 'Ekspedisi Faksi' },
                    { id: 'raid_boss', label: 'Raid Boss' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setEncCategoryFilter(tab.id)}
                      className={`px-2.5 py-1.5 rounded-sm text-[10px] font-display uppercase tracking-wider border cursor-pointer ${
                        encCategoryFilter === tab.id
                          ? 'border-[#C9A66B] bg-[#551414] text-[#FFFDF7]'
                          : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="champ-ls-scroll-list space-y-1.5 sm:space-y-2 max-h-80 overflow-y-auto slim-scroll pr-1">
                {filteredEncounters.map((enc) => {
                  const active = enc.id === effectiveHubEncId;
                  const isBossRaid = enc.category === 'raid_boss';
                  return (
                    <button
                      key={enc.id}
                      type="button"
                      onClick={() => setSelectedHubEncounterId(enc.id)}
                      className={`w-full text-left px-2.5 py-2 sm:p-3 rounded-sm border transition cursor-pointer flex items-center sm:items-start gap-2.5 sm:gap-3 ${
                        active
                          ? 'border-[#C9A66B] bg-[#241918] shadow-[0_0_20px_rgba(201,166,107,0.16)]'
                          : isBossRaid
                            ? 'border-[#7E2422]/60 bg-[#1B1112] hover:border-[#F43F5E]'
                            : 'border-[#3C332B] bg-[#161312] hover:border-[#A6834B]/60'
                      }`}
                    >
                      {enc.emblemUrl && (
                        <img
                          src={enc.emblemUrl}
                          alt={enc.name}
                          className="w-9 h-9 rounded-full object-cover border border-[#C9A66B]/50 shrink-0 mt-0.5"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-gothic text-lg sm:text-xl text-[#FFFDF7] truncate">
                            {enc.name}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isBossRaid && (
                              <span className="text-[8px] font-display uppercase px-1.5 py-0.5 rounded-sm bg-[#450A0A] border border-[#F43F5E] text-[#FECACA]">
                                Boss Eksklusif
                              </span>
                            )}
                            <span
                              className={`text-[9px] font-display uppercase tracking-wider px-2 py-0.5 rounded-sm border ${DIFFICULTY_BADGE[enc.difficulty]}`}
                            >
                              {enc.difficulty}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm border border-[#C9A66B]/40 bg-[#1B1612] text-[#F4D98B]">
                              {enc.expeditionConfig?.totalStages ??
                                (enc.category === 'raid_boss' ? 20 : 22)}{' '}
                              Stage Roguelike
                            </span>
                            <span className="text-[10px] font-mono text-[#C9A66B]/80">
                              {enc.waves.length} Wave
                            </span>
                          </div>
                        </div>
                        <p className="champ-ls-hide mt-1 font-quill italic text-xs text-[#EFE6D5]/75 line-clamp-2">
                          {enc.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative sm:w-56">
                  <Lock className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={createPassword}
                    maxLength={64}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Password Room (Opsional)"
                    className="w-full rounded-sm bg-[#121010] border border-[#3C332B] pl-8 pr-2.5 py-2.5 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !effectiveHubEncId || roster.length === 0}
                  onClick={() => onCreateRoom(effectiveHubEncId, createPassword)}
                  className="flex-1 wax-seal-btn py-2.5 rounded-sm font-display text-sm uppercase tracking-[0.18em] text-[#FFFDF7] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Swords className="w-4 h-4 text-[#F4D98B]" />
                  {busy ? 'Membuat Ruang Raid...' : 'Buat Ruang Champions Raid'}
                </button>
              </div>
            </section>

            {/* Join Room */}
            <section
              className={`${
                mobileHubTab === 'join' ? 'flex' : 'hidden md:flex'
              } champ-ls-panel flex-1 min-h-0 md:col-span-5 grimoire-dialog p-2.5 sm:p-4 flex-col gap-2 sm:gap-3 overflow-hidden`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LogIn className="w-5 h-5 text-[#C9A66B]" />
                  <h2 className="font-display text-base uppercase tracking-[0.15em] text-[#FFFDF7]">
                    Join Raid
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  disabled={roomsLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#A6834B]/40 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#C9A66B] cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${roomsLoading ? 'animate-spin' : ''}`} />
                  Segarkan
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCodeInput.trim()) {
                    onJoinRoom(joinCodeInput.trim(), joinPassword);
                  }
                }}
                className="space-y-2"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    maxLength={8}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Kode Ruang (mis. AB12CD)"
                    className="flex-1 rounded-sm bg-[#121010] border border-[#A6834B]/55 px-3 py-2 text-xs font-mono uppercase tracking-widest text-[#FFFDF7]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !joinCodeInput.trim()}
                    className="px-4 py-2 rounded-sm border border-[#C9A66B] bg-[#551414] hover:bg-[#7E2422] font-display text-xs uppercase tracking-wider text-[#FFFDF7] cursor-pointer disabled:opacity-50"
                  >
                    Masuk
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-3 h-3 text-[#C9A66B]/80 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={joinPassword}
                    maxLength={64}
                    onChange={(e) => setJoinPassword(e.target.value)}
                    placeholder="Password room jika terkunci (opsional)"
                    className="w-full rounded-sm bg-[#121010] border border-[#3C332B] pl-7 pr-2.5 py-1.5 text-[11px] text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
              </form>

              <FiligreeDivider />

              <div className="flex-1 space-y-2 max-h-72 overflow-y-auto slim-scroll">
                <div className="text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]/85">
                  Active Raid Rooms ({openRooms.length})
                </div>
                {openRooms.length === 0 ? (
                  <div className="py-8 text-center font-quill italic text-sm text-[#EFE6D5]/55 border border-dashed border-[#3C332B] rounded-sm">
                    Belum ada ruang Raid terbuka. Buat ruang baru untuk bermain solo atau ajak 2–6 teman!
                  </div>
                ) : (
                  openRooms.map((r) => (
                    <div
                      key={r.roomId}
                      className="p-3 rounded-sm border border-[#A6834B]/35 bg-[#161312] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#F4D98B]">
                            {r.roomCode}
                          </span>
                          {(r.ascensionLevel ?? 0) > 0 && (
                            <span className="px-1 py-px rounded-sm border border-[#FACC15]/50 bg-[#2A1F0D] text-[8.5px] font-mono text-[#FDE047]">
                              ASC {r.ascensionLevel}
                            </span>
                          )}
                          {r.hasPassword && (
                            <span
                              title="Room terkunci password"
                              className="inline-flex items-center gap-0.5 px-1 py-px rounded-sm border border-[#F59E0B]/55 bg-[#2A1D0D] text-[8.5px] font-display uppercase text-[#FCD34D]"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Lock
                            </span>
                          )}
                          <span className="text-xs font-semibold text-[#FFFDF7] truncate">
                            {r.hostName}
                          </span>
                        </div>
                        <div className="text-[11px] font-quill italic text-[#EFE6D5]/70 truncate">
                          {r.encounterName} · {r.playerCount}/{r.maxClients} Pemain
                          {r.allowSpectate ? ' · Sedang Berjalan' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (r.hasPassword && !joinPassword.trim()) {
                            setJoinCodeInput(r.roomId);
                            return;
                          }
                          onJoinRoom(r.roomId, joinPassword, Boolean(r.allowSpectate));
                        }}
                        className={`px-3 py-1.5 rounded-sm border text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                          r.allowSpectate
                            ? 'bg-[#172836] hover:bg-[#213B50] border-[#60A5FA]/65 text-[#DBEAFE]'
                            : 'bg-[#6A1B1A] hover:bg-[#7E2422] border-[#C9A66B]/60'
                        }`}
                      >
                        {r.allowSpectate && <Eye className="w-3 h-3" />}
                        {r.hasPassword && !joinPassword.trim()
                          ? 'Isi Pass'
                          : r.allowSpectate
                            ? 'Tonton'
                            : 'Gabung'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // VIEW 2: IN-ROOM LOBBY (CHAMPION PICK + FORMATION)
  // ==========================================
  const me = roomState.players[roomState.viewerSeatId];
  const isHost = Boolean(me?.isHost);
  const selectedChampion = roster.find((c) => c.cardId === me?.championCardId);
  const allPlayers = roomState.playerOrder
    .map((id) => roomState.players[id])
    .filter(Boolean);
  const frontPlayers = allPlayers.filter((p) => p.row === 'front');
  const backPlayers = allPlayers.filter((p) => p.row === 'back');
  const allReady = allPlayers.every((p) => p.isHost || p.ready);

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(roomState.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyLink = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/champions?room=${roomState.roomCode}`
        : roomState.roomCode;
    void navigator.clipboard?.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1800);
  };

  return (
    <div className="h-[100dvh] bg-obsidian-grain text-[#EFE6D5] flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 border-b border-[#C9A66B]/35 bg-[#121010]/95 safe-x-pad safe-top-pad champ-ls-hud px-2.5 sm:px-4 pb-1.5 sm:py-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-sm border border-[#551414] bg-[#221213] hover:bg-[#3A1718] text-[10px] sm:text-xs font-display uppercase tracking-wider text-[#FCA5A5] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
          <div className="min-w-0">
            <div className="hidden sm:block champ-ls-hide text-[10px] font-display uppercase tracking-[0.2em] text-[#C9A66B]">
              Champions Raid · Formation Lobby ({allPlayers.length}/6)
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-gothic text-base sm:text-xl text-[#FFFDF7] truncate">
                {roomState.encounterName}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-sm border border-[#C9A66B]/55 bg-[#1D1615] text-[10px] sm:text-[11px] font-mono text-[#F4D98B] cursor-pointer shrink-0"
                title="Salin kode room"
              >
                {roomState.roomCode}
                {copied ? <Check className="w-3 h-3 text-[#86EFAC]" /> : <Copy className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-sm border border-[#A6834B]/45 bg-[#171312] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#EFE6D5] cursor-pointer shrink-0"
                title="Salin link undangan langsung ke room"
              >
                {linkCopied ? (
                  <Check className="w-3 h-3 text-[#86EFAC]" />
                ) : (
                  <Link2 className="w-3 h-3 text-[#C9A66B]" />
                )}
                <span className="hidden sm:inline">
                  {linkCopied ? 'Tersalin' : 'Salin Link'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ScreenOrientationControl />
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-sm border border-[#C9A66B]/70 bg-[#261A18] hover:bg-[#3A2320] text-[10px] sm:text-xs font-display uppercase tracking-wider text-[#F4D98B] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Vault</span>
          </button>
          {!isHost && me && (
            <button
              type="button"
              onClick={onToggleReady}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-sm border font-display text-[10px] sm:text-xs uppercase tracking-wider cursor-pointer ${
                me.ready
                  ? 'border-[#86EFAC] bg-[#163022] text-[#86EFAC]'
                  : 'border-[#C9A66B] bg-[#261918] text-[#FFFDF7]'
              }`}
            >
              {me.ready ? 'Siap ✓' : 'Siap'}
            </button>
          )}
          {isHost && (
            <button
              type="button"
              disabled={!allReady || allPlayers.length === 0}
              onClick={onStartBattle}
              className="wax-seal-btn px-3 sm:px-5 py-1.5 sm:py-2 rounded-sm font-display text-[10px] sm:text-xs uppercase tracking-[0.12em] sm:tracking-[0.16em] text-[#FFFDF7] flex items-center gap-1.5 sm:gap-2 cursor-pointer disabled:opacity-45"
            >
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current text-[#F4D98B]" />
              <span className="sm:hidden">Mulai</span>
              <span className="hidden sm:inline">
                {allPlayers.length === 1 ? 'Mulai Solo Raid' : `Mulai Raid (${allPlayers.length}P)`}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile-only Tab Switcher (< lg) */}
      <div className="lg:hidden shrink-0 border-b border-[#C9A66B]/30 bg-[#141110] safe-x-pad px-2.5 py-1.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMobileLobbyTab('champions')}
          className={`flex-1 py-1.5 rounded-sm border text-[10.5px] font-display uppercase tracking-wider cursor-pointer ${
            mobileLobbyTab === 'champions'
              ? 'border-[#F4D98B] bg-[#2E1F14] text-[#FFFDF7]'
              : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
          }`}
        >
          Pilih Champion ({filteredRoster.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileLobbyTab('party')}
          className={`flex-1 py-1.5 rounded-sm border text-[10.5px] font-display uppercase tracking-wider cursor-pointer ${
            mobileLobbyTab === 'party'
              ? 'border-[#F4D98B] bg-[#2E1F14] text-[#FFFDF7]'
              : 'border-[#3C332B] bg-[#181413] text-[#EFE6D5]/70'
          }`}
        >
          Formasi &amp; Ekspedisi ({allPlayers.length}/6)
        </button>
      </div>

      {error && (
        <div className="shrink-0 mx-3 sm:mx-4 mt-2 rounded-sm border border-[#F43F5E]/70 bg-[#2A1315] px-3 py-1.5 text-xs text-[#FECACA]">
          {error}
        </div>
      )}

      {/* Main Grid */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 sm:gap-3 safe-x-pad p-2.5 sm:p-4 overflow-hidden">
        {/* LEFT (8 cols): Vault Champion Picker + Selected Deck Preview */}
        <div
          className={`${
            mobileLobbyTab === 'champions' ? 'flex' : 'hidden lg:flex'
          } flex-1 lg:col-span-8 min-h-0 flex-col gap-2.5 sm:gap-3`}
        >
          {/* Filters */}
          <div className="champ-ls-panel shrink-0 grimoire-dialog p-2 sm:p-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="champ-ls-nowrap-row w-full flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-[140px] shrink-0">
              <Search className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Champion Mythic / Legendary / Epic..."
                className="w-full rounded-sm bg-[#121010] border border-[#3C332B] pl-8 pr-2.5 py-1.5 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            <div className="flex items-center gap-1">
              {(['all', 'mythic', 'legendary', 'epic'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`px-2 py-1 rounded-sm text-[10px] font-display uppercase tracking-wider border cursor-pointer ${
                    rarityFilter === r
                      ? 'border-[#C9A66B] bg-[#551414] text-[#FFFDF7]'
                      : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                  }`}
                >
                  {r === 'all' ? 'Semua' : RARITY_META[r].label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {([
                { id: 'all', label: 'Semua Baris' },
                { id: 'front', label: 'Depan' },
                { id: 'back', label: 'Belakang' },
              ] as const).map((rf) => (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setRowFilter(rf.id)}
                  className={`px-2 py-1 rounded-sm text-[10px] font-display uppercase tracking-wider border cursor-pointer ${
                    rowFilter === rf.id
                      ? 'border-[#C9A66B] bg-[#2D2118] text-[#F4D98B]'
                      : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                  }`}
                >
                  {rf.label}
                </button>
              ))}
            </div>

            <select
              value={factionFilter}
              onChange={(e) => setFactionFilter(e.target.value)}
              className="shrink-0 rounded-sm bg-[#121010] border border-[#3C332B] px-2 py-1.5 text-[11px] text-[#EFE6D5] max-w-[160px]"
            >
              <option value="all">Semua Faksi</option>
              {factions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            </div>

            <div className="champ-ls-nowrap-row w-full flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className={`shrink-0 px-2 py-0.5 rounded-sm text-[9px] font-display uppercase border cursor-pointer ${
                  roleFilter === 'all'
                    ? 'border-[#C9A66B] bg-[#551414] text-[#FFFDF7]'
                    : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                }`}
              >
                Semua Role
              </button>
              {CHAMPION_ROLES.map((rId) => {
                const rm = CHAMPION_ROLE_META[rId];
                const active = roleFilter === rId;
                return (
                  <button
                    key={rId}
                    type="button"
                    onClick={() => setRoleFilter(rId)}
                    style={{
                      borderColor: active ? rm.color : undefined,
                      color: active ? rm.color : undefined,
                    }}
                    className={`shrink-0 px-2 py-0.5 rounded-sm text-[9px] font-display uppercase border cursor-pointer ${
                      active ? 'bg-[#211A19]' : 'border-[#3C332B] bg-[#161312] text-[#D9D2C5]/75'
                    }`}
                  >
                    {rm.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid of Vault Champions */}
          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
              {filteredRoster.map((champ) => {
                const isSelected = me?.championCardId === champ.cardId;
                const elColor = ELEMENT_META[champ.element]?.color ?? '#C9A66B';
                const roleMeta = CHAMPION_ROLE_META[champ.role];
                return (
                  <button
                    key={champ.cardId}
                    type="button"
                    onClick={() => onSelectChampion(champ.cardId)}
                    className={`group relative rounded-sm border-2 bg-[#161312] overflow-hidden text-left transition cursor-pointer flex flex-col ${
                      isSelected
                        ? 'border-[#FFFDF7] ring-2 ring-[#C9A66B] scale-[1.01]'
                        : `${RARITY_BORDER[champ.rarity]} opacity-90 hover:opacity-100`
                    }`}
                  >
                    <div className="champ-ls-roster-art relative h-32 bg-[#0F0D0D] overflow-hidden">
                      {champ.artUrl ? (
                        <img
                          src={champ.artUrl}
                          alt={champ.name}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#C9A66B]/30">
                          <Swords className="w-8 h-8" />
                        </div>
                      )}
                      <div className="absolute top-1 left-1 flex items-center gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded-sm bg-black/80 border text-[8px] font-display uppercase tracking-wider"
                          style={{
                            borderColor: RARITY_META[champ.rarity].color,
                            color: RARITY_META[champ.rarity].color,
                          }}
                        >
                          {RARITY_META[champ.rarity].label}
                        </span>
                      </div>
                      <span
                        className={`absolute top-1 right-1 px-1.5 py-0.5 rounded-sm text-[8px] font-display uppercase ${
                          champ.preferredRow === 'front'
                            ? 'bg-[#551414]/90 text-[#FECACA] border border-[#E06D6B]/50'
                            : 'bg-[#172838]/90 text-[#BAE6FD] border border-[#60A5FA]/50'
                        }`}
                      >
                        {champ.preferredRow === 'front' ? 'Depan' : 'Belakang'}
                      </span>
                      <span
                        style={{ borderColor: roleMeta.color, color: roleMeta.color }}
                        className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-sm bg-black/85 border text-[8px] font-display uppercase"
                      >
                        {roleMeta.label}
                        {champ.subRole && champ.subRole !== champ.role
                          ? ` / ${CHAMPION_ROLE_META[champ.subRole].label}`
                          : ''}
                      </span>
                      {champ.isCustomized && (
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded-sm bg-[#291F10]/90 border border-[#F4D98B]/60 text-[8px] font-display text-[#F4D98B]">
                          Kustom
                        </span>
                      )}
                    </div>
                    <div className="p-2 space-y-1">
                      <div className="font-gothic text-sm text-[#FFFDF7] leading-tight truncate">
                        {champ.name}
                      </div>
                      <div
                        className="text-[9px] font-display uppercase tracking-wider truncate"
                        style={{ color: elColor }}
                      >
                        {champ.factionName}
                      </div>
                      <div className="flex items-center justify-between text-[9px] font-mono text-[#EFE6D5]/80 pt-0.5 border-t border-white/10">
                        <span>{champ.maxHp.toLocaleString('id-ID')} HP</span>
                        <span>PWR {champ.power}</span>
                        <span className="text-[#F4D98B]">{champ.maxEnergy} EN</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Champion Skill Deck Preview */}
          {selectedChampion && (
            <div className="champ-ls-hide shrink-0 grimoire-dialog p-2 sm:p-3 space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-gothic text-lg text-[#FFFDF7]">
                    {selectedChampion.name}
                  </span>
                  <span className="ml-2 text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                    Pasif: {selectedChampion.passiveName}
                  </span>
                </div>
                <span className="font-quill italic text-xs text-[#EFE6D5]/75">
                  {selectedChampion.passiveDesc}
                </span>
              </div>
              <div className="overflow-x-auto slim-scroll pb-1">
                <div className="flex items-stretch gap-2 w-max">
                  {selectedChampion.skillCards.map((sc: ChampionSkillCard) => (
                    <div
                      key={sc.id}
                      className="w-52 shrink-0 rounded-sm border border-[#A6834B]/55 bg-[#161312] p-2 space-y-1.5"
                    >
                      <div className="flex items-start gap-2">
                        {sc.artUrl && (
                          <div className="w-14 h-16 rounded-sm overflow-hidden border border-[#C9A66B]/45 bg-[#0D0B0B] shrink-0">
                            <img
                              src={sc.artUrl}
                              alt={sc.name}
                              style={getSkillArtImgStyle(sc)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-[11px] font-bold text-[#FFFDF7] truncate">
                              {sc.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-full bg-[#551414] border border-[#C9A66B]/60 font-mono text-[10px] text-[#F4D98B] shrink-0">
                              {sc.energyCost} EN
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[9px] font-display uppercase tracking-wider text-[#C9A66B]">
                            <span>{sc.category}</span>
                            <span>· x{sc.copiesInDeck ?? 1}</span>
                            {sc.pierceFrontRow && (
                              <span className="text-[#93C5FD]">· Tembus</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <SkillDescriptionRich
                        card={sc}
                        role={selectedChampion.role}
                        className="text-[10px] text-[#EFE6D5]/85 line-clamp-3 leading-snug"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT (4 cols): Party Formation (Front & Back Row) + Encounter Selector */}
        <div
          className={`${
            mobileLobbyTab === 'party' ? 'flex' : 'hidden lg:flex'
          } flex-1 lg:col-span-4 min-h-0 flex-col gap-3 overflow-y-auto slim-scroll`}
        >
          {/* Encounter Switcher */}
          <div className="grimoire-dialog p-3.5 space-y-2 shrink-0">
            <div className="text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]">
              Expedition Stage
            </div>
            {isHost ? (
              <select
                value={roomState.encounterId}
                onChange={(e) => onSetEncounter(e.target.value)}
                className="w-full rounded-sm bg-[#121010] border border-[#C9A66B]/60 px-2.5 py-2 text-xs text-[#FFFDF7]"
              >
                {encounters.map((enc) => (
                  <option key={enc.id} value={enc.id}>
                    {enc.name} ({enc.difficulty.toUpperCase()} · {enc.waves.length} Wave)
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-sm font-gothic text-[#FFFDF7]">
                {roomState.encounterName} ({roomState.totalWaves} Wave)
              </div>
            )}

            {/* Ascension & Anti-AFK Timer */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#C9A66B]/20">
              <div className="space-y-1">
                <div className="text-[9px] font-display uppercase tracking-wider text-[#FDE047] flex items-center gap-1">
                  <Crown className="w-3 h-3" /> Ascension
                </div>
                {isHost && onSetAscension ? (
                  <select
                    value={roomState.ascensionLevel ?? 0}
                    onChange={(e) => onSetAscension(Number(e.target.value))}
                    className="w-full rounded-sm bg-[#121010] border border-[#C9A66B]/45 px-2 py-1 text-[11px] font-mono text-[#FDE047]"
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
                  <div className="text-[11px] font-mono text-[#FDE047]">
                    Lv.{roomState.ascensionLevel ?? 0}
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <div className="text-[9px] font-display uppercase tracking-wider text-[#93C5FD] flex items-center gap-1">
                  <Timer className="w-3 h-3" /> Anti-AFK
                </div>
                {isHost && onSetTurnTimer ? (
                  <select
                    value={roomState.turnTimerSeconds ?? 0}
                    onChange={(e) => onSetTurnTimer(Number(e.target.value))}
                    className="w-full rounded-sm bg-[#121010] border border-[#60A5FA]/45 px-2 py-1 text-[11px] font-mono text-[#DBEAFE]"
                  >
                    <option value={0}>Mati</option>
                    <option value={60}>60 Detik</option>
                    <option value={90}>90 Detik</option>
                  </select>
                ) : (
                  <div className="text-[11px] font-mono text-[#DBEAFE]">
                    {(roomState.turnTimerSeconds ?? 0) > 0
                      ? `${roomState.turnTimerSeconds}s`
                      : 'Mati'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Party Formation (Back Row | Front Row) */}
          <div className="flex-1 grimoire-dialog p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B]">
                Formasi Party ({allPlayers.length}/6 Pemain)
              </div>
              {me?.allowRowSwap && (
                <button
                  type="button"
                  onClick={() => onSetRow(me.row === 'front' ? 'back' : 'front')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#C9A66B]/60 bg-[#241A15] hover:bg-[#33231C] text-[10px] font-display uppercase text-[#F4D98B] cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  Pindah Baris
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Back Row Column */}
              <div className="rounded-sm border border-[#60A5FA]/40 bg-[#131820]/80 p-2 space-y-2">
                <div className="flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-[#93C5FD]">
                  <Wand2 className="w-3 h-3" />
                  Baris Belakang ({backPlayers.length})
                </div>
                {backPlayers.length === 0 ? (
                  <div className="text-[10px] font-quill italic text-[#EFE6D5]/45 py-4 text-center">
                    Kosong
                  </div>
                ) : (
                  backPlayers.map((p) => (
                    <div
                      key={p.seatId}
                      className="rounded-sm border border-[#3B4C61] bg-[#171C24] p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-[#FFFDF7] truncate flex items-center gap-1">
                          {p.isHost && <Crown className="w-3 h-3 text-[#FACC15] shrink-0" />}
                          {p.playerName}
                        </span>
                        {isHost && p.seatId !== me?.seatId && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.seatId)}
                            className="text-[#FCA5A5] hover:text-white cursor-pointer"
                            title="Keluarkan pemain"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] font-gothic text-[#93C5FD] truncate">
                        {p.championName}
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-[#EFE6D5]/70">
                        <span>{p.maxHp.toLocaleString('id-ID')} HP</span>
                        <span
                          className={
                            !p.connected
                              ? 'text-[#F59E0B] font-semibold'
                              : p.ready
                                ? 'text-[#86EFAC]'
                                : 'text-[#FACC15]'
                          }
                        >
                          {!p.connected ? 'Offline' : p.isHost ? 'Host' : p.ready ? 'Siap' : 'Menunggu'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Front Row Column */}
              <div className="rounded-sm border border-[#E06D6B]/45 bg-[#201314]/80 p-2 space-y-2">
                <div className="flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-[#FCA5A5]">
                  <Shield className="w-3 h-3" />
                  Frontline ({frontPlayers.length})
                </div>
                {frontPlayers.length === 0 ? (
                  <div className="text-[10px] font-quill italic text-[#EFE6D5]/45 py-4 text-center">
                    Kosong
                  </div>
                ) : (
                  frontPlayers.map((p) => (
                    <div
                      key={p.seatId}
                      className="rounded-sm border border-[#6E3030] bg-[#241617] p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-[#FFFDF7] truncate flex items-center gap-1">
                          {p.isHost && <Crown className="w-3 h-3 text-[#FACC15] shrink-0" />}
                          {p.playerName}
                        </span>
                        {isHost && p.seatId !== me?.seatId && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.seatId)}
                            className="text-[#FCA5A5] hover:text-white cursor-pointer"
                            title="Keluarkan pemain"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] font-gothic text-[#FCA5A5] truncate">
                        {p.championName}
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-[#EFE6D5]/70">
                        <span>{p.maxHp.toLocaleString('id-ID')} HP</span>
                        <span
                          className={
                            !p.connected
                              ? 'text-[#F59E0B] font-semibold'
                              : p.ready
                                ? 'text-[#86EFAC]'
                                : 'text-[#FACC15]'
                          }
                        >
                          {!p.connected ? 'Offline' : p.isHost ? 'Host' : p.ready ? 'Siap' : 'Menunggu'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-sm border border-[#A6834B]/30 bg-[#151211] p-2.5 text-[11px] font-quill italic text-[#EFE6D5]/75 space-y-1">
              <div className="flex items-center gap-1.5 font-display not-italic text-[9px] uppercase tracking-wider text-[#C9A66B]">
                <Flame className="w-3 h-3" />
                Aturan Formasi Baris
              </div>
              <p>
                Champion <strong>Baris Depan</strong> menahan serangan jarak dekat musuh sebelum Baris Belakang dapat disentuh. Champion <strong>Baris Belakang</strong> umumnya memiliki serangan <em>Tembus Baris</em>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {vaultOpen && (
        <ChampionsVaultModal
          roster={roster}
          encounters={encounters}
          pixelSprites={pixelSprites}
          selectedCardId={me?.championCardId}
          canSelectChampion={true}
          onSelectChampion={onSelectChampion}
          onClose={() => setVaultOpen(false)}
        />
      )}
    </div>
  );
}
