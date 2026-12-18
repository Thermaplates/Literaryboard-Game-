import { evaluateFormula, validateFormula, type RandomIntFn } from './formula.js';
import { defaultServerRandomInt } from './dice.js';
import {
  ASTRA_CLASSES,
  ASTRA_RACES,
  ASTRA_STARTER_ITEMS,
  ASTRA_STARTER_SPELLS,
  ASTRA_STATUS_EFFECTS,
  ASTRA_VILIA_ORIGINS,
  buildDefaultDeckForClass,
} from './presets.js';
import type {
  AstraActiveCondition,
  AstraAttributeKey,
  AstraAttributes,
  AstraCharacter,
  AstraCharacterDraft,
  AstraCombatParticipant,
  AstraContentCatalog,
  AstraDerivedStats,
  AstraEnemyIntent,
  AstraItem,
  AstraMap,
  AstraRuleset,
  AstraSkillRank,
  AstraToken,
} from './types.js';

export function buildAttributeVariables(
  attributes: AstraAttributes,
  level: number
): Record<string, number> {
  return {
    STR: attributes.STR,
    AGI: attributes.AGI,
    VIT: attributes.VIT,
    INT: attributes.INT,
    WIS: attributes.WIS,
    CHA: attributes.CHA,
    LCK: attributes.LCK,
    LEVEL: level,
  };
}

export function getEffectiveAttributes(
  base: AstraAttributes,
  raceId: string,
  catalog?: AstraContentCatalog
): AstraAttributes {
  const races = catalog?.races ?? ASTRA_RACES;
  const race = races.find((r) => r.id === raceId);
  const mod = race?.attributeModifiers ?? {};
  return {
    STR: base.STR + (mod.STR ?? 0),
    AGI: base.AGI + (mod.AGI ?? 0),
    VIT: base.VIT + (mod.VIT ?? 0),
    INT: base.INT + (mod.INT ?? 0),
    WIS: base.WIS + (mod.WIS ?? 0),
    CHA: base.CHA + (mod.CHA ?? 0),
    LCK: base.LCK + (mod.LCK ?? 0),
  };
}

export function calculateDerivedStats(
  attributes: AstraAttributes,
  level: number,
  raceId: string,
  classId: string,
  inventory: AstraItem[],
  conditions: AstraActiveCondition[],
  ruleset: AstraRuleset,
  catalog?: AstraContentCatalog
): AstraDerivedStats {
  const races = catalog?.races ?? ASTRA_RACES;
  const race = races.find((r) => r.id === raceId);
  const vars = buildAttributeVariables(attributes, level);

  // Deterministic formula evaluation (no RNG rolls inside stat formulas)
  const hpEval = evaluateFormula(ruleset.hpFormula, vars, () => 1);
  const mpEval = evaluateFormula(ruleset.mpFormula, vars, () => 1);
  const spEval = evaluateFormula(ruleset.spFormula, vars, () => 1);

  const classMpBonus = classId === 'mage' ? 2 : 0;

  let armorRating = 0;
  if (raceId === 'drakonid') armorRating += 1;
  if (raceId === 'construct') armorRating += 2;

  for (const item of inventory) {
    if (item.equipped && item.armorBonus) {
      armorRating += item.armorBonus;
    }
  }
  const hasShield = inventory.some((i) => i.equipped && i.category === 'shield');
  if (classId === 'warrior' && hasShield) {
    armorRating += 1;
  }

  for (const cond of conditions) {
    const def =
      catalog?.statusEffects.find((s) => s.id === cond.id) ??
      ASTRA_STATUS_EFFECTS[cond.id as keyof typeof ASTRA_STATUS_EFFECTS];
    if (def) {
      armorRating = Math.max(0, armorRating - def.armorPenalty);
    }
  }

  const baseSpeed = race?.baseSpeed ?? 6;
  const agiBonus = Math.floor(attributes.AGI / 3);
  const immobilized = conditions.some(
    (c) => c.id === 'frozen' || c.id === 'stunned'
  );

  return {
    maxHp: Math.max(1, hpEval.total),
    maxMp: Math.max(0, mpEval.total + classMpBonus),
    maxSp: Math.max(1, spEval.total),
    armorRating: Math.max(0, armorRating),
    movementSpeed: immobilized ? 0 : Math.max(2, baseSpeed + agiBonus),
  };
}

