import type { CSSProperties } from 'react';
import type { RowWeatherState, WeatherType } from '@aetherboard/shared';
import { useGameSettings } from '../utils/gameSettings';

interface RowWeatherFXProps {
  weather: RowWeatherState | null;
  fxEnabled: boolean;
}

interface ParticleSpec {
  left: string;
  size: number;
  dur: string;
  delay: string;
  drift: string;
  opacity: number;
}

// Deterministic, zero-allocation particle layouts (first 8 = Medium, all 18 = Full Game)
const SNOW_FLAKES: ParticleSpec[] = [
  { left: '4%', size: 5, dur: '4.4s', delay: '-0.8s', drift: '22px', opacity: 0.85 },
  { left: '13%', size: 3, dur: '5.6s', delay: '-2.1s', drift: '-14px', opacity: 0.65 },
  { left: '24%', size: 6, dur: '3.9s', delay: '-1.4s', drift: '28px', opacity: 0.9 },
  { left: '37%', size: 4, dur: '5.1s', delay: '-3.0s', drift: '16px', opacity: 0.72 },
  { left: '51%', size: 5, dur: '4.2s', delay: '-0.4s', drift: '-18px', opacity: 0.82 },
  { left: '64%', size: 3, dur: '5.8s', delay: '-2.6s', drift: '20px', opacity: 0.65 },
  { left: '78%', size: 6, dur: '4.0s', delay: '-1.9s', drift: '24px', opacity: 0.88 },
  { left: '91%', size: 4, dur: '4.9s', delay: '-3.4s', drift: '-16px', opacity: 0.75 },
  // Extra parallax flakes for Full Game tier
  { left: '9%', size: 2.5, dur: '6.4s', delay: '-1.1s', drift: '14px', opacity: 0.55 },
  { left: '19%', size: 4.5, dur: '4.6s', delay: '-3.8s', drift: '-20px', opacity: 0.78 },
  { left: '31%', size: 2.5, dur: '6.1s', delay: '-0.6s', drift: '12px', opacity: 0.52 },
  { left: '43%', size: 6.5, dur: '3.6s', delay: '-2.4s', drift: '32px', opacity: 0.92 },
  { left: '57%', size: 3.5, dur: '5.3s', delay: '-1.7s', drift: '-12px', opacity: 0.68 },
  { left: '69%', size: 5.5, dur: '4.1s', delay: '-3.2s', drift: '26px', opacity: 0.86 },
  { left: '74%', size: 2.5, dur: '6.6s', delay: '-0.3s', drift: '-10px', opacity: 0.5 },
  { left: '84%', size: 4.5, dur: '4.7s', delay: '-2.8s', drift: '18px', opacity: 0.8 },
  { left: '95%', size: 3, dur: '5.5s', delay: '-1.5s', drift: '-14px', opacity: 0.64 },
  { left: '48%', size: 2.5, dur: '6.8s', delay: '-4.2s', drift: '15px', opacity: 0.5 },
];

const RAIN_DROPS: ParticleSpec[] = [
  { left: '6%', size: 18, dur: '0.95s', delay: '-0.2s', drift: '-30px', opacity: 0.68 },
  { left: '18%', size: 22, dur: '0.82s', delay: '-0.6s', drift: '-34px', opacity: 0.75 },
  { left: '31%', size: 16, dur: '1.05s', delay: '-0.4s', drift: '-28px', opacity: 0.6 },
  { left: '45%', size: 24, dur: '0.88s', delay: '-0.8s', drift: '-36px', opacity: 0.78 },
  { left: '58%', size: 17, dur: '0.98s', delay: '-0.1s', drift: '-30px', opacity: 0.65 },
  { left: '71%', size: 21, dur: '0.84s', delay: '-0.5s', drift: '-34px', opacity: 0.74 },
  { left: '84%', size: 19, dur: '0.92s', delay: '-0.7s', drift: '-32px', opacity: 0.7 },
  { left: '94%', size: 15, dur: '1.08s', delay: '-0.3s', drift: '-28px', opacity: 0.58 },
  // Extra drops for Full Game tier
  { left: '12%', size: 20, dur: '0.86s', delay: '-0.45s', drift: '-34px', opacity: 0.62 },
  { left: '25%', size: 15, dur: '1.12s', delay: '-0.75s', drift: '-26px', opacity: 0.54 },
  { left: '38%', size: 23, dur: '0.80s', delay: '-0.15s', drift: '-38px', opacity: 0.76 },
  { left: '52%', size: 16, dur: '1.02s', delay: '-0.65s', drift: '-30px', opacity: 0.6 },
  { left: '65%', size: 22, dur: '0.85s', delay: '-0.25s', drift: '-34px', opacity: 0.72 },
  { left: '78%', size: 17, dur: '0.96s', delay: '-0.85s', drift: '-30px', opacity: 0.64 },
  { left: '89%', size: 21, dur: '0.89s', delay: '-0.55s', drift: '-34px', opacity: 0.7 },
  { left: '3%', size: 16, dur: '1.04s', delay: '-0.35s', drift: '-28px', opacity: 0.56 },
];

