import { COSMIC_POWER_THRESHOLD, getElementChain } from './cards.js';
import type {
  ArenaId,
  BoardCard,
  BoardRowKey,
  ClientBoardCard,
  ElementType,
  MechanicsConfig,
  RowScoreBreakdown,
  RowWeatherState,
  SeatBoardState,
  UnitScoreBreakdown,
} from './types.js';

function getArenaBonus(
  power: number,
  rowSlot: BoardRowKey,
  element: ElementType,
  arena: ArenaId,
  cosmic: boolean
): number {
  if (arena === 'front_boost' && rowSlot === 'front') return cosmic ? 35 : 1;
  if (arena === 'back_boost' && rowSlot === 'back') return cosmic ? 35 : 1;
  if (arena === 'underdog' && power <= (cosmic ? 180 : 4)) return cosmic ? 60 : 2;
  if (
    arena === 'abyssal_library' &&
    (element === 'void' ||
      element === 'shadow' ||
      element === 'arcane' ||
      element === 'psychic' ||
      element === 'chaos')
  ) {
    return cosmic ? 55 : 2;
  }
  if (
    arena === 'blood_eclipse' &&
    (element === 'fire' ||
      element === 'blood' ||
      element === 'flesh' ||
      element === 'venom')
  ) {
    return cosmic ? 55 : 2;
  }
  if (
    arena === 'clockwork_citadel' &&
    (element === 'steel' ||
      element === 'clockwork' ||
      element === 'earth' ||
      element === 'gravity')
  ) {
    return cosmic ? 55 : 2;
  }
  if (
    arena === 'celestial_shrine' &&
    (element === 'aether' ||
      element === 'storm' ||
      element === 'frost' ||
      element === 'wind' ||
      element === 'water' ||
      element === 'nature' ||
      element === 'sound')
  ) {
    return cosmic ? 55 : 2;
  }
  return 0;
}

function getWeatherBonus(
  weather: RowWeatherState | null,
  element: ElementType,
  cosmic: boolean
): number {
  if (!weather) return 0;
  switch (weather.type) {
    case 'rally':
      return cosmic ? 55 : 2;
    case 'frost':
      return cosmic ? -55 : -2;
    case 'eclipse':
      if (
        element === 'shadow' ||
        element === 'void' ||
        element === 'blood' ||
        element === 'psychic' ||
        element === 'gravity' ||
        element === 'chaos'
      ) {
        return cosmic ? 70 : 2;
      }
      if (
        element === 'fire' ||
        element === 'flesh' ||
        element === 'aether' ||
        element === 'nature' ||
        element === 'water' ||
        element === 'wind'
      ) {
        return cosmic ? -70 : -2;
      }
      return 0;
    case 'bloodmoon':
      return cosmic ? 85 : 3;
    case 'corrosion':
    case 'storm':
      return 0;
  }
}

function isHiddenCard(card: BoardCard | ClientBoardCard): boolean {
  return card.faceDown === true;
}

/**
 * Computes deterministic unit and row score breakdowns following cards_and_rules.md section 3
 * plus dynamic weather effects (frost, rally, eclipse, bloodmoon, corrosion, storm).
 */
