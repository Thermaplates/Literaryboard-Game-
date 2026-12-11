import { loadGameSettings } from './gameSettings';

export function vibrateTap(): void {
  if (!loadGameSettings().hapticsEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(14);
    } catch {
      // Ignore vibration failures in restricted webviews
    }
  }
}

export function vibrateTurn(): void {
  if (!loadGameSettings().hapticsEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([18, 40, 22]);
    } catch {
      // Ignore vibration failures in restricted webviews
    }
  }
}
