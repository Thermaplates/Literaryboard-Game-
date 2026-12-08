import {
  CAMPAIGN_EXPRESSION_PRESETS,
  DEFAULT_CAMPAIGN_CONFIG,
  sanitizeCampaignConfig,
  type CampaignChapter,
  type CampaignCharacter,
  type CampaignChoiceOption,
  type CampaignConfig,
  type CampaignDialogueLine,
  type CampaignDialogueMode,
  type CampaignLineTransition,
  type CampaignRewardCard,
  type CampaignStageBehavior,
} from '@aetherboard/shared';

export type {
  CampaignChapter,
  CampaignCharacter,
  CampaignChoiceOption,
  CampaignConfig,
  CampaignDialogueLine,
  CampaignDialogueMode,
  CampaignLineTransition,
  CampaignRewardCard,
  CampaignStageBehavior,
};
export { CAMPAIGN_EXPRESSION_PRESETS, DEFAULT_CAMPAIGN_CONFIG, sanitizeCampaignConfig };

export interface CampaignProgress {
  prologueSeen: boolean;
  completedChapterIds: string[];
  unlockedCardIds: string[];
  choices: Record<string, string>;
  activeChapterId: string | null;
  pendingVictoryChapterId: string | null;
  lastBattleOutcome?: 'won' | 'lost' | null;
}

export const CAMPAIGN_STORAGE_KEY = 'aetherboard_campaign_vilia_v1';

const DEFAULT_PROGRESS: CampaignProgress = {
  prologueSeen: false,
  completedChapterIds: [],
  unlockedCardIds: [],
  choices: {},
  activeChapterId: null,
  pendingVictoryChapterId: null,
  lastBattleOutcome: null,
};

export function loadCampaignProgress(): CampaignProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    return {
      prologueSeen: Boolean(parsed.prologueSeen),
      completedChapterIds: Array.isArray(parsed.completedChapterIds)
        ? parsed.completedChapterIds.filter((x): x is string => typeof x === 'string')
        : [],
      unlockedCardIds: Array.isArray(parsed.unlockedCardIds)
        ? parsed.unlockedCardIds.filter((x): x is string => typeof x === 'string')
        : [],
      choices:
        parsed.choices && typeof parsed.choices === 'object'
          ? (parsed.choices as Record<string, string>)
          : {},
      activeChapterId:
        typeof parsed.activeChapterId === 'string' ? parsed.activeChapterId : null,
      pendingVictoryChapterId:
        typeof parsed.pendingVictoryChapterId === 'string'
          ? parsed.pendingVictoryChapterId
          : null,
      lastBattleOutcome:
        parsed.lastBattleOutcome === 'won' || parsed.lastBattleOutcome === 'lost'
          ? parsed.lastBattleOutcome
          : null,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveCampaignProgress(progress: CampaignProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore quota errors
  }
}

export function resetCampaignProgress(): CampaignProgress {
  const fresh: CampaignProgress = {
    prologueSeen: false,
    completedChapterIds: [],
    unlockedCardIds: [],
    choices: {},
    activeChapterId: null,
    pendingVictoryChapterId: null,
    lastBattleOutcome: null,
  };
  saveCampaignProgress(fresh);
  return fresh;
}

export function isCampaignCompleted(
  progress: CampaignProgress = loadCampaignProgress(),
  config: CampaignConfig = DEFAULT_CAMPAIGN_CONFIG
): boolean {
  const chapters = config.chapters ?? [];
  if (chapters.length === 0) return false;
  const completedSet = new Set(progress.completedChapterIds);
  return chapters.every((ch) => completedSet.has(ch.id));
}
