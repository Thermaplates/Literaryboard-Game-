import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_UI_SETTINGS,
  sanitizeUiSettings,
  type UiSettings,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const UI_SETTINGS_FILE = path.join(DATA_DIR, 'ui_settings.json');

class UiSettingsStore {
  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UI_SETTINGS_FILE)) {
      fs.writeFileSync(
        UI_SETTINGS_FILE,
        JSON.stringify(DEFAULT_UI_SETTINGS, null, 2),
        'utf-8'
      );
    }
  }

  public getSettings(): UiSettings {
    this.ensureFile();
    try {
      const raw = fs.readFileSync(UI_SETTINGS_FILE, 'utf-8');
      return sanitizeUiSettings(JSON.parse(raw));
    } catch {
      return sanitizeUiSettings(DEFAULT_UI_SETTINGS);
    }
  }

  public saveSettings(raw: unknown): UiSettings {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cleaned = sanitizeUiSettings(raw);
    const tmpFile = `${UI_SETTINGS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleaned, null, 2), 'utf-8');
    fs.renameSync(tmpFile, UI_SETTINGS_FILE);
    return cleaned;
  }

  public resetToDefault(): UiSettings {
    return this.saveSettings(DEFAULT_UI_SETTINGS);
  }
}

export const uiSettingsStore = new UiSettingsStore();
