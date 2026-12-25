import { Client, type Room } from 'colyseus.js';
import type {
  ChampionBattlePingEvent,
  ChampionBossPhaseEvent,
  ChampionEmoteBroadcast,
  ChampionEncounter,
  ChampionEquipmentItem,
  ChampionRoomState,
  ChampionSkillCard,
  ChampionUltimateCinematicEvent,
  ChampionsSoloSaveSnapshot,
  DungeonEncounterPull,
  DungeonPoiKind,
  DungeonTickPayload,
  PixelSpriteAsset,
  PublicChampionRoomListing,
  ResolvedChampion,
} from '@aetherboard/shared';

const PLAYER_NAME_KEY = 'aether_player_name';
const PLAYER_KEY_STORAGE = 'aether_player_key';
const CHAMP_RECONNECT_TOKEN_KEY = 'aether_champions_reconnect_token';
const CHAMP_ROOM_CODE_KEY = 'aether_champions_room_code';
export const CHAMP_ACTIVE_VIEW_KEY = 'aether_champions_active_view';

const RETRY_DELAYS_MS = [600, 1200, 2000, 3500, 5000, 7000];
const KEEPALIVE_INTERVAL_MS = 5_000;
const PONG_TIMEOUT_MS = 7_500;

export interface SavedChampionsSession {
  token: string;
  roomCode: string;
}

export interface ChampionsRosterPayload {
  champions: ResolvedChampion[];
  encounters: ChampionEncounter[];
  customCards: ChampionSkillCard[];
  defaultBattleBgUrl: string;
  pixelSprites?: PixelSpriteAsset[];
  dungeonPoiSprites?: Partial<Record<DungeonPoiKind, string>>;
  customEquipment?: ChampionEquipmentItem[];
}

export async function fetchChampionsRoster(): Promise<ChampionsRosterPayload> {
  const res = await fetch('/api/champions/roster');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar Champions Vault.');
  }
  return data as ChampionsRosterPayload;
}

export async function fetchChampionsRooms(): Promise<PublicChampionRoomListing[]> {
  const res = await fetch('/api/champions/rooms');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar room Raid.');
  }
  return (data.rooms ?? []) as PublicChampionRoomListing[];
}

export interface ChampionsRoomHandlers {
  onState: (state: ChampionRoomState) => void;
  onError: (message: string) => void;
  onEmote?: (emote: ChampionEmoteBroadcast) => void;
  onPing?: (pingMs: number) => void;
  onDungeonTick?: (tick: DungeonTickPayload) => void;
  onDungeonEncounterPull?: (pull: DungeonEncounterPull) => void;
  onUltimateCinematic?: (event: ChampionUltimateCinematicEvent) => void;
  onBossPhaseChange?: (event: ChampionBossPhaseEvent) => void;
  onBattlePing?: (event: ChampionBattlePingEvent) => void;
  onLeave?: (intentional: boolean) => void;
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
    msg.includes('sudah berjalan') ||
    msg.includes('penuh') ||
    msg.includes('404') ||
    msg.includes('403') ||
    msg.includes('409')
  );
}

class ChampionsClientService {
  private client: Client;
  private room: Room | null = null;
  private leavingIntentionally = false;
  private keepingSessionOnLeave = false;
  private activeHandlers: ChampionsRoomHandlers | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimeout: ReturnType<typeof setTimeout> | null = null;
  private pingSentAt = 0;
  private lastPingMs: number | null = null;
  private reconnectLoopActive = false;
  private reconnectAborted = false;
  private kickedReason: string | null = null;
  private lifecycleBound = false;

