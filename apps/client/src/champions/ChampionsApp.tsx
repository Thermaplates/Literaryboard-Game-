import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import {
  setCustomEquipmentCatalog,
  type ChampionBattlePingEvent,
  type ChampionBattlePingKind,
  type ChampionBossPhaseEvent,
  type ChampionEmoteBroadcast,
  type ChampionEncounter,
  type ChampionItemId,
  type ChampionRoomState,
  type ChampionUltimateCinematicEvent,
  type ChampionsSoloSaveSnapshot,
  type DungeonEncounterPull,
  type DungeonTickPayload,
  type PixelSpriteAsset,
  type PublicChampionRoomListing,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import {
  championsClient,
  fetchChampionsRooms,
  fetchChampionsRoster,
  type ChampionsRoomHandlers,
  type SavedChampionsSession,
} from './championsService';
import {
  clearSoloExpedition,
  loadChampionsProfile,
  loadSoloExpedition,
  recordChampionsRun,
  saveSoloExpedition,
  type ChampionsProfile,
} from './championsProfile';
import { ChampionsLobby } from './ChampionsLobby';
import { ChampionsBattleStage } from './ChampionsBattleStage';
import { DungeonExploreStage } from './dungeon/DungeonExploreStage';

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
  const [pixelSprites, setPixelSprites] = useState<PixelSpriteAsset[]>([]);
  const [dungeonPull, setDungeonPull] = useState<DungeonEncounterPull | null>(null);
  const latestDungeonTickRef = useRef<DungeonTickPayload | null>(null);
  const [openRooms, setOpenRooms] = useState<PublicChampionRoomListing[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomState, setRoomState] = useState<ChampionRoomState | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestEmote, setLatestEmote] = useState<ChampionEmoteBroadcast | null>(null);
  const [ultimateCinematic, setUltimateCinematic] =
    useState<ChampionUltimateCinematicEvent | null>(null);
  const [bossPhaseEvent, setBossPhaseEvent] = useState<ChampionBossPhaseEvent | null>(null);
  const [battlePing, setBattlePing] = useState<ChampionBattlePingEvent | null>(null);
  const bossPhaseTimerRef = useRef<number | null>(null);
  const battlePingTimerRef = useRef<number | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [profile, setProfile] = useState<ChampionsProfile>(() => loadChampionsProfile());
  const [soloSave, setSoloSave] = useState<ChampionsSoloSaveSnapshot | null>(() =>
    loadSoloExpedition()
  );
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
  const recordedFinishKeyRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<ChampionRoomState['phase'] | null>(null);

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
        if (next.customEquipment) {
          setCustomEquipmentCatalog(next.customEquipment);
        }
        setRoomState((prev) => {
          const mergedDungeon =
            next.dungeon && !next.dungeon.tiles &&
            prev?.dungeon &&
            prev.dungeon.floorNumber === next.dungeon.floorNumber &&
            prev.dungeon.seed === next.dungeon.seed
              ? { ...next.dungeon, tiles: prev.dungeon.tiles }
              : next.dungeon;
          return {
            ...next,
            pixelSprites: next.pixelSprites ?? prev?.pixelSprites,
            customEquipment: next.customEquipment ?? prev?.customEquipment,
            dungeon: mergedDungeon,
          };
        });
        if (next.phase !== 'dungeon_explore') {
          setDungeonPull(null);
        }
        setSavedSession(championsClient.getSavedSession());
      },
      onDungeonTick: (tick: DungeonTickPayload) => {
        latestDungeonTickRef.current = tick;
        if (tick.encounterPull) {
          setDungeonPull(tick.encounterPull);
        }
      },
      onDungeonEncounterPull: (pull: DungeonEncounterPull) => {
        setDungeonPull(pull);
      },
      onUltimateCinematic: (ev: ChampionUltimateCinematicEvent) => {
        setUltimateCinematic(ev);
      },
      onBossPhaseChange: (ev: ChampionBossPhaseEvent) => {
        setBossPhaseEvent(ev);
        if (bossPhaseTimerRef.current) window.clearTimeout(bossPhaseTimerRef.current);
        bossPhaseTimerRef.current = window.setTimeout(() => {
          setBossPhaseEvent(null);
          bossPhaseTimerRef.current = null;
        }, 1800);
      },
      onBattlePing: (ev: ChampionBattlePingEvent) => {
        setBattlePing(ev);
        if (battlePingTimerRef.current) window.clearTimeout(battlePingTimerRef.current);
        battlePingTimerRef.current = window.setTimeout(() => {
          setBattlePing(null);
          battlePingTimerRef.current = null;
        }, 3500);
      },
      onPing: (ms: number) => setPingMs(ms),
      onError: (msg: string) => showError(msg),
      onEmote: (emote: ChampionEmoteBroadcast) => {
        sfx.playEmote();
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

  // Dynamic BGM context + Victory/Defeat SFX + Run History Recording
  useEffect(() => {
    if (!roomState || roomState.phase === 'lobby') {
      sfx.setBgmContext('lobby');
      recordedFinishKeyRef.current = null;
    } else if (roomState.phase === 'victory' || roomState.phase === 'defeat') {
      const won = roomState.phase === 'victory';
      sfx.setBgmContext('victory');
      if (prevPhaseRef.current !== roomState.phase) {
        sfx.playVictory(won);
      }
      const finishKey = `${roomState.roomCode}_${roomState.phase}_${roomState.expedition?.currentStage ?? roomState.waveIndex}`;
      const me = roomState.players[roomState.viewerSeatId];
      if (
        me &&
        roomState.viewerSeatId !== 'spectator' &&
        recordedFinishKeyRef.current !== finishKey
      ) {
        recordedFinishKeyRef.current = finishKey;
        const stats = roomState.expedition?.lastStageStats;
        const nextProf = recordChampionsRun({
          encounterId: roomState.encounterId,
          encounterName: roomState.encounterName,
          championName: me.championName,
          role: me.role,
          partySize: roomState.playerOrder.length,
          ascensionLevel: roomState.ascensionLevel ?? 0,
          result: won ? 'victory' : 'defeat',
          stageReached: roomState.expedition?.currentStage ?? roomState.waveIndex + 1,
          totalStages: roomState.expedition?.totalStages ?? roomState.totalWaves,
          totalDamage: stats?.totalDamageDealt ?? 0,
          highestHit: stats?.highestHit ?? 0,
        });
        setProfile(nextProf);
        if (roomState.playerOrder.length === 1) {
          clearSoloExpedition();
          setSoloSave(null);
        }
      }
    } else if (
      roomState.phase === 'dungeon_explore' ||
      roomState.phase === 'path_select' ||
      roomState.phase === 'campfire' ||
      roomState.phase === 'merchant' ||
      roomState.phase === 'rune_forge' ||
      roomState.phase === 'event' ||
      roomState.phase === 'reward'
    ) {
      sfx.setBgmContext('council');
    } else if (roomState.phase === 'battle') {
      const hasBoss = roomState.enemies.some((e) => !e.defeated && e.isBoss);
      sfx.setBgmContext(hasBoss ? 'goblin' : 'battle');
    }
    prevPhaseRef.current = roomState?.phase ?? null;
  }, [roomState]);

  useEffect(() => {
    let alive = true;
    setLoadingRoster(true);
    Promise.all([fetchChampionsRoster(), fetchChampionsRooms().catch(() => [])])
      .then(async ([data, rooms]) => {
        if (!alive) return;
        setRoster(data.champions);
        setEncounters(data.encounters);
        setPixelSprites(data.pixelSprites ?? []);
        if (data.customEquipment) {
          setCustomEquipmentCatalog(data.customEquipment);
        }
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

  const handleJoinRoom = async (
    roomCode: string,
    roomPassword?: string,
    spectate?: boolean
  ) => {
    setBusy(true);
    showError(null);
    try {
      await championsClient.joinByCode(
        roomCode,
        playerName,
        buildHandlers(),
        roomPassword,
        spectate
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

  const handleSaveAndExitSolo = async () => {
    if (!roomState || !roomState.expedition) return;
    const me = roomState.players[roomState.viewerSeatId];
    if (!me || roomState.playerOrder.length !== 1) return;
    const snapshot: ChampionsSoloSaveSnapshot = {
      version: 1,
      savedAt: Date.now(),
      encounterId: roomState.encounterId,
      encounterName: roomState.encounterName,
      ascensionLevel: roomState.ascensionLevel ?? 0,
      phase: roomState.phase,
      expedition: structuredClone(roomState.expedition),
      player: structuredClone(me),
      cardCatalog: structuredClone(roomState.cardCatalog),
    };
    saveSoloExpedition(snapshot);
    setSoloSave(snapshot);
    await championsClient.leave(true);
    setRoomState(null);
    setSavedSession(null);
    showError(null);
    void refreshRooms();
  };

  const handleResumeSoloSave = async () => {
    if (!soloSave) return;
    setBusy(true);
    showError(null);
    try {
      await championsClient.createRoom(
        playerName,
        soloSave.encounterId,
        buildHandlers(),
        undefined,
        soloSave
      );
      setSavedSession(championsClient.getSavedSession());
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Gagal melanjutkan Solo Run tersimpan.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSoloSave = () => {
    clearSoloExpedition();
    setSoloSave(null);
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

  if (roomState && roomState.phase === 'dungeon_explore' && roomState.dungeon) {
    return (
      <>
        <DungeonExploreStage
          roomState={roomState}
          pixelSprites={pixelSprites}
          pingMs={pingMs}
          latestTickRef={latestDungeonTickRef}
          encounterPull={dungeonPull}
          error={error}
          onDismissError={() => showError(null)}
          onMoveInput={(payload) => championsClient.send('DUNGEON_MOVE', payload)}
          onToggleSneak={() => championsClient.send('DUNGEON_TOGGLE_SNEAK')}
          onInteract={() => championsClient.send('DUNGEON_INTERACT')}
          onDash={() => championsClient.send('DUNGEON_DASH')}
          onDistract={() => championsClient.send('DUNGEON_DISTRACT')}
          onClosePoi={() => championsClient.send('DUNGEON_CLOSE_POI')}
          onLeaveRoom={() => void handleLeaveRoom()}
          onReturnLobby={() => championsClient.send('RETURN_TO_LOBBY')}
          onSaveAndExitSolo={() => void handleSaveAndExitSolo()}
          onSendEmote={(emoteId, text) =>
            championsClient.send('SEND_EMOTE', { emoteId, text })
          }
          latestEmote={latestEmote}
          onCampfireAction={(action, targetCardId, runeId) =>
            championsClient.send('CAMPFIRE_ACTION', { action, targetCardId, runeId })
          }
          onMerchantBuy={(offerId, targetCardId) =>
            championsClient.send('MERCHANT_BUY', { offerId, targetCardId })
          }
          onBuyEquipment={(equipmentId, autoEquip) =>
            championsClient.send('BUY_EQUIPMENT', { equipmentId, autoEquip })
          }
          onEquipGear={(equipmentId, bagIndex) =>
            championsClient.send('EQUIP_GEAR', { equipmentId, bagIndex })
          }
          onUnequipGear={(slotIndex) =>
            championsClient.send('UNEQUIP_GEAR', { slotIndex })
          }
          onSellGear={(source, index) =>
            championsClient.send('SELL_GEAR', { source, index })
          }
          onSellItem={(itemId) =>
            championsClient.send('SELL_ITEM', { itemId })
          }
          onSellRune={(runeId, runeIndex) =>
            championsClient.send('SELL_RUNE', { runeId, runeIndex })
          }
          onShareGear={(targetSeatId, bagIndex) =>
            championsClient.send('SHARE_GEAR', { targetSeatId, bagIndex })
          }
          onRuneForgeApply={(runeId, targetCardId) =>
            championsClient.send('RUNE_FORGE_APPLY', { runeId, targetCardId })
          }
          onRuneForgeUnsocket={(targetCardId, runeIndex) =>
            championsClient.send('RUNE_FORGE_UNSOCKET', { targetCardId, runeIndex })
          }
          onRuneForgeFuseOnCard={(targetCardId, runeId) =>
            championsClient.send('RUNE_FORGE_FUSE_CARD', { targetCardId, runeId })
          }
          onEventChoice={(choiceId) =>
            championsClient.send('EVENT_CHOICE', { choiceId })
          }
          onShareGold={(targetSeatId, amount) =>
            championsClient.send('SHARE_GOLD', { targetSeatId, amount })
          }
          onShareItem={(targetSeatId, itemId: ChampionItemId) =>
            championsClient.send('SHARE_ITEM', { targetSeatId, itemId })
          }
          onUseInventoryItem={(itemId) =>
            championsClient.send('USE_INVENTORY_ITEM', { itemId })
          }
          onSocketInventoryRune={(runeId, targetCardId, runeIndex) =>
            championsClient.send('SOCKET_INVENTORY_RUNE', { runeId, targetCardId, runeIndex })
          }
          onFuseRunes={(runeId) => championsClient.send('FUSE_RUNES', { runeId })}
          onCombineRunes={(runeIndices) =>
            championsClient.send('COMBINE_RUNES', { runeIndices })
          }
          onClaimRewardCard={(cardId) =>
            championsClient.send('CLAIM_REWARD_CARD', { cardId })
          }
          onClaimRewardRune={(runeId, targetCardId) =>
            championsClient.send('CLAIM_REWARD_RUNE', { runeId, targetCardId })
          }
          onClaimRewardPassive={(passiveId) =>
            championsClient.send('CLAIM_REWARD_PASSIVE', { passiveId })
          }
          onClaimRewardGear={(equipmentId) =>
            championsClient.send('CLAIM_REWARD_GEAR', { equipmentId })
          }
          onProceedToPaths={() => championsClient.send('DUNGEON_CLOSE_POI')}
          onChoosePath={(choiceId) =>
            championsClient.send('CHOOSE_PATH', { choiceId })
          }
          onToggleNodeReady={() => championsClient.send('NODE_READY')}
        />
        {reconnectOverlay}
      </>
    );
  }

  if (roomState && roomState.phase !== 'lobby') {
    return (
      <>
        <ChampionsBattleStage
          state={roomState}
          pixelSprites={pixelSprites}
          pingMs={pingMs}
          error={error}
          onDismissError={() => showError(null)}
          latestEmote={latestEmote}
          onSendEmote={(emoteId, text) =>
            championsClient.send('SEND_EMOTE', { emoteId, text })
          }
          onPlayCard={(handIndex, targetId) =>
            championsClient.send('PLAY_CARD', { handIndex, targetId })
          }
          onCastRageUltimate={(targetId) =>
            championsClient.send('CAST_RAGE_ULTIMATE', { targetId })
          }
          onCastTeamSynthesis={() => championsClient.send('CAST_TEAM_SYNTHESIS')}
          onSendBattlePing={(kind: ChampionBattlePingKind) =>
            championsClient.send('BATTLE_PING', { kind })
          }
          bossPhaseEvent={bossPhaseEvent}
          battlePing={battlePing}
          ultimateCinematic={ultimateCinematic}
          onDismissUltimateCinematic={() => setUltimateCinematic(null)}
          onEndTurn={() => championsClient.send('END_TURN')}
          onRestartBattle={() => championsClient.send('RESTART_BATTLE')}
          onReturnToLobby={() => championsClient.send('RETURN_TO_LOBBY')}
          onLeaveRoom={() => void handleLeaveRoom()}
          onTempLeaveRoom={() => void handleTempLeaveRoom()}
          onSaveAndExitSolo={() => void handleSaveAndExitSolo()}
          onKickPlayer={(targetSeatId) =>
            championsClient.send('KICK_PLAYER', { targetSeatId })
          }
          onShareGold={(targetSeatId, amount) =>
            championsClient.send('SHARE_GOLD', { targetSeatId, amount })
          }
          onShareItem={(targetSeatId, itemId: ChampionItemId) =>
            championsClient.send('SHARE_ITEM', { targetSeatId, itemId })
          }
          onClaimRewardCard={(cardId) =>
            championsClient.send('CLAIM_REWARD_CARD', { cardId })
          }
          onClaimRewardRune={(runeId, targetCardId) =>
            championsClient.send('CLAIM_REWARD_RUNE', { runeId, targetCardId })
          }
          onClaimRewardPassive={(passiveId) =>
            championsClient.send('CLAIM_REWARD_PASSIVE', { passiveId })
          }
          onClaimRewardGear={(equipmentId) =>
            championsClient.send('CLAIM_REWARD_GEAR', { equipmentId })
          }
          onBuyEquipment={(equipmentId, autoEquip) =>
            championsClient.send('BUY_EQUIPMENT', { equipmentId, autoEquip })
          }
          onEquipGear={(equipmentId, bagIndex) =>
            championsClient.send('EQUIP_GEAR', { equipmentId, bagIndex })
          }
          onUnequipGear={(slotIndex) =>
            championsClient.send('UNEQUIP_GEAR', { slotIndex })
          }
          onSellGear={(source, index) =>
            championsClient.send('SELL_GEAR', { source, index })
          }
          onSellItem={(itemId) =>
            championsClient.send('SELL_ITEM', { itemId })
          }
          onSellRune={(runeId, runeIndex) =>
            championsClient.send('SELL_RUNE', { runeId, runeIndex })
          }
          onShareGear={(targetSeatId, bagIndex) =>
            championsClient.send('SHARE_GEAR', { targetSeatId, bagIndex })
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
          onRuneForgeUnsocket={(targetCardId, runeIndex) =>
            championsClient.send('RUNE_FORGE_UNSOCKET', { targetCardId, runeIndex })
          }
          onRuneForgeFuseOnCard={(targetCardId, runeId) =>
            championsClient.send('RUNE_FORGE_FUSE_CARD', { targetCardId, runeId })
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
          onFuseRunes={(runeId) => championsClient.send('FUSE_RUNES', { runeId })}
          onCombineRunes={(runeIndices) =>
            championsClient.send('COMBINE_RUNES', { runeIndices })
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
        pixelSprites={pixelSprites}
        openRooms={openRooms}
        roomsLoading={roomsLoading}
        roomState={roomState}
        busy={busy}
        error={error}
        profile={profile}
        soloSave={soloSave}
        onResumeSoloSave={() => void handleResumeSoloSave()}
        onDeleteSoloSave={handleDeleteSoloSave}
        savedSession={savedSession}
        onRejoinSaved={() => void handleRejoinSaved()}
        onDismissSavedSession={handleDismissSavedSession}
        onRefreshRooms={() => void refreshRooms()}
        onCreateRoom={(encId, pwd) => void handleCreateRoom(encId, pwd)}
        onJoinRoom={(code, pwd, spectate) => void handleJoinRoom(code, pwd, spectate)}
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
        onSetAscension={(level) =>
          championsClient.send('SET_ASCENSION', { level })
        }
        onSetTurnTimer={(seconds) =>
          championsClient.send('SET_TURN_TIMER', { seconds })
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
