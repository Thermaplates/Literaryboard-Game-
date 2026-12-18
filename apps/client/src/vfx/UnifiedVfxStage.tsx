import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GraphicsQuality } from '../utils/gameSettings';
import type { VfxBurstRequest } from './vfxEngineTypes';
import { UnifiedVfxCanvas2D } from './UnifiedVfxCanvas2D';
import { scheduleBurstSfx } from './vfxAudioRunner';

const LazyUnifiedVfxPixi = lazy(() => import('./UnifiedVfxPixi'));

interface UnifiedVfxStageProps {
  bursts: VfxBurstRequest[];
  graphicsQuality: GraphicsQuality;
  containerMode?: 'fixed' | 'absolute';
  className?: string;
  forceAudioPreview?: boolean;
  muteAudio?: boolean;
  clearKey?: number;
}

export function UnifiedVfxStage({
  bursts,
  graphicsQuality,
  containerMode = 'fixed',
  className = '',
  forceAudioPreview = false,
  muteAudio = false,
  clearKey,
}: UnifiedVfxStageProps) {
  const [pixiFailed, setPixiFailed] = useState(false);
  const seenAudioIdsRef = useRef<Set<string>>(new Set());
  const audioTimersRef = useRef<number[]>([]);

  const handlePixiFallback = useCallback(() => {
    setPixiFailed(true);
  }, []);

  useEffect(() => {
    if (graphicsQuality === 'full') {
      setPixiFailed(false);
    }
  }, [graphicsQuality]);

  useEffect(() => {
    return () => {
      for (const tid of audioTimersRef.current) {
        window.clearTimeout(tid);
      }
      audioTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!clearKey) return;
    for (const tid of audioTimersRef.current) {
      window.clearTimeout(tid);
    }
    audioTimersRef.current = [];
  }, [clearKey]);

  useEffect(() => {
    if (muteAudio) return;
    for (const burst of bursts) {
      if (seenAudioIdsRef.current.has(burst.id)) continue;
      seenAudioIdsRef.current.add(burst.id);
      if (seenAudioIdsRef.current.size > 200) {
        const first = seenAudioIdsRef.current.values().next().value;
        if (first) seenAudioIdsRef.current.delete(first);
      }
      const timers = scheduleBurstSfx(burst, { forcePreview: forceAudioPreview });
      if (timers.length > 0) {
        audioTimersRef.current.push(...timers);
      }
    }
  }, [bursts, forceAudioPreview, muteAudio]);

  const usePixi = graphicsQuality === 'full' && !pixiFailed;
  const resolvedClass = className || (containerMode === 'fixed' ? 'z-[45]' : '');

  const stageEl = usePixi ? (
    <Suspense
      fallback={
        <UnifiedVfxCanvas2D
          bursts={bursts}
          quality="medium"
          containerMode={containerMode}
          className={resolvedClass}
          clearKey={clearKey}
        />
      }
    >
      <LazyUnifiedVfxPixi
        bursts={bursts}
        onFallback={handlePixiFallback}
        containerMode={containerMode}
        className={resolvedClass}
        clearKey={clearKey}
      />
    </Suspense>
  ) : (
    <UnifiedVfxCanvas2D
      bursts={bursts}
      quality={graphicsQuality === 'medium' ? 'medium' : 'low'}
      containerMode={containerMode}
      className={resolvedClass}
      clearKey={clearKey}
    />
  );

  if (containerMode === 'fixed' && typeof document !== 'undefined') {
    return createPortal(stageEl, document.body);
  }

  return stageEl;
}