export function getDraftAttributePointSum(attributes: AstraAttributes): number {
  const keys: AstraAttributeKey[] = ['STR', 'AGI', 'VIT', 'INT', 'WIS', 'CHA', 'LCK'];
  return keys.reduce((sum, key) => sum + (attributes[key] ?? 0), 0);
}

export function createCharacterFromDraft(
  draft: AstraCharacterDraft,
  ownerId: string,
  ownerName: string,
  ruleset: AstraRuleset,
  id: string,
  now = Date.now(),
  catalog?: AstraContentCatalog
): { ok: true; character: AstraCharacter } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name) {
    return { ok: false, error: 'Nama karakter wajib diisi.' };
  }

  const keys: AstraAttributeKey[] = ['STR', 'AGI', 'VIT', 'INT', 'WIS', 'CHA', 'LCK'];
  for (const k of keys) {
    const val = draft.attributes[k];
    if (!Number.isInteger(val) || val < ruleset.attributeMin || val > ruleset.attributeMax) {
      return {
        ok: false,
        error: `Nilai atribut ${k} harus antara ${ruleset.attributeMin} dan ${ruleset.attributeMax}.`,
      };
    }
  }

  const totalSpent = getDraftAttributePointSum(draft.attributes);
  if (totalSpent > ruleset.startingPointBudget) {
    return {
      ok: false,
      error: `Total poin atribut (${totalSpent}) melebihi batas ruleset (${ruleset.startingPointBudget}).`,
    };
  }

  const races = catalog?.races ?? ASTRA_RACES;
  const classes = catalog?.classes ?? ASTRA_CLASSES;
  const origins = catalog?.origins ?? ASTRA_VILIA_ORIGINS;
  const itemsPool = catalog?.items ?? Object.values(ASTRA_STARTER_ITEMS);
  const spellsPool = catalog?.spells ?? Object.values(ASTRA_STARTER_SPELLS);

  const race = races.find((r) => r.id === draft.raceId) ?? races[0] ?? ASTRA_RACES[0];
  const cls = classes.find((c) => c.id === draft.classId) ?? classes[0] ?? ASTRA_CLASSES[0];
  const origin = origins.find((o) => o.id === draft.originId) ?? origins[0] ?? ASTRA_VILIA_ORIGINS[0];

  const effectiveAttrs = getEffectiveAttributes(draft.attributes, race.id, catalog);

  const skills: Record<string, AstraSkillRank> = {};
  for (const skillId of cls.startingSkills) {
    skills[skillId] = 'novice';
  }
  if (origin.bonusSkillId) {
    skills[origin.bonusSkillId] =
      skills[origin.bonusSkillId] === 'novice' ? 'adept' : 'novice';
  }
  for (const pickedId of draft.chosenSkills.slice(0, 3)) {
    if (skills[pickedId] === 'novice') skills[pickedId] = 'adept';
    else if (!skills[pickedId]) skills[pickedId] = 'novice';
  }

  const equipIds =
    draft.chosenEquipmentIds.length > 0
      ? draft.chosenEquipmentIds
      : cls.startingEquipmentIds;
  const inventory: AstraItem[] = equipIds
    .map((itemId) => itemsPool.find((i) => i.id === itemId))
    .filter((item): item is AstraItem => Boolean(item))
    .map((item) => ({ ...item }));

  // Add origin relic
  if (origin.startingRelicName) {
    inventory.push({
      id: `relic_${origin.id}`,
      name: origin.startingRelicName,
      category: 'accessory',
      rarity: 'rare',
      weight: 0.5,
      durability: 100,
      specialEffect: origin.startingRelicDesc,
      quantity: 1,
      equipped: true,
    });
  }

  const spells = cls.startingSpellIds
    .map((sid) => spellsPool.find((s) => s.id === sid))
    .filter((sp): sp is NonNullable<typeof sp> => Boolean(sp))
    .map((s) => ({ ...s }));

  const derived = calculateDerivedStats(
    effectiveAttrs,
    1,
    race.id,
    cls.id,
    inventory,
    [],
    ruleset,
    catalog
  );

  const character: AstraCharacter = {
    id,
    ownerId,
    ownerName,
    name,
    portraitUrl: draft.portraitUrl ?? '',
    portraitColor: draft.portraitColor ?? '#C59B43',
    raceId: race.id,
    classId: cls.id,
    originId: origin.id,
    background: draft.background.trim() || origin.name,
    biography: draft.biography.trim(),
    personality: draft.personality.trim(),
    level: 1,
    experience: 0,
    attributes: effectiveAttrs,
    skills,
    hp: derived.maxHp,
    mp: derived.maxMp,
    sp: derived.maxSp,
    derived,
    inventory,
    spells,
    battleDeckIds: buildDefaultDeckForClass(cls.id, catalog?.battleCards),
    conditions: [],
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, character };
}

