import fs from 'node:fs';
import path from 'node:path';
import type {
  GameMode,
  HighestScoreRecord,
  ServerTelemetry,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const TELEMETRY_FILE = path.join(DATA_DIR, 'telemetry.json');

export function createDefaultTelemetry(): ServerTelemetry {
  return {
    totalMatches: 0,
    totalRounds: 0,
    avgRoundDurationSec: 0,
    avgMatchDurationSec: 0,
    factions: {},
    bannedCards: {},
    playedCards: {},
    modes: {
      duel: 0,
      conquest: 0,
      allOfOne: 0,
    },
    highestRoundScore: null,
    lastUpdated: Date.now(),
  };
}

export const DEFAULT_TELEMETRY: ServerTelemetry = createDefaultTelemetry();

class TelemetryStore {
  private telemetry: ServerTelemetry | null = null;
  private saveTimeout: NodeJS.Timeout | null = null;
  private totalRoundDurationSecSum = 0;
  private totalMatchDurationSecSum = 0;

  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(TELEMETRY_FILE)) {
      fs.writeFileSync(
        TELEMETRY_FILE,
        JSON.stringify(createDefaultTelemetry(), null, 2),
        'utf-8'
      );
    }
  }

  private load(): ServerTelemetry {
    if (this.telemetry) return this.telemetry;
    this.ensureFile();
    try {
      const defaults = createDefaultTelemetry();
      const raw = fs.readFileSync(TELEMETRY_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      const loaded: ServerTelemetry = {
        ...defaults,
        ...parsed,
        factions: parsed.factions ? { ...parsed.factions } : {},
        bannedCards: parsed.bannedCards ? { ...parsed.bannedCards } : {},
        playedCards: parsed.playedCards ? { ...parsed.playedCards } : {},
        modes: { ...defaults.modes, ...(parsed.modes ?? {}) },
      };
      this.telemetry = loaded;
      this.totalRoundDurationSecSum =
        (loaded.avgRoundDurationSec || 0) * (loaded.totalRounds || 0);
      this.totalMatchDurationSecSum =
        (loaded.avgMatchDurationSec || 0) * (loaded.totalMatches || 0);
    } catch {
      this.telemetry = createDefaultTelemetry();
    }
    return this.telemetry;
  }

  private scheduleSave(): void {
    if (this.saveTimeout) return;
    this.saveTimeout = setTimeout(() => {
      this.saveTimeout = null;
      this.flushSync();
    }, 1500);
  }

  public flushSync(): void {
    if (!this.telemetry) return;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(
        TELEMETRY_FILE,
        JSON.stringify(this.telemetry, null, 2),
        'utf-8'
      );
    } catch (err) {
      console.error('[TelemetryStore] Failed to write telemetry:', err);
    }
  }

  public getTelemetry(): ServerTelemetry {
    return this.load();
  }

  public recordMatchStart(
    mode: GameMode | undefined,
    isAllOfOne: boolean,
    activeFactionIds: string[],
    bannedCardIds?: ReadonlyArray<string>
  ): void {
    const t = this.load();
    t.totalMatches += 1;
    t.lastUpdated = Date.now();

    if (isAllOfOne) {
      t.modes.allOfOne = (t.modes.allOfOne || 0) + 1;
    } else if (mode === 'conquest') {
      t.modes.conquest = (t.modes.conquest || 0) + 1;
    } else {
      t.modes.duel = (t.modes.duel || 0) + 1;
    }

    for (const fId of activeFactionIds) {
      if (!t.factions[fId]) {
        t.factions[fId] = { matches: 0, wins: 0, losses: 0, draws: 0, winRate: 0 };
      }
      t.factions[fId].matches += 1;
    }

    if (bannedCardIds && bannedCardIds.length > 0) {
      for (const cardId of bannedCardIds) {
        t.bannedCards[cardId] = (t.bannedCards[cardId] || 0) + 1;
      }
    }

    this.scheduleSave();
  }

  public recordCardPlay(cardId: string): void {
    if (!cardId) return;
    const t = this.load();
    t.playedCards[cardId] = (t.playedCards[cardId] || 0) + 1;
    t.lastUpdated = Date.now();
    this.scheduleSave();
  }

  public recordRoundEnd(
    roundDurationMs: number,
    roundScores?: Array<{ seatId: string; factionId: string; score: number; round: number }>
  ): void {
    const t = this.load();
    t.totalRounds += 1;
    const durSec = Math.max(1, Math.round(roundDurationMs / 1000));
    this.totalRoundDurationSecSum += durSec;
    t.avgRoundDurationSec = Math.round(this.totalRoundDurationSecSum / t.totalRounds);
    t.lastUpdated = Date.now();

    if (roundScores && roundScores.length > 0) {
      for (const rs of roundScores) {
        if (
          !t.highestRoundScore ||
          rs.score > t.highestRoundScore.score
        ) {
          t.highestRoundScore = {
            score: rs.score,
            seatId: rs.seatId,
            factionId: rs.factionId,
            round: rs.round,
            timestamp: Date.now(),
          };
        }
      }
    }

    this.scheduleSave();
  }

  public recordMatchEnd(
    winnerSeatId: string | 'draw' | null,
    playerFactionMap: Record<string, string>,
    matchDurationMs: number
  ): void {
    const t = this.load();
    const durSec = Math.max(1, Math.round(matchDurationMs / 1000));
    this.totalMatchDurationSecSum += durSec;
    t.avgMatchDurationSec = Math.round(this.totalMatchDurationSecSum / Math.max(1, t.totalMatches));
    t.lastUpdated = Date.now();

    const isDraw = !winnerSeatId || winnerSeatId === 'draw';

    for (const [sId, fId] of Object.entries(playerFactionMap)) {
      if (!t.factions[fId]) {
        t.factions[fId] = { matches: 1, wins: 0, losses: 0, draws: 0, winRate: 0 };
      }
      const fStat = t.factions[fId];
      if (isDraw) {
        fStat.draws += 1;
      } else if (sId === winnerSeatId) {
        fStat.wins += 1;
      } else {
        fStat.losses += 1;
      }
      fStat.winRate =
        fStat.matches > 0
          ? Math.round((fStat.wins / fStat.matches) * 1000) / 10
          : 0;
    }

    this.flushSync();
  }

  public resetTelemetry(): ServerTelemetry {
    this.telemetry = createDefaultTelemetry();
    this.totalRoundDurationSecSum = 0;
    this.totalMatchDurationSecSum = 0;
    this.flushSync();
    return this.telemetry;
  }
}

export const telemetryStore = new TelemetryStore();
