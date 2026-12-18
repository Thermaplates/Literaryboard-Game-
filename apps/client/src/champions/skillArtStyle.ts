import type { CSSProperties } from 'react';
import type { ChampionSkillCard } from '@aetherboard/shared';

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function getSkillArtFrameValues(
  card?: Pick<ChampionSkillCard, 'artPositionX' | 'artPositionY' | 'artScale'> | null
): { x: number; y: number; scale: number } {
  return {
    x: Math.round(clampNumber(card?.artPositionX, 0, 100, 50) * 10) / 10,
    y: Math.round(clampNumber(card?.artPositionY, 0, 100, 20) * 10) / 10,
    scale: Math.round(clampNumber(card?.artScale, 0.8, 2.5, 1) * 100) / 100,
  };
}

export function getSkillArtImgStyle(
  card?: Pick<ChampionSkillCard, 'artPositionX' | 'artPositionY' | 'artScale'> | null
): CSSProperties {
  const { x, y, scale } = getSkillArtFrameValues(card);
  return {
    objectPosition: `${x}% ${y}%`,
    transform: scale !== 1 ? `scale(${scale})` : undefined,
    transformOrigin: `${x}% ${y}%`,
  };
}