export function resolveInitiative(
  agiRank: number,
  rng: RandomIntFn = defaultServerRandomInt
): { roll: number; total: number } {
  const roll = rng(1, 20);
  return { roll, total: roll + agiRank };
}

export function calculateDamage(
  weaponFormula: string,
  variables: Record<string, number>,
  targetArmor: number,
  targetDefending: boolean,
  rng: RandomIntFn = defaultServerRandomInt
): { rawDamage: number; mitigated: number; finalDamage: number; rolls: { notation: string; sides: number; rolls: number[] }[] } {
  const evalResult = evaluateFormula(weaponFormula, variables, rng);
  const rawDamage = Math.max(1, evalResult.total);
  const defense = Math.max(0, targetArmor) + (targetDefending ? 2 : 0);
  const finalDamage = Math.max(1, rawDamage - defense);
  return {
    rawDamage,
    mitigated: Math.max(0, rawDamage - finalDamage),
    finalDamage,
    rolls: evalResult.rolls,
  };
}

export function validateTokenMovement(
  map: AstraMap,
  token: AstraToken,
  toX: number,
  toY: number,
  isGm: boolean,
  combatActive: boolean
): { ok: boolean; snappedX: number; snappedY: number; distanceSteps: number; error?: string } {
  if (!Number.isFinite(toX) || !Number.isFinite(toY)) {
    return { ok: false, snappedX: token.x, snappedY: token.y, distanceSteps: 0, error: 'Koordinat tujuan tidak valid.' };
  }

  if (map.movementMode === 'grid') {
    const gx = Math.max(0, Math.min(map.gridCols - 1, Math.round(toX)));
    const gy = Math.max(0, Math.min(map.gridRows - 1, Math.round(toY)));
    const distanceSteps = Math.max(Math.abs(gx - token.x), Math.abs(gy - token.y));

    if (!isGm && combatActive) {
      const blocked = token.conditions.some((c) => c.id === 'frozen' || c.id === 'stunned');
      if (blocked) {
        return { ok: false, snappedX: token.x, snappedY: token.y, distanceSteps, error: 'Token tidak dapat bergerak karena status Frozen/Stunned.' };
      }
      if (distanceSteps > token.movementSpeed) {
        return {
          ok: false,
          snappedX: token.x,
          snappedY: token.y,
          distanceSteps,
          error: `Jarak langkah (${distanceSteps}) melebihi Movement Speed (${token.movementSpeed}).`,
        };
      }
    }
    return { ok: true, snappedX: gx, snappedY: gy, distanceSteps };
  }

  // Free movement uses normalized percentage coordinates (0..100)
  const fx = Math.max(2, Math.min(98, Number(toX.toFixed(2))));
  const fy = Math.max(2, Math.min(98, Number(toY.toFixed(2))));
  const distPct = Math.hypot(fx - token.x, fy - token.y);
  const distanceSteps = Math.round(distPct / 5);

  if (!isGm && combatActive) {
    const blocked = token.conditions.some((c) => c.id === 'frozen' || c.id === 'stunned');
    if (blocked) {
      return { ok: false, snappedX: token.x, snappedY: token.y, distanceSteps, error: 'Token tidak dapat bergerak karena status Frozen/Stunned.' };
    }
    const maxPct = Math.max(10, token.movementSpeed * 6);
    if (distPct > maxPct) {
      return {
        ok: false,
        snappedX: token.x,
        snappedY: token.y,
        distanceSteps,
        error: `Jarak gerak (${distanceSteps} langkah) melebihi Movement Speed (${token.movementSpeed}).`,
      };
    }
  }

  return { ok: true, snappedX: fx, snappedY: fy, distanceSteps };
}

