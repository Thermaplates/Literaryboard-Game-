import {
  ALL_OF_ONE_ROUND_DRAW,
  ARENAS,
  BASE_FACTION_TECH_NODES,
  computeConquestSeatBreakdown,
  computeSeatTechStats,
  CONQUEST_TERRITORY_TEMPLATES,
  CUSTOM_CONQUEST_MAP_MIN_TERRITORIES,
  COSMIC_CONQUEST_MULT,
  ELEMENT_META,
  ENVIRONMENT_EVENT_CATALOG,
  EVENT_TECH_STAT_REWARDS,
  findCardInFactions,
  getEffectiveCustomBosses,
  getEffectiveCustomEvents,
  getEffectiveCustomNpcs,
  getFactionTechTree,
  GOBLIN_RAIDER_CARD,
  isCosmicFactionSet,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  MAX_ROW_CARDS,
  MIN_DECK_SIZE,
  pickRandomCosmicAnomaly,
  SHOP_CATALOG,
  SHOP_STARTING_GOLD,
  TECH_CATALOG,
  THE_NULL_CARD_ID,
  THERE_IS_NO_GOD_CARD_ID,
  type BoardCard,
  type BoardRowKey,
  type BossDefinition,
  type CardDefinition,
  type CardInstance,
  type CardShareRecord,
  type ConquestSettings,
  type ConquestState,
  type CustomConquestTerritory,
  type CustomEventDefinition,
  type ElementType,
  type EnvironmentEventType,
  type GameEvent,
  type ServerGameState,
  type ServerPlayerState,
  type ShopItemId,
  type TechCardId,
  type TechChoiceOption,
  type TerritoryNode,
} from '@aetherboard/shared';
import { telemetryStore } from '../data/TelemetryStore.js';

function shuffleLocal<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function drawCardsWithRecycle(
  player: ServerPlayerState,
  count: number,
  rng: () => number = Math.random
): number {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0 && player.discardPile.length > 0) {
      player.deck = shuffleLocal(
        player.discardPile.splice(0, player.discardPile.length),
        rng
      );
      player.discardCount = 0;
    }
    if (player.deck.length === 0) break;
    player.hand.push(player.deck.shift()!);
    drawn += 1;
  }
  return drawn;
}

export function isSeatEliminated(
  state: ServerGameState,
  seatId: string
): boolean {
  return Boolean(state.conquest?.eliminatedSeats.includes(seatId));
}

export function getActiveConquestSeats(state: ServerGameState): string[] {
  return state.turnOrder.filter((id) => !isSeatEliminated(state, id));
}

export function countOwnedTerritories(
  conquest: ConquestState,
  seatId: string
): number {
  return conquest.territories.filter((t) => t.ownerSeatId === seatId).length;
}

export function initConquestMatch(
  state: ServerGameState,
  settings: ConquestSettings,
  rng: () => number = Math.random
): void {
  const seatCount = state.turnOrder.length;
  const customMap = settings.customMap;
  const customMapIsEnabled = Boolean(
    customMap?.enabled &&
      customMap.backgroundImageUrl.startsWith('/uploads/maps/')
  );
  const activeFactionIds = state.turnOrder.map(
    (seatId) => state.players[seatId]?.factionId
  );
  const hasUniqueActiveFactions =
    activeFactionIds.every((factionId): factionId is string => Boolean(factionId)) &&
    new Set(activeFactionIds).size === seatCount;
  const hasCategorizedPoints = Boolean(
    customMap?.territories.some(
      (territory) => territory.kind === 'capital' || territory.kind === 'neutral'
    )
  );
  const legacyPoints =
    customMap &&
    customMap.territories.every(
      (territory) => !territory.kind || territory.kind === 'auto'
    )
      ? customMap.territories
    : null;
  let customTerritories: CustomConquestTerritory[] | null = null;

  if (customMapIsEnabled && customMap && hasCategorizedPoints && hasUniqueActiveFactions) {
    const capitals = customMap.territories.filter(
      (territory) => territory.kind === 'capital'
    );
    const neutralTerritories = customMap.territories.filter(
      (territory) => territory.kind === 'neutral'
    );
    const factionCapitals = activeFactionIds.map((factionId) =>
      capitals.find((territory) => territory.factionId === factionId)
    );
    const selectedCapitals: CustomConquestTerritory[] = [];
    for (const territory of factionCapitals) {
      if (!territory) {
        selectedCapitals.length = 0;
        break;
      }
      selectedCapitals.push(territory);
    }
    if (selectedCapitals.length === seatCount && neutralTerritories.length >= 2) {
      customTerritories = [
        ...selectedCapitals,
        ...shuffleLocal(neutralTerritories, rng),
      ];
    }
  } else if (
    customMapIsEnabled &&
    legacyPoints &&
    legacyPoints.length >= Math.max(seatCount, CUSTOM_CONQUEST_MAP_MIN_TERRITORIES)
  ) {
    customTerritories = shuffleLocal(legacyPoints, rng);
  }
  const territories: TerritoryNode[] = [];
  if (customTerritories) {
    for (let i = 0; i < customTerritories.length; i++) {
      const tpl = customTerritories[i];
      const ownerSeatId = i < seatCount ? state.turnOrder[i] : null;
      territories.push({
        ...tpl,
        ownerSeatId,
        isCapitalOf: ownerSeatId,
      });
    }
  } else {
    const totalTerritories = Math.min(
      CONQUEST_TERRITORY_TEMPLATES.length,
      seatCount + Math.max(2, settings.neutralTerritoriesCount)
    );
    const templates = shuffleLocal(CONQUEST_TERRITORY_TEMPLATES, rng).slice(
      0,
      totalTerritories
    );

    for (let i = 0; i < totalTerritories; i++) {
      const tpl = templates[i];
      const isCapital = i < seatCount;
      const ownerSeatId = isCapital ? state.turnOrder[i] : null;
      // Place seat capitals around an outer circle, neutral hubs in inner ring.
      let x = 50;
      let y = 50;
      if (isCapital) {
        const angle = (i / seatCount) * Math.PI * 2 - Math.PI / 2;
        x = Math.round(50 + Math.cos(angle) * 37);
        y = Math.round(50 + Math.sin(angle) * 35);
      } else {
        const neutralCount = totalTerritories - seatCount;
        const ni = i - seatCount;
        const angle =
          neutralCount === 1
            ? 0
            : (ni / neutralCount) * Math.PI * 2 - Math.PI / 4;
        const radius = neutralCount === 1 ? 0 : 17;
        x = Math.round(50 + Math.cos(angle) * radius);
        y = Math.round(50 + Math.sin(angle) * radius);
      }
      territories.push({
        id: tpl.id,
        name: tpl.name,
        regionLabel: tpl.regionLabel,
        x,
        y,
        arena: tpl.arena,
        passive: tpl.passive,
        passiveLabel: tpl.passiveLabel,
        passiveDesc: tpl.passiveDesc,
        colorHint: tpl.colorHint,
        ownerSeatId,
        isCapitalOf: ownerSeatId,
      });
    }
  }

  const techPicked: Record<string, TechCardId | null> = {};
  const activeTechBuffs: Record<string, TechCardId[]> = {};
  const firstUnitPlayedThisRound: Record<string, boolean> = {};
  const firstFrontPlayedThisRound: Record<string, boolean> = {};
  const firstBackPlayedThisRound: Record<string, boolean> = {};
  const cardSharesUsedThisRound: Record<string, number> = {};
  const gold: Record<string, number> = {};
  const shopRoundBonus: Record<string, number> = {};
  const shopPendingFortress: Record<string, number> = {};
  const shopTomeBoughtThisRound: Record<string, boolean> = {};
  const techPoints: Record<string, number> = {};
  const unlockedTechNodes: Record<string, string[]> = {};
  const eventTechStats: Record<string, NonNullable<ConquestState['eventTechStats']>[string]> = {};
  for (const seatId of state.turnOrder) {
    techPicked[seatId] = null;
    activeTechBuffs[seatId] = [];
    firstUnitPlayedThisRound[seatId] = false;
    firstFrontPlayedThisRound[seatId] = false;
    firstBackPlayedThisRound[seatId] = false;
    cardSharesUsedThisRound[seatId] = 0;
    gold[seatId] = state.config.isPractice ? 99999 : SHOP_STARTING_GOLD;
    shopRoundBonus[seatId] = 0;
    shopPendingFortress[seatId] = 0;
    shopTomeBoughtThisRound[seatId] = false;
    techPoints[seatId] = settings.techTreeEnabled !== false ? 1 : 0;
    unlockedTechNodes[seatId] = [];
    eventTechStats[seatId] = [];
  }

  const npcCards = getEffectiveCustomNpcs(settings);
  state.factionsSnapshot['npc_goblin_horde'] = {
    id: 'npc_goblin_horde',
    authorName: 'Event & Boss NPC',
    universeTitle: 'Entitas Arena Liar',
    description: 'Unit pengganggu yang dimunculkan oleh Boss dan Event Acak.',
    themeColor: '#A3E635',
    accentColor: '#7E2422',
    leader: {
      id: 'npc_leader',
      name: 'Kegaduhan Arena',
      skillName: 'Serbuan',
      scope: 'round',
      effect: 'buff_front_all',
      effectValue: 1,
      description: 'Faksi NPC arena.',
    },
    cards: npcCards.map((c) => ({ ...c, tags: [...(c.tags ?? [])] })),
  };

  state.conquest = {
    settings: {
      ...settings,
      enabledEvents: [...settings.enabledEvents],
      enabledTechs: [...settings.enabledTechs],
      enabledLayouts: [...settings.enabledLayouts],
      customBosses: settings.customBosses?.map((b) => ({ ...b })),
      customNpcs: settings.customNpcs?.map((c) => ({
        ...c,
        tags: c.tags ? [...c.tags] : undefined,
      })),
      customEvents: settings.customEvents?.map((ev) => ({
        ...ev,
        baseReward: { ...ev.baseReward, stats: { ...ev.baseReward.stats } },
        enhancedReward: { ...ev.enhancedReward, stats: { ...ev.enhancedReward.stats } },
      })),
      customMap: settings.customMap
        ? {
            ...settings.customMap,
            enabled: customTerritories !== null,
            territories: settings.customMap.territories.map((territory) => ({
              ...territory,
            })),
          }
        : undefined,
    },
    territories,
    votes: {},
    coalitionVotes: {},
    coalitionTargetSeatId: null,
    coalitionClaimedBy: [],
    diplomacyLog: [],
    contestedTerritoryId: null,
    defenderSeatId: null,
    defenderBonusApplied: false,
    environmentEvent: null,
    goblinRaid: null,
    techOffers: {},
    techPicked,
    activeTechBuffs,
    eliminatedSeats: [],
    turnCycleCount: 0,
    firstUnitPlayedThisRound,
    techPoints,
    unlockedTechNodes,
    eventTechStats,
    firstFrontPlayedThisRound,
    firstBackPlayedThisRound,
    cardSharesUsedThisRound,
    cardShareHistory: [],
    gold,
    shopRoundBonus,
    shopPendingFortress,
    shopTomeBoughtThisRound,
  };
}

