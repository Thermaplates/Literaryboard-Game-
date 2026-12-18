import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { recordMatchResult } from './utils/playerProfile';
import { saveLastMatchSetup } from './utils/matchPresets';
import { loadCampaignProgress, saveCampaignProgress } from './data/campaign';
import type {
  BoardRowKey,
  BotDifficulty,
  ClientGameState,
  CosmicAnomalyId,
  EmoteBroadcast,
  EmotePayload,
  GameEvent,
  GamePhase,
  MechanicsConfig,
  PlayCardPayload,
  PresetId,
  RelicId,
  SetConfigPayload,
  ShopItemId,
  TechCardId,
  WeatherType,
} from '@aetherboard/shared';
import {
  colyseusService,
  type SavedRoomSession,
} from './services/colyseusClient';
import { GuestEntry } from './components/GuestEntry';
import { IntroLoadingScene } from './components/IntroLoadingScene';
import { sfx } from './audio/sfx';
import { UiSettingsProvider } from './contexts/UiSettingsContext';
import { VfxLibraryProvider } from './contexts/VfxLibraryContext';
import { initGameSettings } from './utils/gameSettings';

const Lobby = lazy(() =>
  import('./components/Lobby').then((m) => ({ default: m.Lobby }))
);
const BanDraftModal = lazy(() =>
  import('./components/BanDraftModal').then((m) => ({
    default: m.BanDraftModal,
  }))
);

const GameBoard = lazy(() =>
  import('./components/GameBoard').then((m) => ({ default: m.GameBoard }))
);
const ConquestBoard = lazy(() =>
  import('./components/ConquestBoard').then((m) => ({ default: m.ConquestBoard }))
);
const AdminStudio = lazy(() =>
  import('./components/AdminStudio').then((m) => ({ default: m.AdminStudio }))
);
const AstraApp = lazy(() =>
  import('./astra/AstraApp').then((m) => ({ default: m.AstraApp }))
);
const ChampionsApp = lazy(() =>
  import('./champions/ChampionsApp').then((m) => ({ default: m.ChampionsApp }))
);

function ScreenFallback() {
  return (
    <div className="min-h-screen bg-obsidian-grain text-[#D9D9D9] flex items-center justify-center">
      <div className="font-quill italic text-base animate-pulse">
        Membuka arena...
      </div>
    </div>
  );
}

export default function App() {
  const [introDone, setIntroDone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.location.pathname.startsWith('/admin')) return true;
    try {
      return window.sessionStorage.getItem('aetherboard_intro_loaded') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    initGameSettings();
    void sfx.loadSettings();
    sfx.installGlobalButtonSfx();
  }, []);

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem('aetherboard_intro_loaded', '1');
    } catch {
      // Ignore storage quota / private mode errors.
    }
    setIntroDone(true);
  }, []);

  const isAdminRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/admin');

  if (isAdminRoute) {
    return (
      <UiSettingsProvider>
        <VfxLibraryProvider>
          <Suspense fallback={<ScreenFallback />}>
            <AdminStudio />
          </Suspense>
        </VfxLibraryProvider>
      </UiSettingsProvider>
    );
  }

  return (
    <UiSettingsProvider>
      <VfxLibraryProvider>
        <GameApp />
        {!introDone && <IntroLoadingScene onComplete={handleIntroComplete} />}
      </VfxLibraryProvider>
    </UiSettingsProvider>
  );
}