export function resolveDeathSave(
  participant: AstraCombatParticipant,
  ruleset: AstraRuleset,
  rng: RandomIntFn = defaultServerRandomInt
): {
  roll: number;
  success: boolean;
  stabilized: boolean;
  died: boolean;
  successes: number;
  failures: number;
} {
  const roll = rng(1, 20);
  let successes = participant.deathSaveSuccesses;
  let failures = participant.deathSaveFailures;
  const success = roll >= 10;

  if (roll === 20) {
    return {
      roll,
      success: true,
      stabilized: true,
      died: false,
      successes: 3,
      failures,
    };
  }

  if (roll === 1) {
    failures += 2;
  } else if (success) {
    successes += 1;
  } else {
    failures += 1;
  }

  const stabilized = successes >= 3;
  const died = ruleset.permadeath && failures >= ruleset.deathSaveFailureLimit;

  return {
    roll,
    success,
    stabilized,
    died,
    successes,
    failures,
  };
}

export function validateRuleset(ruleset: AstraRuleset): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!ruleset.name || !ruleset.name.trim()) {
    errors.push('Nama ruleset wajib diisi.');
  }
  if (!ruleset.version || !/^\d+\.\d+\.\d+$/.test(ruleset.version)) {
    errors.push('Versi ruleset harus berformat semver (contoh: 1.0.0).');
  }
  if (ruleset.attributeMin < 0 || ruleset.attributeMax > 20 || ruleset.attributeMax < ruleset.attributeMin) {
    errors.push('Rentang atribut harus valid (0 <= min <= max <= 20).');
  }
  if (ruleset.startingPointBudget < 0 || ruleset.startingPointBudget > 100) {
    errors.push('Starting point budget harus antara 0 dan 100.');
  }
  if (ruleset.actionPointsPerTurn < 1 || ruleset.actionPointsPerTurn > 6) {
    errors.push('Action Points per giliran harus antara 1 dan 6.');
  }
  if (ruleset.deathSaveFailureLimit < 1 || ruleset.deathSaveFailureLimit > 6) {
    errors.push('Batas gagal Death Save harus antara 1 dan 6.');
  }

  const formulas: Array<[string, string]> = [
    ['hpFormula', ruleset.hpFormula],
    ['mpFormula', ruleset.mpFormula],
    ['spFormula', ruleset.spFormula],
    ['initiativeFormula', ruleset.initiativeFormula],
  ];
  for (const [label, formula] of formulas) {
    const check = validateFormula(formula);
    if (!check.valid) {
      errors.push(`${label}: ${check.error ?? 'Formula tidak valid.'}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateAstraCatalog(catalog: AstraContentCatalog): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!catalog || typeof catalog !== 'object') {
    return { valid: false, errors: ['Katalog ASTRA tidak valid.'] };
  }
  if (!Array.isArray(catalog.rulesets) || catalog.rulesets.length === 0) {
    errors.push('Minimal harus ada 1 Ruleset.');
  } else {
    for (const r of catalog.rulesets) {
      const check = validateRuleset(r);
      if (!check.valid) {
        errors.push(`Ruleset "${r.name || r.id}": ${check.errors.join(', ')}`);
      }
    }
  }
  if (!Array.isArray(catalog.races) || catalog.races.length === 0) {
    errors.push('Minimal harus ada 1 Ras.');
  }
  if (!Array.isArray(catalog.classes) || catalog.classes.length === 0) {
    errors.push('Minimal harus ada 1 Kelas.');
  } else {
    for (const c of catalog.classes) {
      if (c.activeAbility?.formula) {
        const f = validateFormula(c.activeAbility.formula);
        if (!f.valid) errors.push(`Kelas "${c.name}" active formula: ${f.error}`);
      }
    }
  }
  if (!Array.isArray(catalog.skills) || catalog.skills.length === 0) {
    errors.push('Minimal harus ada 1 Skill.');
  }
  for (const item of catalog.items ?? []) {
    if (item.damageFormula) {
      const f = validateFormula(item.damageFormula);
      if (!f.valid) errors.push(`Item "${item.name}" damageFormula: ${f.error}`);
    }
    if (item.healFormula) {
      const f = validateFormula(item.healFormula);
      if (!f.valid) errors.push(`Item "${item.name}" healFormula: ${f.error}`);
    }
  }
  for (const sp of catalog.spells ?? []) {
    if (sp.damageFormula) {
      const f = validateFormula(sp.damageFormula);
      if (!f.valid) errors.push(`Spell "${sp.name}" damageFormula: ${f.error}`);
    }
    if (sp.healFormula) {
      const f = validateFormula(sp.healFormula);
      if (!f.valid) errors.push(`Spell "${sp.name}" healFormula: ${f.error}`);
    }
  }
  for (const cr of catalog.creatures ?? []) {
    if (cr.attackFormula) {
      const f = validateFormula(cr.attackFormula);
      if (!f.valid) errors.push(`Creature "${cr.name}" attackFormula: ${f.error}`);
    }
  }
  for (const card of catalog.battleCards ?? []) {
    if (card.damageFormula) {
      const f = validateFormula(card.damageFormula);
      if (!f.valid) errors.push(`Kartu "${card.name}" damageFormula: ${f.error}`);
    }
    if (card.blockFormula) {
      const f = validateFormula(card.blockFormula);
      if (!f.valid) errors.push(`Kartu "${card.name}" blockFormula: ${f.error}`);
    }
    if (card.healFormula) {
      const f = validateFormula(card.healFormula);
      if (!f.valid) errors.push(`Kartu "${card.name}" healFormula: ${f.error}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function generateEnemyIntent(
  token: Pick<AstraToken, 'attackFormula' | 'armorRating' | 'name'>,
  round: number,
  rng: RandomIntFn = defaultServerRandomInt
): AstraEnemyIntent {
  const formula = token.attackFormula || '1d8+2';
  const rollMode = (round + rng(0, 3)) % 4;
  if (rollMode === 2) {
    const blockAmt = Math.max(4, token.armorRating * 2 + rng(3, 6));
    return {
      type: 'defend',
      label: 'Siaga Bertahan',
      blockAmount: blockAmt,
      previewValue: blockAmt,
    };
  }
  if (rollMode === 3) {
    const sample = evaluateFormula(formula, { STR: 2, AGI: 2 }, () => 4).total;
    return {
      type: 'aoe_attack',
      label: 'Serangan Area',
      formula,
      previewValue: Math.max(2, Math.round(sample * 0.75)),
    };
  }
  const sample = evaluateFormula(formula, { STR: 2, AGI: 2 }, () => 4).total;
  return {
    type: 'attack',
    label: 'Serang Hero',
    formula,
    previewValue: Math.max(2, sample),
  };
}
