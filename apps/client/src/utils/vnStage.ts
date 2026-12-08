import type { CSSProperties } from 'react';
import type {
  CampaignChapter,
  CampaignCharacter,
  CampaignConfig,
  CampaignDialogueLine,
} from '../data/campaign';

export function getSpeakerNameColor(accent: CampaignDialogueLine['accent']): string {
  switch (accent) {
    case 'orchestrator':
      return 'text-[#E5C07B]';
    case 'exy':
      return 'text-[#93C5FD]';
    case 'enemy':
      return 'text-[#FCA5A5]';
    default:
      return 'text-[#D6D3CD]';
  }
}

export interface StageActor {
  key: string;
  characterId?: string;
  name: string;
  role: string;
  accent: CampaignDialogueLine['accent'];
  spriteUrl?: string;
  isMc: boolean;
  isActive: boolean;
  slot: 'left' | 'center' | 'right';
  spriteScale: number;
  spriteOffsetX: number;
  spriteOffsetY: number;
  spriteFlipX: boolean;
}

export function resolveSceneBg(
  lines: CampaignDialogueLine[],
  currentIdx: number,
  fallbackBgUrl?: string
): string | undefined {
  if (lines.length === 0) return fallbackBgUrl;
  const maxIdx = Math.min(currentIdx, lines.length - 1);
  for (let i = maxIdx; i >= 0; i--) {
    if (lines[i].bgUrl) return lines[i].bgUrl;
  }
  return fallbackBgUrl;
}

export function getStageActorStyle(
  actor: Pick<StageActor, 'slot' | 'spriteScale' | 'spriteOffsetX' | 'spriteOffsetY' | 'spriteFlipX'>
): { slotStyle: CSSProperties; imgStyle: CSSProperties } {
  const baseLeft = actor.slot === 'left' ? 28 : actor.slot === 'right' ? 72 : 50;
  return {
    slotStyle: {
      left: `${baseLeft + actor.spriteOffsetX}%`,
      bottom: `${-actor.spriteOffsetY}%`,
    },
    imgStyle: {
      transform: `scale(${actor.spriteScale})${actor.spriteFlipX ? ' scaleX(-1)' : ''}`,
      transformOrigin: 'bottom center',
    },
  };
}

