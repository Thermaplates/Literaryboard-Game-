import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeConquestSeatBreakdown,
  computeRowBreakdown,
  computeSeatTechStats,
  computeSeatTotal,
  createAllOfOneDeck,
  createDeckFromFaction,
  DEFAULT_CONQUEST_SETTINGS,
  getFactionApexCards,
  LEADER_EFFECT_META,
  MIN_DECK_SIZE,
  MAX_ROW_CARDS,
  PRESETS,
  projectStateForSeat,
  SHOP_STARTING_GOLD,
  STARTER_FACTIONS,
  THE_NULL_CARD_ID,
  THERE_IS_NO_GOD_CARD_ID,
  type BoardCard,
  type BoardRowKey,
  type CustomConquestTerritory,
  type FactionDefinition,
  type LeaderEffectType,
  type MechanicsConfig,
  type ServerGameState,
} from '@aetherboard/shared';
import { factionStore } from '../data/FactionStore.js';
import { telemetryStore } from '../data/TelemetryStore.js';
import {
  addBotInLobby,
  activateOverclock,
  activateUnitOrder,
  addPlayer,
  canStartMatch,
  challengePhantom,
  conquestBuyShopItem,
  conquestCastVote,
  conquestMarkCoalition,
  conquestPickTech,
  conquestShareCard,
  conquestUnlockTechNode,
  continueNextRound,
  createInitialState,
  finalizeBanDraft,
  forfeitPlayer,
  kickPlayer,
  mulliganConfirm,
  mulliganSwap,
  ONLINE_TURN_TIMEOUT_MS,
  passTurn,
  playCard,
  rematch,
  removeBotInLobby,
  returnToLobby,
  setConfig,
  setFaction,
  startBanDraft,
  startMatch,
  submitPlayerBan,
  summonTheNull,
  toggleReady,
  useLeaderSkill,
} from '../engine/GameEngine.js';
import {
  computeConquestSeatScore,
  startTechDraftPhase,
} from '../engine/ConquestEngine.js';
import { runBotTurnStep } from '../bot/BotController.js';

const ALL_MECHANICS: MechanicsConfig = {
  overload: true,
  scars: true,
  phantom: true,
  overclock: true,
  link: true,
};

function setupPlayingMatch(
  mechanics: MechanicsConfig = ALL_MECHANICS
): ServerGameState {
  const state = createInitialState(
    'TEST1',
    {
      maxSeats: 2,
      preset: 'custom',
      mechanics,
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'Host', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'Guest', false, false, 'faction_kosemen');
  assert.equal(setFaction(state, 'seat_0', STARTER_FACTIONS[0]).ok, true);
  assert.equal(setFaction(state, 'seat_1', STARTER_FACTIONS[1]).ok, true);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  assert.equal(canStartMatch(state), true);

  startMatch(state, () => 0);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  assert.equal(state.phase, 'playing');
  assert.equal(state.activeSeatId, 'seat_0');
  return state;
}

test('host can add and remove a unique-faction bot in a conquest lobby', () => {
  const factions = factionStore.getFactions();
  const playableFactions = factions.filter(
    (faction) => faction.cards.length >= MIN_DECK_SIZE
  );
  const [hostFaction, guestFaction] = playableFactions;
  assert.ok(hostFaction);
  assert.ok(guestFaction);
  const state = createInitialState(
    'CONQUEST_BOT_FILL',
    {
      maxSeats: 3,
      preset: 'custom',
      mechanics: ALL_MECHANICS,
      vsBot: false,
      mode: 'conquest',
    },
    factions
  );
  addPlayer(state, 'seat_0', null, 'Host', true, false, hostFaction.id);
  addPlayer(state, 'seat_1', null, 'Guest', false, false, guestFaction.id);

  const unauthorizedAdd = addBotInLobby(state, 'seat_1', 'Bot Noctis');
  assert.equal(unauthorizedAdd.ok, false);

  const added = addBotInLobby(state, 'seat_0', 'Bot Aether');

  assert.equal(added.ok, true);
  assert.equal(added.botSeatId, 'seat_2');
  const bot = state.players.seat_2;
  assert.equal(bot.isBot, true);
  assert.equal(bot.ready, true);
  assert.equal(
    new Set(state.turnOrder.map((seatId) => state.players[seatId].factionId))
      .size,
    3
  );
  state.players.seat_0.ready = true;
  state.players.seat_1.ready = true;
  assert.equal(canStartMatch(state), true);

  const unauthorizedRemove = removeBotInLobby(
    state,
    'seat_1',
    'seat_2'
  );
  assert.equal(unauthorizedRemove.ok, false);
  assert.equal(state.players.seat_2.isBot, true);
  const removed = removeBotInLobby(state, 'seat_0', 'seat_2');
  assert.equal(removed.ok, true);
  assert.equal(state.players.seat_2, undefined);
  assert.equal(state.turnOrder.length, 2);
});

function setupCurseMatch(): ServerGameState {
  const factions = factionStore.getFactions();
  const china = factions.find((faction) => faction.id === 'faction_china')!;
  const lovecraft = factions.find(
    (faction) => faction.id === 'faction_lovecraft'
  )!;
  const state = createInitialState(
    'CURSE_TRANSFORM',
    {
      maxSeats: 2,
      preset: 'custom',
      mechanics: ALL_MECHANICS,
      vsBot: false,
    },
    [china, lovecraft]
  );
  addPlayer(state, 'seat_0', 's0', 'Jade', true, false, china.id);
  addPlayer(state, 'seat_1', 's1', 'Opponent', false, false, lovecraft.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5, [china, lovecraft]);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';
  return state;
}

function setupJapaneseMatch(): ServerGameState {
  const factions = factionStore.getFactions();
  const japan = factions.find((faction) => faction.id === 'faction_japan')!;
  const lovecraft = factions.find(
    (faction) => faction.id === 'faction_lovecraft'
  )!;
  const matchFactions = [japan, lovecraft];
  const state = createInitialState(
    'IZANAMI_LINK',
    {
      maxSeats: 2,
      preset: 'custom',
      mechanics: ALL_MECHANICS,
      vsBot: false,
    },
    matchFactions
  );
  addPlayer(state, 'seat_0', 's0', 'Izanami', true, false, japan.id);
  addPlayer(state, 'seat_1', 's1', 'Opponent', false, false, lovecraft.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5, matchFactions);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';
  return state;
}

function makeVisibleUnit(
  uid: string,
  factionId: string,
  ownerSeatId: string,
  definition: { id: string; power: number; element: BoardCard['element'] },
  overrides: Partial<BoardCard> = {}
): BoardCard {
  return {
    uid,
    cardId: definition.id,
    factionId,
    ownerSeatId,
    faceDown: false,
    claim: null,
    power: definition.power,
    element: definition.element,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
    ...overrides,
  };
}

test('Izanami gives a permanent tag-link bonus to Izanagi already on board', () => {
  const state = setupJapaneseMatch();
  const japan = state.factionsSnapshot.faction_japan;
  const izanagiDefinition = japan.cards.find(
    (card) => card.id === 'jpn_yokai_army'
  )!;
  const izanagi = makeVisibleUnit(
    'izanagi_board',
    japan.id,
    'seat_0',
    izanagiDefinition
  );
  state.board.seat_0.back.push(izanagi);
  state.players.seat_0.hand = [
    { uid: 'izanami_hand', cardId: 'jpn_izanami' },
  ];

  const result = playCard(state, 'seat_0', {
    cardUid: 'izanami_hand',
    targetRow: 'back',
  });

  assert.equal(result.ok, true);
  assert.equal(izanagi.permanentBonus, izanagiDefinition.effectValue);
  assert.deepEqual(izanagi.bonusHistory.at(-1), {
    label: 'Tautan Izanami-Izanagi',
    delta: izanagiDefinition.effectValue,
  });
});

test('Jade Emperor transforms the strongest target using the weakest deck unit and transfers capped buffs', () => {
  const state = setupCurseMatch();
  const china = state.factionsSnapshot.faction_china;
  const lovecraft = state.factionsSnapshot.faction_lovecraft;
  const jade = china.cards.find((card) => card.id === 'chn_jade_emperor')!;
  const units = lovecraft.cards
    .filter((card) => card.type === 'unit' && !card.ritualOnly)
    .sort((a, b) => a.power - b.power);
  const weakest = units[0];
  const nextWeakest = units.find((card) => card.power > weakest.power)!;
  const targetDef = units.find(
    (card) =>
      card.power > nextWeakest.power &&
      !card.oncePerMatch &&
      !card.infinitePower
  )!;
  const targetBonus = Math.floor(targetDef.power * 0.4);
  const targetTempPower = targetDef.power;

  state.players.seat_0.hand = [{ uid: 'curse_jade', cardId: jade.id }];
  state.players.seat_1.deck = [
    { uid: 'deck_weakest', cardId: weakest.id },
    { uid: 'deck_next_weakest', cardId: nextWeakest.id },
  ];
  state.board.seat_1.front = [
    makeVisibleUnit('row_weak', lovecraft.id, 'seat_1', weakest),
    makeVisibleUnit('curse_target', lovecraft.id, 'seat_1', targetDef, {
      permanentBonus: targetBonus,
      tempPower: targetTempPower,
    }),
  ];

  const result = playCard(state, 'seat_0', {
    cardUid: 'curse_jade',
    targetRow: 'front',
    targetCardUid: 'curse_target',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'front',
  });

  assert.equal(result.ok, true);
  const replacement = state.board.seat_1.front[1];
  const transferCap = Math.floor(targetDef.power * 0.5);
  const expectedPermanentBonus = Math.min(targetBonus, transferCap);
  const expectedTempPower = Math.min(
    targetTempPower,
    transferCap - expectedPermanentBonus
  );
  assert.equal(replacement.uid, 'deck_weakest');
  assert.equal(replacement.cardId, weakest.id);
  assert.equal(replacement.permanentBonus, expectedPermanentBonus);
  assert.equal(replacement.tempPower, expectedTempPower);
  assert.equal(
    replacement.permanentBonus + (replacement.tempPower ?? 0),
    transferCap
  );
  assert.equal(state.players.seat_1.deck.length, 1);
  assert.equal(state.players.seat_1.deck[0].uid, 'deck_next_weakest');
  assert.ok(
    state.players.seat_1.discardPile.some((card) => card.uid === 'curse_target')
  );
  assert.equal(
    state.board.seat_1.front.some((card) => card.uid === 'curse_target'),
    false
  );
});

test('Jade Emperor rejects a target that is not strongest in its row', () => {
  const state = setupCurseMatch();
  const china = state.factionsSnapshot.faction_china;
  const lovecraft = state.factionsSnapshot.faction_lovecraft;
  const jade = china.cards.find((card) => card.id === 'chn_jade_emperor')!;
  const units = lovecraft.cards
    .filter((card) => card.type === 'unit' && !card.ritualOnly)
    .sort((a, b) => a.power - b.power);
  const weaker = units[0];
  const stronger = units.find((card) => card.power > weaker.power)!;
  state.players.seat_0.hand = [{ uid: 'curse_jade', cardId: jade.id }];
  state.players.seat_1.deck = [{ uid: 'deck_candidate', cardId: weaker.id }];
  state.board.seat_1.front = [
    makeVisibleUnit('not_strongest', lovecraft.id, 'seat_1', weaker),
    makeVisibleUnit('strongest', lovecraft.id, 'seat_1', stronger),
  ];

  const result = playCard(state, 'seat_0', {
    cardUid: 'curse_jade',
    targetRow: 'front',
    targetCardUid: 'not_strongest',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'front',
  });

  assert.equal(result.ok, true);
  assert.deepEqual(
    state.board.seat_1.front.map((card) => card.uid),
    ['not_strongest', 'strongest']
  );
  assert.equal(state.players.seat_1.deck[0].uid, 'deck_candidate');
  assert.equal(
    state.players.seat_1.discardPile.some((card) => card.uid === 'not_strongest'),
    false
  );
});

test('Jade Emperor curse is blocked by Shield and active Taunt', () => {
  const factions = factionStore.getFactions();
  const lovecraft = factions.find((faction) => faction.id === 'faction_lovecraft')!;
  const units = lovecraft.cards
    .filter((card) => card.type === 'unit' && !card.ritualOnly)
    .sort((a, b) => a.power - b.power);
  const weak = units[0];
  const targetDef = units.find((card) => card.power > weak.power)!;

  const shieldedState = setupCurseMatch();
  const jade = shieldedState.factionsSnapshot.faction_china.cards.find(
    (card) => card.id === 'chn_jade_emperor'
  )!;
  shieldedState.players.seat_0.hand = [{ uid: 'curse_shield', cardId: jade.id }];
  shieldedState.players.seat_1.deck = [{ uid: 'deck_shield', cardId: weak.id }];
  shieldedState.board.seat_1.front = [
    makeVisibleUnit('shielded_target', lovecraft.id, 'seat_1', targetDef, {
      shield: true,
    }),
  ];
  assert.equal(
    playCard(shieldedState, 'seat_0', {
      cardUid: 'curse_shield',
      targetRow: 'front',
      targetCardUid: 'shielded_target',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(shieldedState.board.seat_1.front[0].uid, 'shielded_target');
  assert.equal(shieldedState.board.seat_1.front[0].shield, false);
  assert.equal(shieldedState.players.seat_1.deck[0].uid, 'deck_shield');
  assert.equal(shieldedState.players.seat_1.discardPile.length, 0);

  const tauntState = setupCurseMatch();
  const tauntJade = tauntState.factionsSnapshot.faction_china.cards.find(
    (card) => card.id === 'chn_jade_emperor'
  )!;
  tauntState.players.seat_0.hand = [{ uid: 'curse_taunt', cardId: tauntJade.id }];
  tauntState.players.seat_1.deck = [{ uid: 'deck_taunt', cardId: weak.id }];
  tauntState.board.seat_1.front = [
    makeVisibleUnit('strong_not_taunt', lovecraft.id, 'seat_1', targetDef),
    makeVisibleUnit('active_taunt', lovecraft.id, 'seat_1', weak, {
      taunt: true,
    }),
  ];
  assert.equal(
    playCard(tauntState, 'seat_0', {
      cardUid: 'curse_taunt',
      targetRow: 'front',
      targetCardUid: 'strong_not_taunt',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.deepEqual(
    tauntState.board.seat_1.front.map((card) => card.uid),
    ['strong_not_taunt', 'active_taunt']
  );
  assert.equal(tauntState.players.seat_1.deck[0].uid, 'deck_taunt');
});

test('Lobby rejects faction with fewer than 12 cards and Mulligan preserves 20-card deck', () => {
  const state = createInitialState(
    'LOBBY',
    {
      maxSeats: 2,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'Host', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'Guest', false, false, 'faction_kosemen');

  const tooSmall = {
    ...STARTER_FACTIONS[0],
    id: 'too_small',
    cards: STARTER_FACTIONS[0].cards.slice(0, 5),
  };
  assert.equal(setFaction(state, 'seat_0', tooSmall).ok, false);

  assert.equal(
    setConfig(state, 'seat_0', { preset: 'tactical', mechanics: PRESETS.tactical }),
    true
  );
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0);

  const firstUid = state.players.seat_0.hand[0].uid;
  assert.equal(mulliganSwap(state, 'seat_0', firstUid, () => 0.5), true);
  assert.equal(state.players.seat_0.mulliganSwapsLeft, 2);
  assert.equal(state.players.seat_1.mulliganSwapsLeft, 2);
  assert.equal(state.players.seat_0.hand.length, 8);
  assert.equal(state.players.seat_0.deck.length, 12);
});

test('Host can change online lobby capacity and capacity cannot drop below joined players', () => {
  const state = createInitialState(
    'CAPACITY',
    {
      maxSeats: 2,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      mode: 'duel',
      maxRounds: 3,
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'Host', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'Guest', false, false, 'faction_kosemen');

  assert.equal(setConfig(state, 'seat_0', { maxSeats: 3 }), true);
  assert.equal(state.config.maxSeats, 3);
  assert.equal(state.config.mode, 'conquest');
  assert.equal(state.config.maxRounds, 6);
  assert.equal(setConfig(state, 'seat_0', { maxSeats: 2 }), true);
  assert.equal(state.config.maxSeats, 2);
  assert.equal(state.config.mode, 'duel');

  const fullState = createInitialState(
    'CAPFUL',
    {
      maxSeats: 3,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      mode: 'conquest',
      maxRounds: 6,
    },
    STARTER_FACTIONS
  );
  addPlayer(fullState, 'seat_0', 'a', 'Host', true, false, 'faction_lovecraft');
  addPlayer(fullState, 'seat_1', 'b', 'Player B', false, false, 'faction_kosemen');
  addPlayer(fullState, 'seat_2', 'c', 'Player C', false, false, 'faction_greek');

  setConfig(fullState, 'seat_0', { maxSeats: 2 });
  assert.equal(fullState.config.maxSeats, 3);
  setConfig(fullState, 'seat_0', { maxSeats: 7 });
  assert.equal(fullState.config.maxSeats, 3);
  assert.equal(setConfig(fullState, 'seat_1', { maxSeats: 4 }), false);
});

test('Conquest mode assigns and enforces unique factions while duel allows mirrors', () => {
  const conquest = createInitialState(
    'UNIQUE',
    {
      maxSeats: 2,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      mode: 'conquest',
      maxRounds: 6,
    },
    STARTER_FACTIONS
  );
  addPlayer(conquest, 'seat_0', 's0', 'Host', true, false, STARTER_FACTIONS[0].id);
  addPlayer(conquest, 'seat_1', 's1', 'Guest', false, false, STARTER_FACTIONS[0].id);
  assert.notEqual(
    conquest.players.seat_1.factionId,
    conquest.players.seat_0.factionId
  );
  assert.equal(setFaction(conquest, 'seat_1', STARTER_FACTIONS[0]).ok, false);
  assert.equal(setFaction(conquest, 'seat_1', STARTER_FACTIONS[1]).ok, true);

  conquest.players.seat_0.ready = true;
  conquest.players.seat_1.ready = true;
  conquest.players.seat_1.factionId = conquest.players.seat_0.factionId;
  assert.equal(canStartMatch(conquest), false);
  conquest.players.seat_1.factionId = STARTER_FACTIONS[1].id;
  assert.equal(canStartMatch(conquest), true);

  const duel = createInitialState(
    'MIRROR',
    {
      maxSeats: 2,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      mode: 'duel',
      maxRounds: 3,
    },
    STARTER_FACTIONS
  );
  addPlayer(duel, 'seat_0', 'd0', 'Host', true, false, STARTER_FACTIONS[0].id);
  addPlayer(duel, 'seat_1', 'd1', 'Guest', false, false, STARTER_FACTIONS[0].id);
  assert.equal(
    setFaction(duel, 'seat_1', STARTER_FACTIONS[0]).ok,
    true
  );
});

test('Dynamic weather ticks (corrosion, storm 2-turn expiry), engine_neighbor, damage_choose, and move_enemy_row', () => {
  const state = setupPlayingMatch();
  state.players.seat_0.hand = [
    { uid: 'e1', cardId: 'lov_engine' }, // Altar Dagon (back, +1 neighbors at turn end)
    { uid: 'u1', cardId: 'lov_nyarla' }, // 6 back shadow
    { uid: 'mv', cardId: 'lov_mover' }, // move_enemy_row (-1)
    { uid: 'dc', cardId: 'lov_tindalos' }, // damage_choose (-3)
  ];
  state.players.seat_1.hand = [
    { uid: 'k1', cardId: 'kos_gravital' }, // 7 front steel
    { uid: 'k2', cardId: 'kos_qu' }, // 9 front fire
    { uid: 'st', cardId: 'kos_storm' }, // 2-turn storm
    { uid: 'co', cardId: 'kos_satyriac' }, // 4 back
  ];

  // seat_0 plays u1 then seat_1 plays k1, seat_0 plays e1 adjacent to u1 -> end of turn buffs u1 (+1)
  playCard(state, 'seat_0', { cardUid: 'u1', targetRow: 'back' });
  playCard(state, 'seat_1', { cardUid: 'k1', targetRow: 'front' });
  playCard(state, 'seat_0', { cardUid: 'e1', targetRow: 'back' });
  assert.equal(state.board.seat_0.back[0].permanentBonus, 1);

  // seat_1 plays Storm on seat_0 back row -> next turn start for seat_0 ticks -2 on u1 & e1 and turnsLeft becomes 1
  playCard(state, 'seat_1', {
    cardUid: 'st',
    targetSeatId: 'seat_0',
    targetRow: 'back',
  });
  assert.equal(state.board.seat_0.back[0].permanentBonus, -1); // +1 - 2
  assert.equal(state.board.seat_0.back[1].permanentBonus, -2);
  assert.equal(state.board.seat_0.weather.back?.turnsLeft, 1);

  // seat_0 uses move_enemy_row on k1 -> moves k1 from front to back & deals -1
  playCard(state, 'seat_0', {
    cardUid: 'mv',
    targetRow: 'front',
    targetCardUid: 'k1',
  });
  assert.equal(state.board.seat_1.front.length, 0);
  assert.equal(state.board.seat_1.back.length, 1);
  assert.equal(state.board.seat_1.back[0].permanentBonus, -1);

  // seat_1 plays k2 -> seat_0 turn starts -> storm ticks 2nd time & expires to null!
  playCard(state, 'seat_1', { cardUid: 'k2', targetRow: 'front' });
  assert.equal(state.board.seat_0.weather.back, null);

  // seat_0 uses damage_choose on k1 specifically (not k2!)
  playCard(state, 'seat_0', {
    cardUid: 'dc',
    targetRow: 'front',
    targetCardUid: 'k1',
  });
  assert.equal(state.board.seat_1.back[0].permanentBonus, -4);
  assert.equal(state.board.seat_1.front[0].permanentBonus, 0);
});

test('Spy inserts in middle of opponent front row to break Spatial Link and draws 1 card', () => {
  const state = setupPlayingMatch();
  state.players.seat_0.hand = [
    { uid: 'a1', cardId: 'lov_starspawn' },
    { uid: 'a2', cardId: 'lov_byakhee' },
  ];
  state.players.seat_1.hand = [
    { uid: 's1', cardId: 'kos_colonial' },
    { uid: 's2', cardId: 'kos_gravital' },
  ];
  state.players.seat_1.deck = [{ uid: 'draw1', cardId: 'kos_qu' }];

  playCard(state, 'seat_0', { cardUid: 'a1', targetRow: 'front' });
  playCard(state, 'seat_1', { cardUid: 's2', targetRow: 'front' });
  playCard(state, 'seat_0', { cardUid: 'a2', targetRow: 'front' });

  let seat0Score = computeSeatTotal(
    state.board.seat_0,
    state.arena,
    state.config.mechanics
  );
  assert.equal(seat0Score.front.units.a1.linkBonus, 2);

  const spyRes = playCard(state, 'seat_1', {
    cardUid: 's1',
    targetSeatId: 'seat_0',
    targetRow: 'front',
  });
  assert.equal(spyRes.ok, true);
  assert.equal(state.board.seat_0.front[1].uid, 's1');
  assert.equal(state.players.seat_1.hand[0].uid, 'draw1');

  seat0Score = computeSeatTotal(
    state.board.seat_0,
    state.arena,
    state.config.mechanics
  );
  assert.equal(seat0Score.front.units.a1.linkBonus, 0);
});

test('Phantom Bluff, Overclock, Leader clear hazard weather, and forfeitPlayer', () => {
  const state = setupPlayingMatch();
  state.players.seat_0.hand = [
    { uid: 'p_honest', cardId: 'lov_nyarla' },
    { uid: 'c2', cardId: 'lov_starspawn' },
  ];
  state.players.seat_1.hand = [
    { uid: 'u1', cardId: 'kos_gravital' },
    { uid: 'u2', cardId: 'kos_qu' },
  ];

  playCard(state, 'seat_0', {
    cardUid: 'p_honest',
    targetRow: 'back',
    faceDown: true,
    claim: 'strong',
  });
  const ch1 = challengePhantom(state, 'seat_1', {
    targetSeatId: 'seat_0',
    cardUid: 'p_honest',
  });
  assert.equal(ch1.ok, true);
  assert.equal(state.board.seat_0.back[0].revealBonus, 4);

  // Kosemen leader clears corrosion on own row while keeping rally
  state.board.seat_1.weather.front = { type: 'corrosion', turnsLeft: null };
  state.board.seat_1.weather.back = { type: 'rally', turnsLeft: null };
  assert.equal(useLeaderSkill(state, 'seat_1').ok, true);
  assert.equal(state.board.seat_1.weather.front, null);
  assert.equal(state.board.seat_1.weather.back?.type, 'rally');

  // Forfeit on disconnect timeout
  assert.equal(forfeitPlayer(state, 'seat_0'), true);
  assert.equal(state.phase, 'match_over');
  assert.equal(state.winnerSeatId, 'seat_1');

  assert.equal(rematch(state, () => 0), true);
  assert.equal(state.phase, 'mulligan');
  state.phase = 'match_over';
  assert.equal(returnToLobby(state), true);
  assert.equal(state.phase, 'lobby');
});

test('Armor, Shield, Immune, Lock, Purify, Resilient carryover, and new battle effects', () => {
  const state = setupPlayingMatch();
  state.players.seat_0.hand = [
    { uid: 'mg', cardId: 'lov_migo' }, // drain_choose 2
    { uid: 'et', cardId: 'lov_elderthing' }, // boost_per_tag 2 (Elder, Cosmic)
    { uid: 'ng', cardId: 'lov_nightgaunt' }, // 5 any void, resilient + immune
    { uid: 'sc', cardId: 'lov_scholar' }, // purify_row (+1 armor)
    { uid: 'td', cardId: 'lov_tindalos' }, // damage_choose 3
    { uid: 'sp', cardId: 'lov_starspawn' }, // Cosmic tag
  ];
  state.players.seat_1.hand = [
    { uid: 'sr', cardId: 'kos_sauro' }, // 7 front flesh, armor 2, shield true
    { uid: 'sy', cardId: 'kos_symbiote' }, // lock_unit 1
    { uid: 'rh', cardId: 'kos_ruinhaunter' }, // scorch_highest 8
    { uid: 'kf', cardId: 'kos_killerfolk' }, // damage_row_all 2
    { uid: 'en', cardId: 'kos_engine' }, // engine_damage 1
    { uid: 'as', cardId: 'kos_astero' }, // 5 back void, immune + resilient
    { uid: 'tb', cardId: 'kos_toolbreeder' }, // shield_row_all +1 armor
    { uid: 'md', cardId: 'kos_modular' }, // boost_per_element 2 (steel)
    { uid: 'st1', cardId: 'lov_cultist' }, // 4 back steel (for boost_per_element)
  ];

  // seat_0 plays Star-Spawn (Cosmic tag), seat_1 plays Saurosapient (shield + 2 armor)
  playCard(state, 'seat_0', { cardUid: 'sp', targetRow: 'front' });
  playCard(state, 'seat_1', { cardUid: 'sr', targetRow: 'front' });
  assert.equal(state.board.seat_1.front[0].shield, true);
  assert.equal(state.board.seat_1.front[0].armor, 2);

  // seat_0 plays Tindalos (-3) targeting Saurosapient -> blocked completely by Shield!
  playCard(state, 'seat_0', {
    cardUid: 'td',
    targetRow: 'front',
    targetCardUid: 'sr',
  });
  assert.equal(state.board.seat_1.front[0].shield, false);
  assert.equal(state.board.seat_1.front[0].armor, 2);
  assert.equal(state.board.seat_1.front[0].permanentBonus, 0);

  // seat_1 plays Engine Damage (Simbiosis Aktif) -> deals 1 at turn end to seat_0 top
  playCard(state, 'seat_1', { cardUid: 'en', targetRow: 'back' });
  assert.equal(state.board.seat_0.front[0].permanentBonus, -1);

  // seat_0 plays Mi-Go Drain (-2) on Saurosapient -> absorbed by 2 Armor, so 0 power lost -> +0 drain
  playCard(state, 'seat_0', {
    cardUid: 'mg',
    targetRow: 'back',
    targetCardUid: 'sr',
  });
  assert.equal(state.board.seat_1.front[0].armor, 0);
  assert.equal(state.board.seat_1.front[0].permanentBonus, 0);
  assert.equal(state.board.seat_0.back[0].permanentBonus, 0);

  // seat_1 plays Symbiote Host (lock_unit -1) on seat_0 Mi-Go -> locks and deals -1
  playCard(state, 'seat_1', {
    cardUid: 'sy',
    targetRow: 'back',
    targetCardUid: 'mg',
  });
  assert.equal(state.board.seat_0.back[0].locked, true);
  assert.equal(state.board.seat_0.back[0].permanentBonus, -1);

  // seat_0 plays Scholar (purify_row +1 armor) on back -> unlocks Mi-Go, heals -1 to 0, gives +1 armor
  playCard(state, 'seat_0', { cardUid: 'sc', targetRow: 'back' });
  assert.equal(state.board.seat_0.back[0].locked, false);
  assert.equal(state.board.seat_0.back[0].permanentBonus, 0);
  assert.equal(state.board.seat_0.back[0].armor, 1);

  // seat_1 plays Asteromorph (immune + resilient) in back
  playCard(state, 'seat_1', { cardUid: 'as', targetRow: 'back' });
  assert.equal(state.board.seat_1.back[2].immune, true);
  assert.equal(state.board.seat_1.back[2].resilient, true);

  // seat_0 plays Night-Gaunt (resilient) & Elder Thing (boost_per_tag: Star-Spawn + Tindalos + Night-Gaunt have Cosmic = 3x2 = +6!)
  playCard(state, 'seat_0', { cardUid: 'ng', targetRow: 'back' });
  playCard(state, 'seat_1', { cardUid: 'kf', targetRow: 'front' }); // -2 row_all to seat_0 front
  playCard(state, 'seat_0', { cardUid: 'et', targetRow: 'back' });
  const elderOnBoard = state.board.seat_0.back.find((c) => c.uid === 'et')!;
  assert.equal(elderOnBoard.permanentBonus, 6); // Star-Spawn + Tindalos + Night-Gaunt share Cosmic tag

  // Scorch highest + Shield/Armor row + Boost per element
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'rh', targetRow: 'back' }).ok,
    true
  ); // Scorches Elder Thing (4+4=8 >= 8)!
  assert.equal(state.board.seat_0.back.some((c) => c.uid === 'et'), false);
  assert.equal(state.players.seat_0.discardCount, 1);

  // seat_0 has no cards in hand -> seat_0 auto-passed! Now seat_1 plays st1 (steel), Tool Breeder (shield_row_all), Modular (boost_per_element)
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'st1', targetRow: 'back' }).ok,
    true
  );
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'tb', targetRow: 'back' }).ok,
    true
  );
  assert.equal(state.board.seat_1.back[0].shield, true); // kos_engine got Shield 1x
  assert.equal(state.board.seat_1.back[0].armor, 1);

  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'md', targetRow: 'back' }).ok,
    true
  );
  const modularOnBoard = state.board.seat_1.back.find((c) => c.uid === 'md')!;
  assert.equal(modularOnBoard.permanentBonus, 2); // matches st1 (steel) -> +2!

  passTurn(state, 'seat_1');
  assert.equal(state.phase, 'round_summary');
  continueNextRound(state, () => 0);
  assert.equal(state.phase, 'playing');
  // Both Night-Gaunt (back) and Asteromorph (back) carried over once with resilient consumed!
  assert.equal(state.board.seat_0.back.some((c) => c.uid === 'ng' && c.resilient === false), true);
  assert.equal(state.board.seat_1.back.some((c) => c.uid === 'as' && c.resilient === false), true);
});

