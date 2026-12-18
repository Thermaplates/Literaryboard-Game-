import type { ChampionsSoloSaveSnapshot } from '@aetherboard/shared';

const CHAMPIONS_PROFILE_KEY = 'aether_champions_profile_v1';
const CHAMPIONS_SOLO_SAVE_KEY = 'aether_champions_solo_save_v1';

export interface ChampionsRunRecord {
  id: string;
  timestamp: number;
  encounterId: string;
  encounterName: string;
  championName: string;
  role: string;
  partySize: number;
  ascensionLevel: number;
  result: 'victory' | 'defeat';
  stageReached: number;
  totalStages: number;
  totalDamage: number;
  highestHit: number;
}

export interface ChampionsProfile {
  totalRuns: number;
  totalWins: number;
  maxAscensionUnlocked: number;
  bestTotalDamage: number;
  bestHighestHit: number;
  factionClears: Record<string, number>;
  recentRuns: ChampionsRunRecord[];
}

function defaultProfile(): ChampionsProfile {
  return {
    totalRuns: 0,
    totalWins: 0,
    maxAscensionUnlocked: 0,
    bestTotalDamage: 0,
    bestHighestHit: 0,
    factionClears: {},
    recentRuns: [],
  };
}

export function loadChampionsProfile(): ChampionsProfile {
  if (typeof window === 'undefined') return defaultProfile();
  try {
    const raw = localStorage.getItem(CHAMPIONS_PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<ChampionsProfile>;
    return {
      ...defaultProfile(),
      ...parsed,
      maxAscensionUnlocked: Math.max(
        0,
        Math.min(10, Math.round(Number(parsed.maxAscensionUnlocked) || 0))
      ),
      factionClears: parsed.factionClears ? { ...parsed.factionClears } : {},
      recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 25) : [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveChampionsProfile(profile: ChampionsProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CHAMPIONS_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function recordChampionsRun(
  entry: Omit<ChampionsRunRecord, 'id' | 'timestamp'>
): ChampionsProfile {
  const profile = loadChampionsProfile();
  const record: ChampionsRunRecord = {
    ...entry,
    id: `crun_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  };
  profile.totalRuns += 1;
  if (entry.result === 'victory') {
    profile.totalWins += 1;
    profile.factionClears[entry.encounterName] =
      (profile.factionClears[entry.encounterName] ?? 0) + 1;
    if (entry.ascensionLevel >= profile.maxAscensionUnlocked && profile.maxAscensionUnlocked < 10) {
      profile.maxAscensionUnlocked += 1;
    }
  }
  if (entry.totalDamage > profile.bestTotalDamage) {
    profile.bestTotalDamage = entry.totalDamage;
  }
  if (entry.highestHit > profile.bestHighestHit) {
    profile.bestHighestHit = entry.highestHit;
  }
  profile.recentRuns = [record, ...profile.recentRuns].slice(0, 25);
  saveChampionsProfile(profile);
  return profile;
}

export function loadSoloExpedition(): ChampionsSoloSaveSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CHAMPIONS_SOLO_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChampionsSoloSaveSnapshot;
    if (!parsed || parsed.version !== 1 || !parsed.expedition || !parsed.player) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSoloExpedition(snapshot: ChampionsSoloSaveSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CHAMPIONS_SOLO_SAVE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

export function clearSoloExpedition(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(CHAMPIONS_SOLO_SAVE_KEY);
  } catch {
    // ignore
  }
}
