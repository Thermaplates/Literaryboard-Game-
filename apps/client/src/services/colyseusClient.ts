import { Client, type Room } from 'colyseus.js';
import type {
  BotDifficulty,
  ClientGameState,
  EmoteBroadcast,
  GameEvent,
  PresetId,
} from '@aetherboard/shared';

const PLAYER_NAME_KEY = 'aether_player_name';
const PLAYER_KEY_STORAGE = 'aether_player_key';
const RECONNECT_TOKEN_KEY = 'aether_reconnect_token';
const ROOM_CODE_KEY = 'aether_room_code';

const RETRY_DELAYS_MS = [600, 1200, 2000, 3500, 5000, 7000];
const KEEPALIVE_INTERVAL_MS = 12_000;
const PONG_TIMEOUT_MS = 3500;

export interface SavedRoomSession {
  token: string;
  roomCode: string;
}

export interface RoomSessionCallbacks {
  onSeatAssigned: (seatId: string) => void;
  onStateSync: (state: ClientGameState) => void;
  onGameEvent: (event: GameEvent) => void;
  onEmote?: (emote: EmoteBroadcast) => void;
  onError: (message: string) => void;
  onDisconnected: (intentional: boolean) => void;
  onReconnecting?: (info: {
    roomCode: string;
    attempt: number;
    maxAttempts: number;
  }) => void;
  onReconnected?: () => void;
  onKicked?: (reason: string) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err ?? '');
}

function isTerminalReconnectError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();
  return (
    msg.includes('not found') ||
    msg.includes('dikeluarkan') ||
    msg.includes('sudah dimulai') ||
    msg.includes('penuh') ||
    msg.includes('404') ||
    msg.includes('403')
  );
}

class ColyseusService {
  private client: Client;
  private room: Room | null = null;
  private leavingIntentionally = false;
  private keepingSessionOnLeave = false;
  private activeCallbacks: RoomSessionCallbacks | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimeout: ReturnType<typeof setTimeout> | null = null;
  private reconnectLoopActive = false;
  private reconnectAborted = false;
  private kickedReason: string | null = null;
  private lifecycleBound = false;

  constructor() {
    const endpoint =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3000';
    this.client = new Client(endpoint);
    this.bindLifecycleEvents();
  }

