import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE_REWARD_CARDS,
  CHAMPION_EQUIPMENT_CATALOG,
  CHAMPION_EXPEDITION_ITEMS,
  CHAMPION_ROLES,
  CHAMPION_ROLE_INNATE_PASSIVE,
  CHAMPION_RUNES,
  CHAMPION_RUN_PASSIVES,
  CHAMPION_STATUS_DESCRIPTIONS,
  DEFAULT_CHAMPIONS_CONFIG,
  EXPEDITION_EVENTS,
  MAX_EQUIPPED_GEAR_SLOTS,
  NODE_DISPLAY_META,
  buildChampionFromVaultCard,
  buildChampionsRoster,
  buildEncountersFromFactions,
  buildEnemyTemplateFromVaultCard,
  computePlayerGearTotals,
  estimateFormulaRange,
  estimateSkillCardOutputs,
  evaluateFormula,
  getCardUpgradeMultiplier,
  getEffectiveCardCost,
  getExpeditionItemMeta,
  inferCardComboColor,
  inferChampionRole,
  isBossOnlyVaultCard,
  isEligibleChampionCard,
  resolveExpeditionItemMeta,
  resolveRunPassiveMeta,
  resolveRuneMeta,
  sanitizeExpeditionConfig,
  validateChampionsConfig,
  validateFormula,
  type CardDefinition,
  type ChampionSkillCard,
  type FactionDefinition,
} from '../index.js';

function makeSampleFaction(id = 'fac_test', authorName = 'Test Order'): FactionDefinition {
  const mkCard = (
    partial: Partial<CardDefinition> & { id: string; name: string }
  ): CardDefinition => ({
    type: 'unit',
    row: 'front',
    power: 350,
    element: 'fire',
    effect: 'none',
    effectValue: 0,
    description: 'Sample card',
    ...partial,
  });

  return {
    id,
    authorName,
    universeTitle: 'Vilia',
    description: 'Test faction description',
    themeColor: '#C9A66B',
    accentColor: '#7E2422',
    leader: {
      id: `ldr_${id}`,
      name: 'Leader',
      skillName: 'Skill',
      scope: 'match',
      effect: 'buff_front_all',
      effectValue: 2,
      description: 'Desc',
    },
    cards: [
      mkCard({ id: `${id}_common`, name: 'Prajurit Biasa', rarity: 'common', power: 130 }),
      mkCard({ id: `${id}_rare`, name: 'Pemanah Langka', rarity: 'rare', row: 'back', power: 210 }),
      mkCard({ id: `${id}_weather`, name: 'Badai Salju', type: 'weather', rarity: 'epic', power: 0 }),
      mkCard({
        id: `${id}_epic`,
        name: 'Ksatria Epik',
        rarity: 'epic',
        row: 'front',
        power: 280,
        armor: 90,
        element: 'steel',
        effect: 'shield_row_all',
        effectValue: 80,
      }),
      mkCard({
        id: `${id}_legend`,
        name: 'Penyihir Legenda',
        rarity: 'legendary',
        row: 'back',
        power: 430,
        armor: 60,
        element: 'arcane',
        effect: 'sunclair',
        effectValue: 6,
        orderEffect: 'damage_enemy',
        orderValue: 160,
      }),
      mkCard({
        id: `${id}_mythic`,
        name: 'Naga Mitik',
        rarity: 'mythic',
        row: 'any',
        power: 620,
        armor: 140,
        tempPower: 100,
        shield: true,
        element: 'fire',
        effect: 'cosmic_nova',
        effectValue: 150,
        extraSkills: [{ effect: 'piercing_row_scorch', effectValue: 180 }],
      }),
    ],
  };
}

test('Vault Champion filter includes only mythic/legendary/epic and excludes boss-only anomalies', () => {
  const faction = makeSampleFaction();
  faction.cards.push(
    {
      id: 'card_the_null',
      name: 'The Null',
      type: 'unit',
      row: 'any',
      power: 999999,
      element: 'void',
      effect: 'nullify_eternal_loop',
      effectValue: 0,
      rarity: 'mythic',
      infinitePower: true,
      ritualOnly: true,
      description: 'Anomali Boss',
    },
    {
      id: 'card_1795711636775',
      name: 'There is No God',
      type: 'unit',
      row: 'front',
      power: 1e99,
      element: 'void',
      effect: 'destroy_enemy_row',
      effectValue: 0,
      rarity: 'mythic',
      description: 'Unity Boss',
    }
  );

  const eligible = faction.cards.filter(isEligibleChampionCard).map((c) => c.id);
  assert.deepEqual(eligible, ['fac_test_epic', 'fac_test_legend', 'fac_test_mythic']);

  assert.equal(isBossOnlyVaultCard(faction.cards.find((c) => c.id === 'card_the_null')!), true);
  assert.equal(isBossOnlyVaultCard(faction.cards.find((c) => c.id === 'card_1795711636775')!), true);

  const roster = buildChampionsRoster([faction]);
  assert.equal(roster.length, 3);
  assert.deepEqual(
    roster.map((c) => c.rarity),
    ['mythic', 'legendary', 'epic']
  );
});

