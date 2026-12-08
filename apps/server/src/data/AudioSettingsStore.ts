import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_AUDIO_SETTINGS,
  sanitizeAudioSettings,
  type AudioSettings,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const AUDIO_SETTINGS_FILE = path.join(DATA_DIR, 'audio_settings.json');

class AudioSettingsStore {
  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(AUDIO_SETTINGS_FILE)) {
      fs.writeFileSync(
        AUDIO_SETTINGS_FILE,
        JSON.stringify(DEFAULT_AUDIO_SETTINGS, null, 2),
        'utf-8'
      );
    }
  }

  public getSettings(): AudioSettings {
    this.ensureFile();
    try {
      const raw = fs.readFileSync(AUDIO_SETTINGS_FILE, 'utf-8');
      return sanitizeAudioSettings(JSON.parse(raw));
    } catch {
      return sanitizeAudioSettings(DEFAULT_AUDIO_SETTINGS);
    }
  }

  public saveSettings(raw: unknown): AudioSettings {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cleaned = sanitizeAudioSettings(raw);
    const tmpFile = `${AUDIO_SETTINGS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleaned, null, 2), 'utf-8');
    fs.renameSync(tmpFile, AUDIO_SETTINGS_FILE);
    return cleaned;
  }

  public resetToDefault(): AudioSettings {
    return this.saveSettings(DEFAULT_AUDIO_SETTINGS);
  }
}

export const audioSettingsStore = new AudioSettingsStore();
