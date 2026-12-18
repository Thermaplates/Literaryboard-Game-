import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_VFX_LIBRARY_CONFIG,
  sanitizeVfxLibraryConfig,
  type VfxLibraryConfig,
} from '@aetherboard/shared';
import { DATA_DIR } from './FactionStore.js';

export const VFX_LIBRARY_FILE = path.join(DATA_DIR, 'vfx_library.json');

class VfxLibraryStore {
  private ensureFile(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(VFX_LIBRARY_FILE)) {
      fs.writeFileSync(
        VFX_LIBRARY_FILE,
        JSON.stringify(DEFAULT_VFX_LIBRARY_CONFIG, null, 2),
        'utf-8'
      );
    }
  }

  public getConfig(): VfxLibraryConfig {
    this.ensureFile();
    try {
      const raw = fs.readFileSync(VFX_LIBRARY_FILE, 'utf-8');
      return sanitizeVfxLibraryConfig(JSON.parse(raw));
    } catch {
      return sanitizeVfxLibraryConfig(DEFAULT_VFX_LIBRARY_CONFIG);
    }
  }

  public saveConfig(raw: unknown): VfxLibraryConfig {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cleaned = sanitizeVfxLibraryConfig(raw);
    cleaned.updatedAt = Date.now();
    const tmpFile = `${VFX_LIBRARY_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cleaned, null, 2), 'utf-8');
    fs.renameSync(tmpFile, VFX_LIBRARY_FILE);
    return cleaned;
  }

  public resetToDefault(): VfxLibraryConfig {
    return this.saveConfig({
      ...DEFAULT_VFX_LIBRARY_CONFIG,
      updatedAt: Date.now(),
    });
  }
}

export const vfxLibraryStore = new VfxLibraryStore();
