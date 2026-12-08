import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRowBreakdown,
  computeSeatTotal,
  getElementChain,
  HIDDEN_FACTION_ID,
  PRESETS,
  projectStateForSeat,
  sanitizeAudioSettings,
  sanitizeConquestSettings,
  STARTER_FACTIONS,
  type BoardCard,
  type ElementType,
  type MechanicsConfig,
  type ServerGameState,
} from '../index.js';

const ALL_ON: MechanicsConfig = {
  overload: true,
  scars: true,
  phantom: true,
  overclock: true,
  link: true,
};

function makeCard(
  uid: string,
  element: ElementType,
  power: number,
  opts: Partial<BoardCard> = {}
): BoardCard {
  return {
    uid,
    cardId: 'lov_cthulhu',
    factionId: 'faction_lovecraft',
    ownerSeatId: 'seat_0',
    faceDown: false,
    claim: null,
    power,
    element,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
    ...opts,
  };
}

test('STARTER_FACTIONS provides Lovecraft and Kosemen with 20 dynamic cards each', () => {
  assert.equal(STARTER_FACTIONS.length, 2);
  assert.equal(STARTER_FACTIONS[0].authorName, 'H.P. Lovecraft');
  assert.equal(STARTER_FACTIONS[0].cards.length, 20);
  assert.equal(STARTER_FACTIONS[1].authorName, 'C. M. Kösemen');
  assert.equal(STARTER_FACTIONS[1].cards.length, 20);
});

test('computeRowBreakdown applies order of operations, eclipse, bloodmoon Overload > 14, and floor clamping', () => {
  const cards: BoardCard[] = [
    makeCard('u1', 'shadow', 4, { permanentBonus: 2 }),
    makeCard('u2', 'fire', 5, { permanentBonus: -3 }),
    makeCard('u3', 'void', 4),
    makeCard('u4', 'flesh', 4),
  ];

  // Underdog + Eclipse: u1(shadow) = 4+2+2+2 = 10; u2(fire) = 5-3+0-2 = 0 -> clamped 1; u3(void) = 4+2+2=8; u4(flesh) = 4+2-2=4
  const eclipseRes = computeRowBreakdown(
    cards,
    'front',
    { type: 'eclipse', turnsLeft: null },
    'underdog',
    PRESETS.classic
  );
  assert.equal(eclipseRes.units.u1.weatherBonus, 2);
  assert.equal(eclipseRes.units.u1.total, 10);
  assert.equal(eclipseRes.units.u2.weatherBonus, -2);
  assert.equal(eclipseRes.units.u2.floorClamped, true);
  assert.equal(eclipseRes.units.u2.total, 1);
  assert.equal(eclipseRes.units.u3.weatherBonus, 2);
  assert.equal(eclipseRes.units.u3.total, 8);
  assert.equal(eclipseRes.units.u4.weatherBonus, -2);
  assert.equal(eclipseRes.units.u4.total, 4);

  // Bloodmoon (+3 all, lowers Overload threshold to 14 even in Classic preset!)
  const bmCards: BoardCard[] = [
    makeCard('b1', 'steel', 7), // 7 + 3 = 10
    makeCard('b2', 'fire', 5), // 5 + 3 = 8 -> raw 18 > 14 -> b1 gets -3 -> 7
  ];
  const bmRes = computeRowBreakdown(
    bmCards,
    'front',
    { type: 'bloodmoon', turnsLeft: null },
    'neutral',
    PRESETS.classic
  );
  assert.equal(bmRes.overloadThreshold, 14);
  assert.equal(bmRes.overloadTriggered, true);
  assert.equal(bmRes.overloadedUid, 'b1');
  assert.equal(bmRes.units.b1.total, 7);
  assert.equal(bmRes.total, 15);
});

test('computeRowBreakdown computes Spatial Link and ignores faceDown cards', () => {
  const row: BoardCard[] = [
    makeCard('a', 'fire', 4),
    makeCard('b', 'fire', 5),
    makeCard('hidden_fire', 'fire', 6, { faceDown: true, claim: 'strong' }),
    makeCard('c', 'fire', 4),
  ];

  const res = computeRowBreakdown(row, 'back', null, 'neutral', ALL_ON);
  assert.equal(res.units.a.linkBonus, 2);
  assert.equal(res.units.b.linkBonus, 2);
  assert.equal(res.units.hidden_fire.isHidden, true);
  assert.equal(res.units.hidden_fire.total, 0);
  assert.equal(res.units.c.linkBonus, 0);
  assert.equal(res.total, 6 + 7 + 4);
});

