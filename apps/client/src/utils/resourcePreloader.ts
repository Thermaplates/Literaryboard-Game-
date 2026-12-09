import type { FactionDefinition, UiSettings } from '@aetherboard/shared';
import { isTouchDevice } from './fullscreen';

export interface PreloadProgress {
  percent: number;
  phaseLabel: string;
  detailLabel: string;
  loadedAssets: number;
  totalAssets: number;
  readyToSkip: boolean;
  done: boolean;
}

const PRELOADED_URLS = new Set<string>();

function isValidImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.length > 0 &&
    (trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://'))
  );
}

function preloadSingleImage(url: string, timeoutMs = 3500): Promise<void> {
  if (PRELOADED_URLS.has(url)) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      PRELOADED_URLS.add(url);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = url;
  });
}

async function preloadBatch(
  urls: string[],
  concurrency: number,
  onEachDone?: (doneCount: number) => void,
  signal?: AbortSignal
): Promise<void> {
  let index = 0;
  let completed = 0;

  async function worker() {
    while (index < urls.length) {
      if (signal?.aborted) return;
      const current = urls[index++];
      await preloadSingleImage(current);
      completed += 1;
      onEachDone?.(completed);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, urls.length)) },
    () => worker()
  );
  await Promise.all(workers);
}

function scheduleBackgroundWarmup(remainingUrls: string[]) {
  if (remainingUrls.length === 0 || typeof window === 'undefined') return;
  const queue = [...remainingUrls];

  const runChunk = () => {
    if (queue.length === 0) return;
    const chunk = queue.splice(0, 3);
    void Promise.all(chunk.map((url) => preloadSingleImage(url, 4500))).then(
      () => {
        if (queue.length === 0) return;
        const ric = (
          window as unknown as {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
          }
        ).requestIdleCallback;
        if (typeof ric === 'function') {
          ric(runChunk, { timeout: 2500 });
        } else {
          window.setTimeout(runChunk, 450);
        }
      }
    );
  };

  window.setTimeout(runChunk, 1200);
}

