import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Bot,
  ChevronRight,
  Eye,
  FileText,
  Flame,
  GraduationCap,
  LockKeyhole,
  LogIn,
  Maximize2,
  Pencil,
  Play,
  PlusCircle,
  RefreshCw,
  Settings,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { FactionDefinition, UiSettings } from '@aetherboard/shared';
import {
  CrimsonStar,
  FiligreeDivider,
  LancetArchBackdrop,
  TowerCrest,
} from './GothicOrnaments';
import {
  enterFullscreenLandscape,
  isTouchDevice,
} from '../utils/fullscreen';
import { loadPlayerProfile, getPlayerRankProgress } from '../utils/playerProfile';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { useGameSettings } from '../utils/gameSettings';
import type { CampaignBattleLaunchOptions } from './CampaignModal';
import { loadCampaignProgress } from '../data/campaign';

const TutorialOverlay = lazy(() =>
  import('./TutorialOverlay').then((m) => ({ default: m.TutorialOverlay }))
);
const PlayerProfileModal = lazy(() =>
  import('./PlayerProfileModal').then((m) => ({ default: m.PlayerProfileModal }))
);
const CampaignModal = lazy(() =>
  import('./CampaignModal').then((m) => ({ default: m.CampaignModal }))
);
const VaultCardModal = lazy(() =>
  import('./VaultCardModal').then((m) => ({ default: m.VaultCardModal }))
);
const CodexModal = lazy(() =>
  import('./CodexModal').then((m) => ({ default: m.CodexModal }))
);
const PatchNotesModal = lazy(() =>
  import('./PatchNotesModal').then((m) => ({ default: m.PatchNotesModal }))
);
const GameSettingsModal = lazy(() =>
  import('./GameSettingsModal').then((m) => ({ default: m.GameSettingsModal }))
);

interface ListedRoom {
  roomCode: string;
  hostName: string;
  mode: 'duel' | 'conquest';
  maxSeats: number;
  playerCount: number;
  allOfOne: boolean;
  hasPassword: boolean;
}

interface GuestEntryProps {
  initialName: string;
  initialRoomCode: string;
  loading: boolean;
  error: string | null;
  savedSession?: { token: string; roomCode: string } | null;
  onCreateOnline: (
    name: string,
    maxSeats: number,
    allOfOne: boolean,
    enableThereIsNoGod?: boolean,
    roomPassword?: string
  ) => void;
  onCreateVsBot: (
    name: string,
    maxSeats: number,
    allOfOne: boolean,
    enableThereIsNoGod?: boolean
  ) => void;
  onStartBeginnerMatch?: (name: string) => void;
  onStartCampaignBattle?: (opts: {
    chapterId: string;
    orchestratorName: string;
    orchestratorFactionId: string;
    botFactionId: string;
    botName: string;
    botDifficulty: 'casual' | 'tactical';
  }) => void;
  onCreatePractice: (
    name: string,
    maxSeats: number,
    allOfOne: boolean,
    enableThereIsNoGod: boolean
  ) => void;
  onJoinRoom: (
    name: string,
    roomCode: string,
    roomPassword?: string,
    spectate?: boolean
  ) => void;
  onRejoinSaved?: () => void;
  onDismissSavedSession?: () => void;
  onOpenChampions?: (name: string) => void;
  onOpenAstra?: (name: string) => void;
}