const RISING_MOTES: ParticleSpec[] = [
  { left: '8%', size: 4, dur: '3.4s', delay: '-0.5s', drift: '14px', opacity: 0.82 },
  { left: '21%', size: 3, dur: '4.1s', delay: '-1.9s', drift: '-12px', opacity: 0.7 },
  { left: '35%', size: 5, dur: '3.1s', delay: '-1.1s', drift: '18px', opacity: 0.88 },
  { left: '49%', size: 3.5, dur: '3.8s', delay: '-2.6s', drift: '-14px', opacity: 0.74 },
  { left: '63%', size: 4.5, dur: '3.3s', delay: '-0.8s', drift: '16px', opacity: 0.84 },
  { left: '77%', size: 3, dur: '4.2s', delay: '-2.2s', drift: '-10px', opacity: 0.68 },
  { left: '89%', size: 4, dur: '3.5s', delay: '-1.5s', drift: '12px', opacity: 0.8 },
  // Extra motes for Full Game tier
  { left: '14%', size: 2.5, dur: '4.6s', delay: '-2.9s', drift: '10px', opacity: 0.6 },
  { left: '28%', size: 4.5, dur: '3.2s', delay: '-0.3s', drift: '-16px', opacity: 0.85 },
  { left: '42%', size: 3, dur: '4.3s', delay: '-1.7s', drift: '14px', opacity: 0.68 },
  { left: '56%', size: 5, dur: '3.0s', delay: '-2.4s', drift: '-18px', opacity: 0.88 },
  { left: '70%', size: 3.5, dur: '3.9s', delay: '-1.2s', drift: '12px', opacity: 0.72 },
  { left: '83%', size: 4, dur: '3.6s', delay: '-2.7s', drift: '-12px', opacity: 0.78 },
  { left: '94%', size: 2.5, dur: '4.5s', delay: '-0.9s', drift: '10px', opacity: 0.62 },
];

const WEATHER_META: Record<
  WeatherType,
  {
    label: string;
    rimColor: string;
    glowBg: string;
    particleColor: string;
    particleGlow: string;
  }
> = {
  frost: {
    label: 'FROST',
    rimColor: 'rgba(186, 230, 253, 0.58)',
    glowBg:
      'radial-gradient(ellipse at 50% 0%, rgba(186,230,253,0.22) 0%, rgba(56,189,248,0.07) 48%, transparent 82%), linear-gradient(180deg, rgba(224,242,254,0.12) 0%, transparent 28%, rgba(125,211,252,0.08) 100%)',
    particleColor: '#F0F9FF',
    particleGlow: '0 0 6px rgba(186, 230, 253, 0.85)',
  },
  storm: {
    label: 'STORM',
    rimColor: 'rgba(125, 211, 252, 0.55)',
    glowBg:
      'linear-gradient(180deg, rgba(30,58,138,0.24) 0%, rgba(15,23,42,0.12) 60%, transparent 100%)',
    particleColor: '#BAE6FD',
    particleGlow: '0 0 4px rgba(56, 189, 248, 0.75)',
  },
  bloodmoon: {
    label: 'BLOODMOON',
    rimColor: 'rgba(220, 38, 38, 0.62)',
    glowBg:
      'radial-gradient(ellipse at 50% 100%, rgba(153,27,27,0.28) 0%, rgba(85,20,20,0.12) 55%, transparent 90%)',
    particleColor: '#FCA5A5',
    particleGlow: '0 0 6px rgba(239, 68, 68, 0.85)',
  },
  corrosion: {
    label: 'CORROSION',
    rimColor: 'rgba(163, 230, 53, 0.52)',
    glowBg:
      'radial-gradient(ellipse at 50% 100%, rgba(77,124,15,0.24) 0%, rgba(20,83,45,0.08) 58%, transparent 90%)',
    particleColor: '#D9F99D',
    particleGlow: '0 0 5px rgba(132, 204, 22, 0.78)',
  },
  eclipse: {
    label: 'ECLIPSE',
    rimColor: 'rgba(192, 132, 252, 0.55)',
    glowBg:
      'radial-gradient(ellipse at 50% 50%, rgba(88,28,135,0.24) 0%, rgba(15,10,28,0.34) 70%, rgba(10,8,16,0.45) 100%)',
    particleColor: '#E9D5FF',
    particleGlow: '0 0 6px rgba(168, 85, 247, 0.85)',
  },
  rally: {
    label: 'RALLY',
    rimColor: 'rgba(201, 166, 107, 0.65)',
    glowBg:
      'radial-gradient(ellipse at 50% 100%, rgba(201,166,107,0.22) 0%, rgba(146,64,14,0.08) 55%, transparent 88%)',
    particleColor: '#FEF3C7',
    particleGlow: '0 0 6px rgba(201, 166, 107, 0.9)',
  },
};

