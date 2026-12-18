import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  DEFAULT_VFX_LIBRARY_CONFIG,
  sanitizeVfxLibraryConfig,
  type VfxLibraryConfig,
} from '@aetherboard/shared';

export const VFX_LIBRARY_UPDATED_EVENT = 'aetherboard:vfx-library-updated';

export function notifyVfxLibraryUpdated(next?: VfxLibraryConfig) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<VfxLibraryConfig | undefined>(VFX_LIBRARY_UPDATED_EVENT, {
      detail: next,
    })
  );
}

const VfxLibraryContext = createContext<VfxLibraryConfig>(DEFAULT_VFX_LIBRARY_CONFIG);
const preloadedSpriteUrls = new Set<string>();
const preloadedSpriteRefs: HTMLImageElement[] = [];

function preloadVfxSpriteUrl(url?: string): void {
  if (typeof window === 'undefined' || !url || preloadedSpriteUrls.has(url)) return;
  preloadedSpriteUrls.add(url);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  preloadedSpriteRefs.push(img);
  if (preloadedSpriteRefs.length > 64) {
    preloadedSpriteRefs.shift();
  }
}

export function VfxLibraryProvider({ children }: { children: ReactNode }) {
  const [library, setLibrary] = useState<VfxLibraryConfig>(DEFAULT_VFX_LIBRARY_CONFIG);

  useEffect(() => {
    let active = true;
    const loadLibrary = () => {
      void fetch('/api/vfx-library')
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`Failed to load VFX library (HTTP ${response.status}).`);
          }
          return (await response.json()) as { config?: unknown };
        })
        .then((data) => {
          if (active && data.config) {
            setLibrary(sanitizeVfxLibraryConfig(data.config));
          }
        })
        .catch((error: unknown) => {
          console.error('Unable to load public VFX library.', error);
        });
    };

    loadLibrary();

    const onUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<VfxLibraryConfig | undefined>).detail;
      if (detail) {
        setLibrary(sanitizeVfxLibraryConfig(detail));
      } else {
        loadLibrary();
      }
    };
    window.addEventListener(VFX_LIBRARY_UPDATED_EVENT, onUpdated);

    return () => {
      active = false;
      window.removeEventListener(VFX_LIBRARY_UPDATED_EVENT, onUpdated);
    };
  }, []);

  useEffect(() => {
    for (const preset of library.presets) {
      preloadVfxSpriteUrl(preset.spriteUrl);
      preloadVfxSpriteUrl(preset.projectileSpriteUrl);
      if (preset.frames) {
        for (const frame of preset.frames) {
          preloadVfxSpriteUrl(frame.spriteUrl);
        }
      }
    }
  }, [library]);

  return (
    <VfxLibraryContext.Provider value={library}>
      {children}
    </VfxLibraryContext.Provider>
  );
}

export function useVfxLibrary(): VfxLibraryConfig {
  return useContext(VfxLibraryContext);
}