export function GuestEntry({
  initialName,
  initialRoomCode,
  loading,
  error,
  savedSession,
  onCreateOnline,
  onCreateVsBot,
  onStartBeginnerMatch,
  onStartCampaignBattle,
  onCreatePractice,
  onJoinRoom,
  onRejoinSaved,
  onDismissSavedSession,
  onOpenChampions,
  onOpenAstra,
}: GuestEntryProps) {
  const [name, setName] = useState(initialName || 'Pemain');
  const [editingName, setEditingName] = useState(false);
  const [activeSheet, setActiveSheet] = useState<'none' | 'create' | 'join'>(
    () => (initialRoomCode ? 'join' : 'none')
  );
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [maxSeats, setMaxSeats] = useState<number>(2);
  const [allOfOne, setAllOfOne] = useState<boolean>(false);
  const [enableThereIsNoGod, setEnableThereIsNoGod] = useState<boolean>(true);
  const [protectRoom, setProtectRoom] = useState(false);
  const [createRoomPassword, setCreateRoomPassword] = useState('');
  const [joinRoomPassword, setJoinRoomPassword] = useState('');
  const [selectedRoomCode, setSelectedRoomCode] = useState('');
  const [rooms, setRooms] = useState<ListedRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [featuredFactions, setFeaturedFactions] = useState<FactionDefinition[]>([]);
  const [uiSettings, setUiSettings] = useState<UiSettings>({});
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [showTutorial, setShowTutorial] = useState(
    () =>
      typeof window !== 'undefined' &&
      !savedSession &&
      !initialRoomCode &&
      !loadPlayerProfile().tutorialCompleted
  );
  const [showProfile, setShowProfile] = useState(false);
  const [showPuzzles, setShowPuzzles] = useState(
    () =>
      typeof window !== 'undefined' &&
      !savedSession &&
      !initialRoomCode &&
      Boolean(loadCampaignProgress().pendingVictoryChapterId)
  );
  const [showVault, setShowVault] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [latestPatchVersion, setLatestPatchVersion] = useState<string>('5.06.1212.226');
  const { settings: gameSettings } = useGameSettings();
  const [roomModeFilter, setRoomModeFilter] = useState<'all' | 'duel' | 'conquest'>('all');
  const joinPasswordInput = useRef<HTMLInputElement>(null);

  const playerProfile = loadPlayerProfile();
  const playerRank = getPlayerRankProgress(playerProfile.wins);
  const { rankBadgeUrls } = useUiSettings();
  const homeRankBadgeUrl = rankBadgeUrls?.[playerRank.rank.id];
  const visibleRooms = rooms.filter(
    (room) => roomModeFilter === 'all' || room.mode === roomModeFilter
  );

  const cleanName = name.trim() || 'Pemain';

  const refreshRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError(null);
    try {
      const response = await fetch('/api/rooms');
      if (!response.ok) {
        throw new Error('Gagal memuat daftar room.');
      }
      const data = (await response.json()) as { rooms?: ListedRoom[] };
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch (requestError) {
      setRoomsError(
        requestError instanceof Error
          ? requestError.message
          : 'Gagal memuat daftar room.'
      );
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshRooms();
    const refreshTimer = window.setInterval(() => {
      void refreshRooms();
    }, 15_000);
    return () => window.clearInterval(refreshTimer);
  }, [refreshRooms]);

  useEffect(() => {
    let active = true;
    fetch('/api/factions')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { factions?: FactionDefinition[] } | null) => {
        if (!active || !Array.isArray(data?.factions)) return;
        const withArt = data.factions.filter(
          (f) => f.id !== 'npc_goblin_horde' && f.cards.length >= 12
        );
        if (withArt.length > 0) setFeaturedFactions(withArt);
      })
      .catch(() => {});
    fetch('/api/ui-settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: UiSettings } | null) => {
        if (!active || !data?.settings) return;
        setUiSettings(data.settings);
      })
      .catch(() => {});
    fetch('/api/patch-notes')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { patchNotes?: Array<{ version: string }> } | null) => {
        if (!active || !Array.isArray(data?.patchNotes) || data.patchNotes.length === 0) return;
        setLatestPatchVersion(data.patchNotes[0].version);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const spotlightFaction =
    featuredFactions.length > 0
      ? featuredFactions[spotlightIdx % featuredFactions.length]
      : null;

  const autoMobileFullscreen = () => {
    if (isTouchDevice()) {
      void enterFullscreenLandscape();
    }
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    if (roomCode.trim().length < 4) return;
    autoMobileFullscreen();
    onJoinRoom(
      cleanName,
      roomCode.trim().toUpperCase(),
      joinRoomPassword.trim()
    );
  };

  const handleJoinListedRoom = (room: ListedRoom) => {
    setRoomCode(room.roomCode);
    setSelectedRoomCode(room.roomCode);
    setJoinRoomPassword('');
    if (room.hasPassword) {
      joinPasswordInput.current?.focus();
      return;
    }
    autoMobileFullscreen();
    onJoinRoom(cleanName, room.roomCode);
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#0E0D0C] text-[#EFE6D5] flex flex-col justify-between safe-x-pad sm:px-8 lg:px-12 py-2 sm:py-4 relative select-none">
      {/* Full-Bleed Viewport Artwork (Zero box trapping the world art) */}
      {(uiSettings.homeHeroBgUrl ||
        spotlightFaction?.bannerImageUrl ||
        spotlightFaction?.leader.artImageUrl) && (
        <img
          src={
            uiSettings.homeHeroBgUrl ||
            spotlightFaction?.bannerImageUrl ||
            spotlightFaction?.leader.artImageUrl
          }
          alt={spotlightFaction?.leader.name ?? 'Literary Board'}
          className="pointer-events-none fixed inset-0 w-full h-full object-cover object-center opacity-55 sm:opacity-65 transition-opacity duration-500"
          draggable={false}
        />
      )}
      <LancetArchBackdrop className="pointer-events-none fixed top-0 left-0 w-full h-36 opacity-20" />
      {/* Cinematic directional vignette for crisp readability on portrait & landscape */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(100deg, rgba(11,10,10,0.88) 0%, rgba(11,10,10,0.46) 46%, rgba(11,10,10,0.92) 100%), linear-gradient(180deg, rgba(11,10,10,0.62) 0%, rgba(11,10,10,0.18) 38%, rgba(11,10,10,0.92) 100%)',
        }}
      />

      {/* Diegetic Corner HUD (No Web Navbar Horizontal Line) */}
      <header className="relative z-10 shrink-0 w-full flex flex-wrap items-center justify-between gap-2 pt-0.5 short-ls-compact-py">
        {/* Top-Left Floating Callsign & Rank Plaque */}
        <div className="inline-flex items-center gap-2.5 bg-[#110F0E]/80 border-l-2 border-[#C9A66B] px-2.5 py-1 min-w-0">
          <TowerCrest className="w-5 h-6 shrink-0 hidden sm:block opacity-90" />
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditingName(false);
              }}
              className="inline-flex items-center gap-1.5 border-b border-[#C9A66B] bg-transparent px-1 py-0.5"
            >
              <input
                type="text"
                maxLength={24}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setEditingName(false)}
                className="w-24 sm:w-32 bg-transparent text-xs font-medium text-[#FFFDF7] focus:outline-none"
                placeholder="Nama..."
              />
              <button
                type="submit"
                className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B] hover:text-[#FFFDF7] cursor-pointer"
              >
                OK
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EFE6D5]/95 hover:text-[#C9A66B] transition cursor-pointer"
              title="Ketuk untuk ubah Nickname"
            >
              <CrimsonStar className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate max-w-[100px] sm:max-w-[150px] font-display tracking-wide">
                {cleanName}
              </span>
              <Pencil className="w-2.5 h-2.5 opacity-65" strokeWidth={1.5} />
            </button>
          )}

          <span className="text-[#C9A66B]/30 text-xs">|</span>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex items-center gap-1.5 text-xs text-[#EFE6D5]/85 hover:text-[#C9A66B] transition cursor-pointer"
            title={`Rank ${playerRank.rank.label} • ${playerProfile.wins} Menang`}
          >
            {homeRankBadgeUrl ? (
              <img
                src={homeRankBadgeUrl}
                alt={playerRank.rank.label}
                className="w-5 h-5 object-contain shrink-0"
                draggable={false}
              />
            ) : (
              <Trophy
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={1.5}
                style={{ color: playerRank.rank.color }}
              />
            )}
            <span
              className="hidden sm:inline font-display text-[11px]"
              style={{ color: playerRank.rank.color }}
            >
              {playerRank.rank.label}
            </span>
            <span className="text-[11px] font-display text-[#C9A66B]">{playerProfile.wins}W</span>
          </button>
        </div>

        {/* Top-Right Diegetic Game Utility Cluster */}
        <nav className="inline-flex items-center gap-2.5 sm:gap-3.5 bg-[#110F0E]/75 border-r-2 border-[#C9A66B]/70 px-3 py-1 text-[10px] font-display uppercase tracking-[0.15em] text-[#EFE6D5]/80">
          {featuredFactions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowVault(true)}
              className="inline-flex items-center gap-1 hover:text-[#C9A66B] transition cursor-pointer"
              title="Buka Vault Koleksi Kartu"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Vault</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCodex(true)}
            className="inline-flex items-center gap-1 hover:text-[#C9A66B] transition cursor-pointer"
            title="Buka Codex Elemen, Efek, Order & Kata Kunci"
          >
            <span>Codex</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPatchNotes(true)}
            className="inline-flex items-center gap-1 hover:text-[#C9A66B] transition cursor-pointer"
            title={`Lihat Patch Notes terbaru (v${latestPatchVersion})`}
          >
            <FileText className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
            <span className="hidden md:inline">Patch</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTutorial(true)}
            className="inline-flex items-center gap-1 hover:text-[#C9A66B] transition cursor-pointer"
            title="Panduan Bermain"
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
            <span className="hidden lg:inline">Tutorial</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="inline-flex items-center gap-1 text-[#C9A66B] hover:text-[#FFFDF7] transition cursor-pointer"
            title="Pengaturan Grafis, Suara & Kontrol"
          >
            <Settings className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span className="hidden sm:inline">Setting</span>
          </button>
          <button
            type="button"
            onClick={() => void enterFullscreenLandscape()}
            className="inline-flex items-center gap-1 hover:text-[#C9A66B] transition cursor-pointer"
            title="Mode Layar Penuh Landscape"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
          </button>
        </nav>
      </header>

      {/* Full-Bleed Title Screen Stage (Left: Title & World Lore, Right: Vertical Menu) */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-7xl mx-auto py-2 sm:py-4 lg:py-6 flex flex-col landscape:flex-row md:flex-row items-stretch justify-between gap-4 lg:gap-10 overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll">
        {/* Left Side: Dramatic Title Masthead & Spotlight Credit (No enclosing box) */}
        <section className="flex-1 min-w-0 flex flex-col justify-between gap-3 py-1 sm:py-3">
          {(error || savedSession) && (
            <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
              {error && (
                <div className="flex-1 rounded-[2px] bg-[#551414]/85 border border-[#7E2422] px-3 py-1.5 text-xs text-[#FFFDF7]">
                  {error}
                </div>
              )}
              {savedSession && onRejoinSaved && (
                <div className="flex-1 grimoire-frame rounded-[2px] px-3 py-1.5 flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-[#EFE6D5] truncate">
                    Sesi Aktif · <span className="font-display text-[#C9A66B]">{savedSession.roomCode}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        autoMobileFullscreen();
                        onRejoinSaved();
                      }}
                      className="rounded-[2px] bg-[#7E2422] border border-[#C9A66B]/70 hover:bg-[#962B28] text-[#FFFDF7] font-display text-[10px] uppercase tracking-wider px-2.5 py-1 cursor-pointer disabled:opacity-50"
                    >
                      Gabung Ulang
                    </button>
                    {onDismissSavedSession && (
                      <button
                        type="button"
                        onClick={onDismissSavedSession}
                        className="text-[11px] text-[#D9D2C5]/70 hover:text-[#FFFDF7] px-1.5 py-1 cursor-pointer"
                      >
                        Tutup
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="my-auto space-y-2 sm:space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 text-[10px] sm:text-xs font-display tracking-[0.26em] uppercase text-[#C9A66B]">
              <span className="w-6 h-[1px] bg-[#C9A66B]/70" />
              <span>Issue #1 — The Another Continent</span>
            </div>
            <h1 className="font-gothic text-4xl sm:text-5xl lg:text-7xl text-[#FFFDF7] leading-[0.9] drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
              Literary Board
              <span className="block text-[#A3312E] text-2xl sm:text-3xl lg:text-4xl mt-1 font-display tracking-[0.22em] uppercase">
                Tactical Chronicle
              </span>
            </h1>
            <p className="font-quill italic text-sm sm:text-base lg:text-lg text-[#EFE6D5]/80 max-w-md leading-snug short-ls-hide">
              Where Nightmares Come Alive — duel taktis antar faksi, rantai elemen, dan ritual kosmik.
            </p>
          </div>

          {spotlightFaction && (
            <div className="flex items-center gap-3 pt-2 border-t border-[#C9A66B]/20 max-w-md shrink-0">
              {spotlightFaction.emblemImageUrl && (
                <img
                  src={spotlightFaction.emblemImageUrl}
                  alt={spotlightFaction.authorName}
                  className="w-8 h-8 rounded-[2px] object-cover border border-[#C9A66B]/55 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B]/90 truncate">
                  {spotlightFaction.authorName}
                </div>
                <div className="font-quill italic text-xs sm:text-sm text-[#EFE6D5]/85 truncate">
                  {spotlightFaction.leader.name} — {spotlightFaction.leader.skillName}
                </div>
              </div>
              {featuredFactions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((i) => i + 1)}
                  className="shrink-0 text-[10px] font-display uppercase tracking-[0.18em] text-[#C9A66B] hover:text-[#FFFDF7] transition cursor-pointer"
                >
                  Ganti →
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right Side: Clean Vertical Game Title Menu (Zero Bento Cards, Zero Over-Explaining) */}
        <section className="w-full landscape:w-[320px] md:w-[340px] lg:w-[380px] shrink-0 flex flex-col justify-center gap-3 lg:gap-4">
          <div className="space-y-0.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => setActiveSheet('create')}
              className="title-menu-item group cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-display text-[11px] text-[#C9A66B]/80 w-5 shrink-0">I</span>
                <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate">
                  Arena Duel
                </span>
              </div>
              <PlusCircle className="w-4 h-4 text-[#C9A66B]/65 group-hover:text-[#EFE6D5] shrink-0" strokeWidth={1.4} />
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                void refreshRooms();
                setActiveSheet('join');
              }}
              className="title-menu-item group cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-display text-[11px] text-[#C9A66B]/80 w-5 shrink-0">II</span>
                <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate">
                  Gabung Room
                </span>
                {rooms.length > 0 && (
                  <span className="text-[10px] font-quill italic text-[#C9A66B]">
                    {rooms.length} aktif
                  </span>
                )}
              </div>
              <LogIn className="w-4 h-4 text-[#C9A66B]/65 group-hover:text-[#EFE6D5] shrink-0" strokeWidth={1.4} />
            </button>

            <button
              type="button"
              onClick={() => setShowPuzzles(true)}
              className="title-menu-item group cursor-pointer"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-display text-[11px] text-[#C9A66B]/80 w-5 shrink-0">III</span>
                <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate">
                  Campaign
                </span>
              </div>
              <Swords className="w-4 h-4 text-[#C9A66B]/65 group-hover:text-[#EFE6D5] shrink-0" strokeWidth={1.4} />
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                autoMobileFullscreen();
                onCreatePractice(cleanName, 2, false, true);
              }}
              className="title-menu-item group cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-display text-[11px] text-[#C9A66B]/80 w-5 shrink-0">IV</span>
                <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate">
                  Sandbox
                </span>
              </div>
              <Wrench className="w-4 h-4 text-[#C9A66B]/65 group-hover:text-[#EFE6D5] shrink-0" strokeWidth={1.4} />
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="title-menu-item group cursor-pointer"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-display text-[11px] text-[#C9A66B]/80 w-5 shrink-0">V</span>
                <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate">
                  Pengaturan
                </span>
                <span className="text-[9px] font-display uppercase tracking-[0.16em] text-[#C9A66B]/80">
                  {gameSettings.graphicsQuality === 'full'
                    ? 'Full'
                    : gameSettings.graphicsQuality === 'medium'
                      ? 'Med'
                      : 'Low'}
                </span>
              </div>
              <Settings className="w-4 h-4 text-[#C9A66B]/65 group-hover:text-[#EFE6D5] shrink-0" strokeWidth={1.4} />
            </button>

            {onOpenChampions && (
              <button
                type="button"
                onClick={() => onOpenChampions(cleanName)}
                className="title-menu-item group cursor-pointer border-[#A3312E]/55 bg-[#551414]/35 hover:bg-[#6A1B1A]/55"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-display text-[11px] text-[#FECACA] w-5 shrink-0">VI</span>
                  <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate text-[#FFFDF7]">
                    Champions Raid (1–6P)
                  </span>
                </div>
                <Swords className="w-4 h-4 text-[#F4D98B] shrink-0" strokeWidth={1.4} />
              </button>
            )}

            {onOpenAstra && (
              <button
                type="button"
                onClick={() => onOpenAstra(cleanName)}
                className="title-menu-item group cursor-pointer border-[#C59B43]/35 bg-[#C59B43]/10"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-display text-[11px] text-[#F4D98B] w-5 shrink-0">VII</span>
                  <span className="font-display text-base sm:text-lg lg:text-xl font-semibold tracking-[0.12em] uppercase truncate text-[#F4D98B]">
                    Project ASTRA (Roleplay)
                  </span>
                </div>
                <Sparkles className="w-4 h-4 text-[#F4D98B] shrink-0" strokeWidth={1.4} />
              </button>
            )}
          </div>

          {/* Single Confident Primary CTA */}
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              autoMobileFullscreen();
              if (onStartBeginnerMatch) {
                onStartBeginnerMatch(cleanName);
              } else {
                onCreateVsBot(cleanName, 2, false, false);
              }
            }}
            className="group relative overflow-hidden rounded-[2px] border border-[#C9A66B]/80 bg-[#6A1B1A]/95 hover:bg-[#7E2422] px-4 py-3 text-left transition active:scale-[0.98] disabled:opacity-50 cursor-pointer flex items-center justify-between gap-3 shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Play className="w-4 h-4 text-[#C9A66B] fill-current shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold tracking-[0.14em] uppercase text-[#FFFDF7] truncate">
                  Mulai Cepat · 1v1 Bot
                </div>
                <div className="font-quill italic text-xs text-[#EFE6D5]/75 truncate short-ls-hide">
                  Langsung masuk meja duel dengan panduan Coach
                </div>
              </div>
            </div>
            <div className="shrink-0 inline-flex items-center gap-1 text-[#C9A66B] group-hover:translate-x-1 transition-transform">
              <Bot className="w-4 h-4 hidden sm:inline" strokeWidth={1.5} />
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </section>
      </main>

      {/* Diegetic Corner Watermark (No Web Footer Border) */}
      <footer className="relative z-10 shrink-0 w-full pt-0.5 short-ls-hide flex items-center justify-between gap-2 text-[10px] text-[#D9D2C5]/45">
        <span className="font-quill italic">Landscape disarankan untuk arena duel.</span>
        <span className="font-display tracking-[0.2em] uppercase text-[9px] text-[#C9A66B]/75">
          v{latestPatchVersion} · GFX {gameSettings.graphicsQuality.toUpperCase()}
        </span>
      </footer>

      {/* Sheet Modal: Create Room */}
      {activeSheet === 'create' && (
        <div
          className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-2 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden grimoire-dialog animate-reveal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="shrink-0 flex items-center justify-between grimoire-dialog-header px-4 py-3 sm:px-5 short-ls-compact-py">
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl uppercase tracking-[0.14em] text-[#EFE6D5] leading-tight">
                  Buat Arena Pertandingan
                </h2>
                <p className="font-quill italic text-xs text-[#C9A66B]/85 short-ls-hide">
                  Pilih kapasitas pemain, varian aturan, lalu mulai Online atau lawan Bot.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="grimoire-close-btn shrink-0"
                aria-label="Tutup modal buat room"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll px-4 py-3 sm:px-5 space-y-3.5">
              <div className="pb-3 border-b border-[#C9A66B]/15">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-display uppercase tracking-[0.16em] text-[#C9A66B] mb-2">
                  <span>Kapasitas Pemain &amp; Mode</span>
                  <span className="font-quill italic normal-case tracking-normal text-xs text-[#EFE6D5]/80">
                    {maxSeats === 2 ? 'Mode Duel Klasik 1v1' : `Perang Lord (${maxSeats} Wilayah)`}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setMaxSeats(cnt)}
                      className={`rounded-[2px] py-1.5 sm:py-2 px-1.5 border text-xs transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                        maxSeats === cnt
                          ? 'bg-[#6A1B1A] border-[#C9A66B] text-[#FFFDF7]'
                          : 'bg-[#171514] border-[#C9A66B]/20 text-[#D9D2C5]/75 hover:border-[#C9A66B]/55 hover:text-[#EFE6D5]'
                      }`}
                    >
                      <span className="font-display text-sm font-bold">{cnt}P</span>
                      <span className="text-[9px] uppercase tracking-wider opacity-75">
                        {cnt === 2 ? 'Duel' : 'Conquest'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#C9A66B]/15 border-b border-[#C9A66B]/15">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-xs uppercase tracking-[0.1em] text-[#EFE6D5]">
                      <Sparkles className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.5} />
                      <span className="truncate">All of One (32 Kartu)</span>
                    </div>
                    <p className="font-quill italic text-xs text-[#D9D2C5]/70 mt-0.5 line-clamp-2">
                      Deck gabungan lintas faksi, 12 kartu awal &amp; 3 Mulligan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllOfOne((v) => !v)}
                    className={`shrink-0 grimoire-toggle ${allOfOne ? 'grimoire-toggle-on' : ''}`}
                  >
                    <span>{allOfOne ? '◆ AKTIF' : '◇ MATI'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-xs uppercase tracking-[0.1em] text-[#EFE6D5]">
                      <Flame className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.5} />
                      <span className="truncate">Event: There is No God</span>
                    </div>
                    <p className="font-quill italic text-xs text-[#D9D2C5]/70 mt-0.5 line-clamp-2">
                      Pemicu boss kosmik Loop Abadi &amp; segel Pantheon The Null.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEnableThereIsNoGod((v) => !v)}
                    className={`shrink-0 grimoire-toggle ${enableThereIsNoGod ? 'grimoire-toggle-on' : ''}`}
                  >
                    <span>{enableThereIsNoGod ? '◆ AKTIF' : '◇ MATI'}</span>
                  </button>
                </div>
              </div>

              <div className="pt-0.5 space-y-2">
                <label className="flex items-center gap-2 text-xs text-[#EFE6D5]/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={protectRoom}
                    onChange={(event) => {
                      setProtectRoom(event.target.checked);
                      if (!event.target.checked) setCreateRoomPassword('');
                    }}
                    className="accent-[#7E2422]"
                  />
                  <LockKeyhole className="w-3.5 h-3.5 text-[#C9A66B]" strokeWidth={1.5} />
                  <span>Lindungi room online dengan password</span>
                </label>
                {protectRoom && (
                  <input
                    type="password"
                    autoComplete="new-password"
                    maxLength={64}
                    minLength={4}
                    value={createRoomPassword}
                    onChange={(event) => setCreateRoomPassword(event.target.value)}
                    placeholder="Password room (4–64 karakter)"
                    className="w-full rounded-[2px] bg-[#181514] border border-[#C9A66B]/40 px-3 py-1.5 text-sm text-[#EFE6D5] placeholder:text-[#8C847B] focus:outline-none focus:border-[#C9A66B]"
                  />
                )}
              </div>
            </div>

            {/* Sticky Bottom Action Footer (Always visible without scroll) */}
            <div className="shrink-0 border-t border-[#C9A66B]/22 bg-[#110F0E] px-4 py-2.5 sm:px-5 sm:py-3 short-ls-compact-py">
              <div className="grid grid-cols-1 landscape:grid-cols-3 sm:grid-cols-3 gap-2 w-full">
                <button
                  type="button"
                  disabled={
                    loading ||
                    (protectRoom && createRoomPassword.trim().length < 4)
                  }
                  onClick={() => {
                    autoMobileFullscreen();
                    onCreateOnline(
                      cleanName,
                      maxSeats,
                      allOfOne,
                      enableThereIsNoGod,
                      protectRoom ? createRoomPassword.trim() : ''
                    );
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] bg-[#6A1B1A] hover:bg-[#7E2422] border border-[#C9A66B]/75 disabled:opacity-50 text-[#FFFDF7] font-display uppercase tracking-[0.1em] px-3 py-2 text-[11px] sm:text-xs transition cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.6} />
                  <span className="truncate">Room Online ({maxSeats}P)</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    autoMobileFullscreen();
                    onCreateVsBot(cleanName, maxSeats, allOfOne, enableThereIsNoGod);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] bg-[#191614] hover:bg-[#231E1A] disabled:opacity-50 border border-[#C9A66B]/45 text-[#EFE6D5] font-display uppercase tracking-[0.1em] px-3 py-2 text-[11px] sm:text-xs transition cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.6} />
                  <span className="truncate">
                    {maxSeats === 2 ? 'Lawan 1 Bot' : `Lawan ${maxSeats - 1} Bot`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    autoMobileFullscreen();
                    onCreatePractice(cleanName, maxSeats, allOfOne, enableThereIsNoGod);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[2px] border border-[#C9A66B]/30 bg-[#151312] hover:border-[#C9A66B]/70 hover:bg-[#1E1A17] text-[#D9D2C5] hover:text-[#EFE6D5] font-display uppercase tracking-[0.1em] text-[11px] sm:text-xs px-3 py-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.6} />
                  <span className="truncate">Sandbox ({maxSeats}P)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sheet Modal: Join / Spectate Room */}
      {activeSheet === 'join' && (
        <div
          className="fixed inset-0 z-50 grimoire-backdrop flex items-center justify-center p-2 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden grimoire-dialog animate-reveal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="shrink-0 flex items-center justify-between grimoire-dialog-header px-4 py-3 sm:px-5 short-ls-compact-py">
              <div>
                <h2 className="font-display text-lg sm:text-xl uppercase tracking-[0.14em] text-[#EFE6D5] leading-tight">
                  Gabung atau Tonton Room
                </h2>
                <p className="font-quill italic text-xs text-[#C9A66B]/85 short-ls-hide">
                  Masukkan kode 5 huruf untuk bermain atau menonton live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="grimoire-close-btn"
                aria-label="Tutup modal gabung room"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3.5 sm:p-5 space-y-3">
              <form onSubmit={handleJoin} className="space-y-2">
                <div className="flex flex-col landscape:flex-row sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={5}
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(e.target.value.toUpperCase());
                      setSelectedRoomCode('');
                    }}
                    placeholder="Kode 5 huruf (mis. KRT49)"
                    className="flex-1 rounded-lg bg-[#FFFDF7] border border-[#3C3C3C] px-3 py-2 text-center sm:text-left font-mono text-sm sm:text-base font-bold tracking-[0.22em] uppercase text-[#141313] placeholder:text-[#5F5F5F] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#7E2422]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={loading || roomCode.trim().length < 4}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-lg bg-[#FFFDF7] hover:bg-[#D9D9D9] disabled:opacity-40 text-[#141313] font-bold px-3.5 py-2 text-xs sm:text-sm transition cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 text-[#7E2422]" />
                      Gabung
                    </button>
                    <button
                      type="button"
                      disabled={loading || roomCode.trim().length < 4}
                      onClick={() => {
                        autoMobileFullscreen();
                        onJoinRoom(cleanName, roomCode, joinRoomPassword, true);
                      }}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-lg border border-[#A6834B]/70 bg-[#1B1713] hover:bg-[#28211A] disabled:opacity-40 text-[#FDE68A] font-semibold px-3.5 py-2 text-xs sm:text-sm transition cursor-pointer"
                      title="Tonton Live tanpa masuk kursi pemain"
                    >
                      <Eye className="w-4 h-4 text-[#D4A351]" />
                      Tonton
                    </button>
                  </div>
                </div>
                <input
                  ref={joinPasswordInput}
                  type="password"
                  autoComplete="current-password"
                  maxLength={64}
                  value={joinRoomPassword}
                  onChange={(event) => setJoinRoomPassword(event.target.value)}
                  placeholder={
                    selectedRoomCode
                      ? `Password untuk room ${selectedRoomCode}`
                      : 'Password room (kosongkan jika publik)'
                  }
                  className="w-full rounded-lg bg-[#FFFDF7] border border-[#3C3C3C] px-3.5 py-1.5 text-xs sm:text-sm text-[#141313] placeholder:text-[#5F5F5F] focus:outline-none focus:ring-2 focus:ring-[#7E2422]"
                />
              </form>

              <section className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-gothic text-lg text-[#FFFDF7]">Room Online Tersedia</h3>
                    <p className="text-[10px] text-[#D9D9D9]/65 short-ls-hide">
                      Pilih room untuk langsung masuk atau isi password.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex rounded-md border border-[#3C3C3C] bg-[#141313] p-0.5 text-[10px]">
                      {([
                        ['all', 'Semua'],
                        ['duel', 'Duel'],
                        ['conquest', 'Perang Lord'],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setRoomModeFilter(key)}
                          className={`rounded px-2 py-1 font-medium transition cursor-pointer ${
                            roomModeFilter === key
                              ? 'bg-[#7E2422] text-[#FFFDF7]'
                              : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void refreshRooms()}
                      disabled={roomsLoading}
                      className="inline-flex items-center gap-1 rounded-md border border-[#3C3C3C] px-2.5 py-1 text-[11px] text-[#D9D9D9] hover:border-[#A6834B] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${roomsLoading ? 'animate-spin' : ''}`} />
                      Muat ulang
                    </button>
                  </div>
                </div>

                {roomsError && (
                  <p role="status" className="text-[11px] text-[#FCA5A5]">{roomsError}</p>
                )}

                {visibleRooms.length === 0 ? (
                  <p className="rounded-md border border-[#3C3C3C] px-3 py-4 text-center text-xs text-[#D9D9D9]/70">
                    {roomsLoading
                      ? 'Memuat room...'
                      : rooms.length === 0
                        ? 'Belum ada room online yang tersedia saat ini.'
                        : 'Tidak ada room online yang cocok dengan filter mode ini.'}
                  </p>
                ) : (
                  <ul className="space-y-1.5 max-h-48 overflow-y-auto slim-scroll pr-0.5">
                    {visibleRooms.map((room) => (
                      <li
                        key={room.roomCode}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3C3C3C] bg-[#141313] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#FFFDF7]">
                            <span className="font-mono tracking-wider">{room.roomCode}</span>
                            {room.hasPassword && (
                              <span className="inline-flex items-center gap-1 rounded border border-[#A6834B]/60 px-1.5 py-0.5 text-[9px] text-[#FDE68A]">
                                <LockKeyhole className="w-2.5 h-2.5" />
                                Password
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] text-[#D9D9D9]/70">
                            {room.hostName} · {room.mode === 'duel' ? 'Duel' : 'Perang Lord'}
                            {room.allOfOne ? ' · All of One' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#D9D9D9]/75">
                            <Users className="w-3 h-3" />
                            {room.playerCount}/{room.maxSeats}
                          </span>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleJoinListedRoom(room)}
                            className="rounded-md bg-[#7E2422] px-2.5 py-1.5 text-[10px] font-semibold text-[#FFFDF7] hover:bg-[#551414] disabled:opacity-50 cursor-pointer"
                          >
                            {room.hasPassword ? 'Isi Kode' : 'Gabung'}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {showTutorial && (
          <TutorialOverlay
            open={showTutorial}
            onClose={() => setShowTutorial(false)}
            onStartBeginnerMatch={() => {
              autoMobileFullscreen();
              if (onStartBeginnerMatch) {
                onStartBeginnerMatch(cleanName);
              } else {
                onCreateVsBot(cleanName, 2, false, false);
              }
            }}
          />
        )}

        {showProfile && (
          <PlayerProfileModal
            open={showProfile}
            playerName={cleanName}
            onClose={() => setShowProfile(false)}
          />
        )}

        {showPuzzles && (
          <CampaignModal
            open={showPuzzles}
            playerName={cleanName}
            onClose={() => setShowPuzzles(false)}
            onStartChapterBattle={(opts: CampaignBattleLaunchOptions) => {
              autoMobileFullscreen();
              if (onStartCampaignBattle) {
                onStartCampaignBattle({
                  chapterId: opts.chapter.id,
                  orchestratorName: opts.orchestratorName,
                  orchestratorFactionId: opts.orchestratorFactionId,
                  botFactionId: opts.botFactionId,
                  botName: opts.botName,
                  botDifficulty: opts.botDifficulty,
                });
              } else {
                onCreateVsBot(opts.orchestratorName, 2, false, false);
              }
            }}
          />
        )}

        {showVault && featuredFactions.length > 0 && (
          <VaultCardModal
            factions={featuredFactions}
            initialFactionId={spotlightFaction?.id ?? featuredFactions[0].id}
            onClose={() => setShowVault(false)}
          />
        )}

        {showCodex && (
          <CodexModal
            open={showCodex}
            onClose={() => setShowCodex(false)}
            contextLabel="Player Codex"
          />
        )}

        {showPatchNotes && (
          <PatchNotesModal
            open={showPatchNotes}
            onClose={() => setShowPatchNotes(false)}
          />
        )}

        {showSettings && (
          <GameSettingsModal onClose={() => setShowSettings(false)} />
        )}
      </Suspense>
    </div>
  );
}