test('computeRowBreakdown triggers Overload > 18 with leftmost tie-breaker and floor 1', () => {
  const row: BoardCard[] = [
    makeCard('left', 'steel', 9),
    makeCard('mid', 'fire', 9),
    makeCard('right', 'shadow', 2),
  ];
  const res = computeRowBreakdown(row, 'front', null, 'neutral', ALL_ON);
  assert.equal(res.rawTotal, 20);
  assert.equal(res.overloadTriggered, true);
  assert.equal(res.overloadedUid, 'left');
  assert.equal(res.units.left.overloadPenalty, -3);
  assert.equal(res.units.left.total, 6);
  assert.equal(res.units.mid.total, 9);
  assert.equal(res.total, 17);
});

test('computeSeatTotal sums front and back rows with arena bonuses', () => {
  const total = computeSeatTotal(
    {
      front: [makeCard('f1', 'steel', 7)],
      back: [makeCard('b1', 'fire', 4)],
      weather: { front: { type: 'rally', turnsLeft: null }, back: null },
      scars: { front: null, back: null },
    },
    'front_boost',
    PRESETS.classic
  );

  assert.equal(total.front.total, 10);
  assert.equal(total.back.total, 4);
  assert.equal(total.total, 14);
});

test('projectStateForSeat strips opponent hand, decks, Phantom secrets, and actionLog Phantom cardId', () => {
  const phantomEvt = {
    id: 'e1',
    timestamp: 1,
    actorSeatId: 'seat_0',
    kind: 'play_phantom' as const,
    title: 'Alice menaruh kartu tertutup',
    subtitle: 'Klaim: Unit Kuat (≥6)',
    cardId: 'lov_cultist',
    highlightCardUid: 'p0',
  };

  const state: ServerGameState = {
    config: {
      maxSeats: 2,
      preset: 'custom',
      mechanics: ALL_ON,
      vsBot: false,
    },
    roomCode: 'ABCDE',
    phase: 'playing',
    round: 1,
    arena: 'neutral',
    turnOrder: ['seat_0', 'seat_1'],
    activeSeatId: 'seat_1',
    firstTurnSeatId: 'seat_0',
    factionsSnapshot: {
      [STARTER_FACTIONS[0].id]: STARTER_FACTIONS[0],
      [STARTER_FACTIONS[1].id]: STARTER_FACTIONS[1],
    },
    players: {
      seat_0: {
        seatId: 'seat_0',
        sessionId: 's0',
        name: 'Alice',
        isHost: true,
        isBot: false,
        connected: true,
        ready: true,
        factionId: 'faction_lovecraft',
        leaderUsedInMatch: false,
        leaderUsedThisRound: false,
        gems: 0,
        passed: false,
        hand: [{ uid: 'h0', cardId: 'lov_cthulhu' }],
        deck: [{ uid: 'd0', cardId: 'lov_shoggoth' }],
        discardPile: [],
        discardCount: 0,
        mulliganSwapsLeft: 2,
        mulliganDone: true,
        phantomUsedThisRound: true,
        overclockUsedInMatch: false,
        overclockActiveThisTurn: false,
        actionsRemainingThisTurn: 1,
        chronoDebt: 0,
        roundContinueReady: false,
      },
      seat_1: {
        seatId: 'seat_1',
        sessionId: 's1',
        name: 'Bob',
        isHost: false,
        isBot: false,
        connected: true,
        ready: true,
        factionId: 'faction_kosemen',
        leaderUsedInMatch: false,
        leaderUsedThisRound: false,
        gems: 0,
        passed: false,
        hand: [{ uid: 'h1', cardId: 'kos_asymmetric' }],
        deck: [{ uid: 'd1', cardId: 'kos_ptero' }],
        discardPile: [],
        discardCount: 0,
        mulliganSwapsLeft: 2,
        mulliganDone: true,
        phantomUsedThisRound: false,
        overclockUsedInMatch: false,
        overclockActiveThisTurn: false,
        actionsRemainingThisTurn: 1,
        chronoDebt: 0,
        roundContinueReady: false,
      },
    },
    board: {
      seat_0: {
        front: [
          makeCard('p0', 'steel', 4, {
            cardId: 'lov_cultist',
            ownerSeatId: 'seat_0',
            faceDown: true,
            claim: 'strong',
          }),
        ],
        back: [],
        weather: { front: null, back: null },
        scars: { front: null, back: null },
      },
      seat_1: {
        front: [],
        back: [],
        weather: { front: null, back: null },
        scars: { front: null, back: null },
      },
    },
    sharedZones: [],
    roundHistory: [],
    actionLog: [phantomEvt],
    winnerSeatId: null,
    phaseDeadline: null,
    lastEvent: phantomEvt,
  };

  const bobView = projectStateForSeat(state, 'seat_1');
  assert.equal(bobView.players.seat_0.hand, undefined);
  assert.equal(bobView.players.seat_0.handCount, 1);
  assert.equal(bobView.players.seat_1.hand?.length, 1);
  assert.equal('deck' in bobView.players.seat_0, false);
  assert.equal('deck' in bobView.players.seat_1, false);
  assert.equal(bobView.lastEvent?.cardId, undefined);
  assert.equal(bobView.actionLog[0]?.cardId, undefined);

  const bobSeesPhantom = bobView.board.seat_0.front[0];
  assert.equal(bobSeesPhantom.faceDown, true);
  assert.equal('cardId' in bobSeesPhantom, false);
  assert.equal('power' in bobSeesPhantom, false);
  assert.equal(bobSeesPhantom.claim, 'strong');

  const aliceView = projectStateForSeat(state, 'seat_0');
  const aliceSeesOwn = aliceView.board.seat_0.front[0];
  assert.equal('cardId' in aliceSeesOwn && aliceSeesOwn.cardId, 'lov_cultist');
  assert.equal(aliceView.actionLog[0]?.cardId, 'lov_cultist');
});

