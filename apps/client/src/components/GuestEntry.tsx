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
  const [latestPatchVersion, setLatestPatchVersion] = useState<string>('1.02.0812.226');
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
    <div className="h-[100dvh] w-full overflow-hidden bg-obsidian-grain text-[#FFFDF7] flex flex-col justify-between safe-x-pad sm:px-6 py-1.5 sm:py-3 relative select-none">
      {/* Ambient gothic backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(ellipse 75% 55% at 28% 50%, rgba(126,36,34,0.22), transparent 72%), radial-gradient(ellipse 70% 45% at 80% 85%, rgba(166,131,75,0.14), transparent 70%)',
        }}
      />

      {/* Top Game HUD */}
      <header className="relative z-10 shrink-0 w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 pb-1.5 sm:pb-2 short-ls-compact-py border-b border-[#551414]/60">
        <div className="flex items-center gap-2 min-w-0">
          <TowerCrest className="w-7 h-8 shrink-0 hidden sm:block" />
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditingName(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A351] bg-[#181414] px-2.5 py-1"
            >
              <input
                type="text"
                maxLength={24}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setEditingName(false)}
                className="w-24 sm:w-32 bg-transparent text-xs font-semibold text-[#FFFDF7] focus:outline-none"
                placeholder="Nama..."
              />
              <button
                type="submit"
                className="rounded-full bg-[#7E2422] px-2 py-0.5 text-[10px] font-bold text-[#FFFDF7] cursor-pointer"
              >
                OK
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#551414] bg-[#161313]/95 hover:border-[#D4A351] px-2.5 py-1 text-xs font-semibold text-[#FFFDF7] transition cursor-pointer"
              title="Ketuk untuk ubah Nickname"
            >
              <CrimsonStar className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate max-w-[100px] sm:max-w-[150px]">{cleanName}</span>
              <Pencil className="w-2.5 h-2.5 text-[#D4A351]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#A6834B]/60 bg-[#181412]/95 hover:border-[#FDE68A] px-2.5 py-1 text-xs font-semibold text-[#FDE68A] transition cursor-pointer"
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
                style={{ color: playerRank.rank.color }}
              />
            )}
            <span
              className="hidden sm:inline"
              style={{ color: playerRank.rank.color }}
            >
              {playerRank.rank.label}
            </span>
            <span>{playerProfile.wins}M</span>
            <span className="hidden md:inline text-[#D9D9D9]/70 font-normal">• Profil</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {featuredFactions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowVault(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#A6834B]/70 bg-[#1A1613]/95 hover:bg-[#261E18] px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#FDE68A] cursor-pointer"
              title="Buka Vault Koleksi Kartu"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#D4A351]" />
              <span className="hidden sm:inline">Vault</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPatchNotes(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#7E2422] bg-[#1E1314]/95 hover:border-[#D4A351] hover:bg-[#2B191B] px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#FDE68A] cursor-pointer"
            title={`Lihat Patch Notes terbaru (v${latestPatchVersion})`}
          >
            <FileText className="w-3.5 h-3.5 text-[#D4A351]" />
            <span className="hidden md:inline font-mono">v{latestPatchVersion}</span>
            <span className="md:hidden">Patch</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCodex(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#D4A351]/70 bg-[#231914]/95 hover:bg-[#322219] px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#FDE68A] cursor-pointer"
            title="Buka Codex Elemen, Efek, Order & Kata Kunci"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#D4A351]" />
            <span>Codex</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTutorial(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#A6834B]/70 bg-[#1A1613]/95 hover:bg-[#261E18] px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#FDE68A] cursor-pointer"
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#D4A351]" />
            <span>Tutorial</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPuzzles(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#3C3C3C] bg-[#161313]/95 hover:border-[#A6834B] px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#D9D9D9] hover:text-[#FDE68A] cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5 text-[#D4A351]" />
            <span className="hidden sm:inline">Campaign</span>
          </button>
          <button
            type="button"
            onClick={() => void enterFullscreenLandscape()}
            className="inline-flex items-center gap-1 rounded-full border border-[#551414] bg-[#161313]/95 hover:bg-[#551414]/40 px-2.5 py-1 text-[11px] sm:text-xs text-[#D9D9D9] cursor-pointer"
            title="Mode Layar Penuh Landscape"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#E06D6B]" />
            <span className="hidden md:inline">Layar Penuh</span>
          </button>
        </div>
      </header>

      {/* Main Zero-Scroll Sanctuary Stage (Split Hero + Bento Menu) */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto py-1.5 sm:py-2.5 lg:py-4 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 gap-2.5 lg:gap-5 items-stretch overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll">
        {/* Alerts & Resume Strip (compact) */}
        {(error || savedSession) && (
          <div className="landscape:col-span-12 md:col-span-12 shrink-0 flex flex-col sm:flex-row gap-2">
            {error && (
              <div className="flex-1 rounded-xl bg-[#551414]/70 border border-[#7E2422] px-3 py-1.5 text-xs text-[#FFFDF7] flex items-center justify-center">
                {error}
              </div>
            )}
            {savedSession && onRejoinSaved && (
              <div className="flex-1 rounded-xl border border-[#D4A351] bg-[#211A14]/95 px-3 py-1.5 flex items-center justify-between gap-2 shadow-lg">
                <div className="text-xs font-bold text-[#FDE68A] truncate">
                  Sesi Aktif: <span className="font-mono">{savedSession.roomCode}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      autoMobileFullscreen();
                      onRejoinSaved();
                    }}
                    className="rounded-lg bg-[#D4A351] hover:bg-[#FDE68A] text-[#141313] font-bold text-[11px] px-3 py-1 cursor-pointer disabled:opacity-50"
                  >
                    Gabung Ulang
                  </button>
                  {onDismissSavedSession && (
                    <button
                      type="button"
                      onClick={onDismissSavedSession}
                      className="rounded-lg border border-[#3C3C3C] bg-[#141313] px-2 py-1 text-[11px] text-[#D9D9D9] cursor-pointer"
                    >
                      Tutup
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Left Column: Sanctum Character Spotlight & Game Title */}
        <section className="landscape:col-span-5 md:col-span-5 lg:col-span-6 shrink-0 portrait:min-h-[175px] landscape:min-h-0 md:min-h-0 relative rounded-2xl border border-[#551414]/90 bg-gradient-to-br from-[#1C1415]/95 via-[#141213]/95 to-[#121111]/95 overflow-hidden p-3 sm:p-4 lg:p-5 flex flex-col justify-between shadow-2xl">
          <LancetArchBackdrop className="absolute top-0 left-0 w-full h-24 opacity-30" />
          {(uiSettings.homeHeroBgUrl ||
            spotlightFaction?.bannerImageUrl ||
            spotlightFaction?.leader.artImageUrl) && (
            <>
              <img
                src={
                  uiSettings.homeHeroBgUrl ||
                  spotlightFaction?.bannerImageUrl ||
                  spotlightFaction?.leader.artImageUrl
                }
                alt={spotlightFaction?.leader.name ?? 'Hero Literary Board'}
                className={
                  uiSettings.homeHeroBgUrl
                    ? 'pointer-events-none absolute inset-0 w-full h-full object-cover opacity-50'
                    : 'pointer-events-none absolute right-0 bottom-0 h-[92%] w-auto object-cover opacity-35 sm:opacity-50 [mask-image:linear-gradient(to_left,black_45%,transparent_100%)]'
                }
              />
              {uiSettings.homeHeroBgUrl && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(125deg, rgba(16,12,13,0.92) 22%, rgba(16,12,13,0.45) 100%)',
                  }}
                />
              )}
            </>
          )}

          <div className="relative z-10 space-y-1 sm:space-y-1.5 max-w-[86%] sm:max-w-[75%]">
            <div className="inline-flex items-center gap-1.5 text-[9px] sm:text-[10px] font-quill italic tracking-[0.2em] uppercase text-[#D4A351]">
              <CrimsonStar className="w-2 h-2" />
              <span>Duel 2P • Perang Lord 3–6P</span>
            </div>
            <h1 className="font-gothic text-2xl sm:text-3xl lg:text-5xl text-[#FFFDF7] leading-[0.95] drop-shadow-[0_4px_18px_rgba(126,36,34,0.55)]">
              Literary Board <span className="text-[#B8322F]">Online</span>
            </h1>
            <p className="text-[11px] lg:text-xs text-[#D9D9D9]/80 leading-snug line-clamp-2">
              Kuasai rantai elemen, gertakan Phantom, dan ritual kosmik — main seketika tanpa akun.
            </p>
          </div>

          {spotlightFaction ? (
            <div className="relative z-10 mt-2 pt-2 border-t border-[#3C3C3C]/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {spotlightFaction.emblemImageUrl && (
                  <img
                    src={spotlightFaction.emblemImageUrl}
                    alt={spotlightFaction.authorName}
                    className="w-7 h-7 rounded-md object-cover border border-[#D4A351]/70 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-[#A6834B] font-bold truncate">
                    Faksi Sorotan • {spotlightFaction.authorName}
                  </div>
                  <div className="text-[11px] sm:text-xs font-semibold text-[#FFFDF7] truncate">
                    {spotlightFaction.leader.name} — <span className="text-[#D4A351]">{spotlightFaction.leader.skillName}</span>
                  </div>
                </div>
              </div>
              {featuredFactions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((i) => i + 1)}
                  className="shrink-0 rounded-lg border border-[#A6834B]/60 bg-[#181515]/90 hover:bg-[#28211B] px-2 py-1 text-[10px] font-semibold text-[#FDE68A] cursor-pointer"
                >
                  Ganti
                </button>
              )}
            </div>
          ) : (
            <div className="relative z-10 mt-2 pt-2 border-t border-[#3C3C3C]/70 text-[11px] text-[#D9D9D9]/70 shrink-0">
              Mode Android Landscape Ready • Sentuh tombol untuk masuk arena.
            </div>
          )}
        </section>

        {/* Right Column: Bento Game Modes + Glowing Launch Strip */}
        <section className="landscape:col-span-7 md:col-span-7 lg:col-span-6 shrink-0 landscape:min-h-0 md:min-h-0 flex flex-col justify-between gap-2 lg:gap-3">
          <div className="grid grid-cols-2 landscape:grid-rows-2 md:grid-rows-2 gap-2 lg:gap-3 flex-1 min-h-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => setActiveSheet('create')}
              className="group relative overflow-hidden rounded-2xl border-2 border-[#7E2422] bg-gradient-to-br from-[#281416] to-[#141213] p-2.5 sm:p-3.5 lg:p-4 short-ls-compact-card min-h-[96px] landscape:min-h-0 text-left shadow-xl transition hover:border-[#E06D6B] active:scale-[0.98] disabled:opacity-50 cursor-pointer flex flex-col justify-between"
            >
              {uiSettings.homeCreateCardBgUrl && (
                <>
                  <img
                    src={uiSettings.homeCreateCardBgUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-60 group-hover:scale-105 transition duration-300"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(18,12,13,0.95) 18%, rgba(18,12,13,0.38) 100%)',
                    }}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <span className="rounded-full bg-[#7E2422] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#FFFDF7]">
                  Host Arena
                </span>
                <PlusCircle className="w-4 h-4 lg:w-5 lg:h-5 text-[#E06D6B] group-hover:scale-110 transition-transform shrink-0" />
              </div>
              <div className="relative z-10 mt-1 lg:mt-2 min-w-0">
                <h2 className="font-gothic text-base sm:text-xl lg:text-2xl text-[#FFFDF7] leading-tight truncate">
                  Buat Pertandingan
                </h2>
                <p className="text-[10px] lg:text-[11px] text-[#D9D9D9]/75 line-clamp-1 lg:line-clamp-2 mt-0.5 short-ls-hide">
                  Room 2P–6P, All of One, Event Kosmik, atau lawan Bot AI.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                void refreshRooms();
                setActiveSheet('join');
              }}
              className="group relative overflow-hidden rounded-2xl border-2 border-[#4B6352] bg-gradient-to-br from-[#16221B] to-[#121413] p-2.5 sm:p-3.5 lg:p-4 short-ls-compact-card min-h-[96px] landscape:min-h-0 text-left shadow-xl transition hover:border-[#86EFAC] active:scale-[0.98] disabled:opacity-50 cursor-pointer flex flex-col justify-between"
            >
              {uiSettings.homeJoinCardBgUrl && (
                <>
                  <img
                    src={uiSettings.homeJoinCardBgUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-60 group-hover:scale-105 transition duration-300"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(14,20,16,0.95) 18%, rgba(14,20,16,0.38) 100%)',
                    }}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <span className="rounded-full bg-[#243B2D] border border-[#4B6352] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#BBF7D0]">
                  {rooms.length > 0 ? `${rooms.length} Aktif` : 'Cari Room'}
                </span>
                <LogIn className="w-4 h-4 lg:w-5 lg:h-5 text-[#86EFAC] group-hover:scale-110 transition-transform shrink-0" />
              </div>
              <div className="relative z-10 mt-1 lg:mt-2 min-w-0">
                <h2 className="font-gothic text-base sm:text-xl lg:text-2xl text-[#FFFDF7] leading-tight truncate">
                  Gabung / Tonton
                </h2>
                <p className="text-[10px] lg:text-[11px] text-[#D9D9D9]/75 line-clamp-1 lg:line-clamp-2 mt-0.5 short-ls-hide">
                  Isi kode undangan, telusuri room, atau Tonton Live.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                autoMobileFullscreen();
                onCreatePractice(cleanName, 2, false, true);
              }}
              className="group relative overflow-hidden rounded-2xl border border-[#A6834B]/70 bg-gradient-to-br from-[#231B12] to-[#141211] p-2.5 sm:p-3.5 lg:p-4 short-ls-compact-card min-h-[96px] landscape:min-h-0 text-left shadow-xl transition hover:border-[#FDE68A] active:scale-[0.98] disabled:opacity-50 cursor-pointer flex flex-col justify-between"
            >
              {uiSettings.homeSandboxCardBgUrl && (
                <>
                  <img
                    src={uiSettings.homeSandboxCardBgUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-60 group-hover:scale-105 transition duration-300"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(22,17,12,0.95) 18%, rgba(22,17,12,0.38) 100%)',
                    }}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <span className="rounded-full bg-[#78350F] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
                  99.999G
                </span>
                <Wrench className="w-4 h-4 lg:w-5 lg:h-5 text-[#F59E0B] group-hover:scale-110 transition-transform shrink-0" />
              </div>
              <div className="relative z-10 mt-1 lg:mt-2 min-w-0">
                <h2 className="font-gothic text-base sm:text-xl lg:text-2xl text-[#FFFDF7] leading-tight truncate">
                  Mode Sandbox
                </h2>
                <p className="text-[10px] lg:text-[11px] text-[#D9D9D9]/75 line-clamp-1 lg:line-clamp-2 mt-0.5 short-ls-hide">
                  Susun dek kustom bebas, uji kombo &amp; cuaca sepuasnya.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowPuzzles(true)}
              className="group relative overflow-hidden rounded-2xl border border-[#3C3C3C] bg-gradient-to-br from-[#1C1822] to-[#131214] p-2.5 sm:p-3.5 lg:p-4 short-ls-compact-card min-h-[96px] landscape:min-h-0 text-left shadow-xl transition hover:border-[#C084FC] active:scale-[0.98] cursor-pointer flex flex-col justify-between"
            >
              {uiSettings.homePuzzleCardBgUrl && (
                <>
                  <img
                    src={uiSettings.homePuzzleCardBgUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-60 group-hover:scale-105 transition duration-300"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(19,16,24,0.95) 18%, rgba(19,16,24,0.38) 100%)',
                    }}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <span className="rounded-full bg-[#2E1065] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#E9D5FF]">
                  Cerita • Vilia
                </span>
                <Swords className="w-4 h-4 lg:w-5 lg:h-5 text-[#C084FC] group-hover:scale-110 transition-transform shrink-0" />
              </div>
              <div className="relative z-10 mt-1 lg:mt-2 min-w-0">
                <h2 className="font-gothic text-base sm:text-xl lg:text-2xl text-[#FFFDF7] leading-tight truncate">
                  Campaign
                </h2>
                <p className="text-[10px] lg:text-[11px] text-[#D9D9D9]/75 line-clamp-1 lg:line-clamp-2 mt-0.5 short-ls-hide">
                  Kisah Orchestrator &amp; Exy menghentikan perang di tengah Black Gate.
                </p>
              </div>
            </button>
          </div>

          {/* Glowing Primary Launch Banner */}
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
            className="shrink-0 group relative overflow-hidden rounded-2xl border-2 border-[#D4A351] bg-gradient-to-r from-[#551414] via-[#7E2422] to-[#92400E] px-3.5 py-2 sm:py-2.5 lg:py-3.5 text-left shadow-2xl transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50 cursor-pointer flex items-center justify-between gap-2.5"
          >
            {uiSettings.homeQuickStartBgUrl && (
              <>
                <img
                  src={uiSettings.homeQuickStartBgUrl}
                  alt=""
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-55 transition"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to right, rgba(65,16,16,0.92) 35%, rgba(92,40,12,0.55) 100%)',
                  }}
                />
              </>
            )}
            <div className="relative z-10 flex items-center gap-2.5 min-w-0">
              <div className="rounded-xl bg-[#D4A351] p-1.5 sm:p-2 text-[#141313] shadow shrink-0">
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-gothic text-lg sm:text-xl lg:text-2xl text-[#FFFDF7] leading-none truncate">
                    Mulai Cepat: Belajar 1v1 Bot
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-[#FDE68A]/90 truncate mt-0.5 short-ls-hide sm:block">
                  Langsung masuk arena 1v1 melawan Bot santai dengan Coach panduan aktif.
                </p>
              </div>
            </div>
            <div className="relative z-10 shrink-0 inline-flex items-center gap-0.5 font-extrabold text-sm sm:text-base text-[#FDE68A] group-hover:translate-x-1 transition-transform">
              <Bot className="w-4 h-4 sm:w-5 sm:h-5 hidden sm:inline" />
              <ChevronRight className="w-5 h-5" />
            </div>
          </button>
        </section>
      </main>

      {/* Bottom Micro Bar */}
      <footer className="relative z-10 shrink-0 w-full max-w-6xl mx-auto pt-1 sm:pt-1.5 short-ls-hide flex items-center justify-between gap-2 text-[10px] text-[#D9D9D9]/55 border-t border-[#3C3C3C]/50">
        <span>Putar HP ke Landscape &amp; ketuk Layar Penuh untuk kenyamanan maksimal.</span>
        <span className="hidden sm:inline font-quill italic">Literary Board • Tactical Deck Game</span>
      </footer>

      {/* Sheet Modal: Create Room */}
      {activeSheet === 'create' && (
        <div
          className="fixed inset-0 z-50 bg-[#0B090A]/88 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden rounded-2xl border border-[#7E2422] bg-[#141313] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="shrink-0 flex items-center justify-between border-b border-[#3C3C3C] bg-[#181515] px-4 py-2.5 sm:px-5 sm:py-3 short-ls-compact-py">
              <div className="min-w-0">
                <h2 className="font-gothic text-xl sm:text-2xl text-[#FFFDF7] leading-tight">
                  Buat Arena Pertandingan
                </h2>
                <p className="text-[11px] text-[#D9D9D9]/70 short-ls-hide">
                  Pilih kapasitas pemain, varian aturan, lalu mulai Online atau lawan Bot.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="rounded-lg border border-[#3C3C3C] bg-[#1A1616] hover:bg-[#551414]/40 p-1.5 text-[#D9D9D9] cursor-pointer shrink-0"
                aria-label="Tutup modal buat room"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll px-4 py-2.5 sm:px-5 sm:py-3.5 space-y-2.5 sm:space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] sm:text-xs uppercase tracking-widest text-[#D9D9D9] font-semibold mb-1.5">
                  <span>Kapasitas Pemain &amp; Mode</span>
                  <span className="text-[11px] font-quill italic normal-case text-[#A6834B]">
                    {maxSeats === 2 ? 'Mode Duel Klasik 1v1' : `Perang Lord (${maxSeats} Wilayah)`}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setMaxSeats(cnt)}
                      className={`rounded-lg py-1.5 sm:py-2 px-1.5 border text-xs font-bold transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                        maxSeats === cnt
                          ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7] shadow-lg'
                          : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9] hover:border-[#7E2422]'
                      }`}
                    >
                      <span className="text-sm">{cnt}P</span>
                      <span className="text-[9px] font-normal opacity-80">
                        {cnt === 2 ? 'Duel' : 'Conquest'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 landscape:grid-cols-2 sm:grid-cols-2 gap-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D4A351]">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Mode All of One (32 Kartu)</span>
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/70 mt-0.5 line-clamp-2">
                      Deck gabungan lintas faksi, 12 kartu awal &amp; 3 Mulligan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllOfOne((v) => !v)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                      allOfOne
                        ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                        : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]/75'
                    }`}
                  >
                    {allOfOne ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F59E0B]">
                      <Flame className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Event: There is No God</span>
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/70 mt-0.5 line-clamp-2">
                      Pemicu boss kosmik Loop Abadi &amp; segel Pantheon The Null.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEnableThereIsNoGod((v) => !v)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                      enableThereIsNoGod
                        ? 'bg-[#92400E] border-[#F59E0B] text-[#FEF3C7]'
                        : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]/75'
                    }`}
                  >
                    {enableThereIsNoGod ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#D9D9D9] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={protectRoom}
                    onChange={(event) => {
                      setProtectRoom(event.target.checked);
                      if (!event.target.checked) setCreateRoomPassword('');
                    }}
                    className="accent-[#7E2422]"
                  />
                  <LockKeyhole className="w-3.5 h-3.5 text-[#D4A351]" />
                  Lindungi room online dengan password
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
                    className="w-full rounded-md bg-[#FFFDF7] border border-[#3C3C3C] px-3 py-1.5 text-sm text-[#141313] placeholder:text-[#5F5F5F] focus:outline-none focus:ring-2 focus:ring-[#7E2422]"
                  />
                )}
              </div>
            </div>

            {/* Sticky Bottom Action Footer (Always visible without scroll) */}
            <div className="shrink-0 border-t border-[#3C3C3C] bg-[#181515] px-4 py-2.5 sm:px-5 sm:py-3 short-ls-compact-py">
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
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#7E2422] hover:bg-[#551414] disabled:opacity-50 text-[#FFFDF7] font-semibold px-3 py-2 text-xs sm:text-sm transition cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">Buat Room Online ({maxSeats}P)</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    autoMobileFullscreen();
                    onCreateVsBot(cleanName, maxSeats, allOfOne, enableThereIsNoGod);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1818] hover:bg-[#262020] disabled:opacity-50 border border-[#A6834B]/70 text-[#FDE68A] font-semibold px-3 py-2 text-xs sm:text-sm transition cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-[#D4A351] shrink-0" />
                  <span className="truncate">
                    {maxSeats === 2 ? 'Main vs 1 Bot' : `Main vs ${maxSeats - 1} Bot`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    autoMobileFullscreen();
                    onCreatePractice(cleanName, maxSeats, allOfOne, enableThereIsNoGod);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A351]/60 bg-[#241B12] hover:bg-[#332619] text-[#FDE68A] text-xs sm:text-sm font-semibold px-3 py-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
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
          className="fixed inset-0 z-50 bg-[#0B090A]/88 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden rounded-2xl border border-[#4B6352] bg-[#141313] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="shrink-0 flex items-center justify-between border-b border-[#3C3C3C] bg-[#181515] px-4 py-2.5 sm:px-5 sm:py-3 short-ls-compact-py">
              <div>
                <h2 className="font-gothic text-xl sm:text-2xl text-[#FFFDF7] leading-tight">
                  Gabung atau Tonton Room
                </h2>
                <p className="text-[11px] text-[#D9D9D9]/70 short-ls-hide">
                  Masukkan kode 5 huruf untuk bermain atau menonton live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="rounded-lg border border-[#3C3C3C] bg-[#1A1616] hover:bg-[#551414]/40 p-1.5 text-[#D9D9D9] cursor-pointer"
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
      </Suspense>
    </div>
  );
}
