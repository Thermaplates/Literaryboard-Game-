import express from 'express';
import colyseusPkg from 'colyseus';
import {
  buildChampionsRoster,
  buildEncountersFromFactions,
  validateChampionsConfig,
  type ChampionsConfig,
  type PublicChampionRoomListing,
} from '@aetherboard/shared';
import { factionStore } from '../data/FactionStore.js';
import { localhostGuard, pinGuard } from '../middleware/adminAuth.js';
import { championsConfigStore } from './ChampionsConfigStore.js';

const { matchMaker } = colyseusPkg;

export const championsRouter = express.Router();

championsRouter.get('/api/champions/roster', (_req, res) => {
  const factions = factionStore.getFactions();
  const config = championsConfigStore.getConfig();
  const champions = buildChampionsRoster(factions, config).filter((c) => c.enabled);
  const encounters = buildEncountersFromFactions(factions, config);
  res.json({
    champions,
    encounters,
    customCards: config.customCards,
    defaultBattleBgUrl: config.defaultBattleBgUrl ?? '',
    pixelSprites: config.pixelSprites ?? [],
    dungeonPoiSprites: config.dungeonPoiSprites ?? {},
    customEquipment: config.customEquipment ?? [],
  });
});

championsRouter.get('/api/champions/rooms', async (_req, res) => {
  try {
    const listings = await matchMaker.query({ name: 'champions_raid' });
    const rooms: PublicChampionRoomListing[] = listings.flatMap((listing) => {
      const meta = (listing.metadata ?? {}) as Record<string, unknown>;
      const rawPhase =
        typeof meta.phase === 'string' ? meta.phase : 'lobby';
      const isLobby = rawPhase === 'lobby';
      const maxClients = Number(meta.maxClients ?? listing.maxClients ?? 6);
      const playerCount = Number(meta.playerCount ?? listing.clients ?? 0);
      if (isLobby && playerCount >= maxClients) {
        return [];
      }
      if (rawPhase === 'victory' || rawPhase === 'defeat') {
        return [];
      }
      return [
        {
          roomId: listing.roomId,
          roomCode: typeof meta.roomCode === 'string' ? meta.roomCode : listing.roomId,
          hostName: typeof meta.hostName === 'string' ? meta.hostName : 'Pemain',
          encounterName:
            typeof meta.encounterName === 'string'
              ? meta.encounterName
              : 'Ekspedisi Vilia',
          playerCount,
          maxClients,
          phase: isLobby ? ('lobby' as const) : ('battle' as const),
          hasPassword: meta.hasPassword === true,
          allowSpectate: !isLobby,
          ascensionLevel: Number(meta.ascensionLevel ?? 0) || 0,
        },
      ];
    });
    res.json({ rooms });
  } catch (err) {
    console.error('Failed to query champions_raid rooms:', err);
    res.status(503).json({ error: 'Daftar room Champions sedang tidak tersedia.' });
  }
});

championsRouter.get(
  '/api/admin/champions/config',
  localhostGuard,
  pinGuard,
  (_req, res) => {
    res.json({ config: championsConfigStore.getConfig() });
  }
);

championsRouter.put(
  '/api/admin/champions/config',
  localhostGuard,
  pinGuard,
  (req, res) => {
    const candidate = req.body as ChampionsConfig;
    const validation = validateChampionsConfig(candidate);
    if (!validation.valid) {
      res.status(400).json({ error: validation.errors.join(' | ') });
      return;
    }
    try {
      const saved = championsConfigStore.saveConfig(candidate);
      res.json({ config: saved });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi Champions.',
      });
    }
  }
);

championsRouter.post(
  '/api/admin/champions/config/reset',
  localhostGuard,
  pinGuard,
  (_req, res) => {
    const config = championsConfigStore.resetConfig();
    res.json({ config });
  }
);
