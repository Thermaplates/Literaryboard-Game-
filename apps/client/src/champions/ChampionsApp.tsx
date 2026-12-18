import { useCallback, useEffect, useState } from 'react';
import type {
  ChampionEncounter,
  ChampionRoomState,
  PublicChampionRoomListing,
  ResolvedChampion,
} from '@aetherboard/shared';
import {
  championsClient,
  fetchChampionsRooms,
  fetchChampionsRoster,
} from './championsService';
import { ChampionsLobby } from './ChampionsLobby';
import { ChampionsBattleStage } from './ChampionsBattleStage';

interface ChampionsAppProps {
  initialPlayerName?: string;
  onBackToHome: () => void;
}

export function ChampionsApp({
  initialPlayerName,
  onBackToHome,
}: ChampionsAppProps) {
  const [playerName, setPlayerName] = useState(
    () => (initialPlayerName || 'Pemain').trim()
  );
  const [roster, setRoster] = useState<ResolvedChampion[]>([]);
  const [encounters, setEncounters] = useState<ChampionEncounter[]>([]);
  const [openRooms, setOpenRooms] = useState<PublicChampionRoomListing[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomState, setRoomState] = useState<ChampionRoomState | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    let alive = true;
    setLoadingRoster(true);
    Promise.all([fetchChampionsRoster(), fetchChampionsRooms().catch(() => [])])
      .then(([data, rooms]) => {
        if (!alive) return;
        setRoster(data.champions);
        setEncounters(data.encounters);
        setOpenRooms(rooms);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat Champions Mode.');
      })
      .finally(() => {
        if (alive) setLoadingRoster(false);
      });

    return () => {
      alive = false;
      void championsClient.leave();
    };
  }, []);

  const roomHandlers = {
    onState: (next: ChampionRoomState) => {
      setError(null);
      setRoomState(next);
    },
    onError: (msg: string) => setError(msg),
    onLeave: () => {
      setRoomState(null);
      void refreshRooms();
    },
  };

  const handleCreateRoom = async (encounterId: string) => {
    setBusy(true);
    setError(null);
    try {
      await championsClient.createRoom(playerName, encounterId, roomHandlers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (roomCode: string) => {
    setBusy(true);
    setError(null);
    try {
      await championsClient.joinByCode(roomCode, playerName, roomHandlers);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Gagal bergabung ke room ${roomCode}: ${err.message}`
          : 'Room tidak ditemukan atau sudah dimulai.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    await championsClient.leave();
    setRoomState(null);
    setError(null);
    void refreshRooms();
  };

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
      <ChampionsBattleStage
        state={roomState}
        error={error}
        onPlayCard={(handIndex, targetId) =>
          championsClient.send('PLAY_CARD', { handIndex, targetId })
        }
        onEndTurn={() => championsClient.send('END_TURN')}
        onRestartBattle={() => championsClient.send('RESTART_BATTLE')}
        onReturnToLobby={() => championsClient.send('RETURN_TO_LOBBY')}
        onLeaveRoom={() => void handleLeaveRoom()}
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
    );
  }

  return (
    <ChampionsLobby
      playerName={playerName}
      onChangePlayerName={setPlayerName}
      roster={roster}
      encounters={encounters}
      openRooms={openRooms}
      roomsLoading={roomsLoading}
      roomState={roomState}
      busy={busy}
      error={error}
      onRefreshRooms={() => void refreshRooms()}
      onCreateRoom={(encId) => void handleCreateRoom(encId)}
      onJoinRoom={(code) => void handleJoinRoom(code)}
      onLeaveRoom={() => void handleLeaveRoom()}
      onBackToHome={() => {
        void championsClient.leave();
        onBackToHome();
      }}
      onSelectChampion={(cardId) => championsClient.send('SELECT_CHAMPION', { cardId })}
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
  );
}