test('Auto-generated Champion stats scale to thousands and translate Wilayah skills with real PWR', () => {
  const faction = makeSampleFaction();
  const roster = buildChampionsRoster([faction]);

  const mythic = roster.find((c) => c.cardId === 'fac_test_mythic')!;
  const legend = roster.find((c) => c.cardId === 'fac_test_legend')!;
  const epic = roster.find((c) => c.cardId === 'fac_test_epic')!;

  assert.equal(mythic.preferredRow, 'front');
  assert.equal(mythic.allowRowSwap, true);
  assert.equal(legend.preferredRow, 'back');
  assert.equal(legend.allowRowSwap, false);

  // Thousands to tens of thousands HP scaling (Tank Epic can out-HP squishy Back-row Mage)
  assert.equal(epic.role, 'tank');
  assert.equal(legend.role, 'mage');
  assert.ok(epic.maxHp >= 5000);
  assert.ok(legend.maxHp >= 5000);
  assert.ok(mythic.maxHp >= 15000);
  assert.ok(mythic.maxHp > epic.maxHp);
  assert.equal(mythic.power, 620);

  // Sunclair card translated for legend & extra skill card present on mythic
  assert.ok(legend.skillCards.some((c) => c.name.includes('Sunclair')));
  assert.ok(legend.skillCards.some((c) => c.name.includes('Order')));
  assert.ok(mythic.skillCards.some((c) => c.name.includes('Cosmic Nova')));

  for (const champ of roster) {
    assert.ok(champ.skillCards.length >= 4);
    for (const sc of champ.skillCards) {
      if (sc.damageFormula) {
        assert.equal(validateFormula(sc.damageFormula).valid, true);
        const evalRes = evaluateFormula(
          sc.damageFormula,
          {
            PWR: champ.power,
            ARM: champ.armor,
            MRES: champ.magicResist,
            ATK: champ.physicalAttack,
            MAG: champ.magicPower,
          },
          () => 4
        );
        assert.ok(evalRes.total >= 500, `Expected thousands-scale dmg, got ${evalRes.total}`);
      }
      if (sc.blockFormula) assert.equal(validateFormula(sc.blockFormula).valid, true);
      if (sc.healFormula) assert.equal(validateFormula(sc.healFormula).valid, true);
    }
  }
});

test('buildEncountersFromFactions generates Faction Expeditions (Common->Mythic) and Special Boss Raids', () => {
  const jpn = makeSampleFaction('faction_japan', 'Mitologi Jepang');
  jpn.cards.push({
    id: 'card_the_null',
    name: 'The Null',
    type: 'unit',
    row: 'any',
    power: 999999,
    element: 'void',
    effect: 'nullify_eternal_loop',
    effectValue: 0,
    rarity: 'mythic',
    infinitePower: true,
    ritualOnly: true,
    description: 'Anomali',
  });

  const encounters = buildEncountersFromFactions([jpn], DEFAULT_CHAMPIONS_CONFIG);
  const jpnEnc = encounters.find((e) => e.id === 'enc_faction_faction_japan');
  const nullRaid = encounters.find((e) => e.id === 'enc_boss_the_null');

  assert.ok(jpnEnc);
  assert.equal(jpnEnc.category, 'faction');
  assert.equal(jpnEnc.waves.length, 3);
  assert.equal(jpnEnc.waves[0].enemies[0].rarity, 'common');
  assert.ok(jpnEnc.waves[0].enemies[0].maxHp >= 2500);
  const bossWave = jpnEnc.waves[jpnEnc.waves.length - 1];
  const boss = bossWave.enemies.find((e) => e.isBoss);
  assert.ok(boss);
  assert.equal(boss.rarity, 'mythic');
  assert.ok(boss.maxHp >= 30000);

  assert.ok(nullRaid);
  assert.equal(nullRaid.category, 'raid_boss');
  assert.equal(nullRaid.difficulty, 'nightmare');
  const nullBoss = nullRaid.waves[nullRaid.waves.length - 1].enemies[0];
  assert.equal(nullBoss.name, 'The Null');
  assert.ok(nullBoss.maxHp >= 100000);
});

