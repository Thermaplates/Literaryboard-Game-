import { useEffect, useState } from 'react';
import { Monitor, Smartphone, X } from 'lucide-react';
import {
  enterFullscreenOrientation,
  getScreenOrientationMode,
  isTouchDevice,
  type ScreenOrientationMode,
} from '../utils/fullscreen';

export function ScreenOrientationControl() {
  const [message, setMessage] = useState('');
  const [currentOrientation, setCurrentOrientation] = useState(
    getScreenOrientationMode
  );

  useEffect(() => {
    const syncOrientation = () => {
      setCurrentOrientation(getScreenOrientationMode());
    };
    const orientation = screen.orientation;
    orientation?.addEventListener('change', syncOrientation);
    window.addEventListener('resize', syncOrientation);
    return () => {
      orientation?.removeEventListener('change', syncOrientation);
      window.removeEventListener('resize', syncOrientation);
    };
  }, []);

  if (!isTouchDevice()) return null;

  const selectOrientation = async (orientation: ScreenOrientationMode) => {
    const applied = await enterFullscreenOrientation(orientation);
    setCurrentOrientation(getScreenOrientationMode());
    setMessage(
      applied
        ? ''
        : 'Rotasi layar tidak didukung browser ini. Aktifkan rotasi otomatis perangkat dan putar HP.'
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() =>
          void selectOrientation(
            currentOrientation === 'portrait' ? 'landscape' : 'portrait'
          )
        }
        data-keep-menu-open
        className="inline-flex items-center gap-1 rounded-md border border-[#3C3C3C] bg-[#181515] px-1.5 py-1 text-[10px] text-[#D9D9D9] hover:bg-[#2B2222] hover:text-[#FFFDF7]"
        title={`Ganti ke ${currentOrientation === 'portrait' ? 'landscape' : 'portrait'} dan layar penuh`}
        aria-label={`Ganti ke ${currentOrientation === 'portrait' ? 'landscape' : 'portrait'} dan layar penuh`}
      >
        {currentOrientation === 'portrait' ? (
          <Monitor className="h-3.5 w-3.5" />
        ) : (
          <Smartphone className="h-3.5 w-3.5" />
        )}
        {currentOrientation === 'portrait' ? 'Lanskap' : 'Potret'}
      </button>
      {message && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[120] flex w-[min(90vw,24rem)] -translate-x-1/2 items-center gap-2 rounded-lg border border-[#A6834B] bg-[#141313]/95 px-3 py-2 text-xs text-[#FFFDF7] shadow-xl"
        >
          <span className="flex-1 text-center">{message}</span>
          <button
            type="button"
            onClick={() => setMessage('')}
            aria-label="Tutup pesan rotasi layar"
            className="rounded p-1 text-[#D9D9D9] hover:bg-[#3C3C3C]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