test('MAX_ROW_CARDS enforces 7 cards per row including Spy', () => {
  const state = setupPlayingMatch();
  for (let i = 0; i < MAX_ROW_CARDS; i++) {
    state.board.seat_0.front.push({
      uid: `f_${i}`,
      cardId: 'lov_starspawn',
      factionId: 'faction_lovecraft',
      ownerSeatId: 'seat_0',
      faceDown: false,
      claim: null,
      power: 8,
      element: 'fire',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    });
  }
  state.players.seat_0.hand = [{ uid: 'extra', cardId: 'lov_byakhee' }];
  state.players.seat_1.hand = [{ uid: 'spy', cardId: 'kos_colonial' }];

  const overfill = playCard(state, 'seat_0', {
    cardUid: 'extra',
    targetRow: 'front',
  });
  assert.equal(overfill.ok, false);

  passTurn(state, 'seat_0');
  const spyFull = playCard(state, 'seat_1', {
    cardUid: 'spy',
    targetSeatId: 'seat_0',
    targetRow: 'front',
  });
  assert.equal(spyFull.ok, false);
});

test('stabilize_row grants Overload immunity and lock_unit removes it', () => {
  const state = setupPlayingMatch();
  const stabilizerDef = {
    id: 'test_stab',
    name: 'Chrono Anchor',
    type: 'unit' as const,
    row: 'front' as const,
    power: 9,
    element: 'clockwork' as const,
    effect: 'stabilize_row' as const,
    effectValue: 1,
    description: 'Kebal Overload sebaris +1 Armor.',
  };
  state.factionsSnapshot.faction_lovecraft.cards.push(stabilizerDef);
  state.players.seat_0.hand = [
    { uid: 'heavy', cardId: 'lov_cthulhu' }, // 9 front
    { uid: 'stab', cardId: 'test_stab' }, // 9 front stabilize_row (+1 armor) -> total 18? Wait, add another 4 or play over 18
    { uid: 'extra', cardId: 'lov_byakhee' }, // 4 any
  ];
  state.players.seat_1.hand = [
    { uid: 'k1', cardId: 'kos_gravital' },
    { uid: 'lk', cardId: 'kos_symbiote' }, // lock_unit
  ];

  assert.equal(playCard(state, 'seat_0', { cardUid: 'heavy', targetRow: 'front' }).ok, true);
  assert.equal(playCard(state, 'seat_1', { cardUid: 'k1', targetRow: 'front' }).ok, true);
  assert.equal(playCard(state, 'seat_0', { cardUid: 'stab', targetRow: 'front' }).ok, true);

  assert.equal(state.board.seat_0.front[0].overloadImmune, true);
  assert.equal(state.board.seat_0.front[0].armor, 1);
  assert.equal(state.board.seat_0.front[1].overloadImmune, true);

  // seat_1 locks heavy -> removes overloadImmune!
  assert.equal(
    playCard(state, 'seat_1', {
      cardUid: 'lk',
      targetRow: 'front',
      targetCardUid: 'heavy',
    }).ok,
    true
  );
  assert.equal(state.board.seat_0.front[0].locked, true);
  assert.equal(state.board.seat_0.front[0].overloadImmune, false);

  // seat_0 plays extra (4) -> rawTotal = 9-1 (or armor 1 absorbs lock -1 so 9) + 9 + 4 = 22 > 18 -> heavy takes Overload because lock stripped overloadImmune!
  assert.equal(playCard(state, 'seat_0', { cardUid: 'extra', targetRow: 'front' }).ok, true);
  const total = computeSeatTotal(state.board.seat_0, state.arena, state.config.mechanics);
  assert.equal(total.front.overloadTriggered, true);
  assert.equal(total.front.overloadedUid, 'heavy');
});

test('Order skill, Deathwish, mark_bounty claim, and summon_graveyard mechanics work and respect Lock', () => {
  const state = setupPlayingMatch();

  state.factionsSnapshot.faction_lovecraft.cards.push(
    {
      id: 'test_order_unit',
      name: 'Artiler Ord',
      type: 'unit',
      row: 'back',
      power: 5,
      element: 'clockwork',
      effect: 'none',
      effectValue: 0,
      orderEffect: 'damage_enemy',
      orderValue: 3,
      description: 'Order: serang -3.',
    },
    {
      id: 'test_dw_unit',
      name: 'Nabi Wasiat',
      type: 'unit',
      row: 'front',
      power: 4,
      element: 'psychic',
      effect: 'none',
      effectValue: 0,
      deathwishEffect: 'buff_neighbors',
      deathwishValue: 3,
      description: 'Deathwish: +3 ke tetangga.',
    },
    {
      id: 'test_bounty_caster',
      name: 'Pemburu Kosmik',
      type: 'unit',
      row: 'back',
      power: 4,
      element: 'venom',
      effect: 'mark_bounty',
      effectValue: 1,
      description: 'Tandai Buruan & -1.',
    },
    {
      id: 'test_necro',
      name: 'Pemanggil Kubur',
      type: 'unit',
      row: 'front',
      power: 3,
      element: 'shadow',
      effect: 'summon_graveyard',
      effectValue: 6,
      description: 'Bangkitkan unit ≤6 dari kuburan.',
    }
  );

  state.players.seat_0.hand = [
    { uid: 'ord1', cardId: 'test_order_unit' },
    { uid: 'bnt1', cardId: 'test_bounty_caster' },
    { uid: 'nec1', cardId: 'test_necro' },
    { uid: 'dmg1', cardId: 'lov_tindalos' }, // damage_choose -3
  ];
  state.players.seat_0.deck = [{ uid: 'd_draw', cardId: 'lov_starspawn' }];
  state.players.seat_0.discardPile = [{ uid: 'dead1', cardId: 'lov_deepone' }]; // 5 power <= 6
  state.players.seat_0.discardCount = 1;

  state.players.seat_1.hand = [
    { uid: 'dw1', cardId: 'test_dw_unit' }, // 4 power psychic
    { uid: 'nb1', cardId: 'kos_gravital' }, // 7 power steel neighbor
    { uid: 'u_low', cardId: 'kos_satyriac' }, // 4 power back
    { uid: 'lk_ord', cardId: 'kos_symbiote' }, // lock_unit
  ];

  // 1. seat_0 places Order unit -> NOT ready on placement turn!
  assert.equal(playCard(state, 'seat_0', { cardUid: 'ord1', targetRow: 'back' }).ok, true);
  assert.equal(state.board.seat_0.back[0].orderReady, false);

  // 2. seat_1 places Deathwish unit
  assert.equal(playCard(state, 'seat_1', { cardUid: 'dw1', targetRow: 'front' }).ok, true);

  // Now it's seat_0's turn -> Order unit IS ready! Activate it without spending card action!
  assert.equal(state.board.seat_0.back[0].orderReady, true);
  assert.equal(activateUnitOrder(state, 'seat_0', { cardUid: 'ord1', targetCardUid: 'dw1' }).ok, true);
  assert.equal(state.board.seat_0.back[0].orderUsed, true);
  assert.equal(state.board.seat_1.front[0].permanentBonus, -3); // 4 - 3 = 1 -> Deathwish triggered on floor 1
  assert.equal(state.board.seat_1.front[0].deathwishTriggered, true);

  // 3. seat_0 STILL has its card play this turn -> summon_graveyard revives lov_deepone!
  assert.equal(playCard(state, 'seat_0', { cardUid: 'nec1', targetRow: 'front' }).ok, true);
  assert.equal(state.board.seat_0.front.some((c) => c.cardId === 'lov_deepone'), true);
  assert.equal(state.players.seat_0.discardPile.length, 0);

  // 4. seat_1 places u_low (4 power, back), seat_0 marks Bounty on it and drops it to 1 -> claims +1 card & +2 ally buff!
  assert.equal(playCard(state, 'seat_1', { cardUid: 'u_low', targetRow: 'back' }).ok, true);
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'bnt1',
      targetRow: 'back',
      targetCardUid: 'u_low',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.back[0].bounty, true);

  assert.equal(playCard(state, 'seat_1', { cardUid: 'nb1', targetRow: 'front' }).ok, true);
  const handBeforeClaim = state.players.seat_0.hand.length;
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'dmg1',
      targetRow: 'back',
      targetCardUid: 'u_low',
    }).ok,
    true
  );
  // u_low dropped to 4 - 1 - 3 = 0 -> floor 1 -> Bounty claimed! (dmg1 consumed, d_draw drawn)
  assert.equal(state.board.seat_1.back[0].bounty, false);
  assert.equal(state.players.seat_0.hand.length, handBeforeClaim);
  assert.equal(state.players.seat_0.hand[0]?.uid, 'd_draw');
  assert.equal(state.board.seat_0.front.some((c) => c.bonusHistory.some((h) => h.label === 'Klaim Buruan')), true);

  // 5. seat_1 locks nec1 -> verify locked state prevents future abilities
  assert.equal(
    playCard(state, 'seat_1', {
      cardUid: 'lk_ord',
      targetRow: 'back',
      targetCardUid: 'nec1',
    }).ok,
    true
  );
  assert.equal(state.board.seat_0.front.find((c) => c.uid === 'nec1')?.locked, true);
});

test('4-player FFA mode cycles 4 seats, targets specific opponent via targetUnitSeatId, scores round, and handles partial walkover', () => {
  const state = createInitialState(
    'FFA4P',
    {
      maxSeats: 4,
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical },
      vsBot: false,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'P1', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'P2', false, false, 'faction_kosemen');
  addPlayer(state, 'seat_2', 's2', 'P3', false, false, 'faction_lovecraft');
  addPlayer(state, 'seat_3', 's3', 'P4', false, false, 'faction_kosemen');

  for (const s of ['seat_0', 'seat_1', 'seat_2', 'seat_3']) {
    toggleReady(state, s);
  }
  assert.equal(canStartMatch(state), true);

  startMatch(state, () => 0);
  for (const s of ['seat_0', 'seat_1', 'seat_2', 'seat_3']) {
    mulliganConfirm(state, s);
  }
  assert.equal(state.phase, 'playing');
  assert.equal(state.activeSeatId, 'seat_0');

  state.players.seat_0.hand = [{ uid: 'p0_c', cardId: 'lov_starspawn' }]; // 8 power front
  state.players.seat_1.hand = [{ uid: 'p1_c', cardId: 'kos_gravital' }]; // 7 power front
  state.players.seat_2.hand = [{ uid: 'p2_c', cardId: 'lov_cthulhu' }]; // 9 power front
  state.players.seat_3.hand = [{ uid: 'p3_c', cardId: 'lov_tindalos' }]; // damage_choose -3

  assert.equal(playCard(state, 'seat_0', { cardUid: 'p0_c', targetRow: 'front' }).ok, true);
  assert.equal(state.activeSeatId, 'seat_1');
  assert.equal(playCard(state, 'seat_1', { cardUid: 'p1_c', targetRow: 'front' }).ok, true);
  assert.equal(state.activeSeatId, 'seat_2');
  assert.equal(playCard(state, 'seat_2', { cardUid: 'p2_c', targetRow: 'front' }).ok, true);
  assert.equal(state.activeSeatId, 'seat_3');

  // seat_3 specifically targets seat_2's Cthulhu (9 -> 6) using targetUnitSeatId!
  assert.equal(
    playCard(state, 'seat_3', {
      cardUid: 'p3_c',
      targetRow: 'front',
      targetCardUid: 'p2_c',
      targetUnitSeatId: 'seat_2',
    }).ok,
    true
  );
  assert.equal(state.board.seat_2.front[0].permanentBonus, -3);
  assert.equal(state.board.seat_0.front[0].permanentBonus, 0);

  // All hands empty after 1 card -> auto-pass resolves round 1!
  assert.equal(state.phase, 'round_summary');
  // Scores: seat_0=8, seat_1=7, seat_2=6, seat_3=4 -> seat_0 wins round 1!
  assert.equal(state.roundHistory[0].winnerSeatId, 'seat_0');
  assert.equal(state.players.seat_0.gems, 1);

  continueNextRound(state, () => 0);
  assert.equal(state.phase, 'playing');

  // seat_2 forfeits in 4P -> match does NOT abort! seat_2 becomes disconnected/passed
  assert.equal(forfeitPlayer(state, 'seat_2'), true);
  assert.equal(state.phase, 'playing');
  assert.equal(state.players.seat_2.passed, true);
});

test('addPlayer skips <12 card WIP factions so 5-player Bot matches start cleanly in lobby', () => {
  const wipFaction = {
    ...STARTER_FACTIONS[0],
    id: 'wip_unity',
    authorName: 'Unity WIP',
    cards: STARTER_FACTIONS[0].cards.slice(0, 1),
  };
  const state = createInitialState(
    'BOT5P',
    {
      maxSeats: 5,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: true,
      botDifficulty: 'tactical',
    },
    [STARTER_FACTIONS[0], STARTER_FACTIONS[1], wipFaction]
  );

  addPlayer(state, 'seat_0', 's0', 'Player', true, false, 'faction_lovecraft');
  for (let i = 1; i < 5; i++) {
    addPlayer(state, `seat_${i}`, null, `Bot ${i}`, false, true, 'wip_unity');
  }

  for (let i = 1; i < 5; i++) {
    assert.notEqual(state.players[`seat_${i}`].factionId, 'wip_unity');
  }
  toggleReady(state, 'seat_0');
  assert.equal(canStartMatch(state), true);
  startMatch(state, () => 0);
  assert.equal(state.phase, 'mulligan');
});

test('Perang Lord 6P: council vote, Goblin Boss raid, deck recycle, tech draft & elimination', () => {
  const state = createInitialState(
    'CQ6P',
    {
      maxSeats: 6,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: true,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 6; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      i === 0 ? 'sess_0' : null,
      `Lord ${i + 1}`,
      i === 0,
      i > 0,
      factionIds[i % factionIds.length]
    );
    if (i === 0) toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 4,
    enabledEvents: ['goblin_raid'],
    goblinEnabled: true,
    goblinBaseHp: 8,
  });

  assert.equal(state.phase, 'mulligan');
  assert.ok(state.conquest);
  assert.equal(state.conquest.territories.length, 10);

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  assert.equal(state.phase, 'council_vote');

  const neutralTerr = state.conquest.territories.find((t) => t.ownerSeatId === null);
  assert.ok(neutralTerr, 'Expected at least 1 neutral territory');

  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, neutralTerr.id, () => 0.1);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.conquest.contestedTerritoryId, neutralTerr.id);
  assert.ok(state.conquest.goblinRaid?.active);

  // Give active seat a damage unit to strike Goblin Boss directly
  const activeSeat = state.activeSeatId!;
  const faction = state.factionsSnapshot[state.players[activeSeat].factionId];
  const dmgCard =
    faction.cards.find(
      (c) =>
        c.type === 'unit' &&
        (c.effect === 'damage_enemy_top' || c.effect === 'damage_choose') &&
        (c.effectValue ?? 0) > 0
    ) ?? faction.cards.find((c) => c.type === 'unit');
  assert.ok(dmgCard);

  const hpBefore = state.conquest.goblinRaid!.bossHp;
  if (dmgCard.effect === 'damage_enemy_top' || dmgCard.effect === 'damage_choose') {
    const handCard = { uid: 'test_gob_strike_1', cardId: dmgCard.id };
    state.players[activeSeat].hand.push(handCard);
    const res = playCard(state, activeSeat, {
      cardUid: handCard.uid,
      targetRow: dmgCard.row === 'back' ? 'back' : 'front',
      targetGoblin: true,
    });
    assert.equal(res.ok, true);
    assert.ok(state.conquest.goblinRaid!.bossHp < hpBefore);
  }

  // Simulate Goblin Boss HP dropping to defeat threshold via direct damage if still > 0
  while (!state.conquest.goblinRaid!.defeated && state.phase === 'playing') {
    const curr = state.activeSeatId!;
    const cFac = state.factionsSnapshot[state.players[curr].factionId];
    const atk = cFac.cards.find(
      (c) =>
        c.type === 'unit' &&
        (c.effect === 'damage_enemy_top' || c.effect === 'damage_choose' || c.effect === 'scorch_highest')
    );
    if (!atk) break;
    const inst = { uid: `test_gob_atk_${curr}_${Math.random()}`, cardId: atk.id };
    state.players[curr].hand.push(inst);
    playCard(state, curr, {
      cardUid: inst.uid,
      targetRow: atk.row === 'back' ? 'back' : 'front',
      targetGoblin: true,
    });
  }

  // Ensure seat_0 scores highest by placing one strong unit before passing all seats
  if (!state.players['seat_0'].passed && state.activeSeatId === 'seat_0') {
    const firstUnit = state.players['seat_0'].hand[0];
    if (firstUnit) {
      playCard(state, 'seat_0', { cardUid: firstUnit.uid, targetRow: 'front' });
    }
  }

  // Empty seat_0 deck into discardPile to verify auto-recycle on next round draw
  state.players['seat_0'].discardPile.push(...state.players['seat_0'].deck);
  state.players['seat_0'].discardCount = state.players['seat_0'].discardPile.length;
  state.players['seat_0'].deck = [];

  // Pass remaining active seats to resolve Round 1
  for (let guard = 0; guard < 12 && state.phase === 'playing'; guard++) {
    const curr = state.activeSeatId;
    if (!curr) break;
    passTurn(state, curr);
  }

  assert.equal(state.phase, 'round_summary');
  // Continue to Tech Draft phase
  for (const sid of state.turnOrder) {
    state.players[sid].roundContinueReady = true;
  }
  continueNextRound(state, () => 0.2);
  assert.equal(state.phase, 'tech_draft');
  assert.ok(state.players['seat_0'].deck.length > 0, 'Empty deck should recycle from graveyard');

  for (const sid of state.turnOrder) {
    const offer = state.conquest.techOffers[sid]?.[0];
    if (offer) {
      conquestPickTech(state, sid, offer.id, () => 0.1);
    }
  }
  assert.equal(state.phase, 'council_vote');

  // Round 2: all Lords vote for seat_5's only territory; seat_0 wins it -> seat_5 is eliminated!
  const seat5Terr = state.conquest.territories.find((t) => t.ownerSeatId === 'seat_5');
  assert.ok(seat5Terr, 'Expected seat_5 to own a capital territory');
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, seat5Terr.id, () => 0.1);
  }
  assert.equal(state.phase, 'playing');
  assert.equal(state.conquest.contestedTerritoryId, seat5Terr.id);

  // Boost seat_0 above everyone & clear Goblin if active so seat_0 captures seat5Terr
  if (state.conquest.goblinRaid) {
    state.conquest.goblinRaid.defeated = true;
  }
  const boostUnit = state.players['seat_0'].hand.find((h) => {
    const def = state.factionsSnapshot[state.players['seat_0'].factionId].cards.find(
      (c) => c.id === h.cardId
    );
    return def?.type === 'unit';
  });
  if (boostUnit && state.activeSeatId === 'seat_0') {
    playCard(state, 'seat_0', { cardUid: boostUnit.uid, targetRow: 'front' });
  }
  // Ensure seat_0 has strictly highest score on board (above defender +2)
  if (state.board['seat_0'].front[0]) {
    state.board['seat_0'].front[0].permanentBonus += 25;
  } else {
    state.board['seat_0'].front.push({
      uid: 'test_s0_capture',
      cardId: STARTER_FACTIONS[0].cards[0].id,
      factionId: STARTER_FACTIONS[0].id,
      ownerSeatId: 'seat_0',
      faceDown: false,
      claim: null,
      power: 25,
      element: 'frost',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    });
  }

  for (let guard = 0; guard < 12 && state.phase === 'playing'; guard++) {
    const curr = state.activeSeatId;
    if (!curr) break;
    passTurn(state, curr);
  }
  assert.equal(state.phase, 'round_summary');
  assert.equal(seat5Terr.ownerSeatId, 'seat_0');
  assert.ok(
    state.conquest.eliminatedSeats.includes('seat_5'),
    'seat_5 should be eliminated upon losing last territory'
  );
  assert.equal(state.players['seat_5'].passed, true, 'Eliminated seat should be marked passed');
});

test('Perang Lord: 2 remaining bots with empty hands & graveyard cards auto-pass instead of looping infinitely', () => {
  const state = createInitialState(
    'BOTINF',
    {
      maxSeats: 4,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: true,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 4; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      i === 0 ? 'sess_0' : null,
      `Lord ${i + 1}`,
      i === 0,
      i > 0,
      factionIds[i % factionIds.length]
    );
    if (i === 0) toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 3,
    enabledEvents: ['clear_skies'],
    goblinEnabled: false,
  });

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  const targetTerr = state.conquest!.territories[0].id;
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, targetTerr, () => 0.1);
  }
  assert.equal(state.phase, 'playing');

  // seat_0 and seat_3 have already passed; only 2 bots (seat_1 & seat_2) remain active
  state.players['seat_0'].passed = true;
  state.players['seat_3'].passed = true;
  state.activeSeatId = 'seat_1';

  const makeRecycleCards = (fId: string) =>
    state.factionsSnapshot[fId].cards.slice(0, 4).map((c, idx) => ({
      uid: `grav_${fId}_${idx}`,
      cardId: c.id,
    }));

  const f1 = state.players['seat_1'].factionId;
  const f2 = state.players['seat_2'].factionId;
  const c1 =
    state.factionsSnapshot[f1].cards.find((c) => c.type === 'weather') ??
    state.factionsSnapshot[f1].cards[0];
  const c2 =
    state.factionsSnapshot[f2].cards.find((c) => c.type === 'weather') ??
    state.factionsSnapshot[f2].cards[0];

  state.players['seat_1'].hand = [{ uid: 'b1_last', cardId: c1.id }];
  state.players['seat_1'].deck = [];
  state.players['seat_1'].discardPile = makeRecycleCards(f1);
  state.players['seat_1'].discardCount = state.players['seat_1'].discardPile.length;

  state.players['seat_2'].hand = [{ uid: 'b2_last', cardId: c2.id }];
  state.players['seat_2'].deck = [];
  state.players['seat_2'].discardPile = makeRecycleCards(f2);
  state.players['seat_2'].discardCount = state.players['seat_2'].discardPile.length;

  let steps = 0;
  while (state.phase === 'playing' && steps < 10) {
    steps += 1;
    const active = state.activeSeatId;
    if (!active) break;
    runBotTurnStep(state, active);
  }

  assert.equal(state.phase, 'round_summary');
  assert.ok(steps <= 6, `Expected loop termination within <=6 steps, got ${steps}`);
  assert.equal(state.players['seat_1'].passed, true);
  assert.equal(state.players['seat_2'].passed, true);
  assert.equal(state.players['seat_1'].hand.length, 0);
  assert.equal(state.players['seat_2'].hand.length, 0);
});

test('Perang Lord Poin 1 fixes: shared score sync, sabotage_strike Shield/deferred trigger, scars carryover & forfeit recovery', () => {
  const state = createInitialState(
    'POIN1F',
    {
      maxSeats: 4,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic, scars: true },
      vsBot: false,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 4; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      `sess_${i}`,
      `Lord ${i + 1}`,
      i === 0,
      false,
      factionIds[i % factionIds.length]
    );
    toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 3,
    enabledEvents: ['clear_skies'],
    goblinEnabled: false,
  });

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  assert.equal(state.phase, 'council_vote');

  // 3 seats vote; seat_3 forfeits during council_vote -> releases seat_3 territory & auto-finalizes vote
  const seat3Terr = state.conquest!.territories.find((t) => t.ownerSeatId === 'seat_3');
  assert.ok(seat3Terr);
  const voteTerr = state.conquest!.territories[0].id;
  conquestCastVote(state, 'seat_0', voteTerr, () => 0.1);
  conquestCastVote(state, 'seat_1', voteTerr, () => 0.1);
  conquestCastVote(state, 'seat_2', voteTerr, () => 0.1);
  assert.equal(forfeitPlayer(state, 'seat_3'), true);
  assert.equal(seat3Terr.ownerSeatId, null);
  assert.equal(state.players['seat_3'].gems, 0);
  assert.equal(state.phase, 'playing');
  // Online turn timer deadline assigned for active human seat
  assert.ok(state.phaseDeadline !== null && state.phaseDeadline >= Date.now() + ONLINE_TURN_TIMEOUT_MS - 5000);

  // Give seat_0 a starting_bonus + link_boost territory (using own capital + a neutral) & verify breakdown parity
  const seat0Cap = state.conquest!.territories.find((t) => t.ownerSeatId === 'seat_0')!;
  const neutralBonusTerr = state.conquest!.territories.find(
    (t) => t.ownerSeatId === null && t.id !== voteTerr
  )!;
  seat0Cap.passive = 'starting_bonus';
  neutralBonusTerr.ownerSeatId = 'seat_0';
  neutralBonusTerr.passive = 'link_boost';

  // Arm sabotage_strike on active seat (seat_A) & verify it defers until rival has a unit, then breaks Shield
  const seatA = state.activeSeatId!;
  const seatB = state.turnOrder.find((id) => id !== seatA && id !== 'seat_3')!;
  state.conquest!.activeTechBuffs[seatA] = ['sabotage_strike'];

  const safeUnitDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  const ensureSafeFrontUnit = (sid: string, tag: string) => {
    const existing = state.players[sid].hand.find((h) => {
      const d = state.factionsSnapshot[state.players[sid].factionId].cards.find(
        (c) => c.id === h.cardId
      );
      return d?.type === 'unit' && d.effect === 'none' && (d.row === 'front' || d.row === 'any');
    });
    if (existing) return existing;
    const injected = { uid: `test_safe_${sid}_${tag}`, cardId: safeUnitDef.id };
    state.factionsSnapshot[state.players[sid].factionId].cards.push(safeUnitDef);
    state.players[sid].hand.push(injected);
    return injected;
  };

  const uA1 = ensureSafeFrontUnit(seatA, 'a1');
  assert.equal(playCard(state, seatA, { cardUid: uA1.uid, targetRow: 'front' }).ok, true);
  // No rival units yet -> sabotage_strike stays armed
  assert.equal(state.conquest!.activeTechBuffs[seatA].includes('sabotage_strike'), true);

  // Advance turns until seatB plays a Shielded unit
  while (state.activeSeatId !== seatB && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  const uB1 = ensureSafeFrontUnit(seatB, 'b1');
  assert.equal(playCard(state, seatB, { cardUid: uB1.uid, targetRow: 'front' }).ok, true);
  const targetOnB = state.board[seatB].front[state.board[seatB].front.length - 1];
  assert.ok(targetOnB);
  targetOnB.shield = true;
  const bonusBeforeSab = targetOnB.permanentBonus;

  // Give seatA another turn and play a 2nd unit to trigger sabotage_strike against Shielded unit
  while (state.activeSeatId !== seatA && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  const uA2 = ensureSafeFrontUnit(seatA, 'a2');
  assert.equal(playCard(state, seatA, { cardUid: uA2.uid, targetRow: 'front' }).ok, true);
  assert.equal(state.conquest!.activeTechBuffs[seatA].includes('sabotage_strike'), false);
  assert.equal(targetOnB.shield, false, 'sabotage_strike should consume Shield first');
  assert.equal(targetOnB.permanentBonus, bonusBeforeSab, 'Shield should prevent -2 power loss');

  // Shared breakdown matches server score for seat_0
  const bd0 = computeConquestSeatBreakdown(
    state.board['seat_0'],
    state.arena,
    state.config.mechanics,
    state.conquest,
    'seat_0'
  );
  assert.equal(bd0.startingBonus, 2);
  assert.equal(bd0.total, computeConquestSeatScore(state, 'seat_0'));

  // Finish Round 1 -> check scars generated and carried over in Round 2
  for (let guard = 0; guard < 10 && state.phase === 'playing'; guard++) {
    passTurn(state, state.activeSeatId!);
  }
  assert.equal(state.phase, 'round_summary');
  const scarExpected = state.roundHistory[0].nextScars[seatB].front;
  assert.ok(scarExpected, 'Expected R1 Conquest front scar to be recorded');

  for (const sid of state.turnOrder) {
    state.players[sid].roundContinueReady = true;
  }
  continueNextRound(state, () => 0.1);
  assert.equal(state.phase, 'tech_draft');
  assert.equal(state.board[seatB].scars.front, scarExpected);
});