  private bindLifecycleEvents(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const handleWakeup = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (this.room) {
        this.probeActiveConnection();
      } else if (
        this.activeCallbacks &&
        !this.leavingIntentionally &&
        this.getSavedSession() &&
        !this.reconnectLoopActive &&
        !this.reconnectAborted
      ) {
        void this.reconnectWithRetry(this.activeCallbacks);
      }
    };

    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('online', handleWakeup);
    window.addEventListener('pageshow', handleWakeup);
  }

  private probeActiveConnection(): void {
    if (!this.room) return;
    try {
      this.room.send('PING');
      if (this.pongTimeout) clearTimeout(this.pongTimeout);
      this.pongTimeout = setTimeout(() => {
        this.pongTimeout = null;
        if (this.room && !this.leavingIntentionally) {
          try {
            this.room.connection?.close();
          } catch {
            // ignore
          }
        }
      }, PONG_TIMEOUT_MS);
    } catch {
      try {
        this.room.connection?.close();
      } catch {
        // ignore
      }
    }
  }

  private startKeepalive(): void {
    this.stopKeepalive();
    if (typeof window === 'undefined') return;
    this.keepaliveTimer = setInterval(() => {
      if (!this.room) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      this.probeActiveConnection();
    }, KEEPALIVE_INTERVAL_MS);
  }

  private stopKeepalive(): void {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.pongTimeout) {
      clearTimeout(this.pongTimeout);
      this.pongTimeout = null;
    }
  }

  public getPlayerKey(): string {
    if (typeof window === 'undefined') return 'server_client';
    let existing = localStorage.getItem(PLAYER_KEY_STORAGE);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `pk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(PLAYER_KEY_STORAGE, existing);
    }
    return existing;
  }

  public getSavedName(): string {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(PLAYER_NAME_KEY) ?? '';
  }

  public saveName(name: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(PLAYER_NAME_KEY, name);
  }

  public getSavedSession(): SavedRoomSession | null {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem(RECONNECT_TOKEN_KEY);
    const roomCode = localStorage.getItem(ROOM_CODE_KEY);
    if (!token && !roomCode) return null;
    if (!roomCode) return null;
    return { token: token ?? '', roomCode };
  }

  public clearSavedSession(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(RECONNECT_TOKEN_KEY);
    localStorage.removeItem(ROOM_CODE_KEY);
  }

  private persistRoomSession(room: Room): void {
    if (typeof window === 'undefined') return;
    if (room.reconnectionToken) {
      localStorage.setItem(RECONNECT_TOKEN_KEY, room.reconnectionToken);
    }
    localStorage.setItem(ROOM_CODE_KEY, room.id);
  }

  private attachListeners(room: Room, callbacks: RoomSessionCallbacks): void {
    this.room = room;
    this.activeCallbacks = callbacks;
    this.leavingIntentionally = false;
    this.keepingSessionOnLeave = false;
    this.reconnectAborted = false;
    this.kickedReason = null;
    this.persistRoomSession(room);
    this.startKeepalive();

    room.onMessage('seat_assigned', (data: { seatId: string }) => {
      callbacks.onSeatAssigned(data.seatId);
    });

    room.onMessage('state_sync', (state: ClientGameState) => {
      this.persistRoomSession(room);
      callbacks.onStateSync(state);
    });

    room.onMessage('game_event', (event: GameEvent) => {
      callbacks.onGameEvent(event);
    });

    room.onMessage('emote', (emote: EmoteBroadcast) => {
      callbacks.onEmote?.(emote);
    });

    room.onMessage('action_error', (data: { error: string }) => {
      callbacks.onError(data.error);
    });

    room.onMessage('pong', () => {
      if (this.pongTimeout) {
        clearTimeout(this.pongTimeout);
        this.pongTimeout = null;
      }
    });

    room.onMessage('kicked', (data: { reason?: string }) => {
      this.kickedReason =
        data?.reason ?? 'Anda dikeluarkan dari room oleh Host.';
      this.reconnectAborted = true;
      this.clearSavedSession();
    });

    room.onLeave((code) => {
      this.stopKeepalive();
      if (this.room === room) {
        this.room = null;
      }

      if (this.kickedReason || code === 4001) {
        const reason =
          this.kickedReason ?? 'Anda dikeluarkan dari room oleh Host.';
        this.kickedReason = null;
        this.activeCallbacks = null;
        this.clearSavedSession();
        if (callbacks.onKicked) {
          callbacks.onKicked(reason);
        } else {
          callbacks.onError(reason);
          callbacks.onDisconnected(true);
        }
        return;
      }

      if (code === 4002) {
        this.activeCallbacks = null;
        callbacks.onError('Sesi Anda dibuka di tab atau perangkat lain.');
        callbacks.onDisconnected(true);
        return;
      }

      if (this.leavingIntentionally || code === 4000) {
        const keepSession = this.keepingSessionOnLeave && code !== 4000;
        this.keepingSessionOnLeave = false;
        this.activeCallbacks = null;
        if (!keepSession) {
          this.clearSavedSession();
        }
        callbacks.onDisconnected(true);
        return;
      }

      // Unexpected close (including mobile OS sleep / network switch closing socket with 1000/1001/1006)
      if (!this.reconnectAborted && this.getSavedSession()) {
        void this.reconnectWithRetry(callbacks);
        return;
      }

      callbacks.onDisconnected(false);
    });
  }

  public async createRoom(
    options: {
      playerName: string;
      vsBot: boolean;
      preset?: PresetId;
      maxSeats?: number;
      mode?: 'duel' | 'conquest';
      botDifficulty?: BotDifficulty;
      allOfOne?: boolean;
      enableThereIsNoGod?: boolean;
      isPractice?: boolean;
      practiceCustomDeck?: string[];
      roomPassword?: string;
      playerFactionId?: string;
      botFactionId?: string;
      botName?: string;
    },
    callbacks: RoomSessionCallbacks
  ): Promise<Room> {
    this.saveName(options.playerName);
    const room = await this.client.create('match', {
      playerName: options.playerName,
      playerKey: this.getPlayerKey(),
      vsBot: options.vsBot,
      preset: options.preset ?? 'classic',
      maxSeats: options.maxSeats ?? 2,
      botDifficulty: options.botDifficulty ?? 'tactical',
      allOfOne: Boolean(options.allOfOne),
      enableThereIsNoGod: options.enableThereIsNoGod,
      isPractice: Boolean(options.isPractice),
      practiceCustomDeck: options.practiceCustomDeck,
      roomPassword: options.roomPassword?.trim() || undefined,
      playerFactionId: options.playerFactionId,
      botFactionId: options.botFactionId,
      botName: options.botName,
    });
    this.attachListeners(room, callbacks);
    return room;
  }

  public async joinRoom(
    roomCode: string,
    playerName: string,
    callbacks: RoomSessionCallbacks,
    roomPassword = '',
    spectate = false
  ): Promise<Room> {
    this.saveName(playerName);
    const normalized = roomCode.trim().toUpperCase();
    const room = await this.client.joinById(normalized, {
      playerName,
      playerKey: this.getPlayerKey(),
      roomPassword,
      spectate,
    });
    this.attachListeners(room, callbacks);
    return room;
  }

  public async tryReconnect(
    callbacks: RoomSessionCallbacks,
    preferredRoomCode?: string
  ): Promise<Room | null> {
    const saved = this.getSavedSession();
    const roomCode = (preferredRoomCode ?? saved?.roomCode ?? '').trim().toUpperCase();
    if (!roomCode) return null;

    const tryWithTimeout = <T,>(promise: Promise<T>, ms = 8000): Promise<T> =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Reconnect timeout')), ms)
        ),
      ]);

    // 1. Try Colyseus reconnectionToken if it belongs to this room
    if (saved?.token && saved.roomCode === roomCode) {
      try {
        const room = await tryWithTimeout(this.client.reconnect(saved.token));
        this.attachListeners(room, callbacks);
        callbacks.onReconnected?.();
        return room;
      } catch (err) {
        if (isTerminalReconnectError(err) && getErrorMessage(err).toLowerCase().includes('dikeluarkan')) {
          this.clearSavedSession();
          throw err;
        }
      }
    }

    // 2. Fallback to joinById with persistent playerKey (reclaims seat even mid-match)
    try {
      const room = await tryWithTimeout(
        this.client.joinById(roomCode, {
          playerName: this.getSavedName() || 'Pemain',
          playerKey: this.getPlayerKey(),
        })
      );
      this.attachListeners(room, callbacks);
      callbacks.onReconnected?.();
      return room;
    } catch (err) {
      if (isTerminalReconnectError(err)) {
        this.clearSavedSession();
      }
      throw err;
    }
  }

  public async reconnectWithRetry(
    callbacks: RoomSessionCallbacks
  ): Promise<Room | null> {
    if (this.reconnectLoopActive) return null;
    const saved = this.getSavedSession();
    if (!saved) {
      callbacks.onDisconnected(false);
      return null;
    }

    this.reconnectLoopActive = true;
    this.reconnectAborted = false;
    const maxAttempts = RETRY_DELAYS_MS.length;

    try {
      for (let i = 0; i < maxAttempts; i++) {
        if (this.reconnectAborted || this.leavingIntentionally) {
          return null;
        }
        callbacks.onReconnecting?.({
          roomCode: saved.roomCode,
          attempt: i + 1,
          maxAttempts,
        });

        await sleep(RETRY_DELAYS_MS[i]);
        if (this.reconnectAborted || this.leavingIntentionally) {
          return null;
        }
        if (this.room) {
          callbacks.onReconnected?.();
          return this.room;
        }

        try {
          const room = await this.tryReconnect(callbacks, saved.roomCode);
          if (room) return room;
        } catch (err) {
          if (isTerminalReconnectError(err)) {
            this.activeCallbacks = null;
            this.clearSavedSession();
            callbacks.onError(
              getErrorMessage(err) || 'Room tidak lagi tersedia.'
            );
            callbacks.onDisconnected(true);
            return null;
          }
        }
      }

      // Network exhausted: keep savedSession so user can rejoin from GuestEntry!
      this.activeCallbacks = null;
      callbacks.onDisconnected(false);
      return null;
    } finally {
      this.reconnectLoopActive = false;
    }
  }

  public async tryReconnectNow(): Promise<boolean> {
    if (!this.activeCallbacks) return false;
    try {
      const room = await this.tryReconnect(this.activeCallbacks);
      return Boolean(room);
    } catch {
      return false;
    }
  }

  public abortReconnectAndReturnToMenu(clearSession = false): void {
    this.reconnectAborted = true;
    this.reconnectLoopActive = false;
    this.stopKeepalive();
    const cb = this.activeCallbacks;
    this.activeCallbacks = null;
    if (clearSession) {
      this.clearSavedSession();
    }
    cb?.onDisconnected(true);
  }

  public send(type: string, payload?: unknown): void {
    this.room?.send(type, payload);
  }

  public async leaveRoom(permanent = true): Promise<void> {
    this.leavingIntentionally = true;
    this.keepingSessionOnLeave = false;
    this.reconnectAborted = true;
    this.activeCallbacks = null;
    this.stopKeepalive();
    this.clearSavedSession();
    if (this.room) {
      if (permanent) {
        try {
          this.room.send('FORFEIT_LEAVE');
        } catch {
          // ignore
        }
      }
      await this.room.leave(true);
      this.room = null;
    }
  }

  public async leaveTemporarily(): Promise<void> {
    this.leavingIntentionally = true;
    this.keepingSessionOnLeave = true;
    this.reconnectAborted = true;
    this.activeCallbacks = null;
    this.stopKeepalive();
    if (this.room) {
      await this.room.leave(true);
      this.room = null;
    }
  }
}

export const colyseusService = new ColyseusService();
