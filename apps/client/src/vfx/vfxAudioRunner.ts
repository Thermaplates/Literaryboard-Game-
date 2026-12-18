import { getPresetTravelMs } from '@aetherboard/shared';
import { sfx } from '../audio/sfx';
import type { VfxBurstRequest } from './vfxEngineTypes';

/**
 * Schedules VFX preset-level and per-frame RPG Maker SFX triggers for a burst.
 * Returns timeout handles so the caller can clear them on unmount.
 */
export function scheduleBurstSfx(
  burst: VfxBurstRequest,
  options?: { forcePreview?: boolean }
): number[] {
  if (typeof window === 'undefined') return [];
  const { preset } = burst;
  const forcePreview = Boolean(options?.forcePreview);
  const timers: number[] = [];
  const travelMs = getPresetTravelMs(preset);

  if (travelMs > 0) {
    // Launch cue tailored to trajectory style when projectile leaves caster
    const traj = preset.trajectory;
    const launchBuiltin =
      traj === 'slash_wave'
        ? 'heavy_slash'
        : traj === 'zigzag_bolt'
          ? 'thunder'
          : traj === 'ground_eruption'
            ? 'impact'
            : traj === 'spiral_homing'
              ? 'magic'
              : 'slash';
    const launchPitch =
      traj === 'slash_wave'
        ? 1.15
        : traj === 'zigzag_bolt'
          ? 1.35
          : traj === 'ground_eruption'
            ? 0.9
            : traj === 'spiral_homing'
              ? 1.2
              : 1.32;
    const launchVolMult =
      traj === 'slash_wave' ? 0.45 : traj === 'zigzag_bolt' || traj === 'spiral_homing' ? 0.38 : 0.42;

    sfx.playVfxSfx({
      builtin: launchBuiltin,
      volume: Math.max(0.15, (preset.sfxVolume ?? 0.85) * launchVolMult),
      pitch: launchPitch,
      forcePreview,
    });
  }

  if (preset.useTimeline && preset.frames && preset.frames.length > 0) {
    const defaultFrameMs = Math.round(
      1000 / Math.max(4, Math.min(60, preset.fps || 15))
    );
    let cursorMs = travelMs;
    let hasFrameSfx = false;

    for (const frame of preset.frames) {
      const hasThisSfx =
        Boolean(frame.sfxUrl) ||
        (Boolean(frame.sfxBuiltin) && frame.sfxBuiltin !== 'none');

      if (hasThisSfx) {
        hasFrameSfx = true;
        const delay = cursorMs;
        const tid = window.setTimeout(() => {
          sfx.playVfxSfx({
            url: frame.sfxUrl,
            builtin: frame.sfxBuiltin,
            volume: frame.sfxVolume ?? preset.sfxVolume ?? 0.85,
            pitch: frame.sfxPitch ?? preset.sfxPitch ?? 1.0,
            forcePreview,
          });
        }, delay);
        timers.push(tid);
      }

      cursorMs += frame.durationMs ?? defaultFrameMs;
    }

    // Play preset-level SFX as fallback if no frame explicitly defines SFX,
    // or if preset defines an explicit sfxUrl alongside frames without custom URLs.
    if (
      !hasFrameSfx &&
      (preset.sfxUrl || (preset.sfxBuiltin && preset.sfxBuiltin !== 'none'))
    ) {
      const delay = travelMs + Math.max(0, preset.sfxDelayMs ?? 0);
      const tid = window.setTimeout(() => {
        sfx.playVfxSfx({
          url: preset.sfxUrl,
          builtin: preset.sfxBuiltin,
          volume: preset.sfxVolume ?? 0.85,
          pitch: preset.sfxPitch ?? 1.0,
          forcePreview,
        });
      }, delay);
      timers.push(tid);
    }

    return timers;
  }

  if (preset.sfxUrl || (preset.sfxBuiltin && preset.sfxBuiltin !== 'none')) {
    const delay = travelMs + Math.max(0, preset.sfxDelayMs ?? 0);
    if (delay <= 5) {
      sfx.playVfxSfx({
        url: preset.sfxUrl,
        builtin: preset.sfxBuiltin,
        volume: preset.sfxVolume ?? 0.85,
        pitch: preset.sfxPitch ?? 1.0,
        forcePreview,
      });
    } else {
      const tid = window.setTimeout(() => {
        sfx.playVfxSfx({
          url: preset.sfxUrl,
          builtin: preset.sfxBuiltin,
          volume: preset.sfxVolume ?? 0.85,
          pitch: preset.sfxPitch ?? 1.0,
          forcePreview,
        });
      }, delay);
      timers.push(tid);
    }
  }

  return timers;
}
