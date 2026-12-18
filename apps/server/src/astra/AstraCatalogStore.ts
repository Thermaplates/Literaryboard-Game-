import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ASTRA_CATALOG,
  validateAstraCatalog,
  type AstraContentCatalog,
} from '@aetherboard/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const CATALOG_FILE = path.join(DATA_DIR, 'astra_catalog.json');

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeAtomic(catalog: AstraContentCatalog): void {
  ensureDir();
  const tmpPath = `${CATALOG_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(catalog, null, 2), 'utf8');
  fs.renameSync(tmpPath, CATALOG_FILE);
}

export class AstraCatalogStore {
  getCatalog(): AstraContentCatalog {
    ensureDir();
    if (!fs.existsSync(CATALOG_FILE)) {
      const seed: AstraContentCatalog = {
        ...structuredClone(DEFAULT_ASTRA_CATALOG),
        updatedAt: Date.now(),
      };
      writeAtomic(seed);
      return seed;
    }
    try {
      const raw = fs.readFileSync(CATALOG_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AstraContentCatalog>;
      const merged: AstraContentCatalog = {
        ...structuredClone(DEFAULT_ASTRA_CATALOG),
        ...parsed,
        defaultWorld: {
          ...DEFAULT_ASTRA_CATALOG.defaultWorld,
          ...(parsed.defaultWorld ?? {}),
        },
        rulesets:
          Array.isArray(parsed.rulesets) && parsed.rulesets.length > 0
            ? parsed.rulesets
            : structuredClone(DEFAULT_ASTRA_CATALOG.rulesets),
        races:
          Array.isArray(parsed.races) && parsed.races.length > 0
            ? parsed.races
            : structuredClone(DEFAULT_ASTRA_CATALOG.races),
        classes:
          Array.isArray(parsed.classes) && parsed.classes.length > 0
            ? parsed.classes
            : structuredClone(DEFAULT_ASTRA_CATALOG.classes),
        origins:
          Array.isArray(parsed.origins) && parsed.origins.length > 0
            ? parsed.origins
            : structuredClone(DEFAULT_ASTRA_CATALOG.origins),
        skills:
          Array.isArray(parsed.skills) && parsed.skills.length > 0
            ? parsed.skills
            : structuredClone(DEFAULT_ASTRA_CATALOG.skills),
        items: Array.isArray(parsed.items)
          ? parsed.items
          : structuredClone(DEFAULT_ASTRA_CATALOG.items),
        spells: Array.isArray(parsed.spells)
          ? parsed.spells
          : structuredClone(DEFAULT_ASTRA_CATALOG.spells),
        battleCards:
          Array.isArray(parsed.battleCards) && parsed.battleCards.length > 0
            ? parsed.battleCards
            : structuredClone(DEFAULT_ASTRA_CATALOG.battleCards),
        defaultBattleBgUrl:
          typeof parsed.defaultBattleBgUrl === 'string'
            ? parsed.defaultBattleBgUrl
            : DEFAULT_ASTRA_CATALOG.defaultBattleBgUrl,
        creatures: Array.isArray(parsed.creatures)
          ? parsed.creatures
          : structuredClone(DEFAULT_ASTRA_CATALOG.creatures),
        statusEffects:
          Array.isArray(parsed.statusEffects) && parsed.statusEffects.length > 0
            ? parsed.statusEffects
            : structuredClone(DEFAULT_ASTRA_CATALOG.statusEffects),
      };
      return merged;
    } catch (err) {
      console.error('[AstraCatalogStore] Failed to read astra_catalog.json:', err);
      return structuredClone(DEFAULT_ASTRA_CATALOG);
    }
  }

  saveCatalog(
    candidate: AstraContentCatalog
  ): { ok: true; catalog: AstraContentCatalog } | { ok: false; errors: string[] } {
    const check = validateAstraCatalog(candidate);
    if (!check.valid) {
      return { ok: false, errors: check.errors };
    }
    const next: AstraContentCatalog = {
      ...candidate,
      updatedAt: Date.now(),
    };
    writeAtomic(next);
    return { ok: true, catalog: next };
  }

  resetCatalog(): AstraContentCatalog {
    const seed: AstraContentCatalog = {
      ...structuredClone(DEFAULT_ASTRA_CATALOG),
      updatedAt: Date.now(),
    };
    writeAtomic(seed);
    return seed;
  }
}

export const astraCatalogStore = new AstraCatalogStore();