test('ChampionOverride replaces stats and skillCards cleanly', () => {
  const faction = makeSampleFaction();
  const card = faction.cards.find((c) => c.id === 'fac_test_epic')!;
  const resolved = buildChampionFromVaultCard(card, faction, {
    maxHp: 18500,
    armor: 620,
    maxEnergy: 5,
    preferredRow: 'back',
    allowRowSwap: true,
    passiveName: 'Tameng Abadi',
    skillCards: [
      {
        id: 'custom_slash',
        name: 'Sabetan Khusus',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: 'PWR * 4 + 2d8 * 40',
        pierceFrontRow: true,
        copiesInDeck: 4,
        description: 'Custom admin skill card.',
      },
    ],
  });

  assert.equal(resolved.isCustomized, true);
  assert.equal(resolved.maxHp, 18500);
  assert.equal(resolved.armor, 620);
  assert.equal(resolved.maxEnergy, 5);
  assert.equal(resolved.preferredRow, 'back');
  assert.equal(resolved.allowRowSwap, true);
  assert.equal(resolved.skillCards.length, 1);
  assert.equal(resolved.skillCards[0].id, 'custom_slash');
});

test('validateChampionsConfig accepts default config and rejects unsafe formulas', () => {
  const okCheck = validateChampionsConfig(DEFAULT_CHAMPIONS_CONFIG);
  assert.equal(okCheck.valid, true, okCheck.errors.join('; '));

  const badConfig = structuredClone(DEFAULT_CHAMPIONS_CONFIG);
  badConfig.championOverrides['c_epic'] = {
    skillCards: [
      {
        id: 'bad_card',
        name: 'Serangan Ilegal',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: 'PWR * 2 + eval(1)',
        description: 'Invalid',
      },
    ],
  };

  const badCheck = validateChampionsConfig(badConfig);
  assert.equal(badCheck.valid, false);
  assert.ok(badCheck.errors.length > 0);
});

test('Champion Roles modify base/bonus attributes, CP score, and powerCardId cleanly', () => {
  const faction = makeSampleFaction();
  const card = faction.cards.find((c) => c.id === 'fac_test_legend')!;
  const tankBuild = buildChampionFromVaultCard(card, faction, { role: 'tank' });
  const assassinBuild = buildChampionFromVaultCard(card, faction, { role: 'assassin' });

  assert.equal(CHAMPION_ROLES.length, 6);
  assert.equal(inferChampionRole(card), 'mage');
  assert.ok(tankBuild.maxHp > assassinBuild.maxHp);
  assert.ok(tankBuild.armor > assassinBuild.armor);
  assert.ok(assassinBuild.attackBonusPct > tankBuild.attackBonusPct);
  assert.ok(assassinBuild.critChancePct > tankBuild.critChancePct);
  assert.ok(tankBuild.combatPowerScore > 0);
  assert.ok(tankBuild.skillCards.some((s) => s.id === tankBuild.powerCardId));

  const powerCard = tankBuild.skillCards.find((s) => s.id === tankBuild.powerCardId)!;
  const range = estimateFormulaRange(
    powerCard.damageFormula,
    { PWR: assassinBuild.power, ARM: assassinBuild.armor },
    assassinBuild.attackBonusPct
  );
  assert.ok(range !== null && range.max >= range.min && range.min > 0);
});

test('Skill card art resolution supports per-card overrides and global category defaults', () => {
  const faction = makeSampleFaction();
  const card = faction.cards.find((c) => c.id === 'fac_test_legend')!;
  const atkId = 'fac_test_legend_atk';

  const resolved = buildChampionFromVaultCard(
    card,
    faction,
    {
      skillCardArtOverrides: {
        [atkId]: '/uploads/art/custom_atk.webp',
      },
    },
    {
      defend: '/uploads/art/global_defend.webp',
    }
  );

  const atkCard = resolved.skillCards.find((s) => s.id === atkId)!;
  const defCard = resolved.skillCards.find((s) => s.category === 'defend')!;
  assert.equal(atkCard.artUrl, '/uploads/art/custom_atk.webp');
  assert.equal(defCard.artUrl, '/uploads/art/global_defend.webp');
});

