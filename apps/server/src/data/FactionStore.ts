import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareFactionBalance,
  cloneFaction,
  LEADER_EFFECT_META,
  LEGION_OF_KNIGHTS_FACTION,
  MIN_DECK_SIZE,
  ORCHESTRATOR_FACTION,
  RONDINA_FACTION,
  STARTER_FACTIONS,
  type FactionDefinition,
} from '@aetherboard/shared';
import { balanceHistoryStore } from './BalanceHistoryStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '../../data');
export const FACTIONS_FILE = path.join(DATA_DIR, 'factions.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const ART_UPLOADS_DIR = path.join(UPLOADS_DIR, 'art');
export const BORDERS_UPLOADS_DIR = path.join(UPLOADS_DIR, 'borders');
export const BACKS_UPLOADS_DIR = path.join(UPLOADS_DIR, 'backs');
export const AUDIO_UPLOADS_DIR = path.join(UPLOADS_DIR, 'audio');
export const MAPS_UPLOADS_DIR = path.join(UPLOADS_DIR, 'maps');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(ART_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(BORDERS_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(BACKS_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(AUDIO_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(MAPS_UPLOADS_DIR, { recursive: true });
}

function validateFaction(f: unknown): f is FactionDefinition {
  if (!f || typeof f !== 'object') return false;
  const obj = f as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    !obj.id.trim() ||
    typeof obj.authorName !== 'string' ||
    !obj.authorName.trim() ||
    typeof obj.universeTitle !== 'string' ||
    !obj.leader ||
    typeof obj.leader !== 'object' ||
    !Array.isArray(obj.cards)
  ) {
    return false;
  }
  const leader = obj.leader as Record<string, unknown>;
  if (
    typeof leader.id !== 'string' ||
    typeof leader.name !== 'string' ||
    typeof leader.skillName !== 'string' ||
    (leader.scope !== 'match' && leader.scope !== 'round') ||
    typeof leader.effect !== 'string' ||
    !(leader.effect in LEADER_EFFECT_META) ||
    typeof leader.effectValue !== 'number' ||
    !Number.isFinite(leader.effectValue)
  ) {
    return false;
  }
  const optionalFiniteNumbers = [
    'effectValue',
    'orderValue',
    'deathwishValue',
    'armor',
    'tempPower',
    'maxUsesPerMatch',
  ] as const;
  for (const card of obj.cards as unknown[]) {
    if (!card || typeof card !== 'object') return false;
    const c = card as Record<string, unknown>;
    if (
      typeof c.id !== 'string' ||
      !c.id.trim() ||
      typeof c.name !== 'string' ||
      typeof c.type !== 'string' ||
      typeof c.power !== 'number' ||
      !Number.isFinite(c.power)
    ) {
      return false;
    }
    for (const numKey of optionalFiniteNumbers) {
      if (
        c[numKey] !== undefined &&
        (typeof c[numKey] !== 'number' || !Number.isFinite(c[numKey] as number))
      ) {
        return false;
      }
    }
    if (c.extraSkills !== undefined) {
      if (!Array.isArray(c.extraSkills)) return false;
      for (const sk of c.extraSkills as unknown[]) {
        if (!sk || typeof sk !== 'object') return false;
        const s = sk as Record<string, unknown>;
        if (
          typeof s.effect !== 'string' ||
          typeof s.effectValue !== 'number' ||
          !Number.isFinite(s.effectValue)
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

function isUntouched16CardSeed(list: FactionDefinition[]): boolean {
  if (list.length !== 2) return false;
  if (
    list[0]?.id !== 'faction_lovecraft' ||
    list[1]?.id !== 'faction_kosemen'
  ) {
    return false;
  }
  const has16Each = list[0].cards.length === 16 && list[1].cards.length === 16;
  const hasAnyUpload = list.some(
    (f) =>
      Boolean(f.defaultBorderImageUrl) ||
      Boolean(f.leader.artImageUrl) ||
      f.cards.some((c) => Boolean(c.artImageUrl) || Boolean(c.borderImageUrl))
  );
  return has16Each && !hasAnyUpload;
}

class FactionStore {
  private recordBalanceChanges(
    before: FactionDefinition[],
    after: FactionDefinition[]
  ): void {
    const beforeById = new Map(before.map((faction) => [faction.id, faction]));
    const afterById = new Map(after.map((faction) => [faction.id, faction]));
    const ids = new Set([...beforeById.keys(), ...afterById.keys()]);
    const entries = [...ids].flatMap((id) =>
      compareFactionBalance(
        beforeById.get(id) ?? null,
        afterById.get(id) ?? null
      )
    );
    balanceHistoryStore.recordChanges(entries);
  }

  private ensureSeeded(): void {
    ensureDirs();
    if (!fs.existsSync(FACTIONS_FILE)) {
      fs.writeFileSync(
        FACTIONS_FILE,
        JSON.stringify(STARTER_FACTIONS, null, 2),
        'utf-8'
      );
    }
  }

  public getFactions(): FactionDefinition[] {
    this.ensureSeeded();
    try {
      const raw = fs.readFileSync(FACTIONS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every(validateFaction)) {
        if (isUntouched16CardSeed(parsed)) {
          const seeded = [
            ...STARTER_FACTIONS,
            ORCHESTRATOR_FACTION,
            RONDINA_FACTION,
            LEGION_OF_KNIGHTS_FACTION,
          ];
          this.saveAll(seeded);
          return seeded.map(cloneFaction);
        }
        const list = parsed.map(cloneFaction);
        const orchIdx = list.findIndex((f) => f.id === ORCHESTRATOR_FACTION.id);
        if (orchIdx === -1) {
          list.push(cloneFaction(ORCHESTRATOR_FACTION));
          this.saveAll(list);
        } else {
          const existingOrch = list[orchIdx];
          const luna = existingOrch.cards.find((c) => c.id === 'orch_luna');
          if (luna && (luna.power < 400 || !luna.resilient)) {
            const refreshed = cloneFaction(ORCHESTRATOR_FACTION);
            // Preserve any custom uploaded artwork/audio from existing Orchestrator faction
            if (existingOrch.defaultBorderImageUrl) {
              refreshed.defaultBorderImageUrl = existingOrch.defaultBorderImageUrl;
            }
            if (existingOrch.cardBackImageUrl) {
              refreshed.cardBackImageUrl = existingOrch.cardBackImageUrl;
            }
            if (existingOrch.bannerImageUrl) {
              refreshed.bannerImageUrl = existingOrch.bannerImageUrl;
            }
            if (existingOrch.emblemImageUrl) {
              refreshed.emblemImageUrl = existingOrch.emblemImageUrl;
            }
            if (existingOrch.bgmUrl) {
              refreshed.bgmUrl = existingOrch.bgmUrl;
            }
            if (existingOrch.leader.artImageUrl) {
              refreshed.leader.artImageUrl = existingOrch.leader.artImageUrl;
            }
            for (const c of refreshed.cards) {
              const old = existingOrch.cards.find((x) => x.id === c.id);
              if (!old) continue;
              if (old.artImageUrl) c.artImageUrl = old.artImageUrl;
              if (old.borderImageUrl) c.borderImageUrl = old.borderImageUrl;
              if (old.playSfxUrl) c.playSfxUrl = old.playSfxUrl;
              if (old.orderSfxUrl) c.orderSfxUrl = old.orderSfxUrl;
              if (old.deathwishSfxUrl) c.deathwishSfxUrl = old.deathwishSfxUrl;
            }
            list[orchIdx] = refreshed;
            this.saveAll(list);
          } else {
            const cleanerStarter = ORCHESTRATOR_FACTION.cards.find(
              (c) => c.id === 'orch_pwr_cleaner'
            );
            if (
              cleanerStarter &&
              !existingOrch.cards.some((c) => c.id === 'orch_pwr_cleaner')
            ) {
              existingOrch.cards.push(structuredClone(cleanerStarter));
              this.saveAll(list);
            }
          }
        }
        let mutated = false;
        if (!list.some((f) => f.id === RONDINA_FACTION.id)) {
          list.push(cloneFaction(RONDINA_FACTION));
          mutated = true;
        }
        if (!list.some((f) => f.id === LEGION_OF_KNIGHTS_FACTION.id)) {
          list.push(cloneFaction(LEGION_OF_KNIGHTS_FACTION));
          mutated = true;
        }
        // Buff Mordred (Geoffrey of Monmouth) to Piercing Row Scorch (ignores power & pierces Shield)
        for (const fac of list) {
          const mordred = fac.cards.find(
            (c) =>
              c.id === 'card_1795807093510' ||
              c.name.trim().toLowerCase() === 'mordred'
          );
          if (mordred && mordred.effect !== 'piercing_row_scorch') {
            mordred.effect = 'piercing_row_scorch';
            mordred.effectValue = 1;
            mordred.description =
              '50 Armor. Deploy (Scorch Penembus): Hanguskan seluruh unit terbuka di 1 baris musuh tanpa pandang poin & menembus Shield! Wasiat: -90 poin ke unit terkuat lawan saat tumbang.';
            mutated = true;
          }
        }
        if (mutated) {
          this.saveAll(list);
        }
        return list;
      }
      console.error('[FactionStore] Invalid factions.json schema detected.');
    } catch (err) {
      console.error('[FactionStore] Failed to parse factions.json:', err);
      try {
        if (fs.existsSync(FACTIONS_FILE)) {
          const backupPath = `${FACTIONS_FILE}.corrupt.${Date.now()}.bak`;
          fs.copyFileSync(FACTIONS_FILE, backupPath);
        }
      } catch {
        // ignore backup error
      }
    }
    return STARTER_FACTIONS.map(cloneFaction);
  }

  public getFactionById(id: string): FactionDefinition | null {
    const all = this.getFactions();
    return all.find((f) => f.id === id) ?? null;
  }

  public saveAll(factions: FactionDefinition[]): void {
    ensureDirs();
    const tmpFile = `${FACTIONS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(
      tmpFile,
      JSON.stringify(factions.map(cloneFaction), null, 2),
      'utf-8'
    );
    fs.renameSync(tmpFile, FACTIONS_FILE);
  }

  public resetToStarterSeed(): FactionDefinition[] {
    const previous = this.getFactions();
    this.saveAll(STARTER_FACTIONS);
    this.recordBalanceChanges(previous, STARTER_FACTIONS);
    return STARTER_FACTIONS.map(cloneFaction);
  }

  public upsertFaction(faction: FactionDefinition): {
    ok: boolean;
    error?: string;
    factions?: FactionDefinition[];
  } {
    if (!validateFaction(faction)) {
      return { ok: false, error: 'Struktur data faksi atau pemimpin tidak valid.' };
    }
    const list = this.getFactions();
    const idx = list.findIndex((f) => f.id === faction.id);
    const cleaned = cloneFaction(faction);
    const next = [...list];
    if (idx === -1) {
      next.push(cleaned);
    } else {
      next[idx] = cleaned;
    }
    this.saveAll(next);
    this.recordBalanceChanges(list, next);
    return { ok: true, factions: next };
  }

  public deleteFaction(id: string): {
    ok: boolean;
    error?: string;
    factions?: FactionDefinition[];
  } {
    const list = this.getFactions();
    if (list.length <= 1) {
      return { ok: false, error: 'Minimal harus tersisa 1 faksi di sistem.' };
    }
    const next = list.filter((f) => f.id !== id);
    if (next.length === list.length) {
      return { ok: false, error: 'Faksi tidak ditemukan.' };
    }
    this.saveAll(next);
    this.recordBalanceChanges(list, next);
    return { ok: true, factions: next };
  }

  public importFactions(payload: unknown): {
    ok: boolean;
    error?: string;
    factions?: FactionDefinition[];
  } {
    if (!Array.isArray(payload) || payload.length === 0 || !payload.every(validateFaction)) {
      return {
        ok: false,
        error: 'Format JSON tidak valid. Harus berupa array FactionDefinition.',
      };
    }
    const validPlayable = payload.some((f) => f.cards.length >= MIN_DECK_SIZE);
    if (!validPlayable) {
      return {
        ok: false,
        error: `Minimal 1 faksi harus memiliki ${MIN_DECK_SIZE} kartu.`,
      };
    }
    const previous = this.getFactions();
    this.saveAll(payload);
    this.recordBalanceChanges(previous, payload);
    return { ok: true, factions: payload.map(cloneFaction) };
  }
}

export const factionStore = new FactionStore();
