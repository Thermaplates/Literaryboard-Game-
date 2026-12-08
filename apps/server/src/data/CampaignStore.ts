import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CAMPAIGN_CONFIG,
  sanitizeCampaignConfig,
  type CampaignConfig,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const CAMPAIGN_CONFIG_FILE = path.join(DATA_DIR, 'campaign_config.json');

class CampaignStore {
  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(CAMPAIGN_CONFIG_FILE)) {
      fs.writeFileSync(
        CAMPAIGN_CONFIG_FILE,
        JSON.stringify(DEFAULT_CAMPAIGN_CONFIG, null, 2),
        'utf-8'
      );
    }
  }

  public getConfig(): CampaignConfig {
    this.ensureFile();
    try {
      const raw = fs.readFileSync(CAMPAIGN_CONFIG_FILE, 'utf-8');
      return sanitizeCampaignConfig(JSON.parse(raw));
    } catch {
      return sanitizeCampaignConfig(DEFAULT_CAMPAIGN_CONFIG);
    }
  }

  public saveConfig(raw: unknown): CampaignConfig {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cleaned = sanitizeCampaignConfig(raw);
    const tmpFile = `${CAMPAIGN_CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleaned, null, 2), 'utf-8');
    fs.renameSync(tmpFile, CAMPAIGN_CONFIG_FILE);
    return cleaned;
  }

  public resetToDefault(): CampaignConfig {
    return this.saveConfig(DEFAULT_CAMPAIGN_CONFIG);
  }
}

export const campaignStore = new CampaignStore();
