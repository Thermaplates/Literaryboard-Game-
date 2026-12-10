import colyseusPkg from 'colyseus';
import type { Client, Delayed } from 'colyseus';
import {
  MIN_DECK_SIZE,
  PRESETS,
  projectStateForSeat,
  type ActivateOrderPayload,
  type BotDifficulty,
  type BuyShopItemPayload,
  type ChallengePhantomPayload,
  type EmoteBroadcast,
  type EmotePayload,
  type KickPlayerPayload,
  type PlayCardPayload,
  type PresetId,
  type RelicId,
  type RoomConfig,
  type ServerGameState,
  type SetConfigPayload,
  type ShareCardPayload,
  type SummonNullPayload,
  type TechCardId,
} from '@aetherboard/shared';
import { factionStore } from '../data/FactionStore.js';
import { conquestSettingsStore } from '../data/ConquestSettingsStore.js';
import {
  activateOverclock,
  activateUnitOrder,
  addBotInLobby,
  addPlayer,
  canStartMatch,
  challengePhantom,
  conquestBuyShopItem,
  conquestCastVote,
  conquestFinalizeVote,
  conquestForceFinishTechDraft,
  conquestMarkCoalition,
  conquestPickTech,
  conquestSendDiplomacy,
  conquestShareCard,
  conquestUnlockTechNode,
  continueNextRound,
  createInitialState,
  finalizeBanDraft,
  forceFinishMulligan,
  forfeitPlayer,
  kickPlayer,
  markRoundContinue,
  mulliganConfirm,
  mulliganSwap,
  passTurn,
  pickRelic,
  playCard,
  rematch,
  removeBotInLobby,
  removePlayerInLobby,
  returnToLobby,
  setConfig,
  setFaction,
  startBanDraft,
  startMatch,
  submitPlayerBan,
  summonTheNull,
  toggleReady,
  useLeaderSkill,
} from '../engine/GameEngine.js';
import {
  runBotCouncilVote,
  runBotMulligan,
  runBotTechPick,
  runBotTurnStep,
} from '../bot/BotController.js';
import { isSeatEliminated } from '../engine/ConquestEngine.js';
import {
  hashRoomPassword,
  verifyRoomPassword,
  type RoomPasswordHash,
} from './roomPassword.js';

const { Room, ServerError } = colyseusPkg;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOBBY_CHANNEL = '$aether_room_ids';
const RECONNECT_GRACE_SECONDS = 180;

interface CreateRoomOptions {
  playerName?: string;
  vsBot?: boolean;
  preset?: PresetId;
  maxSeats?: number;
  botDifficulty?: BotDifficulty;
  mode?: 'duel' | 'conquest';
  maxRounds?: number;
  allOfOne?: boolean;
  enableThereIsNoGod?: boolean;
  isPractice?: boolean;
  practiceCustomDeck?: string[];
  roomPassword?: string;
  playerFactionId?: string;
  botFactionId?: string;
  botName?: string;
}

const BOT_NAMES = ['Bot Aether', 'Bot Noctis', 'Bot Chronos', 'Bot Nyx', 'Bot Vesper'];

export class MatchRoom extends Room {
  private gameState!: ServerGameState;
  private sessionToSeat = new Map<string, string>();
  private spectatorSessions = new Set<string>();
  private seatPlayerKeys = new Map<string, string>();
  private kickedPlayerKeys = new Set<string>();
  private pendingReconnections = new Map<
    string,
    ReturnType<MatchRoom['allowReconnection']>
  >();
  private disconnectTimers = new Map<string, Delayed>();
  private replacedSessions = new Set<string>();
  private lastEmoteAt = new Map<string, number>();
  private lastDiplomacyAt = new Map<string, number>();
  private phaseTimer: Delayed | null = null;
  private botTimer: Delayed | null = null;
  private lastBroadcastEventId: string | null = null;
  private campaignPlayerFactionId?: string;
  private campaignBotFactionId?: string;
  private campaignBotName?: string;
  private roomPasswordHash: RoomPasswordHash | null = null;
  private listingMetadataSignature = '';
  private listingMetadataUpdate = Promise.resolve();
  private roomHostName = 'Pemain';
  private isPublicRoom = false;

  private resolveUniquePlayerName(rawName: string): string {
    const base = rawName.trim().slice(0, 24) || 'Pemain';
    const existing = new Set(
      Object.values(this.gameState.players).map((p) =>
        p.name.trim().toLowerCase()
      )
    );
    if (!existing.has(base.toLowerCase())) {
      return base;
    }
    let suffix = 2;
    while (existing.has(`${base} #${suffix}`.toLowerCase())) {
      suffix += 1;
    }
    const suffixTag = ` #${suffix}`;
    return `${base.slice(0, Math.max(1, 24 - suffixTag.length))}${suffixTag}`;
  }