test('Perang Lord Poin 2: Goblin Boss threat reduction + immediate tempo buff & Coalition Target diplomacy reward', () => {
  const state = createInitialState(
    'POIN2B',
    {
      maxSeats: 4,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 4; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      `sess_${i}`,
      `Lord ${i + 1}`,
      i === 0,
      false,
      factionIds[i % factionIds.length]
    );
    toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 3,
    enabledEvents: ['goblin_raid'],
    goblinEnabled: true,
    goblinBaseHp: 12,
    goblinThreatBase: 14,
  });

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  assert.equal(state.phase, 'council_vote');

  // seat_0 and seat_1 mark seat_2 as Coalition Target (>=2 votes)
  assert.equal(conquestMarkCoalition(state, 'seat_0', 'seat_2'), true);
  assert.equal(conquestMarkCoalition(state, 'seat_1', 'seat_2'), true);

  const voteTerr = state.conquest!.territories[0].id;
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, voteTerr, () => 0.1);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.conquest!.coalitionTargetSeatId, 'seat_2');
  assert.ok(state.conquest!.goblinRaid?.active);
  const initialThreat = state.conquest!.goblinRaid!.threatScore;

  // Put a unit on seat_2's board so seat_0 can attack Coalition Target, plus give seat_0 an existing unit for buffs
  const safeDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  const dmgDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && (c.effect === 'damage_choose' || c.effect === 'damage_enemy_top') && (c.effectValue ?? 0) >= 2
  )!;
  assert.ok(safeDef && dmgDef);

  const s0Ally = {
    uid: 'p2_s0_ally',
    cardId: safeDef.id,
    factionId: STARTER_FACTIONS[0].id,
    ownerSeatId: 'seat_0',
    faceDown: false,
    claim: null,
    power: safeDef.power,
    element: safeDef.element,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  };
  const s2Victim = {
    uid: 'p2_s2_vic',
    cardId: safeDef.id,
    factionId: STARTER_FACTIONS[0].id,
    ownerSeatId: 'seat_2',
    faceDown: false,
    claim: null,
    power: 8,
    element: safeDef.element,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  };
  state.board['seat_0'].front.push(s0Ally);
  state.board['seat_2'].front.push(s2Victim);

  // Move active turn to seat_0 and attack Coalition Target seat_2
  while (state.activeSeatId !== 'seat_0' && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  const atk1 = { uid: 'p2_atk_coal', cardId: dmgDef.id };
  state.factionsSnapshot[state.players['seat_0'].factionId].cards.push(dmgDef);
  state.players['seat_0'].hand.push(atk1);
  const resCoal = playCard(state, 'seat_0', {
    cardUid: atk1.uid,
    targetRow: dmgDef.row === 'back' ? 'back' : 'front',
    targetCardUid: s2Victim.uid,
    targetUnitSeatId: 'seat_2',
  });
  assert.equal(resCoal.ok, true);
  assert.equal(state.conquest!.coalitionClaimedBy.includes('seat_0'), true);
  assert.ok(s0Ally.permanentBonus >= 2, 'Coalition strike should grant +2 Bonus Koalisi');

  // Advance back to seat_0 and attack Goblin Boss -> Threat drops and tempo buff +1/+2 applies immediately
  const bonusBeforeGob = s0Ally.permanentBonus;
  while (state.activeSeatId !== 'seat_0' && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  if (state.phase === 'playing' && state.activeSeatId === 'seat_0') {
    const atk2 = { uid: 'p2_atk_gob', cardId: dmgDef.id };
    state.players['seat_0'].hand.push(atk2);
    const resGob = playCard(state, 'seat_0', {
      cardUid: atk2.uid,
      targetRow: dmgDef.row === 'back' ? 'back' : 'front',
      targetGoblin: true,
    });
    assert.equal(resGob.ok, true);
    assert.ok(state.conquest!.goblinRaid!.threatScore < initialThreat, 'Goblin Threat should drop when Boss is damaged');
    assert.ok(s0Ally.permanentBonus > bonusBeforeGob, 'Attacker should get immediate tempo buff on damaging Boss');
  }
});

test('Perang Lord Tech Panel: Faction Tech Tree prerequisites/bonuses & Event Random Tech Stats accumulation', () => {
  const state = createInitialState(
    'TECHP1',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 3; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      `sess_${i}`,
      `Lord ${i + 1}`,
      i === 0,
      false,
      factionIds[i % factionIds.length]
    );
    toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 2,
    enabledEvents: ['blizzard'],
    goblinEnabled: false,
    techTreeEnabled: true,
  });

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  assert.equal(state.phase, 'council_vote');
  assert.equal(state.conquest!.techPoints?.seat_0, 1);

  // Prerequisite enforcement: cannot unlock tier 2 before tier 1
  const failTier2 = conquestUnlockTechNode(state, 'seat_0', 'mil_2');
  assert.equal(failTier2.ok, false);

  // Unlock Tier 1 military (1 TP) -> +1 first unit placed in front row
  const okTier1 = conquestUnlockTechNode(state, 'seat_0', 'mil_1');
  assert.equal(okTier1.ok, true);
  assert.equal(state.conquest!.techPoints?.seat_0, 0);
  assert.deepEqual(state.conquest!.unlockedTechNodes?.seat_0, ['mil_1']);

  const terrId = state.conquest!.territories[0].id;
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, terrId, () => 0.1);
  }
  assert.equal(state.phase, 'playing');

  // Play seat_0 first front unit -> verify +1 from mil_1
  while (state.activeSeatId !== 'seat_0' && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  const safeDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  const frontInst = { uid: 'tech_s0_front', cardId: safeDef.id };
  state.factionsSnapshot[state.players['seat_0'].factionId].cards.push(safeDef);
  state.players['seat_0'].hand.push(frontInst);
  assert.equal(playCard(state, 'seat_0', { cardUid: frontInst.uid, targetRow: 'front' }).ok, true);
  const placedFront = state.board['seat_0'].front.find((c) => c.uid === 'tech_s0_front')!;
  assert.ok(placedFront);
  assert.ok(placedFront.bonusHistory.some((h) => h.label.includes('Baris Depan') && h.delta === 1));

  // Finish Round 1 -> winner gets +2 TP & enhanced blizzard stat; non-winner gets +1 TP & base blizzard stat
  if (state.board['seat_0'].front[0]) {
    state.board['seat_0'].front[0].permanentBonus += 20;
  }
  for (let guard = 0; guard < 10 && state.phase === 'playing'; guard++) {
    passTurn(state, state.activeSeatId!);
  }
  assert.equal(state.phase, 'round_summary');

  const s0Evts = state.conquest!.eventTechStats?.seat_0 ?? [];
  const s1Evts = state.conquest!.eventTechStats?.seat_1 ?? [];
  assert.equal(s0Evts.length, 1);
  assert.equal(s0Evts[0].eventType, 'blizzard');
  assert.equal(s0Evts[0].enhanced, true);
  assert.equal(s1Evts.length, 1);
  assert.equal(s1Evts[0].enhanced, false);
  assert.equal(state.conquest!.techPoints?.seat_0, 2);
  assert.equal(state.conquest!.techPoints?.seat_1, 2); // 1 initial + 1 R1 survival

  // Unlock mil_2 (2 TP) then verify aggregated stats & breakdown parity
  assert.equal(conquestUnlockTechNode(state, 'seat_0', 'mil_2').ok, true);
  const agg0 = computeSeatTechStats(state.conquest, 'seat_0');
  assert.equal(agg0.firstFrontPower, 1); // mil_1
  assert.equal(agg0.firstUnitArmor, 2); // blizzard enhanced
  assert.equal(agg0.firstUnitPower, 2); // blizzard enhanced (+1) + mil_2 (+1)
  assert.equal(agg0.goblinBonusDmg, 1); // mil_2

  const bd0 = computeConquestSeatBreakdown(
    state.board['seat_0'],
    state.arena,
    state.config.mechanics,
    state.conquest,
    'seat_0'
  );
  assert.equal(bd0.techBonus, 0);
  assert.equal(bd0.total, computeConquestSeatScore(state, 'seat_0'));
});

test('Perang Lord Dynamic Boss/NPC/Events: custom NPC invasion & custom Boss drain_all configurable from Admin', () => {
  const state = createInitialState(
    'DYNADM',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      botDifficulty: 'tactical',
    },
    STARTER_FACTIONS
  );

  const factionIds = STARTER_FACTIONS.map((f) => f.id);
  for (let i = 0; i < 3; i++) {
    const sid = `seat_${i}`;
    addPlayer(
      state,
      sid,
      `sess_${i}`,
      `Lord ${i + 1}`,
      i === 0,
      false,
      factionIds[i % factionIds.length]
    );
    toggleReady(state, sid);
  }

  startMatch(state, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 2,
    goblinEnabled: true,
    customNpcs: [
      {
        id: 'npc_custom_imp',
        name: 'Imp Api Liar',
        type: 'unit',
        row: 'front',
        power: -2,
        element: 'fire',
        effect: 'none',
        effectValue: 0,
        rarity: 'rare',
        tags: ['NPC', 'Fire'],
        description: 'NPC custom.',
      },
    ],
    customBosses: [
      {
        id: 'boss_custom_dragon',
        name: 'Naga Obsidian',
        title: 'Bencana Langit',
        element: 'fire',
        baseHp: 10,
        threatBase: 16,
        threatPerCycle: 3,
        raidDamage: 2,
        attackAbility: 'drain_all',
        spoilsBuff: 5,
        spawnNpcId: 'npc_custom_imp',
        description: 'Naga custom dari Admin.',
        enabled: true,
      },
    ],
    customEvents: [
      {
        id: 'evt_custom_dragon',
        name: 'Kebangkitan Naga',
        description: 'Memanggil Naga Obsidian.',
        enabled: true,
        weight: 5,
        effectKind: 'boss_raid',
        bossId: 'boss_custom_dragon',
        npcId: 'npc_custom_imp',
        baseReward: {
          title: 'Sisik Tahan Panas',
          summary: '+1 Armor Awal',
          stats: { firstUnitArmor: 1 },
        },
        enhancedReward: {
          title: 'Darah Naga',
          summary: '+3 Skor Dasar/Ronde',
          stats: { flatRoundBonus: 3 },
        },
      },
    ],
  });

  // Virtual NPC faction injected into snapshot
  assert.ok(state.factionsSnapshot['npc_goblin_horde']);
  assert.equal(
    state.factionsSnapshot['npc_goblin_horde'].cards[0]?.id,
    'npc_custom_imp'
  );

  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  const terrId = state.conquest!.territories[0].id;
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, terrId, () => 0.1);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.conquest!.environmentEvent?.id, 'evt_custom_dragon');
  assert.equal(state.conquest!.goblinRaid?.bossName, 'Naga Obsidian');
  assert.equal(state.conquest!.goblinRaid?.attackAbility, 'drain_all');

  // Put 1 safe unit on each seat then play 1 full cycle of turns -> drain_all hits everyone!
  const safeDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  for (const sid of state.turnOrder) {
    state.board[sid].front.push({
      uid: `dyn_u_${sid}`,
      cardId: safeDef.id,
      factionId: STARTER_FACTIONS[0].id,
      ownerSeatId: sid,
      faceDown: false,
      claim: null,
      power: 20,
      element: 'fire',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    });
  }
  for (let i = 0; i < 3 && state.phase === 'playing'; i++) {
    const cur = state.activeSeatId!;
    const inst = { uid: `dyn_play_${i}`, cardId: safeDef.id };
    state.factionsSnapshot[state.players[cur].factionId].cards.push(safeDef);
    state.players[cur].hand.push(inst);
    assert.equal(playCard(state, cur, { cardUid: inst.uid, targetRow: 'front' }).ok, true);
  }

  // Threat increased by +3 (threatPerCycle) and units hit by drain_all (-2)
  assert.equal(state.conquest!.goblinRaid!.threatScore, 16 + state.round * 2 + 3);
  const s0Unit = state.board['seat_0'].front.find((u) => u.uid === 'dyn_u_seat_0')!;
  assert.equal(s0Unit.permanentBonus, -2);
});

test('Card sharing (>2 players): council/playing transfer, 1x/round quota, round reset, cross-faction board preservation, and 3rd-party privacy redaction', () => {
  // 1. Rejected in 2-player duel
  const duel = setupPlayingMatch();
  const duelCardUid = duel.players.seat_0.hand[0].uid;
  const duelShare = conquestShareCard(duel, 'seat_0', 'seat_1', duelCardUid);
  assert.equal(duelShare.ok, false);

  // 2. Allowed in 3-player Conquest
  const state = createInitialState(
    'SHARE3',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 5,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'Lord A', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'Lord B', false, false, 'faction_kosemen');
  addPlayer(state, 'seat_2', 's2', 'Lord C', false, false, 'faction_lovecraft');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  toggleReady(state, 'seat_2');

  startMatch(state, () => 0.2, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 2,
    goblinEnabled: false,
  });
  for (const sid of state.turnOrder) {
    mulliganConfirm(state, sid);
  }
  assert.equal(state.phase, 'council_vote');

  // Ensure seat_0 has a known Lovecraft non-spy unit to gift to seat_1 (Kosemen)
  const giftDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  const giftInst = { uid: 'shared_lov_gift', cardId: giftDef.id };
  state.players.seat_0.hand = [giftInst, ...state.players.seat_0.hand.slice(1)];

  const shareRes = conquestShareCard(state, 'seat_0', 'seat_1', giftInst.uid);
  assert.equal(shareRes.ok, true);
  assert.equal(
    state.players.seat_0.hand.some((c) => c.uid === giftInst.uid),
    false
  );
  assert.equal(
    state.players.seat_1.hand.some((c) => c.uid === giftInst.uid),
    true
  );

  // Quota enforces max 1 share per round per player
  const secondShare = conquestShareCard(
    state,
    'seat_0',
    'seat_2',
    state.players.seat_0.hand[0].uid
  );
  assert.equal(secondShare.ok, false);

  // Privacy redaction: sender & receiver see cardId & card name, 3rd player sees redacted event & history
  const viewSender = projectStateForSeat(state, 'seat_0');
  const viewReceiver = projectStateForSeat(state, 'seat_1');
  const viewThird = projectStateForSeat(state, 'seat_2');

  assert.equal(viewSender.lastEvent?.kind, 'card_share');
  assert.equal(viewSender.lastEvent?.cardId, giftDef.id);
  assert.ok(viewSender.lastEvent?.subtitle.includes(giftDef.name));
  assert.equal(viewReceiver.lastEvent?.cardId, giftDef.id);
  assert.ok(viewReceiver.lastEvent?.subtitle.includes(giftDef.name));

  assert.equal(viewThird.lastEvent?.cardId, undefined);
  assert.equal(viewThird.lastEvent?.subtitle.includes(giftDef.name), false);
  assert.equal(viewThird.conquest?.cardShareHistory?.[0]?.cardId, '');

  // Enter playing phase -> seat_1 plays the gifted Lovecraft card & preserves original factionId on board
  const neutralTerr = state.conquest!.territories.find((t) => !t.ownerSeatId)!;
  const terrId = neutralTerr.id;
  for (const sid of state.turnOrder) {
    conquestCastVote(state, sid, terrId, () => 0.1);
  }
  assert.equal(state.phase, 'playing');

  // Seat_2 can also share during playing phase even before its turn
  const s2Gift = state.players.seat_2.hand[0];
  assert.equal(conquestShareCard(state, 'seat_2', 'seat_0', s2Gift.uid).ok, true);

  while (state.activeSeatId !== 'seat_1' && state.phase === 'playing') {
    passTurn(state, state.activeSeatId!);
  }
  const playGift = playCard(state, 'seat_1', {
    cardUid: giftInst.uid,
    targetRow: 'front',
  });
  assert.equal(playGift.ok, true);
  const placedGift = state.board.seat_1.front.find((c) => c.uid === giftInst.uid);
  assert.ok(placedGift);
  assert.equal(placedGift.factionId, 'faction_lovecraft');

  // Finish round 1 & tech draft -> next round resets share quota
  for (let guard = 0; guard < 12 && state.phase === 'playing'; guard++) {
    passTurn(state, state.activeSeatId!);
  }
  assert.equal(state.phase, 'round_summary');
  continueNextRound(state, () => 0.1);
  assert.equal(state.phase, 'tech_draft');
  for (const sid of state.turnOrder) {
    const offer = state.conquest!.techOffers[sid]?.[0];
    if (offer) {
      conquestPickTech(state, sid, offer.id, () => 0.1);
    }
  }
  assert.equal(state.phase, 'council_vote');
  assert.equal(state.conquest!.cardSharesUsedThisRound?.seat_0, 0);
  if (state.players.seat_2.hand.length >= 10) {
    // Receiver at max hand size (10) is rejected without consuming quota
    assert.equal(
      conquestShareCard(
        state,
        'seat_0',
        'seat_2',
        state.players.seat_0.hand[0].uid
      ).ok,
      false
    );
    state.players.seat_2.hand.pop();
  }
  assert.equal(
    conquestShareCard(
      state,
      'seat_0',
      'seat_2',
      state.players.seat_0.hand[0].uid
    ).ok,
    true
  );
});

test('Host kick: validates permissions, removes player in lobby, and forfeits cleanly mid-match', () => {
  // 1. Lobby kick
  const lobby = createInitialState(
    'KICK1',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 5,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(lobby, 'seat_0', 's0', 'Host', true, false, 'faction_lovecraft');
  addPlayer(lobby, 'seat_1', 's1', 'Guest 1', false, false, 'faction_kosemen');
  addPlayer(lobby, 'seat_2', 's2', 'Bot 1', false, true, 'faction_lovecraft');

  // Non-host cannot kick; host cannot kick self or bot
  assert.equal(kickPlayer(lobby, 'seat_1', 'seat_0').ok, false);
  assert.equal(kickPlayer(lobby, 'seat_0', 'seat_0').ok, false);
  assert.equal(kickPlayer(lobby, 'seat_0', 'seat_2').ok, false);

  // Host kicks human Guest 1 in lobby
  const lobbyRes = kickPlayer(lobby, 'seat_0', 'seat_1');
  assert.equal(lobbyRes.ok, true);
  assert.equal(lobbyRes.wasInLobby, true);
  assert.equal(lobby.players.seat_1, undefined);
  assert.equal(lobby.turnOrder.includes('seat_1'), false);

  // 2. Active duel kick forfeits target and crowns host
  const duel = setupPlayingMatch();
  const duelRes = kickPlayer(duel, 'seat_0', 'seat_1');
  assert.equal(duelRes.ok, true);
  assert.equal(duelRes.wasInLobby, false);
  assert.equal(duel.phase, 'match_over');
  assert.equal(duel.winnerSeatId, 'seat_0');
});

test('All of One mode (2P & 3P+): builds 32-card cross-faction deck, 12 starting hand, 3 Mulligan swaps, and +4 round draw', () => {
  // 1. 2-player All of One Duel
  const duel = createInitialState(
    'AAO2P',
    {
      maxSeats: 2,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      allOfOne: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(duel, 'seat_0', 's0', 'Host', true, false, 'faction_lovecraft');
  addPlayer(duel, 'seat_1', 's1', 'Guest', false, false, 'faction_kosemen');

  // Non-host cannot toggle allOfOne; host can
  assert.equal(
    setConfig(duel, 'seat_1', {
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      allOfOne: true,
    }),
    false
  );
  assert.equal(
    setConfig(duel, 'seat_0', {
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      allOfOne: true,
    }),
    true
  );
  assert.equal(duel.config.allOfOne, true);

  toggleReady(duel, 'seat_0');
  toggleReady(duel, 'seat_1');
  startMatch(duel, () => 0.37);

  assert.equal(duel.players.seat_0.hand.length, 12);
  assert.equal(duel.players.seat_0.deck.length, 20);
  assert.equal(duel.players.seat_0.mulliganSwapsLeft, 4);
  assert.equal(duel.players.seat_1.mulliganSwapsLeft, 3);
  assert.equal(duel.players.seat_1.hand.length, 12);
  assert.equal(duel.players.seat_1.deck.length, 20);

  // Verify cards come from multiple factions
  const allSeat0Ids = [...duel.players.seat_0.hand, ...duel.players.seat_0.deck].map(
    (c) => c.cardId
  );
  const hasLov = allSeat0Ids.some((id) => id.startsWith('lov_'));
  const hasKos = allSeat0Ids.some((id) => id.startsWith('kos_'));
  assert.equal(hasLov && hasKos, true);

  mulliganConfirm(duel, 'seat_0');
  mulliganConfirm(duel, 'seat_1');
  assert.equal(duel.phase, 'playing');

  // Seat_0 plays a Kosemen card from its All of One hand -> preserves faction_kosemen on board
  const kosCardInHand = duel.players.seat_0.hand.find((c) => c.cardId.startsWith('kos_'));
  assert.ok(kosCardInHand);
  // Make sure it's a unit or weather we can play on front
  const kosUnitInHand = duel.players.seat_0.hand.find((c) => {
    const def = STARTER_FACTIONS[1].cards.find((d) => d.id === c.cardId);
    return def && def.type === 'unit' && def.effect === 'none';
  });
  if (kosUnitInHand) {
    const res = playCard(duel, 'seat_0', {
      cardUid: kosUnitInHand.uid,
      targetRow: 'front',
    });
    assert.equal(res.ok, true);
    const placed = [
      ...duel.board.seat_0.front,
      ...duel.board.seat_0.back,
    ].find((c) => c.uid === kosUnitInHand.uid);
    assert.ok(placed);
    assert.equal(placed.factionId, 'faction_kosemen');
  }

  // Finish Round 1 -> Round 2 draws +4 cards
  for (let guard = 0; guard < 10 && duel.phase === 'playing'; guard++) {
    passTurn(duel, duel.activeSeatId!);
  }
  assert.equal(duel.phase, 'round_summary');
  const s1HandBefore = duel.players.seat_1.hand.length;
  continueNextRound(duel, () => 0.2);
  assert.equal(duel.players.seat_1.hand.length, s1HandBefore + 4);

  // 2. 3-player Conquest All of One
  const cq = createInitialState(
    'AAO3P',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 5,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      allOfOne: true,
    },
    STARTER_FACTIONS
  );
  addPlayer(cq, 'seat_0', 's0', 'Lord A', true, false, 'faction_lovecraft');
  addPlayer(cq, 'seat_1', 's1', 'Lord B', false, false, 'faction_kosemen');
  addPlayer(cq, 'seat_2', 's2', 'Lord C', false, false, 'faction_lovecraft');
  toggleReady(cq, 'seat_0');
  toggleReady(cq, 'seat_1');
  toggleReady(cq, 'seat_2');
  startMatch(cq, () => 0.42, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 2,
    goblinEnabled: false,
  });
  assert.equal(cq.players.seat_0.hand.length, 12);
  assert.equal(cq.players.seat_1.deck.length, 20);
  assert.equal(cq.players.seat_2.mulliganSwapsLeft, 3);
});

test('War Shop & Break mode: Gold economy, 8 shop items, breakdown parity, and null phaseDeadline on break/vote/tech', () => {
  // 1. 2P Duel round_summary uses break (phaseDeadline === null)
  const duel = setupPlayingMatch();
  passTurn(duel, 'seat_0');
  passTurn(duel, 'seat_1');
  assert.equal(duel.phase, 'round_summary');
  assert.equal(duel.phaseDeadline, null);

  // 2. 3P Conquest War Shop & null phaseDeadline
  const cq = createInitialState(
    'SHOP3',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 5,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(cq, 'seat_0', 's0', 'Lord A', true, false, 'faction_lovecraft');
  addPlayer(cq, 'seat_1', 's1', 'Lord B', false, false, 'faction_kosemen');
  addPlayer(cq, 'seat_2', 's2', 'Lord C', false, false, 'faction_lovecraft');
  toggleReady(cq, 'seat_0');
  toggleReady(cq, 'seat_1');
  toggleReady(cq, 'seat_2');

  startMatch(cq, () => 0.1, STARTER_FACTIONS, {
    ...DEFAULT_CONQUEST_SETTINGS,
    neutralTerritoriesCount: 2,
    goblinEnabled: false,
  });
  for (const sid of cq.turnOrder) {
    mulliganConfirm(cq, sid);
  }
  assert.equal(cq.phase, 'council_vote');
  assert.equal(cq.phaseDeadline, null);
  assert.equal(cq.conquest!.gold?.seat_0, SHOP_STARTING_GOLD);

  // Give seat_0 extra gold to test multiple purchases
  cq.conquest!.gold!.seat_0 = 20;

  // Buy war_banner (+3 round score) and verify breakdown parity
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'war_banner').ok, true);
  assert.equal(cq.conquest!.gold!.seat_0, 17);
  assert.equal(cq.conquest!.shopRoundBonus?.seat_0, 3);

  // Buy tech_tome (+1 TP, max 1x/round)
  const tpBefore = cq.conquest!.techPoints?.seat_0 ?? 0;
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'tech_tome').ok, true);
  assert.equal(cq.conquest!.techPoints?.seat_0, tpBefore + 1);
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'tech_tome').ok, false);

  // Buy refresh_share to restore an extra card share after using initial 1
  assert.equal(
    conquestShareCard(cq, 'seat_0', 'seat_1', cq.players.seat_0.hand[0].uid).ok,
    true
  );
  assert.equal(
    conquestShareCard(cq, 'seat_0', 'seat_1', cq.players.seat_0.hand[0].uid).ok,
    false
  );
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'refresh_share').ok, true);
  assert.equal(
    conquestShareCard(cq, 'seat_0', 'seat_1', cq.players.seat_0.hand[0].uid).ok,
    true
  );

  // Buy iron_fortress during council -> queues pending fortress for next placed unit
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'iron_fortress').ok, true);
  assert.equal(cq.conquest!.shopPendingFortress?.seat_0, 1);

  // Enter playing phase
  const neutralTerr = cq.conquest!.territories.find((t) => !t.ownerSeatId)!;
  for (const sid of cq.turnOrder) {
    conquestCastVote(cq, sid, neutralTerr.id, () => 0.1);
  }
  assert.equal(cq.phase, 'playing');

  // Verify breakdown & score include +3 shopBonus
  const bd = computeConquestSeatBreakdown(
    cq.board.seat_0,
    cq.arena,
    cq.config.mechanics,
    cq.conquest,
    'seat_0'
  );
  assert.equal(bd.shopBonus, 3);
  assert.equal(bd.total, computeConquestSeatScore(cq, 'seat_0'));

  // Seat_0 plays first unit -> consumes pending iron_fortress (+3 armor + shield)
  while (cq.activeSeatId !== 'seat_0' && cq.phase === 'playing') {
    passTurn(cq, cq.activeSeatId!);
  }
  const safeDef = STARTER_FACTIONS[0].cards.find(
    (c) => c.type === 'unit' && c.row === 'front' && c.effect === 'none'
  )!;
  const uInst = { uid: 'shop_fort_u', cardId: safeDef.id };
  cq.players.seat_0.hand.push(uInst);
  assert.equal(playCard(cq, 'seat_0', { cardUid: uInst.uid, targetRow: 'front' }).ok, true);
  const placedU = cq.board.seat_0.front.find((c) => c.uid === uInst.uid)!;
  assert.equal(placedU.shield, true);
  assert.ok((placedU.armor ?? 0) >= 3);

  // Buy supply_draw (+2 cards)
  const handBefore = cq.players.seat_0.hand.length;
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'supply_draw').ok, true);
  assert.equal(cq.players.seat_0.hand.length, handBefore + 2);

  // Finish Round 1 -> round_summary has null phaseDeadline and awards Gold
  const goldBeforeEnd = cq.conquest!.gold!.seat_0;
  for (let guard = 0; guard < 12 && cq.phase === 'playing'; guard++) {
    passTurn(cq, cq.activeSeatId!);
  }
  assert.equal(cq.phase, 'round_summary');
  assert.equal(cq.phaseDeadline, null);
  assert.ok((cq.conquest!.gold!.seat_0 ?? 0) > goldBeforeEnd);

  // Advance to tech_draft -> null phaseDeadline, then council_vote resets shopRoundBonus
  continueNextRound(cq, () => 0.1);
  assert.equal(cq.phase, 'tech_draft');
  assert.equal(cq.phaseDeadline, null);
  for (const sid of cq.turnOrder) {
    const offer = cq.conquest!.techOffers[sid]?.[0];
    if (offer) conquestPickTech(cq, sid, offer.id, () => 0.1);
  }
  assert.equal(cq.phase, 'council_vote');
  assert.equal(cq.conquest!.shopRoundBonus?.seat_0, 0);
});

