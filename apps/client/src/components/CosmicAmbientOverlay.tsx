import { useMemo } from 'react';
import type { ElementType, WeatherType } from '@aetherboard/shared';

interface CosmicAmbientOverlayProps {
  activeWeathers: WeatherType[];
  dominantElement?: ElementType | null;
  intensity?: number;
  surgeTick?: number;
  fxEnabled: boolean;
}

const WEATHER_PRIORITY: WeatherType[] = [
  'bloodmoon',
  'storm',
  'eclipse',
  'corrosion',
  'frost',
  'rally',
];

function getWeatherEdgeTint(primary: WeatherType): string {
  switch (primary) {
    case 'bloodmoon':
      return 'radial-gradient(ellipse at 50% 0%, rgba(185, 28, 28, 0.16), transparent 55%)';
    case 'storm':
      return 'radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.14), transparent 55%)';
    case 'eclipse':
      return 'radial-gradient(ellipse at 50% 0%, rgba(126, 34, 206, 0.16), transparent 55%)';
    case 'corrosion':
      return 'radial-gradient(ellipse at 50% 100%, rgba(101, 163, 13, 0.14), transparent 52%)';
    case 'frost':
      return 'radial-gradient(ellipse at 50% 0%, rgba(125, 211, 252, 0.14), transparent 55%)';
    case 'rally':
    default:
      return 'radial-gradient(ellipse at 50% 0%, rgba(245, 158, 11, 0.13), transparent 55%)';
  }
}

export function CosmicAmbientOverlay({
  activeWeathers,
  fxEnabled,
}: CosmicAmbientOverlayProps) {
  const primaryWeather = useMemo(() => {
    if (activeWeathers.length === 0) return null;
    for (const w of WEATHER_PRIORITY) {
      if (activeWeathers.includes(w)) return w;
    }
    return activeWeathers[0] ?? null;
  }, [activeWeathers]);

  if (!fxEnabled || !primaryWeather) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] select-none"
      style={{ background: getWeatherEdgeTint(primaryWeather) }}
    />
  );
}
