import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTRA_RULESET_PRESETS,
  ASTRA_STARTER_BATTLE_CARDS,
  buildDefaultDeckForClass,
  calculateDamage,
  calculateDerivedStats,
  classifySuccessDegree,
  createCharacterFromDraft,
  evaluateFormula,
  generateEnemyIntent,
  getAttributeDie,
  getSkillDie,
  resolveDeathSave,
  resolveDiceRoll,
  resolveInitiative,
  resolveSkillCheck,
  validateFormula,
  validateRuleset,
  validateTokenMovement,
  type AstraMap,
  type AstraToken,
} from '../index.js';

test('Attribute & Skill die mappings follow ASTRA Rulebook v1.0', () => {
  assert.deepEqual(getAttributeDie(0), { sides: 4, bonus: 0 });
  assert.deepEqual(getAttributeDie(1), { sides: 6, bonus: 0 });
  assert.deepEqual(getAttributeDie(2), { sides: 6, bonus: 0 });
  assert.deepEqual(getAttributeDie(4), { sides: 8, bonus: 0 });
  assert.deepEqual(getAttributeDie(5), { sides: 10, bonus: 0 });
  assert.deepEqual(getAttributeDie(8), { sides: 12, bonus: 0 });
  assert.deepEqual(getAttributeDie(9), { sides: 12, bonus: 1 });
  assert.deepEqual(getAttributeDie(10), { sides: 12, bonus: 1 });

  assert.equal(getSkillDie('untrained'), 4);
  assert.equal(getSkillDie('novice'), 6);
  assert.equal(getSkillDie('adept'), 8);
  assert.equal(getSkillDie('expert'), 10);
  assert.equal(getSkillDie('master'), 12);
});

test('Success degree thresholds classify outcomes accurately', () => {
  assert.equal(classifySuccessDegree(4, 15), 'critical_failure');
  assert.equal(classifySuccessDegree(9, 15), 'failure');
  assert.equal(classifySuccessDegree(14, 15), 'partial_failure');
  assert.equal(classifySuccessDegree(15, 15), 'success');
  assert.equal(classifySuccessDegree(20, 15), 'great_success');
  assert.equal(classifySuccessDegree(25, 15), 'critical_success');
});

test('Restricted formula parser evaluates arithmetic/dice and blocks unsafe code', () => {
  const fixedRng = () => 4;
  const res = evaluateFormula('2d6 + STR + (1d4 * 2)', { STR: 5 }, fixedRng);
  assert.equal(res.total, 8 + 5 + 8);
  assert.equal(res.rolls.length, 2);

  assert.equal(validateFormula('process.exit(1)').valid, false);
  assert.equal(validateFormula('eval("1+1")').valid, false);
  assert.equal(validateFormula('99d20').valid, false);
  assert.equal(validateFormula('1d7').valid, false);
  assert.equal(validateFormula('1d20 + AGI').valid, true);
});

test('Mixed dice skill check supports advantage & disadvantage on attribute die', () => {
  const seqAdv = [3, 9, 6];
  let idxA = 0;
  const adv = resolveSkillCheck(
    {
      rollId: 'r1',
      campaignId: 'c1',
      actorId: 'u1',
      actorName: 'Alden',
      attribute: 'STR',
      attributeRank: 5, // d10
      skillId: 'athletics',
      skillName: 'Athletics',
      skillRank: 'adept', // d8
      dc: 15,
      modifier: 2,
      rollMode: 'advantage',
      visibility: 'public',
      rulesetVersion: '1.0.0',
    },
    () => seqAdv[idxA++]
  );
  assert.equal(adv.details.attributeRoll, 9);
  assert.equal(adv.details.skillRoll, 6);
  assert.equal(adv.total, 17);
  assert.equal(adv.outcome, 'success');

  const seqDis = [8, 2, 4];
  let idxD = 0;
  const dis = resolveSkillCheck(
    {
      rollId: 'r2',
      campaignId: 'c1',
      actorId: 'u1',
      actorName: 'Alden',
      attribute: 'STR',
      attributeRank: 5,
      skillId: 'athletics',
      skillName: 'Athletics',
      skillRank: 'adept',
      dc: 15,
      modifier: 0,
      rollMode: 'disadvantage',
      visibility: 'public',
      rulesetVersion: '1.0.0',
    },
    () => seqDis[idxD++]
  );
  assert.equal(dis.details.attributeRoll, 2);
  assert.equal(dis.total, 6);
  assert.equal(dis.outcome, 'failure');
});

test('Natural 1 and Natural 20 only trigger on single d20 checks', () => {
  const nat20 = resolveDiceRoll(
    {
      rollId: 'd20-1',
      campaignId: 'c1',
      actorId: 'u1',
      actorName: 'GM',
      formula: '1d20+2',
    },
    () => 20
  );
  assert.equal(nat20.naturalResult, 'nat20');

  const d10 = resolveDiceRoll(
    {
      rollId: 'd10-1',
      campaignId: 'c1',
      actorId: 'u1',
      actorName: 'GM',
      formula: '1d10',
    },
    () => 1
  );
  assert.equal(d10.naturalResult, null);
});

