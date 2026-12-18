import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import type {
  ChampionEmoteBroadcast,
  ChampionEncounter,
  ChampionRoomState,
  PublicChampionRoomListing,
  ResolvedChampion,
} from '@aetherboard/shared';
import {
  championsClient,
  fetchChampionsRooms,
  fetchChampionsRoster,
  type ChampionsRoomHandlers,
  type SavedChampionsSession,
} from './championsService';
import { ChampionsLobby } from './ChampionsLobby';
import { ChampionsBattleStage } from './ChampionsBattleStage';

interface ChampionsAppProps {
  initialPlayerName?: string;
  initialRoomCode?: string;
  onBackToHome: () => void;
}

export function ChampionsApp({
  initialPlayerName,
  initialRoomCode,
  onBackToHome,
}: ChampionsAppProps) {
  const [playerName, setPlayerName] = useState(
    () => (initialPlayerName || championsClient.getSavedName() || 'Pemain').trim()
  );
  const [roster, setRoster] = useState<ResolvedChampion[]>([]);
  const [encounters, setEncounters] = useState<ChampionEncounter[]>([]);
  const [openRooms, setOpenRooms] = useState<PublicChampionRoomListing[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomState, setRoomState] = useState<ChampionRoomState | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestEmote, setLatestEmote] = useState<ChampionEmoteBroadcast | null>(null);
  const [reconnecting, setReconnecting] = useState<{
    roomCode: string;
    attempt: number;
    maxAttempts: number;
  } | null>(null);
  const [savedSession, setSavedSession] = useState<SavedChampionsSession | null>(
    () => championsClient.getSavedSession()
  );
  const emoteTimerRef = useRef<number | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  const showError = useCallback((msg: string | null) => {
    if (errorTimerRef.current) {
      window.clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
    setError(msg);
    if (msg) {
      errorTimerRef.current = window.setTimeout(() => {
        setError(null);
        errorTimerRef.current = null;
      }, 4500);
    }
  }, []);

  const refreshRooms = useCallback(async () => {
    setRoomsLoading(true);
    try {
      const list = await fetchChampionsRooms();
      setOpenRooms(list);
    } catch {
      // ignore transient room list errors
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  const refreshRoomsRef = useRef(refreshRooms);
  refreshRoomsRef.current = refreshRooms;

  const buildHandlers = useCallback(
    (): ChampionsRoomHandlers => ({
      onState: (next: ChampionRoomState) => {
        setReconnecting(null);
        setRoomState(next);
        setSavedSession(championsClient.getSavedSession());
      },
      onError: (msg: string) => showError(msg),
      onEmote: (emote: ChampionEmoteBroadcast) => {
        setLatestEmote(emote);
        if (emoteTimerRef.current) {
          window.clearTimeout(emoteTimerRef.current);
        }
        emoteTimerRef.current = window.setTimeout(() => {
          setLatestEmote(null);
          emoteTimerRef.current = null;
        }, 3500);
      },
      onReconnecting: (info) => {
        setReconnecting(info);
      },
      onReconnected: () => {
        setReconnecting(null);
        showError(null);
        setSavedSession(championsClient.getSavedSession());
      },
      onKicked: (reason: string) => {
        setReconnecting(null);
        setRoomState(null);
        setSavedSession(null);
        showError(reason);
        void refreshRoomsRef.current();
      },
      onLeave: (intentional: boolean) => {
        setReconnecting(null);
        setRoomState(null);
        setSavedSession(championsClient.getSavedSession());
        if (!intentional) {
          showError(
            'Koneksi ke room terputus. Tekan "Gabung Ulang" untuk kembali ke kursi Anda.'
          );
        }
        void refreshRoomsRef.current();
      },
    }),
    [showError]
  );

  useEffect(() => {
    let alive = true;
    setLoadingRoster(true);
    Promise.all([fetchChampionsRoster(), fetchChampionsRooms().catch(() => [])])
      .then(async ([data, rooms]) => {
        if (!alive) return;
        setRoster(data.champions);
        setEncounters(data.encounters);
        setOpenRooms(rooms);
        championsClient.setActiveView(true);

        const saved = championsClient.getSavedSession();
        const targetInvite = (initialRoomCode ?? '').trim().toUpperCase();
        if (
          saved &&
          championsClient.hasActiveView() &&
          (!targetInvite || saved.roomCode === targetInvite)
        ) {
          try {
            await championsClient.tryReconnect(buildHandlers(), saved.roomCode);
          } catch {
            // Leave savedSession intact if network failed; terminal errors clear it inside tryReconnect
          }
          if (alive) {
            setSavedSession(championsClient.getSavedSession());
          }
        }
      })
      .catch((err) => {
        if (!alive) return;
        showError(err instanceof Error ? err.message : 'Gagal memuat Champions Mode.');
      })
      .finally(() => {
        if (alive) setLoadingRoster(false);
      });

    return () => {
      alive = false;
      if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
      if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
      void championsClient.leaveTemporarily();
    };
  }, [buildHandlers, initialRoomCode, showError]);

  // Mobile edge-swipe back button guard while inside a Champions room
  useEffect(() => {
    if (!roomState || typeof window === 'undefined') return;
    window.history.pushState({ aetherChampionsInRoom: true }, '');
    const handlePopState = () => {
      window.history.pushState({ aetherChampionsInRoom: true }, '');
      showError('Gunakan tombol Keluar untuk meninggalkan room ekspedisi.');
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [Boolean(roomState), showError]);

  const handleCreateRoom = async (encounterId: string, roomPassword?: string) => {
    setBusy(true);
    showError(null);
    try {
      await championsClient.createRoom(
        playerName,
        encounterId,
        buildHandlers(),
        roomPassword
      );
      setSavedSession(championsClient.getSavedSession());
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal membuat room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (roomCode: string, roomPassword?: string) => {
    setBusy(true);
    showError(null);
    try {
      await championsClient.joinByCode(
        roomCode,
        playerName,
        buildHandlers(),
        roomPassword
      );
      setSavedSession(championsClient.getSavedSession());
    } catch (err) {
      showError(
        err instanceof Error
          ? `Gagal bergabung ke room ${roomCode}: ${err.message}`
          : 'Room tidak ditemukan atau sudah dimulai.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRejoinSaved = async () => {
    setBusy(true);
    showError(null);
    try {
      const room = await championsClient.tryReconnect(buildHandlers());
      if (!room) {
        showError('Sesi room tidak ditemukan atau sudah berakhir.');
      }
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan ulang ke arena ekspedisi.'
      );
    } finally {
      setSavedSession(championsClient.getSavedSession());
      setBusy(false);
    }
  };

  const handleDismissSavedSession = () => {
    championsClient.clearSavedSession();
    setSavedSession(null);
  };

  const handleLeaveRoom = async () => {
    await championsClient.leave(true);
    setRoomState(null);
    setReconnecting(null);
    setSavedSession(null);
    showError(null);
    void refreshRooms();
  };

  const handleTempLeaveRoom = async () => {
    await championsClient.leaveTemporarily();
    setRoomState(null);
    setReconnecting(null);
    setSavedSession(championsClient.getSavedSession());
    showError(null);
    void refreshRooms();
  };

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
            onClick={() => void championsClient.tryReconnectNow()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#7E2422] hover:bg-[#551414] px-3 py-2 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Hubungkan Sekarang
          </button>
          <button
            type="button"
            onClick={() => championsClient.abortReconnectAndReturnToMenu(false)}
            className="rounded-md border border-[#3C3C3C] bg-[#181515] hover:bg-[#241E1E] px-3 py-2 text-xs text-[#D9D9D9] cursor-pointer"
          >
            Kembali ke Menu
          </button>
        </div>
      </div>
    </div>
  );

  if (loadingRoster) {
    return (
      <div className="min-h-screen bg-obsidian-grain text-[#EFE6D5] flex items-center justify-center">
        <div className="font-quill italic text-base animate-pulse">
          Memuat Champion Mythic, Legendary &amp; Epic dari Vault...
        </div>
      </div>
    );
  }

  if (roomState && roomState.phase !== 'lobby') {
    return (
      <>
        <ChampionsBattleStage
          state={roomState}
          error={error}
          onDismissError={() => showError(null)}
          latestEmote={latestEmote}
          onSendEmote={(emoteId, text) =>
            championsClient.send('SEND_EMOTE', { emoteId, text })
          }
          onPlayCard={(handIndex, targetId) =>
            championsClient.send('PLAY_CARD', { handIndex, targetId })
          }
          onEndTurn={() => championsClient.send('END_TURN')}
          onRestartBattle={() => championsClient.send('RESTART_BATTLE')}
          onReturnToLobby={() => championsClient.send('RETURN_TO_LOBBY')}
          onLeaveRoom={() => void handleLeaveRoom()}
          onTempLeaveRoom={() => void handleTempLeaveRoom()}
          onClaimRewardCard={(cardId) =>
            championsClient.send('CLAIM_REWARD_CARD', { cardId })
          }
          onClaimRewardRune={(runeId, targetCardId) =>
            championsClient.send('CLAIM_REWARD_RUNE', { runeId, targetCardId })
          }
          onClaimRewardPassive={(passiveId) =>
            championsClient.send('CLAIM_REWARD_PASSIVE', { passiveId })
          }
          onProceedToPaths={() => championsClient.send('PROCEED_TO_PATHS')}
          onChoosePath={(choiceId) =>
            championsClient.send('CHOOSE_PATH', { choiceId })
          }
          onCampfireAction={(action, targetCardId, runeId) =>
            championsClient.send('CAMPFIRE_ACTION', {
              action,
              targetCardId,
              runeId,
            })
          }
          onMerchantBuy={(offerId, targetCardId) =>
            championsClient.send('MERCHANT_BUY', { offerId, targetCardId })
          }
          onRuneForgeApply={(runeId, targetCardId) =>
            championsClient.send('RUNE_FORGE_APPLY', { runeId, targetCardId })
          }
          onEventChoice={(choiceId) =>
            championsClient.send('EVENT_CHOICE', { choiceId })
          }
          onToggleNodeReady={() => championsClient.send('NODE_READY')}
          onUseInventoryItem={(itemId) =>
            championsClient.send('USE_INVENTORY_ITEM', { itemId })
          }
          onSocketInventoryRune={(runeId, targetCardId, runeIndex) =>
            championsClient.send('SOCKET_INVENTORY_RUNE', {
              runeId,
              targetCardId,
              runeIndex,
            })
          }
        />
        {reconnectOverlay}
      </>
    );
  }

  return (
    <>
      <ChampionsLobby
        playerName={playerName}
        onChangePlayerName={setPlayerName}
        initialRoomCode={initialRoomCode}
        roster={roster}
        encounters={encounters}
        openRooms={openRooms}
        roomsLoading={roomsLoading}
        roomState={roomState}
        busy={busy}
        error={error}
        savedSession={savedSession}
        onRejoinSaved={() => void handleRejoinSaved()}
        onDismissSavedSession={handleDismissSavedSession}
        onRefreshRooms={() => void refreshRooms()}
        onCreateRoom={(encId, pwd) => void handleCreateRoom(encId, pwd)}
        onJoinRoom={(code, pwd) => void handleJoinRoom(code, pwd)}
        onLeaveRoom={() => void handleLeaveRoom()}
        onBackToHome={() => {
          championsClient.setActiveView(false);
          void championsClient.leaveTemporarily();
          onBackToHome();
        }}
        onSelectChampion={(cardId) =>
          championsClient.send('SELECT_CHAMPION', { cardId })
        }
        onSetRow={(row) => championsClient.send('SET_ROW', { row })}
        onSetEncounter={(encounterId) =>
          championsClient.send('SET_ENCOUNTER', { encounterId })
        }
        onToggleReady={() => championsClient.send('TOGGLE_READY')}
        onStartBattle={() => championsClient.send('START_BATTLE')}
        onKickPlayer={(targetSeatId) =>
          championsClient.send('KICK_PLAYER', { targetSeatId })
        }
      />
      {reconnectOverlay}
    </>
  );
}
