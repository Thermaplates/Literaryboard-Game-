import type { RowWeatherState, WeatherType } from '@aetherboard/shared';

interface RowWeatherFXProps {
  weather: RowWeatherState | null;
  fxEnabled: boolean;
}

function getRowBackdropStyle(type: WeatherType): string {
  switch (type) {
    case 'frost':
      return 'linear-gradient(180deg, rgba(125,211,252,0.16) 0%, rgba(14,116,144,0.06) 50%, transparent 100%)';
    case 'storm':
      return 'linear-gradient(180deg, rgba(56,189,248,0.16) 0%, rgba(30,58,138,0.07) 50%, transparent 100%)';
    case 'bloodmoon':
      return 'linear-gradient(180deg, rgba(239,68,68,0.18) 0%, rgba(127,29,29,0.07) 55%, transparent 100%)';
    case 'corrosion':
      return 'linear-gradient(0deg, rgba(132,204,22,0.16) 0%, rgba(20,83,45,0.06) 50%, transparent 100%)';
    case 'eclipse':
      return 'linear-gradient(180deg, rgba(168,85,247,0.18) 0%, rgba(15,23,42,0.14) 60%, transparent 100%)';
    case 'rally':
    default:
      return 'linear-gradient(180deg, rgba(251,191,36,0.16) 0%, rgba(146,64,14,0.06) 50%, transparent 100%)';
  }
}

function getRowAccentLine(type: WeatherType): string {
  switch (type) {
    case 'frost':
      return 'rgba(125, 211, 252, 0.45)';
    case 'storm':
      return 'rgba(56, 189, 248, 0.50)';
    case 'bloodmoon':
      return 'rgba(239, 68, 68, 0.50)';
    case 'corrosion':
      return 'rgba(163, 230, 53, 0.45)';
    case 'eclipse':
      return 'rgba(192, 132, 252, 0.48)';
    case 'rally':
    default:
      return 'rgba(251, 191, 36, 0.45)';
  }
}

export function RowWeatherFX({ weather, fxEnabled }: RowWeatherFXProps) {
  if (!weather) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg z-[5]"
    >
      <div
        className="absolute inset-0"
        style={{ background: getRowBackdropStyle(weather.type) }}
      />
      {fxEnabled && (
        <div
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ backgroundColor: getRowAccentLine(weather.type) }}
        />
      )}
    </div>
  );
}