  private generateCode(): string {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CODE_ALPHABET.charAt(
        Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)
      );
    }
    return code;
  }

  private async allocateRoomId(): Promise<string> {
    const existing = await this.presence.smembers(LOBBY_CHANNEL);
    let candidate = '';
    do {
      candidate = this.generateCode();
    } while (existing.includes(candidate));
    await this.presence.sadd(LOBBY_CHANNEL, candidate);
    return candidate;
  }

  async onCreate(options: CreateRoomOptions): Promise<void> {
    this.autoDispose = true;
    if (
      options?.roomPassword !== undefined &&
      typeof options.roomPassword !== 'string'
    ) {
      throw new ServerError(400, 'Password room tidak valid.');
    }
    const roomPassword =
      typeof options?.roomPassword === 'string'
        ? options.roomPassword.trim()
        : '';
    if (roomPassword && (roomPassword.length < 4 || roomPassword.length > 64)) {
      throw new ServerError(400, 'Password room harus terdiri dari 4–64 karakter.');
    }
    this.roomPasswordHash = roomPassword ? hashRoomPassword(roomPassword) : null;
    this.roomHostName = (options?.playerName ?? 'Pemain').trim().slice(0, 20) || 'Pemain';
    this.isPublicRoom = !options?.vsBot && !options?.isPractice;
    this.roomId = await this.allocateRoomId();

    const conquestSettings = conquestSettingsStore.getSettings();
    const vsBot = Boolean(options?.vsBot);
    const isPractice = Boolean(options?.isPractice);
    const maxSeats = Math.max(2, Math.min(6, Math.floor(Number(options?.maxSeats) || 2)));
    const mode = options?.mode === 'conquest' || isPractice || maxSeats >= 3 ? 'conquest' : 'duel';
    const maxRounds =
      mode === 'conquest'
        ? Math.max(5, Math.min(10, Math.round(Number(options?.maxRounds) || conquestSettings.defaultMaxRounds)))
        : 3;
    const botDifficulty: BotDifficulty =
      options?.botDifficulty === 'casual' ? 'casual' : 'tactical';
    const preset: PresetId =
      options?.preset === 'tactical' || options?.preset === 'custom'
        ? options.preset
        : 'classic';

    const config: RoomConfig = {
      maxSeats,
      preset,
      mechanics:
        preset === 'tactical'
          ? { ...PRESETS.tactical }
          : { ...PRESETS.classic },
      vsBot,
      botDifficulty,
      mode,
      maxRounds,
      allOfOne: Boolean(options?.allOfOne),
      enableThereIsNoGod:
        typeof options?.enableThereIsNoGod === 'boolean'
          ? options.enableThereIsNoGod
          : isPractice || mode === 'conquest',
      isPractice,
      practiceCustomDeck: Array.isArray(options?.practiceCustomDeck)
        ? options.practiceCustomDeck.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id)).slice(0, 40)
        : undefined,
    };

    // Extra maxClients headroom prevents half-open mobile ghost sockets from blocking rejoin
    this.maxClients = vsBot
      ? 2
      : Math.max(config.maxSeats + 4, config.maxSeats * 2);
    const factions = factionStore.getFactions();
    const playable = factions.filter((f) => f.cards.length >= MIN_DECK_SIZE);
    const pool = playable.length > 0 ? playable : factions;
    this.campaignPlayerFactionId =
      vsBot && typeof options?.playerFactionId === 'string' && options.playerFactionId.trim()
        ? options.playerFactionId.trim()
        : undefined;
    this.campaignBotFactionId =
      vsBot && typeof options?.botFactionId === 'string' && options.botFactionId.trim()
        ? options.botFactionId.trim()
        : undefined;
    this.campaignBotName =
      vsBot && typeof options?.botName === 'string' && options.botName.trim()
        ? options.botName.trim().slice(0, 24)
        : undefined;
    this.gameState = createInitialState(this.roomId, config, factions);

    if (vsBot) {
      for (let i = 1; i < config.maxSeats; i++) {
        const botName =
          i === 1 && this.campaignBotName
            ? this.campaignBotName
            : BOT_NAMES[(i - 1) % BOT_NAMES.length];
        const botFactionId =
          i === 1 &&
          this.campaignBotFactionId &&
          pool.some((f) => f.id === this.campaignBotFactionId)
            ? this.campaignBotFactionId
            : pool[i % pool.length]?.id;
        addPlayer(
          this.gameState,
          `seat_${i}`,
          null,
          botName,
          false,
          true,
          botFactionId
        );
      }
    }

    this.registerHandlers();
    const metadata = this.buildListingMetadata();
    await this.setMetadata(metadata);
    this.listingMetadataSignature = JSON.stringify(metadata);
  }

  private buildListingMetadata() {
    return {
      roomCode: this.roomId,
      hostName: this.roomHostName,
      mode: this.gameState.config.mode,
      maxSeats: this.gameState.config.maxSeats,
      playerCount: Object.values(this.gameState.players).filter((player) => !player.isBot).length,
      phase: this.gameState.phase,
      allOfOne: this.gameState.config.allOfOne,
      hasPassword: Boolean(this.roomPasswordHash),
      isPublicRoom: this.isPublicRoom,
    };
  }

  private refreshListingMetadata(): void {
    const metadata = this.buildListingMetadata();
    const signature = JSON.stringify(metadata);
    if (signature === this.listingMetadataSignature) return;

    this.listingMetadataSignature = signature;
    this.listingMetadataUpdate = this.listingMetadataUpdate
      .then(() => this.setMetadata(metadata))
      .catch((error: unknown) => {
        if (this.listingMetadataSignature === signature) {
          this.listingMetadataSignature = '';
        }
        console.error(`Failed to update room listing metadata for ${this.roomId}:`, error);
      });
  }

  private getSeatId(client: Client): string | undefined {
    return this.sessionToSeat.get(client.sessionId);
  }

  private registerHandlers(): void {
    this.onMessage('SET_FACTION', (client, payload: { factionId: string }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.factionId) return;
      const latest = factionStore.getFactionById(payload.factionId);
      if (!latest) {
        client.send('action_error', { error: 'Faksi tidak ditemukan.' });
        return;
      }
      const res = setFaction(this.gameState, seatId, latest);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Gagal mengganti faksi.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage('ADD_BOT', (client) => {
      const actorSeatId = this.getSeatId(client);
      if (!actorSeatId) return;
      const usedNames = new Set(
        Object.values(this.gameState.players).map((player) => player.name)
      );
      const botCount = Object.values(this.gameState.players).filter(
        (player) => player.isBot
      ).length;
      const botName =
        BOT_NAMES.find((name) => !usedNames.has(name)) ?? `Bot ${botCount + 1}`;
      const result = addBotInLobby(
        this.gameState,
        actorSeatId,
        botName
      );
      if (!result.ok) {
        client.send('action_error', {
          error: result.error ?? 'Gagal menambahkan Bot.',
        });
        return;
      }

      if (canStartMatch(this.gameState)) {
        startBanDraft(this.gameState, factionStore.getFactions());
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      } else {
        this.syncAll();
      }
    });

    this.onMessage(
      'REMOVE_BOT',
      (client, payload: { targetSeatId: string }) => {
        const actorSeatId = this.getSeatId(client);
        if (!actorSeatId || !payload?.targetSeatId) return;
        const result = removeBotInLobby(
          this.gameState,
          actorSeatId,
          payload.targetSeatId
        );
        if (!result.ok) {
          client.send('action_error', {
            error: result.error ?? 'Gagal menghapus Bot.',
          });
          return;
        }
        this.syncAll();
      }
    );

    this.onMessage('SET_CONFIG', (client, payload: SetConfigPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload) return;
      if (payload.maxSeats !== undefined) {
        const requestedSeats = payload.maxSeats;
        if (
          !Number.isInteger(requestedSeats) ||
          requestedSeats < 2 ||
          requestedSeats > 6 ||
          requestedSeats < this.gameState.turnOrder.length ||
          this.gameState.config.vsBot ||
          this.gameState.config.isPractice
        ) {
          client.send('action_error', {
            error: 'Kapasitas harus 2–6 pemain dan tidak boleh kurang dari pemain yang sudah bergabung.',
          });
          return;
        }
      }
      if (setConfig(this.gameState, seatId, payload)) {
        if (payload.maxSeats !== undefined) {
          this.maxClients = Math.max(
            payload.maxSeats + 4,
            payload.maxSeats * 2,
            this.clients.length
          );
        }
        this.syncAll();
      }
    });

    this.onMessage('TOGGLE_READY', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      if (!toggleReady(this.gameState, seatId)) return;

      if (canStartMatch(this.gameState)) {
        if (this.gameState.config.isPractice) {
          startMatch(
            this.gameState,
            Math.random,
            factionStore.getFactions(),
            conquestSettingsStore.getSettings()
          );
        } else {
          startBanDraft(this.gameState, factionStore.getFactions());
        }
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      } else {
        this.syncAll();
      }
    });

    this.onMessage(
      'BAN_SUBMIT',
      (client, payload: { cardId: string | null; confirm?: boolean }) => {
        const seatId = this.getSeatId(client);
        if (!seatId || !payload) return;
        const res = submitPlayerBan(
          this.gameState,
          seatId,
          payload.cardId ?? null,
          payload.confirm !== false
        );
        if (!res.ok) {
          client.send('action_error', {
            error: res.error ?? 'Pilihan ban tidak valid.',
          });
          return;
        }
        if (res.allConfirmed) {
          finalizeBanDraft(
            this.gameState,
            Math.random,
            factionStore.getFactions(),
            conquestSettingsStore.getSettings()
          );
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        } else {
          this.syncAll();
        }
      }
    );

    this.onMessage('MULLIGAN_SWAP', (client, payload: { cardUid: string }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.cardUid) return;
      if (mulliganSwap(this.gameState, seatId, payload.cardUid)) {
        this.syncAll();
      }
    });

    this.onMessage('MULLIGAN_CONFIRM', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      if (mulliganConfirm(this.gameState, seatId)) {
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }
    });

    this.onMessage('PLAY_CARD', (client, payload: PlayCardPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload) return;
      const res = playCard(this.gameState, seatId, payload);
      if (!res.ok) {
        client.send('action_error', { error: res.error ?? 'Aksi tidak valid.' });
        return;
      }
      this.syncAll();
      this.schedulePhaseTimers();
      this.maybeScheduleBotTurn();
    });

    this.onMessage('PASS', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      const res = passTurn(this.gameState, seatId);
      if (!res.ok) {
        client.send('action_error', { error: res.error ?? 'Gagal Pass.' });
        return;
      }
      this.syncAll();
      this.schedulePhaseTimers();
      this.maybeScheduleBotTurn();
    });

    this.onMessage('PICK_RELIC', (client, payload: { relicId?: RelicId }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.relicId) return;
      const res = pickRelic(this.gameState, seatId, payload.relicId);
      if (!res.ok) {
        client.send('action_error', { error: res.error ?? 'Gagal memilih Relic.' });
        return;
      }
      this.syncAll();
    });

    this.onMessage('USE_LEADER_SKILL', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      const res = useLeaderSkill(this.gameState, seatId);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Skill Pemimpin tidak dapat dipakai.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage('ACTIVATE_OVERCLOCK', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      const res = activateOverclock(this.gameState, seatId);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Overclock tidak tersedia.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage('ACTIVATE_ORDER', (client, payload: ActivateOrderPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.cardUid) return;
      const res = activateUnitOrder(this.gameState, seatId, payload);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Order unit tidak dapat diaktifkan.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage(
      'CHALLENGE_PHANTOM',
      (client, payload: ChallengePhantomPayload) => {
        const seatId = this.getSeatId(client);
        if (!seatId || !payload) return;
        const res = challengePhantom(this.gameState, seatId, payload);
        if (!res.ok) {
          client.send('action_error', {
            error: res.error ?? 'Gagal menantang kartu tertutup.',
          });
          return;
        }
        this.syncAll();
      }
    );

    this.onMessage('SUMMON_NULL', (client, payload?: SummonNullPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      const res = summonTheNull(
        this.gameState,
        seatId,
        payload?.targetRow === 'back' ? 'back' : 'front'
      );
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'The Null belum dapat dipanggil.',
        });
        return;
      }
      this.syncAll();
      this.schedulePhaseTimers();
      this.maybeScheduleBotTurn();
    });

    this.onMessage('ROUND_CONTINUE', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      if (markRoundContinue(this.gameState, seatId)) {
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }
    });

    this.onMessage('REMATCH', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      if (!this.gameState.players[seatId]?.isHost) {
        client.send('action_error', {
          error: 'Hanya Host yang dapat memulai ulang pertandingan.',
        });
        return;
      }
      if (
        rematch(
          this.gameState,
          Math.random,
          factionStore.getFactions(),
          conquestSettingsStore.getSettings()
        )
      ) {
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }
    });

    this.onMessage('CAST_VOTE', (client, payload: { territoryId: string }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.territoryId) return;
      if (conquestCastVote(this.gameState, seatId, payload.territoryId)) {
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }
    });

    this.onMessage(
      'SEND_DIPLOMACY',
      (client, payload: { text: string; targetTerritoryId?: string }) => {
        const seatId = this.getSeatId(client);
        if (!seatId || !payload?.text) return;
        const now = Date.now();
        const prev = this.lastDiplomacyAt.get(seatId) ?? 0;
        if (now - prev < 1200) return;
        this.lastDiplomacyAt.set(seatId, now);
        if (
          conquestSendDiplomacy(
            this.gameState,
            seatId,
            payload.text,
            payload.targetTerritoryId
          )
        ) {
          this.syncAll();
        }
      }
    );

    this.onMessage(
      'MARK_COALITION',
      (client, payload: { targetSeatId: string }) => {
        const seatId = this.getSeatId(client);
        if (!seatId || !payload?.targetSeatId) return;
        if (conquestMarkCoalition(this.gameState, seatId, payload.targetSeatId)) {
          this.syncAll();
        }
      }
    );

    this.onMessage('PICK_TECH', (client, payload: { techId: TechCardId }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.techId) return;
      if (conquestPickTech(this.gameState, seatId, payload.techId)) {
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }
    });

    this.onMessage('UNLOCK_TECH_NODE', (client, payload: { nodeId: string }) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.nodeId) return;
      const res = conquestUnlockTechNode(this.gameState, seatId, payload.nodeId);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Gagal meriset teknologi.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage('SHARE_CARD', (client, payload: ShareCardPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.targetSeatId || !payload?.cardUid) return;
      const res = conquestShareCard(
        this.gameState,
        seatId,
        payload.targetSeatId,
        payload.cardUid
      );
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Gagal berbagi kartu.',
        });
        return;
      }
      this.syncAll();
    });

    this.onMessage(
      'BUY_SHOP_ITEM',
      (client, payload: BuyShopItemPayload) => {
        const seatId = this.getSeatId(client);
        if (!seatId || !payload?.itemId) return;
        const res = conquestBuyShopItem(
          this.gameState,
          seatId,
          payload.itemId
        );
        if (!res.ok) {
          client.send('action_error', {
            error: res.error ?? 'Gagal membeli item toko.',
          });
          return;
        }
        this.syncAll();
      }
    );

    this.onMessage('FORFEIT_LEAVE', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) {
        void client.leave(4000);
        return;
      }
      const player = this.gameState.players[seatId];
      const existingTimer = this.disconnectTimers.get(seatId);
      if (existingTimer) {
        existingTimer.clear();
        this.disconnectTimers.delete(seatId);
      }
      const pending = this.pendingReconnections.get(seatId);
      if (pending) {
        this.pendingReconnections.delete(seatId);
        pending.reject();
      }
      this.replacedSessions.add(client.sessionId);
      this.sessionToSeat.delete(client.sessionId);
      this.seatPlayerKeys.delete(seatId);

      if (this.gameState.phase === 'lobby') {
        removePlayerInLobby(this.gameState, seatId);
      } else if (this.gameState.phase !== 'match_over') {
        this.handleForfeitAndReschedule(seatId);
      } else if (player) {
        player.connected = false;
      }
      this.syncAll();
      void client.leave(4000);
    });

    this.onMessage('PING', (client) => {
      client.send('pong', { t: Date.now() });
    });

    this.onMessage('KICK_PLAYER', (client, payload: KickPlayerPayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.targetSeatId) return;
      const targetSeatId = payload.targetSeatId;
      const actor = this.gameState.players[seatId];
      const target = this.gameState.players[targetSeatId];
      if (!actor?.isHost) {
        client.send('action_error', {
          error: 'Hanya Host yang dapat mengeluarkan pemain.',
        });
        return;
      }
      if (!target || target.isBot || targetSeatId === seatId) {
        client.send('action_error', {
          error: 'Target pemain tidak valid untuk dikeluarkan.',
        });
        return;
      }

      const targetSessionId = target.sessionId;
      const targetPlayerKey = this.seatPlayerKeys.get(targetSeatId);
      if (targetPlayerKey) {
        this.kickedPlayerKeys.add(targetPlayerKey);
        this.seatPlayerKeys.delete(targetSeatId);
      }

      const existingTimer = this.disconnectTimers.get(targetSeatId);
      if (existingTimer) {
        existingTimer.clear();
        this.disconnectTimers.delete(targetSeatId);
      }

      const pending = this.pendingReconnections.get(targetSeatId);
      if (pending) {
        this.pendingReconnections.delete(targetSeatId);
        if (targetSessionId) this.replacedSessions.add(targetSessionId);
        pending.reject();
      }

      if (targetSessionId) {
        this.replacedSessions.add(targetSessionId);
        this.sessionToSeat.delete(targetSessionId);
        const targetClient = this.clients.find(
          (c) => c.sessionId === targetSessionId
        );
        if (targetClient) {
          targetClient.send('kicked', {
            reason: 'Anda dikeluarkan dari room oleh Host.',
          });
          targetClient.leave(4001);
        }
      }

      const res = kickPlayer(this.gameState, seatId, targetSeatId);
      if (!res.ok) {
        client.send('action_error', {
          error: res.error ?? 'Gagal mengeluarkan pemain.',
        });
        return;
      }

      if (!res.wasInLobby) {
        if (this.gameState.phase === 'match_over') {
          this.clearTimers();
        } else {
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }
      }
      this.syncAll();
    });

    this.onMessage('RETURN_TO_LOBBY', (client) => {
      const seatId = this.getSeatId(client);
      if (!seatId) return;
      if (!this.gameState.players[seatId]?.isHost) {
        client.send('action_error', {
          error: 'Hanya Host yang dapat kembali ke Lobby.',
        });
        return;
      }
      if (returnToLobby(this.gameState)) {
        this.clearTimers();
        for (const sId of [...this.gameState.turnOrder]) {
          const p = this.gameState.players[sId];
          if (p && !p.isBot && !p.connected) {
            const dcTimer = this.disconnectTimers.get(sId);
            if (dcTimer) {
              dcTimer.clear();
              this.disconnectTimers.delete(sId);
            }
            const pending = this.pendingReconnections.get(sId);
            if (pending) {
              this.pendingReconnections.delete(sId);
              pending.reject();
            }
            this.seatPlayerKeys.delete(sId);
            removePlayerInLobby(this.gameState, sId);
          }
        }
        this.syncAll();
      }
    });

    this.onMessage('SEND_EMOTE', (client, payload: EmotePayload) => {
      const seatId = this.getSeatId(client);
      if (!seatId || !payload?.text) return;
      const now = Date.now();
      const prev = this.lastEmoteAt.get(seatId) ?? 0;
      if (now - prev < 1200) return;
      this.lastEmoteAt.set(seatId, now);

      const senderName = this.gameState.players[seatId]?.name ?? 'Pemain';
      const broadcast: EmoteBroadcast = {
        id: `emo_${now}_${seatId}`,
        seatId,
        senderName,
        emoteId: String(payload.emoteId ?? 'msg').slice(0, 24),
        text: String(payload.text).trim().slice(0, 60),
        timestamp: now,
      };
      for (const c of this.clients) {
        c.send('emote', broadcast);
      }
    });
  }

  onJoin(
    client: Client,
    options?: {
      playerName?: string;
      playerKey?: string;
      roomPassword?: string;
      spectate?: boolean;
    }
  ): void {
    const playerKey =
      typeof options?.playerKey === 'string'
        ? options.playerKey.trim().slice(0, 64)
        : '';
    const normalizedName = (options?.playerName ?? '').trim().toLowerCase();

    if (playerKey && this.kickedPlayerKeys.has(playerKey)) {
      throw new ServerError(403, 'Anda telah dikeluarkan dari room ini oleh Host.');
    }

    // 1. Check for cryptographic persistent playerKey reclaim (trusted auto-reconnect)
    let reclaimSeatId: string | null = null;
    if (playerKey) {
      for (const [sId, storedKey] of this.seatPlayerKeys.entries()) {
        if (storedKey === playerKey && this.gameState.players[sId]) {
          reclaimSeatId = sId;
          break;
        }
      }
    }

    // 2. Always verify room password for new joiners, explicit password attempts, or non-keyed joins
    if (!reclaimSeatId || options?.roomPassword !== undefined) {
      if (!verifyRoomPassword(options?.roomPassword, this.roomPasswordHash)) {
        throw new ServerError(403, 'Password room salah.');
      }
    }

    // 3. Name-based disconnected seat reclaim only after password verification and only if seat has no key
    if (!reclaimSeatId && this.gameState.phase !== 'lobby' && normalizedName) {
      for (const [sId, p] of Object.entries(this.gameState.players)) {
        if (
          !p.isBot &&
          !p.connected &&
          !this.seatPlayerKeys.has(sId) &&
          p.name.trim().toLowerCase() === normalizedName
        ) {
          reclaimSeatId = sId;
          break;
        }
      }
    }

    if (reclaimSeatId) {
      const existingPlayer = this.gameState.players[reclaimSeatId];
      if (existingPlayer) {
        const dcTimer = this.disconnectTimers.get(reclaimSeatId);
        if (dcTimer) {
          dcTimer.clear();
          this.disconnectTimers.delete(reclaimSeatId);
        }

        const oldSessionId = existingPlayer.sessionId;
        if (oldSessionId && oldSessionId !== client.sessionId) {
          this.replacedSessions.add(oldSessionId);
          this.sessionToSeat.delete(oldSessionId);
          const pending = this.pendingReconnections.get(reclaimSeatId);
          if (pending) {
            this.pendingReconnections.delete(reclaimSeatId);
            pending.reject();
          }
          const oldClient = this.clients.find(
            (c) => c.sessionId === oldSessionId
          );
          if (oldClient) {
            oldClient.leave(4002);
          }
        }

        if (playerKey) {
          this.seatPlayerKeys.set(reclaimSeatId, playerKey);
        }
        this.sessionToSeat.set(client.sessionId, reclaimSeatId);
        existingPlayer.sessionId = client.sessionId;
        existingPlayer.connected = true;
        client.send('seat_assigned', { seatId: reclaimSeatId });
        this.syncAll();
        return;
      }
    }

    if (options?.spectate) {
      this.spectatorSessions.add(client.sessionId);
      client.send('seat_assigned', { seatId: 'spectator' });
      this.syncAll();
      return;
    }

    if (this.gameState.phase !== 'lobby') {
      throw new ServerError(403, 'Pertandingan sudah dimulai.');
    }

    let chosenSeat: string | null = null;
    for (let i = 0; i < this.gameState.config.maxSeats; i++) {
      const candidate = `seat_${i}`;
      if (!this.gameState.players[candidate]) {
        chosenSeat = candidate;
        break;
      }
    }

    if (!chosenSeat) {
      throw new ServerError(403, 'Room sudah penuh.');
    }

    const humanCount = Object.values(this.gameState.players).filter(
      (p) => !p.isBot
    ).length;
    const isHost =
      humanCount === 0 ||
      Boolean(this.gameState.config.vsBot) ||
      Boolean(this.gameState.config.isPractice);
    const factions = factionStore.getFactions();
    const playable = factions.filter((f) => f.cards.length >= MIN_DECK_SIZE);
    const pool = playable.length > 0 ? playable : factions;
    const seatIdx = Number(chosenSeat.replace('seat_', '')) || 0;
    const defaultFactionId =
      humanCount === 0 &&
      this.campaignPlayerFactionId &&
      pool.some((f) => f.id === this.campaignPlayerFactionId)
        ? this.campaignPlayerFactionId
        : pool[seatIdx % pool.length]?.id;

    const uniqueName = this.resolveUniquePlayerName(
      options?.playerName ?? 'Pemain'
    );
    addPlayer(
      this.gameState,
      chosenSeat,
      client.sessionId,
      uniqueName,
      isHost,
      false,
      defaultFactionId
    );
    if (playerKey) {
      this.seatPlayerKeys.set(chosenSeat, playerKey);
    }
    this.sessionToSeat.set(client.sessionId, chosenSeat);

    client.send('seat_assigned', { seatId: chosenSeat });
    this.syncAll();
  }

  async onLeave(client: Client, consented?: boolean): Promise<void> {
    if (this.spectatorSessions.has(client.sessionId)) {
      this.spectatorSessions.delete(client.sessionId);
      return;
    }

    if (this.replacedSessions.has(client.sessionId)) {
      this.replacedSessions.delete(client.sessionId);
      this.sessionToSeat.delete(client.sessionId);
      return;
    }

    const seatId = this.sessionToSeat.get(client.sessionId);
    if (!seatId) return;
    const player = this.gameState.players[seatId];
    if (!player || player.sessionId !== client.sessionId) {
      this.sessionToSeat.delete(client.sessionId);
      return;
    }

    if (consented) {
      this.sessionToSeat.delete(client.sessionId);
      if (this.gameState.phase === 'lobby') {
        this.seatPlayerKeys.delete(seatId);
        removePlayerInLobby(this.gameState, seatId);
        this.syncAll();
        return;
      }
      if (this.gameState.phase === 'match_over') {
        player.connected = false;
        this.syncAll();
        return;
      }

      // Keep seat reclaimable for RECONNECT_GRACE_SECONDS even if client closed cleanly mid-match
      player.connected = false;
      this.syncAll();
      const prevTimer = this.disconnectTimers.get(seatId);
      if (prevTimer) prevTimer.clear();
      const timer = this.clock.setTimeout(() => {
        this.disconnectTimers.delete(seatId);
        const cur = this.gameState.players[seatId];
        if (cur && !cur.connected && this.gameState.phase !== 'match_over') {
          this.handleForfeitAndReschedule(seatId);
          this.syncAll();
        }
      }, RECONNECT_GRACE_SECONDS * 1000);
      this.disconnectTimers.set(seatId, timer);
      return;
    }

    player.connected = false;
    this.syncAll();

    const deferred = this.allowReconnection(client, RECONNECT_GRACE_SECONDS);
    this.pendingReconnections.set(seatId, deferred);

    try {
      const reconnectedClient = await deferred;
      this.pendingReconnections.delete(seatId);
      if (
        this.replacedSessions.has(client.sessionId) ||
        !this.gameState.players[seatId]
      ) {
        this.replacedSessions.delete(client.sessionId);
        return;
      }
      this.sessionToSeat.delete(client.sessionId);
      this.sessionToSeat.set(reconnectedClient.sessionId, seatId);
      player.sessionId = reconnectedClient.sessionId;
      player.connected = true;
      reconnectedClient.send('seat_assigned', { seatId });
      this.syncAll();
    } catch {
      this.pendingReconnections.delete(seatId);
      if (this.replacedSessions.has(client.sessionId)) {
        this.replacedSessions.delete(client.sessionId);
        return;
      }
      const cur = this.gameState.players[seatId];
      if (!cur || cur.connected || cur.sessionId !== client.sessionId) {
        this.sessionToSeat.delete(client.sessionId);
        return;
      }
      this.sessionToSeat.delete(client.sessionId);
      if (this.gameState.phase === 'lobby') {
        this.seatPlayerKeys.delete(seatId);
        removePlayerInLobby(this.gameState, seatId);
      } else if (this.gameState.phase !== 'match_over') {
        this.handleForfeitAndReschedule(seatId);
      }
      this.syncAll();
    }
  }

  private handleForfeitAndReschedule(seatId: string): void {
    forfeitPlayer(this.gameState, seatId);
    if (this.gameState.phase === 'match_over') {
      this.clearTimers();
    } else {
      this.schedulePhaseTimers();
      this.maybeScheduleBotTurn();
    }
  }

  async onDispose(): Promise<void> {
    this.clearTimers();
    for (const timer of this.disconnectTimers.values()) {
      timer.clear();
    }
    this.disconnectTimers.clear();
    if (this.roomId) {
      await this.presence.srem(LOBBY_CHANNEL, this.roomId);
    }
  }

  private clearTimers(): void {
    this.phaseTimer?.clear();
    this.phaseTimer = null;
    this.botTimer?.clear();
    this.botTimer = null;
  }

  private schedulePhaseTimers(): void {
    this.phaseTimer?.clear();
    this.phaseTimer = null;

    if (this.gameState.phase === 'ban_draft' && this.gameState.phaseDeadline) {
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        finalizeBanDraft(
          this.gameState,
          Math.random,
          factionStore.getFactions(),
          conquestSettingsStore.getSettings()
        );
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }, delay);
    } else if (this.gameState.phase === 'mulligan' && this.gameState.phaseDeadline) {
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        forceFinishMulligan(this.gameState);
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }, delay);
    } else if (
      this.gameState.phase === 'council_vote' &&
      this.gameState.phaseDeadline
    ) {
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        conquestFinalizeVote(this.gameState);
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }, delay);
    } else if (
      this.gameState.phase === 'round_summary' &&
      this.gameState.phaseDeadline
    ) {
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        continueNextRound(this.gameState);
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }, delay);
    } else if (
      this.gameState.phase === 'tech_draft' &&
      this.gameState.phaseDeadline
    ) {
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        conquestForceFinishTechDraft(this.gameState);
        this.syncAll();
        this.schedulePhaseTimers();
        this.maybeScheduleBotTurn();
      }, delay);
    } else if (
      this.gameState.phase === 'playing' &&
      this.gameState.phaseDeadline &&
      this.gameState.activeSeatId
    ) {
      const expectedSeatId = this.gameState.activeSeatId;
      const delay = Math.max(100, this.gameState.phaseDeadline - Date.now());
      this.phaseTimer = this.clock.setTimeout(() => {
        if (
          this.gameState.phase === 'playing' &&
          this.gameState.activeSeatId === expectedSeatId
        ) {
          if (this.gameState.eternalLoop?.active) {
            runBotTurnStep(this.gameState, expectedSeatId);
          } else {
            passTurn(this.gameState, expectedSeatId);
          }
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }
      }, delay);
    }
  }

  private maybeScheduleBotTurn(): void {
    this.botTimer?.clear();
    this.botTimer = null;

    if (this.gameState.phase === 'mulligan') {
      const pendingBot = this.gameState.turnOrder.find((id) => {
        const p = this.gameState.players[id];
        return p?.isBot && !p.mulliganDone;
      });
      if (pendingBot) {
        this.botTimer = this.clock.setTimeout(() => {
          runBotMulligan(this.gameState, pendingBot);
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }, 400);
      }
      return;
    }

    if (this.gameState.phase === 'council_vote' && this.gameState.conquest) {
      const cq = this.gameState.conquest;
      const pendingBot = this.gameState.turnOrder.find((id) => {
        const p = this.gameState.players[id];
        return p?.isBot && !isSeatEliminated(this.gameState, id) && !cq.votes[id];
      });
      if (pendingBot) {
        this.botTimer = this.clock.setTimeout(() => {
          runBotCouncilVote(this.gameState, pendingBot);
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }, 500);
      }
      return;
    }

    if (this.gameState.phase === 'tech_draft' && this.gameState.conquest) {
      const cq = this.gameState.conquest;
      const pendingBot = this.gameState.turnOrder.find((id) => {
        const p = this.gameState.players[id];
        return (
          p?.isBot && !isSeatEliminated(this.gameState, id) && !cq.techPicked[id]
        );
      });
      if (pendingBot) {
        this.botTimer = this.clock.setTimeout(() => {
          runBotTechPick(this.gameState, pendingBot);
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }, 450);
      }
      return;
    }

    if (this.gameState.phase === 'playing' && this.gameState.activeSeatId) {
      const active = this.gameState.players[this.gameState.activeSeatId];
      if (active?.isBot) {
        this.botTimer = this.clock.setTimeout(() => {
          runBotTurnStep(this.gameState, active.seatId);
          this.syncAll();
          this.schedulePhaseTimers();
          this.maybeScheduleBotTurn();
        }, 650);
      }
    }
  }

  private getEventBroadcastPriority(kind: string): number {
    switch (kind) {
      case 'play_card':
      case 'order_skill':
      case 'leader_skill':
      case 'play_phantom':
      case 'null_summon':
      case 'eternal_loop':
      case 'goblin_raid':
      case 'env_event':
        return 4;
      case 'round_end':
      case 'challenge_win':
      case 'challenge_fail':
      case 'overclock':
      case 'deathwish':
      case 'bounty_claim':
      case 'territory_capture':
      case 'council_vote':
      case 'tech_pick':
      case 'card_share':
      case 'shop_buy':
      case 'pass':
      case 'auto_pass':
        return 2;
      case 'engine_tick':
      case 'weather_tick':
        return 1;
      default:
        return 0;
    }
  }

  private pickBroadcastEventId(): { latestId: string | null; chosenId: string | null } {
    const log = this.gameState.actionLog;
    const latestEvent = this.gameState.lastEvent;
    const latestId = latestEvent?.id ?? (log.length > 0 ? log[log.length - 1].id : null);
    if (!latestId || latestId === this.lastBroadcastEventId) {
      return { latestId, chosenId: null };
    }

    const prevIdx = this.lastBroadcastEventId
      ? log.findIndex((e) => e.id === this.lastBroadcastEventId)
      : -1;
    const newEvents =
      prevIdx >= 0
        ? log.slice(prevIdx + 1)
        : latestEvent
          ? [latestEvent]
          : [];

    if (newEvents.length === 0) {
      return { latestId, chosenId: latestId };
    }

    // Prefer primary actions (play_card, order_skill, leader_skill, etc.) over
    // trailing passive ticks (engine_tick / weather_tick) pushed during the same turn
    let best = newEvents[0];
    let bestPrio = this.getEventBroadcastPriority(best.kind);
    for (let i = 1; i < newEvents.length; i++) {
      const candidate = newEvents[i];
      const prio = this.getEventBroadcastPriority(candidate.kind);
      if (prio >= bestPrio) {
        best = candidate;
        bestPrio = prio;
      }
    }
    return { latestId, chosenId: best.id };
  }

  private syncAll(): void {
    this.refreshListingMetadata();
    const { latestId, chosenId } = this.pickBroadcastEventId();
    const shouldEmitEvent = chosenId !== null;
    if (shouldEmitEvent && latestId) {
      this.lastBroadcastEventId = latestId;
    }

    for (const client of this.clients) {
      if (this.spectatorSessions.has(client.sessionId)) {
        const projected = projectStateForSeat(this.gameState, 'spectator');
        client.send('state_sync', projected);
        if (shouldEmitEvent) {
          const evt =
            projected.actionLog.find((e) => e.id === chosenId) ??
            projected.lastEvent;
          if (evt) client.send('game_event', evt);
        }
        continue;
      }
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId) continue;
      const projected = projectStateForSeat(this.gameState, seatId);
      client.send('state_sync', projected);
      if (shouldEmitEvent) {
        const evt =
          projected.actionLog.find((e) => e.id === chosenId) ??
          projected.lastEvent;
        if (evt) client.send('game_event', evt);
      }
    }
  }
}