test('King Arthur Excalibur Slash targets 1 chosen row and converts Magic damage to Physical damage', () => {
  const faction = makeSampleFaction('fac_camelot', 'Geoffrey of Monmouth');
  const arthurCard: CardDefinition = {
    id: 'card_1795805958708',
    name: 'King Arthur',
    type: 'unit',
    row: 'any',
    power: 630,
    armor: 165,
    tempPower: 100,
    shield: true,
    element: 'aether',
    effect: 'cosmic_ascend',
    effectValue: 155,
    extraSkills: [{ effect: 'buff_row_all', effectValue: 110 }],
    orderEffect: 'armor_self',
    rarity: 'mythic',
    description: 'Once and Future King',
  };

  const resolved = buildChampionFromVaultCard(arthurCard, faction);
  assert.ok(resolved.physicalAttack > 0);
  assert.ok(resolved.magicPower > 0);
  assert.ok(resolved.magicResist > 0);

  const ult = resolved.skillCards.find((s) => s.id === resolved.powerCardId)!;
  assert.equal(ult.name, 'Excalibur Slash');
  assert.equal(ult.target, 'enemy_chosen_row');
  assert.equal(ult.convertMagicToPhysical, true);
  assert.equal(ult.isPowerCard, true);
  assert.equal(validateFormula(ult.damageFormula!).valid, true);
  assert.equal(validateFormula(ult.magicDamageFormula!).valid, true);

  const out = estimateSkillCardOutputs(ult, resolved);
  assert.equal(out.damageLabel, 'PHYS (Magic→Phys)');
  assert.ok(out.damageMax > out.damageMin && out.damageMin > 2500);

  // Explicit isPowerCard override works on custom decks too
  const customUlt = buildChampionFromVaultCard(arthurCard, faction, {
    skillCards: [
      {
        id: 'c1',
        name: 'Basic',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: 'ATK * 2',
        isPowerCard: false,
        description: 'Basic',
      },
      {
        id: 'c2',
        name: 'Custom Ult',
        category: 'attack',
        energyCost: 1,
        target: 'enemy_front_row',
        damageFormula: 'ATK * 3',
        isPowerCard: true,
        description: 'Ult',
      },
    ],
  });
  assert.equal(customUlt.powerCardId, 'c2');
});

test('Skill card art framing (artPositionX/Y/Scale & skillCardArtFrames) is preserved and clamped', () => {
  const faction = makeSampleFaction('fac_frame', 'Framing Test');
  const card = faction.cards.find((c) => c.id === 'fac_frame_mythic')!;

  const customFramed = buildChampionFromVaultCard(card, faction, {
    skillCards: [
      {
        id: 'framed_card',
        name: 'Framed Strike',
        category: 'attack',
        energyCost: 1,
        target: 'single_enemy',
        damageFormula: 'PWR * 2',
        artUrl: '/uploads/art/sample.webp',
        artPositionX: -20,
        artPositionY: 145,
        artScale: 4.5,
        description: 'Framed custom card.',
      },
    ],
  });
  assert.equal(customFramed.skillCards[0].artPositionX, 0);
  assert.equal(customFramed.skillCards[0].artPositionY, 100);
  assert.equal(customFramed.skillCards[0].artScale, 2.5);

  const autoFramed = buildChampionFromVaultCard(card, faction, {
    skillCardArtFrames: {
      [`${card.id}_atk`]: { x: 35.4, y: 72.5, scale: 0.4 },
    },
  });
  const atk = autoFramed.skillCards.find((s) => s.id === `${card.id}_atk`)!;
  assert.equal(atk.artPositionX, 35.4);
  assert.equal(atk.artPositionY, 72.5);
  assert.equal(atk.artScale, 0.8);
});

test('Built-in Slash, Shield, and Ascend Cosmic cards use uploaded default artworks without overriding Excalibur Slash or custom overrides', () => {
  const faction = makeSampleFaction('fac_art', 'Builtin Skill Art');
  const frontAscendCard: CardDefinition = {
    id: 'card_front_ascend',
    name: 'Paladin Fajar',
    type: 'unit',
    row: 'front',
    power: 450,
    armor: 80,
    element: 'aether',
    effect: 'cosmic_ascend',
    effectValue: 100,
    rarity: 'legendary',
    artImageUrl: '/uploads/art/paladin.webp',
    description: 'Champion depan dengan Ascend Cosmic.',
  };

  const resolvedDefault = buildChampionFromVaultCard(frontAscendCard, faction);
  const slashCard = resolvedDefault.skillCards.find((s) => s.id === 'card_front_ascend_atk')!;
  const shieldCard = resolvedDefault.skillCards.find((s) => s.id === 'card_front_ascend_def')!;
  const ascendCard = resolvedDefault.skillCards.find((s) => s.name === 'Ascend Cosmic')!;

  assert.equal(slashCard.name, 'Slash');
  assert.equal(shieldCard.name, 'Shield');
  assert.equal(slashCard.artUrl, '/uploads/art/1797410775024_slash.webp');
  assert.equal(shieldCard.artUrl, '/uploads/art/1797411102466_shield.webp');
  assert.equal(ascendCard.artUrl, '/uploads/art/1797411408615_Ascend.webp');

  // Every Champion gets an English Ultimate card marked isPowerCard & selected as powerCardId
  const roster = buildChampionsRoster([faction], DEFAULT_CHAMPIONS_CONFIG);
  assert.ok(roster.length >= 3);
  for (const champ of roster) {
    const ult = champ.skillCards.find((s) => s.id === champ.powerCardId);
    assert.ok(ult, `Expected powerCard for ${champ.name}`);
    assert.equal(ult.isPowerCard, true, `Expected isPowerCard on ${champ.name}`);
    for (const sc of champ.skillCards) {
      assert.ok(!/tebasan|perisai|kosmik|pamungkas|seruan/i.test(sc.name), `Unexpected Indonesian title: ${sc.name}`);
    }
  }

  // King Arthur's Excalibur Slash keeps Arthur's art, not slash.webp
  const arthurCard: CardDefinition = {
    ...frontAscendCard,
    id: 'card_1795805958708',
    name: 'King Arthur',
    rarity: 'mythic',
    artImageUrl: '/uploads/art/1795806582757_arthur.webp',
  };
  const resolvedArthur = buildChampionFromVaultCard(arthurCard, faction);
  const excalibur = resolvedArthur.skillCards.find((s) => s.name === 'Excalibur Slash')!;
  assert.equal(excalibur.artUrl, '/uploads/art/1797414702117_Excalibur.webp');

  // Admin per-card & category overrides still take precedence
  const resolvedOverridden = buildChampionFromVaultCard(
    frontAscendCard,
    faction,
    { skillCardArtOverrides: { card_front_ascend_atk: '/uploads/art/override_slash.webp' } },
    { defend: '/uploads/art/category_defend.webp' }
  );
  assert.equal(
    resolvedOverridden.skillCards.find((s) => s.id === 'card_front_ascend_atk')!.artUrl,
    '/uploads/art/override_slash.webp'
  );
  assert.equal(
    resolvedOverridden.skillCards.find((s) => s.id === 'card_front_ascend_def')!.artUrl,
    '/uploads/art/category_defend.webp'
  );
});