export async function runIntroResourcePreload(
  onProgress: (progress: PreloadProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  const emit = (patch: Partial<PreloadProgress>) => {
    if (signal?.aborted) return;
    onProgress({
      percent: 0,
      phaseLabel: 'Memetakan Dunia Literaryboard...',
      detailLabel: 'Menghubungkan ke arsip server',
      loadedAssets: 0,
      totalAssets: 0,
      readyToSkip: false,
      done: false,
      ...patch,
    });
  };

  emit({
    percent: 5,
    phaseLabel: 'Memetakan Arsip Faksi & Dunia',
    detailLabel: 'Mengunduh data faksi, pengaturan visual & patch notes...',
  });

  // Stage 1: Fetch core public APIs in parallel
  const fetchJson = async <T,>(url: string): Promise<T | null> => {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  const [factionsRes, uiRes, conquestRes] = await Promise.all([
    fetchJson<{ factions?: FactionDefinition[] }>('/api/factions'),
    fetchJson<{ settings?: UiSettings }>('/api/ui-settings'),
    fetchJson<{ settings?: { mapImageUrl?: string } }>('/api/conquest-settings'),
    fetchJson('/api/audio-settings'),
    fetchJson('/api/patch-notes'),
  ]);

  if (signal?.aborted) return;

  emit({
    percent: 24,
    phaseLabel: 'Menyiapkan Mesin Arena',
    detailLabel: 'Memuat modul lobi & papan pertempuran...',
    readyToSkip: true,
  });

  // Stage 2: Warm up critical lazy JS chunks so entering Lobby/Board never stutters
  await Promise.allSettled([
    import('../components/Lobby'),
    import('../components/GameBoard'),
  ]);

  if (signal?.aborted) return;

  // Stage 3: Collect prioritized visual & audio assets
  const highPriority = new Set<string>();
  const secondaryPriority = new Set<string>();
  const audioPriority = new Set<string>();

  const ui = uiRes?.settings;
  if (ui) {
    for (const value of Object.values(ui)) {
      if (isValidImageUrl(value)) highPriority.add(value);
    }
    if (ui.elementLogoUrls) {
      for (const url of Object.values(ui.elementLogoUrls)) {
        if (isValidImageUrl(url)) highPriority.add(url);
      }
    }
    if (ui.rankBadgeUrls) {
      for (const url of Object.values(ui.rankBadgeUrls)) {
        if (isValidImageUrl(url)) highPriority.add(url);
      }
    }
  }

  if (isValidImageUrl(conquestRes?.settings?.mapImageUrl)) {
    highPriority.add(conquestRes.settings.mapImageUrl);
  }

  const factions = Array.isArray(factionsRes?.factions) ? factionsRes.factions : [];
  for (const faction of factions) {
    if (isValidImageUrl(faction.bannerImageUrl)) highPriority.add(faction.bannerImageUrl);
    if (isValidImageUrl(faction.emblemImageUrl)) highPriority.add(faction.emblemImageUrl);
    if (isValidImageUrl(faction.cardBackImageUrl)) highPriority.add(faction.cardBackImageUrl);
    if (isValidImageUrl(faction.defaultBorderImageUrl)) {
      highPriority.add(faction.defaultBorderImageUrl);
    }
    if (isValidImageUrl(faction.leader?.artImageUrl)) {
      highPriority.add(faction.leader.artImageUrl);
    }
    if (isValidImageUrl(faction.leader?.skillSfxUrl)) {
      audioPriority.add(faction.leader.skillSfxUrl);
    }
    for (const card of faction.cards ?? []) {
      const isTopTier =
        card.rarity === 'legendary' ||
        (card.tags ?? []).some((t) => t.toLowerCase() === 'mythic');
      const targetSet = isTopTier ? highPriority : secondaryPriority;
      if (isValidImageUrl(card.artImageUrl)) targetSet.add(card.artImageUrl);
      if (isValidImageUrl(card.borderImageUrl)) targetSet.add(card.borderImageUrl);
      if (isValidImageUrl(card.playSfxUrl)) audioPriority.add(card.playSfxUrl);
      if (isValidImageUrl(card.orderSfxUrl)) audioPriority.add(card.orderSfxUrl);
      if (isValidImageUrl(card.deathwishSfxUrl)) audioPriority.add(card.deathwishSfxUrl);
    }
  }

  // Deduplicate secondary against highPriority
  for (const url of highPriority) {
    secondaryPriority.delete(url);
  }

  const touch = isTouchDevice();
  const maxBlockingAssets = touch ? 55 : 100;
  const allHigh = Array.from(highPriority);
  const allSecondary = Array.from(secondaryPriority);

  const blockingUrls = allHigh.slice(0, maxBlockingAssets);
  const backgroundUrls = [
    ...allHigh.slice(maxBlockingAssets),
    ...allSecondary,
  ];

  const totalAssets = blockingUrls.length;
  emit({
    percent: 36,
    phaseLabel: 'Memuat Peta, Emblem & Ilustrasi',
    detailLabel:
      totalAssets > 0
        ? `Memuat aset prioritas (0/${totalAssets})`
        : 'Menyelaraskan tampilan...',
    loadedAssets: 0,
    totalAssets,
    readyToSkip: true,
  });

  if (totalAssets > 0) {
    await preloadBatch(
      blockingUrls,
      touch ? 4 : 6,
      (doneCount) => {
        const ratio = doneCount / totalAssets;
        const pct = Math.min(98, Math.round(36 + ratio * 62));
        emit({
          percent: pct,
          phaseLabel:
            ratio < 0.55
              ? 'Memuat Peta, Emblem & Ilustrasi'
              : 'Menyelaraskan Kartu Mythic & Arena',
          detailLabel: `Aset tersimpan di cache (${doneCount}/${totalAssets})`,
          loadedAssets: doneCount,
          totalAssets,
          readyToSkip: true,
        });
      },
      signal
    );
  }

  if (signal?.aborted) return;

  // Continue caching remaining secondary card arts & card audio files silently in idle frames
  scheduleBackgroundWarmup(backgroundUrls);
  if (audioPriority.size > 0 && typeof window !== 'undefined') {
    const audioQueue = Array.from(audioPriority);
    window.setTimeout(() => {
      for (const url of audioQueue) {
        void fetch(url, { cache: 'force-cache' }).catch(() => undefined);
      }
    }, 600);
  }

  emit({
    percent: 100,
    phaseLabel: 'Arena Siap Dimasuki',
    detailLabel: 'Seluruh sumber daya utama telah dimuat',
    loadedAssets: totalAssets,
    totalAssets,
    readyToSkip: true,
    done: true,
  });
}