export function startCouncilVotePhase(
  state: ServerGameState,
  emitEvent: (evt: GameEvent) => void
): void {
  const cq = state.conquest;
  if (!cq) return;

  state.phase = 'council_vote';
  state.phaseDeadline = null;
  state.activeSeatId = null;
  cq.votes = {};
  cq.coalitionVotes = {};
  cq.coalitionTargetSeatId = null;
  cq.coalitionClaimedBy = [];
  cq.contestedTerritoryId = null;
  cq.defenderSeatId = null;
  cq.defenderBonusApplied = false;
  cq.goblinRaid = null;
  cq.turnCycleCount = 0;

  if (!cq.cardSharesUsedThisRound) cq.cardSharesUsedThisRound = {};
  if (!cq.shopRoundBonus) cq.shopRoundBonus = {};
  if (!cq.shopPendingFortress) cq.shopPendingFortress = {};
  if (!cq.shopTomeBoughtThisRound) cq.shopTomeBoughtThisRound = {};
  for (const seatId of state.turnOrder) {
    cq.firstUnitPlayedThisRound[seatId] = false;
    if (cq.firstFrontPlayedThisRound) cq.firstFrontPlayedThisRound[seatId] = false;
    if (cq.firstBackPlayedThisRound) cq.firstBackPlayedThisRound[seatId] = false;
    state.players[seatId].passed = isSeatEliminated(state, seatId);
    state.players[seatId].phantomUsedThisRound = false;
    state.players[seatId].leaderUsedThisRound = false;
    state.players[seatId].overclockActiveThisTurn = false;
    state.players[seatId].actionsRemainingThisTurn = 1;
  }

  emitEvent({
    id: `evt_${Date.now()}_vote`,
    timestamp: Date.now(),
    actorSeatId: state.firstTurnSeatId ?? state.turnOrder[0] ?? '',
    kind: 'council_vote',
    title: `Dewan Wilayah — Ronde ${state.round}/${state.config.maxRounds ?? cq.settings.defaultMaxRounds}`,
    subtitle: 'Semua Lord berunding & memilih wilayah yang akan diperebutkan.',
  });
}