test('Ancient Gods Roguelike Engine: encounters default to 22 faction / 20 raid_boss stages', () => {
  const faction = makeSampleFaction('fac_alpha', 'Alpha Order');
  const bossFaction = makeSampleFaction('fac_void_boss', 'Null Dominion');
  bossFaction.leader.id = 'the_null_void';
  bossFaction.cards.push({
    id: 'the_null_card',
    name: 'The Null',
    type: 'unit',
    row: 'back',
    power: 9999,
    element: 'void',
    effect: 'none',
    effectValue: 0,
    rarity: 'mythic',
    description: 'Void entity boss',
  });

  const encounters = buildEncountersFromFactions([faction, bossFaction]);
  const factionEnc = encounters.find((e) => e.id === 'enc_faction_fac_alpha');
  const bossEnc = encounters.find((e) => e.category === 'raid_boss');

  assert.ok(factionEnc);
  assert.equal(factionEnc.expeditionConfig?.totalStages, 22);
  assert.equal(factionEnc.expeditionConfig?.midBossStage, 11);
  assert.equal(factionEnc.expeditionConfig?.lateBossStage, 17);
  assert.ok(factionEnc.midBossTemplate);
  assert.equal(factionEnc.midBossTemplate.rarity, 'epic');
  assert.ok(factionEnc.lateBossTemplate);
  assert.equal(factionEnc.lateBossTemplate.rarity, 'legendary');
  assert.ok(factionEnc.finalBossTemplate);
  assert.equal(factionEnc.finalBossTemplate.rarity, 'mythic');

  assert.ok(bossEnc);
  assert.equal(bossEnc.expeditionConfig?.totalStages, 20);
  assert.equal(bossEnc.expeditionConfig?.midBossStage, 10);
  assert.equal(bossEnc.expeditionConfig?.lateBossStage, 15);
  assert.ok(bossEnc.midBossTemplate);
  assert.ok(bossEnc.lateBossTemplate);
  assert.ok(bossEnc.finalBossTemplate);
});

test('Ancient Gods Roguelike Engine: sanitizeExpeditionConfig clamps bounds and disables midBossStage/lateBossStage on 0', () => {
  const clampedLow = sanitizeExpeditionConfig({
    totalStages: 1,
    drawPerTurn: 0,
    initialHandSize: 1,
    maxHandSize: 2,
    midBossStage: 0,
    lateBossStage: 0,
  });
  assert.equal(clampedLow.totalStages, 5);
  assert.equal(clampedLow.drawPerTurn, 1);
  assert.equal(clampedLow.initialHandSize, 3);
  assert.equal(clampedLow.maxHandSize, 5);
  assert.equal(clampedLow.midBossStage, undefined);
  assert.equal(clampedLow.lateBossStage, undefined);

  const clampedHigh = sanitizeExpeditionConfig({
    totalStages: 99,
    drawPerTurn: 20,
    startingGold: 5000,
    lateBossStage: 99,
  });
  assert.equal(clampedHigh.totalStages, 30);
  assert.equal(clampedHigh.drawPerTurn, 5);
  assert.equal(clampedHigh.startingGold, 1000);
  assert.equal(clampedHigh.lateBossStage, 28);
});