test('projectStateForSeat masks opponent factionId during 2P online Blind Pick lobby only', () => {
  const baseState: ServerGameState = {
    config: {
      maxSeats: 2,
      mode: 'duel',
      preset: 'classic',
      mechanics: ALL_ON,
      vsBot: false,
      allOfOne: false,
    },
    roomCode: 'BLIND1',
    phase: 'lobby',
    round: 1,
    arena: 'neutral',
    turnOrder: ['seat_0', 'seat_1'],
    activeSeatId: null,
    firstTurnSeatId: null,
    factionsSnapshot: {
      [STARTER_FACTIONS[0].id]: STARTER_FACTIONS[0],
      [STARTER_FACTIONS[1].id]: STARTER_FACTIONS[1],
    },
    players: {
      seat_0: {
        seatId: 'seat_0',
        sessionId: 's0',
        name: 'Alice',
        isHost: true,
        isBot: false,
        connected: true,
        ready: false,
        factionId: 'faction_lovecraft',
        leaderUsedInMatch: false,
        leaderUsedThisRound: false,
        gems: 0,
        passed: false,
        hand: [],
        deck: [],
        discardPile: [],
        discardCount: 0,
        mulliganSwapsLeft: 2,
        mulliganDone: false,
        phantomUsedThisRound: false,
        overclockUsedInMatch: false,
        overclockActiveThisTurn: false,
        actionsRemainingThisTurn: 1,
        chronoDebt: 0,
        roundContinueReady: false,
      },
      seat_1: {
        seatId: 'seat_1',
        sessionId: 's1',
        name: 'Bob',
        isHost: false,
        isBot: false,
        connected: true,
        ready: false,
        factionId: 'faction_kosemen',
        leaderUsedInMatch: false,
        leaderUsedThisRound: false,
        gems: 0,
        passed: false,
        hand: [],
        deck: [],
        discardPile: [],
        discardCount: 0,
        mulliganSwapsLeft: 2,
        mulliganDone: false,
        phantomUsedThisRound: false,
        overclockUsedInMatch: false,
        overclockActiveThisTurn: false,
        actionsRemainingThisTurn: 1,
        chronoDebt: 0,
        roundContinueReady: false,
      },
    },
    board: {
      seat_0: {
        front: [],
        back: [],
        weather: { front: null, back: null },
        scars: { front: null, back: null },
      },
      seat_1: {
        front: [],
        back: [],
        weather: { front: null, back: null },
        scars: { front: null, back: null },
      },
    },
    sharedZones: [],
    roundHistory: [],
    actionLog: [],
    winnerSeatId: null,
    phaseDeadline: null,
    lastEvent: null,
  };

  // 2P online lobby: viewer sees own faction, opponent faction is masked
  const aliceLobby = projectStateForSeat(baseState, 'seat_0');
  assert.equal(aliceLobby.players.seat_0.factionId, 'faction_lovecraft');
  assert.equal(aliceLobby.players.seat_1.factionId, HIDDEN_FACTION_ID);

  const bobLobby = projectStateForSeat(baseState, 'seat_1');
  assert.equal(bobLobby.players.seat_1.factionId, 'faction_kosemen');
  assert.equal(bobLobby.players.seat_0.factionId, HIDDEN_FACTION_ID);

  // vsBot, conquest, or mulligan/playing reveals factions
  const botLobby = projectStateForSeat(
    { ...baseState, config: { ...baseState.config, vsBot: true } },
    'seat_0'
  );
  assert.equal(botLobby.players.seat_1.factionId, 'faction_kosemen');

  const conquestLobby = projectStateForSeat(
    { ...baseState, config: { ...baseState.config, mode: 'conquest', maxSeats: 3 } },
    'seat_0'
  );
  assert.equal(conquestLobby.players.seat_1.factionId, 'faction_kosemen');

  const mulliganPhase = projectStateForSeat(
    { ...baseState, phase: 'mulligan' },
    'seat_0'
  );
  assert.equal(mulliganPhase.players.seat_1.factionId, 'faction_kosemen');
});

