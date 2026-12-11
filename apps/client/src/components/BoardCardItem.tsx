import { Crosshair, EyeOff, Zap } from 'lucide-react';
import {
  findCardInFactions,
  type ClientBoardCard,
  type FactionDefinition,
  type UnitScoreBreakdown,
} from '@aetherboard/shared';
import { CardBackView } from './CardBackView';
import { CardView } from './CardView';

export interface CombatFloatEntry {
  id: string;
  text: string;
  tone: 'dmg' | 'buff' | 'shield' | 'bounty';
}

interface BoardCardItemProps {
  card: ClientBoardCard;
  factionsSnapshot: Record<string, FactionDefinition>;
  breakdown?: UnitScoreBreakdown;
  combatFloats?: CombatFloatEntry[];
  highlighted?: boolean;
  canChallenge?: boolean;
  canActivateOrder?: boolean;
  targetable?: boolean;
  onTargetClick?: (card: ClientBoardCard) => void;
  onNonTargetClick?: (card: ClientBoardCard) => void;
  onChallengeClick?: (card: ClientBoardCard) => void;
  onActivateOrder?: (cardUid: string) => void;
  inspected?: boolean;
  isEnemy?: boolean;
  ownerFaction?: FactionDefinition;
  fxEnabled?: boolean;
  onInspect?: (
    card: ClientBoardCard,
    breakdown?: UnitScoreBreakdown,
    openMobileDrawer?: boolean
  ) => void;
}