test('Selectable Scorch, Execute, Any Graveyard, Clone, Taunt, TP, Swap/Steal/Berserk, Unit Weather & New Order/DW', () => {
  const state = setupPlayingMatch();
  const facA = state.factionsSnapshot['faction_lovecraft'];
  const facB = state.factionsSnapshot['faction_kosemen'];

  // Inject test card definitions covering every new mechanic
  facA.cards.push(
    {
      id: 't_scorch',
      name: 'Row Scorcher',
      type: 'unit',
      row: 'back',
      power: 5,
      element: 'chaos',
      effect: 'scorch_highest',
      effectValue: 6,
      description: 'Test',
    },
    {
      id: 't_exec',
      name: 'Chosen Executioner',
      type: 'unit',
      row: 'front',
      power: 5,
      element: 'blood',
      effect: 'execute_choose',
      effectValue: 7,
      description: 'Test',
    },
    {
      id: 't_arev',
      name: 'Any Graveyard Summoner',
      type: 'unit',
      row: 'back',
      power: 4,
      element: 'shadow',
      effect: 'summon_any_graveyard',
      effectValue: 10,
      description: 'Test',
    },
    {
      id: 't_clone',
      name: 'Self Cloner',
      type: 'unit',
      row: 'front',
      power: 4,
      element: 'flesh',
      effect: 'clone_self',
      effectValue: 4,
      orderEffect: 'clone_self',
      orderValue: 3,
      description: 'Test',
    },
    {
      id: 't_grant_tp',
      name: 'TP Granter',
      type: 'unit',
      row: 'front',
      power: 4,
      element: 'aether',
      effect: 'grant_tp_row',
      effectValue: 3,
      orderEffect: 'grant_tp_ally',
      orderValue: 2,
      description: 'Test',
    },
    {
      id: 't_swap',
      name: 'Power Swapper',
      type: 'unit',
      row: 'back',
      power: 3,
      element: 'gravity',
      effect: 'swap_power_choose',
      effectValue: 0,
      description: 'Test',
    },
    {
      id: 't_steal',
      name: 'Buff Stealer',
      type: 'unit',
      row: 'back',
      power: 4,
      element: 'arcane',
      effect: 'steal_buff_choose',
      effectValue: 1,
      description: 'Test',
    },
    {
      id: 't_berserk',
      name: 'Row Berserker',
      type: 'unit',
      row: 'front',
      power: 5,
      element: 'fire',
      effect: 'berserk_self',
      effectValue: 2,
      description: 'Test',
    },
    {
      id: 't_unit_frost',
      name: 'Frost Caller Unit',
      type: 'unit',
      row: 'front',
      power: 7,
      element: 'frost',
      effect: 'weather_frost',
      effectValue: 2,
      description: 'Test',
    },
    {
      id: 't_dw_tp',
      name: 'Martyr TP',
      type: 'unit',
      row: 'front',
      power: 4,
      element: 'earth',
      effect: 'none',
      effectValue: 0,
      deathwishEffect: 'grant_tp_neighbors',
      deathwishValue: 3,
      description: 'Test',
    }
  );
  facB.cards.push(
    {
      id: 'e_taunt_tp',
      name: 'Taunt Bulwark',
      type: 'unit',
      row: 'front',
      power: 6,
      element: 'earth',
      effect: 'none',
      effectValue: 0,
      taunt: true,
      tempPower: 3,
      armor: 2,
      description: 'Test',
    },
    {
      id: 'e_big_back',
      name: 'Back Colossus',
      type: 'unit',
      row: 'back',
      power: 10,
      element: 'void',
      effect: 'none',
      effectValue: 0,
      description: 'Test',
    },
    {
      id: 'e_grave_unit',
      name: 'Fallen Titan',
      type: 'unit',
      row: 'front',
      power: 9,
      element: 'steel',
      effect: 'none',
      effectValue: 0,
      description: 'Test',
    },
    {
      id: 'e_lock',
      name: 'Locker',
      type: 'unit',
      row: 'any',
      power: 5,
      element: 'psychic',
      effect: 'lock_unit',
      effectValue: 1,
      description: 'Test',
    },
    {
      id: 'e_dmg',
      name: 'Sniper',
      type: 'unit',
      row: 'any',
      power: 5,
      element: 'fire',
      effect: 'damage_choose',
      effectValue: 4,
      description: 'Test',
    }
  );

  // Place units directly on seat_1 board for testing: Back Colossus (10) in back, Vanilla (6) in front
  state.board.seat_1.back.push({
    uid: 'opp_back_10',
    cardId: 'e_big_back',
    factionId: 'faction_kosemen',
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 10,
    element: 'void',
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });
  state.board.seat_1.front.push({
    uid: 'opp_front_9',
    cardId: 'e_grave_unit',
    factionId: 'faction_kosemen',
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 9,
    element: 'steel',
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });

  // 1. Selectable Scorch: seat_0 explicitly targets seat_1's FRONT row (opp_front_9 = 9) -> burns opp_front_9, leaves opp_back_10 alive!
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 2;
  state.players.seat_0.hand.push({ uid: 'h_scorch', cardId: 't_scorch' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_scorch',
      targetRow: 'back',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
      targetCardUid: 'opp_front_9',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.some((c) => c.uid === 'opp_front_9'), false);
  assert.equal(state.board.seat_1.back.some((c) => c.uid === 'opp_back_10'), true);
  assert.equal(state.players.seat_1.discardPile.some((c) => c.cardId === 'e_grave_unit'), true);

  // 2. Execute Choose: score 10 >= 7 executes opp_back_10; below threshold deals -4 damage
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 2;
  state.players.seat_0.hand.push({ uid: 'h_exec', cardId: 't_exec' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_exec',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
      targetCardUid: 'opp_back_10',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.back.some((c) => c.uid === 'opp_back_10'), false);

  // 3. Summon Any Graveyard: seat_0 has t_arev (max 10) -> revives strongest eligible unit e_big_back (10) from seat_1's discardPile with original faction_kosemen!
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 2;
  state.players.seat_0.hand.push({ uid: 'h_arev', cardId: 't_arev' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_arev', targetRow: 'back' }).ok, true);
  const revivedFromOpp = state.board.seat_0.back.find((c) => c.cardId === 'e_big_back');
  assert.ok(revivedFromOpp);
  assert.equal(revivedFromOpp.factionId, 'faction_kosemen');
  assert.equal(state.players.seat_1.discardPile.some((c) => c.cardId === 'e_big_back'), false);

  // 4. Clone Self (Deploy)
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 2;
  state.players.seat_0.hand.push({ uid: 'h_clone', cardId: 't_clone' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_clone', targetRow: 'front' }).ok, true);
  const clones = state.board.seat_0.front.filter((c) => c.cardId === 't_clone');
  assert.equal(clones.length, 2);

  // 5. Taunt + TP (damage & debuff absorption)
  state.board.seat_1.front.push(
    {
      uid: 'opp_non_taunt',
      cardId: 'e_big_back',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 10,
      element: 'void',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'opp_taunt_tp',
      cardId: 'e_taunt_tp',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 6,
      element: 'earth',
      taunt: true,
      tempPower: 3,
      armor: 2,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    }
  );
  // Enemy targets opp_non_taunt with steal_buff_choose (1 dmg), Taunt redirects to opp_taunt_tp, TP (3) blocks debuff (-2 TP -> 1 TP) and absorbs 1 dmg (-> 0 TP)!
  opp_buff_setup: {
    const nonTaunt = state.board.seat_1.front.find((c) => c.uid === 'opp_non_taunt')!;
    nonTaunt.permanentBonus = 4;
    break opp_buff_setup;
  }
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 2;
  state.players.seat_0.hand.push({ uid: 'h_steal', cardId: 't_steal' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_steal',
      targetRow: 'back',
      targetUnitSeatId: 'seat_1',
      targetCardUid: 'opp_non_taunt',
    }).ok,
    true
  );
  const tauntUnit = state.board.seat_1.front.find((c) => c.uid === 'opp_taunt_tp')!;
  const nonTauntUnit = state.board.seat_1.front.find((c) => c.uid === 'opp_non_taunt')!;
  assert.equal(nonTauntUnit.permanentBonus, 4); // protected by Taunt!
  assert.equal(tauntUnit.tempPower, 0); // 2 TP blocked debuff + 1 TP absorbed dmg

  // 6. Grant TP Row + Weather Frost immunity via TP + Berserk + Unit Weather Frost
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 3;
  state.players.seat_0.hand.push({ uid: 'h_gtp', cardId: 't_grant_tp' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_gtp', targetRow: 'front' }).ok, true);
  assert.ok((state.board.seat_0.front.find((c) => c.uid === 'h_gtp')?.tempPower ?? 0) >= 3);

  state.players.seat_0.hand.push({ uid: 'h_ufrost', cardId: 't_unit_frost' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_ufrost',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.weather.front?.type, 'frost');

  state.players.seat_0.hand.push({ uid: 'h_berserk', cardId: 't_berserk' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_berserk', targetRow: 'front' }).ok, true);
  const berserkU = state.board.seat_0.front.find((c) => c.uid === 'h_berserk')!;
  assert.ok(berserkU.permanentBonus >= 4); // 2 enemy units * 2 = +4
  assert.ok((berserkU.tempPower ?? 0) >= 2);

  // 7. TP shields from lock_unit
  const shieldTarget = state.board.seat_0.front.find((c) => c.uid === 'h_gtp')!;
  assert.ok((shieldTarget.tempPower ?? 0) >= 3);
  state.activeSeatId = 'seat_1';
  state.players.seat_1.passed = false;
  state.players.seat_1.actionsRemainingThisTurn = 2;
  state.players.seat_1.hand.push({ uid: 'h_elock', cardId: 'e_lock' });
  assert.equal(
    playCard(state, 'seat_1', {
      cardUid: 'h_elock',
      targetRow: 'front',
      targetUnitSeatId: 'seat_0',
      targetCardUid: 'h_gtp',
    }).ok,
    true
  );
  assert.equal(shieldTarget.locked, false); // TP prevented lock!
  assert.equal(shieldTarget.tempPower, 0); // 2 TP blocked lock + 1 TP absorbed damage
});

test('Deck Summon, Faction Summon & Manual Graveyard Selection + deckPreview/discardPile Privacy', () => {
  const state = setupPlayingMatch();
  const facA = state.factionsSnapshot['faction_lovecraft'];
  const facB = state.factionsSnapshot['faction_kosemen'];

  facA.cards.push(
    {
      id: 'd_summoner_deck',
      name: 'Deck Summoner',
      type: 'unit',
      row: 'back',
      power: 4,
      element: 'shadow',
      effect: 'summon_deck',
      effectValue: 8,
      description: 'Test',
    },
    {
      id: 'd_summoner_fac',
      name: 'Faction Summoner',
      type: 'unit',
      row: 'back',
      power: 4,
      element: 'arcane',
      effect: 'summon_faction_card',
      effectValue: 7,
      description: 'Test',
    },
    {
      id: 'd_summoner_gy',
      name: 'GY Picker',
      type: 'unit',
      row: 'back',
      power: 3,
      element: 'shadow',
      effect: 'summon_graveyard',
      effectValue: 10,
      description: 'Test',
    },
    {
      id: 'd_summoner_agy',
      name: 'Any GY Picker',
      type: 'unit',
      row: 'front',
      power: 3,
      element: 'void',
      effect: 'summon_any_graveyard',
      effectValue: 10,
      description: 'Test',
    },
    {
      id: 'd_low_unit',
      name: 'Low Deck Unit',
      type: 'unit',
      row: 'front',
      power: 5,
      element: 'steel',
      effect: 'none',
      effectValue: 0,
      description: 'Test',
    },
    {
      id: 'd_high_unit',
      name: 'High Deck Unit',
      type: 'unit',
      row: 'front',
      power: 7,
      element: 'steel',
      effect: 'none',
      effectValue: 0,
      description: 'Test',
    }
  );
  facB.cards.push({
    id: 'k_low_gy',
    name: 'Kosemen Low GY',
    type: 'unit',
    row: 'front',
    power: 5,
    element: 'flesh',
    effect: 'none',
    effectValue: 0,
    description: 'Test',
  });

  // Set deterministic deck & graveyards
  state.players.seat_0.deck = [
    { uid: 'dk_high', cardId: 'd_high_unit' },
    { uid: 'dk_low', cardId: 'd_low_unit' },
  ];
  state.players.seat_0.discardPile = [
    { uid: 's0_gy_high', cardId: 'd_high_unit' },
    { uid: 's0_gy_low', cardId: 'd_low_unit' },
  ];
  state.players.seat_1.discardPile = [
    { uid: 's1_gy_low', cardId: 'k_low_gy' },
  ];

  // 1. Privacy projection: sorted deckPreview only for self ('deck' absent), discardPile public for all
  const s0View = projectStateForSeat(state, 'seat_0');
  assert.equal('deck' in s0View.players.seat_0, false);
  assert.equal(s0View.players.seat_1.deckPreview, undefined);
  assert.deepEqual(
    s0View.players.seat_0.deckPreview?.map((c) => c.uid),
    ['dk_high', 'dk_low']
  );
  assert.equal(s0View.players.seat_1.discardPile?.[0]?.uid, 's1_gy_low');

  // 2. summon_deck picks specific chosenCardUid (dk_low = 5 instead of strongest dk_high = 7)
  state.activeSeatId = 'seat_0';
  state.players.seat_0.actionsRemainingThisTurn = 5;
  state.players.seat_0.hand.push({ uid: 'h_sd', cardId: 'd_summoner_deck' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_sd',
      targetRow: 'back',
      chosenCardUid: 'dk_low',
    }).ok,
    true
  );
  assert.ok(state.board.seat_0.back.some((c) => c.uid === 'dk_low'));
  assert.equal(state.players.seat_0.deck.some((c) => c.uid === 'dk_low'), false);

  // 3. summon_faction_card creates specifically chosenCardId ('d_low_unit')
  state.players.seat_0.hand.push({ uid: 'h_sf', cardId: 'd_summoner_fac' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_sf',
      targetRow: 'back',
      chosenCardId: 'd_low_unit',
    }).ok,
    true
  );
  assert.ok(
    state.board.seat_0.back.filter((c) => c.cardId === 'd_low_unit').length >= 2
  );

  // 4. summon_graveyard revives specifically chosenCardUid ('s0_gy_low' = 5 instead of 's0_gy_high' = 7)
  state.players.seat_0.hand.push({ uid: 'h_gy', cardId: 'd_summoner_gy' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_gy',
      targetRow: 'back',
      chosenCardUid: 's0_gy_low',
    }).ok,
    true
  );
  assert.equal(
    state.players.seat_0.discardPile.some((c) => c.uid === 's0_gy_low'),
    false
  );
  assert.equal(
    state.players.seat_0.discardPile.some((c) => c.uid === 's0_gy_high'),
    true
  );

  // 5. summon_any_graveyard revives specifically chosen enemy graveyard unit ('s1_gy_low' with faction_kosemen)
  state.players.seat_0.hand.push({ uid: 'h_agy', cardId: 'd_summoner_agy' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_agy',
      targetRow: 'front',
      chosenCardUid: 's1_gy_low',
      chosenSourceSeatId: 'seat_1',
    }).ok,
    true
  );
  const revivedEnemy = state.board.seat_0.front.find(
    (c) => c.cardId === 'k_low_gy'
  );
  assert.ok(revivedEnemy);
  assert.equal(revivedEnemy.factionId, 'faction_kosemen');
  assert.equal(state.players.seat_1.discardPile.length, 0);
});

test('Cosmic Scale & Elemental Chaos Surges: 100-666 scoring, cosmic overload/weather, and chaotic element triggers', () => {
  const mkUnit = (
    id: string,
    name: string,
    power: number,
    element: FactionDefinition['cards'][number]['element'],
    extra: Partial<FactionDefinition['cards'][number]> = {}
  ): FactionDefinition['cards'][number] => ({
    id,
    name,
    type: 'unit',
    row: 'front',
    power,
    element,
    effect: 'none',
    effectValue: 0,
    description: `${name} cosmic`,
    ...extra,
  });

  const cosmicFactions: FactionDefinition[] = [
    {
      id: 'cosmic_unity',
      authorName: 'Cosmic Unity',
      universeTitle: 'Cosmic Test',
      description: 'Cosmic Scale Test Faction',
      themeColor: '#220033',
      accentColor: '#D4A351',
      leader: {
        id: 'cu_leader',
        name: 'Who?',
        skillName: 'End',
        scope: 'match',
        effect: 'buff_front_all',
        effectValue: 100,
        description: '+100 front',
      },
      cards: [
        mkUnit('cu_god', 'God Is Gone', 666, 'chaos', {
          rarity: 'mythic',
          overloadImmune: true,
          tempPower: 160,
          effect: 'weather_bloodmoon',
          effectValue: 85,
        }),
        mkUnit('cu_fire', 'Solar Flare', 220, 'fire'),
        mkUnit('cu_aether', 'Aether Avatar', 210, 'aether'),
        mkUnit('cu_water', 'Abyssal Tide', 250, 'water'),
        mkUnit('cu_steel', 'Titan Bulwark', 260, 'steel'),
        mkUnit('cu_filler1', 'Void Thrall', 180, 'void'),
        mkUnit('cu_filler2', 'Shadow Hound', 170, 'shadow'),
        mkUnit('cu_filler3', 'Blood Disciple', 160, 'blood'),
        mkUnit('cu_filler4', 'Flesh Spawn', 150, 'flesh'),
        mkUnit('cu_filler5', 'Frost Fiend', 140, 'frost'),
        mkUnit('cu_filler6', 'Storm Herald', 130, 'storm'),
        mkUnit('cu_filler7', 'Venom Carrier', 120, 'venom'),
        mkUnit('cu_filler8', 'Wind Stalker', 110, 'wind'),
      ],
    },
    {
      id: 'cosmic_foe',
      authorName: 'Cosmic Foe',
      universeTitle: 'Foe Test',
      description: 'Cosmic Foe Faction',
      themeColor: '#111111',
      accentColor: '#A6834B',
      leader: {
        id: 'cf_leader',
        name: 'Qu',
        skillName: 'Warp',
        scope: 'round',
        effect: 'damage_top_clear',
        effectValue: 110,
        description: '-110 top',
      },
      cards: [
        mkUnit('cf_tank', 'Colossus', 300, 'earth'),
        mkUnit('cf_mage', 'Arcane Spire', 200, 'arcane'),
        mkUnit('cf_b1', 'Unit B1', 180, 'steel'),
        mkUnit('cf_b2', 'Unit B2', 170, 'steel'),
        mkUnit('cf_b3', 'Unit B3', 160, 'fire'),
        mkUnit('cf_b4', 'Unit B4', 150, 'void'),
        mkUnit('cf_b5', 'Unit B5', 140, 'shadow'),
        mkUnit('cf_b6', 'Unit B6', 130, 'blood'),
        mkUnit('cf_b7', 'Unit B7', 120, 'frost'),
        mkUnit('cf_b8', 'Unit B8', 110, 'storm'),
        mkUnit('cf_b9', 'Unit B9', 105, 'venom'),
        mkUnit('cf_b10', 'Unit B10', 100, 'wind'),
      ],
    },
  ];

  // 1. Verify shared scoring auto-cosmic scaling: Link +50, Frost -55, Bloodmoon +85 & Overload >450 -> -75
  const mech: MechanicsConfig = { ...PRESETS.classic, link: true, overload: true };
  const rowBd = computeRowBreakdown(
    [
      {
        uid: 'u1',
        cardId: 'cf_b1',
        ownerSeatId: 'seat_0',
        factionId: 'cosmic_foe',
        power: 240,
        permanentBonus: 0,
        revealBonus: 0,
        bonusHistory: [],
        claim: null,
        element: 'steel',
        armor: 0,
        shield: false,
        resilient: false,
        immune: false,
        overloadImmune: false,
        locked: false,
        faceDown: false,
      },
      {
        uid: 'u2',
        cardId: 'cf_b2',
        ownerSeatId: 'seat_0',
        factionId: 'cosmic_foe',
        power: 240,
        permanentBonus: 0,
        revealBonus: 0,
        bonusHistory: [],
        claim: null,
        element: 'steel',
        armor: 0,
        shield: false,
        resilient: false,
        immune: false,
        overloadImmune: false,
        locked: false,
        faceDown: false,
      },
    ],
    'front',
    null,
    'neutral',
    mech
  );
  // Raw 480 > 450 => overload -75 on u1; plus Spatial Link +50 each => (240 + 50 - 75) + (240 + 50) = 505
  assert.equal(rowBd.overloadTriggered, true);
  assert.equal(rowBd.units.u1.linkBonus, 50);
  assert.equal(rowBd.units.u1.overloadPenalty, -75);
  assert.equal(rowBd.total, 505);

  const frostBd = computeRowBreakdown(
    [
      {
        uid: 'u_frost',
        cardId: 'cf_tank',
        ownerSeatId: 'seat_0',
        factionId: 'cosmic_foe',
        power: 200,
        permanentBonus: 0,
        revealBonus: 0,
        bonusHistory: [],
        claim: null,
        element: 'earth',
        armor: 0,
        shield: false,
        resilient: false,
        immune: false,
        overloadImmune: false,
        locked: false,
        faceDown: false,
      },
    ],
    'front',
    { type: 'frost', turnsLeft: null },
    'neutral',
    mech
  );
  assert.equal(frostBd.units.u_frost.weatherBonus, -55);
  assert.equal(frostBd.total, 145);

  // 2. Live cosmic match: Elemental Chaos Surges & God Is Gone (666)
  const state = createInitialState(
    'COSMIC1',
    {
      maxSeats: 2,
      mode: 'duel',
      maxRounds: 3,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    cosmicFactions
  );
  addPlayer(state, 'seat_0', 's0', 'Unity', true, false, 'cosmic_unity');
  addPlayer(state, 'seat_1', 's1', 'Foe', false, false, 'cosmic_foe');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.35, cosmicFactions);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  // Inject target cards directly into hands for deterministic surge checks
  state.activeSeatId = 'seat_1';
  state.players.seat_1.hand.unshift({ uid: 'h_foe_tank', cardId: 'cf_tank' });
  assert.equal(playCard(state, 'seat_1', { cardUid: 'h_foe_tank', targetRow: 'front' }).ok, true);
  const foeTankBeforeFire = state.board.seat_1.front.find((c) => c.uid === 'h_foe_tank')!;
  // Earth chaos surge (Gempa Tektonik) grants +35 Armor on deploy
  assert.equal(foeTankBeforeFire.armor, 35);

  // Fire unit triggers Supernova chaos surge (-25 to enemy units in opposite row, absorbed by 35 Armor -> 10 Armor)
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_fire', cardId: 'cu_fire' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_fire', targetRow: 'front' }).ok, true);
  const foeTankAfterFire = state.board.seat_1.front.find((c) => c.uid === 'h_foe_tank')!;
  assert.equal(foeTankAfterFire.armor, 10);
  assert.equal(foeTankAfterFire.power + foeTankAfterFire.permanentBonus, 300);

  // Aether unit triggers Radiasi Bintang chaos surge (+35 TP to self & adjacent allies)
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_aether', cardId: 'cu_aether' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_aether', targetRow: 'front' }).ok, true);
  const aetherOnBoard = state.board.seat_0.front.find((c) => c.uid === 'h_aether')!;
  assert.ok((aetherOnBoard.tempPower ?? 0) >= 35);

  // God Is Gone (666, chaos, weather_bloodmoon, overloadImmune) triggers Bloodmoon + Anarki Kosmik (+35) without Overload self-penalty
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_god', cardId: 'cu_god' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_god', targetRow: 'front' }).ok, true);
  const godOnBoard = state.board.seat_0.front.find((c) => c.uid === 'h_god')!;
  assert.equal(godOnBoard.power, 666);
  assert.ok(godOnBoard.permanentBonus >= 35);
  assert.equal(state.board.seat_0.weather.front?.type, 'bloodmoon');
  const godRowBd = computeRowBreakdown(
    state.board.seat_0.front,
    'front',
    state.board.seat_0.weather.front,
    state.arena,
    state.config.mechanics
  );
  const godUnitBd = godRowBd.units['h_god'];
  assert.equal(godUnitBd.overloadPenalty, 0);
  assert.equal(godUnitBd.weatherBonus, 85);
});

test('10 New Leader Skills & Faction Roster Sizes', () => {
  const loaded = factionStore.getFactions();
  assert.ok(loaded.length >= 13);
  for (const f of loaded) {
    const expectedRegularCards =
      f.id === 'faction_china' ? 22 : f.id === 'faction_orchestrator' ? 21 : 20;
    assert.equal(
      f.cards.filter((c) => !c.ritualOnly).length,
      expectedRegularCards,
      `Faction ${f.id} should have ${expectedRegularCards} regular cards`
    );
    assert.ok(f.cards.some((c) => c.type === 'unit'), `${f.id} needs units`);
    assert.ok(f.cards.some((c) => c.type === 'weather'), `${f.id} needs weather`);
    assert.ok(f.leader.effect in LEADER_EFFECT_META);
  }
  const unity = loaded.find((f) => f.id === 'faction_1795711636775');
  const tng = unity?.cards.find((c) => c.id === 'card_1795711636775');
  assert.ok((tng?.power ?? 0) >= 666);
  assert.equal(tng?.effect, 'destroy_enemy_row');
  const china = loaded.find((f) => f.id === 'faction_china');
  assert.ok(china?.cards.some((card) => card.name === 'Qin Shi Huang'));
  assert.ok(china?.cards.some((card) => card.name === 'Jade Emperor'));
  const jade = china?.cards.find((card) => card.id === 'chn_jade_emperor');
  assert.equal(jade?.effect, 'curse_transform');
  assert.equal(jade?.effectValue, 50);

  const newLeaderEffects: LeaderEffectType[] = [
    'lightning_aoe_storm',
    'bloodmoon_berserk',
    'revive_graveyard_buff',
    'eclipse_drain_all',
    'shield_tp_bastion',
    'imperial_decree_draw',
    'void_scorch_oblivion',
    'abomination_clone_plague',
    'astra_lock_bounty',
    'nusantara_garuda_rally',
  ];

  // Ensure new factions in factions.json cover the new leader skills (allow optional removal in Admin Studio)
  const presentEffects = new Set(loaded.map((f) => f.leader.effect));
  const coveredEffects = newLeaderEffects.filter((eff) => presentEffects.has(eff));
  assert.ok(coveredEffects.length >= 9, `Expected at least 9 new leader skills in factions.json, found ${coveredEffects.length}`);

  const mkUnitBoard = (
    uid: string,
    cardId: string,
    factionId: string,
    ownerSeatId: string,
    power: number,
    element: FactionDefinition['cards'][number]['element'] = 'fire'
  ) => ({
    uid,
    cardId,
    factionId,
    ownerSeatId,
    faceDown: false,
    claim: null,
    power,
    element,
    armor: 0,
    shield: false,
    resilient: false,
    immune: false,
    overloadImmune: false,
    taunt: false,
    tempPower: 0,
    locked: false,
    orderReady: false,
    orderUsed: false,
    bounty: false,
    deathwishTriggered: false,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });

  // Exercise all 10 new leader skills in live ServerGameState scenarios
  for (const eff of newLeaderEffects) {
    const fac = loaded.find((f) => f.leader.effect === eff) ?? {
      ...loaded[0],
      id: `synth_${eff}`,
      leader: { ...loaded[0].leader, effect: eff },
    };
    const foeFac = loaded[0];
    const testFactions = fac.id === foeFac.id ? [fac] : [fac, foeFac];
    const s = createInitialState(
      `LDR_${eff}`,
      {
        maxSeats: 2,
        mode: 'duel',
        maxRounds: 3,
        preset: 'classic',
        mechanics: { ...PRESETS.classic },
        vsBot: false,
      },
      testFactions
    );
    addPlayer(s, 'seat_0', 's0', 'LeaderTester', true, false, fac.id);
    addPlayer(s, 'seat_1', 's1', 'Opponent', false, false, foeFac.id);
    toggleReady(s, 'seat_0');
    toggleReady(s, 'seat_1');
    startMatch(s, () => 0.4, testFactions);
    mulliganConfirm(s, 'seat_0');
    mulliganConfirm(s, 'seat_1');

    s.activeSeatId = 'seat_0';
    s.players.seat_0.leaderUsedInMatch = false;
    s.players.seat_0.leaderUsedThisRound = false;

    const allyDef = fac.cards.find((c) => c.type === 'unit')!;
    const foeDef = foeFac.cards.find((c) => c.type === 'unit')!;
    s.board.seat_0.front.push(
      mkUnitBoard('a_front_1', allyDef.id, fac.id, 'seat_0', 300, allyDef.element)
    );
    s.board.seat_1.front.push(
      mkUnitBoard('e_front_1', foeDef.id, foeFac.id, 'seat_1', 300, foeDef.element)
    );

    if (eff === 'revive_graveyard_buff') {
      s.players.seat_0.discardPile.push({ uid: 'gy_rev_1', cardId: allyDef.id });
    }
    if (eff === 'astra_lock_bounty') {
      s.board.seat_0.front[0].locked = true;
      s.board.seat_0.front[0].permanentBonus = -40;
    }

    const handBefore = s.players.seat_0.hand.length;
    const res = useLeaderSkill(s, 'seat_0');
    assert.equal(res.ok, true, `Leader skill ${eff} failed: ${res.error}`);

    if (eff === 'lightning_aoe_storm') {
      assert.equal(s.board.seat_1.weather.front?.type, 'storm');
      assert.ok(s.board.seat_1.front[0].permanentBonus < 0);
    } else if (eff === 'bloodmoon_berserk') {
      assert.equal(s.board.seat_0.weather.front?.type, 'bloodmoon');
      assert.equal(s.board.seat_0.front[0].overloadImmune, true);
      assert.equal(s.board.seat_0.front[0].permanentBonus, fac.leader.effectValue);
    } else if (eff === 'revive_graveyard_buff') {
      assert.equal(s.board.seat_0.front.length + s.board.seat_0.back.length, 2);
      assert.equal(s.players.seat_0.discardPile.length, 0);
    } else if (eff === 'eclipse_drain_all') {
      assert.equal(s.board.seat_1.weather.front?.type, 'eclipse');
      assert.equal(s.board.seat_0.front[0].permanentBonus, fac.leader.effectValue);
    } else if (eff === 'shield_tp_bastion') {
      assert.equal(s.board.seat_0.front[0].shield, true);
      assert.equal(s.board.seat_0.front[0].tempPower, fac.leader.effectValue);
      assert.equal(s.board.seat_0.front[0].armor, fac.leader.effectValue);
    } else if (eff === 'imperial_decree_draw') {
      assert.equal(s.players.seat_0.hand.length, handBefore + 2);
      assert.equal(s.board.seat_0.front[0].permanentBonus, fac.leader.effectValue);
    } else if (eff === 'void_scorch_oblivion') {
      assert.equal(s.board.seat_1.weather.front?.type, 'eclipse');
      assert.equal(s.board.seat_1.front.length, 0);
    } else if (eff === 'abomination_clone_plague') {
      assert.equal(s.board.seat_1.weather.front?.type, 'corrosion');
      assert.equal(s.board.seat_0.front.length, 2);
    } else if (eff === 'astra_lock_bounty') {
      assert.equal(s.board.seat_0.front[0].locked, false);
      assert.equal(s.board.seat_0.front[0].permanentBonus, 0);
      assert.equal(s.board.seat_1.front[0].locked, true);
      assert.equal(s.board.seat_1.front[0].bounty, true);
    } else if (eff === 'nusantara_garuda_rally') {
      assert.equal(s.board.seat_0.weather.front?.type, 'rally');
      assert.equal(s.board.seat_0.weather.back?.type, 'rally');
      assert.equal(s.board.seat_0.front[0].permanentBonus, fac.leader.effectValue);
    }
  }
});

