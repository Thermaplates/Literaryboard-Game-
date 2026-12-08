import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CONQUEST_SETTINGS,
  sanitizeConquestSettings,
  type ConquestSettings,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const CONQUEST_SETTINGS_FILE = path.join(DATA_DIR, 'conquest_settings.json');

class ConquestSettingsStore {
  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(CONQUEST_SETTINGS_FILE)) {
      fs.writeFileSync(
        CONQUEST_SETTINGS_FILE,
        JSON.stringify(DEFAULT_CONQUEST_SETTINGS, null, 2),
        'utf-8'
      );
    }
  }

  public getSettings(): ConquestSettings {
    this.ensureFile();
    try {
      const raw = fs.readFileSync(CONQUEST_SETTINGS_FILE, 'utf-8');
      return sanitizeConquestSettings(JSON.parse(raw));
    } catch {
      return sanitizeConquestSettings(DEFAULT_CONQUEST_SETTINGS);
    }
  }

  public saveSettings(raw: unknown): ConquestSettings {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cleaned = sanitizeConquestSettings(raw);
    const tmpFile = `${CONQUEST_SETTINGS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleaned, null, 2), 'utf-8');
    fs.renameSync(tmpFile, CONQUEST_SETTINGS_FILE);
    return cleaned;
  }

  public resetToDefault(): ConquestSettings {
    return this.saveSettings(DEFAULT_CONQUEST_SETTINGS);
  }
}

export const conquestSettingsStore = new ConquestSettingsStore();