test('Ancient Gods Roguelike Engine: validateChampionsConfig rejects out-of-range totalStages and accepts 22', () => {
  const baseEnc = {
    id: 'enc_custom_test',
    name: 'Ekspedisi Custom',
    difficulty: 'hard' as const,
    description: 'Test',
    waves: [
      {
        waveNumber: 1,
        name: 'W1',
        enemies: [
          {
            id: 'e1',
            name: 'Goblin',
            row: 'front' as const,
            maxHp: 500,
            armor: 10,
            intentPattern: [{ kind: 'attack' as const, label: 'Hit', value: 20, formula: '20' }],
          },
        ],
      },
    ],
  };

  const validCfg = structuredClone(DEFAULT_CHAMPIONS_CONFIG);
  validCfg.encounters = [{ ...baseEnc, expeditionConfig: sanitizeExpeditionConfig({ totalStages: 22 }) }];
  assert.equal(validateChampionsConfig(validCfg).valid, true);

  const lowCfg = structuredClone(DEFAULT_CHAMPIONS_CONFIG);
  lowCfg.encounters = [
    {
      ...baseEnc,
      expeditionConfig: { ...sanitizeExpeditionConfig({ totalStages: 22 }), totalStages: 4 },
    },
  ];
  assert.equal(validateChampionsConfig(lowCfg).valid, false);

  const highCfg = structuredClone(DEFAULT_CHAMPIONS_CONFIG);
  highCfg.encounters = [
    {
      ...baseEnc,
      expeditionConfig: { ...sanitizeExpeditionConfig({ totalStages: 22 }), totalStages: 31 },
    },
  ];
  assert.equal(validateChampionsConfig(highCfg).valid, false);
});

test('Ancient Gods Roguelike Engine: runes, run passives, and cross-pantheon reward cards coverage', () => {
  assert.equal(CHAMPION_RUNES.length, 16);
  assert.ok(CHAMPION_RUNES.some((r) => r.id === 'eternal_rune'));
  assert.ok(CHAMPION_RUNES.some((r) => r.id === 'frost_rune'));
  assert.ok(CHAMPION_RUNES.some((r) => r.id === 'pierce_rune'));
  assert.ok(CHAMPION_RUNES.some((r) => r.id === 'sanctuary_rune'));

  assert.equal(CHAMPION_RUN_PASSIVES.length, 16);
  assert.ok(CHAMPION_RUN_PASSIVES.some((p) => p.id === 'phoenix_ember'));
  assert.ok(CHAMPION_RUN_PASSIVES.some((p) => p.id === 'alchemist_satchel'));

  assert.equal(ARCHETYPE_REWARD_CARDS.length, 22);
  assert.ok(ARCHETYPE_REWARD_CARDS.some((c) => c.id === 'ag_guardian_taunt'));
  assert.ok(ARCHETYPE_REWARD_CARDS.some((c) => c.id === 'ag_phoenix_revival'));
  const costTypes = new Set(ARCHETYPE_REWARD_CARDS.map((c) => c.costType ?? 'mana'));
  assert.ok(costTypes.has('mana'));
  assert.ok(costTypes.has('health'));
  assert.ok(costTypes.has('essence'));
  assert.ok(costTypes.has('poison'));
  assert.ok(ARCHETYPE_REWARD_CARDS.some((c) => c.isXCost === true));
  for (const rc of ARCHETYPE_REWARD_CARDS) {
    assert.ok(rc.artUrl && rc.artUrl.trim().length > 0, `Expected artUrl on ${rc.id}`);
  }
});

test('Ancient Gods Roguelike Engine: card cost discount, upgrade multiplier, and combo color inference', () => {
  const mkSkill = (partial: Partial<ChampionSkillCard>): ChampionSkillCard => ({
    id: 'sk_test',
    name: 'Test Skill',
    category: 'attack',
    energyCost: 2,
    target: 'single_enemy',
    description: 'desc',
    ...partial,
  });

  assert.equal(getEffectiveCardCost(mkSkill({ energyCost: 2, upgradeLevel: 0 })), 2);
  assert.equal(getEffectiveCardCost(mkSkill({ energyCost: 2, upgradeLevel: 1 })), 2);
  assert.equal(getEffectiveCardCost(mkSkill({ energyCost: 2, upgradeLevel: 2 })), 1);
  assert.equal(getEffectiveCardCost(mkSkill({ energyCost: 1, upgradeLevel: 3 })), 1);
  assert.equal(getEffectiveCardCost(mkSkill({ energyCost: 2, isXCost: true, upgradeLevel: 3 })), 2);

  assert.equal(getCardUpgradeMultiplier(mkSkill({ upgradeLevel: 0 })), 1.0);
  assert.equal(getCardUpgradeMultiplier(mkSkill({ upgradeLevel: 1 })), 1.25);
  assert.equal(getCardUpgradeMultiplier(mkSkill({ upgradeLevel: 2 })), 1.5);
  assert.equal(getCardUpgradeMultiplier(mkSkill({ upgradeLevel: 3 })), 1.75);

  assert.equal(inferCardComboColor(mkSkill({ isPowerCard: true })), 'purple');
  assert.equal(inferCardComboColor(mkSkill({ isPowerCard: true, comboColor: 'green' })), 'green');
  assert.equal(inferCardComboColor(mkSkill({ category: 'spell' })), 'blue');
});

