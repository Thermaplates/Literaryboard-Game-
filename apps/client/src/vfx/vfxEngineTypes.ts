import type { CustomVfxPreset, VfxAnimationStyle } from '@aetherboard/shared';
import type { VfxPoint } from '../champions/vfxPrimitives';

export interface VfxBurstRequest {
  id: string;
  preset: CustomVfxPreset;
  from: VfxPoint;
  targets: VfxPoint[];
  label?: string;
  isUltimate?: boolean;
}