test('overloadImmune skips Overload penalty and skips trigger when all units are immune', () => {
  const mixedRow: BoardCard[] = [
    makeCard('boss', 'clockwork', 12, { overloadImmune: true }),
    makeCard('ally', 'nature', 8),
  ];
  const res1 = computeRowBreakdown(mixedRow, 'front', null, 'neutral', ALL_ON);
  assert.equal(res1.overloadTriggered, true);
  assert.equal(res1.overloadedUid, 'ally');
  assert.equal(res1.units.boss.isOverloaded, false);
  assert.equal(res1.units.boss.total, 12);
  assert.equal(res1.units.ally.total, 5);

  const allImmuneRow: BoardCard[] = [
    makeCard('i1', 'psychic', 12, { overloadImmune: true }),
    makeCard('i2', 'venom', 10, { overloadImmune: true }),
  ];
  const res2 = computeRowBreakdown(allImmuneRow, 'front', null, 'neutral', ALL_ON);
  assert.equal(res2.overloadTriggered, false);
  assert.equal(res2.overloadedUid, null);
  assert.equal(res2.total, 22);
});

test('progressive Cosmic Overload scales at 30% of excess with a -75 floor', () => {
  // Slight excess above 450 (550 -> excess 100 -> 30% is 30 -> floor -75)
  const slightRow: BoardCard[] = [
    makeCard('c1', 'fire', 300),
    makeCard('c2', 'shadow', 250),
  ];
  const resSlight = computeRowBreakdown(slightRow, 'front', null, 'neutral', ALL_ON);
  assert.equal(resSlight.overloadTriggered, true);
  assert.equal(resSlight.units.c1.overloadPenalty, -75);

  // Heavy stacking (1200 -> excess 750 -> 30% is -225)
  const heavyRow: BoardCard[] = [
    makeCard('h1', 'fire', 600),
    makeCard('h2', 'shadow', 600),
  ];
  const resHeavy = computeRowBreakdown(heavyRow, 'front', null, 'neutral', ALL_ON);
  assert.equal(resHeavy.overloadTriggered, true);
  assert.equal(resHeavy.units.h1.overloadPenalty, -225);
  assert.equal(resHeavy.total, 1200 - 225);
});