test('Ancient Gods Roguelike Engine: expedition item catalog and helper lookup', () => {
  assert.equal(CHAMPION_EXPEDITION_ITEMS.length, 13);
  for (const item of CHAMPION_EXPEDITION_ITEMS) {
    assert.ok(item.name.trim().length > 0);
    assert.ok(item.description.trim().length > 0);
    assert.ok(item.price > 0);
    assert.deepEqual(getExpeditionItemMeta(item.id), item);
  }
  const potion = getExpeditionItemMeta('potion_crimson');
  assert.ok(potion);
  assert.equal(potion.battleOnly, false);

  const regenElixir = getExpeditionItemMeta('elixir_regen');
  assert.ok(regenElixir);
  assert.equal(regenElixir.battleOnly, false);

  const feather = getExpeditionItemMeta('phoenix_feather');
  assert.ok(feather);
  assert.equal(feather.battleOnly, false);

  const aegis = getExpeditionItemMeta('talisman_aegis');
  assert.ok(aegis);
  assert.match(aegis.description, /2\.500 Block/);
});

test('Champions status descriptions and role innate passives cover every status and role', () => {
  assert.equal(Object.keys(CHAMPION_STATUS_DESCRIPTIONS).length, 17);
  assert.ok(CHAMPION_STATUS_DESCRIPTIONS.taunt.desc.length > 0);
  for (const role of CHAMPION_ROLES) {
    const info = CHAMPION_ROLE_INNATE_PASSIVE[role];
    assert.ok(info && info.title.length > 0 && info.summary.length > 0);
  }
});

test('Ancient Gods Roguelike Engine: expanded narrative events catalog', () => {
  assert.equal(EXPEDITION_EVENTS.length, 12);
  const ids = new Set<string>();
  for (const evt of EXPEDITION_EVENTS) {
    assert.ok(!ids.has(evt.id), `Duplicate event id ${evt.id}`);
    ids.add(evt.id);
    assert.ok(evt.title.trim().length > 0);
    assert.ok(evt.description.trim().length > 0);
    assert.ok(evt.choices.length >= 2, `Expected >=2 choices on ${evt.id}`);
  }
});

test('Safe metadata fallback resolvers never return null for known or unknown IDs', () => {
  const knownRune = resolveRuneMeta('frost_rune');
  assert.equal(knownRune.id, 'frost_rune');
  assert.equal(knownRune.shortTag, 'FROZEN');

  const unknownRune = resolveRuneMeta('future_plasma_rune');
  assert.equal(unknownRune.id, 'future_plasma_rune');
  assert.ok(unknownRune.name.includes('Future Plasma Rune'));
  assert.ok(unknownRune.description.length > 0);

  const knownPassive = resolveRunPassiveMeta('phoenix_ember');
  assert.equal(knownPassive.id, 'phoenix_ember');
  const unknownPassive = resolveRunPassiveMeta('future_void_aura');
  assert.ok(unknownPassive.name.includes('Future Void Aura'));

  const knownItem = resolveExpeditionItemMeta('bomb_inferno');
  assert.equal(knownItem.id, 'bomb_inferno');
  const unknownItem = resolveExpeditionItemMeta('future_elixir');
  assert.ok(unknownItem.name.includes('Future Elixir'));
});

