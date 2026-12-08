import { useEffect, useRef, useState } from 'react';
import type { GamePhase } from '@aetherboard/shared';

export type DissolveStage = 'idle' | 'reveal_pause' | 'melting';

/**
 * Delays round_summary / match_over modals right after transitioning from 'playing'
 * so the final played card (or The Null) is clearly visible on the board, followed by
 * a card-melting dissolution animation before showing the win/loss/summary popup.
 */
export function useRoundDissolve(phase: GamePhase) {
  const prevPhaseRef = useRef<GamePhase>(phase);
  const [dissolveStage, setDissolveStage] = useState<DissolveStage>('idle');
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  const skipDissolve = () => {
    clearTimers();
    setDissolveStage('idle');
  };

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (prev === 'playing' && (phase === 'round_summary' || phase === 'match_over')) {
      clearTimers();
      setDissolveStage('reveal_pause');
      const t1 = window.setTimeout(() => {
        setDissolveStage('melting');
      }, 600);
      const t2 = window.setTimeout(() => {
        setDissolveStage('idle');
      }, 2050);
      timersRef.current = [t1, t2];
      return;
    }

    if (phase !== 'round_summary' && phase !== 'match_over') {
      clearTimers();
      setDissolveStage('idle');
    }
  }, [phase]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  return { dissolveStage, skipDissolve };
}