test('Clone Self order is limited to one use and cannot be refreshed by a leader skill', () => {
  const factions = factionStore.getFactions();
  const chinaFac = factions.find((f) => f.id === 'faction_china')!;
  const lovecraftFac = factions.find((f) => f.id === 'faction_lovecraft')!;
  const cloneOrderCard = lovecraftFac.cards.find(
    (card) => card.orderEffect === 'clone_self' && !card.oncePerMatch
  )!;
  assert.ok(cloneOrderCard, 'A non-unique Clone Self Order card exists');

  const state = createInitialState(
    'CLONE_ORDER_LIMIT',
    {
      maxSeats: 2,
      mode: 'duel',
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical },
      vsBot: false,
    },
    [chinaFac, lovecraftFac]
  );
  addPlayer(state, 'seat_0', 's0', 'Leader', true, false, chinaFac.id);
  addPlayer(state, 'seat_1', 's1', 'Opponent', false, false, lovecraftFac.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5, [chinaFac, lovecraftFac]);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';

  const source: BoardCard = {
    uid: 'clone_order_source',
    cardId: cloneOrderCard.id,
    factionId: lovecraftFac.id,
    ownerSeatId: 'seat_0',
    faceDown: false,
    claim: null,
    power: cloneOrderCard.power,
    element: cloneOrderCard.element,
    orderReady: true,
    orderUsed: false,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  };
  state.board.seat_0.front.push(source);
  const blockedClone = {
    ...source,
    uid: 'clone_from_other_card',
    cardId: 'another_clone_source',
    isClone: true,
    orderReady: false,
    orderUsed: true,
  };
  state.board.seat_0.front.push(blockedClone);

  assert.equal(
    activateUnitOrder(state, 'seat_0', { cardUid: source.uid }).ok,
    true
  );
  assert.equal(source.cloneOrderUsed, true);
  assert.equal(
    state.board.seat_0.front.filter((card) => card.isClone).length,
    1,
    'A clone from a different card still blocks another clone in the same row'
  );
  assert.equal(source.permanentBonus, 0, 'Blocked Order grants no fallback power');

  const bonusBeforeLeader = source.permanentBonus;
  assert.equal(useLeaderSkill(state, 'seat_0').ok, true);
  assert.equal(
    source.permanentBonus,
    bonusBeforeLeader + chinaFac.leader.effectValue
  );
  const bonusAfterLeader = source.permanentBonus;
  assert.equal(source.orderReady, false);
  assert.equal(source.orderUsed, true);
  assert.equal(
    activateUnitOrder(state, 'seat_0', { cardUid: source.uid }).ok,
    false,
    'Leader Order refresh cannot reuse Clone Self'
  );
  assert.equal(
    state.board.seat_0.front.filter((card) => card.isClone).length,
    1
  );
  assert.equal(source.permanentBonus, bonusAfterLeader);
});

test('Ban System, Card Steal, Consume/Devour & Cosmic Anomalies', () => {
  const mkUnit = (
    id: string,
    name: string,
    power: number,
    element: FactionDefinition['cards'][number]['element'],
    extra: Partial<FactionDefinition['cards'][number]> = {}
  ): FactionDefinition['cards'][number] => ({
    id,
    name,
    type: 'unit',
    row: 'front',
    power,
    element,
    effect: 'none',
    effectValue: 0,
    description: `${name} cosmic`,
    ...extra,
  });

  const mechFactions: FactionDefinition[] = [
    {
      id: 'mech_a',
      authorName: 'Mech A',
      universeTitle: 'Test A',
      description: 'Test A',
      themeColor: '#111',
      accentColor: '#D4A351',
      leader: {
        id: 'ma_l',
        name: 'L',
        skillName: 'S',
        scope: 'match',
        effect: 'buff_front_all',
        effectValue: 50,
        description: '+50',
      },
      cards: [
        mkUnit('ma_banned', 'Banned Titan', 500, 'void'),
        mkUnit('ma_banish', 'Void Banisher', 260, 'shadow', { effect: 'banish_choose', effectValue: 350 }),
        mkUnit('ma_steal', 'Trickster Thief', 210, 'chaos', { effect: 'steal_hand_card', effectValue: 80 }),
        mkUnit('ma_seize', 'Mind Controller', 220, 'psychic', { effect: 'seize_unit_choose', effectValue: 260 }),
        mkUnit('ma_consume', 'Flesh Devourer', 200, 'flesh', { row: 'any', effect: 'consume_ally_choose', effectValue: 60 }),
        mkUnit('ma_devour_hand', 'Hand Eater', 190, 'venom', { row: 'any', effect: 'devour_hand_choose', effectValue: 75 }),
        mkUnit('ma_nova', 'Star Nova', 250, 'fire', { row: 'any', effect: 'cosmic_nova', effectValue: 60 }),
        mkUnit('ma_ascend', 'Cosmic Ascendant', 240, 'aether', { effect: 'cosmic_ascend', effectValue: 90, orderEffect: 'buff_ally', orderValue: 50 }),
        mkUnit('ma_snack', 'Willing Sacrifice', 150, 'water', { row: 'any', deathwishEffect: 'draw_card', deathwishValue: 1 }),
        mkUnit('ma_summon_fac', 'Summoner', 130, 'arcane', { effect: 'summon_faction_card', effectValue: 600 }),
        mkUnit('ma_filler1', 'F1', 120, 'steel'),
        mkUnit('ma_filler2', 'F2', 110, 'earth'),
        mkUnit('ma_filler3', 'F3', 105, 'wind'),
      ],
    },
    {
      id: 'mech_b',
      authorName: 'Mech B',
      universeTitle: 'Test B',
      description: 'Test B',
      themeColor: '#222',
      accentColor: '#E06D6B',
      leader: {
        id: 'mb_l',
        name: 'L2',
        skillName: 'S2',
        scope: 'match',
        effect: 'damage_top_clear',
        effectValue: 50,
        description: '-50',
      },
      cards: [
        mkUnit('mb_target_dw', 'Deathwish Target', 200, 'earth', { deathwishEffect: 'damage_enemy_top', deathwishValue: 80 }),
        mkUnit('mb_seizable', 'Capturable Knight', 180, 'steel'),
        mkUnit('mb_f1', 'B1', 170, 'earth', { row: 'any' }),
        mkUnit('mb_f2', 'B2', 160, 'fire'),
        mkUnit('mb_f3', 'B3', 150, 'wind'),
        mkUnit('mb_f4', 'B4', 140, 'frost'),
        mkUnit('mb_f5', 'B5', 130, 'storm'),
        mkUnit('mb_f6', 'B6', 120, 'blood'),
        mkUnit('mb_f7', 'B7', 115, 'venom'),
        mkUnit('mb_f8', 'B8', 110, 'shadow'),
        mkUnit('mb_f9', 'B9', 105, 'arcane'),
        mkUnit('mb_f10', 'B10', 100, 'void'),
      ],
    },
  ];

  // 1. Pre-match Ban filters deck, All of One deck, and summon_faction_card
  const state = createInitialState(
    'MECHTEST',
    {
      maxSeats: 2,
      mode: 'duel',
      maxRounds: 3,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    mechFactions
  );
  addPlayer(state, 'seat_0', 's0', 'PlayerA', true, false, 'mech_a');
  addPlayer(state, 'seat_1', 's1', 'PlayerB', false, false, 'mech_b');
  assert.equal(
    setConfig(state, 'seat_0', {
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      bannedCardIds: ['ma_banned'],
    }),
    true
  );
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5, mechFactions);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  const allSeat0Ids = [
    ...state.players.seat_0.hand.map((c) => c.cardId),
    ...state.players.seat_0.deck.map((c) => c.cardId),
  ];
  assert.equal(allSeat0Ids.includes('ma_banned'), false);

  // Cosmic Anomaly should be active for cosmic decks
  assert.ok(state.cosmicAnomaly);

  // Force deterministic chrono_dilation then supernova_flux + blood_eclipse_tide checks
  state.cosmicAnomaly = 'chrono_dilation';
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_asc', cardId: 'ma_ascend' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_asc', targetRow: 'front' }).ok, true);
  const ascBoard = state.board.seat_0.front.find((c) => c.uid === 'h_asc')!;
  assert.equal(ascBoard.shield, true);
  assert.equal(ascBoard.overloadImmune, true);
  assert.equal(ascBoard.orderReady, true); // chrono_dilation!
  assert.ok(ascBoard.permanentBonus >= 90);

  // Place enemy units onto seat_1 front (bypassing anomaly shields by pushing cleanly for deterministic checks)
  state.cosmicAnomaly = 'blood_eclipse_tide';
  state.activeSeatId = 'seat_1';
  state.players.seat_1.hand.unshift({ uid: 'h_dw_enemy', cardId: 'mb_target_dw' });
  assert.equal(playCard(state, 'seat_1', { cardUid: 'h_dw_enemy', targetRow: 'front' }).ok, true);
  state.activeSeatId = 'seat_1';
  state.players.seat_1.hand.unshift({ uid: 'h_seize_enemy', cardId: 'mb_seizable' });
  assert.equal(playCard(state, 'seat_1', { cardUid: 'h_seize_enemy', targetRow: 'front' }).ok, true);

  // 2. banish_choose moves mb_target_dw into banishedPile WITHOUT discardPile & WITHOUT triggering Deathwish on ascBoard
  const ascBonusBeforeBanish = ascBoard.permanentBonus;
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_banish', cardId: 'ma_banish' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_banish',
      targetRow: 'front',
      targetCardUid: 'h_dw_enemy',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.some((c) => c.uid === 'h_dw_enemy'), false);
  assert.equal(state.players.seat_1.discardPile.some((c) => c.uid === 'h_dw_enemy'), false);
  assert.equal(state.players.seat_1.banishedPile?.some((c) => c.uid === 'h_dw_enemy'), true);
  // blood_eclipse_tide gave +50 to strongest ally (ascBoard or h_banish)!
  const totalBonusAfterBanish =
    ascBoard.permanentBonus +
    state.board.seat_0.front.find((c) => c.uid === 'h_banish')!.permanentBonus;
  assert.ok(totalBonusAfterBanish >= ascBonusBeforeBanish + 50);

  // 3. seize_unit_choose steals mb_seizable onto seat_0 front
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_seize', cardId: 'ma_seize' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_seize',
      targetRow: 'front',
      targetCardUid: 'h_seize_enemy',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.some((c) => c.uid === 'h_seize_enemy'), false);
  const seizedUnit = state.board.seat_0.front.find((c) => c.uid === 'h_seize_enemy');
  assert.ok(seizedUnit);
  assert.equal(seizedUnit.ownerSeatId, 'seat_0');

  // 4. steal_hand_card steals 1 card from seat_1 hand to seat_0 hand
  const oppHandBefore = state.players.seat_1.hand.length;
  const myHandBefore = state.players.seat_0.hand.length;
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_steal', cardId: 'ma_steal' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_steal',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(state.players.seat_1.hand.length, oppHandBefore - 1);
  // myHandBefore + 1 (inserted h_steal) - 1 (played h_steal) + 1 (stolen) = myHandBefore + 1
  assert.equal(state.players.seat_0.hand.length, myHandBefore + 1);

  // 5. consume_ally_choose eats own ally 'h_snack' (+150 power +60 + draws 1 from snack Deathwish)
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_snack', cardId: 'ma_snack' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_snack', targetRow: 'back' }).ok, true);
  state.activeSeatId = 'seat_0';
  const handPreConsume = state.players.seat_0.hand.length;
  state.players.seat_0.hand.unshift({ uid: 'h_consume', cardId: 'ma_consume' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_consume',
      targetRow: 'back',
      targetCardUid: 'h_snack',
      targetUnitSeatId: 'seat_0',
    }).ok,
    true
  );
  assert.equal(state.board.seat_0.back.some((c) => c.uid === 'h_snack'), false);
  const devourer = state.board.seat_0.back.find((c) => c.uid === 'h_consume')!;
  assert.ok(devourer.permanentBonus >= 210); // 150 + 60
  assert.equal(state.players.seat_0.hand.length, handPreConsume + 1); // Deathwish draw 1

  // 6. devour_hand_choose eats chosen hand card and adds power + val
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.push({ uid: 'h_meal', cardId: 'ma_filler1' }); // power 120
  state.players.seat_0.hand.unshift({ uid: 'h_dh', cardId: 'ma_devour_hand' });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'h_dh',
      targetRow: 'back',
      chosenCardUid: 'h_meal',
    }).ok,
    true
  );
  assert.equal(state.players.seat_0.hand.some((c) => c.uid === 'h_meal'), false);
  const handEater = state.board.seat_0.back.find((c) => c.uid === 'h_dh')!;
  assert.ok(handEater.permanentBonus >= 195); // 120 + 75

  // 7. cosmic_nova damages all enemies and shields/TPs allies
  state.activeSeatId = 'seat_1';
  state.players.seat_1.hand.unshift({ uid: 'h_f_victim', cardId: 'mb_f1' });
  assert.equal(playCard(state, 'seat_1', { cardUid: 'h_f_victim', targetRow: 'back' }).ok, true);
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand.unshift({ uid: 'h_nova', cardId: 'ma_nova' });
  assert.equal(playCard(state, 'seat_0', { cardUid: 'h_nova', targetRow: 'back' }).ok, true);
  const victimAfterNova = state.board.seat_1.back.find((c) => c.uid === 'h_f_victim')!;
  assert.ok(victimAfterNova.permanentBonus < 0);

  // 8. Projection includes cosmicAnomaly, bannedCardIds, and banishedPile
  const view = projectStateForSeat(state, 'seat_0');
  assert.equal(view.cosmicAnomaly, 'blood_eclipse_tide');
  assert.deepEqual(view.config.bannedCardIds, ['ma_banned']);
  assert.equal(view.players.seat_1.banishedCount, 1);

  // 9. destroy_enemy_row wipes all face-up units (including immune) in chosen enemy row, preserves other row
  const drFacs = factionStore.getFactions();
  const unityFac = drFacs.find((f) => f.id === 'faction_1795711636775')!;
  const greekFac = drFacs.find((f) => f.id === 'faction_greek')!;
  const drState = createInitialState(
    'ROWWIPE',
    {
      maxSeats: 2,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    [unityFac, greekFac]
  );
  addPlayer(drState, 'seat_0', 's0', 'Unity', true, false, unityFac.id);
  addPlayer(drState, 'seat_1', 's1', 'Greek', false, false, greekFac.id);
  toggleReady(drState, 'seat_0');
  toggleReady(drState, 'seat_1');
  startMatch(drState, () => 0.25, [unityFac, greekFac]);
  mulliganConfirm(drState, 'seat_0');
  mulliganConfirm(drState, 'seat_1');
  drState.phase = 'playing';

  drState.activeSeatId = 'seat_1';
  drState.board.seat_1.front.push(
    {
      uid: 'opp_f1',
      cardId: 'grk_athena',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 360,
      element: 'aether',
      armor: 90,
      shield: true,
      resilient: false,
      immune: true,
      overloadImmune: false,
      taunt: false,
      tempPower: 0,
      locked: false,
      orderReady: false,
      orderUsed: false,
      bounty: false,
      deathwishTriggered: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'opp_f2',
      cardId: 'grk_ares',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 340,
      element: 'blood',
      armor: 85,
      shield: false,
      resilient: false,
      immune: false,
      overloadImmune: false,
      taunt: true,
      tempPower: 110,
      locked: false,
      orderReady: false,
      orderUsed: false,
      bounty: false,
      deathwishTriggered: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    }
  );
  drState.board.seat_1.back.push({
    uid: 'opp_b1',
    cardId: 'grk_apollo',
    factionId: greekFac.id,
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 265,
    element: 'fire',
    armor: 0,
    shield: false,
    resilient: false,
    immune: false,
    overloadImmune: false,
    taunt: false,
    tempPower: 0,
    locked: false,
    orderReady: false,
    orderUsed: false,
    bounty: false,
    deathwishTriggered: false,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });

  drState.activeSeatId = 'seat_0';
  drState.players.seat_0.hand.unshift({
    uid: 'h_tng',
    cardId: 'card_1795711636775',
  });
  assert.equal(
    playCard(drState, 'seat_0', {
      cardUid: 'h_tng',
      targetRow: 'front',
      targetCardUid: 'opp_f1',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
    }).ok,
    true
  );
  assert.equal(drState.board.seat_1.front.length, 0);
  assert.equal(drState.board.seat_1.back.length, 1);
  assert.ok(drState.players.seat_1.discardPile.some((c) => c.uid === 'opp_f1'));
  assert.ok(drState.players.seat_1.discardPile.some((c) => c.uid === 'opp_f2'));
});