test('Character creation validates budget and computes Rulebook v1.0 derived stats', () => {
  const ruleset = ASTRA_RULESET_PRESETS.astra_core;
  const created = createCharacterFromDraft(
    {
      name: 'Kaelen Vane',
      raceId: 'human', // +1 CHA, +1 LCK
      classId: 'warrior',
      originId: 'legion_knights',
      background: 'Benteng Sekutu',
      biography: 'Ksatria pengembara',
      personality: 'Teguh',
      attributes: { STR: 4, AGI: 3, VIT: 4, INT: 2, WIS: 2, CHA: 3, LCK: 2 }, // sum = 20
      chosenSkills: ['athletics', 'endurance'],
      chosenEquipmentIds: ['iron_longsword', 'kite_shield', 'chainmail_coat'],
    },
    'owner_1',
    'PlayerOne',
    ruleset,
    'char_1'
  );
  assert.equal(created.ok, true);
  if (created.ok) {
    // HP = 20 + VIT(4)*5 = 40; MP = 10 + INT(2)*3 = 16; SP = 10 + 2*(4+4) = 26
    assert.equal(created.character.derived.maxHp, 40);
    assert.equal(created.character.derived.maxMp, 16);
    assert.equal(created.character.derived.maxSp, 26);
    // chainmail(2) + kite_shield(2) + warrior shield mastery(1) = 5
    assert.equal(created.character.derived.armorRating, 5);
  }

  const derived = calculateDerivedStats(
    { STR: 2, AGI: 2, VIT: 2, INT: 2, WIS: 2, CHA: 2, LCK: 2 },
    1,
    'construct',
    'mage',
    [],
    [],
    ruleset
  );
  assert.equal(derived.maxHp, 30);
  assert.equal(derived.maxMp, 18); // 10 + 6 + 2 mage bonus
  assert.equal(derived.armorRating, 2); // construct plating
});

test('Ruleset validator rejects broken formulas and invalid caps', () => {
  const base = { ...ASTRA_RULESET_PRESETS.astra_core };
  assert.equal(validateRuleset(base).valid, true);

  const badFormula = { ...base, hpFormula: 'invalidVar + 10' };
  const res1 = validateRuleset(badFormula);
  assert.equal(res1.valid, false);

  const badCap = { ...base, attributeMin: 8, attributeMax: 4 };
  assert.equal(validateRuleset(badCap).valid, false);
});

test('Combat initiative, damage, movement validation, and death saves work deterministically', () => {
  const init = resolveInitiative(3, () => 14);
  assert.equal(init.total, 17);

  const dmg = calculateDamage('1d8+STR', { STR: 4 }, 3, true, () => 6);
  // 6 + 4 = 10 raw; defense = 3 + 2(defending) = 5 -> 5 final
  assert.equal(dmg.rawDamage, 10);
  assert.equal(dmg.finalDamage, 5);

  const map: AstraMap = {
    id: 'm1',
    name: 'Vilia',
    imageUrl: '',
    width: 1200,
    height: 800,
    movementMode: 'grid',
    gridType: 'square',
    gridCols: 20,
    gridRows: 12,
    fogCells: [],
    tokens: [],
  };
  const token: AstraToken = {
    id: 't1',
    kind: 'character',
    ownerId: 'p1',
    name: 'Kaelen',
    color: '#fff',
    x: 2,
    y: 2,
    hp: 30,
    maxHp: 30,
    armorRating: 3,
    movementSpeed: 5,
    agiModifier: 2,
    attackFormula: '1d8+2',
    visibility: 'public',
    conditions: [],
  };

  const validMove = validateTokenMovement(map, token, 6, 4, false, true);
  assert.equal(validMove.ok, true);
  assert.equal(validMove.distanceSteps, 4);

  const tooFar = validateTokenMovement(map, token, 15, 10, false, true);
  assert.equal(tooFar.ok, false);

  const gmOverride = validateTokenMovement(map, token, 15, 10, true, true);
  assert.equal(gmOverride.ok, true);

  const ds = resolveDeathSave(
    {
      tokenId: 't1',
      name: 'Kaelen',
      kind: 'character',
      ownerId: 'p1',
      initiative: 12,
      apRemaining: 0,
      maxAp: 2,
      movementUsedThisTurn: 0,
      defending: false,
      dodging: false,
      downed: true,
      dead: false,
      deathSaveSuccesses: 2,
      deathSaveFailures: 0,
    },
    ASTRA_RULESET_PRESETS.astra_core,
    () => 12
  );
  assert.equal(ds.success, true);
  assert.equal(ds.stabilized, true);

  const deck = buildDefaultDeckForClass('mage', ASTRA_STARTER_BATTLE_CARDS);
  assert.equal(deck.length, 10);
  assert.equal(deck.includes('aether_bolt_card'), true);

  const intent = generateEnemyIntent(token, 1, () => 0);
  assert.ok(intent.previewValue > 0);
});