export function sendDiplomacyMessage(
  state: ServerGameState,
  seatId: string,
  text: string,
  targetTerritoryId?: string
): boolean {
  const cq = state.conquest;
  if (!cq || isSeatEliminated(state, seatId)) return false;
  const sender = state.players[seatId];
  const cleanText = String(text || '').trim().slice(0, 90);
  if (!sender || !cleanText) return false;

  cq.diplomacyLog.push({
    id: `dip_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    seatId,
    senderName: sender.name,
    text: cleanText,
    targetTerritoryId,
    timestamp: Date.now(),
  });
  if (cq.diplomacyLog.length > 20) {
    cq.diplomacyLog.splice(0, cq.diplomacyLog.length - 20);
  }
  return true;
}

export function markCoalitionTarget(
  state: ServerGameState,
  seatId: string,
  targetSeatId: string
): boolean {
  const cq = state.conquest;
  if (!cq || state.phase !== 'council_vote') return false;
  if (isSeatEliminated(state, seatId)) return false;
  if (
    !targetSeatId ||
    targetSeatId === seatId ||
    !state.players[targetSeatId] ||
    isSeatEliminated(state, targetSeatId)
  ) {
    return false;
  }

  if (cq.coalitionVotes[seatId] === targetSeatId) {
    delete cq.coalitionVotes[seatId];
  } else {
    cq.coalitionVotes[seatId] = targetSeatId;
  }
  return true;
}

export function castTerritoryVote(
  state: ServerGameState,
  seatId: string,
  territoryId: string,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): boolean {
  const cq = state.conquest;
  if (!cq || state.phase !== 'council_vote') return false;
  if (isSeatEliminated(state, seatId)) return false;
  if (!cq.territories.some((t) => t.id === territoryId)) return false;

  cq.votes[seatId] = territoryId;

  const active = getActiveConquestSeats(state);
  const allVoted = active.every((id) => Boolean(cq.votes[id]));
  if (allVoted) {
    finalizeCouncilVote(state, rng, emitEvent);
  }
  return true;
}

export function finalizeCouncilVote(
  state: ServerGameState,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): void {
  const cq = state.conquest;
  if (!cq || state.phase !== 'council_vote') return;

  const tally: Record<string, number> = {};
  for (const tid of Object.values(cq.votes)) {
    tally[tid] = (tally[tid] ?? 0) + 1;
  }

  let bestCount = -1;
  let candidates: TerritoryNode[] = [];
  for (const t of cq.territories) {
    const count = tally[t.id] ?? 0;
    if (count > bestCount) {
      bestCount = count;
      candidates = [t];
    } else if (count === bestCount) {
      candidates.push(t);
    }
  }
  if (candidates.length === 0) candidates = cq.territories;
  const chosen = candidates[Math.floor(rng() * candidates.length)];

  cq.contestedTerritoryId = chosen.id;
  cq.defenderSeatId = chosen.ownerSeatId;
  cq.defenderBonusApplied = false;
  state.arena = chosen.arena;

  // Tally Coalition Target votes (requires >=2 votes to form a pact)
  const coalTally: Record<string, number> = {};
  for (const targetId of Object.values(cq.coalitionVotes)) {
    if (!isSeatEliminated(state, targetId)) {
      coalTally[targetId] = (coalTally[targetId] ?? 0) + 1;
    }
  }
  let coalBest = 0;
  let coalTarget: string | null = null;
  for (const [targetId, cnt] of Object.entries(coalTally)) {
    if (cnt < 2) continue;
    if (
      cnt > coalBest ||
      (cnt === coalBest &&
        coalTarget &&
        countOwnedTerritories(cq, targetId) > countOwnedTerritories(cq, coalTarget))
    ) {
      coalBest = cnt;
      coalTarget = targetId;
    }
  }
  cq.coalitionTargetSeatId = coalTarget;
  cq.coalitionClaimedBy = [];

  // Roll weighted random Environment Event (supports custom admin events + legacy settings)
  const effectiveEvents = getEffectiveCustomEvents(cq.settings);
  const pool = effectiveEvents.filter(
    (e) =>
      e.enabled &&
      (cq.settings.goblinEnabled || e.effectKind !== 'boss_raid')
  );
  const eventPool: CustomEventDefinition[] =
    pool.length > 0
      ? pool
      : [
          {
            id: 'clear_skies',
            name: ENVIRONMENT_EVENT_CATALOG.clear_skies.name,
            description: ENVIRONMENT_EVENT_CATALOG.clear_skies.description,
            enabled: true,
            weight: 1,
            effectKind: 'none',
            baseReward: EVENT_TECH_STAT_REWARDS.clear_skies.base,
            enhancedReward: EVENT_TECH_STAT_REWARDS.clear_skies.enhanced,
          },
        ];

  let pickedEvent = eventPool[0];
  if (state.config.isPractice && state.config.forcedEnvironmentEvent) {
    const forced = effectiveEvents.find((e) => e.id === state.config.forcedEnvironmentEvent);
    if (forced) {
      pickedEvent = forced;
    }
  } else {
    const totalWeight = eventPool.reduce((acc, ev) => acc + Math.max(1, ev.weight || 1), 0);
    let roll = rng() * totalWeight;
    for (const cand of eventPool) {
      roll -= Math.max(1, cand.weight || 1);
      if (roll <= 0) {
        pickedEvent = cand;
        break;
      }
    }
  }

  cq.environmentEvent = {
    id: pickedEvent.id,
    type: pickedEvent.id,
    name: pickedEvent.name,
    description: pickedEvent.description,
    effectKind: pickedEvent.effectKind,
    effectValue: pickedEvent.effectValue,
    sfxUrl: pickedEvent.sfxUrl,
    baseReward: pickedEvent.baseReward,
    enhancedReward: pickedEvent.enhancedReward,
  };

  const activeLords = getActiveConquestSeats(state);
  const npcCatalog = getEffectiveCustomNpcs(cq.settings);
  const spawnNpcCard = (
    ownerSeatId: string,
    npcId: string | undefined,
    label: string
  ): BoardCard => {
    const def =
      npcCatalog.find((n) => n.id === npcId) ??
      npcCatalog[0] ??
      GOBLIN_RAIDER_CARD;
    return {
      uid: `npc_${Date.now()}_${Math.floor(rng() * 10000)}`,
      cardId: def.id,
      factionId: 'npc_goblin_horde',
      ownerSeatId,
      faceDown: false,
      claim: null,
      power: def.power,
      element: def.element,
      permanentBonus: 0,
      revealBonus: 0,
      armor: def.armor ?? 0,
      shield: Boolean(def.shield),
      overloadImmune: Boolean(def.overloadImmune),
      taunt: Boolean(def.taunt),
      tempPower: Math.max(0, Math.floor(def.tempPower ?? 0)),
      bonusHistory: [{ label, delta: 0 }],
    };
  };

  // Apply environment & territory start-of-round effects
  for (const sId of activeLords) {
    const owned = cq.territories.filter((t) => t.ownerSeatId === sId);
    const techStats = computeSeatTechStats(cq, sId);
    const hasWeatherShield =
      owned.some((t) => t.passive === 'weather_shield') || techStats.weatherImmunity;
    const sb = state.board[sId];
    if (sb) {
      const ek = pickedEvent.effectKind;
      if (ek === 'weather_front_frost' && !hasWeatherShield) {
        sb.weather.front = { type: 'frost', turnsLeft: null };
      } else if (ek === 'weather_back_storm' && !hasWeatherShield) {
        sb.weather.back = { type: 'storm', turnsLeft: 2 };
      } else if (ek === 'weather_front_rally') {
        sb.weather.front = { type: 'rally', turnsLeft: null };
      } else if (ek === 'weather_front_corrosion' && !hasWeatherShield) {
        sb.weather.front = { type: 'corrosion', turnsLeft: null };
      } else if (ek === 'weather_back_eclipse') {
        sb.weather.back = { type: 'eclipse', turnsLeft: null };
      } else if (ek === 'weather_front_bloodmoon' && !hasWeatherShield) {
        sb.weather.front = { type: 'bloodmoon', turnsLeft: null };
      } else if (ek === 'extra_draw_all') {
        drawCardsWithRecycle(
          state.players[sId],
          Math.max(1, Math.min(3, pickedEvent.effectValue ?? 1)),
          rng
        );
      } else if (
        ek === 'spawn_npc_all' &&
        sb.front.length < (state.eternalLoop?.active ? Number.POSITIVE_INFINITY : MAX_ROW_CARDS)
      ) {
        sb.front.push(spawnNpcCard(sId, pickedEvent.npcId, pickedEvent.name));
      }
    }

    const extraDraws =
      owned.filter((t) => t.passive === 'extra_draw').length +
      techStats.extraRoundDraw;
    if (extraDraws > 0) {
      drawCardsWithRecycle(state.players[sId], Math.min(2, extraDraws), rng);
    }
  }

  if (pickedEvent.effectKind === 'boss_raid') {
    const cosmic = isCosmicFactionSet(state.factionsSnapshot);
    const mult = cosmic ? 25 : 1;
    const allBosses = getEffectiveCustomBosses(cq.settings);
    const enabledBosses = allBosses.filter((b) => b.enabled);
    let chosenBoss: BossDefinition | undefined = allBosses.find(
      (b) => b.id === pickedEvent.bossId && b.enabled
    );
    if (!chosenBoss) {
      const bPool = enabledBosses.length > 0 ? enabledBosses : allBosses;
      chosenBoss = bPool[Math.floor(rng() * bPool.length)];
    }
    const maxHp = Math.max(4, (chosenBoss?.baseHp ?? cq.settings.goblinBaseHp) + activeLords.length * 2) * mult;
    cq.goblinRaid = {
      active: true,
      bossHp: maxHp,
      maxHp,
      threatScore: ((chosenBoss?.threatBase ?? cq.settings.goblinThreatBase) + state.round * 2) * mult,
      raidDamage: (chosenBoss?.raidDamage ?? cq.settings.goblinRaidDamage) * mult,
      damageBySeat: {},
      lastVictimSeatId: null,
      defeated: false,
      spoilsWinnerSeatId: null,
      bossId: chosenBoss?.id,
      bossName: chosenBoss?.name ?? 'Goblin Boss',
      bossTitle: chosenBoss?.title ?? 'Musuh Bersama',
      bossElement: chosenBoss?.element ?? 'venom',
      bossArtUrl: chosenBoss?.artImageUrl,
      bossSfxUrl: chosenBoss?.sfxUrl,
      attackAbility: chosenBoss?.attackAbility ?? 'damage_strongest',
      threatPerCycle: (chosenBoss?.threatPerCycle ?? 2) * mult,
      spoilsBuff: (chosenBoss?.spoilsBuff ?? 3) * mult,
      spawnNpcId: chosenBoss?.spawnNpcId ?? pickedEvent.npcId ?? npcCatalog[0]?.id,
    };
  } else {
    cq.goblinRaid = null;
  }

  // Choose first active turn seat
  const starter =
    state.firstTurnSeatId && !isSeatEliminated(state, state.firstTurnSeatId)
      ? state.firstTurnSeatId
      : activeLords[0] ?? null;

  state.phase = 'playing';
  state.activeSeatId = starter;
  state.phaseDeadline =
    !state.config.vsBot && starter && !state.players[starter]?.isBot
      ? Date.now() + 45_000
      : null;
  if (starter && state.players[starter]) {
    state.players[starter].actionsRemainingThisTurn = 1;
    state.players[starter].overclockActiveThisTurn = false;
  }

  const defName = cq.defenderSeatId
    ? ` (Pertahanan ${state.players[cq.defenderSeatId]?.name ?? 'Lord'})`
    : ' (Wilayah Netral)';
  const coalSuffix = cq.coalitionTargetSeatId
    ? ` • Target Koalisi: ${state.players[cq.coalitionTargetSeatId]?.name ?? 'Lord'}`
    : '';
  emitEvent({
    id: `evt_${Date.now()}_arena`,
    timestamp: Date.now(),
    actorSeatId: starter ?? '',
    kind: pickedEvent.effectKind === 'boss_raid' ? 'goblin_raid' : 'env_event',
    title: `Perebutan: ${chosen.name}${defName}`,
    subtitle: `${pickedEvent.name} — ${ARENAS[chosen.arena].name}.${coalSuffix}`,
  });
}

export function unlockFactionTechNode(
  state: ServerGameState,
  seatId: string,
  nodeId: string,
  emitEvent: (evt: GameEvent) => void
): { ok: boolean; error?: string } {
  const cq = state.conquest;
  if (!cq || cq.settings.techTreeEnabled === false) {
    return { ok: false, error: 'Pohon Teknologi Faksi tidak aktif.' };
  }
  if (
    state.phase !== 'council_vote' &&
    state.phase !== 'playing' &&
    state.phase !== 'round_summary' &&
    state.phase !== 'tech_draft'
  ) {
    return { ok: false, error: 'Teknologi tidak bisa diriset pada fase ini.' };
  }
  if (isSeatEliminated(state, seatId)) {
    return { ok: false, error: 'Lord yang tereliminasi tidak dapat meriset teknologi.' };
  }
  const baseNode = BASE_FACTION_TECH_NODES.find((n) => n.id === nodeId);
  if (!baseNode) {
    return { ok: false, error: 'Node teknologi tidak ditemukan.' };
  }

  cq.unlockedTechNodes ??= {};
  cq.techPoints ??= {};
  const unlocked = cq.unlockedTechNodes[seatId] ?? [];
  if (unlocked.includes(nodeId)) {
    return { ok: false, error: 'Teknologi ini sudah diriset.' };
  }
  if (baseNode.requires && !unlocked.includes(baseNode.requires)) {
    return { ok: false, error: 'Riset tier sebelumnya terlebih dahulu.' };
  }
  const availableTp = cq.techPoints[seatId] ?? 0;
  if (availableTp < baseNode.cost) {
    return {
      ok: false,
      error: `Poin Riset tidak cukup (${availableTp}/${baseNode.cost} TP).`,
    };
  }

  cq.techPoints[seatId] = availableTp - baseNode.cost;
  cq.unlockedTechNodes[seatId] = [...unlocked, nodeId];

  const player = state.players[seatId];
  const faction = player ? state.factionsSnapshot[player.factionId] : undefined;
  const themedNode =
    getFactionTechTree(faction).find((n) => n.id === nodeId) ?? baseNode;

  emitEvent({
    id: `evt_${Date.now()}_techtree_${seatId}`,
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'tech_pick',
    title: `${player?.name ?? 'Lord'} Meriset: ${themedNode.name}`,
    subtitle: themedNode.description,
  });

  return { ok: true };
}

export function onConquestUnitPlaced(
  state: ServerGameState,
  seatId: string,
  cardDef: CardDefinition,
  boardCard: BoardCard,
  rng: () => number,
  applySabotageDamage?: (
    victimSeatId: string,
    row: BoardRowKey,
    card: BoardCard,
    index: number,
    amount: number,
    label: string
  ) => void,
  targetRow: BoardRowKey = 'front'
): void {
  const cq = state.conquest;
  if (!cq) return;

  const isFirst = !cq.firstUnitPlayedThisRound[seatId];
  cq.firstUnitPlayedThisRound[seatId] = true;

  cq.firstFrontPlayedThisRound ??= {};
  cq.firstBackPlayedThisRound ??= {};
  const isFirstFront =
    targetRow === 'front' && !cq.firstFrontPlayedThisRound[seatId];
  const isFirstBack =
    targetRow === 'back' && !cq.firstBackPlayedThisRound[seatId];
  if (targetRow === 'front') cq.firstFrontPlayedThisRound[seatId] = true;
  if (targetRow === 'back') cq.firstBackPlayedThisRound[seatId] = true;

  const techStats = computeSeatTechStats(cq, seatId);
  const cosmic = isCosmicFactionSet(state.factionsSnapshot);
  const mult = cosmic ? COSMIC_CONQUEST_MULT : 1;

  if ((cq.shopPendingFortress?.[seatId] ?? 0) > 0 && cq.shopPendingFortress) {
    cq.shopPendingFortress[seatId] -= 1;
    const fortArmor = cosmic ? 60 : 3;
    boardCard.armor = (boardCard.armor ?? 0) + fortArmor;
    boardCard.shield = true;
    boardCard.bonusHistory.push({
      label: `Toko: Benteng Zirah (+${fortArmor} Armor & Shield)`,
      delta: 0,
    });
  }

  // Territory Defender Bonus on first unit placed (+ tech defenderExtra)
  if (cq.defenderSeatId === seatId && !cq.defenderBonusApplied) {
    const defBonus = (cq.settings.defenderBonus + techStats.defenderExtra) * mult;
    if (defBonus > 0) {
      cq.defenderBonusApplied = true;
      boardCard.permanentBonus += defBonus;
      boardCard.bonusHistory.push({
        label: 'Tuan Rumah Wilayah',
        delta: defBonus,
      });
    }
  }

  if (isFirst) {
    if (techStats.firstUnitPower > 0) {
      const pGain = techStats.firstUnitPower * mult;
      boardCard.permanentBonus += pGain;
      boardCard.bonusHistory.push({
        label: 'Teknologi Faksi/Event (Unit Awal)',
        delta: pGain,
      });
    }
    if (techStats.firstUnitArmor > 0) {
      const aGain = techStats.firstUnitArmor * mult;
      boardCard.armor = (boardCard.armor ?? 0) + aGain;
      boardCard.bonusHistory.push({
        label: `Teknologi Zirah (+${aGain} Armor)`,
        delta: 0,
      });
    }
    if (techStats.firstUnitShield && !boardCard.shield) {
      boardCard.shield = true;
      boardCard.bonusHistory.push({
        label: 'Teknologi Perisai Awal (Shield)',
        delta: 0,
      });
    }
    if (cq.environmentEvent?.effectKind === 'global_buff') {
      const evBuff = Math.max(1, cq.environmentEvent.effectValue ?? 2) * mult;
      boardCard.permanentBonus += evBuff;
      boardCard.bonusHistory.push({ label: cq.environmentEvent.name, delta: evBuff });
    } else if (cq.environmentEvent?.effectKind === 'global_damage') {
      const evDmg = Math.max(1, cq.environmentEvent.effectValue ?? 2) * mult;
      if (boardCard.shield) {
        boardCard.shield = false;
        boardCard.bonusHistory.push({ label: `${cq.environmentEvent.name} (Ditahan Shield)`, delta: 0 });
      } else {
        const arm = Math.max(0, boardCard.armor ?? 0);
        const abs = Math.min(arm, evDmg);
        const lost = evDmg - abs;
        boardCard.armor = arm - abs;
        if (lost > 0) {
          boardCard.permanentBonus -= lost;
          boardCard.bonusHistory.push({ label: cq.environmentEvent.name, delta: -lost });
        }
      }
    }
  }

  if (isFirstFront && techStats.firstFrontPower > 0) {
    const fGain = techStats.firstFrontPower * mult;
    boardCard.permanentBonus += fGain;
    boardCard.bonusHistory.push({
      label: 'Teknologi Baris Depan',
      delta: fGain,
    });
  }

  if (isFirstBack) {
    if (techStats.firstBackPower > 0) {
      const bGain = techStats.firstBackPower * mult;
      boardCard.permanentBonus += bGain;
      boardCard.bonusHistory.push({
        label: 'Teknologi Baris Belakang',
        delta: bGain,
      });
    }
    if (techStats.firstBackOverloadImmune && !boardCard.overloadImmune) {
      boardCard.overloadImmune = true;
      boardCard.bonusHistory.push({
        label: 'Kebal Overload (Teknologi)',
        delta: 0,
      });
    }
  }

  const owned = cq.territories.filter((t) => t.ownerSeatId === seatId);
  const armorTerritories = owned.filter((t) => t.passive === 'armor_first').length;
  if (isFirst && armorTerritories > 0) {
    const terrArmor = armorTerritories * mult;
    boardCard.armor = (boardCard.armor ?? 0) + terrArmor;
    boardCard.bonusHistory.push({
      label: `Pasif Zirah (+${terrArmor} Armor)`,
      delta: 0,
    });
  }

  if (
    isFirst &&
    owned.some((t) => t.passive === 'spy_bounty') &&
    ((cardDef.orderEffect && cardDef.orderEffect !== 'none') ||
      (cardDef.deathwishEffect && cardDef.deathwishEffect !== 'none') ||
      cardDef.effect === 'spy_draw')
  ) {
    const tacGain = 2 * mult;
    boardCard.permanentBonus += tacGain;
    boardCard.bonusHistory.push({ label: 'Pasif Taktis Wilayah', delta: tacGain });
  }

  const buffs = cq.activeTechBuffs[seatId] ?? [];
  if (isFirst && buffs.includes('royal_armor')) {
    const royalArm = 2 * mult;
    boardCard.armor = (boardCard.armor ?? 0) + royalArm;
    boardCard.shield = true;
    boardCard.bonusHistory.push({ label: `Teknologi: Zirah Kerajaan (+${royalArm} Armor)`, delta: 0 });
  }
  if (isFirst && cq.defenderSeatId === seatId && buffs.includes('capital_shield')) {
    const capGain = 3 * mult;
    boardCard.permanentBonus += capGain;
    boardCard.bonusHistory.push({ label: 'Teknologi: Benteng Tuan Rumah', delta: capGain });
  }
  const sabIdx = buffs.indexOf('sabotage_strike');
  if (sabIdx !== -1) {
    const rivals = getActiveConquestSeats(state).filter((id) => id !== seatId);
    let bestTarget: {
      seatId: string;
      row: BoardRowKey;
      card: BoardCard;
      index: number;
    } | null = null;
    let bestScore = -1;
    for (const rId of rivals) {
      for (const rowKey of ['front', 'back'] as BoardRowKey[]) {
        const arr = state.board[rId]?.[rowKey] ?? [];
        for (let idx = 0; idx < arr.length; idx++) {
          const c = arr[idx];
          if (c.faceDown || c.immune) continue;
          const sc = c.power + c.permanentBonus + c.revealBonus;
          if (sc > bestScore) {
            bestScore = sc;
            bestTarget = { seatId: rId, row: rowKey, card: c, index: idx };
          }
        }
      }
    }
    if (bestTarget) {
      buffs.splice(sabIdx, 1);
      const sabDmg = 2 * mult;
      if (applySabotageDamage) {
        applySabotageDamage(
          bestTarget.seatId,
          bestTarget.row,
          bestTarget.card,
          bestTarget.index,
          sabDmg,
          'Sabotase Teknologi'
        );
      } else if (bestTarget.card.shield) {
        bestTarget.card.shield = false;
        bestTarget.card.bonusHistory.push({ label: 'Sabotase Teknologi (Ditahan Shield)', delta: 0 });
      } else {
        const arm = Math.max(0, bestTarget.card.armor ?? 0);
        const absorbed = Math.min(arm, sabDmg);
        const lost = sabDmg - absorbed;
        bestTarget.card.armor = arm - absorbed;
        if (lost > 0) {
          bestTarget.card.permanentBonus -= lost;
          bestTarget.card.bonusHistory.push({ label: 'Sabotase Teknologi', delta: -lost });
        }
      }
    }
  }
  void rng;
}

export function damageGoblinBoss(
  state: ServerGameState,
  seatId: string,
  baseDamage: number,
  sourceName: string,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): { dealt: number; defeatedNow: boolean; rewardText: string } {
  const cq = state.conquest;
  const raid = cq?.goblinRaid;
  if (!cq || !raid || !raid.active || raid.defeated) {
    return { dealt: 0, defeatedNow: false, rewardText: '' };
  }

  const cosmic = isCosmicFactionSet(state.factionsSnapshot);
  const mult = cosmic ? COSMIC_CONQUEST_MULT : 1;
  const hasHunter = (cq.activeTechBuffs[seatId] ?? []).includes('goblin_hunter');
  const techStats = computeSeatTechStats(cq, seatId);
  const dealt =
    Math.max(1, baseDamage) + (hasHunter ? 2 * mult : 0) + techStats.goblinBonusDmg * mult;
  raid.bossHp = Math.max(0, raid.bossHp - dealt);
  raid.damageBySeat[seatId] = (raid.damageBySeat[seatId] ?? 0) + dealt;

  // Anti-freerider balance: damaging Goblin Boss lowers its Threat and grants an immediate tempo buff
  const threatDrop = Math.max(1, Math.ceil(dealt / 2));
  raid.threatScore = Math.max(cosmic ? 100 : 4, raid.threatScore - threatDrop);
  const strikeBuff = (hasHunter ? 2 : 1) * mult;
  let strikeAlly: BoardCard | null = null;
  let strikeBestVal = -1;
  for (const rk of ['front', 'back'] as BoardRowKey[]) {
    for (const u of state.board[seatId]?.[rk] ?? []) {
      if (!u.faceDown && u.power + u.permanentBonus > strikeBestVal) {
        strikeBestVal = u.power + u.permanentBonus;
        strikeAlly = u;
      }
    }
  }
  if (strikeAlly) {
    strikeAlly.permanentBonus += strikeBuff;
    strikeAlly.bonusHistory.push({ label: 'Serangan Goblin Boss', delta: strikeBuff });
  }

  const bossLabel = raid.bossName ?? 'Goblin Boss';

  if (raid.bossHp > 0) {
    return {
      dealt,
      defeatedNow: false,
      rewardText: `${bossLabel} -${dealt} HP (sisa ${raid.bossHp}/${raid.maxHp}, Ancaman → ${raid.threatScore})${strikeAlly ? ` • Unit +${strikeBuff}` : ''}.`,
    };
  }

  raid.defeated = true;
  let spoilsSeat = seatId;
  let maxDmg = -1;
  for (const [sId, d] of Object.entries(raid.damageBySeat)) {
    if (d > maxDmg && !isSeatEliminated(state, sId)) {
      maxDmg = d;
      spoilsSeat = sId;
    }
  }
  raid.spoilsWinnerSeatId = spoilsSeat;

  const winner = state.players[spoilsSeat];
  const allUnits: CardDefinition[] = [];
  for (const f of Object.values(state.factionsSnapshot)) {
    if (f.id === 'npc_goblin_horde' || f.cards.length < MIN_DECK_SIZE) continue;
    for (const c of f.cards) {
      if (
        c.type === 'unit' &&
        !isRitualOnlyCard(c) &&
        !isThereIsNoGodCard(c) &&
        !c.conquestOnly
      ) {
        allUnits.push(c);
      }
    }
  }
  if (winner && allUnits.length > 0) {
    const gift = allUnits[Math.floor(rng() * allUnits.length)];
    winner.hand.push({
      uid: `gob_spoils_${Date.now()}_${Math.floor(rng() * 1000)}`,
      cardId: gift.id,
    });
  }
  // Buff strongest unit of spoils winner (+spoilsBuff, +2 extra if goblin_hunter, scaled in Cosmic)
  let topAlly: BoardCard | null = null;
  let topVal = -1;
  for (const rk of ['front', 'back'] as BoardRowKey[]) {
    for (const u of state.board[spoilsSeat]?.[rk] ?? []) {
      if (!u.faceDown && u.power + u.permanentBonus > topVal) {
        topVal = u.power + u.permanentBonus;
        topAlly = u;
      }
    }
  }
  const buffAmt =
    ((raid.spoilsBuff ?? 3) +
      ((cq.activeTechBuffs[spoilsSeat] ?? []).includes('goblin_hunter') ? 2 : 0)) *
    mult;
  if (topAlly) {
    topAlly.permanentBonus += buffAmt;
    topAlly.bonusHistory.push({ label: `Jarahan ${bossLabel}`, delta: buffAmt });
  }

  emitEvent({
    id: `evt_${Date.now()}_gobwin`,
    timestamp: Date.now(),
    actorSeatId: spoilsSeat,
    kind: 'goblin_raid',
    title: `${bossLabel} Tumbang!`,
    subtitle: `${winner?.name ?? 'Lord'} merebut Jarahan (+1 kartu acak & +${buffAmt} poin)!`,
  });

  return {
    dealt,
    defeatedNow: true,
    rewardText: `${bossLabel} tumbang! ${winner?.name ?? 'Anda'} merebut Jarahan!`,
  };
}

function buildDynamicNpcBoardCard(
  state: ServerGameState,
  victimId: string,
  npcId: string | undefined,
  rng: () => number,
  label: string
): BoardCard {
  const npcs = state.conquest ? getEffectiveCustomNpcs(state.conquest.settings) : [GOBLIN_RAIDER_CARD];
  const def = npcs.find((n) => n.id === npcId) ?? npcs[0] ?? GOBLIN_RAIDER_CARD;
  return {
    uid: `gob_npc_${Date.now()}_${Math.floor(rng() * 10000)}`,
    cardId: def.id,
    factionId: 'npc_goblin_horde',
    ownerSeatId: victimId,
    faceDown: false,
    claim: null,
    power: def.power,
    element: def.element,
    permanentBonus: 0,
    revealBonus: 0,
    armor: def.armor ?? 0,
    shield: Boolean(def.shield),
    overloadImmune: Boolean(def.overloadImmune),
    taunt: Boolean(def.taunt),
    tempPower: Math.max(0, Math.floor(def.tempPower ?? 0)),
    bonusHistory: [{ label, delta: 0 }],
  };
}

function hitUnitWithDamage(
  unit: BoardCard,
  amount: number,
  label: string
): void {
  if (unit.shield) {
    unit.shield = false;
    unit.bonusHistory.push({ label: `${label} (Ditahan Shield)`, delta: 0 });
    return;
  }
  const tp = Math.max(0, unit.tempPower ?? 0);
  const tpAbsorbed = Math.min(tp, amount);
  unit.tempPower = tp - tpAbsorbed;
  const afterTp = amount - tpAbsorbed;
  const arm = Math.max(0, unit.armor ?? 0);
  const absorbed = Math.min(arm, afterTp);
  const lost = afterTp - absorbed;
  unit.armor = arm - absorbed;
  if (lost > 0) {
    unit.permanentBonus -= lost;
    unit.bonusHistory.push({ label, delta: -lost });
  }
}

function findStrongestOnBoard(
  board: ServerGameState['board'][string] | undefined
): BoardCard | null {
  let strongest: BoardCard | null = null;
  let bestScore = -1;
  for (const r of ['front', 'back'] as BoardRowKey[]) {
    for (const u of board?.[r] ?? []) {
      if (u.faceDown) continue;
      const sc = u.power + u.permanentBonus;
      if (sc > bestScore) {
        bestScore = sc;
        strongest = u;
      }
    }
  }
  return strongest;
}

export function tickGoblinAfterFullCycle(
  state: ServerGameState,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): void {
  const cq = state.conquest;
  const raid = cq?.goblinRaid;
  if (!cq || !raid || !raid.active || raid.defeated) return;

  const activeLords = getActiveConquestSeats(state);
  if (activeLords.length === 0) return;

  cq.turnCycleCount += 1;
  if (cq.turnCycleCount % activeLords.length !== 0) return;

  const bossLabel = raid.bossName ?? 'Goblin Boss';
  const cosmic = isCosmicFactionSet(state.factionsSnapshot);
  const threatGain = Math.max(0, raid.threatPerCycle ?? 2);
  raid.threatScore += threatGain;
  const ability = raid.attackAbility ?? 'damage_strongest';
  if (ability === 'drain_all') {
    const drainAmt = cosmic
      ? Math.max(25, raid.raidDamage)
      : Math.max(1, Math.min(2, raid.raidDamage));
    let hitCount = 0;
    for (const lId of activeLords) {
      const target = findStrongestOnBoard(state.board[lId]);
      if (target) {
        hitUnitWithDamage(target, drainAmt, bossLabel);
        hitCount += 1;
      }
    }
    emitEvent({
      id: `evt_${Date.now()}_gobdrain`,
      timestamp: Date.now(),
      actorSeatId: '',
      kind: 'goblin_raid',
      title: `Gelombang ${bossLabel}!`,
      subtitle: `Menghantam ${hitCount} unit terkuat di meja (-${drainAmt}); Ancaman kini ${raid.threatScore}.`,
    });
    return;
  }

  const candidates = activeLords.filter((id) => !state.players[id]?.passed);
  const pool = candidates.length > 0 ? candidates : activeLords;
  const victimId = pool[Math.floor(rng() * pool.length)];
  raid.lastVictimSeatId = victimId;
  const victimBoard = state.board[victimId];
  const victimName = state.players[victimId]?.name ?? 'Lord';
  const strongest = findStrongestOnBoard(victimBoard);

  if (ability === 'corrosion_front' && victimBoard) {
    victimBoard.weather.front = { type: 'corrosion', turnsLeft: null };
    if (strongest) {
      hitUnitWithDamage(strongest, Math.max(1, raid.raidDamage), bossLabel);
    }
    emitEvent({
      id: `evt_${Date.now()}_gobcorr`,
      timestamp: Date.now(),
      actorSeatId: victimId,
      kind: 'goblin_raid',
      title: `${bossLabel} Menyebar Korosi ke ${victimName}!`,
      subtitle: `Baris Depan terkorosi (-${cosmic ? 45 : 1}/giliran) • Ancaman kini ${raid.threatScore}.`,
      highlightCardUid: strongest?.uid,
    });
    return;
  }

  const rowLimit = state.eternalLoop?.active
    ? Number.POSITIVE_INFINITY
    : MAX_ROW_CARDS;
  if (
    ability === 'infiltrate_npc' &&
    victimBoard &&
    victimBoard.front.length < rowLimit
  ) {
    const npcCard = buildDynamicNpcBoardCard(
      state,
      victimId,
      raid.spawnNpcId,
      rng,
      `Penyusup ${bossLabel}`
    );
    victimBoard.front.push(npcCard);
    emitEvent({
      id: `evt_${Date.now()}_gobspawn`,
      timestamp: Date.now(),
      actorSeatId: victimId,
      kind: 'goblin_raid',
      title: `${bossLabel} Menyusupkan NPC ke ${victimName}!`,
      subtitle: `Mengambil 1 slot baris depan; Ancaman kini ${raid.threatScore}.`,
      highlightCardUid: npcCard.uid,
    });
    return;
  }

  if (strongest) {
    hitUnitWithDamage(strongest, raid.raidDamage, `Serangan ${bossLabel}`);
    emitEvent({
      id: `evt_${Date.now()}_gobatk`,
      timestamp: Date.now(),
      actorSeatId: victimId,
      kind: 'goblin_raid',
      title: `${bossLabel} Menyerbu ${victimName}!`,
      subtitle: `Unit terkuat diserang -${raid.raidDamage}; Ancaman naik ke ${raid.threatScore}.`,
      highlightCardUid: strongest.uid,
    });
  } else if (victimBoard && victimBoard.front.length < rowLimit) {
    const goblinCard = buildDynamicNpcBoardCard(
      state,
      victimId,
      raid.spawnNpcId,
      rng,
      `Penyusup ${bossLabel}`
    );
    victimBoard.front.push(goblinCard);
    emitEvent({
      id: `evt_${Date.now()}_gobspawn`,
      timestamp: Date.now(),
      actorSeatId: victimId,
      kind: 'goblin_raid',
      title: `${bossLabel} Menyusup ke ${victimName}!`,
      subtitle: `Mengambil 1 slot baris; Ancaman kini ${raid.threatScore}.`,
      highlightCardUid: goblinCard.uid,
    });
  }
}

export function computeConquestSeatScore(
  state: ServerGameState,
  seatId: string
): number {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return 0;
  return computeConquestSeatBreakdown(
    seatBoard,
    state.arena,
    state.config.mechanics,
    state.conquest,
    seatId,
    isCosmicFactionSet(state.factionsSnapshot)
  ).total;
}

export function resolveConquestRound(
  state: ServerGameState,
  emitEvent: (evt: GameEvent) => void
): void {
  const cq = state.conquest;
  if (!cq) return;

  // Reveal all face-down Phantoms
  const revealedPhantoms = [];
  for (const seatId of state.turnOrder) {
    const seatBoard = state.board[seatId];
    for (const row of ['front', 'back'] as BoardRowKey[]) {
      for (const card of seatBoard[row]) {
        if (card.faceDown) {
          card.faceDown = false;
          revealedPhantoms.push({
            uid: card.uid,
            ownerSeatId: card.ownerSeatId,
            cardId: card.cardId,
            factionId: card.factionId,
            row,
            claim: card.claim ?? 'light',
          });
        }
      }
    }
  }

  const activeLords = getActiveConquestSeats(state);
  const scores: Record<string, number> = {};
  let bestScore = -1;
  let winners: string[] = [];

  for (const seatId of state.turnOrder) {
    if (isSeatEliminated(state, seatId)) {
      scores[seatId] = 0;
      continue;
    }
    const sc = computeConquestSeatScore(state, seatId);
    scores[seatId] = sc;
    if (sc > bestScore) {
      bestScore = sc;
      winners = [seatId];
    } else if (sc === bestScore) {
      winners.push(seatId);
    }
  }

  const raid = cq.goblinRaid;
  const goblinStoleTerritory =
    Boolean(raid && raid.active && !raid.defeated && raid.threatScore > bestScore);

  const contested = cq.territories.find((t) => t.id === cq.contestedTerritoryId);
  let roundWinner: string | 'draw' = winners.length === 1 ? winners[0] : 'draw';

  if (contested) {
    if (goblinStoleTerritory) {
      contested.ownerSeatId = null;
      roundWinner = 'draw';
    } else if (roundWinner !== 'draw') {
      contested.ownerSeatId = roundWinner;
      state.players[roundWinner].gems = countOwnedTerritories(cq, roundWinner);
    }
  }

  // Sync gems = total owned territories for every player
  for (const seatId of state.turnOrder) {
    const ownedCount = countOwnedTerritories(cq, seatId);
    state.players[seatId].gems = ownedCount;
    if (ownedCount === 0 && !cq.eliminatedSeats.includes(seatId)) {
      cq.eliminatedSeats.push(seatId);
    }
  }

  // Award Tech Points (+1 base, +2 winner) & Event Random Tech Stats for surviving Lords
  if (cq.settings.techTreeEnabled !== false) {
    cq.techPoints ??= {};
    cq.eventTechStats ??= {};
    const evt = cq.environmentEvent;
    const builtInReward = evt
      ? EVENT_TECH_STAT_REWARDS[evt.type as EnvironmentEventType]
      : null;
    for (const seatId of state.turnOrder) {
      if (isSeatEliminated(state, seatId)) continue;
      const isChamp =
        seatId === roundWinner || seatId === cq.goblinRaid?.spoilsWinnerSeatId;
      let tpGain = seatId === roundWinner ? 2 : 1;
      if (evt) {
        const chosenReward = isChamp
          ? evt.enhancedReward ?? builtInReward?.enhanced
          : evt.baseReward ?? builtInReward?.base;
        if (chosenReward) {
          tpGain += chosenReward.stats.bonusTechPoints ?? 0;
          cq.eventTechStats[seatId] = [
            ...(cq.eventTechStats[seatId] ?? []),
            {
              id: `evtech_r${state.round}_${seatId}_${evt.type}`,
              round: state.round,
              eventType: evt.type,
              eventName: evt.name,
              title: chosenReward.title,
              summary: chosenReward.summary,
              enhanced: isChamp,
              stats: { ...chosenReward.stats },
            },
          ];
        }
      }
      cq.techPoints[seatId] = (cq.techPoints[seatId] ?? 0) + tpGain;
    }
  }

  // Award War Gold at round end (+2/territory min 2, +2 round winner, +2 Boss slayer)
  cq.gold ??= {};
  for (const seatId of state.turnOrder) {
    if (isSeatEliminated(state, seatId)) continue;
    const ownedCnt = countOwnedTerritories(cq, seatId);
    const baseGold = Math.max(2, ownedCnt * 2);
    const winGold = seatId === roundWinner ? 2 : 0;
    const bossGold = seatId === cq.goblinRaid?.spoilsWinnerSeatId ? 2 : 0;
    if (state.config.isPractice) {
      cq.gold[seatId] = 99999;
    } else {
      cq.gold[seatId] = (cq.gold[seatId] ?? 0) + baseGold + winGold + bossGold;
    }
  }

  const remaining = getActiveConquestSeats(state);
  const maxRounds = state.config.maxRounds ?? cq.settings.defaultMaxRounds;

  const nextScars: Record<string, Record<BoardRowKey, ElementType | null>> = {};
  for (const seatId of state.turnOrder) {
    nextScars[seatId] = { front: null, back: null };
    if (
      state.config.mechanics.scars &&
      state.round < maxRounds &&
      !isSeatEliminated(state, seatId)
    ) {
      for (const row of ['front', 'back'] as BoardRowKey[]) {
        let bestCard: BoardCard | null = null;
        let bestVal = -Infinity;
        for (const c of state.board[seatId]?.[row] ?? []) {
          if (c.faceDown) continue;
          const sc = c.power + c.permanentBonus + c.revealBonus;
          if (sc > bestVal) {
            bestVal = sc;
            bestCard = c;
          }
        }
        nextScars[seatId][row] = bestCard ? bestCard.element : null;
      }
    }
  }

  state.roundHistory.push({
    round: state.round,
    arena: state.arena,
    scores,
    winnerSeatId: roundWinner,
    revealedPhantoms,
    nextScars,
  });

  state.activeSeatId = null;

  const roundDur = state.roundStartTime
    ? Math.max(1000, Date.now() - state.roundStartTime)
    : 30_000;
  const roundScores = state.turnOrder.map((sId) => ({
    seatId: sId,
    factionId: state.players[sId]?.factionId ?? '',
    score: scores[sId] ?? 0,
    round: state.round,
  }));
  telemetryStore.recordRoundEnd(roundDur, roundScores);
  state.roundStartTime = Date.now();

  if (remaining.length <= 1 || state.round >= maxRounds) {
    let topTerr = -1;
    let topFinalScore = -1;
    let champCandidates: string[] = [];
    for (const sId of remaining.length > 0 ? remaining : activeLords) {
      const terrCount = countOwnedTerritories(cq, sId);
      const sc = scores[sId] ?? 0;
      if (
        terrCount > topTerr ||
        (terrCount === topTerr && sc > topFinalScore)
      ) {
        topTerr = terrCount;
        topFinalScore = sc;
        champCandidates = [sId];
      } else if (terrCount === topTerr && sc === topFinalScore) {
        champCandidates.push(sId);
      }
    }
    state.winnerSeatId =
      champCandidates.length === 1 ? champCandidates[0] : 'draw';
    state.phase = 'match_over';
    state.phaseDeadline = null;

    const matchDur = state.matchStartTime
      ? Math.max(1000, Date.now() - state.matchStartTime)
      : 60_000;
    const playerFactionMap: Record<string, string> = {};
    for (const sId of state.turnOrder) {
      const p = state.players[sId];
      if (p?.factionId) playerFactionMap[sId] = p.factionId;
    }
    telemetryStore.recordMatchEnd(state.winnerSeatId, playerFactionMap, matchDur);

    emitEvent({
      id: `evt_${Date.now()}_cqend`,
      timestamp: Date.now(),
      actorSeatId: state.winnerSeatId === 'draw' ? '' : state.winnerSeatId,
      kind: 'round_end',
      title:
        state.winnerSeatId === 'draw'
          ? 'Perang Lord Berakhir Seri!'
          : `Lord ${state.players[state.winnerSeatId]?.name ?? ''} Menguasai Peta!`,
      subtitle:
        remaining.length <= 1
          ? 'Seluruh rival telah tereliminasi.'
          : `Menguasai ${topTerr} wilayah setelah ${state.round} ronde.`,
    });
    return;
  }

  cq.cardSharesUsedThisRound ??= {};
  cq.shopRoundBonus ??= {};
  cq.shopPendingFortress ??= {};
  cq.shopTomeBoughtThisRound ??= {};
  for (const seatId of state.turnOrder) {
    cq.cardSharesUsedThisRound[seatId] = 0;
    cq.shopRoundBonus[seatId] = 0;
    cq.shopPendingFortress[seatId] = 0;
    cq.shopTomeBoughtThisRound[seatId] = false;
  }

  state.phase = 'round_summary';
  state.phaseDeadline = null;
  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    p.roundContinueReady = p.isBot || isSeatEliminated(state, seatId);
  }

  emitEvent({
    id: `evt_${Date.now()}_cqsum`,
    timestamp: Date.now(),
    actorSeatId: roundWinner === 'draw' ? '' : roundWinner,
    kind: 'territory_capture',
    title: goblinStoleTerritory
      ? `Goblin Merusak ${contested?.name ?? 'Wilayah'}!`
      : roundWinner === 'draw'
        ? `Ronde ${state.round} Seri — Wilayah Tetap`
        : `${state.players[roundWinner]?.name ?? 'Lord'} Merebut ${contested?.name ?? 'Wilayah'}!`,
    subtitle:
      goblinStoleTerritory
        ? `Ancaman Goblin (${raid?.threatScore}) melebihi semua Lord — wilayah menjadi netral!`
        : 'Waktu istirahat (Break) — buka Toko/Teknologi atau klik Siap Lanjut.',
  });
}

export function startTechDraftPhase(
  state: ServerGameState,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void,
  recordDiscardFn: (p: ServerPlayerState, c: { uid: string; cardId: string }) => void
): void {
  const cq = state.conquest;
  if (!cq || state.phase !== 'round_summary') return;

  const lastRound = state.roundHistory[state.roundHistory.length - 1];
  state.round += 1;
  state.cosmicAnomaly =
    state.config.isPractice && state.config.forcedCosmicAnomaly
      ? state.config.forcedCosmicAnomaly
      : isCosmicFactionSet(state.factionsSnapshot)
        ? pickRandomCosmicAnomaly(rng)
        : null;
  state.eternalLoop = null;
  state.phase = 'tech_draft';
  state.phaseDeadline = null;
  cq.techOffers = {};
  cq.techPicked = {};

  for (const seatId of state.turnOrder) {
    const player = state.players[seatId];
    const eliminated = isSeatEliminated(state, seatId);
    player.passed = eliminated;
    player.phantomUsedThisRound = false;
    player.leaderUsedThisRound = false;
    player.overclockActiveThisTurn = false;
    player.actionsRemainingThisTurn = 1;
    player.roundContinueReady = false;
    cq.activeTechBuffs[seatId] = [];

    if (!eliminated) {
      const baseDraw = state.config.allOfOne ? ALL_OF_ONE_ROUND_DRAW : 2;
      const drawCount = Math.max(0, baseDraw - player.chronoDebt);
      player.chronoDebt = 0;
      drawCardsWithRecycle(player, drawCount, rng);

      const enabled = shuffleLocal(cq.settings.enabledTechs, rng);
      const offers: TechChoiceOption[] = enabled
        .map((id) => TECH_CATALOG[id])
        .filter((opt): opt is TechChoiceOption => Boolean(opt))
        .slice(0, 3);
      cq.techOffers[seatId] = offers;
      cq.techPicked[seatId] = null;
    } else {
      cq.techOffers[seatId] = [];
      cq.techPicked[seatId] = null;
    }

    // Discard non-resilient board cards & preserve Resilient carryover
    const carryRow = (rowKey: BoardRowKey): BoardCard[] => {
      const prev = state.board[seatId]?.[rowKey] ?? [];
      const eligible = prev.filter(
        (c) =>
          (!c.faceDown && c.immortal) ||
          (!c.faceDown &&
            c.resilient &&
            !c.locked &&
            !isThereIsNoGodCard(c.cardId) &&
            c.cardId !== THE_NULL_CARD_ID)
      );
      const carriedSet = new Set(eligible.slice(0, MAX_ROW_CARDS).map((c) => c.uid));
      for (const c of prev) {
        if (
          !carriedSet.has(c.uid) &&
          c.cardId !== GOBLIN_RAIDER_CARD.id &&
          c.factionId !== 'npc_goblin_horde'
        ) {
          recordDiscardFn(player, c);
        }
      }
      return eligible.slice(0, MAX_ROW_CARDS).map((c) => {
        const defRes = findCardInFactions(
          state.factionsSnapshot,
          c.cardId,
          c.factionId
        );
        if (c.immortal) {
          return {
            ...c,
            revealBonus: 0,
            locked: false,
            orderReady: Boolean(defRes?.card.orderEffect && defRes.card.orderEffect !== 'none'),
            orderUsed: false,
            bounty: false,
            deathwishTriggered: false,
            armor: Math.max(c.armor ?? 0, Math.floor(defRes?.card.armor ?? 0)),
            shield: Boolean(defRes?.card.shield),
            overloadImmune: Boolean(defRes?.card.overloadImmune),
            chronoImmune: Boolean(defRes?.card.chronoImmune),
            immortal: true,
            repeatOrder: Boolean(c.repeatOrder || defRes?.card.repeatOrder),
            adaptive: Boolean(c.adaptive || defRes?.card.adaptive),
            taunt: Boolean(defRes?.card.taunt),
            tempPower: Math.max(c.tempPower ?? 0, Math.floor(defRes?.card.tempPower ?? 0)),
            bonusHistory: [
              ...c.bonusHistory,
              { label: 'Abadi (Immortal — Lintas Ronde)', delta: 0 },
            ],
          };
        }
        return {
          ...c,
          permanentBonus: 0,
          revealBonus: 0,
          resilient: false,
          locked: false,
          orderReady: false,
          orderUsed: false,
          bounty: false,
          deathwishTriggered: false,
          armor: Math.max(0, Math.floor(defRes?.card.armor ?? 0)),
          shield: Boolean(defRes?.card.shield),
          overloadImmune: Boolean(defRes?.card.overloadImmune),
          chronoImmune: Boolean(defRes?.card.chronoImmune),
          taunt: Boolean(defRes?.card.taunt),
          tempPower: Math.max(0, Math.floor(defRes?.card.tempPower ?? 0)),
          bonusHistory: [{ label: 'Bertahan (Resilient)', delta: 0 }],
        };
      });
    };

    const forcedWeatherForSeat =
      state.config.isPractice && state.config.forcedWeather
        ? {
            front: { type: state.config.forcedWeather, turnsLeft: null },
            back: { type: state.config.forcedWeather, turnsLeft: null },
          }
        : { front: null, back: null };

    state.board[seatId] = {
      front: carryRow('front'),
      back: carryRow('back'),
      weather: forcedWeatherForSeat,
      scars:
        state.config.mechanics.scars && !eliminated
          ? { ...(lastRound?.nextScars[seatId] ?? { front: null, back: null }) }
          : { front: null, back: null },
    };
  }

  emitEvent({
    id: `evt_${Date.now()}_tech`,
    timestamp: Date.now(),
    actorSeatId: '',
    kind: 'tech_pick',
    title: `Dekrit Teknologi — Ronde ${state.round}`,
    subtitle: 'Pilih 1 dari 3 Teknologi / Rampasan sebelum Dewan Wilayah dibuka.',
  });

  // === Round 5 Guaranteed There is No God Injection (Conquest mode toggle ON) ===
  if (
    state.round === 5 &&
    Boolean(state.config.enableThereIsNoGod) &&
    !state.thereIsNoGodUsedInMatch
  ) {
    const hasTng = Object.values(state.players).some(
      (p) =>
        p.hand.some((c) => isThereIsNoGodCard(c.cardId)) ||
        p.deck.some((c) => isThereIsNoGodCard(c.cardId)) ||
        p.discardPile.some((c) => isThereIsNoGodCard(c.cardId))
    );
    if (!hasTng) {
      const activeSeats = state.turnOrder.filter(
        (s) => !isSeatEliminated(state, s)
      );
      const targetSeat =
        activeSeats.length > 0
          ? activeSeats[Math.floor(rng() * activeSeats.length)]
          : state.turnOrder[0];
      const targetPlayer = targetSeat ? state.players[targetSeat] : null;
      if (targetSeat && targetPlayer) {
        const tngInst: CardInstance = {
          uid: `${targetSeat}_r5_tng_${Date.now()}`,
          cardId: THERE_IS_NO_GOD_CARD_ID,
        };
        targetPlayer.hand.push(tngInst);
        emitEvent({
          id: `evt_${Date.now()}_tng_r5`,
          timestamp: Date.now(),
          actorSeatId: targetSeat,
          kind: 'system',
          title: '✦ KEBANGKITAN TERLARANG: THERE IS NO GOD (RONDE 5)! ✦',
          subtitle: `Kegelapan mutlak terbangun — kartu 'There is No God' muncul di tangan ${targetPlayer.name}!`,
        });
      }
    }
  }

  // If no technologies are available for any active seat, skip Tech Draft straight to Council Vote
  const activeSeatsForTech = getActiveConquestSeats(state);
  if (
    activeSeatsForTech.length === 0 ||
    activeSeatsForTech.every((sId) => (cq.techOffers[sId]?.length ?? 0) === 0)
  ) {
    startCouncilVotePhase(state, emitEvent);
  }
}

function grantRandomFactionCard(
  state: ServerGameState,
  seatId: string,
  fromRivalsOnly: boolean,
  rng: () => number
): CardDefinition | null {
  const player = state.players[seatId];
  if (!player) return null;
  const rivalFactions = new Set(
    getActiveConquestSeats(state)
      .filter((id) => id !== seatId)
      .map((id) => state.players[id]?.factionId)
      .filter(Boolean)
  );
  const candidates: CardDefinition[] = [];
  for (const f of Object.values(state.factionsSnapshot)) {
    if (f.id === 'npc_goblin_horde' || f.cards.length < MIN_DECK_SIZE) continue;
    if (fromRivalsOnly && rivalFactions.size > 0 && !rivalFactions.has(f.id)) {
      continue;
    }
    for (const c of f.cards) {
      if (
        c.type === 'unit' &&
        !isRitualOnlyCard(c) &&
        !isThereIsNoGodCard(c) &&
        !c.conquestOnly
      ) {
        candidates.push(c);
      }
    }
  }
  if (candidates.length === 0) return null;
  const picked = candidates[Math.floor(rng() * candidates.length)];
  const inst: CardInstance = {
    uid: `tech_${seatId}_${Date.now()}_${Math.floor(rng() * 10000)}`,
    cardId: picked.id,
  };
  player.hand.push(inst);
  return picked;
}

export function pickRoundTech(
  state: ServerGameState,
  seatId: string,
  techId: TechCardId,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): boolean {
  const cq = state.conquest;
  if (!cq || state.phase !== 'tech_draft') return false;
  if (isSeatEliminated(state, seatId)) return false;
  if (cq.techPicked[seatId]) return false;

  const offered = cq.techOffers[seatId] ?? [];
  const chosen =
    offered.find((o) => o.id === techId) ?? offered[0];
  if (!chosen) return false;

  cq.techPicked[seatId] = chosen.id;
  cq.activeTechBuffs[seatId] = [...(cq.activeTechBuffs[seatId] ?? []), chosen.id];

  const player = state.players[seatId];
  if (chosen.id === 'steal_enemy_card') {
    grantRandomFactionCard(state, seatId, true, rng);
  } else if (chosen.id === 'wildcard_recruit') {
    grantRandomFactionCard(state, seatId, false, rng);
  } else if (chosen.id === 'extra_supply' && player) {
    drawCardsWithRecycle(player, 2, rng);
  }

  const active = getActiveConquestSeats(state);
  if (active.every((id) => Boolean(cq.techPicked[id]))) {
    startCouncilVotePhase(state, emitEvent);
  }
  return true;
}

export function forceFinishTechDraft(
  state: ServerGameState,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void
): void {
  const cq = state.conquest;
  if (!cq || state.phase !== 'tech_draft') return;
  for (const seatId of getActiveConquestSeats(state)) {
    if (!cq.techPicked[seatId]) {
      const firstOffer = cq.techOffers[seatId]?.[0];
      if (firstOffer) {
        pickRoundTech(state, seatId, firstOffer.id, rng, emitEvent);
      }
    }
  }
  if (state.phase === 'tech_draft') {
    startCouncilVotePhase(state, emitEvent);
  }
}

export const MAX_SHARES_PER_ROUND = 1;
export const MAX_RECEIVER_HAND_SIZE = 10;

export function shareCardWithPlayer(
  state: ServerGameState,
  senderSeatId: string,
  targetSeatId: string,
  cardUid: string,
  emitEvent: (evt: GameEvent) => void
): { ok: boolean; error?: string } {
  if (state.turnOrder.length <= 2 || !state.conquest) {
    return {
      ok: false,
      error: 'Berbagi kartu hanya tersedia jika bermain lebih dari 2 pemain.',
    };
  }
  const cq = state.conquest;
  if (state.phase !== 'playing' && state.phase !== 'council_vote') {
    return {
      ok: false,
      error:
        'Berbagi kartu hanya dapat dilakukan saat Dewan Wilayah atau Pertempuran.',
    };
  }
  if (!targetSeatId || targetSeatId === senderSeatId) {
    return { ok: false, error: 'Pilih Lord penerima yang valid.' };
  }

  const sender = state.players[senderSeatId];
  const receiver = state.players[targetSeatId];
  if (!sender || !receiver) {
    return { ok: false, error: 'Pemain tidak ditemukan.' };
  }
  if (
    isSeatEliminated(state, senderSeatId) ||
    isSeatEliminated(state, targetSeatId)
  ) {
    return {
      ok: false,
      error: 'Lord yang tereliminasi tidak dapat mengirim atau menerima kartu.',
    };
  }
  if (state.phase === 'playing') {
    if (sender.passed) {
      return { ok: false, error: 'Anda sudah Pass ronde ini.' };
    }
    if (receiver.passed) {
      return { ok: false, error: 'Lord tujuan sudah Pass ronde ini.' };
    }
  }

  const used = cq.cardSharesUsedThisRound?.[senderSeatId] ?? 0;
  if (used >= MAX_SHARES_PER_ROUND) {
    return {
      ok: false,
      error: `Kuota berbagi kartu ronde ini sudah habis (maks. ${MAX_SHARES_PER_ROUND}x per ronde).`,
    };
  }
  const maxReceiverHand = state.config.allOfOne ? 16 : MAX_RECEIVER_HAND_SIZE;
  if (receiver.hand.length >= maxReceiverHand) {
    return {
      ok: false,
      error: `Tangan Lord tujuan sudah penuh (maks. ${maxReceiverHand} kartu).`,
    };
  }

  const handIdx = sender.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx === -1) {
    return { ok: false, error: 'Kartu tidak ditemukan di tangan Anda.' };
  }

  const [cardInst] = sender.hand.splice(handIdx, 1);
  receiver.hand.push(cardInst);

  if (!cq.cardSharesUsedThisRound) cq.cardSharesUsedThisRound = {};
  cq.cardSharesUsedThisRound[senderSeatId] = used + 1;

  if (!cq.cardShareHistory) cq.cardShareHistory = [];
  const now = Date.now();
  const record: CardShareRecord = {
    id: `share_${now}_${Math.floor(Math.random() * 1000)}`,
    round: state.round,
    fromSeatId: senderSeatId,
    toSeatId: targetSeatId,
    cardId: cardInst.cardId,
    timestamp: now,
  };
  cq.cardShareHistory.push(record);
  if (cq.cardShareHistory.length > 20) {
    cq.cardShareHistory.splice(0, cq.cardShareHistory.length - 20);
  }

  const resolved = findCardInFactions(
    state.factionsSnapshot,
    cardInst.cardId,
    sender.factionId
  );
  const cardName = resolved?.card.name ?? '1 kartu';

  emitEvent({
    id: `evt_${now}_share_${Math.floor(Math.random() * 1000)}`,
    timestamp: now,
    actorSeatId: senderSeatId,
    targetSeatId,
    kind: 'card_share',
    title: 'Berbagi Kartu',
    subtitle: `${sender.name} berbagi 1 kartu rahasia ke ${receiver.name}.`,
    secretSubtitle: `${sender.name} mengirim ${cardName} ke ${receiver.name}.`,
    cardId: cardInst.cardId,
  });

  return { ok: true };
}

export function buyConquestShopItem(
  state: ServerGameState,
  seatId: string,
  itemId: ShopItemId,
  rng: () => number,
  emitEvent: (evt: GameEvent) => void,
  applyDamageToStrongestEnemy?: (
    actorSeatId: string,
    amount: number,
    label: string
  ) => string
): { ok: boolean; error?: string } {
  const cq = state.conquest;
  if (state.config.mode !== 'conquest' || !cq) {
    return {
      ok: false,
      error: 'Toko Wilayah hanya tersedia pada mode Perang Lord.',
    };
  }
  if (
    state.phase !== 'council_vote' &&
    state.phase !== 'playing' &&
    state.phase !== 'round_summary' &&
    state.phase !== 'tech_draft'
  ) {
    return { ok: false, error: 'Toko belum dapat dibuka pada fase ini.' };
  }
  const player = state.players[seatId];
  if (!player || isSeatEliminated(state, seatId)) {
    return {
      ok: false,
      error: 'Lord yang tereliminasi tidak dapat berbelanja di Toko.',
    };
  }

  const item = SHOP_CATALOG.find((i) => i.id === itemId);
  if (!item) {
    return { ok: false, error: 'Item toko tidak ditemukan.' };
  }
  if (item.battleOnly && state.phase !== 'playing') {
    return {
      ok: false,
      error: 'Item ini hanya dapat dibeli saat fase Pertempuran berlangsung.',
    };
  }
  if (item.oncePerRound && cq.shopTomeBoughtThisRound?.[seatId]) {
    return {
      ok: false,
      error: 'Kitab Riset Kuno hanya bisa dibeli 1x per ronde.',
    };
  }

  cq.gold ??= {};
  const currentGold = cq.gold[seatId] ?? 0;
  if (!state.config.isPractice && currentGold < item.cost) {
    return {
      ok: false,
      error: `Koin Perang tidak cukup (butuh ${item.cost}, tersisa ${currentGold}).`,
    };
  }

  if (state.config.isPractice) {
    cq.gold[seatId] = 99999;
  } else {
    cq.gold[seatId] = currentGold - item.cost;
  }
  let effectDetail = item.description;

  const cosmicShop = isCosmicFactionSet(state.factionsSnapshot);
  if (itemId === 'supply_draw') {
    const drawn = drawCardsWithRecycle(player, 2, rng);
    effectDetail = `Menarik +${drawn} kartu ke tangan.`;
  } else if (itemId === 'mercenary_recruit') {
    const elite: CardDefinition[] = [];
    const fallback: CardDefinition[] = [];
    for (const f of Object.values(state.factionsSnapshot)) {
      if (f.id === 'npc_goblin_horde' || f.cards.length === 0) continue;
      for (const c of f.cards) {
        if (
          c.type !== 'unit' ||
          isRitualOnlyCard(c) ||
          isThereIsNoGodCard(c) ||
          c.conquestOnly
        ) {
          continue;
        }
        fallback.push(c);
        if (
          c.rarity === 'mythic' ||
          c.rarity === 'legendary' ||
          c.rarity === 'epic'
        ) {
          elite.push(c);
        }
      }
    }
    const pool = elite.length > 0 ? elite : fallback;
    if (pool.length > 0) {
      const picked = pool[Math.floor(rng() * pool.length)];
      player.hand.push({
        uid: `shop_merc_${seatId}_${Date.now()}_${Math.floor(rng() * 10000)}`,
        cardId: picked.id,
      });
      effectDetail = `Merekrut ${picked.name} (${picked.power} poin) ke tangan!`;
    } else {
      effectDetail = 'Tidak ada unit bayaran tersedia.';
    }
  } else if (itemId === 'war_banner') {
    const bannerBonus = cosmicShop ? 75 : 3;
    cq.shopRoundBonus ??= {};
    cq.shopRoundBonus[seatId] = (cq.shopRoundBonus[seatId] ?? 0) + bannerBonus;
    effectDetail = `+${bannerBonus} bonus skor perang aktif untuk ronde ini (total toko: +${cq.shopRoundBonus[seatId]}).`;
  } else if (itemId === 'iron_fortress') {
    const fortArmor = cosmicShop ? 60 : 3;
    const board = state.board[seatId];
    let strongest: BoardCard | null = null;
    let bestScore = -Infinity;
    if (state.phase === 'playing' && board) {
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        for (const c of board[r]) {
          if (c.faceDown) continue;
          const sc = c.power + c.permanentBonus + c.revealBonus;
          if (sc > bestScore) {
            bestScore = sc;
            strongest = c;
          }
        }
      }
    }
    if (strongest) {
      strongest.armor = (strongest.armor ?? 0) + fortArmor;
      strongest.shield = true;
      strongest.bonusHistory.push({
        label: `Toko: Benteng Zirah (+${fortArmor} Armor & Shield)`,
        delta: 0,
      });
      const resCard = findCardInFactions(
        state.factionsSnapshot,
        strongest.cardId,
        strongest.factionId
      );
      effectDetail = `${resCard?.card.name ?? 'Unit terkuat'} mendapat +${fortArmor} Armor & Shield 1x!`;
    } else {
      cq.shopPendingFortress ??= {};
      cq.shopPendingFortress[seatId] = (cq.shopPendingFortress[seatId] ?? 0) + 1;
      effectDetail = `Unit berikutnya yang diturunkan akan mendapat +${fortArmor} Armor & Shield 1x.`;
    }
  } else if (itemId === 'tech_tome') {
    cq.techPoints ??= {};
    cq.shopTomeBoughtThisRound ??= {};
    cq.techPoints[seatId] = (cq.techPoints[seatId] ?? 0) + 1;
    cq.shopTomeBoughtThisRound[seatId] = true;
    effectDetail = `+1 Poin Teknologi diperoleh (total: ${cq.techPoints[seatId]} TP).`;
  } else if (itemId === 'refresh_share') {
    cq.cardSharesUsedThisRound ??= {};
    cq.cardSharesUsedThisRound[seatId] = (cq.cardSharesUsedThisRound[seatId] ?? 0) - 1;
    effectDetail = '+1 kuota Berbagi Kartu ditambahkan untuk ronde ini!';
  } else if (itemId === 'goblin_bomb') {
    if (cq.goblinRaid?.active && !cq.goblinRaid.defeated) {
      const dmgRes = damageGoblinBoss(
        state,
        seatId,
        cosmicShop ? 150 : 6,
        item.name,
        rng,
        emitEvent
      );
      effectDetail = dmgRes.rewardText;
    } else if (applyDamageToStrongestEnemy) {
      effectDetail = applyDamageToStrongestEnemy(
        seatId,
        cosmicShop ? 75 : 3,
        item.name
      );
    } else {
      effectDetail = 'Bom diledakkan di arena.';
    }
  } else if (itemId === 'weather_ward') {
    const sb = state.board[seatId];
    let cleared = 0;
    if (sb) {
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        const w = sb.weather[r];
        if (w && (w.type === 'frost' || w.type === 'corrosion' || w.type === 'storm')) {
          sb.weather[r] = null;
          cleared += 1;
        }
      }
    }
    effectDetail =
      cleared > 0
        ? `Membersihkan cuaca negatif di ${cleared} baris papan Anda.`
        : 'Tidak ada cuaca negatif aktif di papan Anda.';
  }

  emitEvent({
    id: `evt_${Date.now()}_shop_${Math.floor(rng() * 1000)}`,
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'shop_buy',
    title: `${player.name} — Toko Wilayah`,
    subtitle: `Membeli ${item.name} (${item.cost} Koin): ${effectDetail}`,
  });

  return { ok: true };
}
