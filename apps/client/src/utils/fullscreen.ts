export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenElement);
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window
  );
}

export type ScreenOrientationMode = 'portrait' | 'landscape';

export function getScreenOrientationMode(): ScreenOrientationMode {
  if (typeof window === 'undefined') return 'landscape';
  if (
    typeof screen !== 'undefined' &&
    screen.orientation?.type.startsWith('portrait')
  ) {
    return 'portrait';
  }
  if (
    typeof screen !== 'undefined' &&
    screen.orientation?.type.startsWith('landscape')
  ) {
    return 'landscape';
  }
  return window.matchMedia('(orientation: portrait)').matches
    ? 'portrait'
    : 'landscape';
}

export async function enterFullscreenOrientation(
  targetOrientation: ScreenOrientationMode
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) {
    try {
      await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    } catch {
      // Some mobile browsers do not support document fullscreen.
    }
  }

  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: ScreenOrientationMode) => Promise<void>;
  };
  if (orientation?.lock) {
    try {
      await orientation.lock(targetOrientation);
      return true;
    } catch {
      // Orientation locking may be unavailable or require a supported device mode.
    }
  }

  return getScreenOrientationMode() === targetOrientation;
}

export async function enterFullscreenLandscape(): Promise<boolean> {
  return enterFullscreenOrientation('landscape');
}

export async function exitFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      unlock?: () => void;
    };
    orientation?.unlock?.();
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // ignore
  }
}
