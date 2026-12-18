import { evaluateFormula, type RandomIntFn } from './formula.js';
import type {
  AstraDiceRollRecord,
  AstraDieSides,
  AstraSkillCheckInput,
  AstraSkillCheckResult,
  AstraSkillRank,
  AstraSuccessDegree,
} from './types.js';

export const defaultServerRandomInt: RandomIntFn = (min: number, max: number): number => {
  const span = max - min + 1;
  return min + Math.floor(Math.random() * span);
};

export function getAttributeDie(rank: number): { sides: AstraDieSides; bonus: number } {
  const clamped = Math.max(0, Math.floor(rank));
  if (clamped <= 0) return { sides: 4, bonus: 0 };
  if (clamped <= 2) return { sides: 6, bonus: 0 };
  if (clamped <= 4) return { sides: 8, bonus: 0 };
  if (clamped <= 6) return { sides: 10, bonus: 0 };
  if (clamped <= 8) return { sides: 12, bonus: 0 };
  return { sides: 12, bonus: 1 };
}

export function getSkillDie(rank: AstraSkillRank): AstraDieSides {
  switch (rank) {
    case 'untrained':
      return 4;
    case 'novice':
      return 6;
    case 'adept':
      return 8;
    case 'expert':
      return 10;
    case 'master':
      return 12;
  }
}

export function classifySuccessDegree(total: number, dc: number): AstraSuccessDegree {
  if (total < dc - 10) return 'critical_failure';
  if (total < dc - 5) return 'failure';
  if (total < dc) return 'partial_failure';
  if (total >= dc + 10) return 'critical_success';
  if (total >= dc + 5) return 'great_success';
  return 'success';
}

export function resolveDiceRoll(
  input: {
    rollId: string;
    campaignId: string;
    characterId?: string;
    actorId: string;
    actorName: string;
    formula: string;
    variables?: Record<string, number>;
    label?: string;
    dc?: number;
    visibility?: 'public' | 'gm_only';
    rulesetVersion?: string;
    timestamp?: number;
  },
  rng: RandomIntFn = defaultServerRandomInt
): AstraDiceRollRecord {
  const evalResult = evaluateFormula(input.formula, input.variables ?? {}, rng);

  // Rulebook Section 3.5: Natural 1 & 20 only apply to checks explicitly using a single D20.
  let naturalResult: 'nat1' | 'nat20' | null = null;
  if (
    evalResult.rolls.length === 1 &&
    evalResult.rolls[0].sides === 20 &&
    evalResult.rolls[0].rolls.length === 1
  ) {
    const face = evalResult.rolls[0].rolls[0];
    if (face === 20) naturalResult = 'nat20';
    else if (face === 1) naturalResult = 'nat1';
  }

  const classification =
    typeof input.dc === 'number' && Number.isFinite(input.dc)
      ? classifySuccessDegree(evalResult.total, input.dc)
      : null;

  return {
    id: input.rollId,
    campaignId: input.campaignId,
    characterId: input.characterId,
    actorId: input.actorId,
    actorName: input.actorName,
    formula: evalResult.normalizedFormula,
    rolls: evalResult.rolls,
    modifiers: evalResult.modifiers,
    total: evalResult.total,
    naturalResult,
    classification,
    dc: typeof input.dc === 'number' ? input.dc : null,
    label: input.label,
    visibility: input.visibility ?? 'public',
    rulesetVersion: input.rulesetVersion ?? '1.0.0',
    timestamp: input.timestamp ?? Date.now(),
  };
}

export function resolveSkillCheck(
  input: AstraSkillCheckInput & { rollId: string; timestamp?: number },
  rng: RandomIntFn = defaultServerRandomInt
): AstraSkillCheckResult {
  const attrDie = getAttributeDie(input.attributeRank);
  const skillSides = getSkillDie(input.skillRank);

  // Rulebook Section 3.6: Advantage/Disadvantage applies to primary attribute die by default.
  const firstAttrRoll = rng(1, attrDie.sides);
  let chosenAttrRoll = firstAttrRoll;
  let secondaryAttrRoll: number | undefined;

  if (input.rollMode === 'advantage') {
    secondaryAttrRoll = rng(1, attrDie.sides);
    chosenAttrRoll = Math.max(firstAttrRoll, secondaryAttrRoll);
  } else if (input.rollMode === 'disadvantage') {
    secondaryAttrRoll = rng(1, attrDie.sides);
    chosenAttrRoll = Math.min(firstAttrRoll, secondaryAttrRoll);
  }

  const skillRoll = rng(1, skillSides);
  const totalModifiers = attrDie.bonus + input.modifier;
  const total = chosenAttrRoll + skillRoll + totalModifiers;
  const outcome = classifySuccessDegree(total, input.dc);
  const success = total >= input.dc;

  const attrDieLabel = attrDie.bonus > 0 ? `d${attrDie.sides}+${attrDie.bonus}` : `d${attrDie.sides}`;
  const skillDieLabel = `d${skillSides}`;
  const modSuffix =
    input.modifier > 0 ? `+${input.modifier}` : input.modifier < 0 ? `${input.modifier}` : '';
  const modeTag =
    input.rollMode === 'advantage'
      ? ' [ADV]'
      : input.rollMode === 'disadvantage'
        ? ' [DIS]'
        : '';

  const record: AstraDiceRollRecord = {
    id: input.rollId,
    campaignId: input.campaignId,
    characterId: input.characterId,
    actorId: input.actorId,
    actorName: input.actorName,
    formula: `${input.attribute}(${attrDieLabel}) + ${input.skillName}(${skillDieLabel})${modSuffix}${modeTag}`,
    rolls: [
      {
        notation: `1d${attrDie.sides}`,
        sides: attrDie.sides,
        rolls:
          secondaryAttrRoll !== undefined
            ? [firstAttrRoll, secondaryAttrRoll]
            : [chosenAttrRoll],
      },
      {
        notation: `1d${skillSides}`,
        sides: skillSides,
        rolls: [skillRoll],
      },
    ],
    modifiers: totalModifiers,
    total,
    naturalResult: null,
    classification: outcome,
    dc: input.dc,
    label: `${input.skillName} (${input.attribute}) vs DC ${input.dc}`,
    visibility: input.visibility,
    rulesetVersion: input.rulesetVersion,
    timestamp: input.timestamp ?? Date.now(),
  };

  return {
    success,
    total,
    dc: input.dc,
    outcome,
    details: {
      attributeDie: attrDieLabel,
      attributeRoll: chosenAttrRoll,
      attributeRollSecondary: secondaryAttrRoll,
      attributeBonus: attrDie.bonus,
      skillDie: skillDieLabel,
      skillRoll,
      modifier: input.modifier,
      rollMode: input.rollMode,
    },
    record,
  };
}