function GameApp() {
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [lastEvent, setLastEvent] = useState<GameEvent | null>(null);
  const [latestEmote, setLatestEmote] = useState<EmoteBroadcast | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [astraMode, setAstraMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/astra');
  });
  const [astraPlayerName, setAstraPlayerName] = useState<string>('');
  const [championsMode, setChampionsMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname.startsWith('/champions')) return true;
    if (params.get('champions')) return true;
    if (params.get('room') || params.get('join')) return false;
    if (colyseusService.getSavedSession()) return false;
    try {
      return Boolean(localStorage.getItem('aether_champions_active_view'));
    } catch {
      return false;
    }
  });
  const [championsPlayerName, setChampionsPlayerName] = useState<string>('');
  const initialChampionsRoomCode =
    typeof window !== 'undefined'
      ? (window.location.pathname.startsWith('/champions')
          ? new URLSearchParams(window.location.search).get('room') ??
            new URLSearchParams(window.location.search).get('join') ??
            ''
          : new URLSearchParams(window.location.search).get('champions') ?? '')
      : '';
  const [reconnecting, setReconnecting] = useState<{
    roomCode: string;
    attempt: number;
    maxAttempts: number;
  } | null>(null);
  const [savedSession, setSavedSession] = useState<SavedRoomSession | null>(
    () => colyseusService.getSavedSession()
  );

  const queryRoom =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room') ??
        new URLSearchParams(window.location.search).get('join') ??
        ''
      : '';
  const recordedMatchKeyRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<GamePhase | null>(null);
  const [beginnerCoach, setBeginnerCoach] = useState(false);
  const [isCampaignMatch, setIsCampaignMatch] = useState(false);
  const autoStartBeginnerRef = useRef(false);
  const activeCampaignChapterIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!gameState) {
      prevPhaseRef.current = null;
      return;
    }
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = gameState.phase;
    if (
      prevPhase === 'lobby' &&
      (gameState.phase === 'ban_draft' || gameState.phase === 'mulligan')
    ) {
      const me = gameState.players[gameState.viewerSeatId];
      if (me?.factionId) {
        saveLastMatchSetup({
          factionId: me.factionId,
          preset: gameState.config.preset,
          mechanics: gameState.config.mechanics,
          mode: gameState.config.mode,
          maxSeats: gameState.config.maxSeats,
          allOfOne: Boolean(gameState.config.allOfOne),
          enableThereIsNoGod: Boolean(gameState.config.enableThereIsNoGod),
          bannedCardIds: gameState.config.bannedCardIds ?? [],
          botDifficulty: gameState.config.botDifficulty,
          practiceCustomDeck: gameState.config.practiceCustomDeck,
          updatedAt: Date.now(),
        });
      }
    }
  }, [gameState]);

  useEffect(() => {
    if (
      autoStartBeginnerRef.current &&
      gameState?.phase === 'lobby' &&
      !gameState.players[gameState.viewerSeatId]?.ready
    ) {
      autoStartBeginnerRef.current = false;
      colyseusService.send('TOGGLE_READY');
    }
  }, [gameState]);

  useEffect(() => {
    if (!gameState) return;
    if (gameState.phase === 'match_over') {
      const key = `${gameState.roomCode}_${gameState.matchStartTime ?? gameState.round}_${gameState.winnerSeatId ?? 'draw'}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        recordMatchResult(gameState);
      }
      if (activeCampaignChapterIdRef.current) {
        const chapterId = activeCampaignChapterIdRef.current;
        const curProgress = loadCampaignProgress();
        const won = gameState.winnerSeatId === gameState.viewerSeatId;
        saveCampaignProgress({
          ...curProgress,
          activeChapterId: null,
          pendingVictoryChapterId: won ? chapterId : curProgress.pendingVictoryChapterId,
          lastBattleOutcome: won ? 'won' : 'lost',
        });
      }
    } else if (gameState.phase === 'lobby' || gameState.phase === 'mulligan') {
      recordedMatchKeyRef.current = null;
    }
  }, [gameState]);

  const callbacks = useCallback(
    () => ({
      onSeatAssigned: (_seatId: string) => {
        setError(null);
        setReconnecting(null);
        setSavedSession(colyseusService.getSavedSession());
      },
      onStateSync: (state: ClientGameState) => {
        setGameState(state);
        setActionError(null);
        setReconnecting(null);
        setSavedSession(colyseusService.getSavedSession());
      },
      onGameEvent: (evt: GameEvent) => {
        setLastEvent(evt);
      },
      onEmote: (emo: EmoteBroadcast) => {
        setLatestEmote(emo);
      },
      onError: (msg: string) => {
        setActionError(msg);
        setTimeout(() => setActionError(null), 3500);
      },
      onReconnecting: (info: {
        roomCode: string;
        attempt: number;
        maxAttempts: number;
      }) => {
        setReconnecting(info);
      },
      onReconnected: () => {
        setReconnecting(null);
        setError(null);
      },
      onKicked: (reason: string) => {
        setReconnecting(null);
        setGameState(null);
        setLastEvent(null);
        setLatestEmote(null);
        setSavedSession(null);
        setError(reason);
      },
      onDisconnected: (intentional: boolean) => {
        setReconnecting(null);
        setGameState(null);
        setLastEvent(null);
        setLatestEmote(null);
        setSavedSession(colyseusService.getSavedSession());
        if (!intentional) {
          setError('Koneksi ke room terputus. Tekan "Hubungkan Ulang ke Arena" untuk masuk kembali.');
        }
      },
    }),
    []
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const saved = colyseusService.getSavedSession();
      const targetRoom = queryRoom.trim().toUpperCase();
      if (!targetRoom || (saved && saved.roomCode === targetRoom)) {
        try {
          await colyseusService.tryReconnect(callbacks());
        } catch {
          // ignore initial reconnect failure; savedSession stays if recoverable
        }
      }
      if (active) {
        setSavedSession(colyseusService.getSavedSession());
        setConnecting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [callbacks, queryRoom]);

  // Mobile edge-swipe back button guard while inside a room
  useEffect(() => {
    if (!gameState || typeof window === 'undefined') return;
    window.history.pushState({ aetherInRoom: true }, '');
    const handlePopState = () => {
      window.history.pushState({ aetherInRoom: true }, '');
      setActionError('Gunakan tombol Keluar untuk meninggalkan room.');
      setTimeout(() => setActionError(null), 2800);
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [Boolean(gameState)]);

  useEffect(() => {
    if (!gameState || gameState.phase === 'lobby') {
      sfx.setBgmContext('lobby');
    } else if (gameState.phase === 'match_over') {
      sfx.setBgmContext('victory');
    } else if (
      gameState.phase === 'council_vote' ||
      gameState.phase === 'tech_draft'
    ) {
      sfx.setBgmContext('council');
    } else if (
      gameState.conquest?.goblinRaid?.active &&
      !gameState.conquest.goblinRaid.defeated
    ) {
      sfx.setBgmContext('goblin');
    } else {
      sfx.setBgmContext('battle');
    }
  }, [
    gameState?.phase,
    gameState?.conquest?.goblinRaid?.active,
    gameState?.conquest?.goblinRaid?.defeated,
    Boolean(gameState),
  ]);

  const isTerritoryMusicActive =
    gameState?.phase === 'playing' &&
    !(
      gameState.conquest?.goblinRaid?.active &&
      !gameState.conquest.goblinRaid.defeated
    );
  const activeTerritoryBgmUrl = isTerritoryMusicActive
    ? gameState?.conquest?.territories.find(
        (territory) => territory.id === gameState.conquest?.contestedTerritoryId
      )?.bgmUrl ?? null
    : null;

  useEffect(() => {
    sfx.setBgmOverride(activeTerritoryBgmUrl);
  }, [activeTerritoryBgmUrl]);

  useEffect(() => () => sfx.setBgmOverride(null), []);

  const handleCreateOnline = async (
    name: string,
    maxSeats = 2,
    allOfOne = false,
    enableThereIsNoGod = false,
    roomPassword = ''
  ) => {
    setLoading(true);
    setError(null);
    try {
      await colyseusService.createRoom(
        {
          playerName: name,
          vsBot: false,
          preset: 'classic',
          maxSeats,
          allOfOne,
          enableThereIsNoGod,
          roomPassword,
        },
        callbacks()
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Gagal membuat room baru.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateVsBot = async (
    name: string,
    maxSeats = 2,
    allOfOne = false,
    enableThereIsNoGod = false
  ) => {
    setBeginnerCoach(false);
    setIsCampaignMatch(false);
    autoStartBeginnerRef.current = false;
    setLoading(true);
    setError(null);
    try {
      await colyseusService.createRoom(
        {
          playerName: name,
          vsBot: true,
          preset: 'classic',
          maxSeats,
          botDifficulty: 'tactical',
          allOfOne,
          enableThereIsNoGod,
        },
        callbacks()
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Gagal memulai mode latihan Bot AI.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleStartBeginnerMatch = async (name: string) => {
    setBeginnerCoach(true);
    autoStartBeginnerRef.current = true;
    setLoading(true);
    setError(null);
    try {
      await colyseusService.createRoom(
        {
          playerName: name,
          vsBot: true,
          preset: 'classic',
          maxSeats: 2,
          botDifficulty: 'casual',
          allOfOne: false,
          enableThereIsNoGod: false,
        },
        callbacks()
      );
    } catch (e) {
      setBeginnerCoach(false);
      autoStartBeginnerRef.current = false;
      setError(
        e instanceof Error ? e.message : 'Gagal memulai mode Belajar 1v1.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleStartCampaignBattle = async (opts: {
    chapterId: string;
    orchestratorName: string;
    orchestratorFactionId: string;
    botFactionId: string;
    botName: string;
    botDifficulty: 'casual' | 'tactical';
  }) => {
    setBeginnerCoach(false);
    setIsCampaignMatch(true);
    autoStartBeginnerRef.current = true;
    activeCampaignChapterIdRef.current = opts.chapterId;
    setLoading(true);
    setError(null);
    try {
      await colyseusService.createRoom(
        {
          playerName: opts.orchestratorName || 'Orchestrator',
          vsBot: true,
          preset: 'classic',
          maxSeats: 2,
          botDifficulty: opts.botDifficulty,
          playerFactionId: opts.orchestratorFactionId,
          botFactionId: opts.botFactionId,
          botName: opts.botName,
          allOfOne: false,
          enableThereIsNoGod: false,
        },
        callbacks()
      );
    } catch (e) {
      autoStartBeginnerRef.current = false;
      setIsCampaignMatch(false);
      activeCampaignChapterIdRef.current = null;
      setError(
        e instanceof Error ? e.message : 'Gagal memulai pertempuran Campaign.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePractice = async (
    name: string,
    maxSeats = 2,
    allOfOne = false,
    enableThereIsNoGod = true
  ) => {
    setLoading(true);
    setError(null);
    try {
      await colyseusService.createRoom(
        {
          playerName: name,
          vsBot: true,
          preset: 'classic',
          maxSeats,
          botDifficulty: 'tactical',
          allOfOne,
          enableThereIsNoGod,
          isPractice: true,
          mode: 'conquest',
        },
        callbacks()
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Gagal memulai mode Latihan Sandbox.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (
    name: string,
    roomCode: string,
    roomPassword = '',
    spectate = false
  ) => {
    setLoading(true);
    setError(null);
    try {
      await colyseusService.joinRoom(
        roomCode,
        name,
        callbacks(),
        roomPassword,
        spectate
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? `Gagal bergabung ke room ${roomCode}: ${e.message}`
          : `Room ${roomCode} tidak ditemukan atau sudah penuh.`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    if (activeCampaignChapterIdRef.current) {
      activeCampaignChapterIdRef.current = null;
      const curProgress = loadCampaignProgress();
      saveCampaignProgress({
        ...curProgress,
        activeChapterId: null,
        lastBattleOutcome:
          curProgress.pendingVictoryChapterId ? curProgress.lastBattleOutcome : 'lost',
      });
    }
    await colyseusService.leaveRoom(true);
    setGameState(null);
    setLastEvent(null);
    setReconnecting(null);
    setSavedSession(null);
    setBeginnerCoach(false);
    setIsCampaignMatch(false);
    autoStartBeginnerRef.current = false;
  };

  const handleTempLeave = async () => {
    await colyseusService.leaveTemporarily();
    setGameState(null);
    setLastEvent(null);
    setReconnecting(null);
    setSavedSession(colyseusService.getSavedSession());
  };

  const handleRejoinSaved = async () => {
    setLoading(true);
    setError(null);
    try {
      const room = await colyseusService.tryReconnect(callbacks());
      if (!room) {
        setError('Sesi room tidak ditemukan atau sudah berakhir.');
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Gagal menghubungkan ulang ke arena.'
      );
    } finally {
      setSavedSession(colyseusService.getSavedSession());
      setLoading(false);
    }
  };

  const handleDismissSavedSession = () => {
    colyseusService.clearSavedSession();
    setSavedSession(null);
  };

  if (connecting) {
    return (
      <div className="min-h-screen bg-obsidian-grain text-[#D9D9D9] flex items-center justify-center">
        <div className="font-quill italic text-base animate-pulse">
          Menyambungkan ulang ke sesi permainan...
        </div>
      </div>
    );
  }

  if (championsMode) {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <ChampionsApp
          initialPlayerName={championsPlayerName || colyseusService.getSavedName()}
          initialRoomCode={initialChampionsRoomCode}
          onBackToHome={() => {
            try {
              localStorage.removeItem('aether_champions_active_view');
            } catch {
              // ignore
            }
            setChampionsMode(false);
          }}
        />
      </Suspense>
    );
  }

  if (astraMode) {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <AstraApp
          initialPlayerName={astraPlayerName || colyseusService.getSavedName()}
          onBackToHome={() => setAstraMode(false)}
        />
      </Suspense>
    );
  }

  if (!gameState) {
    return (
      <GuestEntry
        initialName={colyseusService.getSavedName()}
        initialRoomCode={queryRoom}
        loading={loading}
        error={error}
        savedSession={savedSession}
        onCreateOnline={handleCreateOnline}
        onCreateVsBot={handleCreateVsBot}
        onStartBeginnerMatch={handleStartBeginnerMatch}
        onStartCampaignBattle={handleStartCampaignBattle}
        onCreatePractice={handleCreatePractice}
        onJoinRoom={handleJoinRoom}
        onRejoinSaved={handleRejoinSaved}
        onDismissSavedSession={handleDismissSavedSession}
        onOpenChampions={(name) => {
          setChampionsPlayerName(name);
          setChampionsMode(true);
        }}
        onOpenAstra={(name) => {
          setAstraPlayerName(name);
          setAstraMode(true);
        }}
      />
    );
  }

  const reconnectOverlay = reconnecting && (
    <div className="fixed inset-0 z-[70] bg-[#141313]/82 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-[#A6834B] bg-[#141313] p-5 text-center space-y-3 shadow-2xl">
        <WifiOff className="w-8 h-8 text-[#FACC15] mx-auto animate-pulse" />
        <div className="space-y-1">
          <div className="font-gothic text-xl text-[#FFFDF7]">
            Koneksi Terputus
          </div>
          <p className="text-xs text-[#D9D9D9]/85">
            Menghubungkan ulang ke Room{' '}
            <span className="font-mono font-bold text-[#D4A351]">
              {reconnecting.roomCode}
            </span>{' '}
            (percobaan {reconnecting.attempt}/{reconnecting.maxAttempts})...
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={() => void colyseusService.tryReconnectNow()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Hubungkan Sekarang
          </button>
          <button
            type="button"
            onClick={() => colyseusService.abortReconnectAndReturnToMenu(false)}
            className="rounded-md border border-[#3C3C3C] bg-[#181515] hover:bg-[#241E1E] px-3 py-2 text-xs text-[#D9D9D9] cursor-pointer"
          >
            Kembali ke Menu
          </button>
        </div>
      </div>
    </div>
  );

  if (gameState.phase === 'lobby') {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <Lobby
          state={gameState}
          actionError={actionError}
          onSetFaction={(factionId: string) =>
            colyseusService.send('SET_FACTION', { factionId })
          }
          onSetConfig={(payload: Partial<SetConfigPayload>) =>
            colyseusService.send('SET_CONFIG', payload)
          }
          onToggleReady={() => colyseusService.send('TOGGLE_READY')}
          onAddBot={() => colyseusService.send('ADD_BOT')}
          onRemoveBot={(targetSeatId: string) =>
            colyseusService.send('REMOVE_BOT', { targetSeatId })
          }
          onKickPlayer={(targetSeatId: string) =>
            colyseusService.send('KICK_PLAYER', { targetSeatId })
          }
          onLeave={handleLeave}
        />
        {reconnectOverlay}
      </Suspense>
    );
  }

  if (gameState.phase === 'ban_draft') {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <BanDraftModal
          state={gameState}
          actionError={actionError}
          onSubmitBan={(cardId, confirm) =>
            colyseusService.send('BAN_SUBMIT', { cardId, confirm })
          }
          onLeave={handleLeave}
        />
        {reconnectOverlay}
      </Suspense>
    );
  }

  if (gameState.config.mode === 'conquest') {
    return (
      <Suspense fallback={<ScreenFallback />}>
        <ConquestBoard
          state={gameState}
          lastServerEvent={lastEvent}
          latestEmote={latestEmote}
          actionError={actionError}
          onMulliganSwap={(cardUid: string) =>
            colyseusService.send('MULLIGAN_SWAP', { cardUid })
          }
          onMulliganConfirm={() => colyseusService.send('MULLIGAN_CONFIRM')}
          onPlayCard={(payload: PlayCardPayload) =>
            colyseusService.send('PLAY_CARD', payload)
          }
          onPass={() => colyseusService.send('PASS')}
          onPickRelic={(relicId: RelicId) =>
            colyseusService.send('PICK_RELIC', { relicId })
          }
          onUseLeaderSkill={() => colyseusService.send('USE_LEADER_SKILL')}
          onActivateOverclock={() => colyseusService.send('ACTIVATE_OVERCLOCK')}
          onActivateOrder={(
            cardUid: string,
            targetUnitSeatId?: string,
            targetGoblin?: boolean
          ) =>
            colyseusService.send('ACTIVATE_ORDER', {
              cardUid,
              targetUnitSeatId,
              targetGoblin,
            })
          }
          onChallengePhantom={(targetSeatId: string, cardUid: string) =>
            colyseusService.send('CHALLENGE_PHANTOM', { targetSeatId, cardUid })
          }
          onSendEmote={(payload: EmotePayload) =>
            colyseusService.send('SEND_EMOTE', payload)
          }
          onCastVote={(territoryId: string) =>
            colyseusService.send('CAST_VOTE', { territoryId })
          }
          onSendDiplomacy={(text: string, targetTerritoryId?: string) =>
            colyseusService.send('SEND_DIPLOMACY', { text, targetTerritoryId })
          }
          onMarkCoalition={(targetSeatId: string) =>
            colyseusService.send('MARK_COALITION', { targetSeatId })
          }
          onPickTech={(techId: TechCardId) =>
            colyseusService.send('PICK_TECH', { techId })
          }
          onUnlockTechNode={(nodeId: string) =>
            colyseusService.send('UNLOCK_TECH_NODE', { nodeId })
          }
          onShareCard={(targetSeatId: string, cardUid: string) =>
            colyseusService.send('SHARE_CARD', { targetSeatId, cardUid })
          }
          onBuyShopItem={(itemId: ShopItemId) =>
            colyseusService.send('BUY_SHOP_ITEM', { itemId })
          }
          onKickPlayer={(targetSeatId: string) =>
            colyseusService.send('KICK_PLAYER', { targetSeatId })
          }
          onRoundContinue={() => colyseusService.send('ROUND_CONTINUE')}
          onSummonNull={(targetRow?: BoardRowKey) =>
            colyseusService.send('SUMMON_NULL', { targetRow })
          }
          onRematch={() => colyseusService.send('REMATCH')}
          onReturnToLobby={() => colyseusService.send('RETURN_TO_LOBBY')}
          onTempLeave={handleTempLeave}
          onLeave={handleLeave}
        />
        {reconnectOverlay}
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<ScreenFallback />}>
      <GameBoard
        state={gameState}
        lastServerEvent={lastEvent}
        latestEmote={latestEmote}
        actionError={actionError}
        initialCoachOpen={beginnerCoach}
        isCampaignMatch={isCampaignMatch}
        onMulliganSwap={(cardUid: string) =>
          colyseusService.send('MULLIGAN_SWAP', { cardUid })
        }
        onMulliganConfirm={() => colyseusService.send('MULLIGAN_CONFIRM')}
        onPlayCard={(payload: PlayCardPayload) =>
          colyseusService.send('PLAY_CARD', payload)
        }
        onPass={() => colyseusService.send('PASS')}
        onUseLeaderSkill={() => colyseusService.send('USE_LEADER_SKILL')}
        onActivateOverclock={() => colyseusService.send('ACTIVATE_OVERCLOCK')}
        onActivateOrder={(cardUid: string, targetUnitSeatId?: string) =>
          colyseusService.send('ACTIVATE_ORDER', { cardUid, targetUnitSeatId })
        }
        onChallengePhantom={(targetSeatId: string, cardUid: string) =>
          colyseusService.send('CHALLENGE_PHANTOM', { targetSeatId, cardUid })
        }
        onSendEmote={(payload: EmotePayload) =>
          colyseusService.send('SEND_EMOTE', payload)
        }
        onKickPlayer={(targetSeatId: string) =>
          colyseusService.send('KICK_PLAYER', { targetSeatId })
        }
        onRoundContinue={() => colyseusService.send('ROUND_CONTINUE')}
        onSummonNull={(targetRow?: BoardRowKey) =>
          colyseusService.send('SUMMON_NULL', { targetRow })
        }
        onRematch={() => colyseusService.send('REMATCH')}
        onReturnToLobby={() => colyseusService.send('RETURN_TO_LOBBY')}
        onTempLeave={handleTempLeave}
        onLeave={handleLeave}
      />
      {reconnectOverlay}
    </Suspense>
  );
}
