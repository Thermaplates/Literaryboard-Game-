import type { BoardRowKey, GameEvent } from '@aetherboard/shared';

export type CardRemovalFxKind = 'scorch' | 'execute' | 'banish';

export interface VanishedCardGhost {
  id: string;
  uid: string;
  seatId: string;
  row: BoardRowKey;
  name: string;
  artImageUrl?: string;
  kind: CardRemovalFxKind;
}

/**
 * Infers whether removed cards were Scorched (burn), Executed (slash),
 * or Banished (dissolve) based on the triggering server event text.
 */
export function inferRemovalFxKind(event: GameEvent | null): CardRemovalFxKind {
  const text = `${event?.title ?? ''} ${event?.subtitle ?? ''}`.toLowerCase();
  if (
    text.includes('banish') ||
    text.includes('lenyap') ||
    text.includes('lebur') ||
    text.includes('dilenyapkan')
  ) {
    return 'banish';
  }
  if (
    text.includes('scorch') ||
    text.includes('hangus') ||
    text.includes('bakar') ||
    text.includes('sunclair') ||
    text.includes('last stand')
  ) {
    return 'scorch';
  }
  return 'execute';
}

export function CardRemovalGhost({
  ghost,
  compact = false,
}: {
  ghost: VanishedCardGhost;
  compact?: boolean;
}) {
  const sizeClass = compact
    ? 'w-[54px] sm:w-[64px] md:w-[74px]'
    : 'w-[66px] sm:w-[78px] md:w-[88px] lg:w-[96px]';

  const cardFace = (
    <div className="relative w-full h-full rounded-lg overflow-hidden border border-[#A6834B]/70 bg-[#171313]">
      {ghost.artImageUrl ? (
        <img
          src={ghost.artImageUrl}
          alt={ghost.name}
          className="w-full h-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-b from-[#2A1B1A] to-[#121010] flex items-center justify-center p-1 text-center text-[9px] font-bold text-[#FDE68A]">
          {ghost.name}
        </div>
      )}
    </div>
  );

  if (ghost.kind === 'execute') {
    return (
      <div
        className={`pointer-events-none relative shrink-0 aspect-[3/4] ${sizeClass} z-30 select-none`}
      >
        <div className="absolute inset-0 vfx-execute-half-a">{cardFace}</div>
        <div className="absolute inset-0 vfx-execute-half-b">{cardFace}</div>
        {/* Razor-sharp diagonal slash flash */}
        <div className="absolute inset-0 flex items-center justify-center overflow-visible">
          <div className="w-[140%] h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#FFFDF7] to-[#EF4444] shadow-[0_0_12px_#EF4444,0_0_24px_#FFFDF7] vfx-slash-beam" />
        </div>
        <div className="absolute inset-x-0 bottom-1 flex justify-center">
          <span className="rounded bg-[#7F1D1D]/95 border border-[#FCA5A5] px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider text-[#FFFDF7] shadow">
            ⚔ TERPOTONG
          </span>
        </div>
      </div>
    );
  }

  if (ghost.kind === 'banish') {
    return (
      <div
        className={`pointer-events-none relative shrink-0 aspect-[3/4] ${sizeClass} z-30 select-none`}
      >
        <div className="absolute inset-0 vfx-banish-melt">
          {cardFace}
          <div
            className="absolute inset-0 rounded-lg mix-blend-screen"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(192,132,252,0.85), rgba(124,58,237,0.55) 55%, rgba(15,10,28,0.85) 100%)',
            }}
          />
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border-2 border-dashed border-[#C084FC] shadow-[0_0_16px_#A855F7] vfx-banish-ring" />
        </div>
        <div className="absolute inset-x-0 bottom-1 flex justify-center">
          <span className="rounded bg-[#4C1D95]/95 border border-[#D8B4FE] px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider text-[#F5D0FE] shadow">
            ✦ DILEBUR
          </span>
        </div>
      </div>
    );
  }

  // Default: Scorch (Blazing Fire Burn)
  return (
    <div
      className={`pointer-events-none relative shrink-0 aspect-[3/4] ${sizeClass} z-30 select-none`}
    >
      <div className="absolute inset-0 vfx-scorch-card">
        {cardFace}
        <div
          className="absolute inset-0 rounded-lg vfx-scorch-flame mix-blend-screen"
          style={{
            background:
              'linear-gradient(to top, rgba(220,38,38,0.95) 0%, rgba(249,115,22,0.88) 48%, rgba(253,224,71,0.72) 82%, transparent 100%)',
          }}
        />
      </div>
      {/* Rising ember glow */}
      <div
        className="absolute -inset-1 rounded-lg vfx-scorch-flame pointer-events-none"
        style={{
          boxShadow: '0 0 18px rgba(249,115,22,0.85), inset 0 0 14px rgba(253,224,71,0.75)',
        }}
      />
      <div className="absolute inset-x-0 bottom-1 flex justify-center">
        <span className="rounded bg-[#9A3412]/95 border border-[#FDBA74] px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider text-[#FEF3C7] shadow">
          🔥 TERBAKAR
        </span>
      </div>
    </div>
  );
}