test('Enemy templates include shield-piercing attacks, large damage buffs, and varied archetypes', () => {
  const mkUnit = (id: string, power: number, row: 'front' | 'back'): CardDefinition => ({
    id,
    name: `Unit ${id}`,
    type: 'unit',
    row,
    power,
    armor: 50,
    element: 'fire',
    effect: 'none',
    effectValue: 0,
    rarity: 'epic',
    description: 'Unit test',
  });

  const bossTpl = buildEnemyTemplateFromVaultCard(mkUnit('boss_alpha', 600, 'front'), 'boss');
  assert.ok(bossTpl.intentPattern.some((it) => (it.pierceShieldPct ?? 0) >= 0.5));
  assert.ok(bossTpl.intentPattern.some((it) => it.kind === 'buff' && (it.buffDamagePct ?? 0) >= 40));
  assert.ok(bossTpl.intentPattern.some((it) => it.kind === 'aoe_attack' && (it.pierceShieldPct ?? 0) > 0));

  const frontTemplates = [
    buildEnemyTemplateFromVaultCard(mkUnit('a', 300, 'front'), 'wave2'),
    buildEnemyTemplateFromVaultCard(mkUnit('b', 300, 'front'), 'wave2'),
    buildEnemyTemplateFromVaultCard(mkUnit('c', 300, 'front'), 'wave2'),
    buildEnemyTemplateFromVaultCard(mkUnit('d', 300, 'front'), 'wave2'),
  ];
  const uniqueFirstLabels = new Set(frontTemplates.map((t) => t.intentPattern[0]?.label));
  assert.ok(uniqueFirstLabels.size >= 3, 'Expected varied enemy intent archetypes across faction units');
});

test('Champions titles use English across items, passives, events, and node metadata', () => {
  assert.equal(resolveExpeditionItemMeta('phoenix_feather').name, 'Phoenix Feather');
  assert.equal(resolveExpeditionItemMeta('potion_crimson').name, 'Crimson Elixir');
  assert.equal(resolveExpeditionItemMeta('elixir_regen').name, 'Regeneration Elixir');

  const indonesianMarkers = /\b(Ekspedisi|Eliksir|Bulu|Api Unggun|Pasar|Berkah|Garda|Pertempuran|Gulungan|Jimat|Racun|Bola|Ramuan|Terompet)\b/i;
  for (const p of CHAMPION_RUN_PASSIVES) {
    assert.ok(!indonesianMarkers.test(p.name), `Expected English passive title: ${p.name}`);
  }
  for (const evt of EXPEDITION_EVENTS) {
    assert.ok(!indonesianMarkers.test(evt.title), `Expected English event title: ${evt.title}`);
  }
  for (const [key, meta] of Object.entries(NODE_DISPLAY_META)) {
    assert.ok(!indonesianMarkers.test(meta.title), `Expected English node title for ${key}: ${meta.title}`);
  }
});

test('MOBA Equipment catalog has exactly 70 attack, 70 magic, and 70 defense unique items', () => {
  assert.equal(CHAMPION_EQUIPMENT_CATALOG.length, 210);
  const atk = CHAMPION_EQUIPMENT_CATALOG.filter((i) => i.category === 'attack');
  const mag = CHAMPION_EQUIPMENT_CATALOG.filter((i) => i.category === 'magic');
  const def = CHAMPION_EQUIPMENT_CATALOG.filter((i) => i.category === 'defense');
  assert.equal(atk.length, 70);
  assert.equal(mag.length, 70);
  assert.equal(def.length, 70);

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const item of CHAMPION_EQUIPMENT_CATALOG) {
    assert.ok(!ids.has(item.id), `Duplicate equipment id: ${item.id}`);
    assert.ok(!names.has(item.name.toLowerCase()), `Duplicate equipment name: ${item.name}`);
    ids.add(item.id);
    names.add(item.name.toLowerCase());
    assert.ok(item.price > 0, `Invalid price on ${item.id}`);
    const hasStat = Object.values(item.stats).some((v) => typeof v === 'number' && v > 0);
    assert.ok(hasStat || Boolean(item.uniquePassive), `Item ${item.id} has no stats or passive`);
  }

  // Test aggregation, unique passive deduplication, and caps (max 6 slots enforced)
  const totals = computePlayerGearTotals([
    'eq_atk_20', // execute_low_hp 15
    'eq_atk_39', // execute_low_hp 24 (should win over 15)
    'eq_def_59', // thornsPct 36
    'eq_def_36', // thornsPct 24
    'eq_def_51', // thornsPct 18 -> raw 78, capped at 60
    'eq_mag_62', // bonusEnergy 2
    'eq_atk_54', // 7th item ignored because MAX_EQUIPPED_GEAR_SLOTS === 6
  ]);
  assert.equal(totals.passives.execute_low_hp?.value, 24);
  assert.equal(totals.stats.thornsPct, 60);
  assert.equal(totals.stats.bonusEnergy, 2);
  assert.equal(MAX_EQUIPPED_GEAR_SLOTS, 6);

  const energyCapTotals = computePlayerGearTotals([
    'eq_mag_62', // +2 EN
    'eq_atk_54', // +1 EN
    'eq_mag_70', // +1 EN -> raw 4, capped at 3
  ]);
  assert.equal(energyCapTotals.stats.bonusEnergy, 3);
});