  constructor() {
    const endpoint =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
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
        this.activeHandlers &&
        !this.leavingIntentionally &&
        this.getSavedSession() &&
        !this.reconnectLoopActive &&
        !this.reconnectAborted
      ) {
        void this.reconnectWithRetry(this.activeHandlers);
      }
    };

    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('online', handleWakeup);
    window.addEventListener('pageshow', handleWakeup);
  }

  private probeActiveConnection(): void {
    if (!this.room) return;
    try {
      const now = Date.now();
      this.pingSentAt = now;
      this.room.send('PING', {
        c: now,
        lastPingMs: this.lastPingMs ?? undefined,
      });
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

  public getSavedSession(): SavedChampionsSession | null {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem(CHAMP_RECONNECT_TOKEN_KEY);
    const roomCode = localStorage.getItem(CHAMP_ROOM_CODE_KEY);
    if (!roomCode) return null;
    return { token: token ?? '', roomCode };
  }

  public clearSavedSession(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(CHAMP_RECONNECT_TOKEN_KEY);
    localStorage.removeItem(CHAMP_ROOM_CODE_KEY);
  }

  public setActiveView(active: boolean): void {
    if (typeof window === 'undefined') return;
    if (active) {
      localStorage.setItem(CHAMP_ACTIVE_VIEW_KEY, '1');
    } else {
      localStorage.removeItem(CHAMP_ACTIVE_VIEW_KEY);
    }
  }

  public hasActiveView(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(localStorage.getItem(CHAMP_ACTIVE_VIEW_KEY));
  }

  private persistRoomSession(room: Room): void {
    if (typeof window === 'undefined') return;
    if (room.reconnectionToken) {
      localStorage.setItem(CHAMP_RECONNECT_TOKEN_KEY, room.reconnectionToken);
    }
    localStorage.setItem(CHAMP_ROOM_CODE_KEY, room.id);
    this.setActiveView(true);
  }

  private wireRoom(room: Room, handlers: ChampionsRoomHandlers): Room {
    this.room = room;
    this.activeHandlers = handlers;
    this.leavingIntentionally = false;
    this.keepingSessionOnLeave = false;
    this.reconnectAborted = false;
    this.kickedReason = null;
    this.lastPingMs = null;
    this.persistRoomSession(room);
    this.startKeepalive();
    // Measure initial ping right after connecting
    setTimeout(() => {
      if (this.room === room) this.probeActiveConnection();
    }, 350);

    room.onMessage('champions:state', (state: ChampionRoomState) => {
      this.persistRoomSession(room);
      handlers.onState(state);
    });

    room.onMessage('champions:error', (payload: { error?: string }) => {
      handlers.onError(payload?.error || 'Aksi gagal dijalankan.');
    });

    room.onMessage('champions:emote', (emote: ChampionEmoteBroadcast) => {
      handlers.onEmote?.(emote);
    });

    room.onMessage('DUNGEON_TICK', (tick: DungeonTickPayload) => {
      handlers.onDungeonTick?.(tick);
    });

    room.onMessage('DUNGEON_ENCOUNTER_PULL', (pull: DungeonEncounterPull) => {
      handlers.onDungeonEncounterPull?.(pull);
    });

    room.onMessage('ULTIMATE_CINEMATIC', (ev: ChampionUltimateCinematicEvent) => {
      handlers.onUltimateCinematic?.(ev);
    });

    room.onMessage('BOSS_PHASE_CHANGE', (ev: ChampionBossPhaseEvent) => {
      handlers.onBossPhaseChange?.(ev);
    });

    room.onMessage('BATTLE_PING', (ev: ChampionBattlePingEvent) => {
      handlers.onBattlePing?.(ev);
    });

    room.onMessage('champions:pong', (payload?: { t?: number; c?: number }) => {
      if (this.pongTimeout) {
        clearTimeout(this.pongTimeout);
        this.pongTimeout = null;
      }
      const sentAt =
        typeof payload?.c === 'number' && payload.c > 0 ? payload.c : this.pingSentAt;
      if (sentAt > 0) {
        const rtt = Math.max(1, Math.min(9999, Math.round(Date.now() - sentAt)));
        this.lastPingMs = rtt;
        handlers.onPing?.(rtt);
      }
    });

    room.onMessage('champions:kicked', (payload: { reason?: string }) => {
      this.kickedReason =
        payload?.reason || 'Anda dikeluarkan dari room oleh Host.';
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
          this.kickedReason || 'Anda dikeluarkan dari room oleh Host.';
        this.kickedReason = null;
        this.activeHandlers = null;
        this.clearSavedSession();
        if (handlers.onKicked) {
          handlers.onKicked(reason);
        } else {
          handlers.onError(reason);
          handlers.onLeave?.(true);
        }
        return;
      }

      if (code === 4002) {
        this.activeHandlers = null;
        handlers.onError('Sesi Anda dibuka di tab atau perangkat lain.');
        handlers.onLeave?.(true);
        return;
      }

      if (this.leavingIntentionally || code === 4000) {
        const keepSession = this.keepingSessionOnLeave && code !== 4000;
        this.keepingSessionOnLeave = false;
        this.activeHandlers = null;
        if (!keepSession) {
          this.clearSavedSession();
        }
        handlers.onLeave?.(true);
        return;
      }

      if (!this.reconnectAborted && this.getSavedSession()) {
        void this.reconnectWithRetry(handlers);
        return;
      }

      handlers.onLeave?.(false);
    });

    return room;
  }

  async createRoom(
    playerName: string,
    encounterId: string,
    handlers: ChampionsRoomHandlers,
    roomPassword?: string,
    soloSave?: ChampionsSoloSaveSnapshot
  ): Promise<Room> {
    if (this.room) {
      await this.leaveTemporarily();
    }
    const cleanName = playerName.trim() || 'Pemain';
    this.saveName(cleanName);
    const cleanPwd = roomPassword?.trim();
    const room = await this.client.create('champions_raid', {
      playerName: cleanName,
      playerKey: this.getPlayerKey(),
      encounterId,
      roomPassword: cleanPwd || undefined,
      soloSave: soloSave || undefined,
    });
    return this.wireRoom(room, handlers);
  }

  async joinByCode(
    roomCodeOrId: string,
    playerName: string,
    handlers: ChampionsRoomHandlers,
    roomPassword?: string,
    spectate?: boolean
  ): Promise<Room> {
    if (this.room) {
      await this.leaveTemporarily();
    }
    const cleanName = playerName.trim() || 'Pemain';
    this.saveName(cleanName);
    const cleanCode = roomCodeOrId.trim().toUpperCase();
    const cleanPwd = roomPassword?.trim();
    const room = await this.client.joinById(cleanCode, {
      playerName: cleanName,
      playerKey: this.getPlayerKey(),
      roomPassword: cleanPwd || undefined,
      spectate: Boolean(spectate),
    });
    return this.wireRoom(room, handlers);
  }

  async tryReconnect(
    handlers: ChampionsRoomHandlers,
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
        this.wireRoom(room, handlers);
        handlers.onReconnected?.();
        return room;
      } catch (err) {
        if (
          isTerminalReconnectError(err) &&
          getErrorMessage(err).toLowerCase().includes('dikeluarkan')
        ) {
          this.clearSavedSession();
          throw err;
        }
      }
    }

    // 2. Fallback to joinById with persistent playerKey (reclaims seat even mid-expedition)
    try {
      const room = await tryWithTimeout(
        this.client.joinById(roomCode, {
          playerName: this.getSavedName() || 'Pemain',
          playerKey: this.getPlayerKey(),
        })
      );
      this.wireRoom(room, handlers);
      handlers.onReconnected?.();
      return room;
    } catch (err) {
      if (isTerminalReconnectError(err)) {
        this.clearSavedSession();
      }
      throw err;
    }
  }

  async reconnectWithRetry(handlers: ChampionsRoomHandlers): Promise<Room | null> {
    if (this.reconnectLoopActive) return null;
    const saved = this.getSavedSession();
    if (!saved) {
      handlers.onLeave?.(false);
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
        handlers.onReconnecting?.({
          roomCode: saved.roomCode,
          attempt: i + 1,
          maxAttempts,
        });

        await sleep(RETRY_DELAYS_MS[i]);
        if (this.reconnectAborted || this.leavingIntentionally) {
          return null;
        }
        if (this.room) {
          handlers.onReconnected?.();
          return this.room;
        }

        try {
          const room = await this.tryReconnect(handlers, saved.roomCode);
          if (room) return room;
        } catch (err) {
          if (isTerminalReconnectError(err)) {
            this.activeHandlers = null;
            this.clearSavedSession();
            handlers.onError(getErrorMessage(err) || 'Room tidak lagi tersedia.');
            handlers.onLeave?.(true);
            return null;
          }
        }
      }

      // Network exhausted: keep savedSession so user can rejoin from Lobby
      this.activeHandlers = null;
      handlers.onLeave?.(false);
      return null;
    } finally {
      this.reconnectLoopActive = false;
    }
  }

  async tryReconnectNow(): Promise<boolean> {
    if (!this.activeHandlers) return false;
    try {
      const room = await this.tryReconnect(this.activeHandlers);
      return Boolean(room);
    } catch {
      return false;
    }
  }

  abortReconnectAndReturnToMenu(clearSession = false): void {
    this.reconnectAborted = true;
    this.reconnectLoopActive = false;
    this.stopKeepalive();
    const h = this.activeHandlers;
    this.activeHandlers = null;
    if (clearSession) {
      this.clearSavedSession();
    }
    h?.onLeave?.(true);
  }

  send(type: string, payload?: Record<string, unknown>): void {
    if (!this.room) return;
    this.room.send(type, payload);
  }

  async leave(permanent = true): Promise<void> {
    this.leavingIntentionally = true;
    this.keepingSessionOnLeave = false;
    this.reconnectAborted = true;
    this.activeHandlers = null;
    this.stopKeepalive();
    this.clearSavedSession();
    if (this.room) {
      const target = this.room;
      this.room = null;
      if (permanent) {
        try {
          target.send('FORFEIT_LEAVE');
        } catch {
          // ignore
        }
      }
      try {
        await target.leave(true);
      } catch {
        // ignore close errors
      }
    }
  }

  async leaveTemporarily(): Promise<void> {
    this.leavingIntentionally = true;
    this.keepingSessionOnLeave = true;
    this.reconnectAborted = true;
    this.activeHandlers = null;
    this.stopKeepalive();
    if (this.room) {
      const target = this.room;
      this.room = null;
      try {
        await target.leave(true);
      } catch {
        // ignore close errors
      }
    }
  }
}

export const championsClient = new ChampionsClientService();
