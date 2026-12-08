import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BalanceHistoryEntry,
  FactionBalanceStatus,
} from '@aetherboard/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
export const BALANCE_HISTORY_FILE = path.join(DATA_DIR, 'balance_history.json');

function isBalanceHistoryEntry(value: unknown): value is BalanceHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.timestamp === 'number' &&
    typeof entry.factionId === 'string' &&
    typeof entry.factionName === 'string' &&
    (entry.entityType === 'faction' || entry.entityType === 'card') &&
    typeof entry.entityId === 'string' &&
    typeof entry.entityName === 'string' &&
    (entry.status === 'buff' || entry.status === 'nerf' || entry.status === 'adjust') &&
    typeof entry.summary === 'string' &&
    Array.isArray(entry.details) &&
    entry.details.every((detail) => typeof detail === 'string')
  );
}

export class BalanceHistoryStore {
  constructor(private readonly historyFile = BALANCE_HISTORY_FILE) {}

  public getEntries(): BalanceHistoryEntry[] {
    if (!fs.existsSync(this.historyFile)) return [];
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.historyFile, 'utf-8'));
      if (!Array.isArray(parsed) || !parsed.every(isBalanceHistoryEntry)) {
        console.error('[BalanceHistoryStore] Invalid balance_history.json format.');
        return [];
      }
      return parsed;
    } catch (err) {
      console.error('[BalanceHistoryStore] Failed to read balance_history.json:', err);
      return [];
    }
  }

  public recordChanges(entries: BalanceHistoryEntry[]): void {
    if (entries.length === 0) return;
    const next = [...this.getEntries(), ...entries];
    fs.mkdirSync(path.dirname(this.historyFile), { recursive: true });
    const tempFile = `${this.historyFile}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(next, null, 2), 'utf-8');
    fs.renameSync(tempFile, this.historyFile);
  }

  public getFactionStatuses(): Record<string, FactionBalanceStatus> {
    const statuses: Record<string, FactionBalanceStatus> = {};
    for (const entry of this.getEntries()) {
      if (entry.entityType !== 'faction') continue;
      statuses[entry.factionId] = {
        factionId: entry.factionId,
        status: entry.status,
        summary: entry.summary,
        timestamp: entry.timestamp,
      };
    }
    return statuses;
  }

  public getFactionBuffs(factionId: string): BalanceHistoryEntry[] {
    return this.getEntries()
      .filter((entry) => entry.factionId === factionId && entry.status === 'buff')
      .reverse();
  }
}

export const balanceHistoryStore = new BalanceHistoryStore();