export function computeRowBreakdown(
  rowCards: ReadonlyArray<BoardCard | ClientBoardCard>,
  rowSlot: BoardRowKey,
  weather: RowWeatherState | null,
  arena: ArenaId,
  mechanics: MechanicsConfig,
  forceCosmic = false
): RowScoreBreakdown {
  const cosmic =
    forceCosmic ||
    rowCards.some(
      (c) => !isHiddenCard(c) && (c as BoardCard).power >= COSMIC_POWER_THRESHOLD
    );
  const units: Record<string, UnitScoreBreakdown> = {};
  const faceUpOrder: string[] = [];
  const overloadEligibleOrder: string[] = [];
  let hasInfinite = false;

  for (let i = 0; i < rowCards.length; i++) {
    const card = rowCards[i];
    if (isHiddenCard(card)) {
      units[card.uid] = {
        uid: card.uid,
        isHidden: true,
        basePower: 0,
        bonus: 0,
        arenaBonus: 0,
        weatherBonus: 0,
        linkBonus: 0,
        overloadPenalty: 0,
        floorClamped: false,
        subtotal: 0,
        total: 0,
        isLinked: false,
        isResonant: false,
        isOverloaded: false,
        isInfinite: false,
      };
      continue;
    }

    const visible = card as BoardCard;
    if (visible.infinitePower) {
      hasInfinite = true;
      units[visible.uid] = {
        uid: visible.uid,
        isHidden: false,
        basePower: 999999,
        bonus: 0,
        arenaBonus: 0,
        weatherBonus: 0,
        linkBonus: 0,
        overloadPenalty: 0,
        floorClamped: false,
        subtotal: 999999,
        total: 999999,
        isLinked: false,
        isResonant: false,
        isOverloaded: false,
        isInfinite: true,
      };
      faceUpOrder.push(visible.uid);
      continue;
    }
    const basePower = visible.power;
    const bonus = visible.permanentBonus + visible.revealBonus;
    const arenaBonus = getArenaBonus(basePower, rowSlot, visible.element, arena, cosmic);
    const rawWeatherBonus = getWeatherBonus(weather, visible.element, cosmic);
    // Temporary Points (TP) shield units from negative weather debuffs
    const weatherBonus =
      rawWeatherBonus < 0 && (visible.tempPower ?? 0) > 0 ? 0 : rawWeatherBonus;

    let linkBonus = 0;
    let isLinked = false;
    let isResonant = false;
    let chainLabel: string | undefined;
    if (mechanics.link) {
      const left = i > 0 ? rowCards[i - 1] : null;
      const right = i < rowCards.length - 1 ? rowCards[i + 1] : null;
      const leftChain =
        left !== null && !isHiddenCard(left)
          ? getElementChain((left as BoardCard).element, visible.element)
          : null;
      const rightChain =
        right !== null && !isHiddenCard(right)
          ? getElementChain((right as BoardCard).element, visible.element)
          : null;

      const bestChain =
        leftChain?.kind === 'link'
          ? leftChain
          : rightChain?.kind === 'link'
            ? rightChain
            : leftChain ?? rightChain;

      if (bestChain) {
        linkBonus =
          bestChain.kind === 'link'
            ? cosmic
              ? 50
              : bestChain.bonus
            : cosmic
              ? 35
              : bestChain.bonus;
        isLinked = bestChain.kind === 'link';
        isResonant = bestChain.kind === 'resonance';
        chainLabel = bestChain.label;
      }
    }

    const rawSubtotal = basePower + bonus + arenaBonus + weatherBonus + linkBonus;
    const subtotal = Math.max(1, rawSubtotal);
    const floorClamped = rawSubtotal < 1;

    units[visible.uid] = {
      uid: visible.uid,
      isHidden: false,
      basePower,
      bonus,
      arenaBonus,
      weatherBonus,
      linkBonus,
      overloadPenalty: 0,
      floorClamped,
      subtotal,
      total: subtotal,
      isLinked,
      isResonant,
      chainLabel,
      isOverloaded: false,
    };
    faceUpOrder.push(visible.uid);
    if (!visible.overloadImmune || visible.locked) {
      overloadEligibleOrder.push(visible.uid);
    }
  }

  let rawTotal = 0;
  for (const uid of faceUpOrder) {
    rawTotal += units[uid].subtotal;
  }

  const overloadThreshold =
    weather?.type === 'bloodmoon'
      ? cosmic
        ? 350
        : 14
      : cosmic
        ? 450
        : 18;
  const minOverloadPenalty = cosmic ? 75 : 3;
  const overloadExcess = Math.max(0, rawTotal - overloadThreshold);
  const overloadPenaltyMag = Math.max(
    minOverloadPenalty,
    Math.round(overloadExcess * 0.3)
  );
  const overloadActive = mechanics.overload || weather?.type === 'bloodmoon';

  let overloadTriggered = false;
  let overloadedUid: string | null = null;

  if (
    overloadActive &&
    rawTotal > overloadThreshold &&
    overloadEligibleOrder.length > 0
  ) {
    overloadTriggered = true;
    let bestUid = overloadEligibleOrder[0];
    let bestSubtotal = units[bestUid].subtotal;

    for (let i = 1; i < overloadEligibleOrder.length; i++) {
      const uid = overloadEligibleOrder[i];
      if (units[uid].subtotal > bestSubtotal) {
        bestSubtotal = units[uid].subtotal;
        bestUid = uid;
      }
    }

    overloadedUid = bestUid;
    const target = units[bestUid];
    target.overloadPenalty = -overloadPenaltyMag;
    target.isOverloaded = true;
    const afterPenalty = target.subtotal - overloadPenaltyMag;
    if (afterPenalty < 1) {
      target.total = 1;
      target.floorClamped = true;
    } else {
      target.total = afterPenalty;
    }
  }

  let total = 0;
  for (const uid of faceUpOrder) {
    total += units[uid].total;
  }

  return {
    units,
    rawTotal,
    total: hasInfinite ? 999999 : total,
    overloadTriggered,
    overloadedUid,
    overloadThreshold,
    hasInfinite,
  };
}

export function computeSeatTotal<TCard extends BoardCard | ClientBoardCard>(
  seatBoard: SeatBoardState<TCard>,
  arena: ArenaId,
  mechanics: MechanicsConfig,
  forceCosmic = false
): {
  front: RowScoreBreakdown;
  back: RowScoreBreakdown;
  total: number;
  hasInfinite: boolean;
  isCosmic: boolean;
} {
  const cosmic =
    forceCosmic ||
    seatBoard.front.some(
      (c) => !isHiddenCard(c) && (c as BoardCard).power >= COSMIC_POWER_THRESHOLD
    ) ||
    seatBoard.back.some(
      (c) => !isHiddenCard(c) && (c as BoardCard).power >= COSMIC_POWER_THRESHOLD
    );
  const front = computeRowBreakdown(
    seatBoard.front,
    'front',
    seatBoard.weather.front,
    arena,
    mechanics,
    cosmic
  );
  const back = computeRowBreakdown(
    seatBoard.back,
    'back',
    seatBoard.weather.back,
    arena,
    mechanics,
    cosmic
  );
  const hasInfinite = Boolean(front.hasInfinite || back.hasInfinite);
  return {
    front,
    back,
    total: hasInfinite ? 999999 : front.total + back.total,
    hasInfinite,
    isCosmic: cosmic,
  };
}