test('Eternal Loop (There is No God) & The Null (Outer Void Pantheon)', () => {
  const facs = factionStore.getFactions();
  const facMap = Object.fromEntries(facs.map((f) => [f.id, f]));
  const unityFac = facMap['faction_1795711636775'];
  const outerFac = facMap['faction_cosmic_gods'];
  assert.ok(unityFac, 'Unity faction must exist');
  assert.ok(outerFac, 'Outer Void Pantheon faction must exist');
  assert.ok(
    outerFac.cards.some((c) => c.id === THE_NULL_CARD_ID && c.ritualOnly && c.infinitePower),
    'The Null must exist as ritualOnly infinitePower card in Outer Void Pantheon'
  );

  // 1. Duel decks NEVER receive There is No God or The Null; The Null never enters any deck
  const duelUnityDeck = createDeckFromFaction('seat_0', unityFac, [], {
    mode: 'duel',
    rng: () => 0.01,
  });
  assert.ok(!duelUnityDeck.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID));
  assert.ok(!duelUnityDeck.some((c) => c.cardId === THE_NULL_CARD_ID));

  const duelAllOfOneDeck = createAllOfOneDeck('seat_0', facMap, () => 0.01, 48, [], {
    mode: 'duel',
  });
  assert.ok(!duelAllOfOneDeck.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID));
  assert.ok(!duelAllOfOneDeck.some((c) => c.cardId === THE_NULL_CARD_ID));

  // 2. Conquest rare drop (5%): 0.99 never drops, 0.01 grants 1 copy
  const cqHighRollDeck = createAllOfOneDeck('seat_0', facMap, () => 0.99, 32, [], {
    mode: 'conquest',
    allowThereIsNoGod: true,
  });
  assert.ok(!cqHighRollDeck.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID));

  const cqLowRollDeck = createAllOfOneDeck('seat_0', facMap, () => 0.01, 32, [], {
    mode: 'conquest',
    allowThereIsNoGod: true,
  });
  assert.equal(
    cqLowRollDeck.filter((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID).length,
    1
  );
  assert.ok(!cqLowRollDeck.some((c) => c.cardId === THE_NULL_CARD_ID));

  // 3. Duel rejects manual There is No God placement
  const duelRejectState = createInitialState(
    'TNG_DUEL',
    {
      maxSeats: 2,
      mode: 'duel',
      maxRounds: 3,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    [unityFac, outerFac]
  );
  addPlayer(duelRejectState, 'seat_0', 's0', 'Unity', true, false, unityFac.id);
  addPlayer(duelRejectState, 'seat_1', 's1', 'Outer', false, false, outerFac.id);
  toggleReady(duelRejectState, 'seat_0');
  toggleReady(duelRejectState, 'seat_1');
  startMatch(duelRejectState, () => 0.25, [unityFac, outerFac]);
  mulliganConfirm(duelRejectState, 'seat_0');
  mulliganConfirm(duelRejectState, 'seat_1');
  duelRejectState.activeSeatId = 'seat_0';
  duelRejectState.players.seat_0.hand.unshift({
    uid: 'duel_tng',
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
  const duelPlayRes = playCard(duelRejectState, 'seat_0', {
    cardUid: 'duel_tng',
    targetRow: 'front',
  });
  assert.equal(duelPlayRes.ok, false);

  // 4. Full Conquest + All of One Eternal Loop -> unlimited rows, auto-refill, pass cycling, 5 Apex Seals -> The Null
  const cqState = createInitialState(
    'NULL_LOOP',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 6,
      allOfOne: true,
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical },
      vsBot: false,
    },
    facs
  );
  addPlayer(cqState, 'seat_0', 's0', 'Summoner', true, false, unityFac.id);
  addPlayer(cqState, 'seat_1', 's1', 'RivalA', false, false, outerFac.id);
  addPlayer(cqState, 'seat_2', 's2', 'RivalB', false, false, 'faction_greek');
  toggleReady(cqState, 'seat_0');
  toggleReady(cqState, 'seat_1');
  toggleReady(cqState, 'seat_2');
  startMatch(cqState, () => 0.01, facs);

  const totalTngGranted = cqState.turnOrder.reduce((acc, sId) => {
    const p = cqState.players[sId];
    return (
      acc +
      [...p.hand, ...p.deck].filter((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID).length
    );
  }, 0);
  assert.ok(totalTngGranted <= 1, 'At most 1 copy of There is No God in match');

  for (const sId of cqState.turnOrder) {
    mulliganConfirm(cqState, sId);
  }
  cqState.phase = 'playing';
  cqState.activeSeatId = 'seat_0';
  cqState.board.seat_0.front = [];
  cqState.board.seat_1.front = [];
  cqState.board.seat_2.front = [];

  // Play There is No God -> starts Eternal Loop & marks once-per-match
  cqState.players.seat_0.hand.unshift({
    uid: 'tng_once',
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
  assert.equal(
    playCard(cqState, 'seat_0', { cardUid: 'tng_once', targetRow: 'front' }).ok,
    true
  );
  assert.equal(cqState.thereIsNoGodUsedInMatch, true);
  assert.equal(cqState.eternalLoop?.active, true);
  assert.equal(cqState.eternalLoop?.nullRitualMode, 'all_of_one');
  assert.equal(cqState.eternalLoop?.requiredApexCount, 5);
  assert.equal(cqState.eternalLoop?.nullReady, false);

  // Second copy & Order clone are blocked
  cqState.activeSeatId = 'seat_0';
  cqState.players.seat_0.hand.unshift({
    uid: 'tng_dup',
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
  assert.equal(
    playCard(cqState, 'seat_0', { cardUid: 'tng_dup', targetRow: 'front' }).ok,
    false
  );
  cqState.players.seat_0.hand = cqState.players.seat_0.hand.filter(
    (c) => c.uid !== 'tng_dup'
  );
  const tngOnBoard = cqState.board.seat_0.front.find(
    (c) => c.cardId === THERE_IS_NO_GOD_CARD_ID
  )!;
  tngOnBoard.orderReady = true;
  assert.equal(
    activateUnitOrder(cqState, 'seat_0', { cardUid: tngOnBoard.uid }).ok,
    false
  );

  // Cannot summon The Null yet before 5 Apex seals
  assert.equal(summonTheNull(cqState, 'seat_0', 'front').ok, false);

  // Pass is strictly locked during Eternal Loop!
  cqState.activeSeatId = 'seat_0';
  const passLockedRes = passTurn(cqState, 'seat_0');
  assert.equal(passLockedRes.ok, false, 'Pass must be rejected while Eternal Loop is active');
  assert.match(passLockedRes.error ?? '', /Pass terkunci/i);
  assert.equal(cqState.phase, 'playing');
  assert.equal(cqState.roundHistory.length, 0);
  for (const sId of cqState.turnOrder) {
    assert.equal(cqState.players[sId].passed, false);
  }

  // Infinite row capacity (> MAX_ROW_CARDS) & auto-refill empty hand instead of auto-pass
  const lowUnit =
    unityFac.cards.find(
      (c) =>
        c.type === 'unit' &&
        c.row === 'any' &&
        c.id !== THERE_IS_NO_GOD_CARD_ID &&
        c.effect === 'none'
    ) ??
    unityFac.cards.find(
      (c) => c.type === 'unit' && c.id !== THERE_IS_NO_GOD_CARD_ID
    )!;
  const unlimitedRow: BoardRowKey = lowUnit.row === 'back' ? 'back' : 'front';
  for (let i = 0; i < MAX_ROW_CARDS + 1; i++) {
    cqState.activeSeatId = 'seat_0';
    cqState.players.seat_0.hand = [{ uid: `inf_${i}`, cardId: lowUnit.id }];
    cqState.players.seat_0.deck = [];
    cqState.players.seat_0.discardPile = [];
    assert.equal(
      playCard(cqState, 'seat_0', {
        cardUid: `inf_${i}`,
        targetRow: unlimitedRow,
      }).ok,
      true
    );
    assert.ok(
      cqState.players.seat_0.hand.length >= 1,
      'Empty hand automatically refills during Eternal Loop'
    );
  }
  assert.ok(
    cqState.board.seat_0[unlimitedRow].length > MAX_ROW_CARDS,
    `Expected > ${MAX_ROW_CARDS} units in row during Eternal Loop`
  );

  // Gather 5 distinct faction Apex cards (all_of_one mode) to unlock The Null
  const apexList = getFactionApexCards(facMap);
  assert.ok(apexList.length >= 5);
  for (let i = 0; i < 5; i++) {
    const apex = apexList[i];
    const seat = cqState.turnOrder[i % 3];
    const apexDef = facMap[apex.factionId].cards.find((c) => c.id === apex.cardId)!;
    const rowChoice: BoardRowKey = apexDef.row === 'back' ? 'back' : 'front';
    cqState.activeSeatId = seat;
    cqState.players[seat].hand.unshift({ uid: `apex_${i}`, cardId: apex.cardId });
    assert.equal(
      playCard(cqState, seat, { cardUid: `apex_${i}`, targetRow: rowChoice }).ok,
      true
    );
  }
  assert.equal(cqState.eternalLoop?.collectedApexCardIds.length, 5);
  assert.equal(cqState.eternalLoop?.nullReady, true);

  // Summon The Null! Card drops visibly onto board while phase stays 'playing' until all pass
  const seat1TerrBefore = cqState.conquest!.territories.filter(
    (t) => t.ownerSeatId === 'seat_1'
  ).length;
  cqState.activeSeatId = 'seat_1';
  cqState.players.seat_1.actionsRemainingThisTurn = 1;
  const resNull = summonTheNull(cqState, 'seat_1', 'front');
  assert.equal(resNull.ok, true);
  assert.equal(cqState.eternalLoop?.active, false);
  assert.equal(cqState.eternalLoop?.resolvedByNullSeatId, 'seat_1');
  assert.equal(cqState.phase, 'playing', 'Phase remains playing so The Null card is visible on board');

  const nullOnBoard = cqState.board.seat_1.front.find(
    (c) => c.cardId === THE_NULL_CARD_ID
  );
  assert.ok(nullOnBoard?.infinitePower);
  const nullBd = computeSeatTotal(cqState.board.seat_1, cqState.arena, cqState.config.mechanics);
  assert.equal(nullBd.hasInfinite, true);
  assert.equal(projectStateForSeat(cqState, 'seat_1').eternalLoop?.resolvedByNullSeatId, 'seat_1');

  const tngRemainingOnBoards = cqState.turnOrder.some(
    (id) =>
      cqState.board[id].front.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID) ||
      cqState.board[id].back.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID)
  );
  assert.equal(tngRemainingOnBoards, false);
  assert.ok(
    cqState.players.seat_0.banishedPile?.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID)
  );

  // All remaining players pass -> round resolves cleanly as Seri Kehampaan (no winner for Null summoner)
  let guard = 0;
  while (cqState.phase === 'playing' && cqState.activeSeatId && guard < 10) {
    passTurn(cqState, cqState.activeSeatId);
    guard += 1;
  }
  assert.equal(cqState.phase, 'round_summary');
  assert.equal(cqState.roundHistory.length, 1);
  assert.equal(cqState.roundHistory[0].winnerSeatId, 'draw');
  assert.equal(cqState.roundHistory[0].nullifiedBySeatId, 'seat_1');
  assert.equal(
    cqState.conquest!.territories.filter((t) => t.ownerSeatId === 'seat_1').length,
    seat1TerrBefore
  );

  // Advancing past round_summary restores normal MAX_ROW_CARDS limit (7)
  continueNextRound(cqState);
  assert.equal(cqState.eternalLoop, null);
  cqState.phase = 'playing';
  cqState.activeSeatId = 'seat_0';
  cqState.board.seat_0.front = Array.from({ length: MAX_ROW_CARDS }, (_, idx) => ({
    uid: `cap_${idx}`,
    cardId: lowUnit.id,
    factionId: unityFac.id,
    ownerSeatId: 'seat_0',
    faceDown: false,
    claim: null,
    power: lowUnit.power,
    element: lowUnit.element,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  }));
  cqState.players.seat_0.hand.unshift({ uid: 'over_cap', cardId: lowUnit.id });
  const capRes = playCard(cqState, 'seat_0', {
    cardUid: 'over_cap',
    targetRow: 'front',
  });
  assert.equal(capRes.ok, false);
});

test('Host Room Toggle for There is No God Event', () => {
  const facs = factionStore.getFactions();
  const unityFac = facs.find((f) => f.id === 'faction_1795711636775')!;
  const outerFac = facs.find((f) => f.id === 'faction_cosmic_gods')!;

  // 1. Host toggles enableThereIsNoGod in lobby via setConfig
  const state = createInitialState(
    'TNG_TOGGLE',
    {
      maxSeats: 2,
      mode: 'duel',
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      enableThereIsNoGod: false,
    },
    [unityFac, outerFac]
  );
  addPlayer(state, 'seat_0', 's0', 'Host', true, false, unityFac.id);
  addPlayer(state, 'seat_1', 's1', 'Guest', false, false, outerFac.id);

  assert.equal(state.config.enableThereIsNoGod, false);

  // Non-host cannot set config
  const guestRes = setConfig(state, 'seat_1', {
    preset: 'classic',
    mechanics: { ...PRESETS.classic },
    enableThereIsNoGod: true,
  });
  assert.equal(guestRes, false);
  assert.equal(state.config.enableThereIsNoGod, false);

  // Host toggles ON
  const hostOnRes = setConfig(state, 'seat_0', {
    preset: 'classic',
    mechanics: { ...PRESETS.classic },
    enableThereIsNoGod: true,
  });
  assert.equal(hostOnRes, true);
  assert.equal(state.config.enableThereIsNoGod, true);

  // Host toggles OFF
  const hostOffRes = setConfig(state, 'seat_0', {
    preset: 'classic',
    mechanics: { ...PRESETS.classic },
    enableThereIsNoGod: false,
  });
  assert.equal(hostOffRes, true);
  assert.equal(state.config.enableThereIsNoGod, false);

  // When disabled: deck never spawns There is No God even with low rng roll
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.001, [unityFac, outerFac]);

  const hasTngWhenOff = state.turnOrder.some((sId) =>
    [...state.players[sId].hand, ...state.players[sId].deck].some(
      (c) => c.cardId === THERE_IS_NO_GOD_CARD_ID
    )
  );
  assert.equal(hasTngWhenOff, false);

  // Playing There is No God while event is disabled is rejected
  state.players.seat_0.hand.unshift({
    uid: 'manual_tng',
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';
  const rejectRes = playCard(state, 'seat_0', {
    cardUid: 'manual_tng',
    targetRow: 'front',
  });
  assert.equal(rejectRes.ok, false);
  assert.match(rejectRes.error ?? '', /Event There is No God/i);
});

test('Custom Conquest map preserves uploaded points, music, and player capitals', () => {
  const factions = factionStore.getFactions().slice(0, 3);
  const state = createInitialState(
    'CUSTOM_MAP',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    factions
  );
  const factionIds = factions.map((faction) => faction.id);
  for (let index = 0; index < 3; index++) {
    const seatId = `seat_${index}`;
    addPlayer(
      state,
      seatId,
      `session_${index}`,
      `Lord ${index + 1}`,
      index === 0,
      false,
      factionIds[index % factionIds.length]
    );
    toggleReady(state, seatId);
  }

  const customTerritories: CustomConquestTerritory[] = Array.from(
    { length: 6 },
    (_value, index) => ({
      id: `custom_${index + 1}`,
      kind: index < factions.length ? 'capital' : 'neutral',
      factionId: index < factions.length ? factions[index].id : undefined,
      name: `Territory ${index + 1}`,
      regionLabel: `Region ${index + 1}`,
      x: 10 + index * 10,
      y: 20 + index * 8,
      arena: 'front_boost',
      passive: 'armor_first',
      passiveLabel: '+1 Armor',
      passiveDesc: 'Unit pertama mendapat armor.',
      colorHint: '#D4A351',
      bgmUrl: `/uploads/audio/territory-${index + 1}.mp3`,
    })
  );

  startMatch(state, () => 0.1, factions, {
    ...DEFAULT_CONQUEST_SETTINGS,
    customMap: {
      enabled: true,
      backgroundImageUrl: '/uploads/maps/test-map.webp',
      territories: customTerritories,
    },
  });

  const territories = state.conquest?.territories ?? [];
  assert.equal(territories.length, 6);
  assert.equal(state.conquest?.settings.customMap?.enabled, true);
  for (const original of customTerritories) {
    const territory = territories.find((item) => item.id === original.id);
    assert.ok(territory);
    assert.equal(territory.x, original.x);
    assert.equal(territory.y, original.y);
    assert.equal(territory.bgmUrl, original.bgmUrl);
  }
  for (const faction of factions) {
    const capital = territories.find((territory) => territory.factionId === faction.id);
    const ownerSeatId = Object.entries(state.players).find(
      ([, player]) => player.factionId === faction.id
    )?.[0];
    assert.ok(capital);
    assert.equal(capital.isCapitalOf, ownerSeatId);
  }
  assert.equal(territories.filter((territory) => territory.kind === 'capital').length, 3);
  assert.equal(territories.filter((territory) => territory.kind === 'neutral').length, 3);
  assert.equal(territories.filter((territory) => territory.ownerSeatId === null).length, 3);
});

test('Cosmic Conquest Scaling: Territories, Scars, Coalition, Tech, Shop & Goblin Boss', () => {
  const facs = factionStore.getFactions();
  const greekFac = facs.find((f) => f.id === 'faction_greek')!;
  const norseFac = facs.find((f) => f.id === 'faction_norse')!;
  const egyptFac = facs.find((f) => f.id === 'faction_egypt')!;

  const s = createInitialState(
    'COS_BAL',
    {
      maxSeats: 3,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical, scars: true },
      vsBot: false,
    },
    [greekFac, norseFac, egyptFac]
  );
  addPlayer(s, 'seat_0', 's0', 'ZeusLord', true, false, greekFac.id);
  addPlayer(s, 'seat_1', 's1', 'OdinLord', false, false, norseFac.id);
  addPlayer(s, 'seat_2', 's2', 'RaLord', false, false, egyptFac.id);
  toggleReady(s, 'seat_0');
  toggleReady(s, 'seat_1');
  toggleReady(s, 'seat_2');
  startMatch(s, () => 0.5, [greekFac, norseFac, egyptFac]);
  for (const id of s.turnOrder) mulliganConfirm(s, id);
  s.phase = 'playing';

  const cq = s.conquest!;
  // Assign 1 starting_bonus territory + 1 armor_first territory to seat_0, and set seat_0 as defender
  cq.territories = cq.territories.map((t, idx) =>
    idx === 0
      ? { ...t, ownerSeatId: 'seat_0', passive: 'starting_bonus' }
      : idx === 1
        ? { ...t, ownerSeatId: 'seat_0', passive: 'armor_first' }
        : t
  );
  cq.defenderSeatId = 'seat_0';
  cq.defenderBonusApplied = false;
  cq.firstUnitPlayedThisRound.seat_0 = false;
  cq.environmentEvent = null;
  cq.unlockedTechNodes ??= {};
  cq.unlockedTechNodes.seat_0 = ['mil_1', 'mil_2', 'mil_3']; // mil_3 gives flatRoundBonus: 3 -> +75 in Cosmic
  cq.activeTechBuffs.seat_0 = ['resonance_amp'];
  cq.gold = { seat_0: 20, seat_1: 20, seat_2: 20 };

  // Test pending iron_fortress grants +60 Armor in Cosmic
  assert.equal(conquestBuyShopItem(s, 'seat_0', 'iron_fortress').ok, true);

  // Set Scar on seat_0 front matching a Greek unit element & test Scar + Defender + armor_first + Pending Fortress
  const vanillaUnit =
    greekFac.cards.find((c) => c.type === 'unit' && c.effect === 'none' && !c.conquestOnly) ??
    greekFac.cards.find((c) => c.type === 'unit' && c.effect !== 'spy_draw' && c.row !== 'back')!;
  const targetRow: BoardRowKey = vanillaUnit.row === 'back' ? 'back' : 'front';
  s.board.seat_0.scars[targetRow] = vanillaUnit.element;
  s.board.seat_0[targetRow] = [];
  s.activeSeatId = 'seat_0';
  s.players.seat_0.hand.unshift({ uid: 'cos_u1', cardId: vanillaUnit.id });
  assert.equal(playCard(s, 'seat_0', { cardUid: 'cos_u1', targetRow }).ok, true);

  const placed = s.board.seat_0[targetRow].find((c) => c.uid === 'cos_u1')!;
  const expectedDef = cq.settings.defenderBonus * 25;
  assert.ok(
    placed.bonusHistory.some((b) => b.label === 'Tuan Rumah Wilayah' && b.delta === expectedDef),
    'Defender bonus scaled x25 in Cosmic Conquest'
  );
  assert.ok(
    placed.bonusHistory.some(
      (b) => b.label === `Jejak ${placed.bonusHistory.find((x) => x.label.startsWith('Jejak '))?.label.slice(6)}` || b.label.startsWith('Jejak ')
    ) && placed.bonusHistory.some((b) => b.label.startsWith('Jejak ') && b.delta === 50),
    'Matching Scars grant +50 in Cosmic'
  );
  assert.ok((placed.armor ?? 0) >= 85, 'Expected +60 Fortress + 25 armor_first Armor');

  // Verify breakdown scales starting_bonus (+50) and techBonus (+25 * flatRoundBonus)
  const bd0 = computeConquestSeatBreakdown(
    s.board.seat_0,
    s.arena,
    s.config.mechanics,
    cq,
    'seat_0',
    true
  );
  assert.equal(bd0.startingBonus, 50);
  assert.equal(bd0.techBonus, 75);

  // Coalition bonus (+60 in Cosmic Conquest)
  cq.coalitionTargetSeatId = 'seat_1';
  cq.coalitionClaimedBy = [];
  const oppCard = norseFac.cards.find((c) => c.type === 'unit')!;
  s.board.seat_1.front = [
    {
      uid: 'coal_victim',
      cardId: oppCard.id,
      factionId: norseFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 500,
      element: oppCard.element,
      armor: 0,
      shield: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];
  const dmgCard = greekFac.cards.find((c) => c.type === 'unit' && c.effect === 'damage_choose') ?? {
    ...vanillaUnit,
    id: greekFac.cards[0].id,
  };
  s.activeSeatId = 'seat_0';
  const attackerDmg = greekFac.cards.find((c) => c.type === 'unit' && c.effect === 'damage_choose');
  if (attackerDmg) {
    s.players.seat_0.hand.unshift({ uid: 'coal_atk', cardId: attackerDmg.id });
    assert.equal(
      playCard(s, 'seat_0', {
        cardUid: 'coal_atk',
        targetRow: attackerDmg.row === 'back' ? 'back' : 'front',
        targetCardUid: 'coal_victim',
        targetUnitSeatId: 'seat_1',
      }).ok,
      true
    );
    const coalLog = s.actionLog.find((e) => e.title.includes('Bonus Koalisi +60'));
    assert.ok(coalLog, 'Coalition strike awards +60 in Cosmic Conquest');
  }
  void dmgCard;

  // Goblin Bomb in Cosmic Conquest deals 150 HP to Boss and spoils never give The Null / There is No God
  cq.goblinRaid = {
    active: true,
    bossHp: 120,
    maxHp: 300,
    threatScore: 300,
    raidDamage: 50,
    damageBySeat: {},
    lastVictimSeatId: null,
    defeated: false,
    spoilsWinnerSeatId: null,
    spoilsBuff: 3,
  };
  s.activeSeatId = 'seat_2';
  assert.equal(conquestBuyShopItem(s, 'seat_2', 'goblin_bomb').ok, true);
  assert.equal(cq.goblinRaid.defeated, true);
  assert.ok(
    !s.players.seat_2.hand.some(
      (c) => c.cardId === THE_NULL_CARD_ID || c.cardId === THERE_IS_NO_GOD_CARD_ID
    )
  );
});

test('Cosmic Balancing Guardrails (clone_self, seize_unit_choose, destroy_enemy_row) & Server Telemetry', () => {
  const facs = factionStore.getFactions();
  const kosemenFac = facs.find((f) => f.id === 'faction_kosemen')!;
  const greekFac = facs.find((f) => f.id === 'faction_greek')!;

  // 1. clone_self guardrails (75% power ratio, isClone flag, clone-limit per row)
  const modularCard = kosemenFac.cards.find((c) => c.effect === 'clone_self')!;
  assert.ok(modularCard, 'Modular Colony exists');

  const s = createInitialState(
    'BAL_TEST',
    {
      maxSeats: 2,
      mode: 'duel',
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical },
      vsBot: false,
    },
    [kosemenFac, greekFac]
  );
  addPlayer(s, 'seat_0', 's0', 'PlayerA', true, false, kosemenFac.id);
  addPlayer(s, 'seat_1', 's1', 'PlayerB', false, false, greekFac.id);
  toggleReady(s, 'seat_0');
  toggleReady(s, 'seat_1');
  startMatch(s, () => 0.5, [kosemenFac, greekFac]);
  mulliganConfirm(s, 'seat_0');
  mulliganConfirm(s, 'seat_1');
  s.phase = 'playing';
  s.activeSeatId = 'seat_0';

  // Play clone_self card
  s.players.seat_0.hand.unshift({
    uid: 'c_mod_1',
    cardId: modularCard.id,
  });
  const playCloneRes = playCard(s, 'seat_0', {
    cardUid: 'c_mod_1',
    targetRow: 'back',
  });
  assert.equal(playCloneRes.ok, true);

  const backRow = s.board.seat_0.back;
  assert.equal(backRow.length, 2, 'Original unit and clone placed on back row');
  const cloneUnit = backRow[1];
  assert.equal(cloneUnit.isClone, true, 'Clone receives isClone flag');
  assert.ok(
    cloneUnit.power <= Math.round(modularCard.power * 0.75),
    `Clone power (${cloneUnit.power}) is balanced to <= 75% of base (${modularCard.power})`
  );

  // A row can only contain one active clone, even if it came from another card.
  const originalCloneCardId = cloneUnit.cardId;
  cloneUnit.cardId = 'another_clone_source';
  s.activeSeatId = 'seat_0';
  s.players.seat_0.hand.unshift({
    uid: 'c_mod_2',
    cardId: modularCard.id,
  });
  const playClone2Res = playCard(s, 'seat_0', {
    cardUid: 'c_mod_2',
    targetRow: 'back',
  });
  assert.equal(playClone2Res.ok, true);
  // Row should now have 3 units (mod_1, clone_1, mod_2), NOT 4 (no duplicate clone spawn)
  assert.equal(s.board.seat_0.back.length, 3, 'Does not spawn duplicate clone on row');
  assert.equal(
    s.board.seat_0.back[2].permanentBonus,
    0,
    'Blocked clone does not grant fallback permanent power'
  );
  cloneUnit.cardId = originalCloneCardId;

  // 2. seize_unit_choose guardrails (Shield blocks steal, Immune blocks steal, bonus halving)
  const seizeCard = kosemenFac.cards.find((c) => c.effect === 'seize_unit_choose')!;
  assert.ok(seizeCard, 'Saurosapient Rider exists');

  // Place enemy unit with Shield
  s.board.seat_1.front.push({
    uid: 'enemy_shielded',
    cardId: 'greek_unit_1',
    factionId: greekFac.id,
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 100,
    element: 'earth',
    shield: true,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });

  s.activeSeatId = 'seat_0';
  s.players.seat_0.hand.unshift({
    uid: 'c_seize_1',
    cardId: seizeCard.id,
  });
  const seizeShieldRes = playCard(s, 'seat_0', {
    cardUid: 'c_seize_1',
    targetRow: 'front',
    targetCardUid: 'enemy_shielded',
    targetUnitSeatId: 'seat_1',
  });
  assert.equal(seizeShieldRes.ok, true);
  // Unit was NOT stolen because Shield blocked it, and shield is now popped (false)
  const enemyShieldUnit = s.board.seat_1.front.find((c) => c.uid === 'enemy_shielded');
  assert.ok(enemyShieldUnit, 'Shielded unit remains on opponent board');
  assert.equal(enemyShieldUnit?.shield, false, 'Shield was consumed/popped by the seize attempt');

  // Place enemy unit with Immune
  s.board.seat_1.front.push({
    uid: 'enemy_immune',
    cardId: 'greek_unit_2',
    factionId: greekFac.id,
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 120,
    element: 'fire',
    immune: true,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });
  s.activeSeatId = 'seat_0';
  s.players.seat_0.hand.unshift({
    uid: 'c_seize_2',
    cardId: seizeCard.id,
  });
  const seizeImmuneRes = playCard(s, 'seat_0', {
    cardUid: 'c_seize_2',
    targetRow: 'front',
    targetCardUid: 'enemy_immune',
    targetUnitSeatId: 'seat_1',
  });
  assert.equal(seizeImmuneRes.ok, true);
  assert.ok(
    s.board.seat_1.front.some((c) => c.uid === 'enemy_immune'),
    'Immune unit cannot be stolen'
  );

  // 3. destroy_enemy_row guardrails (Shield unit pops shield and survives, Immune survives)
  s.board.seat_1.back = [
    {
      uid: 'back_normal',
      cardId: 'u_norm',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 80,
      element: 'water',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'back_shield',
      cardId: 'u_shield',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 90,
      element: 'water',
      shield: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'back_immune',
      cardId: 'u_immune',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 110,
      element: 'earth',
      immune: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];

  // Execute row destroy on seat_1 back row (simulate normal destroy_enemy_row ability)
  s.activeSeatId = 'seat_0';
  const customDestroyCard = {
    ...modularCard,
    id: 'test_destroy_row',
    effect: 'destroy_enemy_row' as const,
  };
  s.factionsSnapshot[kosemenFac.id].cards.push(customDestroyCard);
  s.players.seat_0.hand.unshift({
    uid: 'c_dest_1',
    cardId: 'test_destroy_row',
  });
  const destRes = playCard(s, 'seat_0', {
    cardUid: 'c_dest_1',
    targetRow: 'back',
    targetCardUid: 'back_normal',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'back',
  });
  assert.equal(destRes.ok, true);
  // back_normal should be destroyed, back_shield and back_immune survive
  assert.ok(!s.board.seat_1.back.some((c) => c.uid === 'back_normal'), 'Normal unit destroyed');
  const survivingShield = s.board.seat_1.back.find((c) => c.uid === 'back_shield');
  assert.ok(survivingShield, 'Shielded unit survived row destruction');
  assert.equal(survivingShield?.shield, false, 'Shield absorbed the destruction');
  assert.ok(s.board.seat_1.back.some((c) => c.uid === 'back_immune'), 'Immune unit survived');

  // 4. TelemetryStore recording verification
  telemetryStore.resetTelemetry();
  telemetryStore.recordMatchStart('duel', false, ['faction_kosemen', 'faction_greek'], ['test_banned_card']);
  telemetryStore.recordCardPlay(modularCard.id);
  telemetryStore.recordRoundEnd(25_000, [
    { seatId: 'seat_0', factionId: 'faction_kosemen', score: 450, round: 1 },
    { seatId: 'seat_1', factionId: 'faction_greek', score: 320, round: 1 },
  ]);
  telemetryStore.recordMatchEnd('seat_0', { seat_0: 'faction_kosemen', seat_1: 'faction_greek' }, 75_000);

  const t = telemetryStore.getTelemetry();
  assert.equal(t.totalMatches, 1);
  assert.equal(t.totalRounds, 1);
  assert.equal(t.bannedCards['test_banned_card'], 1);
  assert.ok((t.playedCards[modularCard.id] ?? 0) >= 1);
  assert.equal(t.factions['faction_kosemen'].wins, 1);
  assert.equal(t.factions['faction_kosemen'].winRate, 100);
  assert.equal(t.factions['faction_greek'].losses, 1);
  assert.equal(t.highestRoundScore?.score, 450);
  assert.equal(t.highestRoundScore?.factionId, 'faction_kosemen');
});

test('Practice Sandbox Mode (Unlimited Gold, Custom Deck, Forced Events) & Round 5 There is No God Spawn Rules', () => {
  const factions = factionStore.getFactions();
  const kosemenFac = factions.find((f) => f.id === 'faction_kosemen') || factions[0];
  const greekFac = factions.find((f) => f.id === 'faction_greek') || factions[1];

  // 1. Practice Mode with custom deck & enableThereIsNoGod: true
  const customCards = kosemenFac.cards.slice(0, 5).map((c) => c.id);
  const practiceConfig = {
    maxSeats: 2,
    preset: 'classic' as const,
    mechanics: { ...PRESETS.classic },
    vsBot: true,
    mode: 'conquest' as const,
    maxRounds: 6,
    isPractice: true,
    practiceCustomDeck: customCards,
    enableThereIsNoGod: true,
    forcedCosmicAnomaly: 'chaos_rift' as const,
    forcedWeather: 'frost' as const,
  };
  const sPractice = createInitialState('PRAC1', practiceConfig, factions);
  addPlayer(sPractice, 'seat_0', 'sess_0', 'Tester', true, false, kosemenFac.id);
  addPlayer(sPractice, 'seat_1', null, 'Bot AI', false, true, greekFac.id);
  sPractice.players.seat_0.ready = true;

  assert.equal(canStartMatch(sPractice), true);
  startMatch(sPractice, () => 0.5);

  // Forced anomaly & weather check
  assert.equal(sPractice.cosmicAnomaly, 'chaos_rift');
  assert.equal(sPractice.board.seat_0.weather.front?.type, 'frost');

  // There is No God spawns immediately in Round 1 in practice mode
  const p0 = sPractice.players.seat_0;
  const allP0Cards = [...p0.hand, ...p0.deck].map((c) => c.cardId);
  assert.ok(allP0Cards.includes(THERE_IS_NO_GOD_CARD_ID), 'TNG immediately present in practice mode Round 1');
  assert.ok(p0.hand.some((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID), 'TNG guaranteed directly in player starting hand in Round 1');

  // Custom deck check (contains custom cards)
  for (const cid of customCards) {
    assert.ok(allP0Cards.includes(cid), `Custom card ${cid} present in practice deck`);
  }

  // Unlimited gold check in practice conquest
  assert.equal(sPractice.conquest?.gold?.['seat_0'], 99999, 'Starts with 99,999 gold in practice mode');

  // Buy shop item in practice mode
  sPractice.phase = 'playing';
  sPractice.activeSeatId = 'seat_0';
  const buyRes = conquestBuyShopItem(sPractice, 'seat_0', 'supply_draw', () => 0.5);
  assert.equal(buyRes.ok, true);
  assert.equal(sPractice.conquest?.gold?.['seat_0'], 99999, 'Gold remains 99,999 after purchasing shop item');

  // Test setConfig partial updates & practice auto-conquest upgrade
  const sLobbyTest = createInitialState('LOBBY_CFG', {
    maxSeats: 2,
    preset: 'classic',
    mechanics: { ...PRESETS.classic },
    vsBot: true,
    mode: 'duel',
    maxRounds: 3,
    enableThereIsNoGod: false,
    isPractice: false,
  }, factions);
  addPlayer(sLobbyTest, 'seat_0', 'sess_test', 'Host User', true, false, kosemenFac.id);

  // Partial setConfig: toggle practice
  const setRes1 = setConfig(sLobbyTest, 'seat_0', { isPractice: true });
  assert.equal(setRes1, true, 'setConfig succeeds for partial payload');
  assert.equal(sLobbyTest.config.isPractice, true);
  assert.equal(sLobbyTest.config.mode, 'conquest', 'isPractice automatically upgrades mode to conquest');
  assert.ok((sLobbyTest.config.maxRounds ?? 0) >= 5, 'isPractice ensures maxRounds >= 5');

  // Partial setConfig: toggle There is No God
  const setRes2 = setConfig(sLobbyTest, 'seat_0', { enableThereIsNoGod: true });
  assert.equal(setRes2, true);
  assert.equal(sLobbyTest.config.enableThereIsNoGod, true);
  assert.equal(sLobbyTest.config.isPractice, true, 'Previous config retained across partial updates');

  // 2. Normal Conquest Mode with toggle ON (enableThereIsNoGod: true)
  // Round 1: TNG should NOT be in starting hand/deck (postponed to Round 5)
  const conquestConfig = {
    maxSeats: 2,
    preset: 'classic' as const,
    mechanics: { ...PRESETS.classic },
    vsBot: false,
    mode: 'conquest' as const,
    maxRounds: 6,
    enableThereIsNoGod: true,
  };
  const sConquest = createInitialState('CQ001', conquestConfig, factions);
  addPlayer(sConquest, 'seat_0', 'sess_0', 'Lord A', true, false, kosemenFac.id);
  addPlayer(sConquest, 'seat_1', 'sess_1', 'Lord B', false, false, greekFac.id);
  sConquest.players.seat_0.ready = true;
  sConquest.players.seat_1.ready = true;

  // Deterministic RNG (returns 0.5, so 0.0005 chance would not trigger either)
  startMatch(sConquest, () => 0.5);
  assert.equal(sConquest.round, 1);
  const pA = sConquest.players.seat_0;
  const pB = sConquest.players.seat_1;
  const r1AllCards = [...pA.hand, ...pA.deck, ...pB.hand, ...pB.deck].map((c) => c.cardId);
  assert.ok(!r1AllCards.includes(THERE_IS_NO_GOD_CARD_ID), 'TNG does NOT spawn in Round 1 when toggle is ON');

  // Advance to Round 5 via startTechDraftPhase
  sConquest.round = 4;
  sConquest.phase = 'round_summary';
  sConquest.roundHistory.push({
    round: 4,
    winnerSeatId: 'seat_0',
    scores: { seat_0: 100, seat_1: 80 },
    nextScars: { seat_0: { front: null, back: null }, seat_1: { front: null, back: null } },
    arena: 'neutral',
    revealedPhantoms: [],
  });

  const emittedEvents: any[] = [];
  startTechDraftPhase(
    sConquest,
    () => 0, // picks seat_0
    (evt) => emittedEvents.push(evt),
    () => {}
  );

  assert.equal(sConquest.round, 5, 'Advanced to Round 5');
  const r5AllCards = [...pA.hand, ...pA.deck, ...pB.hand, ...pB.deck].map((c) => c.cardId);
  assert.ok(r5AllCards.includes(THERE_IS_NO_GOD_CARD_ID), 'TNG guaranteed to spawn in Round 5 when toggle is ON');
  assert.ok(emittedEvents.some((e) => e.title?.includes('THERE IS NO GOD (RONDE 5)')), 'Spawn event emitted');
});

test('There is No God row target destroys shield/immune/faceDown units & seize_unit_choose keeps full buff above 300', () => {
  const facs = factionStore.getFactions();
  const unityFac = facs.find((f) => f.id === 'faction_1795711636775')!;
  const kosemenFac = facs.find((f) => f.id === 'faction_kosemen')!;
  const greekFac = facs.find((f) => f.id === 'faction_greek')!;

  const state = createInitialState(
    'TNG_ROW',
    {
      maxSeats: 2,
      mode: 'conquest',
      maxRounds: 6,
      preset: 'tactical',
      mechanics: { ...PRESETS.tactical, phantom: true },
      vsBot: false,
      enableThereIsNoGod: true,
    },
    [unityFac, greekFac, kosemenFac]
  );
  addPlayer(state, 'seat_0', 's0', 'Lord A', true, false, unityFac.id);
  addPlayer(state, 'seat_1', 's1', 'Lord B', false, false, greekFac.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5, [unityFac, greekFac, kosemenFac]);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';

  // Populate enemy back row with shield, immune, and faceDown Phantom units
  state.board.seat_1.back = [
    {
      uid: 'b_shield',
      cardId: 'greek_u1',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 150,
      element: 'water',
      shield: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'b_immune',
      cardId: 'greek_u2',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 200,
      element: 'fire',
      immune: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'b_phantom',
      cardId: 'greek_u3',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: true,
      claim: 'strong',
      power: 180,
      element: 'shadow',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];

  // Play There is No God targeting seat_1 back row purely by targetUnitSeatId + targetUnitRow
  state.players.seat_0.hand.unshift({
    uid: 'tng_play_row',
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
  const tngRes = playCard(state, 'seat_0', {
    cardUid: 'tng_play_row',
    targetRow: 'front',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'back',
  });
  assert.equal(tngRes.ok, true);
  assert.equal(state.board.seat_1.back.length, 0, 'There is No God annihilates shield, immune, and faceDown units in selected row');

  // Verify seize_unit_choose preserves full permanentBonus and obeys effectValue > 300 in cosmic scale
  const seizeDef = kosemenFac.cards.find((c) => c.effect === 'seize_unit_choose')!;
  const boostedSeizeId = 'test_seize_high';
  state.factionsSnapshot[unityFac.id].cards.push({
    ...seizeDef,
    id: boostedSeizeId,
    row: 'back',
    effectValue: 500,
  });
  state.board.seat_1.front = [
    {
      uid: 'seize_tgt',
      cardId: 'greek_u4',
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 350,
      element: 'earth',
      permanentBonus: 80,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];
  state.eternalLoop = null;
  state.phase = 'playing';
  state.activeSeatId = 'seat_0';
  state.players.seat_0.passed = false;
  state.players.seat_0.actionsRemainingThisTurn = 1;
  state.players.seat_0.hand.unshift({
    uid: 'seize_high_inst',
    cardId: boostedSeizeId,
  });
  const seizeRes = playCard(state, 'seat_0', {
    cardUid: 'seize_high_inst',
    targetRow: 'back',
    targetCardUid: 'seize_tgt',
    targetUnitSeatId: 'seat_1',
  });
  assert.equal(seizeRes.ok, true, seizeRes.error);
  const stolen = state.board.seat_0.back.find((c) => c.uid === 'seize_tgt');
  assert.ok(stolen, 'Unit with 430 effective score is seized when effectValue is 500');
  assert.equal(stolen?.permanentBonus, 80, 'Seized unit preserves full permanentBonus without halving');
});

test('There is No God & The Null are strictly indestructible by all non-Null units and skills (Ash Messiah, Scorch, Execute, Banish, Void Oblivion, etc.)', () => {
  const facs = factionStore.getFactions();
  const unityFac = facs.find((f) => f.id === 'faction_1795711636775')!;
  const outerFac = facs.find((f) => f.id === 'faction_lovecraft')!;
  const ashMessiah = unityFac.cards.find((c) => c.id === 'unity_ash_messiah')!;
  assert.ok(ashMessiah, 'Ash Messiah exists');

  const state = createInitialState(
    'TNG_GUARD',
    {
      maxSeats: 2,
      mode: 'duel',
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
      enableThereIsNoGod: true,
    },
    [unityFac, outerFac]
  );
  addPlayer(state, 'seat_0', 's0', 'Lord A', true, false, unityFac.id);
  addPlayer(state, 'seat_1', 's1', 'Lord B', false, false, outerFac.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.25, [unityFac, outerFac]);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  // Seat 1 deploys There is No God on front row
  state.phase = 'playing';
  state.activeSeatId = 'seat_1';
  state.players.seat_1.hand.unshift({ uid: 'tng_p1', cardId: THERE_IS_NO_GOD_CARD_ID });
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'tng_p1', targetRow: 'front' }).ok,
    true
  );
  const tngOnBoard = () => state.board.seat_1.front.find((c) => c.cardId === THERE_IS_NO_GOD_CARD_ID);
  assert.ok(tngOnBoard(), 'TNG placed on seat_1 front row');
  const tngBonusBefore = tngOnBoard()!.permanentBonus;

  // Inject test cards for every dangerous effect
  const baseUnit = unityFac.cards.find((c) => c.type === 'unit' && c.row === 'any') ?? ashMessiah;
  state.factionsSnapshot[unityFac.id].cards.push(
    { ...baseUnit, id: 't_exec_tng', row: 'any', effect: 'execute_choose', effectValue: 1 },
    { ...baseUnit, id: 't_ban_tng', row: 'any', effect: 'banish_choose', effectValue: 999999 },
    { ...baseUnit, id: 't_dmg_tng', row: 'any', effect: 'damage_choose', effectValue: 999 },
    { ...baseUnit, id: 't_lock_tng', row: 'any', effect: 'lock_unit', effectValue: 200 },
    { ...baseUnit, id: 't_drow_tng', row: 'any', effect: 'destroy_enemy_row', effectValue: 1 }
  );

  // 1. Ash Messiah (scorch_highest) must NOT kill, discard, or damage TNG
  state.activeSeatId = 'seat_0';
  state.players.seat_0.passed = false;
  state.players.seat_0.actionsRemainingThisTurn = 1;
  state.players.seat_0.hand.unshift({ uid: 'ash_u', cardId: ashMessiah.id });
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'ash_u',
      targetRow: 'front',
      targetCardUid: 'tng_p1',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
    }).ok,
    true
  );
  assert.ok(tngOnBoard(), 'Ash Messiah cannot scorch/kill There is No God');
  assert.equal(tngOnBoard()?.permanentBonus, tngBonusBefore, 'Ash Messiah deals 0 fallback damage to TNG');

  // 2. execute_choose, banish_choose, damage_choose, lock_unit, destroy_enemy_row
  for (const [idx, cid] of ['t_exec_tng', 't_ban_tng', 't_dmg_tng', 't_lock_tng', 't_drow_tng'].entries()) {
    state.activeSeatId = 'seat_0';
    state.players.seat_0.passed = false;
    state.players.seat_0.actionsRemainingThisTurn = 1;
    state.players.seat_0.hand.unshift({ uid: `atk_${idx}`, cardId: cid });
    assert.equal(
      playCard(state, 'seat_0', {
        cardUid: `atk_${idx}`,
        targetRow: 'back',
        targetCardUid: 'tng_p1',
        targetUnitSeatId: 'seat_1',
        targetUnitRow: 'front',
      }).ok,
      true
    );
    assert.ok(tngOnBoard(), `There is No God survives ${cid}`);
    assert.equal(tngOnBoard()?.locked, false, `There is No God cannot be locked by ${cid}`);
    assert.equal(tngOnBoard()?.permanentBonus, tngBonusBefore, `There is No God takes 0 damage from ${cid}`);
  }

  // 3. Void Scorch Oblivion leader skill cannot kill or damage TNG
  state.factionsSnapshot[unityFac.id].leader = {
    ...state.factionsSnapshot[unityFac.id].leader,
    effect: 'void_scorch_oblivion',
    effectValue: 1,
  };
  state.activeSeatId = 'seat_0';
  state.players.seat_0.passed = false;
  state.players.seat_0.leaderUsedInMatch = false;
  state.players.seat_0.leaderUsedThisRound = false;
  assert.equal(useLeaderSkill(state, 'seat_0').ok, true);
  assert.ok(tngOnBoard(), 'void_scorch_oblivion cannot destroy There is No God');

  // 4. ONLY The Null (summonTheNull) may banish There is No God
  assert.ok(state.eternalLoop?.active, 'Eternal Loop activated when TNG was played');
  state.eternalLoop!.nullReady = true;
  state.activeSeatId = 'seat_0';
  state.players.seat_0.passed = false;
  const nullRes = summonTheNull(state, 'seat_0', 'front');
  assert.equal(nullRes.ok, true, nullRes.error);
  assert.equal(tngOnBoard(), undefined, 'The Null successfully banishes There is No God');
  const theNullBoard = state.board.seat_0.front.find((c) => c.cardId === THE_NULL_CARD_ID);
  assert.ok(theNullBoard, 'The Null is on the board');

  // 5. The Null itself cannot be damaged or locked
  state.activeSeatId = 'seat_1';
  state.players.seat_1.passed = false;
  state.players.seat_1.actionsRemainingThisTurn = 1;
  state.players.seat_1.hand.unshift({ uid: 'ban_null_try', cardId: 't_ban_tng' });
  playCard(state, 'seat_1', {
    cardUid: 'ban_null_try',
    targetRow: 'front',
    targetCardUid: theNullBoard!.uid,
    targetUnitSeatId: 'seat_0',
  });
  assert.ok(
    state.board.seat_0.front.some((c) => c.uid === theNullBoard!.uid),
    'The Null survives banish attempt'
  );
});

test('War Shop Break purchases persist into Council Vote, Boss threatPerCycle scales once, and Seize Shield pops cleanly', () => {
  // 1. Break War Shop persistence & Cosmic Boss threatPerCycle single scaling
  const cq = createInitialState(
    'BREAK_PERSIST',
    {
      maxSeats: 2,
      mode: 'conquest',
      maxRounds: 4,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      vsBot: false,
    },
    STARTER_FACTIONS
  );
  addPlayer(cq, 'seat_0', 's0', 'Lord 1', true, false, STARTER_FACTIONS[0].id);
  addPlayer(cq, 'seat_1', 's1', 'Lord 2', false, false, STARTER_FACTIONS[1].id);
  toggleReady(cq, 'seat_0');
  toggleReady(cq, 'seat_1');
  startMatch(cq, () => 0.1, STARTER_FACTIONS);
  mulliganConfirm(cq, 'seat_0');
  mulliganConfirm(cq, 'seat_1');

  const voteTerr = cq.conquest!.territories.find((t) => !t.ownerSeatId)!;
  conquestCastVote(cq, 'seat_0', voteTerr.id, () => 0.1);
  conquestCastVote(cq, 'seat_1', voteTerr.id, () => 0.1);
  assert.equal(cq.phase, 'playing');

  // Finish Round 1 -> round_summary (Break)
  for (let i = 0; i < 6 && cq.phase === 'playing'; i++) {
    passTurn(cq, cq.activeSeatId!);
  }
  assert.equal(cq.phase, 'round_summary');

  // Buy war_banner & iron_fortress DURING Break
  cq.conquest!.gold!.seat_0 = 20;
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'war_banner').ok, true);
  assert.equal(conquestBuyShopItem(cq, 'seat_0', 'iron_fortress').ok, true);
  assert.ok((cq.conquest!.shopRoundBonus?.seat_0 ?? 0) > 0);
  assert.equal(cq.conquest!.shopPendingFortress?.seat_0, 1);

  // Advance Break -> tech_draft -> council_vote: Break purchases MUST survive!
  continueNextRound(cq, () => 0.1);
  assert.equal(cq.phase, 'tech_draft');
  for (const sid of cq.turnOrder) {
    const offer = cq.conquest!.techOffers[sid]?.[0];
    if (offer) conquestPickTech(cq, sid, offer.id, () => 0.1);
  }
  assert.equal(cq.phase, 'council_vote');
  assert.ok((cq.conquest!.shopRoundBonus?.seat_0 ?? 0) > 0, 'Break war_banner persists through council_vote');
  assert.equal(cq.conquest!.shopPendingFortress?.seat_0, 1, 'Break iron_fortress persists through council_vote');

  // Vote to enter playing phase, then verify Boss threatPerCycle is NOT double-multiplied
  const voteTerr2 = cq.conquest!.territories.find((t) => !t.ownerSeatId) ?? voteTerr;
  conquestCastVote(cq, 'seat_0', voteTerr2.id, () => 0.1);
  conquestCastVote(cq, 'seat_1', voteTerr2.id, () => 0.1);
  assert.equal(cq.phase, 'playing');
  cq.factionsSnapshot = Object.fromEntries(
    factionStore.getFactions().map((f) => [f.id, f])
  );
  cq.conquest!.goblinRaid = {
    active: true,
    bossHp: 1000,
    maxHp: 1000,
    threatScore: 100,
    raidDamage: 25,
    damageBySeat: {},
    lastVictimSeatId: null,
    defeated: false,
    spoilsWinnerSeatId: null,
    bossName: 'Test Cosmic Boss',
    threatPerCycle: 50,
    attackAbility: 'damage_strongest',
  };
  cq.conquest!.turnCycleCount = 1; // 2 seats -> next playCard triggers full cycle
  const actSeat = cq.activeSeatId!;
  const safeCardDef =
    Object.values(cq.factionsSnapshot)
      .find((f) => f.id === cq.players[actSeat].factionId)!
      .cards.find((c) => c.type === 'unit' && c.effect === 'none') ??
    Object.values(cq.factionsSnapshot)[0].cards.find((c) => c.type === 'unit' && c.effect !== 'spy_draw')!;
  cq.players[actSeat].hand.unshift({ uid: 'gob_cycle_u', cardId: safeCardDef.id });
  assert.equal(
    playCard(cq, actSeat, {
      cardUid: 'gob_cycle_u',
      targetRow: safeCardDef.row === 'back' ? 'back' : 'front',
    }).ok,
    true
  );
  assert.equal(cq.conquest!.goblinRaid!.threatScore, 150, 'threatPerCycle adds +50 once without 25x double-multiply');

  // 2. Seize Shield pops without dealing fallback damage on the same hit
  const facs = factionStore.getFactions();
  const kosemenFac = facs.find((f) => f.id === 'faction_kosemen')!;
  const greekFac = facs.find((f) => f.id === 'faction_greek')!;
  const seizeDef = kosemenFac.cards.find((c) => c.effect === 'seize_unit_choose')!;
  const duelState = setupPlayingMatch();
  duelState.factionsSnapshot[kosemenFac.id] = kosemenFac;
  duelState.factionsSnapshot[greekFac.id] = greekFac;
  duelState.board.seat_1.front = [
    {
      uid: 'shielded_target',
      cardId: greekFac.cards.find((c) => c.type === 'unit')!.id,
      factionId: greekFac.id,
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 100,
      element: 'earth',
      shield: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];
  duelState.activeSeatId = 'seat_0';
  duelState.players.seat_0.passed = false;
  duelState.players.seat_0.hand.unshift({ uid: 'seize_card_1', cardId: seizeDef.id });
  assert.equal(
    playCard(duelState, 'seat_0', {
      cardUid: 'seize_card_1',
      targetRow: seizeDef.row === 'back' ? 'back' : 'front',
      targetCardUid: 'shielded_target',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  const afterUnit = duelState.board.seat_1.front.find((c) => c.uid === 'shielded_target');
  assert.ok(afterUnit, 'Shielded target remains on seat_1');
  assert.equal(afterUnit?.shield, false, 'Shield popped by Seize');
  assert.equal(afterUnit?.permanentBonus, 0, 'Shield absorbs Seize without dealing fallback damage');
});

test('Eternal Loop Mirror Match & Phantom/Refill Seal Anti-Softlock guarantees The Null unlock', () => {
  const facs = factionStore.getFactions();
  // Mirror match where both players use the same faction that only has 1 Apex/Mythic card
  const baseFac = facs.find((f) => f.id === 'faction_kosemen')!;
  const oneMythicFac = {
    ...baseFac,
    id: 'faction_mirror_single_mythic',
    cards: baseFac.cards.map((c, idx) => ({
      ...c,
      id: `ms_${idx}_${c.id}`,
      type: idx <= 1 ? ('unit' as const) : c.type,
      effect: idx <= 1 ? ('none' as const) : c.effect,
      row: idx <= 1 ? ('any' as const) : c.row,
      rarity: idx === 0 ? ('mythic' as const) : ('rare' as const),
      power: idx === 0 ? 500 : Math.min(200, Math.max(50, c.power)),
    })),
  };

  const state = createInitialState(
    'MIRROR_LOOP',
    {
      maxSeats: 2,
      mode: 'conquest',
      maxRounds: 4,
      preset: 'classic',
      mechanics: { ...PRESETS.classic, phantom: true },
      vsBot: false,
      enableThereIsNoGod: true,
    },
    [...facs, oneMythicFac]
  );
  addPlayer(state, 'seat_0', 's0', 'Mirror A', true, false, oneMythicFac.id);
  addPlayer(state, 'seat_1', 's1', 'Mirror B', false, false, oneMythicFac.id);
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.1, [...facs, oneMythicFac]);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  const neutralTerr = state.conquest!.territories.find((t) => !t.ownerSeatId)!;
  conquestCastVote(state, 'seat_0', neutralTerr.id, () => 0.1);
  conquestCastVote(state, 'seat_1', neutralTerr.id, () => 0.1);
  assert.equal(state.phase, 'playing');

  // Seat 0 triggers Eternal Loop via There is No God
  state.activeSeatId = 'seat_0';
  state.players.seat_0.hand = [{ uid: 'mirror_tng', cardId: THERE_IS_NO_GOD_CARD_ID }];
  assert.equal(playCard(state, 'seat_0', { cardUid: 'mirror_tng', targetRow: 'front' }).ok, true);
  assert.equal(state.eternalLoop?.active, true);
  assert.equal(state.eternalLoop?.requiredApexCount, 1, 'Required seals clamped to achievable unique count (1) in mirror match');

  // Empty seat_1 hand + deck + discard -> turn refill must include the missing Apex card!
  state.players.seat_1.hand = [{ uid: 'm_filler', cardId: oneMythicFac.cards[1].id }];
  state.players.seat_1.deck = [];
  state.players.seat_1.discardPile = [];
  state.activeSeatId = 'seat_1';
  // Play the single card in hand so refillHandInEternalLoop fires cleanly
  assert.equal(
    playCard(state, 'seat_1', {
      cardUid: 'm_filler',
      targetRow: oneMythicFac.cards[1].row === 'back' ? 'back' : 'front',
    }).ok,
    true
  );
  assert.ok(
    state.players.seat_1.hand.some((c) => c.cardId === oneMythicFac.cards[0].id),
    'Refill in Eternal Loop guarantees uncollected Apex seal card'
  );

  // Place Phantom with Mythic card, then challenge -> revealing scans seals & unlocks The Null
  state.activeSeatId = 'seat_1';
  const mythicInst = state.players.seat_1.hand.find((c) => c.cardId === oneMythicFac.cards[0].id)!;
  assert.equal(
    playCard(state, 'seat_1', {
      cardUid: mythicInst.uid,
      targetRow: oneMythicFac.cards[0].row === 'back' ? 'back' : 'front',
      faceDown: true,
      claim: 'strong',
    }).ok,
    true
  );
  state.activeSeatId = 'seat_0';
  assert.equal(
    challengePhantom(state, 'seat_0', {
      targetSeatId: 'seat_1',
      cardUid: mythicInst.uid,
    }).ok,
    true
  );
  assert.equal(state.eternalLoop?.nullReady, true, 'Revealing honest Mythic Phantom unlocks The Null');
});

test('In-game 30s Ban Draft protects There is No God & The Null and bans selected cards before Mulligan', () => {
  const factions = factionStore.getFactions();
  const state = createInitialState(
    'BANDR1',
    {
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      maxSeats: 2,
      enableThereIsNoGod: true,
    },
    factions
  );
  const lovecraft = factions.find((f) => f.id === 'faction_lovecraft')!;
  const kosemen = factions.find((f) => f.id === 'faction_kosemen')!;
  addPlayer(state, 'seat_0', 's0', 'Host', true, false, lovecraft.id);
  addPlayer(state, 'seat_1', 's1', 'Guest', false, false, kosemen.id);
  setFaction(state, 'seat_0', lovecraft);
  setFaction(state, 'seat_1', kosemen);

  // Even setConfig rejects There is No God / The Null in bannedCardIds
  setConfig(state, 'seat_0', {
    bannedCardIds: [THERE_IS_NO_GOD_CARD_ID, THE_NULL_CARD_ID],
  });
  assert.equal((state.config.bannedCardIds ?? []).length, 0);

  startBanDraft(state, factions);
  assert.equal(state.phase, 'ban_draft');
  assert.ok(state.banDraft);
  assert.ok(state.phaseDeadline && state.phaseDeadline > Date.now());

  // Cannot ban There is No God or The Null
  assert.equal(submitPlayerBan(state, 'seat_0', THERE_IS_NO_GOD_CARD_ID, true).ok, false);
  assert.equal(submitPlayerBan(state, 'seat_0', THE_NULL_CARD_ID, true).ok, false);

  // Ban an opponent's non-ritual card (e.g. first non-ritual unit in Kosemen)
  const targetBanCard = kosemen.cards.find((c) => !c.ritualOnly && c.id !== THERE_IS_NO_GOD_CARD_ID)!;
  const hostRes = submitPlayerBan(state, 'seat_0', targetBanCard.id, true);
  assert.equal(hostRes.ok, true);
  assert.equal(hostRes.allConfirmed, false);

  const guestRes = submitPlayerBan(state, 'seat_1', null, true);
  assert.equal(guestRes.ok, true);
  assert.equal(guestRes.allConfirmed, true);

  assert.equal(finalizeBanDraft(state, Math.random, factions), true);
  assert.equal(state.phase, 'mulligan');
  assert.equal(state.banDraft, null);
  assert.ok(state.config.bannedCardIds?.includes(targetBanCard.id));

  const guestAllCardIds = [
    ...state.players.seat_1.hand.map((c) => c.cardId),
    ...state.players.seat_1.deck.map((c) => c.cardId),
  ];
  assert.equal(guestAllCardIds.includes(targetBanCard.id), false);
});

test('2P Duel grants +1 extra Mulligan swap to first player while Conquest stays symmetric', () => {
  const duel = createInitialState(
    'COIN',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    STARTER_FACTIONS
  );
  addPlayer(duel, 'seat_0', 's0', 'Player1', true, false, 'faction_lovecraft');
  addPlayer(duel, 'seat_1', 's1', 'Player2', false, false, 'faction_kosemen');
  toggleReady(duel, 'seat_0');
  toggleReady(duel, 'seat_1');
  // rng 0.9 picks seat_1 as first player
  startMatch(duel, () => 0.9);
  assert.equal(duel.firstTurnSeatId, 'seat_1');
  assert.equal(duel.players.seat_1.mulliganSwapsLeft, 3);
  assert.equal(duel.players.seat_0.mulliganSwapsLeft, 2);

  // Conquest 3P+ remains unchanged (no extra swap)
  const conquest = createInitialState(
    'CONQ3',
    {
      mode: 'conquest',
      maxSeats: 3,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    STARTER_FACTIONS
  );
  addPlayer(conquest, 'seat_0', 's0', 'Lord1', true, false, 'faction_lovecraft');
  addPlayer(conquest, 'seat_1', 's1', 'Lord2', false, false, 'faction_kosemen');
  addPlayer(conquest, 'seat_2', 's2', 'Lord3', false, false, 'faction_unity');
  toggleReady(conquest, 'seat_0');
  toggleReady(conquest, 'seat_1');
  toggleReady(conquest, 'seat_2');
  startMatch(conquest, () => 0);
  assert.equal(conquest.firstTurnSeatId, 'seat_0');
  assert.equal(conquest.players.seat_0.mulliganSwapsLeft, 2);
  assert.equal(conquest.players.seat_1.mulliganSwapsLeft, 2);
  assert.equal(conquest.players.seat_2.mulliganSwapsLeft, 2);
});

test('mulliganSwap Anti-Brick skips blacklisted cardIds on subsequent swaps', () => {
  const state = createInitialState(
    'ANTIBRICK',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    STARTER_FACTIONS
  );
  addPlayer(state, 'seat_0', 's0', 'Alice', true, false, 'faction_lovecraft');
  addPlayer(state, 'seat_1', 's1', 'Bob', false, false, 'faction_kosemen');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0);

  const p0 = state.players.seat_0;
  const swappedCardId = p0.hand[0].cardId;
  // Force top two deck cards to be a duplicate of swappedCardId, followed by a distinct cardId
  p0.deck = [
    { uid: 'dup_top', cardId: swappedCardId },
    { uid: 'distinct_next', cardId: 'lov_shoggoth' === swappedCardId ? 'lov_cthulhu' : 'lov_shoggoth' },
    ...p0.deck.filter((c) => c.uid !== 'dup_top' && c.uid !== 'distinct_next'),
  ];

  const expectedCardId = p0.deck[1].cardId;
  assert.equal(mulliganSwap(state, 'seat_0', p0.hand[0].uid, () => 0.99), true);
  assert.equal(p0.hand[0].cardId, expectedCardId);
  assert.ok(p0.mulliganBlacklistedCardIds?.includes(swappedCardId));
});

test('Orchestrator faction guarantees starting unit, grants +50 Resonansi on Power cards, and resolves Execute & Seize Powers', () => {
  const factions = factionStore.getFactions();
  const orchFaction = factions.find((f) => f.id === 'faction_orchestrator');
  assert.ok(orchFaction);
  assert.equal(orchFaction.cards.length, 21);

  const state = createInitialState(
    'ORCH1',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'Orchestrator', true, false, 'faction_orchestrator');
  addPlayer(state, 'seat_1', 's1', 'Bot', false, false, 'faction_kosemen');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0);

  const p0 = state.players.seat_0;
  assert.equal(
    p0.hand.some((c) => c.cardId === 'orch_luna' || c.cardId === 'orch_astra'),
    true
  );

  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');
  assert.equal(state.phase, 'playing');

  // Force hand to contain Luna, Power: Buff, Power: Seize, Power: Execute
  p0.hand = [
    { uid: 'u_luna', cardId: 'orch_luna' },
    { uid: 'u_buff', cardId: 'orch_pwr_buff_1' },
    { uid: 'u_seize', cardId: 'orch_pwr_seize' },
  ];
  state.players.seat_1.hand = [{ uid: 'e_1', cardId: 'kos_ptero' }];
  state.activeSeatId = 'seat_0';

  // 1. Deploy Luna (front) -> resilient unit
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'u_luna', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  const lunaOnBoard = state.board.seat_0.front[0];
  assert.equal(lunaOnBoard.resilient, true);
  const lunaBonusBefore = lunaOnBoard.permanentBonus;

  // Opponent deploys a 180-power unit (<= 280 threshold for Seize)
  state.activeSeatId = 'seat_1';
  state.board.seat_1.front.push({
    uid: 'enemy_target',
    cardId: 'kos_ptero',
    factionId: 'faction_kosemen',
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 180,
    element: 'wind',
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });

  // 2. Orchestrator plays Power: Berkah -> +260 buff + 140 Resonansi Kontrak = +400 on Luna!
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'u_buff', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  assert.equal(lunaOnBoard.permanentBonus - lunaBonusBefore, 400);

  // 3. Orchestrator plays Power: Kontrak Paksa (Seize) -> steals enemy unit & triggers +140 Resonansi
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'u_seize',
      targetSeatId: 'seat_1',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
      targetCardUid: 'enemy_target',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 0);
  assert.equal(state.board.seat_0.front.length, 2);

  // 4. Power: Scorch Rondon burns ALL tied highest-power units in targeted enemy row via direct targetSeatId/targetRow
  state.players.seat_0.hand.push({ uid: 'u_scorch', cardId: 'orch_pwr_scorch_1' });
  state.board.seat_1.back = [
    {
      uid: 'tie_a',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 350,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'tie_b',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 350,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'lower_c',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 150,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'u_scorch',
      targetSeatId: 'seat_1',
      targetRow: 'back',
    }).ok,
    true
  );
  assert.deepEqual(
    state.board.seat_1.back.map((c) => c.uid),
    ['lower_c']
  );
});

