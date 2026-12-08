import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { FactionDefinition } from '@aetherboard/shared';

interface CardBackViewProps {
  faction?: FactionDefinition;
  className?: string;
  compact?: boolean;
}

/**
 * Renders a faction's customizable card back (`faction.cardBackImageUrl`)
 * with cached-image safety & 2x retry, or a rich Gothic engraving fallback.
 */
export function CardBackView({
  faction,
  className = '',
  compact = false,
}: CardBackViewProps) {
  const themeColor = faction?.themeColor || '#1A1416';
  const accentColor = faction?.accentColor || '#D4A351';
  const backUrl = faction?.cardBackImageUrl ?? '';

  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>(
    backUrl ? 'loading' : 'error'
  );
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const prevUrlRef = useRef<string>(backUrl);

  useEffect(() => {
    if (prevUrlRef.current === backUrl) return;
    prevUrlRef.current = backUrl;
    setRetryCount(0);
    setImgState(backUrl ? 'loading' : 'error');
  }, [backUrl]);

  useEffect(() => {
    if (!backUrl || imgState !== 'error' || retryCount >= 2) return;
    const t = setTimeout(() => {
      setRetryCount((c) => c + 1);
      setImgState('loading');
    }, 700);
    return () => clearTimeout(t);
  }, [backUrl, imgState, retryCount]);

  const resolvedSrc = backUrl
    ? retryCount > 0
      ? `${backUrl}${backUrl.includes('?') ? '&' : '?'}r=${retryCount}`
      : backUrl
    : '';

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && imgState !== 'loaded') {
      setImgState('loaded');
    }
  }, [resolvedSrc, imgState]);

  const initials = (faction?.authorName ?? 'LB')
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-[#141313] select-none ${className}`}
    >
      {/* Gothic Cross-Hatched Faction Back Pattern (Fallback + Underlay) */}
      <div
        className="absolute inset-0 reveal-back-pattern flex flex-col items-center justify-center p-2"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 48%, ${accentColor}30 0%, ${themeColor} 58%, #141313 100%)`,
        }}
      >
        <div
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 flex items-center justify-center shadow-lg bg-[#141313]/75"
          style={{ borderColor: accentColor }}
        >
          {compact ? (
            <span
              className="font-gothic text-sm tracking-wider"
              style={{ color: accentColor }}
            >
              {initials}
            </span>
          ) : (
            <Sparkles className="w-5 h-5" style={{ color: accentColor }} />
          )}
        </div>
        {!compact && (
          <div className="mt-2 text-center">
            <div className="font-gothic text-xs text-[#FFFDF7] truncate max-w-[110px]">
              {faction?.authorName ?? 'Literary Board'}
            </div>
            <div className="text-[8px] font-quill italic text-[#D9D9D9]/70 truncate max-w-[110px]">
              {faction?.universeTitle ?? 'Duel Taktis'}
            </div>
          </div>
        )}
      </div>

      {/* Custom Uploaded Faction Card Back Artwork */}
      {resolvedSrc && imgState !== 'error' && (
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={`Belakang Kartu ${faction?.authorName ?? ''}`}
          loading="eager"
          onLoad={() => setImgState('loaded')}
          onError={() => setImgState('error')}
          className="absolute inset-0 z-[1] w-full h-full object-cover text-transparent"
          draggable={false}
        />
      )}

      {/* Gothic Inset Frame */}
      <div
        className="absolute inset-0 z-10 pointer-events-none rounded-lg border-2"
        style={{ borderColor: accentColor }}
      >
        <div className="absolute inset-1 rounded-[5px] border border-[#FFFDF7]/25" />
      </div>
    </div>
  );
}
