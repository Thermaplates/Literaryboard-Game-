import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CHAMPIONS_CONFIG,
  validateChampionsConfig,
  type ChampionsConfig,
} from '@aetherboard/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const CONFIG_FILE = path.join(DATA_DIR, 'champions_config.json');

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeAtomic(config: ChampionsConfig): void {
  ensureDir();
  const tmpPath = `${CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmpPath, CONFIG_FILE);
}

export class ChampionsConfigStore {
  getConfig(): ChampionsConfig {
    ensureDir();
    if (!fs.existsSync(CONFIG_FILE)) {
      const seed: ChampionsConfig = {
        ...structuredClone(DEFAULT_CHAMPIONS_CONFIG),
        updatedAt: Date.now(),
      };
      writeAtomic(seed);
      return seed;
    }

    try {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ChampionsConfig>;
      const merged: ChampionsConfig = {
        ...structuredClone(DEFAULT_CHAMPIONS_CONFIG),
        ...parsed,
        defaultBattleBgUrl:
          typeof parsed.defaultBattleBgUrl === 'string'
            ? parsed.defaultBattleBgUrl
            : '',
        defaultBattleArenaId:
          typeof parsed.defaultBattleArenaId === 'string'
            ? parsed.defaultBattleArenaId
            : '',
        battleArenas: Array.isArray(parsed.battleArenas)
          ? parsed.battleArenas
          : [],
        defaultCategoryArtUrls:
          parsed.defaultCategoryArtUrls && typeof parsed.defaultCategoryArtUrls === 'object'
            ? parsed.defaultCategoryArtUrls
            : {},
        championOverrides:
          parsed.championOverrides && typeof parsed.championOverrides === 'object'
            ? parsed.championOverrides
            : {},
        customCards: Array.isArray(parsed.customCards) ? parsed.customCards : [],
        encounters: Array.isArray(parsed.encounters) ? parsed.encounters : [],
      };
      return merged;
    } catch (err) {
      console.error('Failed to read champions_config.json, falling back to default:', err);
      const fallback: ChampionsConfig = {
        ...structuredClone(DEFAULT_CHAMPIONS_CONFIG),
        updatedAt: Date.now(),
      };
      writeAtomic(fallback);
      return fallback;
    }
  }

  saveConfig(next: ChampionsConfig): ChampionsConfig {
    const check = validateChampionsConfig(next);
    if (!check.valid) {
      throw new Error(check.errors.join(' | '));
    }
    const clean: ChampionsConfig = {
      ...next,
      version: next.version || DEFAULT_CHAMPIONS_CONFIG.version,
      updatedAt: Date.now(),
    };
    writeAtomic(clean);
    return clean;
  }

  resetConfig(): ChampionsConfig {
    const fresh: ChampionsConfig = {
      ...structuredClone(DEFAULT_CHAMPIONS_CONFIG),
      updatedAt: Date.now(),
    };
    writeAtomic(fresh);
    return fresh;
  }
}

export const championsConfigStore = new ChampionsConfigStore();