test('Orchestrator Power: Cleaner executes enemy row units < 700, spares >= 700, enforces max 2 uses/match, and drops rarely', () => {
  const factions = factionStore.getFactions();
  const orchFaction = factions.find((f) => f.id === 'faction_orchestrator');
  assert.ok(orchFaction);
  const cleanerCard = orchFaction.cards.find((c) => c.id === 'orch_pwr_cleaner');
  assert.ok(cleanerCard);
  assert.equal(cleanerCard.effect, 'cleaner_row_execute');
  assert.equal(cleanerCard.effectValue, 700);
  assert.equal(cleanerCard.maxUsesPerMatch, 2);
  assert.ok((cleanerCard.rareDropChance ?? 1) < 0.5);

  // Rarity check: high rng (0.9) omits Cleaner, low rng (0.05) includes Cleaner in 20-card deck
  const stateCommon = createInitialState(
    'CLN_RARE_NO',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(stateCommon, 'seat_0', 's0', 'Orchestrator', true, false, 'faction_orchestrator');
  addPlayer(stateCommon, 'seat_1', 's1', 'Bot', false, false, 'faction_kosemen');
  toggleReady(stateCommon, 'seat_0');
  toggleReady(stateCommon, 'seat_1');
  startMatch(stateCommon, () => 0.9);
  const allCommonCards = [...stateCommon.players.seat_0.hand, ...stateCommon.players.seat_0.deck];
  assert.equal(allCommonCards.some((c) => c.cardId === 'orch_pwr_cleaner'), false);

  const stateRare = createInitialState(
    'CLN_RARE_YES',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(stateRare, 'seat_0', 's0', 'Orchestrator', true, false, 'faction_orchestrator');
  addPlayer(stateRare, 'seat_1', 's1', 'Bot', false, false, 'faction_kosemen');
  toggleReady(stateRare, 'seat_0');
  toggleReady(stateRare, 'seat_1');
  startMatch(stateRare, () => 0.05);
  const allRareCards = [...stateRare.players.seat_0.hand, ...stateRare.players.seat_0.deck];
  assert.equal(allRareCards.some((c) => c.cardId === 'orch_pwr_cleaner'), true);

  mulliganConfirm(stateRare, 'seat_0');
  mulliganConfirm(stateRare, 'seat_1');

  // Give Orchestrator 3 copies of Cleaner in hand to test maxUsesPerMatch: 2 anti-spam
  stateRare.players.seat_0.hand = [
    { uid: 'cln_1', cardId: 'orch_pwr_cleaner' },
    { uid: 'cln_2', cardId: 'orch_pwr_cleaner' },
    { uid: 'cln_3', cardId: 'orch_pwr_cleaner' },
  ];
  stateRare.board.seat_1.front = [
    {
      uid: 'low_1',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 450,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'low_shield',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 300,
      element: 'wind',
      shield: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'high_750',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 750,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];

  // 1st Cleaner: executes low_1 (<700), pops low_shield's shield, spares high_750 (>=700)
  stateRare.activeSeatId = 'seat_0';
  const r1 = playCard(stateRare, 'seat_0', {
    cardUid: 'cln_1',
    targetSeatId: 'seat_1',
    targetRow: 'front',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'front',
  });
  assert.equal(r1.ok, true);
  assert.deepEqual(
    stateRare.board.seat_1.front.map((c) => c.uid),
    ['low_shield', 'high_750']
  );
  assert.equal(stateRare.board.seat_1.front[0].shield, false);

  // 2nd Cleaner: now executes low_shield (<700, no shield left), still spares high_750
  stateRare.activeSeatId = 'seat_0';
  const r2 = playCard(stateRare, 'seat_0', {
    cardUid: 'cln_2',
    targetSeatId: 'seat_1',
    targetRow: 'front',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'front',
  });
  assert.equal(r2.ok, true);
  assert.deepEqual(
    stateRare.board.seat_1.front.map((c) => c.uid),
    ['high_750']
  );

  // 3rd Cleaner: rejected by maxUsesPerMatch: 2!
  stateRare.activeSeatId = 'seat_0';
  const r3 = playCard(stateRare, 'seat_0', {
    cardUid: 'cln_3',
    targetSeatId: 'seat_1',
    targetRow: 'front',
    targetUnitSeatId: 'seat_1',
    targetUnitRow: 'front',
  });
  assert.equal(r3.ok, false);
  assert.match(r3.error ?? '', /maksimal 2x/i);
});

test('Rondina faction (Dark Steampunk) seeds 20 cards and resolves Chronobreak, Clockwork Overdrive, and Alchemical Transmute', () => {
  const factions = factionStore.getFactions();
  const rondina = factions.find((f) => f.id === 'faction_rondina');
  assert.ok(rondina);
  assert.equal(rondina.authorName, 'Rondina');
  assert.equal(rondina.cards.length, 20);
  assert.equal(rondina.leader.name, 'Lord Archibald Vance');

  const state = createInitialState(
    'RONDINA1',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'Vance', true, false, 'faction_rondina');
  addPlayer(state, 'seat_1', 's1', 'Foe', false, false, 'faction_kosemen');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  state.players.seat_0.hand = [
    { uid: 'r_ally_old', cardId: 'ron_samuel' },
    { uid: 'r_ally_mid', cardId: 'ron_barnaby' },
    { uid: 'r_gideon', cardId: 'ron_gideon' }, // chronoImmune: true
    { uid: 'r_dimitri', cardId: 'ron_dimitri' }, // chronobreak + chronoImmune: true
    { uid: 'r_evelyn', cardId: 'ron_evelyn' },
    { uid: 'r_helena_u', cardId: 'ron_helena' },
  ];
  state.players.seat_1.hand = [
    { uid: 'e_turn1', cardId: 'kos_ptero' },
    { uid: 'e_turn2', cardId: 'kos_ptero' },
    { uid: 'e_turn3', cardId: 'kos_astero' }, // Asteromorph: lore-apex chronoImmune!
  ];

  // Turn 1 (BEFORE the 5-turn rewind window): enemy plays e_turn1 and gets buffed + Shield + TP + Armor
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'e_turn1', targetSeatId: 'seat_1', targetRow: 'back' }).ok,
    true
  );
  state.board.seat_1.back[0].permanentBonus = 200;
  state.board.seat_1.back[0].tempPower = 150;
  state.board.seat_1.back[0].armor = 100;
  state.board.seat_1.back[0].shield = true;

  // Turns 2..6 (5 turns INSIDE the Chronobreak window):
  // Turn 2: Rondina ally plays r_ally_old (Rondina -> IMMUNE to Chronobreak!)
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'r_ally_old', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  // Turn 3: enemy plays e_turn2 (non-Rondina -> WILL be erased!)
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'e_turn2', targetSeatId: 'seat_1', targetRow: 'back' }).ok,
    true
  );
  // Turn 4: Rondina ally plays r_gideon (Rondina -> IMMUNE!)
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'r_gideon', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  // Turn 5: enemy plays e_turn3 (non-Rondina Mythic Asteromorph -> ALSO erased because ONLY Rondina is immune!)
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'e_turn3', targetSeatId: 'seat_1', targetRow: 'back' }).ok,
    true
  );
  // Turn 6: Rondina ally plays r_ally_mid (Rondina -> IMMUNE!)
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'r_ally_mid', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  assert.equal(state.board.seat_1.back.length, 3);
  assert.equal(state.board.seat_0.front.length, 3);

  // 1. Turn 7: Dimitri triggers CHRONOBREAK (Rondina-only immunity + 5-turn rewind + full time reset)!
  // - e_turn2 & e_turn3 (non-Rondina within 5 turns) are ERASED!
  // - e_turn1 (non-Rondina from before 5 turns) is RESET to base state (0 buff, 0 TP, 0 Armor, no Shield)!
  // - ALL Rondina units (r_ally_old, r_gideon, r_ally_mid, r_dimitri) SURVIVE untouched!
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'r_dimitri', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  assert.deepEqual(
    state.board.seat_1.back.map((c) => c.uid),
    ['e_turn1']
  );
  assert.equal(state.board.seat_1.back[0].permanentBonus, 0);
  assert.equal(state.board.seat_1.back[0].tempPower, 0);
  assert.equal(state.board.seat_1.back[0].armor, 0);
  assert.equal(state.board.seat_1.back[0].shield, false);
  assert.deepEqual(
    state.board.seat_0.front.map((c) => c.uid).sort(),
    ['r_ally_mid', 'r_ally_old', 'r_dimitri', 'r_gideon']
  );
  // Verify Echo Power (+50 * 3 affected non-Rondina = +150) + FREE Extra Action!
  const dimitriDef = rondina.cards.find((c) => c.id === 'ron_dimitri')!;
  const dimitriOnBoard = state.board.seat_0.front.find((c) => c.uid === 'r_dimitri')!;
  assert.ok(
    dimitriOnBoard.bonusHistory.some(
      (b) => b.label.includes('Echo Chronobreak') && b.delta === 150
    )
  );
  assert.ok((dimitriOnBoard.armor ?? 0) >= (dimitriDef.armor ?? 0) + 150);
  assert.equal(state.activeSeatId, 'seat_0'); // Free extra action: still seat_0's turn!

  // Verify Dimitri's Order: Temporal Stasis (locks enemy row & strips TP!)
  dimitriOnBoard.orderReady = true;
  state.board.seat_1.back[0].tempPower = 150;
  const stasisRes = activateUnitOrder(state, 'seat_0', {
    cardUid: 'r_dimitri',
    targetUnitSeatId: 'seat_1',
  });
  assert.equal(stasisRes.ok, true);
  assert.equal(state.board.seat_1.back[0].locked, true);
  assert.equal(state.board.seat_1.back[0].tempPower, 0);

  // 2. Doctor Evelyn Ashworth triggers Alchemical Transmute -> immediately playable using Dimitri's free extra action!
  const evelynDef = rondina.cards.find((c) => c.id === 'ron_evelyn')!;
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'r_evelyn', targetSeatId: 'seat_0', targetRow: 'back' }).ok,
    true
  );
  const evelynOnBoard = state.board.seat_0.back[0];
  assert.equal(evelynOnBoard.tempPower, evelynDef.effectValue);
  assert.equal(evelynOnBoard.armor, Math.round(evelynDef.effectValue / 2));

  // 3. Sister Helena Finch (unit cleaner_row_execute < 700) wipes enemy FRONT row even when played on own BACK row without explicit targetUnitRow!
  state.board.seat_1.front.push(state.board.seat_1.back.pop()!);
  assert.equal(state.board.seat_1.front.length, 1);
  assert.equal(state.board.seat_1.back.length, 0);
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'r_helena_u',
      targetSeatId: 'seat_0',
      targetRow: 'back',
      targetUnitSeatId: 'seat_1',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 0);
  const helenaDef = rondina.cards.find((c) => c.id === 'ron_helena')!;
  const helenaOnBoard = state.board.seat_0.back.find((c) => c.uid === 'r_helena_u')!;
  assert.equal(helenaOnBoard.chronoImmune, true);
  assert.equal(helenaOnBoard.power, helenaDef.power);
});