export function BoardCardItem({
  card,
  factionsSnapshot,
  breakdown,
  combatFloats = [],
  highlighted = false,
  canChallenge = false,
  canActivateOrder = false,
  targetable = false,
  onTargetClick,
  onNonTargetClick,
  onChallengeClick,
  onActivateOrder,
  inspected = false,
  isEnemy = false,
  ownerFaction,
  fxEnabled = true,
  onInspect,
}: BoardCardItemProps) {
  const placeAnim = fxEnabled
    ? isEnemy
      ? 'animate-card-place-enemy'
      : 'animate-card-place-own'
    : '';

  if ('hidden' in card && card.hidden) {
    return (
      <div
        data-card-uid={card.uid}
        onMouseEnter={() => onInspect?.(card, breakdown, false)}
        onClick={(e) => {
          e.stopPropagation();
          if (canChallenge && onChallengeClick) {
            onChallengeClick(card);
          } else {
            onInspect?.(card, breakdown, true);
          }
        }}
        className={`relative board-card-size shrink-0 aspect-[3/4] rounded-lg overflow-hidden bg-[#141313] border transition select-none ${placeAnim} ${
          highlighted
            ? 'border-[#A6834B] ring-2 ring-[#A6834B]/60'
            : inspected
              ? 'border-[#FFFDF7] ring-1 ring-[#FFFDF7]'
              : 'border-[#7E2422]'
        } cursor-pointer`}
      >
        <CardBackView
          faction={ownerFaction}
          compact
          className="absolute inset-0 z-0"
        />

        <div className="relative z-10 h-full w-full p-1.5 bg-[#141313]/60 flex flex-col justify-between">
          <div className="h-5 bg-[#1E1A1A]/90 border border-[#551414] clip-lancet-arch flex items-center justify-between px-1.5 pt-0.5">
            <EyeOff className="w-2.5 h-2.5 text-[#D9D9D9]" />
            <span className="font-gothic text-xs text-[#7E2422]">?</span>
          </div>

          <div className="text-center my-0.5 bg-[#141313]/80 rounded px-1 py-0.5">
            <div className="font-quill italic text-[9px] text-[#D9D9D9]/90">
              Phantom
            </div>
            <div className="text-[10px] font-semibold text-[#FFFDF7] leading-tight">
              {card.claim === 'strong' ? '≥6' : '≤5'}
            </div>
          </div>

          {canChallenge ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChallengeClick?.(card);
              }}
              className="w-full rounded bg-[#7E2422] hover:bg-[#551414] text-[#FFFDF7] font-semibold text-[9px] py-0.5 transition cursor-pointer shadow"
            >
              Tantang!
            </button>
          ) : (
            <div className="text-[8px] text-center text-[#D9D9D9]/80 uppercase tracking-wider bg-[#141313]/75 rounded py-0.5">
              Tertutup
            </div>
          )}
        </div>
      </div>
    );
  }

  const resolved = findCardInFactions(
    factionsSnapshot,
    card.cardId,
    card.factionId
  );
  if (!resolved) return null;

  const isLinked = Boolean(breakdown?.isLinked);
  const isResonant = Boolean(breakdown?.isResonant) && !isLinked;
  const isOverloaded = Boolean(breakdown?.isOverloaded);
  const hasScar = card.bonusHistory.some((b) => b.label.startsWith('Jejak'));

  const bonusTags: Array<{
    label: string;
    tone: 'moss' | 'carmine' | 'brass' | 'dark';
  }> = [];
  if (hasScar) bonusTags.push({ label: 'SCAR', tone: 'brass' });
  if (card.revealBonus > 0) {
    bonusTags.push({ label: `+${card.revealBonus}`, tone: 'dark' });
  }
  if (card.faceDown) {
    bonusTags.push({
      label: card.claim === 'strong' ? '≥6' : '≤5',
      tone: 'carmine',
    });
  }

  return (
    <div
      data-card-uid={card.uid}
      onMouseEnter={() => onInspect?.(card, breakdown, false)}
      onClick={(e) => {
        e.stopPropagation();
        if (targetable && onTargetClick) {
          onTargetClick(card);
        } else {
          onNonTargetClick?.(card);
          onInspect?.(card, breakdown, true);
        }
      }}
      className={`relative board-card-size shrink-0 rounded-lg cursor-pointer transition ${placeAnim} ${
        targetable
          ? 'ring-2 ring-[#7E2422] hover:ring-[#FFFDF7] hover:-translate-y-1 animate-overload'
          : !card.faceDown && !card.locked && card.taunt
            ? 'ring-2 ring-[#F59E0B] taunt-card-ring'
            : isOverloaded
              ? 'ring-2 ring-[#7E2422] animate-overload'
              : highlighted
                ? 'ring-2 ring-[#A6834B]'
                : inspected
                  ? 'ring-2 ring-[#FFFDF7]'
                  : isLinked
                    ? 'ring-2 ring-[#4B6352]'
                    : isResonant
                      ? 'ring-2 ring-[#A6834B]/80'
                      : ''
      } ${card.faceDown ? 'opacity-85 ring-2 ring-[#7E2422]/80' : ''}`}
    >
      <CardView
        card={resolved.card}
        faction={resolved.faction}
        effectivePower={card.faceDown ? 0 : breakdown?.total ?? card.power}
        breakdown={breakdown}
        armor={card.faceDown ? 0 : card.armor}
        shield={card.faceDown ? false : card.shield}
        resilient={card.faceDown ? false : card.resilient}
        resilientRoundsLeft={card.faceDown ? undefined : card.resilientRoundsLeft}
        chaosMode={card.faceDown ? false : card.chaosMode}
        immune={card.faceDown ? false : card.immune}
        overloadImmune={card.faceDown ? false : card.overloadImmune}
        taunt={card.faceDown ? false : card.taunt}
        tempPower={card.faceDown ? 0 : card.tempPower}
        locked={card.faceDown ? false : card.locked}
        bounty={card.faceDown ? false : card.bounty}
        orderReady={card.faceDown ? false : card.orderReady}
        orderUsed={card.faceDown ? false : card.orderUsed}
        enableHologram={false}
        fxEnabled={fxEnabled}
        bonusTags={bonusTags}
        compact
      />

      {canActivateOrder && onActivateOrder && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onActivateOrder(card.uid);
          }}
          className="absolute inset-x-1 top-6 z-30 rounded bg-[#D4A351] hover:bg-[#FFFDF7] text-[#141313] font-bold text-[9px] py-0.5 px-1 inline-flex items-center justify-center gap-0.5 shadow-lg border border-[#141313] cursor-pointer animate-pulse"
          title="Aktifkan skill Order tanpa menghabiskan giliran kartu"
        >
          <Zap className="w-2.5 h-2.5 fill-current" />
          <span>Order</span>
        </button>
      )}

      {targetable && (
        <div className="absolute inset-0 z-30 rounded-lg bg-[#7E2422]/25 flex items-center justify-center pointer-events-none">
          <div className="rounded-full bg-[#7E2422] p-1 text-[#FFFDF7] shadow-lg">
            <Crosshair className="w-4 h-4" />
          </div>
        </div>
      )}

      {combatFloats.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 -top-1 z-40 flex flex-col items-center gap-0.5">
          {combatFloats.map((cf) => (
            <span
              key={cf.id}
              className={`animate-combat-pop font-mono font-extrabold text-[11px] px-1.5 py-0.5 rounded-full shadow-lg border whitespace-nowrap ${
                cf.tone === 'dmg'
                  ? 'bg-[#7E2422] border-[#FCA5A5] text-[#FFFDF7]'
                  : cf.tone === 'buff'
                    ? 'bg-[#166534] border-[#86EFAC] text-[#FFFDF7]'
                    : cf.tone === 'shield'
                      ? 'bg-[#0369A1] border-[#7DD3FC] text-[#FFFDF7]'
                      : 'bg-[#A6834B] border-[#FDE68A] text-[#141313]'
              }`}
            >
              {cf.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
