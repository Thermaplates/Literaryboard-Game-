import { Client, type Room } from 'colyseus.js';
import type {
  AstraCampaignMode,
  AstraCampaignSummary,
  AstraClientCampaignState,
  AstraContentCatalog,
  AstraMapPing,
  AstraRuleset,
} from '@aetherboard/shared';

const ASTRA_PLAYER_ID_KEY = 'astra_player_id';
const ASTRA_PLAYER_NAME_KEY = 'aether_player_name';

export function getAstraPlayerIdentity(fallbackName?: string): {
  playerId: string;
  playerName: string;
} {
  if (typeof window === 'undefined') {
    return { playerId: 'astra_local', playerName: fallbackName || 'Petualang' };
  }
  let playerId = window.localStorage.getItem(ASTRA_PLAYER_ID_KEY) || '';
  if (!playerId) {
    playerId = `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(ASTRA_PLAYER_ID_KEY, playerId);
  }
  const storedName = window.localStorage.getItem(ASTRA_PLAYER_NAME_KEY) || '';
  const playerName = (fallbackName || storedName || 'Petualang').trim();
  if (playerName) {
    window.localStorage.setItem(ASTRA_PLAYER_NAME_KEY, playerName);
  }
  return { playerId, playerName };
}

export async function listAstraCampaigns(playerId: string): Promise<AstraCampaignSummary[]> {
  const res = await fetch(`/api/astra/campaigns?playerId=${encodeURIComponent(playerId)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memuat daftar campaign.');
  return data.campaigns ?? [];
}

export async function createAstraCampaign(input: {
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  mode: AstraCampaignMode;
  rulesetPresetId: string;
  useViliaMap: boolean;
}): Promise<AstraClientCampaignState> {
  const res = await fetch('/api/astra/campaigns', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal membuat campaign.');
  return data.campaign;
}

export async function joinAstraCampaign(input: {
  inviteCode: string;
  playerId: string;
  playerName: string;
  asSpectator?: boolean;
}): Promise<AstraClientCampaignState> {
  const res = await fetch('/api/astra/campaigns/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Kode undangan tidak valid.');
  return data.campaign;
}

export async function deleteAstraCampaign(campaignId: string, playerId: string): Promise<void> {
  const res = await fetch(
    `/api/astra/campaigns/${encodeURIComponent(campaignId)}?playerId=${encodeURIComponent(playerId)}`,
    { method: 'DELETE' }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal menghapus campaign.');
}

export async function validateAstraRuleset(
  ruleset: AstraRuleset
): Promise<{ valid: boolean; errors: string[] }> {
  const res = await fetch('/api/astra/rulesets/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ruleset),
  });
  return res.json();
}

export async function uploadAstraMap(
  campaignId: string,
  playerId: string,
  file: File
): Promise<string> {
  const fd = new FormData();
  fd.append('map', file);
  const res = await fetch(
    `/api/astra/campaigns/${encodeURIComponent(campaignId)}/map-upload?playerId=${encodeURIComponent(playerId)}`,
    { method: 'POST', body: fd }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengunggah gambar peta.');
  return data.url;
}

export async function fetchAstraCatalog(): Promise<AstraContentCatalog> {
  const res = await fetch('/api/astra/catalog');
  const data = await res.json();
  if (!res.ok || !data.catalog) {
    throw new Error(data.error || 'Gagal memuat katalog ASTRA.');
  }
  return data.catalog as AstraContentCatalog;
}

export async function uploadAstraArt(
  campaignId: string,
  playerId: string,
  file: File
): Promise<string> {
  const fd = new FormData();
  fd.append('art', file);
  const res = await fetch(
    `/api/astra/campaigns/${encodeURIComponent(campaignId)}/art-upload?playerId=${encodeURIComponent(playerId)}`,
    { method: 'POST', body: fd }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengunggah gambar karakter.');
  return data.url;
}

export async function connectAstraRoom(
  campaignId: string,
  playerId: string,
  playerName: string,
  handlers: {
    onState: (state: AstraClientCampaignState) => void;
    onError: (message: string) => void;
    onPing?: (ping: AstraMapPing) => void;
    onLeave?: () => void;
  }
): Promise<Room> {
  const endpoint =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const client = new Client(endpoint);
  const room = await client.joinOrCreate('astra_campaign', {
    campaignId,
    playerId,
    playerName,
  });

  room.onMessage('astra:state', (state: AstraClientCampaignState) => {
    handlers.onState(state);
  });
  room.onMessage('astra:error', (payload: { error?: string }) => {
    handlers.onError(payload?.error || 'Terjadi kesalahan aksi ASTRA.');
  });
  room.onMessage('astra:ping', (ping: AstraMapPing) => {
    handlers.onPing?.(ping);
  });
  room.onLeave(() => {
    handlers.onLeave?.();
  });

  return room;
}