test('getElementChain & Elemental Resonance (+1) vs same-element Spatial Link (+2)', () => {
  assert.equal(getElementChain('fire', 'frost')?.kind, 'resonance');
  assert.equal(getElementChain('fire', 'frost')?.bonus, 1);
  assert.equal(getElementChain('steel', 'fire'), null);
  assert.equal(getElementChain('fire', 'shadow'), null);

  const row: BoardCard[] = [
    makeCard('f1', 'fire', 4),
    makeCard('fr1', 'frost', 4),
    makeCard('fr2', 'frost', 4),
  ];
  const res = computeRowBreakdown(row, 'front', null, 'neutral', ALL_ON);
  assert.equal(res.units.f1.linkBonus, 1);
  assert.equal(res.units.f1.isResonant, true);
  assert.equal(res.units.f1.isLinked, false);
  assert.equal(res.units.fr1.linkBonus, 2); // same-element link takes precedence over resonance
  assert.equal(res.units.fr1.isLinked, true);
  assert.equal(res.units.fr2.linkBonus, 2);
  assert.equal(res.total, 5 + 6 + 6);
});

test('sanitizeAudioSettings clamps volumes, validates slots/elements, and strips invalid keys', () => {
  const cleaned = sanitizeAudioSettings({
    bgmVolume: 1.8,
    sfxVolume: -0.4,
    buttonVolume: 0.55,
    enableGlobalButtonSfx: false,
    bgm: { lobby: '/uploads/audio/lobby.mp3', unknown: '/bad.mp3' },
    sfx: { buttonClick: ' /uploads/audio/click.wav ', bogusSlot: '/bad.wav' },
    elementSfx: { fire: '/uploads/audio/fire.ogg', fakeElem: '/bad.ogg' },
  });

  assert.equal(cleaned.bgmVolume, 1);
  assert.equal(cleaned.sfxVolume, 0);
  assert.equal(cleaned.buttonVolume, 0.55);
  assert.equal(cleaned.enableGlobalButtonSfx, false);
  assert.equal(cleaned.bgm.lobby, '/uploads/audio/lobby.mp3');
  assert.equal('unknown' in cleaned.bgm, false);
  assert.equal(cleaned.sfx.buttonClick, '/uploads/audio/click.wav');
  assert.equal('bogusSlot' in cleaned.sfx, false);
  assert.equal(cleaned.elementSfx.fire, '/uploads/audio/fire.ogg');
  assert.equal('fakeElem' in cleaned.elementSfx, false);
});

test('sanitizeConquestSettings validates custom map points and uploaded asset paths', () => {
  const cleaned = sanitizeConquestSettings({
    customMap: {
      enabled: true,
      backgroundImageUrl: '/uploads/maps/world-map.webp',
      showTerritoryLabels: false,
      territories: [
        {
          id: 'north',
          kind: 'capital',
          factionId: 'faction_north',
          name: ' North ',
          regionLabel: 'North',
          x: 120,
          y: -8,
          arena: 'front_boost',
          passive: 'extra_draw',
          passiveLabel: '+1 Kartu',
          passiveDesc: 'Tarik satu kartu tambahan.',
          colorHint: '#38BDF8',
          bgmUrl: '/uploads/audio/north-theme.mp3',
        },
        {
          id: 'north',
          kind: 'neutral',
          name: 'South',
          regionLabel: 'South',
          x: 40,
          y: 60,
          arena: 'invalid',
          passive: 'invalid',
          bgmUrl: '/uploads/audio/../private.mp3',
        },
      ],
    },
  });

  assert.equal(cleaned.customMap?.enabled, true);
  assert.equal(cleaned.customMap?.backgroundImageUrl, '/uploads/maps/world-map.webp');
  assert.equal(cleaned.customMap?.showTerritoryLabels, false);
  assert.equal(cleaned.customMap?.territories[0].kind, 'capital');
  assert.equal(cleaned.customMap?.territories[0].factionId, 'faction_north');
  assert.equal(cleaned.customMap?.territories[0].name, 'North');
  assert.equal(cleaned.customMap?.territories[0].x, 96);
  assert.equal(cleaned.customMap?.territories[0].y, 5);
  assert.equal(cleaned.customMap?.territories[0].bgmUrl, '/uploads/audio/north-theme.mp3');
  assert.notEqual(cleaned.customMap?.territories[0].id, cleaned.customMap?.territories[1].id);
  assert.equal(cleaned.customMap?.territories[1].arena, 'neutral');
  assert.equal(cleaned.customMap?.territories[1].kind, 'neutral');
  assert.equal(cleaned.customMap?.territories[1].bgmUrl, undefined);
});
