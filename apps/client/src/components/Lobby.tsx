import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bot,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  Check,
  Copy,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  History,
  Lock,
  LogOut,
  Maximize2,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Upload,
  UserCheck,
  UserX,
  Users,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  FACTION_EDITIONS,
  findCardInFactions,
  getFactionEdition,
  HIDDEN_FACTION_ID,
  MIN_DECK_SIZE,
  PRESETS,
  type FactionBalanceStatus,
  type FactionEditionId,
  type BotDifficulty,
  type ClientGameState,
  type FactionDefinition,
  type MechanicsConfig,
  type PresetId,
  type SetConfigPayload,
  type UiSettings,
} from '@aetherboard/shared';
import { CrimsonStar } from './GothicOrnaments';
import { PlayerRankBadge } from './PlayerRankBadge';
import { CardRelationGraph } from './CardRelationGraph';
import { CardStatsRadar } from './CardStatsRadar';
import { BalanceStatusBadge } from './BalanceStatusBadge';
import { ScreenOrientationControl } from './ScreenOrientationControl';

const BanCardsModal = lazy(() =>
  import('./BanCardsModal').then((m) => ({ default: m.BanCardsModal }))
);
const HowToPlayModal = lazy(() =>
  import('./HowToPlayModal').then((m) => ({ default: m.HowToPlayModal }))
);
const TutorialOverlay = lazy(() =>
  import('./TutorialOverlay').then((m) => ({ default: m.TutorialOverlay }))
);
const PlayerProfileModal = lazy(() =>
  import('./PlayerProfileModal').then((m) => ({ default: m.PlayerProfileModal }))
);
const VaultCardModal = lazy(() =>
  import('./VaultCardModal').then((m) => ({ default: m.VaultCardModal }))
);
const FactionBuffModal = lazy(() =>
  import('./FactionBuffModal').then((m) => ({ default: m.FactionBuffModal }))
);
const PracticeDeckModal = lazy(() =>
  import('./PracticeDeckModal').then((m) => ({ default: m.PracticeDeckModal }))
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
import {
  DEFAULT_CAMPAIGN_CONFIG,
  isCampaignCompleted,
  loadCampaignProgress,
  sanitizeCampaignConfig,
  type CampaignConfig,
} from '../data/campaign';
import { enterFullscreenLandscape } from '../utils/fullscreen';
import { analyzeFaction } from '../utils/factionAnalysis';
import {
  deleteMatchPreset,
  exportPresetCode,
  importPresetCode,
  loadLastMatchSetup,
  loadMatchPresets,
  saveMatchPreset,
  type NamedMatchPreset,
  type SavedMatchSetup,
} from '../utils/matchPresets';

interface LobbyProps {
  state: ClientGameState;
  actionError?: string | null;
  onSetFaction: (factionId: string) => void;
  onSetConfig: (payload: Partial<SetConfigPayload>) => void;
  onToggleReady: () => void;
  onAddBot: () => void;
  onRemoveBot: (targetSeatId: string) => void;
  onKickPlayer: (targetSeatId: string) => void;
  onLeave: () => void;
}

type LobbyTab = 'faksi' | 'kursi' | 'aturan' | 'preset';

const MECHANIC_INFO: Array<{
  key: keyof MechanicsConfig;
  index: string;
  label: string;
  desc: string;
}> = [
  {
    key: 'overload',
    index: '01',
    label: 'Timbangan Papan (Overload)',
    desc: 'Jika total mentah 1 baris > 18, unit terkuat baris itu kena penalti -3.',
  },
  {
    key: 'link',
    index: '02',
    label: 'Rantai & Reaksi Elemen (Spatial Link)',
    desc: 'Elemen sama bersebelahan mendapat +2; pasangan reaksi komplementer mendapat +1 poin.',
  },
  {
    key: 'scars',
    index: '03',
    label: 'Bekas Jejak Ronde (Board Scars)',
    desc: 'Unit terkuat tiap baris meninggalkan jejak elemen (+2 cocok / +1 beda) ke ronde berikutnya.',
  },
  {
    key: 'phantom',
    index: '04',
    label: 'Kartu Tertutup (Phantom Bluff)',
    desc: '1x/ronde taruh unit tertutup dengan klaim Kuat/Ringan; lawan bisa Tantang.',
  },
  {
    key: 'overclock',
    index: '05',
    label: 'Hutang Ronde (Chrono Overclock)',
    desc: '1x/duel mainkan 2 kartu berturut-turut, mengurangi tarik kartu ronde berikutnya sebesar 1.',
  },
];

export function Lobby({
  state,
  actionError,
  onSetFaction,
  onSetConfig,
  onToggleReady,
  onAddBot,
  onRemoveBot,
  onKickPlayer,
  onLeave,
}: LobbyProps) {
  const [activeTab, setActiveTab] = useState<LobbyTab>('faksi');
  const [mobileFaksiPane, setMobileFaksiPane] = useState<'roster' | 'dossier'>('roster');
  const [copied, setCopied] = useState(false);
  const [vaultFactionId, setVaultFactionId] = useState<string | null>(null);
  const [buffFactionId, setBuffFactionId] = useState<string | null>(null);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [showPracticeModal, setShowPracticeModal] = useState(false);
  const [confirmKickSeatId, setConfirmKickSeatId] = useState<string | null>(null);
  const [lastSetup] = useState<SavedMatchSetup | null>(() => loadLastMatchSetup());
  const [savedPresets, setSavedPresets] = useState<NamedMatchPreset[]>(() =>
    loadMatchPresets()
  );
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [showImportForm, setShowImportForm] = useState(false);
  const [importCodeInput, setImportCodeInput] = useState('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [metaStats, setMetaStats] = useState<{
    totalMatches: number;
    factions: Record<
      string,
      { matches: number; wins: number; losses?: number; draws?: number; winRate: number }
    >;
    topBanned: Array<{ cardId: string; count: number }>;
  } | null>(null);
  const [availableFactions, setAvailableFactions] = useState<
    FactionDefinition[]
  >(() => Object.values(state.factionsSnapshot));
  const [uiSettings, setUiSettings] = useState<UiSettings>({});
  const [campaignConfig, setCampaignConfig] = useState<CampaignConfig>(DEFAULT_CAMPAIGN_CONFIG);
  const [balanceStatuses, setBalanceStatuses] = useState<
    Record<string, FactionBalanceStatus>
  >({});
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showTacticalAnalysis, setShowTacticalAnalysis] = useState(false);
  const [latestPatchVersion, setLatestPatchVersion] = useState<string>('5.06.1212.226');
  const [editionFilter, setEditionFilter] = useState<'all' | FactionEditionId>('all');

  const fetchFactions = useCallback(async () => {
    try {
      const res = await fetch('/api/factions');
      if (!res.ok) return;
      const data = (await res.json()) as {
        factions?: FactionDefinition[];
      };
      if (Array.isArray(data.factions) && data.factions.length > 0) {
        setAvailableFactions(data.factions);
      }
      try {
        const statusRes = await fetch('/api/balance-status');
        if (statusRes.ok) {
          const statusData = (await statusRes.json()) as {
            balanceStatuses?: Record<string, FactionBalanceStatus>;
          };
          if (statusData.balanceStatuses) setBalanceStatuses(statusData.balanceStatuses);
        }
      } catch {
        // Optional balance status fallback.
      }
      try {
        const metaRes = await fetch('/api/meta-stats');
        if (metaRes.ok) {
          const metaData = (await metaRes.json()) as {
            totalMatches?: number;
            factions?: Record<
              string,
              { matches: number; wins: number; losses?: number; draws?: number; winRate: number }
            >;
            topBanned?: Array<{ cardId: string; count: number }>;
          };
          if (typeof metaData.totalMatches === 'number') {
            setMetaStats({
              totalMatches: metaData.totalMatches,
              factions: metaData.factions ?? {},
              topBanned: metaData.topBanned ?? [],
            });
          }
        }
      } catch {
        // Optional meta stats fallback.
      }
    } catch {
      // Keep snapshot fallback.
    }
  }, []);

  useEffect(() => {
    void fetchFactions();
    fetch('/api/ui-settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: UiSettings } | null) => {
        if (data?.settings) setUiSettings(data.settings);
      })
      .catch(() => {});
    fetch('/api/campaign')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaign?: CampaignConfig } | null) => {
        if (data?.campaign) setCampaignConfig(sanitizeCampaignConfig(data.campaign));
      })
      .catch(() => {});
    fetch('/api/patch-notes')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { patchNotes?: Array<{ version: string }> } | null) => {
        if (Array.isArray(data?.patchNotes) && data.patchNotes.length > 0) {
          setLatestPatchVersion(data.patchNotes[0].version);
        }
      })
      .catch(() => {});
  }, [fetchFactions]);

  // Preload card artwork & border assets while players prepare in Lobby
  useEffect(() => {
    const urls = new Set<string>();
    for (const f of availableFactions) {
      if (f.defaultBorderImageUrl) urls.add(f.defaultBorderImageUrl);
      if (f.cardBackImageUrl) urls.add(f.cardBackImageUrl);
      if (f.bannerImageUrl) urls.add(f.bannerImageUrl);
      if (f.emblemImageUrl) urls.add(f.emblemImageUrl);
      if (f.leader.artImageUrl) urls.add(f.leader.artImageUrl);
      for (const c of f.cards) {
        if (c.artImageUrl) urls.add(c.artImageUrl);
        if (c.borderImageUrl) urls.add(c.borderImageUrl);
      }
    }
    for (const url of urls) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }, [availableFactions]);

  const isSpectator = state.viewerSeatId === 'spectator';
  const me = state.players[state.viewerSeatId];
  const isHost = Boolean(
    me?.isHost ||
      state.config.vsBot ||
      state.config.isPractice ||
      (!isSpectator &&
        state.turnOrder.length > 0 &&
        state.turnOrder[0] === state.viewerSeatId)
  );
  const seats = state.turnOrder.map((id) => state.players[id]).filter(Boolean);
  const canManageConquestBots =
    state.config.mode === 'conquest' &&
    !state.config.vsBot &&
    !state.config.isPractice;

  const myFactionId =
    me?.factionId ??
    seats[0]?.factionId ??
    availableFactions[0]?.id ??
    'faction_lovecraft';
  const myFaction =
    availableFactions.find((f) => f.id === myFactionId) ??
    state.factionsSnapshot[myFactionId] ??
    availableFactions[0];
  const conquestFactionCounts = new Map<string, number>();
  if (state.config.mode === 'conquest') {
    for (const seat of seats) {
      conquestFactionCounts.set(
        seat.factionId,
        (conquestFactionCounts.get(seat.factionId) ?? 0) + 1
      );
    }
  }
  const duplicateFactionIds = new Set(
    [...conquestFactionCounts]
      .filter(([, count]) => count > 1)
      .map(([factionId]) => factionId)
  );
  const factionIdsTakenByOthers = new Set(
    state.config.mode === 'conquest'
      ? seats
          .filter((seat) => seat.seatId !== state.viewerSeatId)
          .map((seat) => seat.factionId)
      : []
  );
  const factionCapacityExceeded =
    state.config.mode === 'conquest' && seats.length > availableFactions.length;
  const campaignCompleted = isCampaignCompleted(loadCampaignProgress(), campaignConfig);
  const orchestratorLockedInConquest =
    state.config.mode === 'conquest' && !campaignCompleted;

  useEffect(() => {
    if (isSpectator || !orchestratorLockedInConquest) return;
    if (me?.factionId !== 'faction_orchestrator') return;
    const fallback = availableFactions.find(
      (f) =>
        f.id !== 'faction_orchestrator' &&
        f.cards.length >= MIN_DECK_SIZE &&
        !factionIdsTakenByOthers.has(f.id)
    );
    if (fallback) {
      onSetFaction(fallback.id);
    }
  }, [
    isSpectator,
    orchestratorLockedInConquest,
    me?.factionId,
    availableFactions,
    factionIdsTakenByOthers,
    onSetFaction,
  ]);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${state.roomCode}`
      : '';

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const updateConfig = (updates: Partial<SetConfigPayload>) => {
    if (!isHost) return;
    onSetConfig({
      preset: state.config.preset,
      mechanics: { ...state.config.mechanics },
      botDifficulty: state.config.botDifficulty,
      maxRounds: state.config.maxRounds,
      allOfOne: state.config.allOfOne,
      bannedCardIds: state.config.bannedCardIds,
      enableThereIsNoGod: state.config.enableThereIsNoGod,
      isPractice: state.config.isPractice,
      practiceCustomDeck: state.config.practiceCustomDeck,
      forcedWeather: state.config.forcedWeather,
      forcedCosmicAnomaly: state.config.forcedCosmicAnomaly,
      forcedEnvironmentEvent: state.config.forcedEnvironmentEvent,
      ...updates,
    });
  };

  const buildCurrentSetupSnapshot = (): SavedMatchSetup => ({
    factionId: myFactionId,
    preset: state.config.preset,
    mechanics: { ...state.config.mechanics },
    mode: state.config.mode,
    maxSeats: state.config.maxSeats,
    allOfOne: Boolean(state.config.allOfOne),
    enableThereIsNoGod: Boolean(state.config.enableThereIsNoGod),
    bannedCardIds: [...(state.config.bannedCardIds ?? [])],
    botDifficulty: state.config.botDifficulty,
    practiceCustomDeck: state.config.practiceCustomDeck
      ? [...state.config.practiceCustomDeck]
      : undefined,
    updatedAt: Date.now(),
  });

  const applySavedSetup = (setup: SavedMatchSetup, label: string) => {
    const validFac = availableFactions.find(
      (f) =>
        f.id === setup.factionId &&
        f.cards.length >= MIN_DECK_SIZE &&
        !(orchestratorLockedInConquest && f.id === 'faction_orchestrator')
    );
    if (validFac && me && me.factionId !== validFac.id) {
      onSetFaction(validFac.id);
    }
    if (isHost) {
      updateConfig({
        preset: setup.preset,
        mechanics: { ...setup.mechanics },
        allOfOne: setup.allOfOne,
        enableThereIsNoGod: setup.enableThereIsNoGod,
        bannedCardIds: [...setup.bannedCardIds],
        botDifficulty: setup.botDifficulty ?? state.config.botDifficulty,
        maxSeats:
          !state.config.vsBot &&
          !state.config.isPractice &&
          setup.maxSeats >= seats.length
            ? setup.maxSeats
            : undefined,
        practiceCustomDeck: state.config.isPractice
          ? setup.practiceCustomDeck
          : undefined,
      });
    }
    setPresetNotice(`Setup "${label}" diterapkan.`);
    window.setTimeout(() => setPresetNotice(null), 2400);
  };

  const selectPreset = (preset: PresetId) => {
    if (preset === 'classic') {
      updateConfig({ preset: 'classic', mechanics: { ...PRESETS.classic } });
    } else if (preset === 'tactical') {
      updateConfig({ preset: 'tactical', mechanics: { ...PRESETS.tactical } });
    } else {
      updateConfig({ preset: 'custom' });
    }
  };

  const toggleMechanic = (key: keyof MechanicsConfig) => {
    updateConfig({
      preset: 'custom',
      mechanics: {
        ...state.config.mechanics,
        [key]: !state.config.mechanics[key],
      },
    });
  };

  const selectBotDifficulty = (diff: BotDifficulty) => {
    updateConfig({ botDifficulty: diff });
  };

  const selectMaxRounds = (rounds: number) => {
    updateConfig({ maxRounds: rounds });
  };

  const toggleAllOfOne = () => {
    updateConfig({ allOfOne: !state.config.allOfOne });
  };

  const toggleThereIsNoGod = () => {
    updateConfig({ enableThereIsNoGod: !state.config.enableThereIsNoGod });
  };

  const togglePractice = () => {
    const nextPractice = !state.config.isPractice;
    updateConfig({
      isPractice: nextPractice,
      enableThereIsNoGod: nextPractice ? true : state.config.enableThereIsNoGod,
    });
  };

  const updateBannedCards = (nextBannedIds: string[]) => {
    updateConfig({ bannedCardIds: nextBannedIds });
  };

  const warRoomBackdropUrl =
    myFaction?.bannerImageUrl ||
    myFaction?.leader.artImageUrl ||
    uiSettings.lobbyBgUrl ||
    '';

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0E0D0C] text-[#EFE6D5] flex flex-col justify-between select-none">
      {warRoomBackdropUrl && (
        <img
          src={warRoomBackdropUrl}
          alt=""
          className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-30 transition-opacity duration-500"
          draggable={false}
        />
      )}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, rgba(16,13,12,0.52) 0%, rgba(11,10,10,0.93) 78%), linear-gradient(180deg, rgba(11,10,10,0.82) 0%, rgba(11,10,10,0.45) 40%, rgba(11,10,10,0.95) 100%)',
        }}
      />
      {/* 1. Top War Room Diegetic HUD */}
      <header className="relative z-10 shrink-0 border-b border-[#C9A66B]/20 bg-[#110F0E]/90 safe-x-pad sm:px-5 pt-1.5 pb-1 short-ls-compact-py flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Room Code + Mode + Copy */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 rounded-[2px] border border-[#C9A66B]/55 bg-[#191413] px-2.5 py-0.5 sm:py-1">
              <CrimsonStar className="w-2.5 h-2.5 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-[0.2em] text-[#FFFDF7]">
                {state.roomCode}
              </span>
            </div>
            <div className="hidden md:flex flex-col leading-tight min-w-0">
              <span className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B] truncate">
                {state.config.mode === 'conquest'
                  ? `Perang Lord · ${state.config.maxSeats}P · ${state.config.maxRounds ?? 6}R`
                  : `Duel Klasik · ${state.config.maxSeats}P`}
                {state.config.vsBot ? ' · Bot' : ' · Online'}
              </span>
              {state.config.allOfOne && (
                <span className="text-[9px] font-quill italic text-[#EFE6D5]/80">
                  All of One Aktif
                </span>
              )}
              {state.config.mode !== 'conquest' &&
                state.config.maxSeats === 2 &&
                !state.config.vsBot &&
                !state.config.allOfOne && (
                  <span
                    title="Faksi lawan disembunyikan hingga kedua pemain siap"
                    className="text-[9px] font-quill italic text-[#C9A66B]/85"
                  >
                    Blind Pick
                  </span>
                )}
            </div>
            {!state.config.vsBot && (
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#C9A66B]/55 bg-[#6A1B1A] hover:bg-[#7E2422] px-2 sm:px-2.5 py-1 font-display uppercase tracking-[0.1em] text-[10px] text-[#FFFDF7] transition cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span className="hidden sm:inline">{copied ? 'Tersalin' : 'Undang'}</span>
              </button>
            )}
          </div>

          {/* Right: Utility Shortcuts */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <ScreenOrientationControl />
            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title="Tutorial"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
              <span className="hidden sm:inline">Tutorial</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#C9A66B] hover:text-[#FFFDF7] transition cursor-pointer"
              title="Pengaturan Grafis & Suara"
            >
              <Settings className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden lg:inline">Setting</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPatchNotes(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title={`Patch Notes v${latestPatchVersion}`}
            >
              <FileText className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
              <span className="hidden xl:inline text-[10px]">v{latestPatchVersion}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCodex(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title="Codex Elemen & Efek"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
              <span className="hidden lg:inline">Codex</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHowToPlay(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title="Panduan"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
              <span className="hidden lg:inline">Panduan</span>
            </button>
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title="Profil"
            >
              <Trophy className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
              <span className="hidden lg:inline">Profil</span>
            </button>
            <button
              type="button"
              onClick={() => void enterFullscreenLandscape()}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-[#EFE6D5]/75 hover:text-[#C9A66B] transition cursor-pointer"
              title="Layar Penuh"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#C9A66B]/85" strokeWidth={1.5} />
            </button>
            <span className="text-[#C9A66B]/25 text-xs hidden sm:inline">|</span>
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-display uppercase tracking-[0.12em] text-[#D88280] hover:text-[#FFFDF7] transition cursor-pointer"
              title="Keluar Room"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Brass Hairline Editorial Navigation Tabs */}
        <nav className="flex items-center justify-center sm:justify-start gap-2 sm:gap-5 overflow-x-auto slim-scroll">
          {(
            [
              { id: 'faksi', label: 'FAKSI & DOSSIER' },
              { id: 'kursi', label: `PEMAIN (${seats.length}/${state.config.maxSeats})` },
              { id: 'aturan', label: `ATURAN (${state.config.preset.toUpperCase()})` },
              { id: 'preset', label: 'PRESET & META' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-2 sm:px-2.5 py-1 sm:py-1.5 font-display text-[10px] sm:text-xs font-semibold tracking-[0.16em] uppercase transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-[#EFE6D5]'
                    : 'text-[#D9D2C5]/55 hover:text-[#C9A66B]'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#C9A66B]" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Error Strip if present */}
      {actionError && (
        <div className="shrink-0 mx-3 mt-1 rounded-lg bg-[#551414]/60 border border-[#7E2422] px-3 py-1 text-xs text-[#FFFDF7] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-[#E06D6B] shrink-0" />
          <span className="truncate">{actionError}</span>
        </div>
      )}
      {duplicateFactionIds.size > 0 && (
        <div className="shrink-0 mx-3 mt-1 rounded-lg border border-[#F59E0B]/60 bg-[#451A03]/80 px-3 py-1.5 text-xs text-[#FEF3C7] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          <span>
            {factionCapacityExceeded
              ? 'Mode Wilayah membutuhkan faksi valid yang cukup untuk semua pemain. Tambahkan faksi atau kurangi jumlah pemain.'
              : 'Mode Wilayah mewajibkan faksi berbeda. Pilih faksi yang belum dipakai sebelum semua pemain siap.'}
          </span>
        </div>
      )}

      {/* 2. Zero-Scroll Main Stage (Split Views per Tab, internal scrolling only inside bounded cards) */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto safe-x-pad sm:px-5 py-1.5 sm:py-2.5 lg:py-3 overflow-hidden">
        {/* TAB 1: FAKSI & DOSSIER */}
        {activeTab === 'faksi' && (
          <div className="h-full flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 gap-2 sm:gap-3 lg:gap-4 min-h-0">
            {/* Portrait-Only Sub-View Switcher so Roster & Dossier never crush each other */}
            <div className="flex landscape:hidden md:hidden shrink-0 items-center gap-1.5 rounded-xl border border-[#3C3C3C] bg-[#141313] p-1">
              <button
                type="button"
                onClick={() => setMobileFaksiPane('roster')}
                className={`flex-1 rounded-lg py-1.5 px-2 text-[11px] font-bold transition cursor-pointer ${
                  mobileFaksiPane === 'roster'
                    ? 'bg-[#7E2422] text-[#FFFDF7] shadow'
                    : 'text-[#D9D9D9]/75'
                }`}
              >
                Pilih Faksi ({availableFactions.filter((f) => f.cards.length >= MIN_DECK_SIZE).length})
              </button>
              <button
                type="button"
                onClick={() => setMobileFaksiPane('dossier')}
                className={`flex-1 rounded-lg py-1.5 px-2 text-[11px] font-bold truncate transition cursor-pointer ${
                  mobileFaksiPane === 'dossier'
                    ? 'bg-[#92400E] text-[#FDE68A] shadow'
                    : 'text-[#D9D9D9]/75'
                }`}
              >
                Dossier: {myFaction?.authorName ?? 'Faksi'}
              </button>
            </div>

            {/* Left: Ornate Faction Portrait Grid */}
            <section
              className={`landscape:col-span-7 md:col-span-7 flex-1 landscape:flex-none md:flex-none flex-col min-h-0 rounded-2xl border border-[#3C3C3C] bg-[#141313]/90 p-2 sm:p-3 overflow-hidden ${
                mobileFaksiPane === 'dossier' ? 'hidden landscape:flex md:flex' : 'flex'
              }`}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-[#2A2626] mb-1.5">
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                  {isSpectator
                    ? 'Roster Faksi Aktif'
                    : 'Pilih Faksi Anda'}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-[#D9D9D9]/65">
                    {availableFactions.filter((f) => f.cards.length >= MIN_DECK_SIZE).length} faksi siap
                  </span>
                  {myFaction && (
                    <button
                      type="button"
                      onClick={() => setMobileFaksiPane('dossier')}
                      className="inline-flex landscape:hidden md:hidden rounded border border-[#A6834B]/70 bg-[#211A14] px-2 py-0.5 text-[10px] font-bold text-[#FDE68A] cursor-pointer"
                    >
                      Dossier →
                    </button>
                  )}
                </div>
              </div>

              {/* Edition / Issue Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                {(
                  [
                    { id: 'all', label: 'Semua Edisi', title: 'Tampilkan seluruh faksi' },
                    { id: 'classic', label: 'Classic', title: FACTION_EDITIONS.classic.label },
                    {
                      id: 'issue_1',
                      label: 'Issue #1: Nightmares',
                      title: FACTION_EDITIONS.issue_1.label,
                    },
                  ] as const
                ).map((tab) => {
                  const activeTabBtn = editionFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      title={tab.title}
                      onClick={() => setEditionFilter(tab.id)}
                      className={`rounded-[2px] border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${
                        activeTabBtn
                          ? tab.id === 'issue_1'
                            ? 'border-[#C9A66B] bg-[#551414] text-[#EFE6D5]'
                            : 'border-[#C9A66B] bg-[#241C16] text-[#EFE6D5]'
                          : 'border-[#3C3C3C] bg-[#141211] text-[#D9D2C5]/70 hover:border-[#C9A66B]/55 hover:text-[#EFE6D5]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
                {editionFilter === 'issue_1' && (
                  <span className="text-[10px] font-quill italic text-[#C9A66B] truncate">
                    {FACTION_EDITIONS.issue_1.label}
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto slim-scroll pr-1 grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 content-start">
                {availableFactions
                  .filter(
                    (f) =>
                      editionFilter === 'all' ||
                      getFactionEdition(f) === editionFilter
                  )
                  .map((f) => {
                  const active = myFaction?.id === f.id;
                  const fEdition = getFactionEdition(f);
                  const valid = f.cards.length >= MIN_DECK_SIZE;
                  const takenByOther = factionIdsTakenByOthers.has(f.id);
                  const lockedByCampaign =
                    orchestratorLockedInConquest && f.id === 'faction_orchestrator';
                  const balanceStatus = balanceStatuses[f.id];
                  const meta = metaStats?.factions[f.id];
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={!valid || isSpectator || takenByOther || lockedByCampaign}
                      title={
                        lockedByCampaign
                          ? 'Tamatkan seluruh babak Mode Campaign untuk membuka Orchestrator di Battle Wilayah!'
                          : undefined
                      }
                      onClick={() => {
                        if (!lockedByCampaign) onSetFaction(f.id);
                      }}
                      className={`group relative overflow-hidden rounded-[2px] border text-left transition flex flex-col justify-between min-h-[84px] lg:min-h-[132px] ${
                        !valid || takenByOther || lockedByCampaign
                          ? 'opacity-40 cursor-not-allowed border-[#2D2A2A] bg-[#121111]'
                          : active
                            ? 'border-[#C9A66B] ring-1 ring-[#7E2422] bg-[#1F1515] shadow-lg cursor-pointer'
                            : 'border-[#3C3C3C]/85 bg-[#151313] hover:border-[#C9A66B]/70 cursor-pointer'
                      }`}
                    >
                      {(f.bannerImageUrl || f.leader.artImageUrl) && (
                        <img
                          src={f.bannerImageUrl || f.leader.artImageUrl}
                          alt={f.leader.name}
                          className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:opacity-65 transition-opacity"
                        />
                      )}
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background: `linear-gradient(to top, rgba(16,13,14,0.96) 22%, rgba(16,13,14,0.35) 100%)`,
                        }}
                      />

                      <div className="relative z-10 p-1.5 sm:p-2 flex items-start justify-between gap-1">
                        {f.emblemImageUrl ? (
                          <img
                            src={f.emblemImageUrl}
                            alt=""
                            className="w-5 h-5 rounded object-cover border border-[#D4A351]/80 bg-[#141313] shrink-0"
                          />
                        ) : (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0 mt-0.5"
                            style={{ backgroundColor: f.accentColor }}
                          />
                        )}
                        <div className="flex items-center gap-1">
                          {fEdition === 'issue_1' && (
                            <span
                              title={FACTION_EDITIONS.issue_1.label}
                              className="rounded-[2px] bg-[#551414]/95 border border-[#C9A66B]/70 px-1 py-0.2 text-[7px] font-bold uppercase tracking-[0.14em] text-[#EFE6D5]"
                            >
                              ISSUE #1
                            </span>
                          )}
                          {lockedByCampaign && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#450A0A]/95 border border-[#EF4444]/70 px-1.5 py-0.5 text-[8px] font-bold text-[#FECACA]">
                              <Lock className="w-2.5 h-2.5" />
                              CAMPAIGN
                            </span>
                          )}
                          {takenByOther && (
                            <span className="rounded bg-[#451A03]/90 border border-[#F59E0B]/60 px-1 py-0.2 text-[8px] font-bold text-[#FEF3C7]">
                              TERPILIH
                            </span>
                          )}
                          {meta && meta.matches > 0 && (
                            <span className="rounded bg-[#141313]/90 border border-[#A6834B]/60 px-1 py-0.2 text-[8px] font-bold text-[#FDE68A]">
                              {Math.round(meta.winRate)}% WR
                            </span>
                          )}
                          {balanceStatus && (
                            <BalanceStatusBadge
                              status={balanceStatus.status}
                              title={balanceStatus.summary}
                            />
                          )}
                        </div>
                      </div>

                      <div className="relative z-10 p-1.5 sm:p-2 space-y-0.5">
                        <div className="font-gothic text-sm sm:text-base text-[#FFFDF7] leading-tight truncate">
                          {f.authorName}
                        </div>
                        <div className="text-[9px] text-[#D9D9D9]/80 truncate">
                          {f.cards.length} kartu • {f.leader.skillName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right: Heroic Faction Showcase Stage (Game Character-Select Layout) */}
            <section
              className={`landscape:col-span-5 md:col-span-5 flex-1 landscape:flex-none md:flex-none flex-col min-h-0 grimoire-frame rounded-[2px] overflow-hidden ${
                mobileFaksiPane === 'roster' ? 'hidden landscape:flex md:flex' : 'flex'
              }`}
            >
              {myFaction ? (() => {
                const analysis = analyzeFaction(myFaction);
                const fMeta = metaStats?.factions[myFaction.id];
                const showcaseArt =
                  myFaction.bannerImageUrl ||
                  myFaction.leader.artImageUrl ||
                  myFaction.emblemImageUrl;
                return (
                  <>
                    {/* Heroic Leader Splash Header */}
                    <div className="shrink-0 relative min-h-[112px] lg:min-h-[148px] p-3 lg:p-4 border-b border-[#C9A66B]/22 bg-[#161211] flex flex-col justify-end overflow-hidden">
                      {showcaseArt && (
                        <>
                          <img
                            src={showcaseArt}
                            alt={myFaction.authorName}
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-top opacity-55"
                            draggable={false}
                          />
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(16,13,12,0.18) 0%, rgba(16,13,12,0.94) 92%)',
                            }}
                          />
                        </>
                      )}
                      <div className="relative z-10 flex items-end gap-3">
                        {myFaction.emblemImageUrl ? (
                          <img
                            src={myFaction.emblemImageUrl}
                            alt={myFaction.authorName}
                            className="w-11 h-11 lg:w-12 lg:h-12 rounded-[2px] object-cover border border-[#C9A66B]/75 bg-[#12100F] shrink-0"
                          />
                        ) : (
                          <div
                            className="w-11 h-11 lg:w-12 lg:h-12 rounded-[2px] border border-[#C9A66B]/75 flex items-center justify-center shrink-0"
                            style={{ backgroundColor: myFaction.themeColor }}
                          >
                            <Crown className="w-5 h-5 text-[#C9A66B]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[9px] font-display uppercase tracking-[0.2em] text-[#C9A66B] truncate">
                            {myFaction.universeTitle}
                          </div>
                          <h2 className="font-gothic text-xl lg:text-3xl text-[#FFFDF7] leading-none truncate mt-0.5">
                            {myFaction.authorName}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="antique-tag px-1.5 py-0.5 text-[8px] font-semibold text-[#C9A66B]">
                              {analysis.specialty}
                            </span>
                            {fMeta && fMeta.matches > 0 && (
                              <span className="antique-tag px-1.5 py-0.5 text-[8px] text-[#EFE6D5]/85">
                                WR {Math.round(fMeta.winRate)}%
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Scrollable Faction Lore & Leader Decree (Clean Game Showcase; Analytics Collapsible) */}
                    <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 lg:p-4 space-y-3 text-xs">
                      {myFaction.description && (
                        <p className="font-quill italic text-xs sm:text-sm text-[#D9D2C5]/85 leading-relaxed">
                          {myFaction.description}
                        </p>
                      )}

                      <div className="border-l-2 border-[#C9A66B]/75 bg-[#171312]/80 pl-3 pr-2 py-2 space-y-1">
                        <div className="font-display text-[10px] uppercase tracking-[0.16em] text-[#C9A66B] flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">
                            {myFaction.leader.name} · {myFaction.leader.skillName}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#EFE6D5]/85 leading-snug">
                          {myFaction.leader.description}
                        </p>
                      </div>

                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowTacticalAnalysis((v) => !v)}
                          className="w-full flex items-center justify-between py-1.5 border-t border-b border-[#C9A66B]/18 font-display text-[10px] uppercase tracking-[0.16em] text-[#C9A66B]/90 hover:text-[#FFFDF7] transition cursor-pointer"
                        >
                          <span>Analisis Taktis Dek ({myFaction.cards.length} Kartu)</span>
                          <span>{showTacticalAnalysis ? 'Tutup −' : 'Buka +'}</span>
                        </button>
                      </div>

                      {showTacticalAnalysis && (
                        <div className="space-y-3 pt-1 animate-reveal-pop">
                          <div className="grid grid-cols-4 divide-x divide-[#C9A66B]/20 border border-[#C9A66B]/20 bg-[#141211] py-1.5 text-center">
                            <div className="px-1">
                              <div className="text-[8px] font-display uppercase tracking-wider text-[#D9D2C5]/60">Power</div>
                              <div className="font-display font-bold text-[#EFE6D5]">{analysis.avgPower}</div>
                            </div>
                            <div className="px-1">
                              <div className="text-[8px] font-display uppercase tracking-wider text-[#D88280]">Kontrol</div>
                              <div className="font-display font-bold text-[#EFE6D5]">{analysis.controlCount}</div>
                            </div>
                            <div className="px-1">
                              <div className="text-[8px] font-display uppercase tracking-wider text-[#C9A66B]">Tahan</div>
                              <div className="font-display font-bold text-[#EFE6D5]">{analysis.defenseCount}</div>
                            </div>
                            <div className="px-1">
                              <div className="text-[8px] font-display uppercase tracking-wider text-[#D9D2C5]">Kombo</div>
                              <div className="font-display font-bold text-[#EFE6D5]">{analysis.comboCount}</div>
                            </div>
                          </div>

                          <CardRelationGraph
                            factions={Object.values(state.factionsSnapshot)}
                            factionId={myFaction.id}
                            compact
                          />

                          <CardStatsRadar
                            factions={Object.values(state.factionsSnapshot)}
                            factionId={myFaction.id}
                            compact
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] pt-1 border-t border-[#C9A66B]/15">
                            <div className="border-l-2 border-[#C9A66B]/60 pl-2.5 space-y-1">
                              <div className="inline-flex items-center gap-1 font-display uppercase tracking-[0.14em] text-[10px] text-[#C9A66B]">
                                <TrendingUp className="w-3 h-3" strokeWidth={1.5} />
                                Kelebihan
                              </div>
                              <ul className="space-y-0.5 text-[#EFE6D5]/80 list-disc pl-3.5">
                                {analysis.strengths.map((s) => (
                                  <li key={s}>{s}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="border-l-2 border-[#7E2422] pl-2.5 space-y-1">
                              <div className="inline-flex items-center gap-1 font-display uppercase tracking-[0.14em] text-[10px] text-[#D88280]">
                                <TrendingDown className="w-3 h-3" strokeWidth={1.5} />
                                Kelemahan
                              </div>
                              <ul className="space-y-0.5 text-[#EFE6D5]/80 list-disc pl-3.5">
                                {analysis.weaknesses.map((w) => (
                                  <li key={w}>{w}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bottom Dossier Action Row */}
                    <div className="shrink-0 p-2 border-t border-[#C9A66B]/20 bg-[#12100F] flex flex-wrap gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => setVaultFactionId(myFaction.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[#C9A66B]/55 bg-[#191614] hover:border-[#C9A66B] hover:bg-[#231D18] py-1.5 px-2 font-display uppercase tracking-[0.12em] text-[10px] sm:text-[11px] text-[#EFE6D5] transition cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.5} />
                        Vault Kartu
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuffFactionId(myFaction.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[#C9A66B]/30 bg-[#151312] hover:border-[#C9A66B]/70 hover:bg-[#1E1A17] py-1.5 px-2 font-display uppercase tracking-[0.12em] text-[10px] sm:text-[11px] text-[#D9D2C5] hover:text-[#EFE6D5] transition cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" strokeWidth={1.5} />
                        Riwayat Buff
                      </button>
                      {state.config.isPractice && isHost && (
                        <button
                          type="button"
                          onClick={() => setShowPracticeModal(true)}
                          className="inline-flex items-center justify-center gap-1 rounded-[2px] border border-[#C9A66B]/75 bg-[#6A1B1A] hover:bg-[#7E2422] py-1.5 px-2.5 font-display uppercase tracking-[0.12em] text-[10px] sm:text-[11px] text-[#FFFDF7] transition cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                          Dek Sandbox
                        </button>
                      )}
                    </div>
                  </>
                );
              })() : null}
            </section>
          </div>
        )}

        {/* TAB 2: PEMAIN & KURSI */}
        {activeTab === 'kursi' && (
          <div className="h-full flex flex-col gap-2.5 min-h-0 overflow-hidden">
            {(isHost && !state.config.vsBot && !state.config.isPractice) || state.config.vsBot ? (
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A6834B]/60 bg-[#181515] px-3.5 py-2">
                {isHost && !state.config.vsBot && !state.config.isPractice && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#FDE68A]">Kapasitas Room:</span>
                    {[2, 3, 4, 5, 6].map((count) => (
                      <button
                        key={count}
                        type="button"
                        disabled={count < seats.length || count === state.config.maxSeats}
                        onClick={() => onSetConfig({ maxSeats: count })}
                        className={`rounded-md border px-2.5 py-1 text-xs font-bold transition disabled:opacity-50 ${
                          count === state.config.maxSeats
                            ? 'border-[#FDE68A] bg-[#D4A351] text-[#141313]'
                            : 'border-[#3C3C3C] bg-[#141313] text-[#D9D9D9] hover:border-[#A6834B] cursor-pointer'
                        }`}
                      >
                        {count}P
                      </button>
                    ))}
                  </div>
                )}

                {(state.config.vsBot ||
                  (canManageConquestBots && seats.some((seat) => seat.isBot))) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#D4A351]">Kecerdasan Bot:</span>
                    {(
                      [
                        { id: 'casual', label: 'Santai' },
                        { id: 'tactical', label: 'Taktis' },
                      ] as const
                    ).map((d) => {
                      const active = (state.config.botDifficulty ?? 'tactical') === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => selectBotDifficulty(d.id)}
                          className={`px-3 py-1 rounded-md text-xs font-bold border transition cursor-pointer disabled:opacity-70 ${
                            active
                              ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                              : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            <div className="flex-1 min-h-0 overflow-y-auto slim-scroll pr-1 grid grid-cols-1 landscape:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 content-start">
              {Array.from({ length: state.config.maxSeats }).map((_, idx) => {
                const p = seats[idx];
                if (!p) {
                  return (
                    <div
                      key={`empty_${idx}`}
                      className="rounded-xl border border-dashed border-[#A6834B]/40 bg-[#141313]/75 p-3 sm:p-4 flex flex-col items-center justify-center text-center min-h-[100px] lg:min-h-[140px]"
                    >
                      <div className="w-8 h-8 rounded-full border border-[#A6834B]/40 bg-[#1B1715] flex items-center justify-center mb-1.5">
                        <Users className="w-4 h-4 text-[#A6834B]" />
                      </div>
                      <div className="font-gothic text-base text-[#EAE6DF]">Menunggu Penantang...</div>
                      <div className="text-[10px] text-[#D9D9D9]/65 mt-0.5">
                        Kode: <strong className="font-mono text-[#FDE68A]">{state.roomCode}</strong>
                      </div>
                      {isHost && canManageConquestBots && (
                        <button
                          type="button"
                          onClick={onAddBot}
                          className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#D4A351]/70 bg-[#261E14] px-2.5 py-1 text-[10px] font-bold text-[#FDE68A] hover:border-[#FDE68A] cursor-pointer"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          Isi Kursi dengan Bot
                        </button>
                      )}
                    </div>
                  );
                }
                const isViewer = p.seatId === state.viewerSeatId;
                const isBlindHidden = p.factionId === HIDDEN_FACTION_ID;
                const fac = isBlindHidden
                  ? undefined
                  : availableFactions.find((f) => f.id === p.factionId) ??
                    state.factionsSnapshot[p.factionId];
                const facBg = fac?.bannerImageUrl || fac?.leader.artImageUrl;
                return (
                  <div
                    key={p.seatId}
                    className={`relative overflow-hidden rounded-xl border-2 bg-[#141313] p-3.5 space-y-2.5 flex flex-col justify-between shadow-lg ${
                      p.ready
                        ? 'border-[#D4A351] ring-1 ring-[#7E2422]/70'
                        : 'border-[#3C3C3C]'
                    }`}
                  >
                    {facBg && (
                      <>
                        <img
                          src={facBg}
                          alt=""
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(160deg, rgba(16,13,14,0.88) 15%, rgba(16,13,14,0.96) 100%)',
                          }}
                        />
                      </>
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {p.isHost && <Crown className="w-4 h-4 text-[#D4A351] shrink-0" />}
                        {isViewer && <PlayerRankBadge size="sm" />}
                        <span className="font-gothic text-xl text-[#FFFDF7] truncate">{p.name}</span>
                        {isViewer && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#3C3C3C] text-[#FFFDF7]">
                            Anda
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#551414] text-[#FFFDF7]">
                            Bot
                          </span>
                        )}
                        {!p.isBot && !p.connected && (
                          <WifiOff className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          p.ready
                            ? 'bg-[#143320] border-[#4ADE80]/60 text-[#86EFAC]'
                            : 'bg-[#262323] border-[#3C3C3C] text-[#D9D9D9]/75'
                        }`}
                      >
                        {p.ready ? 'SIAP' : 'Menunggu'}
                      </span>
                    </div>

                    {isBlindHidden ? (
                      <div className="relative z-10 rounded-lg border border-[#551414]/80 bg-[#191616]/90 p-2.5 flex items-center gap-2.5">
                        <div className="w-10 h-12 rounded border border-[#A6834B]/50 bg-[#1F1517] flex items-center justify-center text-[#D4A351] font-gothic text-lg shrink-0">
                          ?
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-xs text-[#FDE68A] truncate">
                            Faksi Tersembunyi (Blind Pick)
                          </div>
                          <div className="text-[10px] text-[#D9D9D9]/75">
                            Terbuka otomatis saat kedua pemain siap.
                          </div>
                        </div>
                      </div>
                    ) : (
                      fac && (
                        <div className="relative z-10 rounded-lg border border-[#3C3C3C]/90 bg-[#191616]/90 p-2.5 flex items-center gap-2.5">
                          {(fac.emblemImageUrl || fac.leader.artImageUrl) && (
                            <img
                              src={fac.emblemImageUrl || fac.leader.artImageUrl}
                              alt={fac.authorName}
                              className="w-10 h-12 rounded object-cover border border-[#A6834B]/60 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-xs text-[#FDE68A] truncate">
                              {fac.authorName}
                            </div>
                            <div className="text-[10px] text-[#D9D9D9]/75 truncate">
                              {fac.leader.skillName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setVaultFactionId(fac.id)}
                            className="shrink-0 rounded border border-[#A6834B]/60 px-2 py-1 text-[10px] text-[#D4A351] hover:bg-[#2A221B] cursor-pointer"
                          >
                            Vault
                          </button>
                        </div>
                      )
                    )}

                    {isHost && !isViewer && !p.isBot && (
                      <div className="relative z-10 flex justify-end">
                        {confirmKickSeatId === p.seatId ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onKickPlayer(p.seatId);
                                setConfirmKickSeatId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded bg-[#7E2422] px-2 py-0.5 text-[10px] font-bold text-[#FFFDF7] cursor-pointer"
                            >
                              <UserX className="w-3 h-3" />
                              Yakin Kick?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKickSeatId(null)}
                              className="rounded border border-[#3C3C3C] px-2 py-0.5 text-[10px] text-[#D9D9D9] cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKickSeatId(p.seatId)}
                            className="inline-flex items-center gap-1 rounded border border-[#7E2422] px-2 py-0.5 text-[10px] text-[#FCA5A5] hover:bg-[#551414]/40 cursor-pointer"
                          >
                            <UserX className="w-3 h-3" />
                            Kick
                          </button>
                        )}
                      </div>
                    )}
                    {isHost && canManageConquestBots && p.isBot && (
                      <div className="relative z-10 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onRemoveBot(p.seatId)}
                          className="inline-flex items-center gap-1 rounded border border-[#7E2422] px-2 py-0.5 text-[10px] text-[#FCA5A5] hover:bg-[#551414]/40 cursor-pointer"
                        >
                          <UserX className="h-3 w-3" />
                          Hapus Bot
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: ATURAN & MEKANIK */}
        {activeTab === 'aturan' && (
          <div className="h-full flex flex-col overflow-y-auto slim-scroll landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 landscape:overflow-hidden md:overflow-hidden gap-2.5 lg:gap-3 min-h-0">
            {/* Left: Mode, Preset & Varian */}
            <section className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll pr-1 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'classic', label: 'Klasik', icon: Shield, desc: 'Bersih & seimbang' },
                    { id: 'tactical', label: 'Taktis', icon: Zap, desc: 'Overload & Link' },
                    { id: 'custom', label: 'Kustom', icon: Sparkles, desc: 'Atur manual' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = state.config.preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => selectPreset(item.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        isHost ? 'cursor-pointer' : 'cursor-default opacity-80'
                      } ${
                        active
                          ? 'bg-gradient-to-br from-[#2C1516] to-[#1A1313] border-[#D4A351] ring-1 ring-[#D4A351]/60 text-[#FFFDF7] shadow-lg'
                          : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9] hover:border-[#A6834B]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-gothic text-base">
                        <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#FDE68A]' : 'text-[#7E2422]'}`} />
                        {item.label}
                      </div>
                      <div className={`text-[10px] ${active ? 'text-[#FDE68A]/80' : 'text-[#D9D9D9]/70'}`}>
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4A351]/60 bg-[#1F1914] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FDE68A] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#D4A351]" />
                      Mode All of One (32 Kartu Lintas Faksi)
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/75 truncate">
                      12 kartu awal, 3x Mulligan, +4 tarik tiap ronde.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={toggleAllOfOne}
                    className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border ${
                      state.config.allOfOne
                        ? 'bg-[#D4A351] border-[#FDE68A] text-[#141313]'
                        : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                    } ${isHost ? 'cursor-pointer' : 'opacity-70'}`}
                  >
                    {state.config.allOfOne ? 'AKTIF' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#B45309]/70 bg-[#1C140E] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FBBF24] flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Event Kosmis: There is No God &amp; The Null
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/75 truncate">
                      Boss Loop Abadi 666 Power &amp; ritual Pantheon The Null.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={toggleThereIsNoGod}
                    className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border ${
                      state.config.enableThereIsNoGod
                        ? 'bg-[#B45309] border-[#FBBF24] text-[#FFFDF7]'
                        : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                    } ${isHost ? 'cursor-pointer' : 'opacity-70'}`}
                  >
                    {state.config.enableThereIsNoGod ? 'AKTIF' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#7E2422]/70 bg-[#1B1314] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FCA5A5] flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5 text-[#EF4444]" />
                      Ban Kartu Host ({state.config.bannedCardIds?.length ?? 0} Terlarang)
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/75 truncate">
                      Plus fase Ban 30 detik in-game sebelum Mulligan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBanModalOpen(true)}
                    className="shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border border-[#E06D6B]/70 bg-[#551414] hover:bg-[#7E2422] text-[#FFFDF7] cursor-pointer"
                  >
                    {isHost ? 'Atur Ban' : 'Lihat Ban'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4A351]/60 bg-[#211A12] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FDE68A] flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Mode Latihan Sandbox (99.999G)
                    </div>
                    <p className="text-[10px] text-[#D9D9D9]/75 truncate">
                      {state.config.isPractice
                        ? `${state.config.practiceCustomDeck?.length || 0} kartu kustom dipilih`
                        : 'Dek bebas & beli sepuasnya di Toko.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {state.config.isPractice && isHost && (
                      <button
                        type="button"
                        onClick={() => setShowPracticeModal(true)}
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold border border-[#F59E0B] bg-[#78350F] text-[#FFFDF7] cursor-pointer"
                      >
                        Atur Dek
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={togglePractice}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                        state.config.isPractice
                          ? 'bg-[#B45309] border-[#FBBF24] text-[#FFFDF7]'
                          : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                      } ${isHost ? 'cursor-pointer' : 'opacity-70'}`}
                    >
                      {state.config.isPractice ? 'AKTIF' : 'OFF'}
                    </button>
                  </div>
                </div>

                {state.config.mode === 'conquest' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#7E2422]/60 bg-[#191414] px-3 py-2">
                    <span className="text-xs font-bold text-[#FFFDF7]">Ronde Perang Lord</span>
                    <div className="flex items-center gap-1">
                      {[5, 6, 7, 8, 10].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={!isHost}
                          onClick={() => selectMaxRounds(r)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                            (state.config.maxRounds ?? 6) === r
                              ? 'bg-[#7E2422] border-[#E06D6B] text-[#FFFDF7]'
                              : 'bg-[#141313] border-[#3C3C3C] text-[#D9D9D9]'
                          } ${isHost ? 'cursor-pointer' : 'opacity-70'}`}
                        >
                          {r}R
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right: 5 Mechanic Toggles */}
            <section className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll pr-1 rounded-2xl border border-[#3C3C3C] bg-[#141313] p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-[#2C2828] pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                  <Sliders className="w-3.5 h-3.5 text-[#D4A351]" />
                  <span>Saklar Mekanik Arena</span>
                </div>
                {!isHost && (
                  <span className="text-[10px] font-quill italic text-[#D9D9D9]/65">
                    Hanya Host yang dapat mengubah
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {MECHANIC_INFO.map((m) => {
                  const enabled = state.config.mechanics[m.key];
                  return (
                    <button
                      key={m.key}
                      type="button"
                      disabled={!isHost}
                      onClick={() => toggleMechanic(m.key)}
                      className={`w-full text-left flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 border transition ${
                        isHost ? 'cursor-pointer hover:bg-[#1E1A1A]' : 'cursor-default opacity-80'
                      } ${
                        enabled
                          ? 'border-[#7E2422] bg-[#1B1515]'
                          : 'border-[#2C2828] bg-[#131212]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-gothic text-base text-[#7E2422] leading-none pt-0.5">
                          {m.index}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#FFFDF7] truncate">
                            {m.label}
                          </div>
                          <div className="text-[10px] text-[#D9D9D9]/75 leading-snug">
                            {m.desc}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          enabled
                            ? 'bg-[#7E2422] text-[#FFFDF7]'
                            : 'bg-[#2C2A2A] text-[#D9D9D9]/75'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: PRESET & META */}
        {activeTab === 'preset' && (
          <div className="h-full flex flex-col overflow-y-auto slim-scroll landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 landscape:overflow-hidden md:overflow-hidden gap-2.5 lg:gap-3 min-h-0">
            <section className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll grimoire-frame rounded-[2px] p-3 sm:p-3.5 space-y-2.5 sm:space-y-3">
              <div className="flex items-center gap-2 border-b border-[#2C2828] pb-2">
                <Bookmark className="w-4 h-4 text-[#D4A351]" />
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-[#FFFDF7]">
                    Preset Deck &amp; Setup Match
                  </h2>
                  <p className="text-[10px] text-[#D9D9D9]/70">
                    Muat setup match sebelumnya, simpan slot preset, atau impor kode preset.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {lastSetup && (
                  <button
                    type="button"
                    onClick={() => applySavedSetup(lastSetup, 'Match Sebelumnya')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A1D12] hover:bg-[#3A2717] border border-[#D4A351]/80 px-3 py-1.5 text-[11px] font-semibold text-[#FDE68A] cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Pakai Setup Match Sebelumnya
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetForm((v) => !v);
                    setShowImportForm(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1D1919] hover:bg-[#282222] border border-[#3C3C3C] hover:border-[#A6834B] px-3 py-1.5 text-[11px] font-medium text-[#D9D9D9] cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#D4A351]" />
                  Simpan Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowImportForm((v) => !v);
                    setShowPresetForm(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1D1919] hover:bg-[#282222] border border-[#3C3C3C] hover:border-[#7DD3FC] px-3 py-1.5 text-[11px] font-medium text-[#D9D9D9] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#7DD3FC]" />
                  Impor Kode
                </button>
              </div>

              {showPresetForm && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="Nama preset..."
                    className="flex-1 min-w-[180px] rounded-md border border-[#3C3C3C] bg-[#0F0E0E] px-2.5 py-1.5 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#D4A351]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = saveMatchPreset(
                        presetNameInput || 'Preset Saya',
                        buildCurrentSetupSnapshot()
                      );
                      setSavedPresets(next);
                      setPresetNameInput('');
                      setShowPresetForm(false);
                      setPresetNotice('Preset baru disimpan!');
                      window.setTimeout(() => setPresetNotice(null), 2200);
                    }}
                    className="rounded-md bg-[#7E2422] hover:bg-[#551414] px-3 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              )}

              {showImportForm && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={importCodeInput}
                    onChange={(e) => setImportCodeInput(e.target.value)}
                    placeholder="Tempel kode LB1:..."
                    className="flex-1 min-w-[180px] rounded-md border border-[#3C3C3C] bg-[#0F0E0E] px-2.5 py-1.5 text-xs font-mono text-[#FFFDF7] focus:outline-none focus:border-[#7DD3FC]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = importPresetCode(importCodeInput);
                      if (!parsed.ok) {
                        setPresetNotice(parsed.error);
                        window.setTimeout(() => setPresetNotice(null), 2600);
                        return;
                      }
                      const next = saveMatchPreset(parsed.name, parsed.setup);
                      setSavedPresets(next);
                      setImportCodeInput('');
                      setShowImportForm(false);
                      applySavedSetup(parsed.setup, parsed.name);
                    }}
                    className="rounded-[2px] bg-[#6A1B1A] border border-[#C9A66B]/65 hover:bg-[#7E2422] px-3 py-1.5 font-display uppercase tracking-wider text-[10px] text-[#FFFDF7] cursor-pointer"
                  >
                    Muat &amp; Simpan
                  </button>
                </div>
              )}

              {presetNotice && (
                <div className="text-[11px] font-semibold text-[#86EFAC]">{presetNotice}</div>
              )}

              {savedPresets.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#3C3C3C] p-3 text-center text-xs text-[#D9D9D9]/65">
                  Belum ada preset tersimpan. Klik "Simpan Preset" untuk menyimpan setup saat ini.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {savedPresets.map((p) => {
                    const facName =
                      availableFactions.find((f) => f.id === p.setup.factionId)
                        ?.authorName ?? p.setup.factionId;
                    return (
                      <div
                        key={p.id}
                        className="inline-flex items-center rounded-lg border border-[#3C3C3C] bg-[#141313] overflow-hidden text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => applySavedSetup(p.setup, p.name)}
                          className="px-2.5 py-1 text-[#FFFDF7] hover:bg-[#241E1E] cursor-pointer flex items-center gap-1.5"
                        >
                          <span className="font-semibold text-[#FDE68A]">{p.name}</span>
                          <span className="text-[10px] text-[#D9D9D9]/65">• {facName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const code = exportPresetCode(p.name, p.setup);
                            void navigator.clipboard?.writeText(code);
                            setPresetNotice(`Kode preset "${p.name}" disalin!`);
                            window.setTimeout(() => setPresetNotice(null), 2200);
                          }}
                          className="px-1.5 py-1 text-[#D9D9D9]/65 hover:text-[#7DD3FC] hover:bg-[#16212C] border-l border-[#3C3C3C] cursor-pointer"
                          title="Salin kode preset"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavedPresets(deleteMatchPreset(p.id))}
                          className="px-1.5 py-1 text-[#D9D9D9]/60 hover:text-[#FCA5A5] hover:bg-[#2B1414] border-l border-[#3C3C3C] cursor-pointer"
                          aria-label={`Hapus preset ${p.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll grimoire-frame rounded-[2px] p-3 sm:p-3.5 space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between border-b border-[#2C2828] pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
                  <Trophy className="w-4 h-4 text-[#D4A351]" />
                  <span>Statistik Meta Server ({metaStats?.totalMatches ?? 0} Match)</span>
                </div>
              </div>

              {!metaStats || metaStats.totalMatches === 0 ? (
                <p className="rounded-lg border border-dashed border-[#3C3C3C] p-4 text-center text-xs text-[#D9D9D9]/65">
                  Belum ada data match tercatat di server ini.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {Object.entries(metaStats.factions)
                      .filter(([, s]) => s.matches > 0)
                      .sort((a, b) => b[1].winRate - a[1].winRate)
                      .slice(0, 8)
                      .map(([fId, s]) => {
                        const facName =
                          availableFactions.find((f) => f.id === fId)?.authorName ??
                          state.factionsSnapshot[fId]?.authorName ??
                          fId;
                        return (
                          <div
                            key={fId}
                            className="rounded-lg border border-[#3C3C3C] bg-[#141313] px-2.5 py-2 space-y-1 text-[11px]"
                            title={`${s.wins} menang, ${s.losses ?? 0} kalah, ${s.draws ?? 0} seri`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#FFFDF7] truncate">{facName}</span>
                              <span className="font-mono font-bold text-[#86EFAC] shrink-0">
                                {Math.round(s.winRate)}% ({s.matches}M)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#262323] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#7E2422] via-[#D4A351] to-[#86EFAC]"
                                style={{ width: `${Math.min(100, Math.max(4, Math.round(s.winRate)))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {metaStats.topBanned.length > 0 && (
                    <div className="rounded-lg border border-[#7E2422]/60 bg-[#1B1314] p-2.5 space-y-1">
                      <div className="text-[11px] font-bold text-[#FCA5A5]">
                        Kartu Paling Sering Di-Ban
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {metaStats.topBanned.map((b) => {
                          const name =
                            findCardInFactions(state.factionsSnapshot, b.cardId)?.card.name ??
                            b.cardId;
                          return (
                            <span
                              key={b.cardId}
                              className="rounded border border-[#7E2422] bg-[#141313] px-2 py-0.5 text-[10px] text-[#FECACA]"
                            >
                              {name} ({b.count}x)
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* 3. Persistent Bottom War Command Bar */}
      <footer className="relative z-10 shrink-0 border-t border-[#C9A66B]/22 bg-[#110F0E]/95 safe-x-pad sm:px-6 py-1.5 sm:py-2 short-ls-compact-py flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            {seats.map((s) => (
              <span
                key={s.seatId}
                title={`${s.name}: ${s.ready ? 'Siap' : 'Menunggu'}`}
                className={`w-2 h-2 rotate-45 border ${
                  s.ready
                    ? 'bg-[#C9A66B] border-[#EFE6D5]'
                    : 'bg-[#1D1918] border-[#5F5A54]'
                }`}
              />
            ))}
          </div>
          <div className="text-xs text-[#EFE6D5] truncate">
            {isSpectator ? (
              <span className="font-display text-[11px] uppercase tracking-[0.14em] text-[#C9A66B]">
                Mode Penonton Live — menunggu duel dimulai
              </span>
            ) : (
              <>
                <strong className="font-display uppercase tracking-[0.12em] text-[#C9A66B]">
                  {myFaction?.authorName ?? 'Faksi'}
                </strong>
                <span className="hidden sm:inline font-quill italic text-[#D9D2C5]/75">
                  {' '}
                  · {state.config.preset.toUpperCase()} ·{' '}
                  {seats.length < state.config.maxSeats
                    ? `Menunggu ${state.config.maxSeats - seats.length} pemain lagi...`
                    : duplicateFactionIds.size > 0
                      ? 'Mode Wilayah: pilih faksi berbeda'
                      : seats.every((s) => s.ready)
                        ? 'Memulai pertempuran...'
                        : 'Siap memasuki arena'}
                </span>
              </>
            )}
          </div>
        </div>

        {!isSpectator && (
          <button
            type="button"
            onClick={onToggleReady}
            disabled={!me?.ready && duplicateFactionIds.size > 0}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-[2px] px-4 sm:px-7 py-1.5 sm:py-2.5 font-display text-xs sm:text-sm font-bold uppercase tracking-[0.16em] transition cursor-pointer shadow-xl ${
              me?.ready
                ? 'bg-[#171413] hover:bg-[#221D1B] text-[#D9D2C5] border border-[#C9A66B]/45'
                : 'bg-[#6A1B1A] hover:bg-[#7E2422] text-[#FFFDF7] border border-[#C9A66B]'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <UserCheck className="w-4 h-4 text-[#C9A66B]" strokeWidth={1.6} />
            <span>{me?.ready ? 'Batalkan Siap' : 'Siap Bertempur'}</span>
          </button>
        )}
      </footer>

      <Suspense fallback={null}>
        {vaultFactionId && (
          <VaultCardModal
            factions={availableFactions}
            initialFactionId={vaultFactionId}
            onClose={() => setVaultFactionId(null)}
          />
        )}
        {buffFactionId && (
          <FactionBuffModal
            factionId={buffFactionId}
            factionName={
              availableFactions.find((faction) => faction.id === buffFactionId)?.authorName ??
              state.factionsSnapshot[buffFactionId]?.authorName ??
              'Faksi'
            }
            onClose={() => setBuffFactionId(null)}
          />
        )}

        {showHowToPlay && (
          <HowToPlayModal
            open={showHowToPlay}
            onClose={() => setShowHowToPlay(false)}
          />
        )}

        {showTutorial && (
          <TutorialOverlay
            open={showTutorial}
            onClose={() => setShowTutorial(false)}
          />
        )}

        {showProfile && (
          <PlayerProfileModal
            open={showProfile}
            playerName={me?.name ?? 'Pemain'}
            onClose={() => setShowProfile(false)}
          />
        )}

        {banModalOpen && (
          <BanCardsModal
            open={banModalOpen}
            factions={availableFactions}
            bannedCardIds={state.config.bannedCardIds ?? []}
            isHost={Boolean(isHost)}
            onUpdateBanned={updateBannedCards}
            onClose={() => setBanModalOpen(false)}
          />
        )}

        {showPracticeModal && (
          <PracticeDeckModal
            open={showPracticeModal}
            state={state}
            onClose={() => setShowPracticeModal(false)}
            onApplyConfig={(cfg) => {
              updateConfig(cfg);
            }}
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
