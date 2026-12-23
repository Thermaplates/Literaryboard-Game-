import { useCallback, useEffect, useState } from 'react';

export type GraphicsQuality = 'low' | 'medium' | 'full';
export type FpsCap = 24 | 30 | 45 | 60;

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  /** Frame-rate cap for smooth, cool gameplay on low-end laptops (default 30 FPS) */
  fpsCap: FpsCap;
  cutInEnabled: boolean;
  hapticsEnabled: boolean;
  reducedMotion: boolean;
}

const STORAGE_KEY = 'lb_game_settings_v1';
const CHANGE_EVENT = 'lb-game-settings-change';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphicsQuality: 'low',
  fpsCap: 30,
  cutInEnabled: true,
  hapticsEnabled: true,
  reducedMotion: false,
};

function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GAME_SETTINGS };
  const r = raw as Partial<GameSettings>;
  const graphicsQuality: GraphicsQuality =
    r.graphicsQuality === 'low' ||
    r.graphicsQuality === 'medium' ||
    r.graphicsQuality === 'full'
      ? r.graphicsQuality
      : 'low';
  const fpsCap: FpsCap =
    r.fpsCap === 24 || r.fpsCap === 30 || r.fpsCap === 45 || r.fpsCap === 60
      ? r.fpsCap
      : DEFAULT_GAME_SETTINGS.fpsCap;
  return {
    graphicsQuality,
    fpsCap,
    cutInEnabled:
      typeof r.cutInEnabled === 'boolean'
        ? r.cutInEnabled
        : DEFAULT_GAME_SETTINGS.cutInEnabled,
    hapticsEnabled:
      typeof r.hapticsEnabled === 'boolean'
        ? r.hapticsEnabled
        : DEFAULT_GAME_SETTINGS.hapticsEnabled,
    reducedMotion:
      typeof r.reducedMotion === 'boolean'
        ? r.reducedMotion
        : DEFAULT_GAME_SETTINGS.reducedMotion,
  };
}

export function loadGameSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_GAME_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function applyGameSettingsToDom(settings: GameSettings): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.gfx = settings.graphicsQuality;
  document.documentElement.dataset.fpsCap = String(settings.fpsCap);
  document.documentElement.dataset.reducedMotion = settings.reducedMotion
    ? '1'
    : '0';
  try {
    window.localStorage.setItem(
      'lb_fx_enabled',
      settings.graphicsQuality === 'low' ? 'false' : 'true'
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function saveGameSettings(next: Partial<GameSettings>): GameSettings {
  const merged = sanitizeSettings({ ...loadGameSettings(), ...next });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota errors.
    }
    applyGameSettingsToDom(merged);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: merged }));
  }
  return merged;
}

export function resetGameSettings(): GameSettings {
  return saveGameSettings(DEFAULT_GAME_SETTINGS);
}

export function initGameSettings(): GameSettings {
  const current = loadGameSettings();
  if (typeof window !== 'undefined') {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
      }
    } catch {
      // Ignore storage quota errors.
    }
    applyGameSettingsToDom(current);
  }
  return current;
}

export function useGameSettings() {
  const [settings, setSettings] = useState<GameSettings>(() =>
    loadGameSettings()
  );

  useEffect(() => {
    applyGameSettingsToDom(settings);
    const onUpdate = (e: Event) => {
      const custom = e as CustomEvent<GameSettings>;
      if (custom.detail) {
        setSettings(custom.detail);
      } else {
        setSettings(loadGameSettings());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const loaded = loadGameSettings();
        applyGameSettingsToDom(loaded);
        setSettings(loaded);
      }
    };
    window.addEventListener(CHANGE_EVENT, onUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    const updated = saveGameSettings(patch);
    setSettings(updated);
  }, []);

  const reset = useCallback(() => {
    const defaults = resetGameSettings();
    setSettings(defaults);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings: reset,
    fxEnabled: settings.graphicsQuality !== 'low',
    fullGfxEnabled: settings.graphicsQuality === 'full',
  };
}