export function computeStageActors(
  lines: CampaignDialogueLine[],
  currentIdx: number,
  config: CampaignConfig,
  chapter?: CampaignChapter | null
): StageActor[] {
  const cur = lines[Math.min(currentIdx, Math.max(0, lines.length - 1))];
  if (!cur) return [];
  const curMode = cur.mode ?? 'standard';
  if (curMode === 'narration_black' || curMode === 'cg_focus') {
    return [];
  }

  const characters = config.characters ?? [];
  const findChar = (line: CampaignDialogueLine): CampaignCharacter | undefined =>
    (line.characterId ? characters.find((c) => c.id === line.characterId) : undefined) ??
    characters.find((c) => c.name.toLowerCase() === line.speaker.toLowerCase());

  const isLineMc = (line: CampaignDialogueLine): boolean => {
    const ch = findChar(line);
    if (ch?.isProtagonist) return true;
    return line.accent === 'orchestrator' && !ch;
  };

  const resolveSprite = (line: CampaignDialogueLine): string | undefined => {
    if (line.spriteUrl) return line.spriteUrl;
    const ch = findChar(line);
    if (line.expression && ch?.expressions?.[line.expression]) {
      return ch.expressions[line.expression];
    }
    if (ch?.defaultSpriteUrl) return ch.defaultSpriteUrl;
    if (line.accent === 'orchestrator') return config.orchestratorSpriteUrl;
    if (line.accent === 'exy') return config.exySpriteUrl;
    if (line.accent === 'enemy') return chapter?.enemySpriteUrl;
    return undefined;
  };

  const resolveTransform = (line: CampaignDialogueLine) => {
    const ch = findChar(line);
    return {
      characterId: ch?.id ?? line.characterId,
      spriteScale: line.spriteScale ?? ch?.spriteScale ?? 1,
      spriteOffsetX: line.spriteOffsetX ?? ch?.spriteOffsetX ?? 0,
      spriteOffsetY: line.spriteOffsetY ?? ch?.spriteOffsetY ?? 0,
      spriteFlipX: line.spriteFlipX ?? ch?.spriteFlipX ?? false,
    };
  };

  // Fixed explicit position mode
  if (cur.stageBehavior === 'fixed') {
    if (cur.position === 'narrator') return [];
    const key = cur.characterId || cur.speaker;
    const tr = resolveTransform(cur);
    return [
      {
        key,
        characterId: tr.characterId,
        name: cur.speaker,
        role: cur.role,
        accent: cur.accent,
        spriteUrl: resolveSprite(cur),
        isMc: isLineMc(cur),
        isActive: true,
        slot: cur.position,
        spriteScale: tr.spriteScale,
        spriteOffsetX: tr.spriteOffsetX,
        spriteOffsetY: tr.spriteOffsetY,
        spriteFlipX: tr.spriteFlipX,
      },
    ];
  }

  // Dynamic auto-slide mode across consecutive dialogue lines since last stage clear
  let startIdx = 0;
  for (let i = currentIdx; i >= 0; i--) {
    const l = lines[i];
    const m = l.mode ?? 'standard';
    if (m === 'narration_black' || m === 'cg_focus') {
      startIdx = i + 1;
      break;
    }
    if (l.stageBehavior === 'clear' && i <= currentIdx) {
      startIdx = i;
      break;
    }
  }

  const participants: Array<{
    key: string;
    characterId?: string;
    name: string;
    role: string;
    accent: CampaignDialogueLine['accent'];
    spriteUrl?: string;
    isMc: boolean;
    preferredPos: CampaignDialogueLine['position'];
    lastSeen: number;
    spriteScale: number;
    spriteOffsetX: number;
    spriteOffsetY: number;
    spriteFlipX: boolean;
  }> = [];

  for (let i = startIdx; i <= currentIdx; i++) {
    const l = lines[i];
    if (l.position === 'narrator' && l.accent === 'narrator') continue;
    const key = l.characterId || l.speaker;
    const isMc = isLineMc(l);
    const sprite = resolveSprite(l);
    const tr = resolveTransform(l);
    const existing = participants.find((p) => p.key === key);
    if (existing) {
      existing.characterId = tr.characterId ?? existing.characterId;
      existing.spriteUrl = sprite ?? existing.spriteUrl;
      existing.role = l.role || existing.role;
      existing.lastSeen = i;
      existing.spriteScale = tr.spriteScale;
      existing.spriteOffsetX = tr.spriteOffsetX;
      existing.spriteOffsetY = tr.spriteOffsetY;
      existing.spriteFlipX = tr.spriteFlipX;
    } else {
      participants.push({
        key,
        characterId: tr.characterId,
        name: l.speaker,
        role: l.role,
        accent: l.accent,
        spriteUrl: sprite,
        isMc,
        preferredPos: l.position,
        lastSeen: i,
        spriteScale: tr.spriteScale,
        spriteOffsetX: tr.spriteOffsetX,
        spriteOffsetY: tr.spriteOffsetY,
        spriteFlipX: tr.spriteFlipX,
      });
    }
  }

  if (participants.length === 0) return [];
  const activeKey = cur.position === 'narrator' ? '' : cur.characterId || cur.speaker;

  // Pick up to 2 primary speakers on stage (always keeping MC if MC has appeared)
  let onStage = participants;
  if (participants.length > 2) {
    const mc = participants.find((p) => p.isMc);
    const others = participants
      .filter((p) => !p.isMc)
      .sort((a, b) => b.lastSeen - a.lastSeen);
    onStage = mc ? [mc, others[0]] : others.slice(0, 2);
  }

  if (onStage.length === 1) {
    const solo = onStage[0];
    const slot: 'left' | 'center' | 'right' = solo.isMc
      ? 'left'
      : cur.stageBehavior === 'auto' || solo.preferredPos === 'center'
        ? 'center'
        : solo.preferredPos === 'left'
          ? 'left'
          : 'center';
    return [
      {
        key: solo.key,
        characterId: solo.characterId,
        name: solo.name,
        role: solo.role,
        accent: solo.accent,
        spriteUrl: solo.spriteUrl,
        isMc: solo.isMc,
        isActive: solo.key === activeKey,
        slot,
        spriteScale: solo.spriteScale,
        spriteOffsetX: solo.spriteOffsetX,
        spriteOffsetY: solo.spriteOffsetY,
        spriteFlipX: solo.spriteFlipX,
      },
    ];
  }

  // 2 characters on stage -> MC ALWAYS stays left; otherwise earlier speaker left, partner right
  const mcActor = onStage.find((p) => p.isMc);
  const leftActor = mcActor ?? onStage[0];
  const rightActor = onStage.find((p) => p.key !== leftActor.key) ?? onStage[1];

  return [
    {
      key: leftActor.key,
      characterId: leftActor.characterId,
      name: leftActor.name,
      role: leftActor.role,
      accent: leftActor.accent,
      spriteUrl: leftActor.spriteUrl,
      isMc: leftActor.isMc,
      isActive: leftActor.key === activeKey,
      slot: 'left',
      spriteScale: leftActor.spriteScale,
      spriteOffsetX: leftActor.spriteOffsetX,
      spriteOffsetY: leftActor.spriteOffsetY,
      spriteFlipX: leftActor.spriteFlipX,
    },
    {
      key: rightActor.key,
      characterId: rightActor.characterId,
      name: rightActor.name,
      role: rightActor.role,
      accent: rightActor.accent,
      spriteUrl: rightActor.spriteUrl,
      isMc: rightActor.isMc,
      isActive: rightActor.key === activeKey,
      slot: 'right',
      spriteScale: rightActor.spriteScale,
      spriteOffsetX: rightActor.spriteOffsetX,
      spriteOffsetY: rightActor.spriteOffsetY,
      spriteFlipX: rightActor.spriteFlipX,
    },
  ];
}