test('Legion of Knights skills (lock_row_all, swap_ally_row, push_enemy_row, last_stand_scorch) and Mordred piercing_row_scorch', () => {
  const factions = factionStore.getFactions();
  const legion = factions.find((f) => f.id === 'faction_legion_knights');
  assert.ok(legion);
  assert.equal(legion.authorName, 'Legion of Knights');
  assert.equal(legion.cards.length, 20);
  assert.equal(legion.leader.name, 'High Marshal Baldwin Greystone');

  // Verify Mordred in Geoffrey of Monmouth is buffed to piercing_row_scorch
  const geoffrey = factions.find((f) => f.id === 'faction_1795805362447');
  const mordred = geoffrey?.cards.find((c) => c.id === 'card_1795807093510');
  if (mordred) {
    assert.equal(mordred.effect, 'piercing_row_scorch');
  }

  const state = createInitialState(
    'LEGION1',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'Baldwin', true, false, 'faction_legion_knights');
  addPlayer(state, 'seat_1', 's1', 'Geoffrey', false, false, geoffrey ? geoffrey.id : 'faction_kosemen');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  state.players.seat_0.hand = [
    { uid: 'l_templar', cardId: 'lok_templar' },
    { uid: 'l_magnus', cardId: 'lok_magnus' },
    { uid: 'l_chariot', cardId: 'lok_chariot' },
    { uid: 'l_aldric', cardId: 'lok_aldric' },
  ];
  state.board.seat_1.front = [
    {
      uid: 'foe_1',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 500,
      element: 'wind',
      taunt: true,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 'foe_2',
      cardId: 'kos_ptero',
      factionId: 'faction_kosemen',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 450,
      element: 'wind',
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];

  // 1. Cathedral Templar: lock_row_all locks entire enemy front row
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'l_templar',
      targetSeatId: 'seat_0',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.every((c) => c.locked === true), true);

  // 2. Sir Magnus: push_enemy_row pushes all enemy front units to back row
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'l_magnus',
      targetSeatId: 'seat_0',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 0);
  assert.equal(state.board.seat_1.back.length, 2);

  // 3. Royal War-Chariot Lancer: swap_ally_row moves ally from back row into front row
  state.board.seat_0.back.push({
    uid: 'ally_back',
    cardId: 'lok_banneret',
    factionId: 'faction_legion_knights',
    ownerSeatId: 'seat_0',
    faceDown: false,
    claim: null,
    power: 175,
    element: 'storm',
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  });
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'l_chariot',
      targetSeatId: 'seat_0',
      targetRow: 'front',
    }).ok,
    true
  );
  assert.equal(state.board.seat_0.back.length, 0);
  assert.ok(state.board.seat_0.front.some((c) => c.uid === 'ally_back'));

  // 4. Sir Aldric Ironcrown: Order last_stand_scorch at 1 power (350*4 + absorbedHitsValue) wipes enemy row & dies!
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'l_aldric',
      targetSeatId: 'seat_0',
      targetRow: 'front',
    }).ok,
    true
  );
  const aldric = state.board.seat_0.front.find((c) => c.uid === 'l_aldric')!;
  aldric.orderReady = true;
  aldric.permanentBonus = -(aldric.power - 1); // Drop Aldric to 1 effective power!
  aldric.absorbedHitsValue = 400; // Simulates absorbed TP/Shield hits -> threshold = maxBase*4 + 400
  state.board.seat_1.back[0].power = 1200;
  state.board.seat_1.back[0].shield = true;
  state.activeSeatId = 'seat_0';
  const orderRes = activateUnitOrder(state, 'seat_0', {
    cardUid: 'l_aldric',
    targetUnitSeatId: 'seat_1',
  });
  assert.equal(orderRes.ok, true);
  assert.equal(state.board.seat_1.back.length, 0);
  assert.equal(
    state.board.seat_0.front.some((c) => c.uid === 'l_aldric'),
    false
  );

  // 5. Buffed Mordred (piercing_row_scorch): wipes high-power Shielded front row!
  if (mordred) {
    state.players.seat_1.hand = [{ uid: 'm_1', cardId: mordred.id }];
    state.board.seat_0.front.forEach((c) => {
      c.shield = true;
      c.permanentBonus = 2000;
    });
    state.activeSeatId = 'seat_1';
    const mRes = playCard(state, 'seat_1', {
      cardUid: 'm_1',
      targetSeatId: 'seat_1',
      targetRow: 'front',
      targetUnitSeatId: 'seat_0',
      targetUnitRow: 'front',
    });
    assert.equal(mRes.ok, true);
    assert.equal(state.board.seat_0.front.length, 0);
  }
});

test('Multi-Skill Deploy (extraSkills) executes all skills and Bot AI plays Rondina/Legion smartly', () => {
  const factions = factionStore.getFactions().map((f) => structuredClone(f));
  const legion = factions.find((f) => f.id === 'faction_legion_knights')!;
  const footman = legion.cards.find((c) => c.id === 'lok_footman')!;
  // Give footman 2 extraSkills on top of primary buff_row_all
  footman.extraSkills = [
    { effect: 'shield_row_all', effectValue: 50 },
    { effect: 'grant_tp_row', effectValue: 80 },
  ];

  const state = createInitialState(
    'MULTISK1',
    {
      maxSeats: 2,
      vsBot: true,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
      botDifficulty: 'tactical',
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'BotRondina', true, true, 'faction_rondina');
  addPlayer(state, 'seat_1', 's1', 'KnightPlayer', false, false, 'faction_legion_knights');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  // 1. Bot AI (Rondina): when opponent board is empty on Turn 1, Bot holds Dimitri (chronobreak) and plays Samuel instead!
  state.players.seat_0.hand = [
    { uid: 'b_dimitri', cardId: 'ron_dimitri' },
    { uid: 'b_samuel', cardId: 'ron_samuel' },
  ];
  state.activeSeatId = 'seat_0';
  runBotTurnStep(state, 'seat_0');
  assert.ok(
    state.board.seat_0.front.some((c) => c.uid === 'b_samuel'),
    'Bot should play regular unit instead of wasting Chronobreak on empty enemy board'
  );
  assert.ok(
    state.players.seat_0.hand.some((c) => c.uid === 'b_dimitri'),
    'Bot should keep Dimitri in hand for later'
  );

  // 2. Multi-Skill Deploy: playing lok_footman triggers primary buff_row_all + shield_row_all (50) + grant_tp_row (80)!
  state.players.seat_1.hand = [
    { uid: 'k_gate', cardId: 'lok_gatekeeper' },
    { uid: 'k_multi', cardId: 'lok_footman' },
  ];
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'k_gate', targetSeatId: 'seat_1', targetRow: 'front' }).ok,
    true
  );
  const gateBeforeBonus = state.board.seat_1.front[0].permanentBonus;
  const gateBeforeArmor = state.board.seat_1.front[0].armor ?? 0;
  const gateBeforeTp = state.board.seat_1.front[0].tempPower ?? 0;

  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'k_multi', targetSeatId: 'seat_1', targetRow: 'front' }).ok,
    true
  );
  const gateAfter = state.board.seat_1.front.find((c) => c.uid === 'k_gate')!;
  assert.ok(gateAfter.permanentBonus >= gateBeforeBonus + footman.effectValue);
  assert.equal(gateAfter.shield, true);
  assert.ok((gateAfter.armor ?? 0) >= gateBeforeArmor + 50);
  assert.ok((gateAfter.tempPower ?? 0) >= gateBeforeTp + 80);

  // 3. Sister Helena Finch: Immortal (immune to Mordred piercing_row_scorch & carries over across rounds), Adaptive (+Power), and Repeat Order!
  const geoffrey = factions.find((f) => f.id === 'faction_1795805362447');
  const mordredDef = geoffrey?.cards.find(
    (c) => c.id === 'card_1795807093510' || c.name.trim().toLowerCase() === 'mordred'
  );
  const helenaState = createInitialState(
    'HELENA99',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(helenaState, 'seat_0', 's0', 'RondinaP', true, false, 'faction_rondina');
  addPlayer(
    helenaState,
    'seat_1',
    's1',
    'ArthurP',
    false,
    false,
    geoffrey?.id ?? 'faction_legion_knights'
  );
  toggleReady(helenaState, 'seat_0');
  toggleReady(helenaState, 'seat_1');
  startMatch(helenaState, () => 0.5);
  mulliganConfirm(helenaState, 'seat_0');
  mulliganConfirm(helenaState, 'seat_1');

  helenaState.players.seat_0.hand = [
    { uid: 'h_helena', cardId: 'ron_helena' },
    { uid: 'h_sam', cardId: 'ron_samuel' },
  ];
  helenaState.activeSeatId = 'seat_0';
  assert.equal(
    playCard(helenaState, 'seat_0', { cardUid: 'h_helena', targetSeatId: 'seat_0', targetRow: 'back' }).ok,
    true
  );
  const helena = helenaState.board.seat_0.back.find((c) => c.uid === 'h_helena')!;
  assert.equal(helena.immortal, true);
  assert.equal(helena.repeatOrder, true);
  assert.equal(helena.adaptive, true);
  // Turn-end Adaptation & Repeat Order ready immediately after her turn ends!
  assert.ok(helena.permanentBonus >= 60);
  assert.equal(helena.orderReady, true);
  assert.equal(helena.orderUsed, false);

  // Mordred tries piercing_row_scorch on Helena's row -> Helena SURVIVES (Immortal)!
  if (mordredDef) {
    helenaState.players.seat_1.hand = [{ uid: 'e_mordred', cardId: mordredDef.id }];
    helenaState.activeSeatId = 'seat_1';
    assert.equal(
      playCard(helenaState, 'seat_1', {
        cardUid: 'e_mordred',
        targetSeatId: 'seat_1',
        targetRow: 'front',
        targetUnitSeatId: 'seat_0',
        targetUnitRow: 'back',
      }).ok,
      true
    );
    assert.ok(
      helenaState.board.seat_0.back.some((c) => c.uid === 'h_helena'),
      'Immortal Helena must survive Mordred piercing_row_scorch!'
    );
  }

  // Repeat Order: activate Order on seat_0 turn, orderUsed stays false so next turn refreshes it!
  helenaState.activeSeatId = 'seat_0';
  assert.equal(
    activateUnitOrder(helenaState, 'seat_0', { cardUid: 'h_helena' }).ok,
    true
  );
  assert.equal(helena.orderUsed, false);
  // Play another card to end turn -> Adaptation ticks again & Repeat Order becomes ready again!
  const bonusBeforeTurnEnd = helena.permanentBonus;
  assert.equal(
    playCard(helenaState, 'seat_0', { cardUid: 'h_sam', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  assert.ok(helena.permanentBonus >= bonusBeforeTurnEnd + 60);
  assert.equal(helena.orderReady, true);

  // Round transition: Immortal Helena stays on her back row in Round 2 keeping her Adaptation power!
  const bonusBeforeRound2 = helena.permanentBonus;
  passTurn(helenaState, 'seat_1');
  passTurn(helenaState, 'seat_0');
  if (helenaState.phase === 'round_summary') {
    continueNextRound(helenaState, () => 0.5);
    const helenaR2 = helenaState.board.seat_0.back.find((c) => c.uid === 'h_helena');
    assert.ok(helenaR2, 'Immortal Helena must stay on board in Round 2!');
    assert.equal(helenaR2!.immortal, true);
    assert.equal(helenaR2!.permanentBonus, bonusBeforeRound2);
  }
});

test('Lady Isolde siphon_ally_to_one drains Sir Aldric to 1 Power and unlocks Aldric >2000 dual-row Last Stand Scorch', () => {
  const factions = factionStore.getFactions().map((f) => structuredClone(f));
  const state = createInitialState(
    'ISOLDE1',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'Knights', true, false, 'faction_legion_knights');
  addPlayer(state, 'seat_1', 's1', 'Foe', false, false, 'faction_kosemen');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  // Enemy populates BOTH front and back rows!
  state.players.seat_1.hand = [
    { uid: 'e_front', cardId: 'kos_ptero' },
    { uid: 'e_back', cardId: 'kos_ptero' },
  ];
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'e_front', targetSeatId: 'seat_1', targetRow: 'front' }).ok,
    true
  );
  state.activeSeatId = 'seat_1';
  assert.equal(
    playCard(state, 'seat_1', { cardUid: 'e_back', targetSeatId: 'seat_1', targetRow: 'back' }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 1);
  assert.equal(state.board.seat_1.back.length, 1);

  // Seat 0 plays Sir Aldric Ironcrown (520 base + buffed to 800!)
  state.players.seat_0.hand = [
    { uid: 'k_aldric', cardId: 'lok_aldric' },
    { uid: 'k_isolde', cardId: 'lok_isolde' },
    { uid: 'k_extra', cardId: 'lok_footman' },
  ];
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'k_aldric', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  const aldric = state.board.seat_0.front.find((c) => c.uid === 'k_aldric')!;
  aldric.permanentBonus = 280; // Effective power = 520 + 280 = 800

  // Seat 0 plays Lady Isolde -> extraSkill siphon_ally_to_one drains 799 from Aldric (leaving Aldric alive at 1 Power!) and adds +799 to Isolde!
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'k_isolde', targetSeatId: 'seat_0', targetRow: 'front' }).ok,
    true
  );
  const isolde = state.board.seat_0.front.find((c) => c.uid === 'k_isolde')!;
  assert.equal(aldric.power + aldric.permanentBonus, 1);
  assert.ok((aldric.absorbedHitsValue ?? 0) >= 799);
  assert.ok(isolde.permanentBonus >= 799);

  // Now Aldric triggers Order last_stand_scorch: threshold = 520*4 + 799 = 2879 (> 2000!) -> WIPES BOTH ENEMY FRONT AND BACK ROWS!
  aldric.orderReady = true;
  state.activeSeatId = 'seat_0';
  assert.equal(
    activateUnitOrder(state, 'seat_0', { cardUid: 'k_aldric', targetUnitSeatId: 'seat_1' }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 0);
  assert.equal(state.board.seat_1.back.length, 0);
  assert.equal(
    state.board.seat_0.front.some((c) => c.uid === 'k_aldric'),
    false
  );
});

test('Mitologi Jepang: Amaterasu Sunclair (front+back max 6 -> 1 / 50, Fire & >100 shield resist) and Shuten-doji mass execute + Bounty + Order execute_enemy', () => {
  const factions = factionStore.getFactions().map((f) => structuredClone(f));
  const state = createInitialState(
    'JAPAN99',
    {
      maxSeats: 2,
      vsBot: false,
      preset: 'classic',
      mechanics: { ...PRESETS.classic },
    },
    factions
  );
  addPlayer(state, 'seat_0', 's0', 'JapanP', true, false, 'faction_japan');
  addPlayer(state, 'seat_1', 's1', 'Foe', false, false, 'faction_legion_knights');
  toggleReady(state, 'seat_0');
  toggleReady(state, 'seat_1');
  startMatch(state, () => 0.5);
  mulliganConfirm(state, 'seat_0');
  mulliganConfirm(state, 'seat_1');

  // Populate enemy front & back with 4 distinct test cases for Sunclair:
  // 1. Common non-fire low armor -> drops to 1!
  // 2. Mythic non-fire low armor -> drops to 50 (puluhan)!
  // 3. Fire element unit -> RESISTS Sunclair!
  // 4. High armor (> 100) unit -> RESISTS Sunclair!
  state.board.seat_1.front = [
    {
      uid: 't_common',
      cardId: 'lok_footman',
      factionId: 'faction_legion_knights',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 255,
      element: 'steel',
      armor: 50,
      shield: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 't_mythic',
      cardId: 'lok_aldric',
      factionId: 'faction_legion_knights',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 520,
      element: 'steel',
      armor: 80,
      shield: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];
  state.board.seat_1.back = [
    {
      uid: 't_fire',
      cardId: 'lok_siegebreaker',
      factionId: 'faction_legion_knights',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 325,
      element: 'fire',
      armor: 50,
      shield: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
    {
      uid: 't_high_shield',
      cardId: 'lok_ironwall',
      factionId: 'faction_legion_knights',
      ownerSeatId: 'seat_1',
      faceDown: false,
      claim: null,
      power: 290,
      element: 'steel',
      armor: 150,
      shield: false,
      permanentBonus: 0,
      revealBonus: 0,
      bonusHistory: [],
    },
  ];

  // 1. Amaterasu deploys Sunclair!
  state.players.seat_0.hand = [
    { uid: 'j_ama', cardId: 'jpn_amaterasu_avatar' },
    { uid: 'j_shuten', cardId: 'jpn_shuten' },
    { uid: 'j_extra', cardId: 'jpn_samurai' },
  ];
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', { cardUid: 'j_ama', targetSeatId: 'seat_0', targetRow: 'back' }).ok,
    true
  );
  const cCommon = state.board.seat_1.front.find((c) => c.uid === 't_common')!;
  const cMythic = state.board.seat_1.front.find((c) => c.uid === 't_mythic')!;
  const cFire = state.board.seat_1.back.find((c) => c.uid === 't_fire')!;
  const cHighShield = state.board.seat_1.back.find((c) => c.uid === 't_high_shield')!;
  assert.equal(cCommon.power + cCommon.permanentBonus, 1);
  assert.equal(cMythic.power + cMythic.permanentBonus, 50);
  assert.equal(cFire.power + cFire.permanentBonus, 325);
  assert.equal(cHighShield.power + cHighShield.permanentBonus, 290);

  // 2. Shuten-doji deploys shuten_mass_execute on a 5-card enemy front row -> executes 4, marks remaining 1 with Bounty!
  state.board.seat_1.front = [1, 2, 3, 4, 5].map((n) => ({
    uid: `foe_${n}`,
    cardId: 'lok_footman',
    factionId: 'faction_legion_knights',
    ownerSeatId: 'seat_1',
    faceDown: false,
    claim: null,
    power: 100 + n * 20,
    element: 'steel' as const,
    armor: 0,
    shield: false,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  }));
  state.activeSeatId = 'seat_0';
  assert.equal(
    playCard(state, 'seat_0', {
      cardUid: 'j_shuten',
      targetSeatId: 'seat_0',
      targetRow: 'front',
      targetUnitSeatId: 'seat_1',
      targetUnitRow: 'front',
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 1);
  assert.equal(state.board.seat_1.front[0].bounty, true);

  // 3. Shuten-doji activates Order execute_enemy -> executes the last remaining bountied unit!
  const shuten = state.board.seat_0.front.find((c) => c.uid === 'j_shuten')!;
  shuten.orderReady = true;
  state.activeSeatId = 'seat_0';
  assert.equal(
    activateUnitOrder(state, 'seat_0', {
      cardUid: 'j_shuten',
      targetUnitSeatId: 'seat_1',
      targetCardUid: state.board.seat_1.front[0].uid,
    }).ok,
    true
  );
  assert.equal(state.board.seat_1.front.length, 0);
});
