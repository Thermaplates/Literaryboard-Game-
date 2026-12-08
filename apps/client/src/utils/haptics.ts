export function vibrateTap(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(14);
    } catch {
      // Ignore vibration failures in restricted webviews
    }
  }
}

export function vibrateTurn(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([18, 40, 22]);
    } catch {
      // Ignore vibration failures in restricted webviews
    }
  }
}
