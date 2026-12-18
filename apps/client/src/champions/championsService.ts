import { Client, type Room } from 'colyseus.js';
import type {
  ChampionEncounter,
  ChampionRoomState,
  ChampionSkillCard,
  PublicChampionRoomListing,
  ResolvedChampion,
} from '@aetherboard/shared';

export interface ChampionsRosterPayload {
  champions: ResolvedChampion[];
  encounters: ChampionEncounter[];
  customCards: ChampionSkillCard[];
  defaultBattleBgUrl: string;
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
  onLeave?: () => void;
}

class ChampionsClientService {
  private room: Room | null = null;

  private wireRoom(room: Room, handlers: ChampionsRoomHandlers): Room {
    this.room = room;
    room.onMessage('champions:state', (state: ChampionRoomState) => {
      handlers.onState(state);
    });
    room.onMessage('champions:error', (payload: { error?: string }) => {
      handlers.onError(payload?.error || 'Aksi gagal dijalankan.');
    });
    room.onLeave(() => {
      if (this.room === room) {
        this.room = null;
      }
      handlers.onLeave?.();
    });
    return room;
  }

  async createRoom(
    playerName: string,
    encounterId: string,
    handlers: ChampionsRoomHandlers
  ): Promise<Room> {
    await this.leave();
    const endpoint =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const client = new Client(endpoint);
    const room = await client.create('champions_raid', {
      playerName: playerName.trim() || 'Pemain',
      encounterId,
    });
    return this.wireRoom(room, handlers);
  }

  async joinByCode(
    roomCodeOrId: string,
    playerName: string,
    handlers: ChampionsRoomHandlers
  ): Promise<Room> {
    await this.leave();
    const endpoint =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const client = new Client(endpoint);
    const cleanCode = roomCodeOrId.trim().toUpperCase();
    const room = await client.joinById(cleanCode, {
      playerName: playerName.trim() || 'Pemain',
    });
    return this.wireRoom(room, handlers);
  }

  send(type: string, payload?: Record<string, unknown>): void {
    if (!this.room) return;
    this.room.send(type, payload);
  }

  async leave(): Promise<void> {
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