export function RowWeatherFX({ weather, fxEnabled }: RowWeatherFXProps) {
  const { settings } = useGameSettings();
  if (!weather) return null;

  const meta = WEATHER_META[weather.type] ?? WEATHER_META.rally;
  const tier = fxEnabled ? settings.graphicsQuality : 'low';
  const showParticles = tier === 'medium' || tier === 'full';
  const isFull = tier === 'full';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2px] z-[5]"
    >
      {/* Atmospheric Edge Wash (always visible, crisp & subtle) */}
      <div
        className="absolute inset-0"
        style={{ background: meta.glowBg }}
      />

      {/* Crystalline Ice Rim / Weather Top & Bottom Hairline */}
      <div
        className="absolute inset-x-0 top-0 h-[1.5px]"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${meta.rimColor} 22%, ${meta.rimColor} 78%, transparent 100%)`,
        }}
      />

      {/* Frost-specific static crystalline corner filigree (visible even on Low!) */}
      {weather.type === 'frost' && (
        <svg
          className="absolute inset-0 w-full h-full opacity-40"
          preserveAspectRatio="none"
          viewBox="0 0 400 100"
        >
          <path
            d="M0,0 L42,0 L24,14 L14,8 L0,26 Z M400,0 L358,0 L376,14 L386,8 L400,26 Z"
            fill="rgba(224,242,254,0.38)"
          />
          <path
            d="M0,100 L30,100 L16,88 L0,78 Z M400,100 L370,100 L384,88 L400,78 Z"
            fill="rgba(186,230,253,0.28)"
          />
        </svg>
      )}

      {/* Subtle Weather Watermark Insignia in bottom-right corner so effect is unmistakable */}
      <div
        className="absolute bottom-1 right-2 font-display text-[8px] uppercase tracking-[0.22em] opacity-55"
        style={{ color: meta.particleColor }}
      >
        {meta.label}
      </div>

      {/* Tiered GPU Particles: Medium = lightweight count, Full Game = rich parallax */}
      {showParticles && weather.type === 'frost' && (
        <div className="absolute inset-0">
          {SNOW_FLAKES.slice(0, isFull ? SNOW_FLAKES.length : 8).map((p, idx) => (
            <span
              key={idx}
              className="wx-snow-flake absolute top-0 rounded-full"
              style={
                {
                  left: p.left,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: meta.particleColor,
                  boxShadow: isFull ? meta.particleGlow : undefined,
                  '--wx-dur': p.dur,
                  '--wx-delay': p.delay,
                  '--wx-drift': p.drift,
                  '--wx-op': p.opacity,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {showParticles && weather.type === 'storm' && (
        <div className="absolute inset-0">
          {RAIN_DROPS.slice(0, isFull ? RAIN_DROPS.length : 8).map((p, idx) => (
            <span
              key={idx}
              className="wx-rain-drop absolute top-0"
              style={
                {
                  left: p.left,
                  width: '1.5px',
                  height: `${p.size}px`,
                  background: `linear-gradient(180deg, transparent 0%, ${meta.particleColor} 100%)`,
                  '--wx-dur': p.dur,
                  '--wx-delay': p.delay,
                  '--wx-op': p.opacity,
                } as CSSProperties
              }
            />
          ))}
          {isFull && (
            <div className="wx-storm-flash absolute inset-0 bg-[#E0F2FE]" />
          )}
        </div>
      )}

      {showParticles &&
        (weather.type === 'bloodmoon' ||
          weather.type === 'corrosion' ||
          weather.type === 'eclipse' ||
          weather.type === 'rally') && (
          <div className="absolute inset-0">
            {RISING_MOTES.slice(0, isFull ? RISING_MOTES.length : 7).map((p, idx) => (
              <span
                key={idx}
                className="wx-ember-mote absolute top-0 rounded-full"
                style={
                  {
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    backgroundColor: meta.particleColor,
                    boxShadow: isFull ? meta.particleGlow : undefined,
                    '--wx-dur': p.dur,
                    '--wx-delay': p.delay,
                    '--wx-drift': p.drift,
                    '--wx-op': p.opacity,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
    </div>
  );
}
