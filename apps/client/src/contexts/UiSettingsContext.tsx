import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  DEFAULT_UI_SETTINGS,
  sanitizeUiSettings,
  type UiSettings,
} from '@aetherboard/shared';

export const UI_SETTINGS_UPDATED_EVENT = 'aetherboard:ui-settings-updated';

export function notifyUiSettingsUpdated(next?: UiSettings) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<UiSettings | undefined>(UI_SETTINGS_UPDATED_EVENT, {
      detail: next,
    })
  );
}

const UiSettingsContext = createContext<UiSettings>(DEFAULT_UI_SETTINGS);

export function UiSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(DEFAULT_UI_SETTINGS);

  useEffect(() => {
    let active = true;
    const loadSettings = () => {
      void fetch('/api/ui-settings')
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`Failed to load UI settings (HTTP ${response.status}).`);
          }
          return (await response.json()) as { settings?: unknown };
        })
        .then((data) => {
          if (active && data.settings) {
            setSettings(sanitizeUiSettings(data.settings));
          }
        })
        .catch((error: unknown) => {
          console.error('Unable to load public UI settings.', error);
        });
    };

    loadSettings();

    const onUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<UiSettings | undefined>).detail;
      if (detail) {
        setSettings(sanitizeUiSettings(detail));
      } else {
        loadSettings();
      }
    };
    window.addEventListener(UI_SETTINGS_UPDATED_EVENT, onUpdated);

    return () => {
      active = false;
      window.removeEventListener(UI_SETTINGS_UPDATED_EVENT, onUpdated);
    };
  }, []);

  return (
    <UiSettingsContext.Provider value={settings}>
      {children}
    </UiSettingsContext.Provider>
  );
}

export function useUiSettings() {
  return useContext(UiSettingsContext);
}
