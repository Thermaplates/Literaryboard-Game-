import {
  ALL_OF_ONE_DECK_SIZE,
  ALL_OF_ONE_MULLIGAN_SWAPS,
  ALL_OF_ONE_ROUND_DRAW,
  ALL_OF_ONE_STARTING_HAND,
  ARENA_IDS,
  ARENAS,
  cloneFaction,
  computeRowBreakdown,
  computeSeatTotal,
  COSMIC_ANOMALIES,
  COSMIC_POWER_THRESHOLD,
  createAllOfOneDeck,
  createDeckFromFaction,
  DEFAULT_CONQUEST_SETTINGS,
  ELEMENT_CHAOS_META,
  ELEMENT_META,
  findCardInFactions,
  getFactionApexCards,
  isCosmicFactionSet,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  MAX_ROW_CARDS,
  MIN_DECK_SIZE,
  NULL_APEX_REQUIRED_ALL_OF_ONE,
  OUTER_PANTHEON_FACTION_ID,
  pickRandomCosmicAnomaly,
  PRESETS,
  RELIC_CATALOG,
  RELIC_IDS,
  STARTER_FACTIONS,
  THE_NULL_CARD_ID,
  THE_NULL_FALLBACK_CARD,
  THERE_IS_NO_GOD_CARD_ID,
  type ActivateOrderPayload,
  type ArenaId,
  type BoardCard,
  type BoardRowKey,
  type CardDefinition,
  type CardInstance,
  type ChallengePhantomPayload,
  type ConquestSettings,
  type ElementType,
  type FactionDefinition,
  type GameEvent,
  type PhantomClaim,
  type PlayCardPayload,
  type RelicId,
  type RevealedPhantomInfo,
  type RoomConfig,
  type RoundHistoryEntry,
  type RowWeatherState,
  type ServerGameState,
  type ServerPlayerState,
  type SetConfigPayload,
  type ShopItemId,
  type TechCardId,
} from '@aetherboard/shared';
import {
  buyConquestShopItem,
  castTerritoryVote,
  computeConquestSeatScore,
  damageGoblinBoss,
  drawCardsWithRecycle,
  finalizeCouncilVote,
  forceFinishTechDraft,
  getActiveConquestSeats,
  initConquestMatch,
  isSeatEliminated,
  markCoalitionTarget,
  onConquestUnitPlaced,
  pickRoundTech,
  resolveConquestRound,
  sendDiplomacyMessage,
  shareCardWithPlayer,
  startCouncilVotePhase,
  startTechDraftPhase,
  tickGoblinAfterFullCycle,
  unlockFactionTechNode,
} from './ConquestEngine.js';
import { telemetryStore } from '../data/TelemetryStore.js';

export const ONLINE_TURN_TIMEOUT_MS = 45_000;

const IZANAMI_CARD_ID = 'jpn_izanami';
const IZANAGI_CARD_ID = 'jpn_yokai_army';

export function recordMatchCompletionTelemetry(state: ServerGameState): void {
  const matchDurationMs = state.matchStartTime
    ? Math.max(1000, Date.now() - state.matchStartTime)
    : 60_000;
  const playerFactionMap: Record<string, string> = {};
  for (const sId of state.turnOrder) {
    const p = state.players[sId];
    if (p?.factionId) {
      playerFactionMap[sId] = p.factionId;
    }
  }
  telemetryStore.recordMatchEnd(
    state.winnerSeatId,
    playerFactionMap,
    matchDurationMs
  );
}

export function isThereIsNoGodEventEnabled(
  config?: RoomConfig | null
): boolean {
  if (!config) return false;
  if (typeof config.enableThereIsNoGod === 'boolean') {
    return config.enableThereIsNoGod;
  }
  return config.mode === 'conquest';
}

export function getEffectiveRowLimit(state: ServerGameState): number {
  return state.eternalLoop?.active ? Number.POSITIVE_INFINITY : MAX_ROW_CARDS;
}

export function refreshTurnDeadline(state: ServerGameState): void {
  if (state.phase !== 'playing' || !state.activeSeatId) {
    return;
  }
  const activePlayer = state.players[state.activeSeatId];
  state.phaseDeadline =
    !state.config.vsBot && activePlayer && !activePlayer.isBot
      ? Date.now() + ONLINE_TURN_TIMEOUT_MS
      : null;
}

let eventSeq = 0;

function nextEventId(): string {
  eventSeq += 1;
  return `evt_${Date.now()}_${eventSeq}`;
}

function pushEvent(state: ServerGameState, evt: GameEvent): void {
  state.lastEvent = evt;
  state.actionLog.push(evt);
  if (state.actionLog.length > 12) {
    state.actionLog.splice(0, state.actionLog.length - 12);
  }
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandomArena(rng: () => number = Math.random): ArenaId {
  return ARENA_IDS[Math.floor(rng() * ARENA_IDS.length)];
}

function createEmptySeatBoard() {
  return {
    front: [] as BoardCard[],
    back: [] as BoardCard[],
    weather: {
      front: null as RowWeatherState | null,
      back: null as RowWeatherState | null,
    },
    scars: { front: null, back: null },
  };
}

export function createInitialState(
  roomCode: string,
  config: RoomConfig,
  factions: FactionDefinition[] = STARTER_FACTIONS
): ServerGameState {
  const factionsSnapshot: Record<string, FactionDefinition> = {};
  for (const f of factions) {
    factionsSnapshot[f.id] = cloneFaction(f);
  }

  return {
    config: {
      ...config,
      mechanics: { ...config.mechanics },
      bannedCardIds: config.bannedCardIds ? [...config.bannedCardIds] : [],
      enableThereIsNoGod:
        typeof config.enableThereIsNoGod === 'boolean'
          ? config.enableThereIsNoGod
          : config.mode === 'conquest',
      isPractice: Boolean(config.isPractice),
      practiceCustomDeck: config.practiceCustomDeck ? [...config.practiceCustomDeck] : undefined,
      forcedWeather: config.forcedWeather ?? null,
      forcedCosmicAnomaly: config.forcedCosmicAnomaly ?? null,
      forcedEnvironmentEvent: config.forcedEnvironmentEvent ?? null,
    },
    roomCode,
    phase: 'lobby',
    round: 0,
    arena: 'neutral',
    turnOrder: [],
    activeSeatId: null,
    firstTurnSeatId: null,
    players: {},
    board: {},
    factionsSnapshot,
    sharedZones: [],
    roundHistory: [],
    actionLog: [],
    winnerSeatId: null,
    phaseDeadline: null,
    lastEvent: null,
    cosmicAnomaly: null,
    thereIsNoGodUsedInMatch: false,
    eternalLoop: null,
  };
}

export function getOpponentSeatIds(
  state: ServerGameState,
  seatId: string
): string[] {
  return state.turnOrder.filter((id) => id !== seatId);
}

export function addPlayer(
  state: ServerGameState,
  seatId: string,
  sessionId: string | null,
  name: string,
  isHost: boolean,
  isBot: boolean,
  preferredFactionId?: string
): ServerPlayerState {
  const validFactions = Object.values(state.factionsSnapshot).filter(
    (f) => f.cards.length >= MIN_DECK_SIZE
  );
  const preferred = preferredFactionId
    ? state.factionsSnapshot[preferredFactionId]
    : undefined;
  const takenFactionIds =
    state.config.mode === 'conquest'
      ? new Set(Object.values(state.players).map((player) => player.factionId))
      : undefined;
  const preferredIsAvailable =
    preferred &&
    preferred.cards.length >= MIN_DECK_SIZE &&
    (!takenFactionIds || !takenFactionIds.has(preferred.id));
  const firstAvailableFaction = takenFactionIds
    ? validFactions.find((faction) => !takenFactionIds.has(faction.id))
    : undefined;
  const fallbackFaction =
    (preferredIsAvailable ? preferred : undefined) ||
    firstAvailableFaction ||
    (isBot && validFactions[1]) ||
    validFactions[0] ||
    STARTER_FACTIONS[0];

  if (!state.factionsSnapshot[fallbackFaction.id]) {
    state.factionsSnapshot[fallbackFaction.id] = cloneFaction(fallbackFaction);
  }

  const player: ServerPlayerState = {
    seatId,
    sessionId,
    name: name.trim().slice(0, 20) || 'Pemain',
    isHost,
    isBot,
    connected: true,
    ready: isBot,
    factionId: fallbackFaction.id,
    leaderUsedInMatch: false,
    leaderUsedThisRound: false,
    gems: 0,
    passed: false,
    hand: [],
    deck: [],
    discardPile: [],
    discardCount: 0,
    banishedPile: [],
    banishedCount: 0,
    mulliganSwapsLeft: 2,
    mulliganDone: false,
    phantomUsedThisRound: false,
    overclockUsedInMatch: false,
    overclockActiveThisTurn: false,
    actionsRemainingThisTurn: 1,
    chronoDebt: 0,
    roundContinueReady: false,
  };

  state.players[seatId] = player;
  if (!state.turnOrder.includes(seatId)) {
    state.turnOrder.push(seatId);
  }
  state.board[seatId] = createEmptySeatBoard();
  return player;
}

export function removePlayerInLobby(
  state: ServerGameState,
  seatId: string
): void {
  if (state.phase !== 'lobby') return;
  delete state.players[seatId];
  delete state.board[seatId];
  state.turnOrder = state.turnOrder.filter((id) => id !== seatId);

  const hasHost = state.turnOrder.some((id) => state.players[id]?.isHost);
  if (!hasHost) {
    const nextHuman = state.turnOrder.find((id) => !state.players[id]?.isBot);
    if (nextHuman && state.players[nextHuman]) {
      state.players[nextHuman].isHost = true;
    }
  }
}

export function addBotInLobby(
  state: ServerGameState,
  actorSeatId: string,
  botName: string
): { ok: boolean; error?: string; botSeatId?: string } {
  const actor = state.players[actorSeatId];
  if (!actor?.isHost) {
    return { ok: false, error: 'Hanya Host yang dapat menambahkan Bot.' };
  }
  if (
    state.phase !== 'lobby' ||
    state.config.mode !== 'conquest' ||
    state.config.vsBot ||
    state.config.isPractice
  ) {
    return {
      ok: false,
      error: 'Bot pengisi kursi hanya tersedia di Lobi Mode Wilayah multiplayer.',
    };
  }
  if (state.turnOrder.length >= state.config.maxSeats) {
    return { ok: false, error: 'Tidak ada kursi kosong untuk Bot.' };
  }

  const usedFactionIds = new Set(
    state.turnOrder.map((seatId) => state.players[seatId]?.factionId)
  );
  const botFaction = Object.values(state.factionsSnapshot).find(
    (faction) =>
      faction.cards.length >= MIN_DECK_SIZE &&
      !usedFactionIds.has(faction.id)
  );
  if (!botFaction) {
    return {
      ok: false,
      error: 'Tidak ada faksi unik yang tersedia untuk Bot.',
    };
  }

  let botSeatId: string | undefined;
  for (let index = 0; index < state.config.maxSeats; index += 1) {
    const candidate = `seat_${index}`;
    if (!state.players[candidate]) {
      botSeatId = candidate;
      break;
    }
  }
  if (!botSeatId) {
    return { ok: false, error: 'Tidak ada kursi kosong untuk Bot.' };
  }

  addPlayer(state, botSeatId, null, botName, false, true, botFaction.id);
  return { ok: true, botSeatId };
}

export function removeBotInLobby(
  state: ServerGameState,
  actorSeatId: string,
  botSeatId: string
): { ok: boolean; error?: string } {
  const actor = state.players[actorSeatId];
  if (!actor?.isHost) {
    return { ok: false, error: 'Hanya Host yang dapat menghapus Bot.' };
  }
  if (
    state.phase !== 'lobby' ||
    state.config.mode !== 'conquest' ||
    state.config.vsBot ||
    state.config.isPractice
  ) {
    return {
      ok: false,
      error: 'Bot pengisi kursi hanya dapat dihapus di Lobi Mode Wilayah multiplayer.',
    };
  }
  const target = state.players[botSeatId];
  if (!target?.isBot) {
    return { ok: false, error: 'Kursi tersebut tidak berisi Bot.' };
  }

  removePlayerInLobby(state, botSeatId);
  return { ok: true };
}

export function kickPlayer(
  state: ServerGameState,
  actorSeatId: string,
  targetSeatId: string
): { ok: boolean; error?: string; targetName?: string; wasInLobby?: boolean } {
  const actor = state.players[actorSeatId];
  if (!actor || !actor.isHost) {
    return { ok: false, error: 'Hanya Host yang dapat mengeluarkan pemain.' };
  }
  if (!targetSeatId || targetSeatId === actorSeatId) {
    return { ok: false, error: 'Host tidak dapat mengeluarkan diri sendiri.' };
  }
  const target = state.players[targetSeatId];
  if (!target || target.isBot) {
    return {
      ok: false,
      error: 'Pemain tidak ditemukan atau merupakan Bot AI.',
    };
  }

  const targetName = target.name;
  if (state.phase === 'lobby') {
    removePlayerInLobby(state, targetSeatId);
    return { ok: true, targetName, wasInLobby: true };
  }

  if (state.phase !== 'match_over') {
    forfeitPlayer(state, targetSeatId);
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId,
      targetSeatId,
      kind: 'system',
      title: 'Pemain Dikeluarkan',
      subtitle: `${targetName} dikeluarkan dari arena oleh Host.`,
    });
  } else {
    target.connected = false;
  }
  return { ok: true, targetName, wasInLobby: false };
}

export function setFaction(
  state: ServerGameState,
  seatId: string,
  faction: FactionDefinition
): { ok: boolean; error?: string } {
  if (state.phase !== 'lobby') {
    return { ok: false, error: 'Faksi hanya dapat diubah di Lobi.' };
  }
  const player = state.players[seatId];
  if (!player) return { ok: false, error: 'Kursi tidak ditemukan.' };
  if (faction.cards.length < MIN_DECK_SIZE) {
    return {
      ok: false,
      error: `Faksi ${faction.authorName} baru memiliki ${faction.cards.length} kartu (minimal ${MIN_DECK_SIZE}).`,
    };
  }
  if (
    state.config.mode === 'conquest' &&
    state.turnOrder.some(
      (otherSeatId) =>
        otherSeatId !== seatId &&
        state.players[otherSeatId]?.factionId === faction.id
    )
  ) {
    return {
      ok: false,
      error: 'Mode Wilayah mewajibkan setiap pemain memakai faksi yang berbeda.',
    };
  }
  state.factionsSnapshot[faction.id] = cloneFaction(faction);
  player.factionId = faction.id;
  return { ok: true };
}

export function setConfig(
  state: ServerGameState,
  seatId: string,
  payload: SetConfigPayload
): boolean {
  if (state.phase !== 'lobby') return false;
  const player = state.players[seatId];
  const isHost = Boolean(
    player?.isHost ||
    state.config.vsBot ||
    state.config.isPractice ||
    (state.turnOrder.length > 0 && state.turnOrder[0] === seatId)
  );
  if (!player || !isHost) return false;

  if (payload.preset === 'classic') {
    state.config.preset = 'classic';
    state.config.mechanics = { ...PRESETS.classic };
  } else if (payload.preset === 'tactical') {
    state.config.preset = 'tactical';
    state.config.mechanics = { ...PRESETS.tactical };
  } else if (payload.preset === 'custom' || payload.mechanics) {
    state.config.preset = 'custom';
    const currentMechanics = state.config.mechanics;
    state.config.mechanics = {
      overload: payload.mechanics?.overload ?? currentMechanics.overload,
      scars: payload.mechanics?.scars ?? currentMechanics.scars,
      phantom: payload.mechanics?.phantom ?? currentMechanics.phantom,
      overclock: payload.mechanics?.overclock ?? currentMechanics.overclock,
      link: payload.mechanics?.link ?? currentMechanics.link,
    };
  }
  if (payload.botDifficulty === 'casual' || payload.botDifficulty === 'tactical') {
    state.config.botDifficulty = payload.botDifficulty;
  }
  if (typeof payload.maxRounds === 'number' && Number.isFinite(payload.maxRounds)) {
    state.config.maxRounds = Math.max(5, Math.min(10, Math.round(payload.maxRounds)));
  }
  if (typeof payload.allOfOne === 'boolean') {
    state.config.allOfOne = payload.allOfOne;
  }
  if (typeof payload.enableThereIsNoGod === 'boolean') {
    state.config.enableThereIsNoGod = payload.enableThereIsNoGod;
  }
  if (typeof payload.isPractice === 'boolean') {
    state.config.isPractice = payload.isPractice;
    if (payload.isPractice) {
      state.config.mode = 'conquest';
      state.config.maxRounds = Math.max(5, state.config.maxRounds ?? 5);
    }
  }
  if (payload.mode === 'conquest' || payload.mode === 'duel') {
    state.config.mode = payload.mode;
  }
  const requestedSeats = payload.maxSeats;
  if (
    typeof requestedSeats === 'number' &&
    Number.isInteger(requestedSeats) &&
    requestedSeats >= 2 &&
    requestedSeats <= 6 &&
    requestedSeats >= state.turnOrder.length &&
    !state.config.vsBot &&
    !state.config.isPractice
  ) {
    const previousMode = state.config.mode;
    const nextMode = requestedSeats >= 3 ? 'conquest' : 'duel';
    const modeChanged = state.config.mode !== nextMode;
    state.config.maxSeats = requestedSeats;
    if (modeChanged) {
      state.config.mode = nextMode;
      state.config.maxRounds =
        nextMode === 'conquest'
          ? previousMode !== 'conquest'
            ? 6
            : Math.max(5, Math.min(10, state.config.maxRounds ?? 6))
          : 3;
    }
  }
  if (Array.isArray(payload.practiceCustomDeck)) {
    state.config.practiceCustomDeck = payload.practiceCustomDeck
      .filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      .slice(0, 40);
  }
  if (payload.forcedWeather !== undefined) {
    state.config.forcedWeather = payload.forcedWeather;
  }
  if (payload.forcedCosmicAnomaly !== undefined) {
    state.config.forcedCosmicAnomaly = payload.forcedCosmicAnomaly;
  }
  if (payload.forcedEnvironmentEvent !== undefined) {
    state.config.forcedEnvironmentEvent = payload.forcedEnvironmentEvent;
  }
  if (Array.isArray(payload.bannedCardIds)) {
    const clean = new Set<string>();
    for (const id of payload.bannedCardIds) {
      if (typeof id === 'string' && id.trim()) {
        const cleanId = id.trim();
        if (isUnbannableCard(cleanId, state.factionsSnapshot)) continue;
        clean.add(cleanId);
        if (clean.size >= 60) break;
      }
    }
    state.config.bannedCardIds = Array.from(clean);
  }
  return true;
}

export function isUnbannableCard(
  cardId: string,
  factionsSnapshot: Record<string, FactionDefinition>
): boolean {
  if (!cardId) return true;
  if (isThereIsNoGodCard(cardId) || cardId === THE_NULL_CARD_ID) return true;
  const resolved = findCardInFactions(factionsSnapshot, cardId);
  return Boolean(resolved && isRitualOnlyCard(resolved.card));
}

export function startBanDraft(
  state: ServerGameState,
  latestFactions?: FactionDefinition[]
): void {
  const isAllOfOne = Boolean(state.config.allOfOne);
  if (latestFactions) {
    for (const f of latestFactions) {
      if (
        isAllOfOne
          ? f.id !== 'npc_goblin_horde' && f.cards.length > 0
          : f.cards.length >= MIN_DECK_SIZE
      ) {
        state.factionsSnapshot[f.id] = cloneFaction(f);
      }
    }
  }

  state.phase = 'ban_draft';
  state.phaseDeadline = Date.now() + 30_000;
  const picks: Record<string, string | null> = {};
  const confirmedSeats: string[] = [];
  const existingBanSet = new Set(state.config.bannedCardIds ?? []);

  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    if (!p) continue;
    if (p.isBot) {
      if (state.config.botDifficulty === 'casual') {
        picks[seatId] = null;
      } else {
        const oppCards: CardDefinition[] = [];
        const oppSeats = state.turnOrder.filter((id) => id !== seatId);
        for (const oppId of oppSeats) {
          const fac = state.factionsSnapshot[state.players[oppId]?.factionId ?? ''];
          if (!fac) continue;
          for (const c of fac.cards) {
            if (
              !isUnbannableCard(c.id, state.factionsSnapshot) &&
              !existingBanSet.has(c.id) &&
              !Object.values(picks).includes(c.id)
            ) {
              oppCards.push(c);
            }
          }
        }
        oppCards.sort((a, b) => b.power - a.power);
        picks[seatId] = oppCards[0]?.id ?? null;
      }
      confirmedSeats.push(seatId);
    } else {
      picks[seatId] = null;
    }
  }

  state.banDraft = {
    picks,
    confirmedSeats,
    maxBansPerPlayer: 1,
  };
}

export function submitPlayerBan(
  state: ServerGameState,
  seatId: string,
  cardId: string | null,
  confirm = true
): { ok: boolean; error?: string; allConfirmed: boolean } {
  if (state.phase !== 'ban_draft' || !state.banDraft) {
    return { ok: false, error: 'Fase Ban tidak aktif.', allConfirmed: false };
  }
  const player = state.players[seatId];
  if (!player) {
    return { ok: false, error: 'Pemain tidak ditemukan.', allConfirmed: false };
  }

  const normalized = cardId ? cardId.trim() : null;
  if (normalized) {
    if (isUnbannableCard(normalized, state.factionsSnapshot)) {
      return {
        ok: false,
        error: 'There is No God, The Null, dan kartu ritual kosmik tidak dapat di-ban!',
        allConfirmed: false,
      };
    }
    const resolved = findCardInFactions(state.factionsSnapshot, normalized);
    if (!resolved) {
      return {
        ok: false,
        error: 'Kartu tidak ditemukan di roster faksi.',
        allConfirmed: false,
      };
    }
  }

  state.banDraft.picks[seatId] = normalized;
  if (confirm && !state.banDraft.confirmedSeats.includes(seatId)) {
    state.banDraft.confirmedSeats.push(seatId);
  }

  const allConfirmed = state.turnOrder.every((id) =>
    state.banDraft!.confirmedSeats.includes(id)
  );
  return { ok: true, allConfirmed };
}

export function finalizeBanDraft(
  state: ServerGameState,
  rng: () => number = Math.random,
  latestFactions?: FactionDefinition[],
  conquestSettings?: ConquestSettings
): boolean {
  if (state.phase !== 'ban_draft') return false;
  const mergedBans = new Set<string>(state.config.bannedCardIds ?? []);
  if (state.banDraft) {
    for (const cardId of Object.values(state.banDraft.picks)) {
      if (cardId && !isUnbannableCard(cardId, state.factionsSnapshot)) {
        mergedBans.add(cardId);
      }
    }
  }
  state.config.bannedCardIds = Array.from(mergedBans);
  state.banDraft = null;
  startMatch(state, rng, latestFactions, conquestSettings);
  return true;
}

export function toggleReady(state: ServerGameState, seatId: string): boolean {
  if (state.phase !== 'lobby') return false;
  const player = state.players[seatId];
  if (!player || player.isBot) return false;
  player.ready = !player.ready;
  return true;
}

export function canStartMatch(state: ServerGameState): boolean {
  if (state.phase !== 'lobby') return false;
  if (state.turnOrder.length < state.config.maxSeats) return false;
  if (state.config.mode === 'conquest') {
    const factionIds = state.turnOrder.map(
      (id) => state.players[id]?.factionId
    );
    if (new Set(factionIds).size !== factionIds.length) return false;
  }
  if (state.config.isPractice) {
    return state.turnOrder.every((id) => {
      const p = state.players[id];
      return Boolean(p?.ready);
    });
  }
  return state.turnOrder.every((id) => {
    const p = state.players[id];
    const faction = p ? state.factionsSnapshot[p.factionId] : undefined;
    return Boolean(p?.ready && faction && faction.cards.length >= MIN_DECK_SIZE);
  });
}

export function startMatch(
  state: ServerGameState,
  rng: () => number = Math.random,
  latestFactions?: FactionDefinition[],
  conquestSettings?: ConquestSettings
): void {
  const isAllOfOne = Boolean(state.config.allOfOne);
  if (latestFactions) {
    for (const f of latestFactions) {
      if (isAllOfOne ? f.id !== 'npc_goblin_horde' && f.cards.length > 0 : f.cards.length >= MIN_DECK_SIZE) {
        state.factionsSnapshot[f.id] = cloneFaction(f);
      }
    }
  }

  state.phase = 'mulligan';
  state.banDraft = null;
  state.round = 1;
  state.arena = pickRandomArena(rng);
  state.roundHistory = [];
  state.actionLog = [];
  state.winnerSeatId = null;
  state.phaseDeadline = Date.now() + 30_000;
  state.sharedZones = [];
  state.matchStartTime = Date.now();
  state.roundStartTime = Date.now();

  const startingHandSize = isAllOfOne ? ALL_OF_ONE_STARTING_HAND : 8;
  const mulliganSwaps = isAllOfOne ? ALL_OF_ONE_MULLIGAN_SWAPS : 2;

  const bannedIds = state.config.bannedCardIds;
  const isPractice = Boolean(state.config.isPractice);
  const tngToggle = Boolean(state.config.enableThereIsNoGod);

  state.cosmicAnomaly =
    isPractice && state.config.forcedCosmicAnomaly
      ? state.config.forcedCosmicAnomaly
      : isCosmicMatch(state)
        ? pickRandomCosmicAnomaly(rng)
        : null;
  state.thereIsNoGodUsedInMatch = false;
  state.thereIsNoGodDroppedInMatch = false;
  state.usedOncePerMatchIds = [];
  state.cardUseCounts = {};
  state.lastPlayedUnitUidBySeat = {};
  state.chronoTimeline = [];
  state.eternalLoop = null;
  let thereIsNoGodGranted = false;

  const activeFactions = state.turnOrder
    .map((sId) => state.players[sId]?.factionId)
    .filter((fId): fId is string => Boolean(fId));
  telemetryStore.recordMatchStart(
    state.config.mode,
    isAllOfOne,
    activeFactions,
    bannedIds
  );

  for (const seatId of state.turnOrder) {
    const player = state.players[seatId];
    const faction =
      state.factionsSnapshot[player.factionId] ?? STARTER_FACTIONS[0];

    let deck: CardInstance[];
    if (
      isPractice &&
      state.config.practiceCustomDeck &&
      state.config.practiceCustomDeck.length > 0 &&
      !player.isBot
    ) {
      deck = state.config.practiceCustomDeck.map((cId, idx) => ({
        uid: `${seatId}_cust_${idx}_${cId}`,
        cardId: cId,
      }));
      if (tngToggle && !thereIsNoGodGranted && !deck.some((c) => isThereIsNoGodCard(c.cardId))) {
        deck.unshift({
          uid: `${seatId}_tng_p1_${Date.now()}`,
          cardId: THERE_IS_NO_GOD_CARD_ID,
        });
        thereIsNoGodGranted = true;
      }
    } else {
      // In conquest with toggle ON, TNG spawns at Round 5 (not round 1).
      // With toggle OFF, it rolls ultra-rare 0.05% drop chance.
      // In practice mode, toggle ON spawns immediately in Round 1.
      const allowTngInDeckGen = isPractice
        ? tngToggle
        : !tngToggle && state.config.mode === 'conquest';

      const deckOpts = {
        mode: state.config.mode,
        allowThereIsNoGod: allowTngInDeckGen && !thereIsNoGodGranted,
      };
      deck = isAllOfOne
        ? createAllOfOneDeck(
            seatId,
            state.factionsSnapshot,
            rng,
            ALL_OF_ONE_DECK_SIZE,
            bannedIds,
            deckOpts
          )
        : shuffleArray(
            createDeckFromFaction(seatId, faction, bannedIds, {
              ...deckOpts,
              rng,
            }),
            rng
          );

      if (isPractice && tngToggle && !thereIsNoGodGranted && !player.isBot) {
        if (!deck.some((c) => isThereIsNoGodCard(c.cardId))) {
          deck.unshift({
            uid: `${seatId}_tng_p1_${Date.now()}`,
            cardId: THERE_IS_NO_GOD_CARD_ID,
          });
          thereIsNoGodGranted = true;
        }
      }
    }

    if (deck.some((c) => isThereIsNoGodCard(c.cardId))) {
      thereIsNoGodGranted = true;
    }
    const hand = deck.splice(0, startingHandSize);

    // Guarantee at least 1 unit (Luna or Astra) in starting hand for Orchestrator
    if (!isAllOfOne && faction.id === 'faction_orchestrator') {
      const hasStarUnit = hand.some(
        (c) => c.cardId === 'orch_luna' || c.cardId === 'orch_astra'
      );
      if (!hasStarUnit) {
        const deckUnitIdx = deck.findIndex(
          (c) => c.cardId === 'orch_luna' || c.cardId === 'orch_astra'
        );
        if (deckUnitIdx >= 0 && hand.length > 0) {
          const drawnUnit = deck.splice(deckUnitIdx, 1)[0];
          const swappedOut = hand.pop()!;
          hand.unshift(drawnUnit);
          deck.push(swappedOut);
        }
      }
    }

    // In practice mode with toggle ON, guarantee TNG is in the player's starting hand!
    if (isPractice && tngToggle && !player.isBot) {
      if (!hand.some((c) => isThereIsNoGodCard(c.cardId))) {
        const deckTngIdx = deck.findIndex((c) => isThereIsNoGodCard(c.cardId));
        if (deckTngIdx >= 0) {
          hand.unshift(deck.splice(deckTngIdx, 1)[0]);
        } else {
          hand.unshift({
            uid: `${seatId}_tng_p1_hand_${Date.now()}`,
            cardId: THERE_IS_NO_GOD_CARD_ID,
          });
        }
        thereIsNoGodGranted = true;
      }
    }

    player.deck = deck;
    player.hand = hand;
    player.discardPile = [];
    player.discardCount = 0;
    player.banishedPile = [];
    player.banishedCount = 0;
    player.gems = 0;
    player.passed = false;
    player.leaderUsedInMatch = false;
    player.leaderUsedThisRound = false;
    player.mulliganSwapsLeft = mulliganSwaps;
    player.mulliganDone = false;
    player.mulliganBlacklistedCardIds = [];
    player.phantomUsedThisRound = false;
    player.overclockUsedInMatch = false;
    player.overclockActiveThisTurn = false;
    player.actionsRemainingThisTurn = 1;
    player.chronoDebt = 0;
    player.roundContinueReady = false;
    player.forfeited = false;

    state.board[seatId] = createEmptySeatBoard();
    if (isPractice && state.config.forcedWeather) {
      state.board[seatId].weather.front = { type: state.config.forcedWeather, turnsLeft: null };
      state.board[seatId].weather.back = { type: state.config.forcedWeather, turnsLeft: null };
    }
  }

  state.thereIsNoGodDroppedInMatch =
    thereIsNoGodGranted && state.config.mode === 'conquest' && !tngToggle;

  const starterIdx = Math.floor(rng() * state.turnOrder.length);
  state.firstTurnSeatId = state.turnOrder[starterIdx];
  state.activeSeatId = null;

  if (state.config.mode === 'conquest') {
    const settings = conquestSettings ?? DEFAULT_CONQUEST_SETTINGS;
    initConquestMatch(state, settings, rng);
    for (const seatId of state.turnOrder) {
      state.players[seatId].gems = 1; // Each Lord starts with 1 Capital
    }
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: state.firstTurnSeatId,
      kind: 'system',
      title: isAllOfOne
        ? `Perang Lord (All of One) — ${state.turnOrder.length} Lord`
        : `Perang Lord — Persiapan Dek (${state.turnOrder.length} Lord)`,
      subtitle: isAllOfOne
        ? `Mode All of One: ${ALL_OF_ONE_STARTING_HAND} kartu acak semua faksi! Tukar hingga ${ALL_OF_ONE_MULLIGAN_SWAPS} kartu sebelum Dewan Wilayah.`
        : 'Fase Mulligan dimulai. Tukar hingga 2 kartu sebelum Dewan Wilayah dibuka.',
    });
    return;
  }

  state.conquest = undefined;
  const firstTurnCompensated =
    state.turnOrder.length === 2 && Boolean(state.players[state.firstTurnSeatId]);
  if (firstTurnCompensated) {
    state.players[state.firstTurnSeatId].mulliganSwapsLeft += 1;
  }
  const firstPlayerName = state.players[state.firstTurnSeatId]?.name ?? 'P1';
  const baseSubtitle = isAllOfOne
    ? `Mode All of One: ${ALL_OF_ONE_STARTING_HAND} kartu acak semua faksi! Pilih hingga ${ALL_OF_ONE_MULLIGAN_SWAPS} kartu untuk ditukar.`
    : 'Fase Mulligan dimulai. Pilih hingga 2 kartu untuk ditukar.';
  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: state.firstTurnSeatId,
    kind: 'system',
    title: isAllOfOne
      ? `Ronde 1 (All of One) — ${ARENAS[state.arena].name}`
      : `Ronde 1 — ${ARENAS[state.arena].name}`,
    subtitle: firstTurnCompensated
      ? `${baseSubtitle} Pemain pertama (${firstPlayerName}) mendapat +1 Mulligan ekstra sebagai kompensasi giliran awal.`
      : baseSubtitle,
  });
}

export function mulliganSwap(
  state: ServerGameState,
  seatId: string,
  cardUid: string,
  rng: () => number = Math.random
): boolean {
  if (state.phase !== 'mulligan') return false;
  const player = state.players[seatId];
  if (!player || player.mulliganDone || player.mulliganSwapsLeft <= 0) {
    return false;
  }
  if (player.deck.length === 0) return false;

  const handIdx = player.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx === -1) return false;

  const [removed] = player.hand.splice(handIdx, 1);
  const blacklist = new Set(player.mulliganBlacklistedCardIds ?? []);
  blacklist.add(removed.cardId);
  player.mulliganBlacklistedCardIds = Array.from(blacklist);

  let drawIdx = player.deck.findIndex((c) => !blacklist.has(c.cardId));
  if (drawIdx === -1) drawIdx = 0;
  const [drawn] = player.deck.splice(drawIdx, 1);
  player.hand.splice(handIdx, 0, drawn);

  const insertIdx = Math.floor(rng() * (player.deck.length + 1));
  player.deck.splice(insertIdx, 0, removed);
  player.mulliganSwapsLeft -= 1;

  return true;
}

function beginPlayingPhase(state: ServerGameState): void {
  if (state.config.mode === 'conquest' && state.conquest) {
    startCouncilVotePhase(state, (evt) => pushEvent(state, evt));
    return;
  }
  state.phase = 'playing';
  state.activeSeatId = state.firstTurnSeatId;
  offerRelicChoicesForAll(state);
  if (state.activeSeatId && state.players[state.activeSeatId]) {
    state.players[state.activeSeatId].actionsRemainingThisTurn = 1;
    state.players[state.activeSeatId].overclockActiveThisTurn = false;
  }
  refreshTurnDeadline(state);
  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: state.activeSeatId ?? '',
    kind: 'system',
    title: `Ronde ${state.round} Dimulai`,
    subtitle: `${state.players[state.activeSeatId ?? '']?.name ?? 'Pemain'} mendapat giliran pertama.`,
  });
}

export function conquestCastVote(
  state: ServerGameState,
  seatId: string,
  territoryId: string,
  rng: () => number = Math.random
): boolean {
  return castTerritoryVote(state, seatId, territoryId, rng, (evt) =>
    pushEvent(state, evt)
  );
}

export function conquestFinalizeVote(
  state: ServerGameState,
  rng: () => number = Math.random
): void {
  finalizeCouncilVote(state, rng, (evt) => pushEvent(state, evt));
}

export function conquestSendDiplomacy(
  state: ServerGameState,
  seatId: string,
  text: string,
  targetTerritoryId?: string
): boolean {
  return sendDiplomacyMessage(state, seatId, text, targetTerritoryId);
}

export function conquestMarkCoalition(
  state: ServerGameState,
  seatId: string,
  targetSeatId: string
): boolean {
  return markCoalitionTarget(state, seatId, targetSeatId);
}

export function conquestPickTech(
  state: ServerGameState,
  seatId: string,
  techId: TechCardId,
  rng: () => number = Math.random
): boolean {
  return pickRoundTech(state, seatId, techId, rng, (evt) =>
    pushEvent(state, evt)
  );
}

export function conquestForceFinishTechDraft(
  state: ServerGameState,
  rng: () => number = Math.random
): void {
  forceFinishTechDraft(state, rng, (evt) => pushEvent(state, evt));
}

export function conquestUnlockTechNode(
  state: ServerGameState,
  seatId: string,
  nodeId: string
): { ok: boolean; error?: string } {
  return unlockFactionTechNode(state, seatId, nodeId, (evt) =>
    pushEvent(state, evt)
  );
}

export function conquestShareCard(
  state: ServerGameState,
  seatId: string,
  targetSeatId: string,
  cardUid: string
): { ok: boolean; error?: string } {
  return shareCardWithPlayer(state, seatId, targetSeatId, cardUid, (evt) =>
    pushEvent(state, evt)
  );
}

export function conquestBuyShopItem(
  state: ServerGameState,
  seatId: string,
  itemId: ShopItemId,
  rng: () => number = Math.random
): { ok: boolean; error?: string } {
  return buyConquestShopItem(
    state,
    seatId,
    itemId,
    rng,
    (evt) => pushEvent(state, evt),
    (actorSeatId, amount, label) => {
      const cosmic = isCosmicMatch(state);
      const scaledAmt = cosmic && amount === 3 ? 75 : amount;
      const enemy = resolveEnemyTargetWithTaunt(
        state,
        actorSeatId,
        findStrongestOpponentUnit(state, actorSeatId)
      );
      if (!enemy) return 'Tidak ada unit lawan untuk diserang.';
      const dmg = applyDamageToUnit(enemy.card, scaledAmt, label);
      const enemyRes = findCardInFactions(
        state.factionsSnapshot,
        enemy.card.cardId,
        enemy.card.factionId
      );
      checkPostDamageTriggers(
        state,
        actorSeatId,
        enemy.seatId,
        enemy.row,
        enemy.card,
        enemy.index,
        dmg.powerLost
      );
      return `${enemyRes?.card.name ?? 'Unit terkuat lawan'} terkena ${dmg.summary}.`;
    }
  );
}

export function mulliganConfirm(state: ServerGameState, seatId: string): boolean {
  if (state.phase !== 'mulligan') return false;
  const player = state.players[seatId];
  if (!player) return false;
  player.mulliganDone = true;

  const allDone = state.turnOrder.every((id) => state.players[id]?.mulliganDone);
  if (allDone) {
    beginPlayingPhase(state);
  }
  return true;
}

export function forceFinishMulligan(state: ServerGameState): void {
  if (state.phase !== 'mulligan') return;
  for (const seatId of state.turnOrder) {
    state.players[seatId].mulliganDone = true;
  }
  beginPlayingPhase(state);
}

function applyBloodEclipseTide(state: ServerGameState, seatId: string): void {
  if (state.cosmicAnomaly !== 'blood_eclipse_tide') return;
  const ally = findStrongestFaceUpUnit(state, seatId);
  if (ally) {
    ally.card.permanentBonus += 50;
    ally.card.bonusHistory.push({ label: 'Pasang Gerhana Darah', delta: 50 });
  }
}

function createBoardCard(
  cardInst: CardInstance,
  cardDef: CardDefinition,
  factionId: string,
  seatId: string,
  faceDown: boolean,
  claim: PhantomClaim | null
): BoardCard {
  return {
    uid: cardInst.uid,
    cardId: cardDef.id,
    factionId,
    ownerSeatId: seatId,
    faceDown,
    claim,
    power: cardDef.power,
    element: cardDef.element,
    armor: Math.max(0, Math.floor(cardDef.armor ?? 0)),
    shield: Boolean(cardDef.shield),
    resilient: Boolean(cardDef.resilient) || cardDef.id === 'lok_aldric',
    resilientRoundsLeft: cardDef.id === 'lok_aldric' ? 5 : undefined,
    immune: Boolean(cardDef.immune),
    overloadImmune: Boolean(cardDef.overloadImmune),
    chronoImmune: Boolean(cardDef.chronoImmune),
    immortal: Boolean(cardDef.immortal),
    repeatOrder: Boolean(cardDef.repeatOrder),
    adaptive: Boolean(cardDef.adaptive),
    chaosMode: false,
    undyingOnce: Boolean(cardDef.undyingOnce),
    undyingUsed: false,
    zugoUndying: Boolean(cardDef.zugoUndying),
    reviveCount: 0,
    evadeToDeckOnce: Boolean(cardDef.evadeToDeckOnce),
    evadedOnce: false,
    executeResistLeft:
      typeof cardDef.executeResist === 'number' && cardDef.executeResist > 0
        ? Math.floor(cardDef.executeResist)
        : undefined,
    hunterMarked: false,
    taunt: Boolean(cardDef.taunt),
    tempPower: Math.max(0, Math.floor(cardDef.tempPower ?? 0)),
    infinitePower: Boolean(cardDef.infinitePower),
    locked: false,
    orderReady: false,
    orderUsed: false,
    bounty: false,
    deathwishTriggered: false,
    permanentBonus: 0,
    revealBonus: 0,
    bonusHistory: [],
  };
}

function recordBanish(
  player: ServerPlayerState | undefined,
  inst: { uid: string; cardId: string }
): void {
  if (!player) return;
  player.banishedPile = player.banishedPile ?? [];
  player.banishedPile.push({ uid: inst.uid, cardId: inst.cardId });
  player.banishedCount = player.banishedPile.length;
}

function recordDiscard(
  player: ServerPlayerState | undefined,
  inst: { uid: string; cardId: string }
): void {
  if (!player) return;
  if (isThereIsNoGodCard(inst.cardId) || inst.cardId === THE_NULL_CARD_ID) {
    recordBanish(player, inst);
    return;
  }
  player.discardPile.push({ uid: inst.uid, cardId: inst.cardId });
  player.discardCount += 1;
}

function getCollectibleApexSealsForState(state: ServerGameState): Set<string> {
  const banSet = new Set(state.config.bannedCardIds ?? []);
  const apexCards = getFactionApexCards(state.factionsSnapshot);
  const apexIdSet = new Set(apexCards.map((a) => a.cardId));
  const collectible = new Set<string>();

  if (state.config.allOfOne) {
    for (const a of apexCards) {
      if (!banSet.has(a.cardId)) collectible.add(a.cardId);
    }
    return collectible;
  }

  const activeFactionIds = new Set(
    state.turnOrder
      .filter((id) => !isSeatEliminated(state, id))
      .map((id) => state.players[id]?.factionId)
      .filter((fId): fId is string => Boolean(fId))
  );
  for (const fId of activeFactionIds) {
    const fac = state.factionsSnapshot[fId];
    if (!fac) continue;
    for (const c of fac.cards) {
      if (isRitualOnlyCard(c) || isThereIsNoGodCard(c) || banSet.has(c.id)) {
        continue;
      }
      if (apexIdSet.has(c.id) || c.rarity === 'mythic') {
        collectible.add(c.id);
      }
    }
  }
  return collectible;
}

function computeRequiredApexCount(
  state: ServerGameState,
  apexCardsLength: number
): { mode: 'all_of_one' | 'conquest_lords'; required: number } {
  const collectible = getCollectibleApexSealsForState(state);
  if (state.config.allOfOne) {
    const avail = collectible.size > 0 ? collectible.size : Math.max(1, apexCardsLength);
    return {
      mode: 'all_of_one',
      required: Math.max(1, Math.min(NULL_APEX_REQUIRED_ALL_OF_ONE, avail)),
    };
  }
  const activeFactionIds = new Set(
    state.turnOrder
      .filter((id) => !isSeatEliminated(state, id))
      .map((id) => state.players[id]?.factionId)
      .filter((fId): fId is string => Boolean(fId))
  );
  const desired = Math.max(2, activeFactionIds.size);
  return {
    mode: 'conquest_lords',
    required: collectible.size > 0 ? Math.min(desired, collectible.size) : 1,
  };
}

function collectApexSeal(
  state: ServerGameState,
  cardDef: CardDefinition,
  factionId: string
): { added: boolean; justBecameReady: boolean } {
  const loop = state.eternalLoop;
  if (!loop || !loop.active) return { added: false, justBecameReady: false };
  if (isRitualOnlyCard(cardDef) || isThereIsNoGodCard(cardDef)) {
    return { added: false, justBecameReady: false };
  }
  if (loop.collectedApexCardIds.includes(cardDef.id)) {
    return { added: false, justBecameReady: false };
  }

  const apexCards = getFactionApexCards(state.factionsSnapshot);
  const apexMatch = apexCards.find((a) => a.cardId === cardDef.id);
  const collectible = getCollectibleApexSealsForState(state);
  const allowMythicFallback =
    loop.nullRitualMode === 'conquest_lords' &&
    (cardDef.rarity === 'mythic' || (collectible.size === 0 && cardDef.type === 'unit'));

  if (
    apexMatch &&
    !loop.collectedApexFactionIds.includes(apexMatch.factionId)
  ) {
    loop.collectedApexCardIds.push(apexMatch.cardId);
    loop.collectedApexFactionIds.push(apexMatch.factionId);
  } else if (allowMythicFallback) {
    loop.collectedApexCardIds.push(cardDef.id);
    if (!loop.collectedApexFactionIds.includes(factionId)) {
      loop.collectedApexFactionIds.push(factionId);
    }
  } else {
    return { added: false, justBecameReady: false };
  }

  const wasReady = loop.nullReady;
  loop.nullReady = loop.collectedApexCardIds.length >= loop.requiredApexCount;
  return { added: true, justBecameReady: !wasReady && loop.nullReady };
}

function scanBoardForApexSeals(
  state: ServerGameState,
  actorSeatId?: string,
  announce = false
): void {
  const loop = state.eternalLoop;
  if (!loop || !loop.active) return;

  let sealGained = false;
  let nullJustUnlocked = false;
  let lastCardDef: CardDefinition | null = null;

  for (const sId of state.turnOrder) {
    if (isSeatEliminated(state, sId)) continue;
    const sb = state.board[sId];
    if (!sb) continue;
    for (const rk of ['front', 'back'] as BoardRowKey[]) {
      for (const bc of sb[rk]) {
        if (bc.faceDown) continue;
        const resolved = findCardInFactions(
          state.factionsSnapshot,
          bc.cardId,
          bc.factionId
        );
        if (!resolved) continue;
        const sealRes = collectApexSeal(state, resolved.card, resolved.faction.id);
        if (sealRes.added) {
          sealGained = true;
          lastCardDef = resolved.card;
        }
        if (sealRes.justBecameReady) {
          nullJustUnlocked = true;
        }
      }
    }
  }

  if (!announce) return;
  if (nullJustUnlocked) {
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: actorSeatId ?? '',
      kind: 'eternal_loop',
      title: '∞ SEGEL PANTHEON TERKUMPUL — THE NULL SIAP DIPANGGIL!',
      subtitle: `Semua ${loop.collectedApexCardIds.length}/${loop.requiredApexCount} kartu tertinggi faksi telah berkumpul! Tekan "Panggil The Null" untuk mengakhiri Loop Abadi.`,
      cardId: THE_NULL_CARD_ID,
    });
  } else if (sealGained && lastCardDef) {
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: actorSeatId ?? '',
      kind: 'eternal_loop',
      title: `Segel Pantheon Bertambah (${loop.collectedApexCardIds.length}/${loop.requiredApexCount})`,
      subtitle: `${lastCardDef.name} membuka resonansi menuju Outer Void Pantheon.`,
      cardId: lastCardDef.id,
    });
  }
}

function activateEternalLoop(
  state: ServerGameState,
  triggeredBySeatId: string
): void {
  state.thereIsNoGodUsedInMatch = true;
  const apexCards = getFactionApexCards(state.factionsSnapshot);
  const { mode, required } = computeRequiredApexCount(state, apexCards.length);

  state.eternalLoop = {
    active: true,
    triggeredBySeatId,
    triggeredRound: state.round,
    loopCycleCount: 0,
    nullRitualMode: mode,
    requiredApexCount: required,
    collectedApexCardIds: [],
    collectedApexFactionIds: [],
    nullReady: false,
    resolvedByNullSeatId: null,
  };

  for (const sId of state.turnOrder) {
    const p = state.players[sId];
    if (p && !isSeatEliminated(state, sId)) {
      p.passed = false;
    }
  }
  scanBoardForApexSeals(state, triggeredBySeatId, false);

  const loop = state.eternalLoop;
  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: triggeredBySeatId,
    kind: 'eternal_loop',
    title: '∞ LOOP ABADI DIMULAI — THERE IS NO GOD!',
    subtitle:
      `Tak ada yang bisa menang! Batas baris kini ∞ & kartu otomatis terisi. Kumpulkan ${loop.requiredApexCount} Segel Kartu Tertinggi faksi untuk memanggil The Null (${loop.collectedApexCardIds.length}/${loop.requiredApexCount}).`,
    cardId: THERE_IS_NO_GOD_CARD_ID,
  });
}

let loopRefillSeq = 0;

function refillHandInEternalLoop(
  state: ServerGameState,
  seatId: string,
  count: number = 4,
  rng: () => number = Math.random
): number {
  const player = state.players[seatId];
  if (!player || isSeatEliminated(state, seatId)) return 0;

  // Purge any accidental There is No God or The Null from discard/deck before recycling
  player.discardPile = player.discardPile.filter(
    (c) => !isThereIsNoGodCard(c.cardId) && c.cardId !== THE_NULL_CARD_ID
  );
  player.discardCount = player.discardPile.length;

  let drawn = drawCardsWithRecycle(player, count, rng);
  if (drawn >= count) return drawn;

  const banSet = new Set(state.config.bannedCardIds ?? []);
  const pool: CardDefinition[] = [];
  if (state.config.allOfOne) {
    for (const f of Object.values(state.factionsSnapshot)) {
      if (f.id === 'npc_goblin_horde' || f.cards.length === 0) continue;
      for (const c of f.cards) {
        if (
          !isRitualOnlyCard(c) &&
          !c.conquestOnly &&
          !isThereIsNoGodCard(c) &&
          !banSet.has(c.id)
        ) {
          pool.push(c);
        }
      }
    }
  } else {
    const ownFaction =
      state.factionsSnapshot[player.factionId] ?? STARTER_FACTIONS[0];
    for (const c of ownFaction.cards) {
      if (
        !isRitualOnlyCard(c) &&
        !c.conquestOnly &&
        !isThereIsNoGodCard(c) &&
        !banSet.has(c.id)
      ) {
        pool.push(c);
      }
    }
  }

  if (pool.length === 0) {
    pool.push(
      ...STARTER_FACTIONS[0].cards.filter(
        (c) => !isRitualOnlyCard(c) && !isThereIsNoGodCard(c) && !banSet.has(c.id)
      )
    );
  }

  if (
    state.eternalLoop?.active &&
    !state.eternalLoop.nullReady &&
    drawn < count
  ) {
    const loop = state.eternalLoop;
    const collectible = getCollectibleApexSealsForState(state);
    const alreadyHeld = new Set(player.hand.map((h) => h.cardId));
    const missingSealCards = pool.filter(
      (c) =>
        collectible.has(c.id) &&
        !loop.collectedApexCardIds.includes(c.id) &&
        !alreadyHeld.has(c.id)
    );
    if (missingSealCards.length > 0 && !pool.every((c) => alreadyHeld.has(c.id))) {
      const pickedSeal =
        missingSealCards[Math.floor(rng() * missingSealCards.length) % missingSealCards.length];
      loopRefillSeq += 1;
      player.hand.push({
        uid: `${seatId}_loop_${Date.now()}_${loopRefillSeq}_${pickedSeal.id}`,
        cardId: pickedSeal.id,
      });
      drawn += 1;
    }
  }

  while (drawn < count && pool.length > 0) {
    const picked = pool[Math.floor(rng() * pool.length) % pool.length];
    loopRefillSeq += 1;
    player.hand.push({
      uid: `${seatId}_loop_${Date.now()}_${loopRefillSeq}_${picked.id}`,
      cardId: picked.id,
    });
    drawn += 1;
  }
  return drawn;
}

function isCosmicIndestructible(
  cardOrId: string | { cardId: string; immortal?: boolean }
): boolean {
  if (typeof cardOrId === 'string') {
    return isThereIsNoGodCard(cardOrId) || cardOrId === THE_NULL_CARD_ID;
  }
  return (
    Boolean(cardOrId.immortal) ||
    isThereIsNoGodCard(cardOrId.cardId) ||
    cardOrId.cardId === THE_NULL_CARD_ID
  );
}

/**
 * Sir Aldric Ironcrown (when not Locked) cannot be one-hit from above 1 Power:
 * a fatal strike/execute/scorch leaves him standing at 1 Power and absorbs the blow.
 * Counters: Lock first, Banish, or finish him with a 2nd hit once at 1 Power.
 */
function isAntiOneHitUnit(card: BoardCard): boolean {
  return card.cardId === 'lok_aldric' && !card.locked;
}

function trySurviveOneHit(
  card: BoardCard,
  incomingDamage: number,
  label: string
): boolean {
  if (!isAntiOneHitUnit(card)) return false;
  const currentEffective =
    card.power + card.permanentBonus + card.revealBonus + (card.tempPower ?? 0);
  if (currentEffective <= 1) return false;
  const absorbed = Math.max(incomingDamage, currentEffective - 1);
  card.shield = false;
  card.tempPower = 0;
  card.armor = 0;
  card.permanentBonus = 1 - card.power - card.revealBonus;
  card.absorbedHitsValue = (card.absorbedHitsValue ?? 0) + absorbed;
  card.bonusHistory.push({
    label: `${label} (Anti One-Hit — Bertahan di 1 Power!)`,
    delta: -(currentEffective - 1),
  });
  return true;
}

function banishAllThereIsNoGod(state: ServerGameState): number {
  let banished = 0;
  for (const sId of state.turnOrder) {
    const p = state.players[sId];
    if (p) {
      const keepHand: CardInstance[] = [];
      for (const c of p.hand) {
        if (isThereIsNoGodCard(c.cardId)) {
          recordBanish(p, c);
          banished += 1;
        } else {
          keepHand.push(c);
        }
      }
      p.hand = keepHand;

      const keepDeck: CardInstance[] = [];
      for (const c of p.deck) {
        if (isThereIsNoGodCard(c.cardId)) {
          recordBanish(p, c);
          banished += 1;
        } else {
          keepDeck.push(c);
        }
      }
      p.deck = keepDeck;

      const keepDiscard: CardInstance[] = [];
      for (const c of p.discardPile) {
        if (isThereIsNoGodCard(c.cardId)) {
          recordBanish(p, c);
          banished += 1;
        } else {
          keepDiscard.push(c);
        }
      }
      p.discardPile = keepDiscard;
      p.discardCount = p.discardPile.length;
    }

    const sb = state.board[sId];
    if (!sb) continue;
    for (const rk of ['front', 'back'] as BoardRowKey[]) {
      const keepRow: BoardCard[] = [];
      for (const bc of sb[rk]) {
        if (isThereIsNoGodCard(bc.cardId)) {
          recordBanish(state.players[bc.ownerSeatId] ?? p, bc);
          banished += 1;
        } else {
          keepRow.push(bc);
        }
      }
      sb[rk] = keepRow;
    }
  }
  return banished;
}

function tryConsumeTpForDebuff(
  card: BoardCard,
  debuffCost: number,
  label: string
): { blocked: boolean; spent: number } {
  if (isCosmicIndestructible(card)) {
    return { blocked: true, spent: 0 };
  }
  const currentTp = Math.max(0, card.tempPower ?? 0);
  if (currentTp <= 0) {
    return { blocked: false, spent: 0 };
  }
  const spent = Math.min(currentTp, Math.max(1, debuffCost));
  card.tempPower = currentTp - spent;
  card.bonusHistory.push({
    label: `${label} (Debuff Ditahan TP -${spent})`,
    delta: 0,
  });
  return { blocked: true, spent };
}

function applyDamageToUnit(
  card: BoardCard,
  amount: number,
  label: string
): {
  blockedByShield: boolean;
  tpAbsorbed: number;
  armorAbsorbed: number;
  powerLost: number;
  summary: string;
} {
  if (amount <= 0) {
    return {
      blockedByShield: false,
      tpAbsorbed: 0,
      armorAbsorbed: 0,
      powerLost: 0,
      summary: 'tanpa damage',
    };
  }
  if (isCosmicIndestructible(card)) {
    return {
      blockedByShield: false,
      tpAbsorbed: 0,
      armorAbsorbed: 0,
      powerLost: 0,
      summary: 'kebal mutlak (Entitas Kosmik)!',
    };
  }
  if (card.immortal) {
    const adaptGain = card.adaptive ? (card.power >= 50 ? 20 : 1) : 0;
    if (adaptGain > 0) {
      card.permanentBonus += adaptGain;
      card.bonusHistory.push({ label: `Adaptasi (${label})`, delta: adaptGain });
    }
    return {
      blockedByShield: false,
      tpAbsorbed: 0,
      armorAbsorbed: 0,
      powerLost: 0,
      summary: adaptGain > 0 ? `IMMORTAL! Kebal & Adaptasi +${adaptGain} Power!` : 'IMMORTAL! Kebal dari kerusakan!',
    };
  }
  if (card.shield) {
    card.shield = false;
    card.absorbedHitsValue = (card.absorbedHitsValue ?? 0) + amount;
    card.bonusHistory.push({ label: `${label} (Ditahan Shield)`, delta: 0 });
    return {
      blockedByShield: true,
      tpAbsorbed: 0,
      armorAbsorbed: 0,
      powerLost: 0,
      summary: 'ditahan Shield!',
    };
  }
  const currentTp = Math.max(0, card.tempPower ?? 0);
  const tpAbsorbed = Math.min(currentTp, amount);
  card.tempPower = currentTp - tpAbsorbed;
  const afterTp = amount - tpAbsorbed;

  const currentArmor = Math.max(0, card.armor ?? 0);
  const armorAbsorbed = Math.min(currentArmor, afterTp);
  const powerLost = afterTp - armorAbsorbed;
  card.armor = currentArmor - armorAbsorbed;
  card.absorbedHitsValue =
    (card.absorbedHitsValue ?? 0) + tpAbsorbed + armorAbsorbed + powerLost;
  if (powerLost > 0) {
    const preEff = card.power + card.permanentBonus + card.revealBonus;
    if (isAntiOneHitUnit(card) && preEff > 1 && preEff - powerLost < 1) {
      const clampedLoss = preEff - 1;
      card.permanentBonus -= clampedLoss;
      card.bonusHistory.push({
        label: `${label} (Anti One-Hit — Bertahan di 1 Power!)`,
        delta: -clampedLoss,
      });
    } else {
      card.permanentBonus -= powerLost;
      const absorbedNotes: string[] = [];
      if (tpAbsorbed > 0) absorbedNotes.push(`TP -${tpAbsorbed}`);
      if (armorAbsorbed > 0) absorbedNotes.push(`Armor -${armorAbsorbed}`);
      card.bonusHistory.push({
        label:
          absorbedNotes.length > 0 ? `${label} (${absorbedNotes.join(', ')})` : label,
        delta: -powerLost,
      });
    }
  } else {
    const absorbedNotes: string[] = [];
    if (tpAbsorbed > 0) absorbedNotes.push(`TP -${tpAbsorbed}`);
    if (armorAbsorbed > 0) absorbedNotes.push(`Armor -${armorAbsorbed}`);
    card.bonusHistory.push({
      label: `${label} (Diserap ${absorbedNotes.join(', ')})`,
      delta: 0,
    });
  }
  const parts: string[] = [];
  if (powerLost > 0) parts.push(`-${powerLost} poin`);
  if (tpAbsorbed > 0) parts.push(`-${tpAbsorbed} TP`);
  if (armorAbsorbed > 0) parts.push(`-${armorAbsorbed} Armor`);
  return {
    blockedByShield: false,
    tpAbsorbed,
    armorAbsorbed,
    powerLost,
    summary: parts.join(', '),
  };
}

function absorbRowScarIfPresent(
  state: ServerGameState,
  boardCard: BoardCard,
  rowSeatId: string,
  targetRow: BoardRowKey
): number {
  if (!state.config.mechanics.scars) return 0;
  const scar = state.board[rowSeatId]?.scars[targetRow];
  if (!scar) return 0;

  const cosmic = isCosmicMatch(state);
  const delta =
    boardCard.element === scar ? (cosmic ? 50 : 2) : cosmic ? 25 : 1;
  boardCard.permanentBonus += delta;
  boardCard.bonusHistory.push({
    label: `Jejak ${ELEMENT_META[scar]?.label ?? scar}`,
    delta,
  });
  state.board[rowSeatId].scars[targetRow] = null;
  return delta;
}

function findStrongestFaceUpUnit(
  state: ServerGameState,
  seatId: string,
  rowScope?: BoardRowKey,
  excludeUid?: string,
  excludeImmune = false,
  excludeCosmicIndestructible = false
): { card: BoardCard; row: BoardRowKey; index: number; effectiveScore: number } | null {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return null;

  const rows: BoardRowKey[] = rowScope ? [rowScope] : ['front', 'back'];
  let best: {
    card: BoardCard;
    row: BoardRowKey;
    index: number;
    effectiveScore: number;
  } | null = null;

  for (const r of rows) {
    const breakdown = computeRowBreakdown(
      seatBoard[r],
      r,
      seatBoard.weather[r],
      state.arena,
      state.config.mechanics
    );
    for (let idx = 0; idx < seatBoard[r].length; idx++) {
      const card = seatBoard[r][idx];
      if (card.faceDown || card.uid === excludeUid) continue;
      if (excludeImmune && card.immune) continue;
      if (excludeCosmicIndestructible && isCosmicIndestructible(card)) continue;
      const score = breakdown.units[card.uid]?.total ?? card.power;
      if (!best || score > best.effectiveScore) {
        best = { card, row: r, index: idx, effectiveScore: score };
      }
    }
  }
  return best;
}

function findFaceUpUnitByUid(
  state: ServerGameState,
  seatId: string,
  uid: string,
  allowImmune = true
): { card: BoardCard; row: BoardRowKey; index: number } | null {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return null;
  for (const r of ['front', 'back'] as BoardRowKey[]) {
    const idx = seatBoard[r].findIndex(
      (c) => c.uid === uid && !c.faceDown && (allowImmune || !c.immune)
    );
    if (idx !== -1) {
      return { card: seatBoard[r][idx], row: r, index: idx };
    }
  }
  return null;
}

function findEnemyUnitByUidAcrossOpponents(
  state: ServerGameState,
  actorSeatId: string,
  uid: string,
  preferredSeatId?: string,
  allowImmune = false
): { seatId: string; card: BoardCard; row: BoardRowKey; index: number } | null {
  const oppIds = getOpponentSeatIds(state, actorSeatId);
  const ordered =
    preferredSeatId && oppIds.includes(preferredSeatId)
      ? [preferredSeatId, ...oppIds.filter((id) => id !== preferredSeatId)]
      : oppIds;
  for (const sId of ordered) {
    const found = findFaceUpUnitByUid(state, sId, uid, allowImmune);
    if (found) return { seatId: sId, ...found };
  }
  return null;
}

function findStrongestOpponentUnit(
  state: ServerGameState,
  actorSeatId: string,
  preferredSeatId?: string,
  excludeImmune = false,
  excludeCosmicIndestructible = false
): {
  seatId: string;
  card: BoardCard;
  row: BoardRowKey;
  index: number;
  effectiveScore: number;
} | null {
  const oppIds = getOpponentSeatIds(state, actorSeatId);
  if (preferredSeatId && oppIds.includes(preferredSeatId)) {
    const hit = findStrongestFaceUpUnit(
      state,
      preferredSeatId,
      undefined,
      undefined,
      excludeImmune,
      excludeCosmicIndestructible
    );
    if (hit) return { seatId: preferredSeatId, ...hit };
  }
  let best: {
    seatId: string;
    card: BoardCard;
    row: BoardRowKey;
    index: number;
    effectiveScore: number;
  } | null = null;
  for (const sId of oppIds) {
    const hit = findStrongestFaceUpUnit(
      state,
      sId,
      undefined,
      undefined,
      excludeImmune,
      excludeCosmicIndestructible
    );
    if (hit && (!best || hit.effectiveScore > best.effectiveScore)) {
      best = { seatId: sId, ...hit };
    }
  }
  return best;
}

function findActiveTauntUnit(
  state: ServerGameState,
  seatId: string,
  rowScope?: BoardRowKey
): {
  seatId: string;
  card: BoardCard;
  row: BoardRowKey;
  index: number;
  effectiveScore: number;
} | null {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return null;
  const rows: BoardRowKey[] = rowScope ? [rowScope] : ['front', 'back'];
  let best: {
    seatId: string;
    card: BoardCard;
    row: BoardRowKey;
    index: number;
    effectiveScore: number;
  } | null = null;

  for (const r of rows) {
    const breakdown = computeRowBreakdown(
      seatBoard[r],
      r,
      seatBoard.weather[r],
      state.arena,
      state.config.mechanics
    );
    for (let idx = 0; idx < seatBoard[r].length; idx++) {
      const card = seatBoard[r][idx];
      if (card.faceDown || card.locked || !card.taunt) continue;
      const score = breakdown.units[card.uid]?.total ?? card.power;
      if (!best || score > best.effectiveScore) {
        best = { seatId, card, row: r, index: idx, effectiveScore: score };
      }
    }
  }
  return best;
}

function resolveEnemyTargetWithTaunt<
  T extends {
    seatId: string;
    card: BoardCard;
    row: BoardRowKey;
    index: number;
    effectiveScore?: number;
  },
>(
  state: ServerGameState,
  actorSeatId: string,
  chosenTarget: T | null,
  preferredSeatId?: string
): (T & { effectiveScore: number; redirectedByTaunt?: boolean }) | null {
  if (chosenTarget) {
    const taunt = findActiveTauntUnit(state, chosenTarget.seatId);
    if (taunt && taunt.card.uid !== chosenTarget.card.uid) {
      return { ...taunt, redirectedByTaunt: true } as unknown as T & {
        effectiveScore: number;
        redirectedByTaunt: boolean;
      };
    }
    const sb = state.board[chosenTarget.seatId];
    const eff =
      chosenTarget.effectiveScore ??
      (sb
        ? computeRowBreakdown(
            sb[chosenTarget.row],
            chosenTarget.row,
            sb.weather[chosenTarget.row],
            state.arena,
            state.config.mechanics
          ).units[chosenTarget.card.uid]?.total ?? chosenTarget.card.power
        : chosenTarget.card.power);
    return { ...chosenTarget, effectiveScore: eff };
  }
  if (preferredSeatId && preferredSeatId !== actorSeatId) {
    const taunt = findActiveTauntUnit(state, preferredSeatId);
    if (taunt) {
      return { ...taunt, redirectedByTaunt: true } as unknown as T & {
        effectiveScore: number;
        redirectedByTaunt: boolean;
      };
    }
  }
  return null;
}

function refreshReadyOrders(state: ServerGameState, seatId: string): void {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return;
  for (const r of ['front', 'back'] as BoardRowKey[]) {
    for (const unit of seatBoard[r]) {
      if (unit.faceDown || unit.locked) continue;
      const res = findCardInFactions(
        state.factionsSnapshot,
        unit.cardId,
        unit.factionId
      );
      if (res?.card.orderEffect && res.card.orderEffect !== 'none') {
        if (
          res.card.orderEffect === 'clone_self' &&
          (unit.isClone || unit.cloneOrderUsed)
        ) {
          unit.orderReady = false;
          unit.orderUsed = true;
          continue;
        }
        if (unit.orderUsed) continue;
        unit.orderReady = true;
      }
    }
  }
}

function claimBountyIfMarked(
  state: ServerGameState,
  killerSeatId: string | undefined,
  victimSeatId: string,
  card: BoardCard
): void {
  if (!card.bounty || !killerSeatId || killerSeatId === victimSeatId) return;
  card.bounty = false;
  const killer = state.players[killerSeatId];
  if (!killer) return;

  let drawn = false;
  if (killer.deck.length > 0) {
    killer.hand.push(killer.deck.shift()!);
    drawn = true;
  }

  const bestAlly = findStrongestFaceUpUnit(state, killerSeatId);
  const bountyBuff = isCosmicMatch(state) ? 60 : 2;
  if (bestAlly) {
    bestAlly.card.permanentBonus += bountyBuff;
    bestAlly.card.bonusHistory.push({ label: 'Klaim Buruan', delta: bountyBuff });
  }

  const victimRes = findCardInFactions(
    state.factionsSnapshot,
    card.cardId,
    card.factionId
  );
  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: killerSeatId,
    kind: 'bounty_claim',
    title: `Buruan Diklaim!`,
    subtitle: `${killer.name} mengklaim buruan atas ${victimRes?.card.name ?? 'unit lawan'}${drawn ? ' (+1 kartu' : ''}${bestAlly ? `${drawn ? ', ' : ' ('}sekutu terkuat +${bountyBuff})` : drawn ? ')' : '.'}`,
    cardId: card.cardId,
    highlightCardUid: bestAlly?.card.uid,
  });
}

function isCosmicMatch(state: ServerGameState): boolean {
  if (isCosmicFactionSet(state.factionsSnapshot)) return true;
  for (const sId of state.turnOrder) {
    const sb = state.board[sId];
    if (!sb) continue;
    if (
      sb.front.some((c) => !c.faceDown && c.power >= COSMIC_POWER_THRESHOLD) ||
      sb.back.some((c) => !c.faceDown && c.power >= COSMIC_POWER_THRESHOLD)
    ) {
      return true;
    }
  }
  return false;
}

function offerRelicChoicesForAll(
  state: ServerGameState,
  rng: () => number = Math.random
): void {
  if (state.round > 2) return;
  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    if (!p || isSeatEliminated(state, seatId)) continue;
    p.relicUsedThisRound = false;
    const pool = shuffleArray(
      RELIC_IDS.filter((id) => id !== p.activeRelic),
      rng
    );
    p.relicChoices = pool.slice(0, 3);
  }
}

export function pickRelic(
  state: ServerGameState,
  seatId: string,
  relicId: RelicId
): { ok: boolean; error?: string } {
  const player = state.players[seatId];
  if (!player) return { ok: false, error: 'Pemain tidak ditemukan.' };
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Relic hanya bisa dipilih saat fase bertanding.' };
  }
  if (!player.relicChoices || !player.relicChoices.includes(relicId)) {
    return { ok: false, error: 'Pilihan Relic tidak tersedia.' };
  }
  player.activeRelic = relicId;
  player.relicChoices = [];
  player.relicUsedThisRound = false;
  const meta = RELIC_CATALOG[relicId];
  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'tech_pick',
    title: `Relic Aktif: ${meta.name}`,
    subtitle: `${player.name} memilih Relic ${meta.name} — ${meta.description}`,
  });
  return { ok: true };
}

function applyRelicOnUnitPlay(
  state: ServerGameState,
  seatId: string,
  row: BoardRowKey,
  boardCard: BoardCard,
  cardDef: CardDefinition
): string | null {
  const player = state.players[seatId];
  if (!player?.activeRelic) return null;
  const cosmic = isCosmicMatch(state);
  const relic = player.activeRelic;

  if (relic === 'eternal_ink' && !player.relicUsedThisRound) {
    player.relicUsedThisRound = true;
    const gain = cosmic ? 70 : 3;
    boardCard.armor = (boardCard.armor ?? 0) + gain;
    boardCard.bonusHistory.push({ label: 'Relic: Tinta Abadi', delta: 0 });
    return `Relic Tinta Abadi (+${gain} Armor)`;
  }
  if (relic === 'aether_mirror' && !player.relicUsedThisRound) {
    player.relicUsedThisRound = true;
    boardCard.shield = true;
    boardCard.bonusHistory.push({ label: 'Relic: Cermin Aether (Shield)', delta: 0 });
    return 'Relic Cermin Aether (Shield 1x)';
  }
  if (
    relic === 'chrono_bell' &&
    !player.relicUsedThisRound &&
    cardDef.orderEffect &&
    cardDef.orderEffect !== 'none'
  ) {
    player.relicUsedThisRound = true;
    boardCard.orderReady = true;
    return 'Relic Lonceng Krono (Order Langsung Siap!)';
  }
  if (relic === 'quill_of_fate' && row === 'front') {
    const gain = cosmic ? 45 : 2;
    boardCard.permanentBonus += gain;
    boardCard.bonusHistory.push({ label: 'Relic: Pena Takdir', delta: gain });
    return `Relic Pena Takdir (+${gain})`;
  }
  if (relic === 'abyss_grimoire' && row === 'back') {
    const gain = cosmic ? 45 : 2;
    boardCard.permanentBonus += gain;
    boardCard.bonusHistory.push({ label: 'Relic: Grimoire Jurang', delta: gain });
    return `Relic Grimoire Jurang (+${gain})`;
  }
  return null;
}

function applyLoreBondOnPlay(
  state: ServerGameState,
  seatId: string,
  row: BoardRowKey,
  boardCard: BoardCard,
  cardDef: CardDefinition
): string | null {
  const ownBoard = state.board[seatId];
  if (!ownBoard) return null;
  const cosmic = isCosmicMatch(state);
  const allAllies = [...ownBoard.front, ...ownBoard.back].filter(
    (c) => !c.faceDown && c.uid !== boardCard.uid
  );

  // 1. Japan Rival Clash: Amaterasu vs Shuten-doji on opposing boards
  if (cardDef.id === 'jpn_amaterasu' || cardDef.id === 'jpn_shuten') {
    const rivalId = cardDef.id === 'jpn_amaterasu' ? 'jpn_shuten' : 'jpn_amaterasu';
    for (const oppId of state.turnOrder) {
      if (oppId === seatId || !state.board[oppId]) continue;
      const oppAll = [...state.board[oppId].front, ...state.board[oppId].back];
      const rival = oppAll.find((c) => !c.faceDown && c.cardId === rivalId);
      if (rival) {
        const gain = cosmic ? 80 : 3;
        boardCard.permanentBonus += gain;
        rival.permanentBonus += gain;
        boardCard.bonusHistory.push({ label: 'Rival Lore: Matahari vs Iblis', delta: gain });
        rival.bonusHistory.push({ label: 'Rival Lore: Matahari vs Iblis', delta: gain });
        return `RIVAL LORE! Amaterasu & Shuten-dōji saling menantang (+${gain} Power keduanya)!`;
      }
    }
  }

  // 2. Lovecraft Eldritch Dread: Cthulhu + Nyarlathotep / Yog-Sothoth
  const eldritchIds = new Set(['lov_cthulhu', 'lov_nyarla', 'lov_yog']);
  if (eldritchIds.has(cardDef.id)) {
    const partner = allAllies.find((c) => eldritchIds.has(c.cardId));
    if (partner) {
      const gain = cosmic ? 75 : 3;
      boardCard.permanentBonus += gain;
      boardCard.bonusHistory.push({ label: 'Ikatan Lore: Eldritch Dread', delta: gain });
      const oppTarget = findStrongestOpponentUnit(state, seatId, undefined, false, true);
      if (oppTarget) {
        applyDamageToUnit(oppTarget.card, cosmic ? 80 : 2, 'Eldritch Dread');
      }
      return `IKATAN ELDRITCH! ${cardDef.name} bersinergi (+${gain} Power & mengikis lawan)!`;
    }
  }

  // 3. Classic Faction Mythic/Legendary Lore Bond (Greek, Norse, Egypt, China, Nusantara, Kosemen)
  const classicBondFactions: Record<string, string> = {
    faction_greek: 'Dewata Olympus',
    faction_norse: 'Sumpah Asgard',
    faction_egypt: 'Perjanjian Firaun',
    faction_china: 'Mandat Langit',
    faction_nusantara: 'Sumpah Nusantara',
    faction_kosemen: 'Evolusi Galaksi',
  };
  const bondLabel = classicBondFactions[boardCard.factionId];
  if (bondLabel && (cardDef.rarity === 'mythic' || cardDef.rarity === 'legendary')) {
    const partner = allAllies.find((c) => {
      if (c.factionId !== boardCard.factionId) return false;
      const r = findCardInFactions(state.factionsSnapshot, c.cardId, c.factionId);
      return r?.card.rarity === 'mythic' || r?.card.rarity === 'legendary';
    });
    if (partner) {
      const gain = cosmic ? 70 : 2;
      const armGain = cosmic ? 45 : 2;
      boardCard.permanentBonus += gain;
      boardCard.armor = (boardCard.armor ?? 0) + armGain;
      boardCard.bonusHistory.push({ label: `Ikatan Lore: ${bondLabel}`, delta: gain });
      return `IKATAN LORE (${bondLabel}): +${gain} Power & +${armGain} Armor!`;
    }
  }

  return null;
}

function triggerHelenaChaosModeIfDimitriDied(
  state: ServerGameState,
  ownerSeatId: string,
  dyingCard: BoardCard
): void {
  // Blood Seal Relic trigger on any ally death
  const ownerPlayer = state.players[ownerSeatId];
  if (ownerPlayer?.activeRelic === 'blood_seal' && !dyingCard.faceDown) {
    const ownerBoard = state.board[ownerSeatId];
    if (ownerBoard) {
      const allies = [...ownerBoard.front, ...ownerBoard.back].filter(
        (c) => !c.faceDown && c.uid !== dyingCard.uid
      );
      if (allies.length > 0) {
        allies.sort(
          (a, b) => b.power + b.permanentBonus - (a.power + a.permanentBonus)
        );
        const gain = isCosmicMatch(state) ? 65 : 2;
        allies[0].permanentBonus += gain;
        allies[0].bonusHistory.push({ label: 'Relic: Segel Darah', delta: gain });
      }
    }
  }

  if (dyingCard.cardId !== 'ron_dimitri' || dyingCard.faceDown) return;
  const ownerBoard = state.board[ownerSeatId];
  if (!ownerBoard) return;
  for (const rk of ['front', 'back'] as BoardRowKey[]) {
    for (const unit of ownerBoard[rk]) {
      if (unit.cardId === 'ron_helena' && !unit.faceDown && !unit.chaosMode) {
        const convertedTp = Math.max(0, unit.tempPower ?? 0);
        const shieldBonus = unit.shield ? (isCosmicMatch(state) ? 180 : 4) : 0;
        const rageBonus = isCosmicMatch(state) ? 450 : 12;
        const totalGain = convertedTp + shieldBonus + rageBonus;
        unit.chaosMode = true;
        unit.shield = false;
        unit.tempPower = 0;
        unit.permanentBonus += totalGain;
        unit.bonusHistory.push({
          label: 'CHAOS MODE (Amarah Dimitri Gugur!)',
          delta: totalGain,
        });
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: ownerSeatId,
          kind: 'deathwish',
          title: 'HELENA CHAOS MODE!',
          subtitle: `Dimitri gugur! Helena Finch murka — Shield & TP dilebur menjadi +${totalGain} Power! Ia akan menghilang setelah ronde ini.`,
          cardId: 'ron_helena',
          highlightCardUid: unit.uid,
          targetRow: { seatId: ownerSeatId, row: rk },
        });
      }
    }
  }
}

function handleIssue1UnitElimination(
  state: ServerGameState,
  ownerSeatId: string,
  row: BoardRowKey,
  card: BoardCard
): void {
  const owner = state.players[ownerSeatId];
  const rowArr = state.board[ownerSeatId]?.[row];
  if (!owner || !rowArr) return;

  // 1. Hunter Mark Detonation: when a marked unit dies, blast opposite row (up to 4 units)
  if (card.hunterMarked) {
    const oppRowKey: BoardRowKey = row === 'front' ? 'back' : 'front';
    const oppRowArr = state.board[ownerSeatId]?.[oppRowKey] ?? [];
    let blasted = 0;
    for (const u of oppRowArr) {
      if (u.faceDown || isCosmicIndestructible(u)) continue;
      if (blasted >= 4) break;
      const dmg = 140;
      u.permanentBonus -= dmg;
      u.bonusHistory.push({ label: 'Ledakan Hunter Mark', delta: -dmg });
      blasted += 1;
    }
    if (blasted > 0) {
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: ownerSeatId,
        kind: 'deathwish',
        title: 'HUNTER MARK TERPICU!',
        subtitle: `Tanda pemburu meledak ke baris ${oppRowKey === 'front' ? 'Depan' : 'Belakang'} (${blasted} unit terkena -140 Power)!`,
        cardId: card.cardId,
        targetRow: { seatId: ownerSeatId, row: oppRowKey },
      });
    }
  }

  // 2. Abyssal Kraken Execute Resistance: resists elimination up to executeResistLeft times
  if ((card.executeResistLeft ?? 0) > 0 && !card.locked) {
    const remaining = (card.executeResistLeft ?? 1) - 1;
    // Pop from discardPile if it was just added
    const dIdx = owner.discardPile.findIndex((d) => d.uid === card.uid);
    if (dIdx !== -1) owner.discardPile.splice(dIdx, 1);
    const revivedKraken: BoardCard = {
      ...card,
      executeResistLeft: remaining,
      shield: true,
      armor: Math.max(80, Math.floor((card.armor ?? 120) * 0.75)),
      permanentBonus: card.permanentBonus - 35,
      bonusHistory: [
        ...card.bonusHistory,
        { label: `Kraken Tahan Eksekusi (sisa ${remaining}x)`, delta: -35 },
      ],
    };
    rowArr.push(revivedKraken);
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: ownerSeatId,
      kind: 'system',
      title: 'ABYSSAL KRAKEN MENAHAN EKSEKUSI!',
      subtitle: `Tentakel Kraken menolak gugur! Perisai pulih kembali (sisa tahan ${remaining}x).`,
      cardId: card.cardId,
      highlightCardUid: revivedKraken.uid,
      targetRow: { seatId: ownerSeatId, row },
    });
    return;
  }

  // 3. Captain Ruebeu First-Elimination Evasion: dodges into Deck on first elimination
  if (card.evadeToDeckOnce && !card.evadedOnce) {
    const alreadyEvaded = owner.evadedCardIds?.includes(card.cardId);
    if (!alreadyEvaded) {
      owner.evadedCardIds = [...(owner.evadedCardIds ?? []), card.cardId];
      const dIdx = owner.discardPile.findIndex((d) => d.uid === card.uid);
      if (dIdx !== -1) owner.discardPile.splice(dIdx, 1);
      owner.deck.push({
        uid: `evade_${card.cardId}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        cardId: card.cardId,
      });
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: ownerSeatId,
        kind: 'play_card',
        title: 'RUEBEU MENGELAK KE DECK!',
        subtitle: 'Captain Ruebeu donn Edolf lolos dari eliminasi pertama dan kembali ke Deck (deploy kedua mengaktifkan ulang semua skill!).',
        cardId: card.cardId,
        targetRow: { seatId: ownerSeatId, row },
      });
      return;
    }
  }

  // 4. Zugo, The Boneeater Endless Revival: revives stronger than killer + steals strongest buff + unlocks Aether Execute Order
  if (card.zugoUndying) {
    const dIdx = owner.discardPile.findIndex((d) => d.uid === card.uid);
    if (dIdx !== -1) owner.discardPile.splice(dIdx, 1);
    // Find strongest enemy power on board (proxy for killer power) + strongest buff across all factions
    let killerPower = card.power;
    let bestBuffUnit: BoardCard | null = null;
    let bestBuffVal = 0;
    for (const sId of state.turnOrder) {
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        for (const u of state.board[sId]?.[rk] ?? []) {
          if (u.faceDown || u.uid === card.uid) continue;
          const total = Math.max(1, u.power + u.permanentBonus + (u.tempPower ?? 0));
          if (sId !== ownerSeatId && total > killerPower) killerPower = total;
          if (u.permanentBonus > bestBuffVal) {
            bestBuffVal = u.permanentBonus;
            bestBuffUnit = u;
          }
        }
      }
    }
    let stolenBuff = 0;
    if (bestBuffUnit && bestBuffVal > 0) {
      stolenBuff = bestBuffVal;
      bestBuffUnit.permanentBonus -= stolenBuff;
      bestBuffUnit.bonusHistory.push({ label: 'Dicuri Zugo The Boneeater', delta: -stolenBuff });
    }
    const nextPower = Math.max(card.power + 90, killerPower + 60);
    const nextReviveCount = (card.reviveCount ?? 0) + 1;
    const revivedZugo: BoardCard = {
      ...card,
      power: nextPower,
      permanentBonus: stolenBuff,
      shield: true,
      locked: false,
      reviveCount: nextReviveCount,
      orderReady: true,
      orderUsed: false,
      deathwishTriggered: false,
      bonusHistory: [
        ...card.bonusHistory,
        {
          label: `Bangkit #${nextReviveCount} (Power ${nextPower}${stolenBuff > 0 ? ` + Curi Buff ${stolenBuff}` : ''})`,
          delta: nextPower - card.power + stolenBuff,
        },
      ],
    };
    rowArr.push(revivedZugo);
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: ownerSeatId,
      kind: 'play_card',
      title: 'ZUGO THE BONEEATER BANGKIT!',
      subtitle: `Bangkit #${nextReviveCount} dengan ${nextPower} Power${stolenBuff > 0 ? ` & mencuri +${stolenBuff} buff terkuat` : ''}! Order Eksekusi Aether kini SIAP!`,
      cardId: card.cardId,
      highlightCardUid: revivedZugo.uid,
      targetRow: { seatId: ownerSeatId, row },
    });
    return;
  }

  // 5. Undead Faction 1x Undying Revival (bypassed if undyingUsed was marked true by Judgement Banish)
  if (card.undyingOnce && !card.undyingUsed && !card.locked) {
    const dIdx = owner.discardPile.findIndex((d) => d.uid === card.uid);
    if (dIdx !== -1) owner.discardPile.splice(dIdx, 1);
    const revivedPower = Math.max(40, Math.round(card.power * 0.6));
    const revivedUnit: BoardCard = {
      ...card,
      power: revivedPower,
      permanentBonus: 0,
      shield: false,
      undyingUsed: true,
      reviveCount: (card.reviveCount ?? 0) + 1,
      bonusHistory: [
        ...card.bonusHistory,
        { label: 'Kebangkitan Undead (1x)', delta: 0 },
      ],
    };
    rowArr.push(revivedUnit);
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: ownerSeatId,
      kind: 'play_card',
      title: 'MAYAT HIDUP BANGKIT (1X)!',
      subtitle: `Unit Undead bangkit kembali ke baris dengan ${revivedPower} Power!`,
      cardId: card.cardId,
      highlightCardUid: revivedUnit.uid,
      targetRow: { seatId: ownerSeatId, row },
    });
  }
}

function triggerDeathwish(
  state: ServerGameState,
  ownerSeatId: string,
  row: BoardRowKey,
  card: BoardCard,
  index: number,
  alreadyRemoved: boolean
): void {
  triggerHelenaChaosModeIfDimitriDied(state, ownerSeatId, card);
  handleIssue1UnitElimination(state, ownerSeatId, row, card);
  if (card.faceDown || card.locked || card.deathwishTriggered) return;
  const res = findCardInFactions(
    state.factionsSnapshot,
    card.cardId,
    card.factionId
  );
  const dw = res?.card.deathwishEffect;
  if (!dw || dw === 'none') return;

  card.deathwishTriggered = true;
  const val = Math.max(1, res.card.deathwishValue || 2);
  const rowArr = state.board[ownerSeatId]?.[row] ?? [];
  const owner = state.players[ownerSeatId];
  let subtitle = '';

  if (dw === 'buff_neighbors') {
    const neighborIndices = alreadyRemoved
      ? [index - 1, index]
      : [index - 1, index + 1];
    let buffed = 0;
    for (const ni of neighborIndices) {
      const ally = ni >= 0 && ni < rowArr.length ? rowArr[ni] : null;
      if (ally && !ally.faceDown && ally.uid !== card.uid) {
        ally.permanentBonus += val;
        ally.bonusHistory.push({ label: `Wasiat: ${res.card.name}`, delta: val });
        buffed += 1;
      }
    }
    subtitle =
      buffed > 0
        ? `Wasiat: +${val} permanen ke ${buffed} tetangga sebaris.`
        : 'Wasiat aktif, namun tanpa tetangga di baris.';
  } else if (dw === 'damage_enemy_top') {
    const enemy = resolveEnemyTargetWithTaunt(
      state,
      ownerSeatId,
      findStrongestOpponentUnit(state, ownerSeatId)
    );
    if (enemy) {
      const dmg = applyDamageToUnit(enemy.card, val, `Wasiat: ${res.card.name}`);
      const enemyRes = findCardInFactions(
        state.factionsSnapshot,
        enemy.card.cardId,
        enemy.card.factionId
      );
      subtitle = `Wasiat menyerang ${enemyRes?.card.name ?? 'unit lawan'} (${dmg.summary}).`;
      checkPostDamageTriggers(
        state,
        ownerSeatId,
        enemy.seatId,
        enemy.row,
        enemy.card,
        enemy.index,
        dmg.powerLost
      );
    } else {
      subtitle = 'Wasiat aktif tanpa target lawan.';
    }
  } else if (dw === 'draw_card' && owner) {
    const drawTarget = Math.min(2, val);
    let drawn = 0;
    for (let i = 0; i < drawTarget && owner.deck.length > 0; i++) {
      owner.hand.push(owner.deck.shift()!);
      drawn += 1;
    }
    subtitle =
      drawn > 0
        ? `Wasiat menarik +${drawn} kartu dari deck.`
        : 'Wasiat aktif, namun deck sudah habis.';
  } else if (dw === 'summon_graveyard' && owner) {
    const maxPower = val > 0 ? val : 6;
    let bestIdx = -1;
    let bestDef: CardDefinition | null = null;
    let bestFactionId = owner.factionId;
    for (let idx = 0; idx < owner.discardPile.length; idx++) {
      const candidateInst = owner.discardPile[idx];
      const candidateRes = findCardInFactions(
        state.factionsSnapshot,
        candidateInst.cardId,
        owner.factionId
      );
      if (
        candidateRes &&
        candidateRes.card.type === 'unit' &&
        candidateRes.card.id !== res.card.id &&
        !isRitualOnlyCard(candidateRes.card) &&
        !isThereIsNoGodCard(candidateRes.card) &&
        !candidateRes.card.oncePerMatch &&
        candidateRes.card.power <= maxPower &&
        (!bestDef || candidateRes.card.power > bestDef.power)
      ) {
        bestIdx = idx;
        bestDef = candidateRes.card;
        bestFactionId = candidateRes.faction.id;
      }
    }
    if (bestIdx !== -1 && bestDef && rowArr.length < getEffectiveRowLimit(state)) {
      const [picked] = owner.discardPile.splice(bestIdx, 1);
      owner.discardCount = Math.max(0, owner.discardCount - 1);
      const revived = createBoardCard(
        {
          uid: `${picked.uid}_dw_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          cardId: picked.cardId,
        },
        bestDef,
        bestFactionId,
        ownerSeatId,
        false,
        null
      );
      revived.bonusHistory.push({ label: `Wasiat (${res.card.name})`, delta: 0 });
      rowArr.push(revived);
      absorbRowScarIfPresent(state, revived, ownerSeatId, row);
      if (state.eternalLoop?.active) {
        scanBoardForApexSeals(state, ownerSeatId, true);
      }
      subtitle = `Wasiat membangkitkan ${bestDef.name} (${bestDef.power} poin) dari kuburan!`;
    } else {
      subtitle = 'Wasiat aktif, namun tidak ada unit layak di kuburan.';
    }
  } else if (dw === 'grant_tp_neighbors') {
    const neighborIndices = alreadyRemoved
      ? [index - 1, index]
      : [index - 1, index + 1];
    let granted = 0;
    for (const ni of neighborIndices) {
      const ally = ni >= 0 && ni < rowArr.length ? rowArr[ni] : null;
      if (ally && !ally.faceDown && ally.uid !== card.uid) {
        ally.tempPower = (ally.tempPower ?? 0) + val;
        ally.bonusHistory.push({ label: `Wasiat: ${res.card.name} (+${val} TP)`, delta: 0 });
        granted += 1;
      }
    }
    subtitle =
      granted > 0
        ? `Wasiat memberi +${val} TP ke ${granted} tetangga sebaris.`
        : 'Wasiat aktif tanpa tetangga di baris.';
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: ownerSeatId,
    kind: 'deathwish',
    title: `Wasiat Terakhir: ${res.card.name}`,
    subtitle,
    cardId: res.card.id,
    targetRow: { seatId: ownerSeatId, row },
  });
}

function checkPostDamageTriggers(
  state: ServerGameState,
  attackerSeatId: string | undefined,
  victimSeatId: string,
  row: BoardRowKey,
  card: BoardCard,
  index: number,
  powerLost: number
): void {
  if (isCosmicIndestructible(card)) return;
  if (powerLost <= 0 || card.faceDown) return;
  const seatBoard = state.board[victimSeatId];
  if (!seatBoard) return;
  const breakdown = computeRowBreakdown(
    seatBoard[row],
    row,
    seatBoard.weather[row],
    state.arena,
    state.config.mechanics
  );
  const eff = breakdown.units[card.uid]?.total ?? 1;

  if (
    state.config.mode === 'conquest' &&
    state.conquest &&
    attackerSeatId &&
    attackerSeatId !== victimSeatId &&
    state.conquest.coalitionTargetSeatId === victimSeatId &&
    !state.conquest.coalitionClaimedBy.includes(attackerSeatId)
  ) {
    state.conquest.coalitionClaimedBy.push(attackerSeatId);
    const coalBonus = isCosmicMatch(state) ? 60 : 2;
    const ally = findStrongestFaceUpUnit(state, attackerSeatId);
    if (ally) {
      ally.card.permanentBonus += coalBonus;
      ally.card.bonusHistory.push({ label: 'Bonus Koalisi', delta: coalBonus });
    }
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: attackerSeatId,
      kind: 'bounty_claim',
      title: `Bonus Koalisi +${coalBonus} — ${state.players[attackerSeatId]?.name ?? 'Lord'}`,
      subtitle: `Menyerang Target Koalisi (${state.players[victimSeatId]?.name ?? 'Lord'}) untuk +${coalBonus} poin!`,
      highlightCardUid: ally?.card.uid,
    });
  }

  if (eff <= 1) {
    triggerDeathwish(state, victimSeatId, row, card, index, false);
    claimBountyIfMarked(state, attackerSeatId, victimSeatId, card);
  }
}

function triggerTurnEndEngines(state: ServerGameState, seatId: string): void {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return;
  const oppSeat = getOpponentSeatIds(state, seatId)[0];

  for (const row of ['front', 'back'] as BoardRowKey[]) {
    const arr = seatBoard[row];
    for (let i = 0; i < arr.length; i++) {
      const unit = arr[i];
      if (unit.faceDown || unit.locked) continue;
      const resolved = findCardInFactions(
        state.factionsSnapshot,
        unit.cardId,
        unit.factionId
      );
      if (!resolved) continue;

      if (resolved.card.effect === 'engine_neighbor') {
        const val = Math.max(1, resolved.card.effectValue || 1);
        let buffed = 0;
        const left = i > 0 ? arr[i - 1] : null;
        const right = i < arr.length - 1 ? arr[i + 1] : null;
        if (left && !left.faceDown) {
          left.permanentBonus += val;
          left.bonusHistory.push({ label: resolved.card.name, delta: val });
          buffed += 1;
        }
        if (right && !right.faceDown) {
          right.permanentBonus += val;
          right.bonusHistory.push({ label: resolved.card.name, delta: val });
          buffed += 1;
        }
        if (buffed > 0) {
          pushEvent(state, {
            id: nextEventId(),
            timestamp: Date.now(),
            actorSeatId: seatId,
            kind: 'engine_tick',
            title: `Engine: ${resolved.card.name}`,
            subtitle: `+${val} permanen ke ${buffed} unit tetangga di Baris ${row === 'front' ? 'Depan' : 'Belakang'}.`,
            cardId: resolved.card.id,
            highlightCardUid: unit.uid,
            targetRow: { seatId, row },
          });
        }
      } else if (resolved.card.effect === 'engine_damage') {
        const val = Math.max(1, resolved.card.effectValue || 1);
        const enemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          findStrongestOpponentUnit(state, seatId)
        );
        if (enemy) {
          const dmg = applyDamageToUnit(enemy.card, val, resolved.card.name);
          const enemyRes = findCardInFactions(
            state.factionsSnapshot,
            enemy.card.cardId,
            enemy.card.factionId
          );
          pushEvent(state, {
            id: nextEventId(),
            timestamp: Date.now(),
            actorSeatId: seatId,
            kind: 'engine_tick',
            title: `Engine Serang: ${resolved.card.name}`,
            subtitle: `${enemyRes?.card.name ?? 'Unit lawan'} terkena ${dmg.summary}.`,
            cardId: resolved.card.id,
            highlightCardUid: enemy.card.uid,
            targetRow: { seatId: enemy.seatId, row: enemy.row },
          });
          checkPostDamageTriggers(
            state,
            seatId,
            enemy.seatId,
            enemy.row,
            enemy.card,
            enemy.index,
            dmg.powerLost
          );
        }
      }

      // Adaptive passive: permanently gains power at the end of every turn (nerfed growth)
      if (unit.adaptive) {
        const adaptGain = isCosmicMatch(state) ? 25 : 1;
        unit.permanentBonus += adaptGain;
        unit.bonusHistory.push({ label: 'Adaptasi (Tiap Giliran)', delta: adaptGain });
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: seatId,
          kind: 'engine_tick',
          title: `Adaptasi: ${resolved.card.name}`,
          subtitle: `Terus beradaptasi — memperoleh +${adaptGain} Power permanen!`,
          cardId: resolved.card.id,
          highlightCardUid: unit.uid,
          targetRow: { seatId, row },
        });
      }

      // Repeat Order passive: refreshes Order so it can be used again next turn!
      if (unit.repeatOrder && resolved.card.orderEffect && resolved.card.orderEffect !== 'none') {
        unit.orderUsed = false;
        unit.orderReady = true;
      }
    }
  }
}

function triggerTurnStartWeather(state: ServerGameState, seatId: string): void {
  const seatBoard = state.board[seatId];
  if (!seatBoard) return;
  const cosmic = isCosmicMatch(state);
  const corrDmg = cosmic ? 45 : 1;
  const stormDmg = cosmic ? 65 : 2;

  for (const row of ['front', 'back'] as BoardRowKey[]) {
    const w = seatBoard.weather[row];
    if (!w) continue;

    if (w.type === 'corrosion') {
      const target = findStrongestFaceUpUnit(state, seatId, row);
      if (target) {
        const dmg = applyDamageToUnit(target.card, corrDmg, 'Korosi');
        const res = findCardInFactions(
          state.factionsSnapshot,
          target.card.cardId,
          target.card.factionId
        );
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: seatId,
          kind: 'weather_tick',
          title: `Korosi Baris ${row === 'front' ? 'Depan' : 'Belakang'}`,
          subtitle: `${res?.card.name ?? 'Unit terkuat'} ${dmg.summary}.`,
          highlightCardUid: target.card.uid,
          targetRow: { seatId, row },
        });
        checkPostDamageTriggers(
          state,
          undefined,
          seatId,
          row,
          target.card,
          target.index,
          dmg.powerLost
        );
      }
    } else if (w.type === 'storm') {
      const faceUp = seatBoard[row].filter((c) => !c.faceDown);
      if (faceUp.length > 0) {
        const targets =
          faceUp.length === 1
            ? [faceUp[0]]
            : [faceUp[0], faceUp[faceUp.length - 1]];
        const dmgResults: Array<{ t: BoardCard; powerLost: number }> = [];
        for (const t of targets) {
          const d = applyDamageToUnit(t, stormDmg, 'Badai Petir');
          dmgResults.push({ t, powerLost: d.powerLost });
        }
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: seatId,
          kind: 'weather_tick',
          title: `Badai Petir Baris ${row === 'front' ? 'Depan' : 'Belakang'}`,
          subtitle: `${targets.length} unit tepi diserang Badai (-${stormDmg}).`,
          targetRow: { seatId, row },
        });
        for (const { t, powerLost } of dmgResults) {
          const idx = seatBoard[row].indexOf(t);
          if (idx !== -1) {
            checkPostDamageTriggers(state, undefined, seatId, row, t, idx, powerLost);
          }
        }
      }
      if (w.turnsLeft !== null && w.turnsLeft !== undefined) {
        const nextTurns = w.turnsLeft - 1;
        if (nextTurns <= 0) {
          seatBoard.weather[row] = null;
        } else {
          w.turnsLeft = nextTurns;
        }
      }
    }
  }
}

function triggerElementalChaosSurge(
  state: ServerGameState,
  seatId: string,
  boardCard: BoardCard,
  cardDef: CardDefinition,
  targetRow: BoardRowKey,
  ownRow: BoardCard[],
  preferredOppSeat?: string
): string | null {
  const meta = ELEMENT_CHAOS_META[cardDef.element];
  if (!meta) return null;
  const label = `⚡ ${meta.title}`;
  const oppIds = getOpponentSeatIds(state, seatId).filter(
    (id) => !isSeatEliminated(state, id)
  );
  const oppSeat =
    preferredOppSeat && oppIds.includes(preferredOppSeat)
      ? preferredOppSeat
      : oppIds[0];

  switch (cardDef.element) {
    case 'chaos': {
      boardCard.permanentBonus += 35;
      boardCard.bonusHistory.push({ label, delta: 35 });
      if (oppSeat && state.board[oppSeat]) {
        const oppRow = state.board[oppSeat][targetRow];
        for (let i = oppRow.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [oppRow[i], oppRow[j]] = [oppRow[j], oppRow[i]];
        }
      }
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false)
      );
      if (target) {
        const d = applyDamageToUnit(target.card, 45, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: acak baris lawan, diri +35 & musuh ${d.summary}`;
      }
      return `${label}: diri +35`;
    }
    case 'void': {
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false)
      );
      if (target) {
        if ((target.card.armor ?? 0) > 0) {
          target.card.armor = Math.max(0, (target.card.armor ?? 0) - 25);
        }
        const d = applyDamageToUnit(target.card, 30, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: mengikis Armor & ${d.summary}`;
      }
      return null;
    }
    case 'gravity': {
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, true, true)
      );
      if (target && !isCosmicIndestructible(target.card)) {
        const dest: BoardRowKey = target.row === 'front' ? 'back' : 'front';
        const d = applyDamageToUnit(target.card, 35, label);
        let finalRow = target.row;
        let finalIdx = target.index;
        if (
          (target.card.tempPower ?? 0) <= 0 &&
          state.board[target.seatId][dest].length < getEffectiveRowLimit(state)
        ) {
          state.board[target.seatId][target.row].splice(target.index, 1);
          state.board[target.seatId][dest].push(target.card);
          finalRow = dest;
          finalIdx = state.board[target.seatId][dest].length - 1;
        }
        checkPostDamageTriggers(state, seatId, target.seatId, finalRow, target.card, finalIdx, d.powerLost);
        return `${label}: tarik baris & ${d.summary}`;
      }
      return null;
    }
    case 'blood': {
      boardCard.permanentBonus += 25;
      boardCard.bonusHistory.push({ label, delta: 25 });
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false, true)
      );
      if (target) {
        const d = applyDamageToUnit(target.card, 35, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: diri +25 & hisap ${d.summary}`;
      }
      return `${label}: diri +25`;
    }
    case 'fire': {
      if (!oppSeat || !state.board[oppSeat]) return null;
      const oppUnits = state.board[oppSeat][targetRow].filter((c) => !c.faceDown);
      if (oppUnits.length === 0) return null;
      const hits: Array<{ u: BoardCard; lost: number }> = [];
      for (const u of oppUnits) {
        const d = applyDamageToUnit(u, 25, label);
        hits.push({ u, lost: d.powerLost });
      }
      for (const h of hits) {
        const idx = state.board[oppSeat][targetRow].indexOf(h.u);
        if (idx !== -1) {
          checkPostDamageTriggers(state, seatId, oppSeat, targetRow, h.u, idx, h.lost);
        }
      }
      return `${label}: membakar ${oppUnits.length} musuh seberang (-25)`;
    }
    case 'frost': {
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false, true)
      );
      if (target && !isCosmicIndestructible(target.card)) {
        target.card.armor = Math.max(0, (target.card.armor ?? 0) - 20);
        const d = applyDamageToUnit(target.card, 35, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: retak -20 Armor & ${d.summary}`;
      }
      return null;
    }
    case 'storm': {
      let struck = 0;
      for (const sId of oppIds) {
        if (struck >= 2) break;
        const t = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          findStrongestFaceUpUnit(state, sId)
            ? { seatId: sId, ...findStrongestFaceUpUnit(state, sId)! }
            : null
        );
        if (t) {
          const d = applyDamageToUnit(t.card, 30, label);
          checkPostDamageTriggers(state, seatId, t.seatId, t.row, t.card, t.index, d.powerLost);
          struck += 1;
        }
      }
      return struck > 0 ? `${label}: menyambar ${struck} target (-30)` : null;
    }
    case 'shadow': {
      boardCard.tempPower = (boardCard.tempPower ?? 0) + 20;
      boardCard.bonusHistory.push({ label: `${label} (+20 TP)`, delta: 0 });
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false)
      );
      if (target) {
        const d = applyDamageToUnit(target.card, 30, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: +20 TP & serang ${d.summary}`;
      }
      return `${label}: +20 TP`;
    }
    case 'aether': {
      let count = 0;
      const idx = ownRow.indexOf(boardCard);
      for (const u of [boardCard, ownRow[idx - 1], ownRow[idx + 1]]) {
        if (u && !u.faceDown) {
          u.tempPower = (u.tempPower ?? 0) + 35;
          u.bonusHistory.push({ label: `${label} (+35 TP)`, delta: 0 });
          count += 1;
        }
      }
      return `${label}: +35 TP ke ${count} unit`;
    }
    case 'arcane': {
      const ally = findStrongestFaceUpUnit(state, seatId, targetRow, boardCard.uid);
      if (ally) {
        ally.card.permanentBonus += 25;
        ally.card.bonusHistory.push({ label, delta: 25 });
        return `${label}: +25 ke sekutu terkuat sebaris`;
      }
      boardCard.permanentBonus += 25;
      boardCard.bonusHistory.push({ label, delta: 25 });
      return `${label}: +25 ke diri sendiri`;
    }
    case 'steel': {
      boardCard.armor = (boardCard.armor ?? 0) + 40;
      boardCard.bonusHistory.push({ label: `${label} (+40 Armor)`, delta: 0 });
      const ally = findStrongestFaceUpUnit(state, seatId, targetRow, boardCard.uid);
      if (ally) {
        ally.card.armor = (ally.card.armor ?? 0) + 20;
        ally.card.bonusHistory.push({ label: `${label} (+20 Armor)`, delta: 0 });
        return `${label}: +40 Armor sendiri & +20 Armor sekutu`;
      }
      return `${label}: +40 Armor`;
    }
    case 'flesh': {
      const others = ownRow.filter((c) => !c.faceDown && c.uid !== boardCard.uid).length;
      const gain = Math.min(80, others * 20);
      if (gain > 0) {
        boardCard.permanentBonus += gain;
        boardCard.bonusHistory.push({ label, delta: gain });
        return `${label}: +${gain} poin dari ${others} sekutu sebaris`;
      }
      return null;
    }
    case 'nature': {
      let healedTotal = 0;
      for (const u of ownRow) {
        if (!u.faceDown && u.permanentBonus < 0) {
          const heal = Math.min(45, -u.permanentBonus);
          u.permanentBonus += heal;
          u.bonusHistory.push({ label, delta: heal });
          healedTotal += heal;
        }
      }
      boardCard.tempPower = (boardCard.tempPower ?? 0) + 20;
      boardCard.bonusHistory.push({ label: `${label} (+20 TP)`, delta: 0 });
      return `${label}: pulih +${healedTotal} & +20 TP`;
    }
    case 'venom': {
      const target = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, oppSeat, false)
      );
      if (target) {
        target.card.armor = Math.max(0, (target.card.armor ?? 0) - 25);
        const d = applyDamageToUnit(target.card, 30, label);
        checkPostDamageTriggers(state, seatId, target.seatId, target.row, target.card, target.index, d.powerLost);
        return `${label}: -25 Armor & ${d.summary}`;
      }
      return null;
    }
    case 'clockwork': {
      boardCard.permanentBonus += 30;
      boardCard.tempPower = (boardCard.tempPower ?? 0) + 25;
      boardCard.bonusHistory.push({ label: `${label} (+30P, +25 TP)`, delta: 30 });
      return `${label}: +30 poin & +25 TP`;
    }
    case 'psychic': {
      const top = findStrongestOpponentUnit(state, seatId, oppSeat, false);
      if (!top) return null;
      const targetEl = top.card.element;
      const sb = state.board[top.seatId];
      let hit = 0;
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        for (let idx = 0; idx < sb[r].length; idx++) {
          const u = sb[r][idx];
          if (!u.faceDown && u.element === targetEl) {
            const d = applyDamageToUnit(u, 25, label);
            checkPostDamageTriggers(state, seatId, top.seatId, r, u, idx, d.powerLost);
            hit += 1;
          }
        }
      }
      return `${label}: menghantam ${hit} unit berelemen ${ELEMENT_META[targetEl]?.label ?? targetEl} (-25)`;
    }
    case 'earth': {
      boardCard.armor = (boardCard.armor ?? 0) + 35;
      boardCard.bonusHistory.push({ label: `${label} (+35 Armor)`, delta: 0 });
      const frontHit = oppSeat
        ? resolveEnemyTargetWithTaunt(
            state,
            seatId,
            findStrongestFaceUpUnit(state, oppSeat, 'front')
              ? { seatId: oppSeat, ...findStrongestFaceUpUnit(state, oppSeat, 'front')! }
              : null
          )
        : null;
      if (frontHit) {
        const d = applyDamageToUnit(frontHit.card, 25, label);
        checkPostDamageTriggers(state, seatId, frontHit.seatId, frontHit.row, frontHit.card, frontHit.index, d.powerLost);
        return `${label}: +35 Armor & gempur depan (${d.summary})`;
      }
      return `${label}: +35 Armor`;
    }
    case 'water': {
      const w = state.board[seatId].weather[targetRow];
      let cleared = false;
      if (w && (w.type === 'frost' || w.type === 'corrosion' || w.type === 'storm')) {
        state.board[seatId].weather[targetRow] = null;
        cleared = true;
      }
      boardCard.tempPower = (boardCard.tempPower ?? 0) + 30;
      boardCard.bonusHistory.push({ label: `${label} (+30 TP)`, delta: 0 });
      return cleared
        ? `${label}: hapus cuaca negatif & +30 TP`
        : `${label}: +30 TP`;
    }
    case 'wind': {
      const idx = ownRow.indexOf(boardCard);
      let n = 0;
      for (const ally of [ownRow[idx - 1], ownRow[idx + 1]]) {
        if (ally && !ally.faceDown) {
          ally.permanentBonus += 25;
          ally.bonusHistory.push({ label, delta: 25 });
          n += 1;
        }
      }
      return n > 0 ? `${label}: +25 ke ${n} tetangga` : null;
    }
    case 'sound': {
      let allyBoost = 0;
      for (const u of ownRow) {
        if (!u.faceDown && u.uid !== boardCard.uid) {
          u.permanentBonus += 15;
          u.bonusHistory.push({ label, delta: 15 });
          allyBoost += 1;
        }
      }
      let enemyHit = 0;
      if (oppSeat && state.board[oppSeat]) {
        const oppUnits = state.board[oppSeat][targetRow].filter((c) => !c.faceDown);
        for (const u of oppUnits) {
          const d = applyDamageToUnit(u, 20, label);
          const idx = state.board[oppSeat][targetRow].indexOf(u);
          if (idx !== -1) {
            checkPostDamageTriggers(state, seatId, oppSeat, targetRow, u, idx, d.powerLost);
          }
          enemyHit += 1;
        }
      }
      return `${label}: -20 ke ${enemyHit} musuh & +15 ke ${allyBoost} sekutu`;
    }
  }
}

export function playCard(
  state: ServerGameState,
  seatId: string,
  payload: PlayCardPayload
): { ok: boolean; error?: string } {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Bukan fase bermain.' };
  }
  if (state.activeSeatId !== seatId) {
    return { ok: false, error: 'Bukan giliran Anda.' };
  }
  const player = state.players[seatId];
  if (!player || player.passed || player.actionsRemainingThisTurn <= 0) {
    return { ok: false, error: 'Tidak dapat memainkan kartu.' };
  }

  const handIdx = player.hand.findIndex((c) => c.uid === payload.cardUid);
  if (handIdx === -1) {
    return { ok: false, error: 'Kartu tidak ada di tangan.' };
  }

  const cardInst = player.hand[handIdx];
  const resolved = findCardInFactions(
    state.factionsSnapshot,
    cardInst.cardId,
    player.factionId
  );
  if (!resolved) {
    return { ok: false, error: 'Definisi kartu tidak ditemukan.' };
  }
  const cardDef = resolved.card;

  if (isRitualOnlyCard(cardDef)) {
    return {
      ok: false,
      error: 'The Null hanya dapat dipanggil melalui Ritual Outer Pantheon saat Loop Abadi aktif!',
    };
  }
  if (isThereIsNoGodCard(cardDef)) {
    if (!isThereIsNoGodEventEnabled(state.config) && !state.thereIsNoGodDroppedInMatch) {
      return {
        ok: false,
        error:
          'There is No God hanya dapat digunakan saat Event There is No God diaktifkan oleh Host Room!',
      };
    }
    if (state.thereIsNoGodUsedInMatch) {
      return {
        ok: false,
        error: 'There is No God hanya dapat digunakan 1x dalam satu permainan!',
      };
    }
    if (payload.faceDown) {
      return {
        ok: false,
        error: 'There is No God tidak dapat ditaruh tertutup sebagai Phantom.',
      };
    }
  } else if (cardDef.oncePerMatch) {
    if (state.usedOncePerMatchIds?.includes(cardDef.id)) {
      return {
        ok: false,
        error: `${cardDef.name} hanya dapat digunakan 1x dalam satu permainan!`,
      };
    }
  }
  if (cardDef.maxUsesPerMatch && cardDef.maxUsesPerMatch > 0) {
    const usedCount = state.cardUseCounts?.[cardDef.id] ?? 0;
    if (usedCount >= cardDef.maxUsesPerMatch) {
      return {
        ok: false,
        error: `${cardDef.name} hanya dapat digunakan maksimal ${cardDef.maxUsesPerMatch}x per pertandingan!`,
      };
    }
  }

  const rowLimit = getEffectiveRowLimit(state);
  const opponents = getOpponentSeatIds(state, seatId);
  const defaultOpponent = opponents[0];
  const targetRow = payload.targetRow;
  const cosmic = isCosmicMatch(state);
  const tpDebuffCost = cosmic ? 50 : 2;
  const scorchDefaultThreshold = cosmic ? 250 : 8;
  const scorchFallbackDmg = cosmic ? 80 : 3;
  const executeFallbackDmg = cosmic ? 100 : 4;
  const summonFallbackBuff = cosmic ? 55 : 2;

  telemetryStore.recordCardPlay(cardInst.cardId);

  const hasChronobreakSkill =
    cardDef.effect === 'chronobreak' ||
    (cardDef.extraSkills ?? []).some((s) => s.effect === 'chronobreak');
  const prePlayBoardSnap = !hasChronobreakSkill
    ? structuredClone(state.board)
    : null;

  // 1. Weather cards
  if (cardDef.type === 'weather') {
    if (cardDef.effect === 'weather_frost') {
      const targetSeat = payload.targetSeatId ?? defaultOpponent;
      if (!targetSeat || targetSeat === seatId || !state.board[targetSeat]) {
        return { ok: false, error: 'Kartu Frost harus menarget baris lawan.' };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[targetSeat].weather[targetRow] = {
        type: 'frost',
        turnsLeft: null,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Frost (-${cosmic ? 55 : 2}) diterapkan ke Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'} lawan.`,
        cardId: cardDef.id,
        targetRow: { seatId: targetSeat, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_corrosion') {
      const targetSeat = payload.targetSeatId ?? defaultOpponent;
      if (!targetSeat || targetSeat === seatId || !state.board[targetSeat]) {
        return { ok: false, error: 'Kartu Korosi harus menarget baris lawan.' };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[targetSeat].weather[targetRow] = {
        type: 'corrosion',
        turnsLeft: null,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Korosi diterapkan ke Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'} lawan (-${cosmic ? 45 : 1}/giliran).`,
        cardId: cardDef.id,
        targetRow: { seatId: targetSeat, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_storm') {
      const targetSeat = payload.targetSeatId ?? defaultOpponent;
      if (!targetSeat || targetSeat === seatId || !state.board[targetSeat]) {
        return { ok: false, error: 'Badai Petir harus menarget baris lawan.' };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[targetSeat].weather[targetRow] = {
        type: 'storm',
        turnsLeft: 2,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Badai (-${cosmic ? 65 : 2}, 2 giliran) diterapkan ke Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'} lawan.`,
        cardId: cardDef.id,
        targetRow: { seatId: targetSeat, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_eclipse') {
      const targetSeat = payload.targetSeatId ?? defaultOpponent ?? seatId;
      if (!state.board[targetSeat]) {
        return { ok: false, error: 'Target baris Gerhana tidak valid.' };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[targetSeat].weather[targetRow] = {
        type: 'eclipse',
        turnsLeft: null,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Gerhana (Bayangan +${cosmic ? 70 : 2} / Api -${cosmic ? 70 : 2}) di Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'}.`,
        cardId: cardDef.id,
        targetRow: { seatId: targetSeat, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_rally') {
      const targetSeat = payload.targetSeatId ?? seatId;
      if (targetSeat !== seatId) {
        return {
          ok: false,
          error: 'Kartu Rally hanya menarget baris sendiri.',
        };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[seatId].weather[targetRow] = {
        type: 'rally',
        turnsLeft: null,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Rally (+${cosmic ? 55 : 2}) diterapkan ke Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'}.`,
        cardId: cardDef.id,
        targetRow: { seatId, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_bloodmoon') {
      const targetSeat = payload.targetSeatId ?? seatId;
      if (targetSeat !== seatId) {
        return {
          ok: false,
          error: 'Bulan Darah hanya menarget baris sendiri.',
        };
      }
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      state.board[seatId].weather[targetRow] = {
        type: 'bloodmoon',
        turnsLeft: null,
      };
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: `Bulan Darah (+${cosmic ? 85 : 3} semua unit, Overload > ${cosmic ? 350 : 14}) di Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'}.`,
        cardId: cardDef.id,
        targetRow: { seatId, row: targetRow },
      });
    } else if (cardDef.effect === 'weather_clear') {
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      for (const s of state.turnOrder) {
        state.board[s].weather.front = null;
        state.board[s].weather.back = null;
      }
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} memainkan ${cardDef.name}`,
        subtitle: 'Seluruh efek cuaca di papan dibersihkan.',
        cardId: cardDef.id,
      });
    } else {
      // Non-unit Power Cards (spells / tactical commands using type: 'weather')
      player.hand.splice(handIdx, 1);
      recordDiscard(player, cardInst);
      if (cardDef.maxUsesPerMatch && cardDef.maxUsesPerMatch > 0) {
        state.cardUseCounts ??= {};
        state.cardUseCounts[cardDef.id] = (state.cardUseCounts[cardDef.id] ?? 0) + 1;
      }
      const val = Math.max(0, cardDef.effectValue || 0);
      let powerSubtitle = cardDef.description || 'Kartu Power diaktifkan.';

      if (cardDef.effect === 'cleaner_row_execute') {
        const threshold = val > 0 ? val : 700;
        const explicitSeat =
          payload.targetUnitSeatId &&
          payload.targetUnitSeatId !== seatId &&
          state.board[payload.targetUnitSeatId]
            ? payload.targetUnitSeatId
            : payload.targetSeatId &&
                payload.targetSeatId !== seatId &&
                state.board[payload.targetSeatId]
              ? payload.targetSeatId
              : undefined;
        let oppSeat: string | undefined = explicitSeat;
        let chosenRowKey: BoardRowKey | undefined = explicitSeat
          ? payload.targetUnitRow ?? targetRow
          : undefined;

        if (!oppSeat || !chosenRowKey || !state.board[oppSeat]) {
          let bestCount = -1;
          let bestSum = -1;
          for (const sId of opponents) {
            if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
            for (const rk of ['front', 'back'] as BoardRowKey[]) {
              const rowCards = state.board[sId][rk];
              if (rowCards.length === 0) continue;
              const bd = computeRowBreakdown(
                rowCards,
                rk,
                state.board[sId].weather[rk],
                state.arena,
                state.config.mechanics
              );
              let eligibleCount = 0;
              let eligibleSum = 0;
              for (const c of rowCards) {
                if (c.faceDown || isCosmicIndestructible(c)) continue;
                const sc = bd.units[c.uid]?.total ?? c.power + c.permanentBonus;
                if (sc < threshold) {
                  eligibleCount += 1;
                  eligibleSum += sc;
                }
              }
              if (
                eligibleCount > bestCount ||
                (eligibleCount === bestCount && eligibleSum > bestSum)
              ) {
                bestCount = eligibleCount;
                bestSum = eligibleSum;
                oppSeat = sId;
                chosenRowKey = rk;
              }
            }
          }
          oppSeat ??= defaultOpponent;
          chosenRowKey ??= targetRow;
        }

        if (oppSeat && chosenRowKey && state.board[oppSeat]) {
          const oppRow = state.board[oppSeat][chosenRowKey];
          const breakdown = computeRowBreakdown(
            oppRow,
            chosenRowKey,
            state.board[oppSeat].weather[chosenRowKey],
            state.arena,
            state.config.mechanics
          );
          const surviving: BoardCard[] = [];
          const destroyed: Array<{ card: BoardCard; index: number }> = [];
          let protectedShield = 0;
          let protectedImmune = 0;
          let sparedHighPower = 0;

          oppRow.forEach((c, idx) => {
            if (c.faceDown) {
              surviving.push(c);
              return;
            }
            if (isCosmicIndestructible(c)) {
              protectedImmune += 1;
              c.bonusHistory.push({
                label: 'Kebal Mutlak (Entitas Kosmik)',
                delta: 0,
              });
              surviving.push(c);
              return;
            }
            const effScore = breakdown.units[c.uid]?.total ?? c.power + c.permanentBonus;
            if (effScore >= threshold) {
              sparedHighPower += 1;
              surviving.push(c);
              return;
            }
            if (c.immune) {
              protectedImmune += 1;
              c.bonusHistory.push({
                label: `Kebal (${cardDef.name})`,
                delta: 0,
              });
              surviving.push(c);
              return;
            }
            if (c.shield) {
              protectedShield += 1;
              c.shield = false;
              c.bonusHistory.push({
                label: `Perisai Pecah (${cardDef.name})`,
                delta: 0,
              });
              surviving.push(c);
              return;
            }
            destroyed.push({ card: c, index: idx });
          });

          const survivingSet = new Set(surviving.map((s) => s.uid));
          state.board[oppSeat][chosenRowKey] = surviving;

          for (const entry of destroyed) {
            recordDiscard(state.players[oppSeat], entry.card);
            const mappedIdx = oppRow
              .slice(0, entry.index)
              .filter((c) => survivingSet.has(c.uid)).length;
            triggerDeathwish(
              state,
              oppSeat,
              chosenRowKey,
              entry.card,
              mappedIdx,
              true
            );
            claimBountyIfMarked(state, seatId, oppSeat, entry.card);
          }
          if (destroyed.length > 0) {
            applyBloodEclipseTide(state, seatId);
          }

          const rowLabel = chosenRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
          const notes: string[] = [];
          if (sparedHighPower > 0) notes.push(`${sparedHighPower} unit ≥${threshold} selamat`);
          if (protectedShield > 0) notes.push(`${protectedShield} perisai pecah`);
          if (protectedImmune > 0) notes.push(`${protectedImmune} kebal`);
          const noteStr = notes.length > 0 ? ` (${notes.join(', ')})` : '';
          powerSubtitle =
            destroyed.length > 0
              ? `Cleaner! Mengeksekusi ${destroyed.length} unit di ${rowLabel} lawan (< ${threshold} poin)${noteStr}.`
              : `Cleaner aktif di ${rowLabel} lawan (< ${threshold} poin): tidak ada unit yang tereksekusi${noteStr}.`;
        } else {
          powerSubtitle = 'Tidak ada baris lawan yang dapat dibersihkan.';
        }
      } else if (cardDef.effect === 'execute_choose') {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosen = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              false
            )
          : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
          preferredSeat
        );
        const threshold = val > 0 ? val : 1;
        if (targetEnemy) {
          const oppSeat = targetEnemy.seatId;
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          if (isCosmicIndestructible(targetEnemy.card)) {
            powerSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak bisa dieksekusi.`;
          } else if (threshold <= 1 || targetEnemy.effectiveScore >= threshold) {
            state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
            recordDiscard(state.players[oppSeat], targetEnemy.card);
            powerSubtitle = `Power Execute${targetEnemy.redirectedByTaunt ? ' (Taunt)' : ''}! ${enemyResolved?.card.name ?? 'Unit lawan'} (${targetEnemy.effectiveScore} poin) hancur seketika!`;
            triggerDeathwish(
              state,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              true
            );
            claimBountyIfMarked(state, seatId, oppSeat, targetEnemy.card);
            applyBloodEclipseTide(state, seatId);
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, executeFallbackDmg, cardDef.name);
            powerSubtitle = `Skor target < ${threshold}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          powerSubtitle = 'Tidak ada unit lawan untuk dieksekusi.';
        }
      } else if (cardDef.effect === 'scorch_highest') {
        const preferredSeat =
          payload.targetUnitSeatId &&
          payload.targetUnitSeatId !== seatId &&
          state.board[payload.targetUnitSeatId]
            ? payload.targetUnitSeatId
            : payload.targetSeatId &&
                payload.targetSeatId !== seatId &&
                state.board[payload.targetSeatId]
              ? payload.targetSeatId
              : undefined;
        const chosenProbe = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              true
            )
          : null;
        const scopedSeat = chosenProbe?.seatId ?? preferredSeat ?? defaultOpponent;
        const scopedRow = chosenProbe?.row ?? payload.targetUnitRow ?? targetRow;
        const scopedStrongest = scopedSeat
          ? findStrongestFaceUpUnit(state, scopedSeat, scopedRow, undefined, false, true)
          : null;
        const targetEnemy = scopedStrongest
          ? { seatId: scopedSeat!, ...scopedStrongest }
          : findStrongestOpponentUnit(state, seatId, undefined, false, true);
        const threshold = val > 0 ? val : scorchDefaultThreshold;
        if (targetEnemy) {
          const oppSeat = targetEnemy.seatId;
          const oppRowCards = state.board[oppSeat][targetEnemy.row];
          const rowBreakdown = computeRowBreakdown(
            oppRowCards,
            targetEnemy.row,
            state.board[oppSeat].weather[targetEnemy.row],
            state.arena,
            state.config.mechanics
          );
          const highestScore = targetEnemy.effectiveScore;
          if (highestScore >= threshold) {
            const surviving: BoardCard[] = [];
            const burned: Array<{ card: BoardCard; index: number }> = [];
            let protectedCosmic = 0;
            oppRowCards.forEach((c, idx) => {
              const eff = rowBreakdown.units[c.uid]?.total ?? c.power + c.permanentBonus;
              if (!c.faceDown && eff >= highestScore) {
                if (isCosmicIndestructible(c)) {
                  protectedCosmic += 1;
                  surviving.push(c);
                } else {
                  burned.push({ card: c, index: idx });
                }
              } else {
                surviving.push(c);
              }
            });
            if (burned.length > 0) {
              const survivingSet = new Set(surviving.map((s) => s.uid));
              state.board[oppSeat][targetEnemy.row] = surviving;
              for (const entry of burned) {
                recordDiscard(state.players[oppSeat], entry.card);
                const mappedIdx = oppRowCards
                  .slice(0, entry.index)
                  .filter((c) => survivingSet.has(c.uid)).length;
                triggerDeathwish(
                  state,
                  oppSeat,
                  targetEnemy.row,
                  entry.card,
                  mappedIdx,
                  true
                );
                claimBountyIfMarked(state, seatId, oppSeat, entry.card);
              }
              applyBloodEclipseTide(state, seatId);
              const burnedNames = burned
                .map(
                  (b) =>
                    findCardInFactions(
                      state.factionsSnapshot,
                      b.card.cardId,
                      b.card.factionId
                    )?.card.name ?? 'Unit lawan'
                )
                .join(', ');
              powerSubtitle = `Power Scorch! ${burnedNames} (${highestScore} poin${burned.length > 1 ? ` ×${burned.length}` : ''}) hangus!`;
            } else if (protectedCosmic > 0) {
              powerSubtitle = 'Kebal Mutlak! Entitas Kosmik kebal Scorch.';
            }
          } else {
            const enemyResolved = findCardInFactions(
              state.factionsSnapshot,
              targetEnemy.card.cardId,
              targetEnemy.card.factionId
            );
            const dmg = applyDamageToUnit(targetEnemy.card, scorchFallbackDmg, cardDef.name);
            powerSubtitle = `Skor terkuat < ${threshold}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          powerSubtitle = 'Tidak ada unit terbuka lawan untuk Scorch.';
        }
      } else if (cardDef.effect === 'damage_row_all') {
        const oppSeat =
          payload.targetUnitSeatId &&
          payload.targetUnitSeatId !== seatId &&
          state.board[payload.targetUnitSeatId]
            ? payload.targetUnitSeatId
            : defaultOpponent;
        const dmgVal = val || 80;
        const oppRowUnits = oppSeat
          ? state.board[oppSeat][targetRow].filter((c) => !c.faceDown)
          : [];
        const dmgResults: Array<{ enemy: BoardCard; powerLost: number }> = [];
        for (const enemy of oppRowUnits) {
          const d = applyDamageToUnit(enemy, dmgVal, cardDef.name);
          dmgResults.push({ enemy, powerLost: d.powerLost });
        }
        if (oppSeat) {
          for (const { enemy, powerLost } of dmgResults) {
            const idx = state.board[oppSeat][targetRow].indexOf(enemy);
            if (idx !== -1) {
              checkPostDamageTriggers(
                state,
                seatId,
                oppSeat,
                targetRow,
                enemy,
                idx,
                powerLost
              );
            }
          }
        }
        powerSubtitle =
          oppRowUnits.length > 0
            ? `Serangan Power -${dmgVal} ke ${oppRowUnits.length} unit di baris lawan.`
            : 'Baris lawan target kosong.';
      } else if (cardDef.effect === 'damage_enemy_top') {
        const dmgVal = val || 140;
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          findStrongestOpponentUnit(state, seatId, preferredSeat, false, true),
          preferredSeat
        );
        if (targetEnemy && !isCosmicIndestructible(targetEnemy.card)) {
          const dmg = applyDamageToUnit(targetEnemy.card, dmgVal, cardDef.name);
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          powerSubtitle = `${enemyResolved?.card.name ?? 'Unit terkuat lawan'} terkena ${dmg.summary}.`;
          checkPostDamageTriggers(
            state,
            seatId,
            targetEnemy.seatId,
            targetEnemy.row,
            targetEnemy.card,
            targetEnemy.index,
            dmg.powerLost
          );
        } else {
          powerSubtitle = 'Tidak ada target lawan yang dapat diserang.';
        }
      } else if (cardDef.effect === 'buff_row_all' && val > 0) {
        const ownRow = state.board[seatId][targetRow];
        let buffed = 0;
        for (const ally of ownRow) {
          if (!ally.faceDown) {
            ally.permanentBonus += val;
            ally.bonusHistory.push({ label: cardDef.name, delta: val });
            buffed += 1;
          }
        }
        powerSubtitle =
          buffed > 0
            ? `Power Kontrak: +${val} permanen ke ${buffed} unit di baris sendiri.`
            : 'Tidak ada unit sekutu di baris target.';
      } else if (cardDef.effect === 'shield_row_all') {
        const ownRow = state.board[seatId][targetRow];
        let count = 0;
        for (const ally of ownRow) {
          if (!ally.faceDown) {
            ally.shield = true;
            if (val > 0) ally.armor = (ally.armor ?? 0) + val;
            count += 1;
          }
        }
        powerSubtitle =
          count > 0
            ? `Power Perisai: Shield 1x${val > 0 ? ` & +${val} Armor` : ''} ke ${count} unit.`
            : 'Tidak ada unit sekutu di baris target.';
      } else if (cardDef.effect === 'stabilize_row') {
        const ownRow = state.board[seatId][targetRow];
        let count = 0;
        for (const ally of ownRow) {
          if (!ally.faceDown) {
            ally.overloadImmune = true;
            if (val > 0) ally.armor = (ally.armor ?? 0) + val;
            count += 1;
          }
        }
        powerSubtitle = `Power Stabilitas: ${count} unit kebal Overload${val > 0 ? ` (+${val} Armor)` : ''}.`;
      } else if (cardDef.effect === 'drain_choose') {
        const drainVal = val || 130;
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosen = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              false
            )
          : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
          preferredSeat
        );
        if (targetEnemy) {
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          if (isCosmicIndestructible(targetEnemy.card)) {
            powerSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat diserap.`;
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, drainVal, cardDef.name);
            let boostSummary = '';
            if (dmg.powerLost > 0) {
              const strongestAlly =
                findStrongestFaceUpUnit(state, seatId, 'front') ??
                findStrongestFaceUpUnit(state, seatId, 'back');
              if (strongestAlly) {
                strongestAlly.card.permanentBonus += dmg.powerLost;
                strongestAlly.card.bonusHistory.push({
                  label: `Serap ${cardDef.name}`,
                  delta: dmg.powerLost,
                });
                boostSummary = ` → unit Anda +${dmg.powerLost}`;
              }
            }
            powerSubtitle = `Serap Astral: ${enemyResolved?.card.name ?? 'unit lawan'} (${dmg.summary})${boostSummary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              targetEnemy.seatId,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          powerSubtitle = 'Tidak ada unit lawan untuk diserap.';
        }
      } else if (cardDef.effect === 'seize_unit_choose') {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosen = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              false
            )
          : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
          preferredSeat
        );
        const threshold = val > 0 ? val : 280;
        const ownDestRowKey: BoardRowKey =
          targetEnemy && state.board[seatId][targetEnemy.row].length < rowLimit
            ? targetEnemy.row
            : state.board[seatId].front.length < rowLimit
              ? 'front'
              : 'back';
        const ownDestRow = state.board[seatId][ownDestRowKey];
        if (targetEnemy) {
          const oppSeat = targetEnemy.seatId;
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          const isCosmicTarget = isCosmicIndestructible(targetEnemy.card);
          const isImmune = Boolean(targetEnemy.card.immune);
          const hasShield = Boolean(targetEnemy.card.shield);
          const isUniqueUnseizable =
            isCosmicTarget ||
            Boolean(enemyResolved?.card?.oncePerMatch) ||
            Boolean(enemyResolved?.card?.infinitePower) ||
            Boolean(enemyResolved?.card && isRitualOnlyCard(enemyResolved.card));

          if (isCosmicTarget) {
            powerSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat direbut.`;
          } else if (hasShield) {
            targetEnemy.card.shield = false;
            targetEnemy.card.bonusHistory.push({
              label: `${cardDef.name} (Perisai Pecah)`,
              delta: 0,
            });
            powerSubtitle = `Perisai ${enemyResolved?.card.name ?? 'unit lawan'} pecah menangkis Kontrak Paksa!`;
          } else if (
            isUniqueUnseizable ||
            isImmune ||
            ownDestRow.length >= rowLimit ||
            !(threshold <= 1 || targetEnemy.effectiveScore <= threshold)
          ) {
            const fallbackDmg = cosmic ? 80 : 3;
            const dmg = applyDamageToUnit(targetEnemy.card, fallbackDmg, cardDef.name);
            powerSubtitle = `Unit tidak memenuhi syarat rebut (≤${threshold}); terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          } else {
            const debuffBlocked = tryConsumeTpForDebuff(
              targetEnemy.card,
              tpDebuffCost,
              cardDef.name
            );
            if (!debuffBlocked.blocked) {
              state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
              targetEnemy.card.ownerSeatId = seatId;
              targetEnemy.card.bounty = false;
              targetEnemy.card.orderReady = false;
              targetEnemy.card.orderUsed = true;
              targetEnemy.card.bonusHistory.push({
                label: `Kontrak Paksa (${cardDef.name})`,
                delta: 0,
              });
              ownDestRow.push(targetEnemy.card);
              powerSubtitle = `Kontrak Paksa! Merebut ${enemyResolved?.card.name ?? 'unit lawan'} (${targetEnemy.effectiveScore} poin) ke barisanmu!`;
            } else {
              const dmg = applyDamageToUnit(targetEnemy.card, cosmic ? 80 : 3, cardDef.name);
              powerSubtitle = `TP menahan Kontrak Paksa; terkena ${dmg.summary}.`;
              checkPostDamageTriggers(
                state,
                seatId,
                oppSeat,
                targetEnemy.row,
                targetEnemy.card,
                targetEnemy.index,
                dmg.powerLost
              );
            }
          }
        } else {
          powerSubtitle = 'Tidak ada unit lawan untuk direbut.';
        }
      }

      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'play_card',
        title: `${player.name} mengaktifkan ${cardDef.name}`,
        subtitle: powerSubtitle,
        cardId: cardDef.id,
        targetRow: {
          seatId: payload.targetSeatId ?? seatId,
          row: targetRow,
        },
      });
    }

    // Pasif Orchestrator: Resonansi Kontrak (+140 permanen & +35 Armor ke unit di papan setiap main Kartu Power)
    if (player.factionId === 'faction_orchestrator') {
      let resonated = 0;
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        for (const ally of state.board[seatId][r]) {
          if (!ally.faceDown && !ally.locked) {
            ally.permanentBonus += 140;
            ally.armor = (ally.armor ?? 0) + 35;
            ally.bonusHistory.push({ label: 'Resonansi Kontrak', delta: 140 });
            resonated += 1;
          }
        }
      }
      if (resonated > 0) {
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: seatId,
          kind: 'system',
          title: 'Resonansi Kontrak',
          subtitle: `Setiap Kartu Power memberi +140 permanen & +35 Armor ke ${resonated} unit ${player.name} di papan.`,
        });
      }
    }
  } else if (payload.faceDown) {
    // 2. Phantom Bluff face-down placement
    if (!state.config.mechanics.phantom) {
      return { ok: false, error: 'Mekanik Phantom tidak aktif.' };
    }
    if (player.phantomUsedThisRound) {
      return {
        ok: false,
        error: 'Phantom Bluff hanya bisa digunakan 1x per ronde.',
      };
    }
    if (cardDef.effect === 'spy_draw') {
      return { ok: false, error: 'Kartu Spy tidak bisa ditaruh tertutup.' };
    }
    if (payload.claim !== 'strong' && payload.claim !== 'light') {
      return { ok: false, error: 'Pilih klaim Phantom terlebih dahulu.' };
    }
    const targetSeat = payload.targetSeatId ?? seatId;
    if (targetSeat !== seatId) {
      return { ok: false, error: 'Kartu tertutup hanya bisa di baris sendiri.' };
    }
    if (cardDef.row !== 'any' && cardDef.row !== targetRow) {
      return { ok: false, error: 'Baris tidak sesuai untuk unit ini.' };
    }
    if (state.board[seatId][targetRow].length >= rowLimit) {
      return {
        ok: false,
        error: `Baris sudah penuh (maks. ${MAX_ROW_CARDS} kartu).`,
      };
    }

    player.hand.splice(handIdx, 1);
    player.phantomUsedThisRound = true;

    const boardCard = createBoardCard(
      cardInst,
      cardDef,
      resolved.faction.id,
      seatId,
      true,
      payload.claim
    );
    state.board[seatId][targetRow].push(boardCard);

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'play_phantom',
      title: `${player.name} menaruh kartu tertutup`,
      subtitle: `Klaim: ${payload.claim === 'strong' ? 'Unit Kuat (≥6)' : 'Ringan/Taktik (≤5)'}`,
      cardId: cardDef.id,
      highlightCardUid: boardCard.uid,
      targetRow: { seatId, row: targetRow },
    });
  } else if (cardDef.effect === 'spy_draw') {
    // 3. Spy unit -> Opponent's front row middle
    const targetSeat = payload.targetSeatId ?? defaultOpponent;
    if (!targetSeat || targetSeat === seatId || !state.board[targetSeat]) {
      return { ok: false, error: 'Spy harus ditaruh di baris lawan.' };
    }
    if (targetRow !== 'front') {
      return { ok: false, error: 'Unit Spy masuk ke Baris Depan lawan.' };
    }
    if (state.board[targetSeat].front.length >= rowLimit) {
      return {
        ok: false,
        error: `Baris Depan lawan sudah penuh (maks. ${MAX_ROW_CARDS} kartu).`,
      };
    }

    player.hand.splice(handIdx, 1);
    if (cardDef.oncePerMatch && !isThereIsNoGodCard(cardDef)) {
      state.usedOncePerMatchIds ??= [];
      if (!state.usedOncePerMatchIds.includes(cardDef.id)) {
        state.usedOncePerMatchIds.push(cardDef.id);
      }
    }
    if (cardDef.maxUsesPerMatch && cardDef.maxUsesPerMatch > 0) {
      state.cardUseCounts ??= {};
      state.cardUseCounts[cardDef.id] = (state.cardUseCounts[cardDef.id] ?? 0) + 1;
    }
    const boardCard = createBoardCard(
      cardInst,
      cardDef,
      resolved.faction.id,
      seatId,
      false,
      null
    );

    const rowArr = state.board[targetSeat].front;
    const midIdx = Math.floor(rowArr.length / 2);
    rowArr.splice(midIdx, 0, boardCard);

    absorbRowScarIfPresent(state, boardCard, targetSeat, 'front');

    const drawCount = Math.max(1, cardDef.effectValue || 1);
    const actualDrawn =
      state.config.mode === 'conquest' || state.config.allOfOne
        ? drawCardsWithRecycle(player, drawCount)
        : (() => {
            let drawn = 0;
            for (let i = 0; i < drawCount && player.deck.length > 0; i++) {
              player.hand.push(player.deck.shift()!);
              drawn += 1;
            }
            return drawn;
          })();

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'play_card',
      title: `${player.name} mengirim ${cardDef.name}`,
      subtitle:
        actualDrawn > 0
          ? `Masuk ke tengah Baris Depan lawan (Tarik +${actualDrawn} kartu).`
          : 'Masuk ke tengah Baris Depan lawan (Deck kosong).',
      cardId: cardDef.id,
      highlightCardUid: boardCard.uid,
      targetRow: { seatId: targetSeat, row: 'front' },
    });
    if (state.eternalLoop?.active) {
      scanBoardForApexSeals(state, seatId, true);
    }
  } else {
    // 4. Standard face-up unit
    const targetSeat = payload.targetSeatId ?? seatId;
    if (targetSeat !== seatId) {
      return { ok: false, error: 'Unit hanya bisa ditaruh di baris sendiri.' };
    }
    if (cardDef.row !== 'any' && cardDef.row !== targetRow) {
      return { ok: false, error: 'Baris penempatan tidak legal untuk unit ini.' };
    }
    if (state.board[seatId][targetRow].length >= rowLimit) {
      return {
        ok: false,
        error: `Baris sudah penuh (maks. ${MAX_ROW_CARDS} kartu).`,
      };
    }

    player.hand.splice(handIdx, 1);
    if (cardDef.oncePerMatch && !isThereIsNoGodCard(cardDef)) {
      state.usedOncePerMatchIds ??= [];
      if (!state.usedOncePerMatchIds.includes(cardDef.id)) {
        state.usedOncePerMatchIds.push(cardDef.id);
      }
    }
    if (cardDef.maxUsesPerMatch && cardDef.maxUsesPerMatch > 0) {
      state.cardUseCounts ??= {};
      state.cardUseCounts[cardDef.id] = (state.cardUseCounts[cardDef.id] ?? 0) + 1;
    }
    const boardCard = createBoardCard(
      cardInst,
      cardDef,
      resolved.faction.id,
      seatId,
      false,
      null
    );

    const ownRow = state.board[seatId][targetRow];
    ownRow.push(boardCard);
    state.lastPlayedUnitUidBySeat ??= {};
    state.lastPlayedUnitUidBySeat[seatId] = boardCard.uid;

    if (state.config.mode === 'conquest') {
      onConquestUnitPlaced(
        state,
        seatId,
        cardDef,
        boardCard,
        Math.random,
        (victimSeatId, row, victimCard, victimIdx, amount, label) => {
          const dmg = applyDamageToUnit(victimCard, amount, label);
          checkPostDamageTriggers(
            state,
            seatId,
            victimSeatId,
            row,
            victimCard,
            victimIdx,
            dmg.powerLost
          );
        },
        targetRow
      );
    }

    const scarDelta = absorbRowScarIfPresent(state, boardCard, seatId, targetRow);
    let effectSubtitle = `Turun di Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'} (${cardDef.power} poin).`;
    if (scarDelta > 0) {
      effectSubtitle = `Menyerap Jejak (+${scarDelta}) di Baris ${targetRow === 'front' ? 'Depan' : 'Belakang'}.`;
    }

    if (cosmic && state.cosmicAnomaly) {
      const anom = state.cosmicAnomaly;
      if (
        anom === 'supernova_flux' &&
        (cardDef.element === 'fire' ||
          cardDef.element === 'storm' ||
          cardDef.element === 'aether')
      ) {
        boardCard.permanentBonus += 60;
        boardCard.bonusHistory.push({ label: 'Anomali Fluks Supernova', delta: 60 });
      } else if (
        anom === 'abyssal_singularity' &&
        (cardDef.element === 'void' ||
          cardDef.element === 'gravity' ||
          cardDef.element === 'shadow')
      ) {
        boardCard.permanentBonus += 60;
        boardCard.overloadImmune = true;
        boardCard.bonusHistory.push({ label: 'Anomali Singularitas', delta: 60 });
      } else if (
        anom === 'chrono_dilation' &&
        cardDef.orderEffect &&
        cardDef.orderEffect !== 'none'
      ) {
        boardCard.orderReady = true;
      } else if (
        anom === 'chaos_rift' &&
        (cardDef.element === 'chaos' ||
          cardDef.element === 'psychic' ||
          cardDef.element === 'arcane')
      ) {
        boardCard.tempPower = (boardCard.tempPower ?? 0) + 80;
        boardCard.bonusHistory.push({ label: 'Retakan Anarki (+80 TP)', delta: 0 });
      } else if (anom === 'titanic_gravity' && targetRow === 'front') {
        boardCard.armor = (boardCard.armor ?? 0) + 70;
        boardCard.bonusHistory.push({ label: 'Gravitasi Titan (+70 Armor)', delta: 0 });
      }
    }

    const origCardDef = cardDef;
    const deploySkills = [
      { effect: origCardDef.effect, effectValue: origCardDef.effectValue },
      ...(origCardDef.extraSkills ?? []).filter(
        (s) => s && s.effect && s.effect !== 'none'
      ),
    ];
    const effectSubtitles: string[] = [];

    const relicNote = applyRelicOnUnitPlay(state, seatId, targetRow, boardCard, origCardDef);
    if (relicNote) effectSubtitles.push(relicNote);
    const loreBondNote = applyLoreBondOnPlay(state, seatId, targetRow, boardCard, origCardDef);
    if (loreBondNote) effectSubtitles.push(loreBondNote);

    for (const activeSkill of deploySkills) {
      // Refresh ownRow each iteration so Skill 2 never sees a stale row after Chronobreak/Swap
      const ownRow = state.board[seatId][targetRow];
      const cardDef =
        activeSkill.effect === origCardDef.effect &&
        activeSkill.effectValue === origCardDef.effectValue
          ? origCardDef
          : {
              ...origCardDef,
              effect: activeSkill.effect,
              effectValue: activeSkill.effectValue,
            };
      const val = Math.max(0, activeSkill.effectValue || 0);
      effectSubtitle = '';

    if (cardDef.effect === 'buff_row_all' && val > 0) {
      let buffed = 0;
      for (const ally of ownRow) {
        if (!ally.faceDown && ally.uid !== boardCard.uid) {
          ally.permanentBonus += val;
          ally.bonusHistory.push({ label: cardDef.name, delta: val });
          buffed += 1;
        }
      }
      effectSubtitle =
        buffed > 0
          ? `+${val} permanen ke ${buffed} sekutu sebaris.`
          : 'Turun tanpa sekutu lain di baris.';
    } else if (cardDef.effect === 'buff_row_top' && val > 0) {
      const targetAlly = findStrongestFaceUpUnit(
        state,
        seatId,
        targetRow,
        boardCard.uid
      );
      if (targetAlly) {
        targetAlly.card.permanentBonus += val;
        targetAlly.card.bonusHistory.push({ label: cardDef.name, delta: val });
        const allyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetAlly.card.cardId,
          targetAlly.card.factionId
        );
        effectSubtitle = `+${val} permanen ke ${allyResolved?.card.name ?? 'sekutu'}.`;
      } else {
        effectSubtitle = 'Tidak ada sekutu lain untuk diperkuat.';
      }
    } else if (
      (cardDef.effect === 'damage_enemy_top' ||
        cardDef.effect === 'damage_choose') &&
      val > 0
    ) {
      if (
        payload.targetGoblin &&
        state.conquest?.goblinRaid?.active &&
        !state.conquest.goblinRaid.defeated
      ) {
        const resGob = damageGoblinBoss(
          state,
          seatId,
          val,
          cardDef.name,
          Math.random,
          (evt) => pushEvent(state, evt)
        );
        effectSubtitle = resGob.rewardText;
      } else {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosen =
          cardDef.effect === 'damage_choose' && payload.targetCardUid
            ? findEnemyUnitByUidAcrossOpponents(
                state,
                seatId,
                payload.targetCardUid,
                preferredSeat,
                false
              )
            : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ??
            findStrongestOpponentUnit(
              state,
              seatId,
              preferredSeat,
              cardDef.effect === 'damage_choose',
              true
            ),
          preferredSeat
        );

        if (targetEnemy) {
          if (isCosmicIndestructible(targetEnemy.card)) {
            const enemyResolved = findCardInFactions(
              state.factionsSnapshot,
              targetEnemy.card.cardId,
              targetEnemy.card.factionId
            );
            effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak mempan diserang.`;
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, val, cardDef.name);
            const enemyResolved = findCardInFactions(
              state.factionsSnapshot,
              targetEnemy.card.cardId,
              targetEnemy.card.factionId
            );
            effectSubtitle = `${targetEnemy.redirectedByTaunt ? 'Taunt! ' : ''}${enemyResolved?.card.name ?? 'Unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              targetEnemy.seatId,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          effectSubtitle = 'Tidak ada unit lawan yang bisa ditarget.';
        }
      }
    } else if (cardDef.effect === 'move_enemy_row') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );

      if (targetEnemy) {
        const oppSeat = targetEnemy.seatId;
        const destRow: BoardRowKey =
          targetEnemy.row === 'front' ? 'back' : 'front';
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat dipindahkan atau dilukai.`;
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          const dmg =
            val > 0
              ? applyDamageToUnit(targetEnemy.card, val, cardDef.name)
              : null;
          let finalRow = targetEnemy.row;
          let finalIndex = targetEnemy.index;
          if (debuffBlocked.blocked) {
            effectSubtitle = `TP (-${debuffBlocked.spent}) menahan efek pindah pada ${enemyResolved?.card.name ?? 'unit'}${dmg ? ` (${dmg.summary})` : ''}.`;
          } else if (state.board[oppSeat][destRow].length < rowLimit) {
            state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
            state.board[oppSeat][destRow].push(targetEnemy.card);
            absorbRowScarIfPresent(state, targetEnemy.card, oppSeat, destRow);
            finalRow = destRow;
            finalIndex = state.board[oppSeat][destRow].length - 1;
            effectSubtitle = `Memindahkan ${enemyResolved?.card.name ?? 'unit'} ke Baris ${destRow === 'front' ? 'Depan' : 'Belakang'}${dmg ? ` (${dmg.summary})` : ''}.`;
          } else {
            effectSubtitle = `Baris tujuan penuh (${MAX_ROW_CARDS}/${MAX_ROW_CARDS}); ${enemyResolved?.card.name ?? 'unit'} tetap di barisnya${dmg ? ` (${dmg.summary})` : ''}.`;
          }
          if (dmg) {
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              finalRow,
              targetEnemy.card,
              finalIndex,
              dmg.powerLost
            );
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan yang bisa dipindahkan.';
      }
    } else if (cardDef.effect === 'lock_unit') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );

      if (targetEnemy) {
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat dikunci atau dilukai.`;
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          if (!debuffBlocked.blocked) {
            targetEnemy.card.locked = true;
            targetEnemy.card.orderReady = false;
            targetEnemy.card.shield = false;
            targetEnemy.card.resilient = false;
            targetEnemy.card.overloadImmune = false;
            targetEnemy.card.taunt = false;
            targetEnemy.card.bonusHistory.push({ label: `${cardDef.name} (Terkunci)`, delta: 0 });
          }
          const dmg =
            val > 0
              ? applyDamageToUnit(targetEnemy.card, val, cardDef.name)
              : null;
          effectSubtitle = debuffBlocked.blocked
            ? `TP (-${debuffBlocked.spent}) menahan Kunci pada ${enemyResolved?.card.name ?? 'unit lawan'}${dmg ? ` (${dmg.summary})` : ''}.`
            : `Mengunci ${enemyResolved?.card.name ?? 'unit lawan'}${dmg ? ` (${dmg.summary})` : ''}.`;
          if (dmg) {
            checkPostDamageTriggers(
              state,
              seatId,
              targetEnemy.seatId,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan yang bisa dikunci.';
      }
    } else if (cardDef.effect === 'purify_row') {
      let purified = 0;
      for (const ally of ownRow) {
        if (ally.faceDown) continue;
        let touched = false;
        if (ally.locked) {
          ally.locked = false;
          touched = true;
        }
        if (ally.bounty) {
          ally.bounty = false;
          touched = true;
        }
        if (ally.permanentBonus < 0) {
          const healed = -ally.permanentBonus;
          ally.permanentBonus = 0;
          ally.bonusHistory.push({ label: `${cardDef.name} (Pulih)`, delta: healed });
          touched = true;
        }
        if (val > 0) {
          ally.armor = (ally.armor ?? 0) + val;
          touched = true;
        }
        if (touched) purified += 1;
      }
      effectSubtitle = `Purify aktif pada ${purified} unit sebaris${val > 0 ? ` (+${val} Armor)` : ''}.`;
    } else if (cardDef.effect === 'scorch_highest') {
      if (
        payload.targetGoblin &&
        state.conquest?.goblinRaid?.active &&
        !state.conquest.goblinRaid.defeated
      ) {
        const resGob = damageGoblinBoss(
          state,
          seatId,
          Math.max(4, val || 5),
          cardDef.name,
          Math.random,
          (evt) => pushEvent(state, evt)
        );
        effectSubtitle = resGob.rewardText;
      } else {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosenProbe = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              true
            )
          : null;
        const scopedSeat = chosenProbe?.seatId ?? preferredSeat;
        const scopedRow = chosenProbe?.row ?? payload.targetUnitRow;
        const scopedStrongest = scopedSeat
          ? findStrongestFaceUpUnit(state, scopedSeat, scopedRow, undefined, false, true)
          : null;
        const targetEnemy = scopedStrongest
          ? { seatId: scopedSeat!, ...scopedStrongest }
          : findStrongestOpponentUnit(state, seatId, undefined, false, true);
        const threshold = val > 0 ? val : scorchDefaultThreshold;
        if (targetEnemy) {
          const oppSeat = targetEnemy.seatId;
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          const rowLabel = targetEnemy.row === 'front' ? 'Baris Depan' : 'Baris Belakang';
          const oppName = state.players[oppSeat]?.name ?? 'lawan';
          if (isCosmicIndestructible(targetEnemy.card)) {
            effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak bisa di-Scorch — hanya bisa dilenyapkan oleh The Null.`;
          } else if (targetEnemy.effectiveScore >= threshold) {
            const oppRowCards = state.board[oppSeat][targetEnemy.row];
            const rowBreakdown = computeRowBreakdown(
              oppRowCards,
              targetEnemy.row,
              state.board[oppSeat].weather[targetEnemy.row],
              state.arena,
              state.config.mechanics
            );
            const highestScore = targetEnemy.effectiveScore;
            const surviving: BoardCard[] = [];
            const burned: Array<{ card: BoardCard; index: number }> = [];
            oppRowCards.forEach((c, idx) => {
              const eff = rowBreakdown.units[c.uid]?.total ?? c.power + c.permanentBonus;
              if (!c.faceDown && eff >= highestScore && !isCosmicIndestructible(c)) {
                if (trySurviveOneHit(c, eff, cardDef.name)) {
                  surviving.push(c);
                } else {
                  burned.push({ card: c, index: idx });
                }
              } else {
                surviving.push(c);
              }
            });
            const survivingSet = new Set(surviving.map((s) => s.uid));
            state.board[oppSeat][targetEnemy.row] = surviving;
            for (const entry of burned) {
              recordDiscard(state.players[oppSeat], entry.card);
              const mappedIdx = oppRowCards
                .slice(0, entry.index)
                .filter((c) => survivingSet.has(c.uid)).length;
              triggerDeathwish(
                state,
                oppSeat,
                targetEnemy.row,
                entry.card,
                mappedIdx,
                true
              );
              claimBountyIfMarked(state, seatId, oppSeat, entry.card);
            }
            applyBloodEclipseTide(state, seatId);
            const burnedNames = burned
              .map(
                (b) =>
                  findCardInFactions(
                    state.factionsSnapshot,
                    b.card.cardId,
                    b.card.factionId
                  )?.card.name ?? 'Unit lawan'
              )
              .join(', ');
            effectSubtitle = `Eksekusi (${oppName} • ${rowLabel})! ${burnedNames} (${highestScore} poin${burned.length > 1 ? ` ×${burned.length}` : ''}) hangus!`;
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, scorchFallbackDmg, cardDef.name);
            effectSubtitle = `Skor tertinggi ${rowLabel} ${oppName} < ${threshold}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          effectSubtitle =
            chosenProbe && isCosmicIndestructible(chosenProbe.card)
              ? 'Kebal Mutlak! Entitas Kosmik tidak bisa di-Scorch — hanya bisa dilenyapkan oleh The Null.'
              : 'Tidak ada unit terbuka lawan untuk dieksekusi.';
        }
      }
    } else if (cardDef.effect === 'execute_choose') {
      if (
        payload.targetGoblin &&
        state.conquest?.goblinRaid?.active &&
        !state.conquest.goblinRaid.defeated
      ) {
        const resGob = damageGoblinBoss(
          state,
          seatId,
          Math.max(5, val || 6),
          cardDef.name,
          Math.random,
          (evt) => pushEvent(state, evt)
        );
        effectSubtitle = resGob.rewardText;
      } else {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosen = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              false
            )
          : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
          preferredSeat
        );
        const threshold = val > 0 ? val : 1;
        if (targetEnemy) {
          const oppSeat = targetEnemy.seatId;
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          if (isCosmicIndestructible(targetEnemy.card)) {
            effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak bisa dieksekusi — hanya bisa dilenyapkan oleh The Null.`;
          } else if (threshold <= 1 || targetEnemy.effectiveScore >= threshold) {
            if (trySurviveOneHit(targetEnemy.card, targetEnemy.effectiveScore, cardDef.name)) {
              effectSubtitle = `ANTI ONE-HIT! ${enemyResolved?.card.name ?? 'Sir Aldric'} menahan Eksekusi dan bertahan di 1 Power!`;
            } else {
              state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
              recordDiscard(state.players[oppSeat], targetEnemy.card);
              effectSubtitle = `Eksekusi Terpilih${targetEnemy.redirectedByTaunt ? ' (Taunt)' : ''}! ${enemyResolved?.card.name ?? 'Unit lawan'} (${targetEnemy.effectiveScore} poin) langsung hancur!`;
              triggerDeathwish(
                state,
                oppSeat,
                targetEnemy.row,
                targetEnemy.card,
                targetEnemy.index,
                true
              );
              claimBountyIfMarked(state, seatId, oppSeat, targetEnemy.card);
              applyBloodEclipseTide(state, seatId);
            }
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, executeFallbackDmg, cardDef.name);
            effectSubtitle = `Skor target < ${threshold}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          effectSubtitle = 'Tidak ada unit lawan yang dapat dieksekusi.';
        }
      }
    } else if (cardDef.effect === 'shield_row_all') {
      let count = 0;
      for (const ally of ownRow) {
        if (!ally.faceDown && ally.uid !== boardCard.uid) {
          ally.shield = true;
          if (val > 0) {
            ally.armor = (ally.armor ?? 0) + val;
          }
          count += 1;
        }
      }
      effectSubtitle =
        count > 0
          ? `Memberi Shield 1x${val > 0 ? ` & +${val} Armor` : ''} ke ${count} sekutu sebaris.`
          : 'Turun tanpa sekutu lain di baris.';
    } else if (cardDef.effect === 'boost_per_element') {
      const bonusPer = val || 1;
      const matches = ownRow.filter(
        (u) => !u.faceDown && u.uid !== boardCard.uid && u.element === boardCard.element
      ).length;
      if (matches > 0) {
        const gain = matches * bonusPer;
        boardCard.permanentBonus += gain;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (${matches}x elemen)`, delta: gain });
        effectSubtitle = `+${gain} poin dari ${matches} sekutu se-elemen sebaris.`;
      } else {
        effectSubtitle = 'Belum ada sekutu se-elemen di baris ini.';
      }
    } else if (cardDef.effect === 'boost_per_tag') {
      const bonusPer = val || 1;
      const myTags = new Set((cardDef.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean));
      let matches = 0;
      if (myTags.size > 0) {
        for (const r of ['front', 'back'] as BoardRowKey[]) {
          for (const ally of state.board[seatId][r]) {
            if (ally.faceDown || ally.uid === boardCard.uid) continue;
            const res = findCardInFactions(state.factionsSnapshot, ally.cardId, ally.factionId);
            const allyTags = (res?.card.tags ?? []).map((t) => t.trim().toLowerCase());
            if (allyTags.some((t) => myTags.has(t))) {
              matches += 1;
            }
          }
        }
      }
      if (matches > 0) {
        const gain = matches * bonusPer;
        boardCard.permanentBonus += gain;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (${matches}x tag)`, delta: gain });
        effectSubtitle = `+${gain} poin dari ${matches} sekutu bertag cocok.`;
      } else {
        effectSubtitle = 'Belum ada sekutu dengan tag cocok di papan.';
      }
    } else if (cardDef.effect === 'damage_row_all') {
      const oppSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : defaultOpponent;
      const dmgVal = val || (cosmic ? 90 : 2);
      const preferredOppRow: BoardRowKey = payload.targetUnitRow ?? targetRow;
      const altOppRow: BoardRowKey = preferredOppRow === 'front' ? 'back' : 'front';
      let effectiveOppRow: BoardRowKey = preferredOppRow;
      let oppRowUnits = oppSeat
        ? state.board[oppSeat][preferredOppRow].filter((c) => !c.faceDown)
        : [];
      if (oppSeat && oppRowUnits.length === 0) {
        const altUnits = state.board[oppSeat][altOppRow].filter((c) => !c.faceDown);
        if (altUnits.length > 0) {
          effectiveOppRow = altOppRow;
          oppRowUnits = altUnits;
        }
      }
      const dmgResults: Array<{ enemy: BoardCard; powerLost: number }> = [];
      for (const enemy of oppRowUnits) {
        const d = applyDamageToUnit(enemy, dmgVal, cardDef.name);
        dmgResults.push({ enemy, powerLost: d.powerLost });
      }
      if (oppSeat) {
        for (const { enemy, powerLost } of dmgResults) {
          const idx = state.board[oppSeat][effectiveOppRow].indexOf(enemy);
          if (idx !== -1) {
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              effectiveOppRow,
              enemy,
              idx,
              powerLost
            );
          }
        }
      }
      effectSubtitle =
        oppRowUnits.length > 0
          ? `Serangan area -${dmgVal} ke ${oppRowUnits.length} unit di Baris ${effectiveOppRow === 'front' ? 'Depan' : 'Belakang'} lawan.`
          : 'Baris lawan seberang kosong.';
    } else if (cardDef.effect === 'drain_choose') {
      if (
        payload.targetGoblin &&
        state.conquest?.goblinRaid?.active &&
        !state.conquest.goblinRaid.defeated
      ) {
        const drainVal = val || 2;
        const resGob = damageGoblinBoss(
          state,
          seatId,
          drainVal,
          cardDef.name,
          Math.random,
          (evt) => pushEvent(state, evt)
        );
        boardCard.permanentBonus += drainVal;
        boardCard.bonusHistory.push({ label: `Serap Goblin`, delta: drainVal });
        effectSubtitle = `${resGob.rewardText} → diri +${drainVal}.`;
      } else {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const drainVal = val || 2;
        const chosen = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              false
            )
          : null;
        const targetEnemy = resolveEnemyTargetWithTaunt(
          state,
          seatId,
          chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
          preferredSeat
        );
        if (targetEnemy) {
          const enemyResolved = findCardInFactions(
            state.factionsSnapshot,
            targetEnemy.card.cardId,
            targetEnemy.card.factionId
          );
          if (isCosmicIndestructible(targetEnemy.card)) {
            effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat diserap.`;
          } else {
            const dmg = applyDamageToUnit(targetEnemy.card, drainVal, cardDef.name);
            if (dmg.powerLost > 0) {
              boardCard.permanentBonus += dmg.powerLost;
              boardCard.bonusHistory.push({ label: `Serap ${cardDef.name}`, delta: dmg.powerLost });
            }
            effectSubtitle = `Menyerap ${enemyResolved?.card.name ?? 'unit lawan'} (${dmg.summary})${dmg.powerLost > 0 ? ` → diri +${dmg.powerLost}` : ''}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              targetEnemy.seatId,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        } else {
          effectSubtitle = 'Tidak ada unit lawan untuk diserap.';
        }
      }
    } else if (cardDef.effect === 'engine_neighbor') {
      effectSubtitle = `Engine aktif: +${val || 1} ke tetangga kiri/kanan tiap akhir giliran.`;
    } else if (cardDef.effect === 'engine_damage') {
      effectSubtitle = `Engine serang aktif: -${val || 1} ke unit terkuat lawan tiap akhir giliran.`;
    } else if (cardDef.effect === 'stabilize_row') {
      let stabilized = 0;
      for (const ally of ownRow) {
        if (ally.faceDown) continue;
        ally.overloadImmune = true;
        if (val > 0) {
          ally.armor = (ally.armor ?? 0) + val;
        }
        ally.bonusHistory.push({
          label: `${cardDef.name} (Kebal Overload)`,
          delta: 0,
        });
        stabilized += 1;
      }
      effectSubtitle = `Baris stabil: ${stabilized} unit kebal Overload${val > 0 ? ` (+${val} Armor)` : ''}.`;
    } else if (cardDef.effect === 'mark_bounty') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true),
        preferredSeat
      );
      if (targetEnemy) {
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        const debuffBlocked = tryConsumeTpForDebuff(
          targetEnemy.card,
          tpDebuffCost,
          cardDef.name
        );
        if (!debuffBlocked.blocked) {
          targetEnemy.card.bounty = true;
          targetEnemy.card.bonusHistory.push({
            label: `${cardDef.name} (Buruan)`,
            delta: 0,
          });
        }
        const dmg =
          val > 0
            ? applyDamageToUnit(targetEnemy.card, val, cardDef.name)
            : null;
        effectSubtitle = debuffBlocked.blocked
          ? `TP (-${debuffBlocked.spent}) menahan tanda Buruan pada ${enemyResolved?.card.name ?? 'unit lawan'}${dmg ? ` (${dmg.summary})` : ''}.`
          : `Menandai Buruan pada ${enemyResolved?.card.name ?? 'unit lawan'}${dmg ? ` (${dmg.summary})` : ''}.`;
        if (dmg) {
          checkPostDamageTriggers(
            state,
            seatId,
            targetEnemy.seatId,
            targetEnemy.row,
            targetEnemy.card,
            targetEnemy.index,
            dmg.powerLost
          );
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan untuk ditandai Buruan.';
      }
    } else if (cardDef.effect === 'summon_graveyard') {
      const maxPower = val > 0 ? val : 5;
      let bestIdx = -1;
      let bestDef: CardDefinition | null = null;
      let bestFactionId = player.factionId;

      if (payload.chosenCardUid) {
        const pickedIdx = player.discardPile.findIndex(
          (c) => c.uid === payload.chosenCardUid
        );
        if (pickedIdx !== -1) {
          const pickedRes = findCardInFactions(
            state.factionsSnapshot,
            player.discardPile[pickedIdx].cardId,
            player.factionId
          );
          if (
            pickedRes &&
            pickedRes.card.type === 'unit' &&
            !isRitualOnlyCard(pickedRes.card) &&
            !isThereIsNoGodCard(pickedRes.card) &&
            !pickedRes.card.oncePerMatch &&
            pickedRes.card.power <= maxPower
          ) {
            bestIdx = pickedIdx;
            bestDef = pickedRes.card;
            bestFactionId = pickedRes.faction.id;
          }
        }
      }

      if (bestIdx === -1) {
        for (let idx = 0; idx < player.discardPile.length; idx++) {
          const candidateInst = player.discardPile[idx];
          const candidateRes = findCardInFactions(
            state.factionsSnapshot,
            candidateInst.cardId,
            player.factionId
          );
          if (
            candidateRes &&
            candidateRes.card.type === 'unit' &&
            !isRitualOnlyCard(candidateRes.card) &&
            !isThereIsNoGodCard(candidateRes.card) &&
            !candidateRes.card.oncePerMatch &&
            candidateRes.card.power <= maxPower &&
            (!bestDef || candidateRes.card.power > bestDef.power)
          ) {
            bestIdx = idx;
            bestDef = candidateRes.card;
            bestFactionId = candidateRes.faction.id;
          }
        }
      }

      if (bestIdx !== -1 && bestDef && ownRow.length < rowLimit) {
        const [picked] = player.discardPile.splice(bestIdx, 1);
        player.discardCount = Math.max(0, player.discardCount - 1);
        const revived = createBoardCard(
          {
            uid: `${picked.uid}_rev_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            cardId: picked.cardId,
          },
          bestDef,
          bestFactionId,
          seatId,
          false,
          null
        );
        revived.bonusHistory.push({ label: `Bangkit (${cardDef.name})`, delta: 0 });
        ownRow.push(revived);
        absorbRowScarIfPresent(state, revived, seatId, targetRow);
        effectSubtitle = `Membangkitkan ${bestDef.name} (${bestDef.power} poin) dari kuburan!`;
      } else {
        boardCard.permanentBonus += summonFallbackBuff;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (Kuburan Hening)`, delta: summonFallbackBuff });
        effectSubtitle =
          ownRow.length >= rowLimit
            ? `Baris penuh; ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`
            : `Kuburan kosong (≤${maxPower}); ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`;
      }
    } else if (cardDef.effect === 'summon_any_graveyard') {
      const maxPower = val > 0 ? val : 8;
      let bestSeat = '';
      let bestIdx = -1;
      let bestDef: CardDefinition | null = null;
      let bestFactionId = player.factionId;

      if (payload.chosenCardUid) {
        const searchOrder =
          payload.chosenSourceSeatId && state.turnOrder.includes(payload.chosenSourceSeatId)
            ? [
                payload.chosenSourceSeatId,
                ...state.turnOrder.filter((id) => id !== payload.chosenSourceSeatId),
              ]
            : state.turnOrder;
        for (const sId of searchOrder) {
          const sourcePlayer = state.players[sId];
          if (!sourcePlayer) continue;
          const idx = sourcePlayer.discardPile.findIndex(
            (c) => c.uid === payload.chosenCardUid
          );
          if (idx !== -1) {
            const candidateRes = findCardInFactions(
              state.factionsSnapshot,
              sourcePlayer.discardPile[idx].cardId,
              sourcePlayer.factionId
            );
            if (
              candidateRes &&
              candidateRes.card.type === 'unit' &&
              !isRitualOnlyCard(candidateRes.card) &&
              !isThereIsNoGodCard(candidateRes.card) &&
              !candidateRes.card.oncePerMatch &&
              candidateRes.card.power <= maxPower
            ) {
              bestSeat = sId;
              bestIdx = idx;
              bestDef = candidateRes.card;
              bestFactionId = candidateRes.faction.id;
              break;
            }
          }
        }
      }

      if (bestIdx === -1) {
        for (const sId of state.turnOrder) {
          const sourcePlayer = state.players[sId];
          if (!sourcePlayer) continue;
          for (let idx = 0; idx < sourcePlayer.discardPile.length; idx++) {
            const candidateInst = sourcePlayer.discardPile[idx];
            const candidateRes = findCardInFactions(
              state.factionsSnapshot,
              candidateInst.cardId,
              sourcePlayer.factionId
            );
            if (
              candidateRes &&
              candidateRes.card.type === 'unit' &&
              !isRitualOnlyCard(candidateRes.card) &&
              !isThereIsNoGodCard(candidateRes.card) &&
              !candidateRes.card.oncePerMatch &&
              candidateRes.card.power <= maxPower &&
              (!bestDef || candidateRes.card.power > bestDef.power)
            ) {
              bestSeat = sId;
              bestIdx = idx;
              bestDef = candidateRes.card;
              bestFactionId = candidateRes.faction.id;
            }
          }
        }
      }

      if (bestIdx !== -1 && bestDef && ownRow.length < rowLimit) {
        const sourcePlayer = state.players[bestSeat];
        const [picked] = sourcePlayer.discardPile.splice(bestIdx, 1);
        sourcePlayer.discardCount = Math.max(0, sourcePlayer.discardCount - 1);
        const revived = createBoardCard(
          {
            uid: `${picked.uid}_arev_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            cardId: picked.cardId,
          },
          bestDef,
          bestFactionId,
          seatId,
          false,
          null
        );
        revived.bonusHistory.push({ label: `Bangkit Lintas Kuburan (${cardDef.name})`, delta: 0 });
        ownRow.push(revived);
        absorbRowScarIfPresent(state, revived, seatId, targetRow);
        const originLabel =
          bestSeat === seatId ? 'kuburan sendiri' : `kuburan ${sourcePlayer.name}`;
        effectSubtitle = `Membangkitkan ${bestDef.name} (${bestDef.power} poin) dari ${originLabel}!`;
      } else {
        boardCard.permanentBonus += summonFallbackBuff;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (Kuburan Hening)`, delta: summonFallbackBuff });
        effectSubtitle =
          ownRow.length >= rowLimit
            ? `Baris penuh; ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`
            : `Semua kuburan kosong (≤${maxPower}); ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`;
      }
      if (cardDef.id === IZANAMI_CARD_ID) {
        const izanagiDefinition = findCardInFactions(
          state.factionsSnapshot,
          IZANAGI_CARD_ID
        )?.card;
        const linkBonus = Math.max(0, izanagiDefinition?.effectValue ?? 180);
        let linkedCount = 0;
        for (const row of ['front', 'back'] as BoardRowKey[]) {
          for (const ally of state.board[seatId][row]) {
            if (ally.faceDown || ally.cardId !== IZANAGI_CARD_ID) continue;
            ally.permanentBonus += linkBonus;
            ally.bonusHistory.push({
              label: 'Tautan Izanami-Izanagi',
              delta: linkBonus,
            });
            linkedCount += 1;
          }
        }
        effectSubtitle +=
          linkedCount > 0
            ? ` Tautan aktif: +${linkBonus} permanen ke ${linkedCount} Izanagi.`
            : ' Tidak ada Izanagi sekutu terbuka; tautan belum aktif.';
      }
    } else if (cardDef.effect === 'summon_deck') {
      const maxPower = val > 0 ? val : 9999;
      let bestIdx = -1;
      let bestDef: CardDefinition | null = null;
      let bestFactionId = player.factionId;

      if (payload.chosenCardUid) {
        const pickedIdx = player.deck.findIndex((c) => c.uid === payload.chosenCardUid);
        if (pickedIdx !== -1) {
          const pickedRes = findCardInFactions(
            state.factionsSnapshot,
            player.deck[pickedIdx].cardId,
            player.factionId
          );
          if (
            pickedRes &&
            pickedRes.card.type === 'unit' &&
            !isRitualOnlyCard(pickedRes.card) &&
            !isThereIsNoGodCard(pickedRes.card) &&
            !pickedRes.card.oncePerMatch &&
            pickedRes.card.power <= maxPower
          ) {
            bestIdx = pickedIdx;
            bestDef = pickedRes.card;
            bestFactionId = pickedRes.faction.id;
          }
        }
      }

      if (bestIdx === -1) {
        for (let idx = 0; idx < player.deck.length; idx++) {
          const candidateInst = player.deck[idx];
          const candidateRes = findCardInFactions(
            state.factionsSnapshot,
            candidateInst.cardId,
            player.factionId
          );
          if (
            candidateRes &&
            candidateRes.card.type === 'unit' &&
            !isRitualOnlyCard(candidateRes.card) &&
            !isThereIsNoGodCard(candidateRes.card) &&
            !candidateRes.card.oncePerMatch &&
            candidateRes.card.power <= maxPower &&
            (!bestDef || candidateRes.card.power > bestDef.power)
          ) {
            bestIdx = idx;
            bestDef = candidateRes.card;
            bestFactionId = candidateRes.faction.id;
          }
        }
      }

      if (bestIdx !== -1 && bestDef && ownRow.length < rowLimit) {
        const [picked] = player.deck.splice(bestIdx, 1);
        const summoned = createBoardCard(
          picked,
          bestDef,
          bestFactionId,
          seatId,
          false,
          null
        );
        summoned.bonusHistory.push({ label: `Panggil Deck (${cardDef.name})`, delta: 0 });
        ownRow.push(summoned);
        absorbRowScarIfPresent(state, summoned, seatId, targetRow);
        effectSubtitle = `Memanggil ${bestDef.name} (${bestDef.power} poin) langsung dari deck!`;
      } else {
        boardCard.permanentBonus += summonFallbackBuff;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (Deck Kosong)`, delta: summonFallbackBuff });
        effectSubtitle =
          ownRow.length >= rowLimit
            ? `Baris penuh; ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`
            : `Tidak ada unit layak di deck (≤${maxPower}); ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`;
      }
    } else if (cardDef.effect === 'summon_faction_card') {
      const maxPower = val > 0 ? val : 8;
      const ownFaction = state.factionsSnapshot[player.factionId];
      const bannedSet = new Set(state.config.bannedCardIds ?? []);
      const eligible = (ownFaction?.cards ?? []).filter(
        (c) =>
          c.type === 'unit' &&
          c.id !== cardDef.id &&
          !isRitualOnlyCard(c) &&
          !isThereIsNoGodCard(c) &&
          !c.conquestOnly &&
          !c.oncePerMatch &&
          !bannedSet.has(c.id) &&
          c.power <= maxPower
      );
      let pickedDef: CardDefinition | null = null;
      if (payload.chosenCardId) {
        pickedDef = eligible.find((c) => c.id === payload.chosenCardId) ?? null;
      }
      if (!pickedDef && eligible.length > 0) {
        pickedDef = eligible.reduce((best, cur) =>
          cur.power > best.power ? cur : best
        );
      }

      if (pickedDef && ownRow.length < rowLimit) {
        const summoned = createBoardCard(
          {
            uid: `${boardCard.uid}_fac_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            cardId: pickedDef.id,
          },
          pickedDef,
          ownFaction?.id ?? player.factionId,
          seatId,
          false,
          null
        );
        summoned.bonusHistory.push({ label: `Panggil Faksi (${cardDef.name})`, delta: 0 });
        ownRow.push(summoned);
        absorbRowScarIfPresent(state, summoned, seatId, targetRow);
        effectSubtitle = `Memanggil ${pickedDef.name} (${pickedDef.power} poin) dari faksi ${ownFaction?.authorName ?? ''}!`;
      } else {
        boardCard.permanentBonus += summonFallbackBuff;
        boardCard.bonusHistory.push({ label: `${cardDef.name} (Tanpa Panggilan)`, delta: summonFallbackBuff });
        effectSubtitle =
          ownRow.length >= rowLimit
            ? `Baris penuh; ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`
            : `Tidak ada kartu faksi layak (≤${maxPower}); ${cardDef.name} mendapat +${summonFallbackBuff} permanen.`;
      }
    } else if (cardDef.effect === 'clone_self') {
      const alreadyHasClone = ownRow.some((c) => c.isClone);
      if (
        !boardCard.isClone &&
        !alreadyHasClone &&
        ownRow.length < rowLimit &&
        !isThereIsNoGodCard(cardDef) &&
        !isRitualOnlyCard(cardDef) &&
        !cardDef.oncePerMatch
      ) {
        // Balanced clone: 75% power ratio with diminishing returns
        const cloneRatio = 0.75;
        const clonePower =
          val > 0
            ? Math.min(val, Math.max(1, Math.round(cardDef.power * cloneRatio)))
            : Math.max(1, Math.round(cardDef.power * cloneRatio));
        const cloneCard = createBoardCard(
          {
            uid: `${boardCard.uid}_clone_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            cardId: cardDef.id,
          },
          { ...cardDef, power: clonePower },
          resolved.faction.id,
          seatId,
          false,
          null
        );
        cloneCard.isClone = true;
        cloneCard.orderReady = false;
        cloneCard.orderUsed = true;
        cloneCard.bonusHistory.push({
          label: `Klon Seimbang 75% (${cardDef.name})`,
          delta: 0,
        });
        ownRow.push(cloneCard);
        absorbRowScarIfPresent(state, cloneCard, seatId, targetRow);
        effectSubtitle = `Menggandakan diri! Klon seimbang ${cardDef.name} (${clonePower} poin, 75%) turun ke baris ini.`;
      } else {
        effectSubtitle = `Klon tidak dibuat; baris sudah memiliki klon, penuh, atau kartu ini tidak dapat diklon.`;
      }
    } else if (cardDef.effect === 'grant_tp_row') {
      const tpGain = Math.max(1, val || 2);
      let count = 0;
      for (const ally of ownRow) {
        if (ally.faceDown) continue;
        ally.tempPower = (ally.tempPower ?? 0) + tpGain;
        ally.bonusHistory.push({ label: `${cardDef.name} (+${tpGain} TP)`, delta: 0 });
        count += 1;
      }
      effectSubtitle = `Memberi +${tpGain} TP (pelindung poin & debuff) ke ${count} unit sebaris.`;
    } else if (cardDef.effect === 'swap_power_choose') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );
      if (targetEnemy) {
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          effectSubtitle = `Kebal Mutlak! Poin ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat ditukar.`;
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          if (debuffBlocked.blocked) {
            effectSubtitle = `TP (-${debuffBlocked.spent}) menahan pertukaran poin pada ${enemyResolved?.card.name ?? 'unit lawan'}!`;
          } else {
            const selfBd = computeRowBreakdown(
              ownRow,
              targetRow,
              state.board[seatId].weather[targetRow],
              state.arena,
              state.config.mechanics
            );
            const selfEff = selfBd.units[boardCard.uid]?.total ?? boardCard.power;
            const enemyEff = targetEnemy.effectiveScore;
            const diff = enemyEff - selfEff;
            boardCard.permanentBonus += diff;
            boardCard.bonusHistory.push({ label: `Tukar Poin (${enemyResolved?.card.name ?? 'Lawan'})`, delta: diff });
            targetEnemy.card.permanentBonus -= diff;
            targetEnemy.card.bonusHistory.push({ label: `Tukar Poin (${cardDef.name})`, delta: -diff });
            effectSubtitle = `Menukar poin dengan ${enemyResolved?.card.name ?? 'unit lawan'} (${selfEff} ↔ ${enemyEff})!`;
            if (diff > 0) {
              checkPostDamageTriggers(
                state,
                seatId,
                targetEnemy.seatId,
                targetEnemy.row,
                targetEnemy.card,
                targetEnemy.index,
                diff
              );
            }
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan untuk ditukar poinnya.';
      }
    } else if (cardDef.effect === 'steal_buff_choose') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );
      if (targetEnemy) {
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak mempan dicuri buff-nya.`;
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          let stoleMsg = '';
          if (!debuffBlocked.blocked) {
            let stolenBuff = 0;
            if (targetEnemy.card.permanentBonus > 0) {
              stolenBuff = targetEnemy.card.permanentBonus;
              targetEnemy.card.permanentBonus = 0;
              targetEnemy.card.bonusHistory.push({
                label: `Buff Dicuri (${cardDef.name})`,
                delta: -stolenBuff,
              });
              boardCard.permanentBonus += stolenBuff;
              boardCard.bonusHistory.push({
                label: `Curi Buff (${enemyResolved?.card.name ?? 'Lawan'})`,
                delta: stolenBuff,
              });
            }
            let stoleShield = false;
            if (targetEnemy.card.shield) {
              targetEnemy.card.shield = false;
              boardCard.shield = true;
              stoleShield = true;
            }
            const parts: string[] = [];
            if (stolenBuff > 0) parts.push(`+${stolenBuff} buff`);
            if (stoleShield) parts.push('Shield');
            stoleMsg =
              parts.length > 0
                ? `Mencuri ${parts.join(' & ')} dari ${enemyResolved?.card.name ?? 'lawan'}`
                : `Target tanpa buff`;
          } else {
            stoleMsg = `TP (-${debuffBlocked.spent}) melindungi buff ${enemyResolved?.card.name ?? 'lawan'}`;
          }
          const dmg =
            val > 0
              ? applyDamageToUnit(targetEnemy.card, val, cardDef.name)
              : null;
          effectSubtitle = `${stoleMsg}${dmg ? ` (${dmg.summary})` : ''}.`;
          if (dmg) {
            checkPostDamageTriggers(
              state,
              seatId,
              targetEnemy.seatId,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan untuk dicuri buff-nya.';
      }
    } else if (cardDef.effect === 'berserk_self') {
      const enemyCount = opponents.reduce((acc, sId) => {
        if (isSeatEliminated(state, sId)) return acc;
        return acc + (state.board[sId]?.[targetRow].filter((c) => !c.faceDown).length ?? 0);
      }, 0);
      const perUnit = val > 0 ? val : 2;
      const gain = perUnit * Math.max(1, Math.min(4, enemyCount));
      const berserkTp = cosmic ? 50 : 2;
      boardCard.permanentBonus += gain;
      boardCard.tempPower = (boardCard.tempPower ?? 0) + berserkTp;
      boardCard.bonusHistory.push({
        label: `Mengamuk (${enemyCount} musuh seberang)`,
        delta: gain,
      });
      effectSubtitle = `Berserk! +${gain} permanen & +${berserkTp} TP dari ${enemyCount} musuh di baris seberang.`;
    } else if (cardDef.effect === 'banish_choose') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );
      const threshold = val > 0 ? val : 1;
      if (targetEnemy) {
        const oppSeat = targetEnemy.seatId;
        const oppPlayer = state.players[oppSeat];
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak bisa di-Banish — hanya The Null yang dapat melenyapkannya.`;
        } else if (!(threshold <= 1 || targetEnemy.effectiveScore <= threshold)) {
          const fallbackDmg = cosmic ? Math.max(80, Math.round(val / 2)) : Math.max(2, val);
          const dmg = applyDamageToUnit(targetEnemy.card, fallbackDmg, cardDef.name);
          effectSubtitle = `Skor > ${threshold}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
          checkPostDamageTriggers(
            state,
            seatId,
            oppSeat,
            targetEnemy.row,
            targetEnemy.card,
            targetEnemy.index,
            dmg.powerLost
          );
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          if (!debuffBlocked.blocked) {
            state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
            if (oppPlayer) {
              oppPlayer.banishedPile = oppPlayer.banishedPile ?? [];
              oppPlayer.banishedPile.push({
                uid: targetEnemy.card.uid,
                cardId: targetEnemy.card.cardId,
              });
              oppPlayer.banishedCount = oppPlayer.banishedPile.length;
            }
            claimBountyIfMarked(state, seatId, oppSeat, targetEnemy.card);
            applyBloodEclipseTide(state, seatId);
            effectSubtitle = `BANISHED${targetEnemy.redirectedByTaunt ? ' (Taunt)' : ''}! ${enemyResolved?.card.name ?? 'Unit lawan'} (${targetEnemy.effectiveScore} poin) dilenyapkan permanen tanpa kuburan/Deathwish!`;
          } else {
            const fallbackDmg = cosmic ? Math.max(80, Math.round(val / 2)) : Math.max(2, val);
            const dmg = applyDamageToUnit(targetEnemy.card, fallbackDmg, cardDef.name);
            effectSubtitle = `TP menahan Banish (-${debuffBlocked.spent}); ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan untuk di-Banish.';
      }
    } else if (cardDef.effect === 'steal_hand_card') {
      const candidateOppIds =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.players[payload.targetUnitSeatId] &&
        !isSeatEliminated(state, payload.targetUnitSeatId)
          ? [payload.targetUnitSeatId, ...opponents]
          : opponents;
      const victimSeat = candidateOppIds.find(
        (id) => !isSeatEliminated(state, id) && (state.players[id]?.hand.length ?? 0) > 0
      ) ?? candidateOppIds.find(
        (id) => !isSeatEliminated(state, id) && (state.players[id]?.deck.length ?? 0) > 0
      );
      const victim = victimSeat ? state.players[victimSeat] : undefined;
      if (victim && victim.hand.length > 0) {
        const idx = Math.floor(Math.random() * victim.hand.length);
        const [stolen] = victim.hand.splice(idx, 1);
        player.hand.push(stolen);
        const stolenDef = findCardInFactions(
          state.factionsSnapshot,
          stolen.cardId,
          victim.factionId
        );
        effectSubtitle = `Mencuri 1 kartu (${stolenDef?.card.name ?? 'Kartu'}) dari tangan ${victim.name}!`;
      } else if (victim && victim.deck.length > 0) {
        const stolen = victim.deck.shift()!;
        player.hand.push(stolen);
        const stolenDef = findCardInFactions(
          state.factionsSnapshot,
          stolen.cardId,
          victim.factionId
        );
        effectSubtitle = `Tangan kosong — mencuri 1 kartu (${stolenDef?.card.name ?? 'Kartu'}) dari deck ${victim.name}!`;
      } else {
        const bonus = val > 0 ? val : cosmic ? 60 : 2;
        boardCard.permanentBonus += bonus;
        boardCard.bonusHistory.push({ label: cardDef.name, delta: bonus });
        effectSubtitle = `Tangan & deck lawan kosong; mendapat +${bonus} permanen.`;
      }
    } else if (cardDef.effect === 'seize_unit_choose') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, true, true),
        preferredSeat
      );
      const threshold = val > 0 ? val : 1;
      if (targetEnemy) {
        const oppSeat = targetEnemy.seatId;
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        const isCosmicTarget = isCosmicIndestructible(targetEnemy.card);
        const isImmune = Boolean(targetEnemy.card.immune);
        const hasShield = Boolean(targetEnemy.card.shield);
        const isUniqueUnseizable =
          isCosmicTarget ||
          Boolean(enemyResolved?.card?.oncePerMatch) ||
          Boolean(enemyResolved?.card?.infinitePower) ||
          Boolean(enemyResolved?.card && isRitualOnlyCard(enemyResolved.card));

        if (isCosmicTarget) {
          effectSubtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak dapat direbut atau dilukai.`;
        } else if (hasShield) {
          targetEnemy.card.shield = false;
          targetEnemy.card.bonusHistory.push({
            label: `${cardDef.name} (Perisai Pecah)`,
            delta: 0,
          });
          effectSubtitle = `Perisai (Shield) ${enemyResolved?.card.name ?? 'unit lawan'} pecah menangkis perebutan!`;
        } else if (
          isUniqueUnseizable ||
          isImmune ||
          ownRow.length >= rowLimit ||
          !(threshold <= 1 || targetEnemy.effectiveScore <= threshold)
        ) {
          const fallbackDmg = cosmic ? 80 : 3;
          let reason = '';
          if (isImmune) {
            reason = 'Unit musuh memiliki status Kebal (Immune)';
          } else if (isUniqueUnseizable) {
            reason = 'Entitas legendaris/unik tidak dapat direbut';
          } else if (ownRow.length >= rowLimit) {
            reason = 'Baris Anda penuh';
          } else {
            reason = `Skor unit (${targetEnemy.effectiveScore}) melebihi batas rebut (${threshold})`;
          }
          const dmg = applyDamageToUnit(targetEnemy.card, fallbackDmg, cardDef.name);
          effectSubtitle = `${reason}; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
          checkPostDamageTriggers(
            state,
            seatId,
            oppSeat,
            targetEnemy.row,
            targetEnemy.card,
            targetEnemy.index,
            dmg.powerLost
          );
        } else {
          const debuffBlocked = tryConsumeTpForDebuff(
            targetEnemy.card,
            tpDebuffCost,
            cardDef.name
          );
          if (!debuffBlocked.blocked) {
            state.board[oppSeat][targetEnemy.row].splice(targetEnemy.index, 1);
            targetEnemy.card.ownerSeatId = seatId;
            targetEnemy.card.bounty = false;
            targetEnemy.card.orderReady = false;
            targetEnemy.card.orderUsed = true;
            targetEnemy.card.bonusHistory.push({
              label: `Direbut (${cardDef.name})`,
              delta: 0,
            });
            ownRow.push(targetEnemy.card);
            effectSubtitle = `Merebut ${enemyResolved?.card.name ?? 'unit lawan'} (${targetEnemy.effectiveScore} poin) ke baris Anda!`;
          } else {
            const fallbackDmg = cosmic ? 80 : 3;
            const dmg = applyDamageToUnit(targetEnemy.card, fallbackDmg, cardDef.name);
            effectSubtitle = `Ditahan oleh TP musuh; ${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}.`;
            checkPostDamageTriggers(
              state,
              seatId,
              oppSeat,
              targetEnemy.row,
              targetEnemy.card,
              targetEnemy.index,
              dmg.powerLost
            );
          }
        }
      } else {
        effectSubtitle = 'Tidak ada unit lawan untuk direbut.';
      }
    } else if (cardDef.effect === 'curse_transform') {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const target = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;

      if (!target) {
        effectSubtitle = 'Tidak ada unit lawan yang dapat dikutuk.';
      } else {
        const targetRow = state.board[target.seatId][target.row];
        const targetBreakdown = computeRowBreakdown(
          targetRow,
          target.row,
          state.board[target.seatId].weather[target.row],
          state.arena,
          state.config.mechanics
        );
        const targetScore =
          targetBreakdown.units[target.card.uid]?.total ?? target.card.power;
        const targetBoard = state.board[target.seatId];
        const hasActiveTaunt = Boolean(
          targetBoard.front.some((card) => !card.faceDown && !card.locked && card.taunt) ||
            targetBoard.back.some((card) => !card.faceDown && !card.locked && card.taunt)
        );
        const forcedByTaunt =
          hasActiveTaunt && !target.card.locked && target.card.taunt;
        const tauntBlocksTarget =
          hasActiveTaunt && (target.card.locked || !target.card.taunt);
        const targetResolved = findCardInFactions(
          state.factionsSnapshot,
          target.card.cardId,
          target.card.factionId
        );
        const victim = state.players[target.seatId];

        const isUniqueOrCosmicUnit = (boardUnit: BoardCard) => {
          const resolvedUnit = findCardInFactions(
            state.factionsSnapshot,
            boardUnit.cardId,
            boardUnit.factionId
          );
          return Boolean(
            boardUnit.cardId === THERE_IS_NO_GOD_CARD_ID ||
              boardUnit.cardId === THE_NULL_CARD_ID ||
              resolvedUnit?.card?.oncePerMatch ||
              resolvedUnit?.card?.infinitePower ||
              (resolvedUnit?.card && isRitualOnlyCard(resolvedUnit.card))
          );
        };
        const isUniqueTarget = isUniqueOrCosmicUnit(target.card);
        const eligibleRowUnits = targetRow.filter(
          (unit) =>
            !unit.faceDown &&
            !unit.immune &&
            !isUniqueOrCosmicUnit(unit)
        );
        const strongestEligibleScore =
          eligibleRowUnits.length > 0
            ? Math.max(
                ...eligibleRowUnits.map(
                  (unit) => targetBreakdown.units[unit.uid]?.total ?? unit.power
                )
              )
            : -Infinity;

        if (tauntBlocksTarget) {
          effectSubtitle = 'Taunt lawan menyerap kutukan sebelum target dapat dipilih.';
        } else if (target.card.immune) {
          effectSubtitle = 'Unit lawan memiliki status Kebal (Immune) terhadap kutukan.';
        } else if (isUniqueTarget) {
          effectSubtitle = 'Entitas unik/kosmik tidak dapat dikutuk atau ditransformasi.';
        } else if (
          !forcedByTaunt &&
          (eligibleRowUnits.length === 0 || targetScore < strongestEligibleScore)
        ) {
          effectSubtitle = 'Kutukan hanya dapat menargetkan unit terkuat di barisnya.';
        } else if (!targetResolved) {
          effectSubtitle = 'Definisi unit target tidak ditemukan.';
        } else if (victim) {
          const effectiveTargetThreshold = Math.max(
            targetResolved.card.power,
            targetScore
          );
          const eligibleReplacements = victim.deck
            .map((instance, index) => ({
              instance,
              index,
              resolved: findCardInFactions(
                state.factionsSnapshot,
                instance.cardId,
                victim.factionId
              ),
            }))
            .filter(
              (candidate) =>
                candidate.resolved?.card.type === 'unit' &&
                candidate.resolved.card.power < effectiveTargetThreshold
            );

          if (eligibleReplacements.length === 0) {
            effectSubtitle = 'Deck lawan tidak memiliki unit yang lebih lemah untuk menggantikan target.';
          } else if (target.card.shield) {
            target.card.shield = false;
            effectSubtitle = `Shield ${targetResolved.card.name} menangkis kutukan.`;
          } else {
            const weakestPower = Math.min(
              ...eligibleReplacements.map((candidate) => candidate.resolved!.card.power)
            );
            const weakestCandidates = eligibleReplacements.filter(
              (candidate) => candidate.resolved!.card.power === weakestPower
            );
            const replacementIndex = Math.floor(
              Math.random() * weakestCandidates.length
            );
            const [replacement] = weakestCandidates.splice(replacementIndex, 1);
            victim.deck.splice(replacement.index, 1);

            const transferCap = Math.floor(
              (targetResolved.card.power *
                Math.min(50, val > 0 ? val : 50)) /
                100
            );
            const transferredPermanentBonus = Math.min(
              Math.max(0, target.card.permanentBonus),
              transferCap
            );
            const transferredTempPower = Math.min(
              Math.max(0, target.card.tempPower ?? 0),
              transferCap - transferredPermanentBonus
            );
            const replacementCard = createBoardCard(
              replacement.instance,
              replacement.resolved!.card,
              replacement.resolved!.faction.id,
              target.seatId,
              false,
              null
            );
            replacementCard.permanentBonus = transferredPermanentBonus;
            replacementCard.tempPower =
              (replacementCard.tempPower ?? 0) + transferredTempPower;
            if (transferredPermanentBonus > 0 || transferredTempPower > 0) {
              replacementCard.bonusHistory.push({
                label: `Kutukan ${targetResolved.card.name} (+${transferredPermanentBonus} buff, +${transferredTempPower} TP)`,
                delta: transferredPermanentBonus,
              });
            }

            recordDiscard(victim, target.card);
            targetRow.splice(target.index, 1, replacementCard);
            effectSubtitle = `Kutukan! ${targetResolved.card.name} masuk kuburan dan digantikan ${replacement.resolved!.card.name}; +${transferredPermanentBonus} buff dan +${transferredTempPower} TP diwariskan.`;
          }
        } else {
          effectSubtitle = 'Pemain pemilik target tidak ditemukan.';
        }
      }
    } else if (cardDef.effect === 'consume_ally_choose') {
      let allyRowKey: BoardRowKey | null = null;
      let allyIdx = -1;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        const list = state.board[seatId][rk];
        if (payload.targetCardUid) {
          const idx = list.findIndex(
            (c) =>
              !c.faceDown &&
              c.uid === payload.targetCardUid &&
              c.uid !== boardCard.uid &&
              !isCosmicIndestructible(c)
          );
          if (idx !== -1) {
            allyRowKey = rk;
            allyIdx = idx;
            break;
          }
        }
      }
      if (allyIdx === -1) {
        let bestScore = -1;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const list = state.board[seatId][rk];
          const bd = computeRowBreakdown(
            list,
            rk,
            state.board[seatId].weather[rk],
            state.arena,
            state.config.mechanics
          );
          list.forEach((c, idx) => {
            if (!c.faceDown && c.uid !== boardCard.uid && !isCosmicIndestructible(c)) {
              const sc = bd.units[c.uid]?.total ?? c.power;
              if (sc > bestScore) {
                bestScore = sc;
                allyRowKey = rk;
                allyIdx = idx;
              }
            }
          });
        }
      }
      if (allyRowKey && allyIdx !== -1) {
        const list = state.board[seatId][allyRowKey];
        const bd = computeRowBreakdown(
          list,
          allyRowKey,
          state.board[seatId].weather[allyRowKey],
          state.arena,
          state.config.mechanics
        );
        const [eaten] = list.splice(allyIdx, 1);
        const eatenScore = bd.units[eaten.uid]?.total ?? Math.max(1, eaten.power + eaten.permanentBonus);
        const gain = eatenScore + val;
        recordDiscard(player, eaten);
        boardCard.permanentBonus += gain;
        boardCard.bonusHistory.push({
          label: `Makan Sekutu (${cardDef.name})`,
          delta: gain,
        });
        if (eaten.shield) boardCard.shield = true;
        if ((eaten.tempPower ?? 0) > 0) {
          boardCard.tempPower = (boardCard.tempPower ?? 0) + (eaten.tempPower ?? 0);
        }
        triggerDeathwish(state, seatId, allyRowKey, eaten, allyIdx, true);
        applyBloodEclipseTide(state, seatId);
        const eatenDef = findCardInFactions(
          state.factionsSnapshot,
          eaten.cardId,
          eaten.factionId
        );
        effectSubtitle = `Memakan sekutu ${eatenDef?.card.name ?? 'Unit'} (+${gain} poin permanen${eaten.shield ? ' & Shield' : ''})!`;
      } else {
        const fallback = val > 0 ? val : cosmic ? 60 : 2;
        boardCard.permanentBonus += fallback;
        boardCard.bonusHistory.push({ label: cardDef.name, delta: fallback });
        effectSubtitle = `Tidak ada sekutu lain untuk dimakan; +${fallback} permanen.`;
      }
    } else if (cardDef.effect === 'devour_hand_choose') {
      let handEatIdx = payload.chosenCardUid
        ? player.hand.findIndex((h) => h.uid === payload.chosenCardUid)
        : -1;
      if (handEatIdx === -1 && player.hand.length > 0) {
        let bestPower = -1;
        player.hand.forEach((h, idx) => {
          const r = findCardInFactions(state.factionsSnapshot, h.cardId, player.factionId);
          const pow = r?.card.type === 'unit' ? r.card.power : 0;
          if (pow >= bestPower) {
            bestPower = pow;
            handEatIdx = idx;
          }
        });
      }
      if (handEatIdx !== -1) {
        const [eatenInst] = player.hand.splice(handEatIdx, 1);
        recordDiscard(player, eatenInst);
        const eatenRes = findCardInFactions(
          state.factionsSnapshot,
          eatenInst.cardId,
          player.factionId
        );
        const basePow =
          eatenRes?.card.type === 'unit'
            ? eatenRes.card.power
            : cosmic
              ? 120
              : 4;
        const gain = basePow + val;
        boardCard.permanentBonus += gain;
        boardCard.bonusHistory.push({
          label: `Makan Tangan (${eatenRes?.card.name ?? 'Kartu'})`,
          delta: gain,
        });
        applyBloodEclipseTide(state, seatId);
        effectSubtitle = `Melahap ${eatenRes?.card.name ?? 'kartu tangan'} (+${gain} poin permanen)!`;
      } else {
        const fallback = val > 0 ? val : cosmic ? 60 : 2;
        boardCard.permanentBonus += fallback;
        boardCard.bonusHistory.push({ label: cardDef.name, delta: fallback });
        effectSubtitle = `Tangan kosong; mendapat +${fallback} permanen.`;
      }
    } else if (cardDef.effect === 'cosmic_nova') {
      const dmgVal = val > 0 ? val : cosmic ? 75 : 2;
      const tpVal = Math.max(1, Math.round(dmgVal / 2));
      let hitCount = 0;
      for (const oppId of opponents) {
        if (isSeatEliminated(state, oppId)) continue;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const targets = state.board[oppId][rk]
            .map((c, idx) => ({ card: c, idx }))
            .filter((x) => !x.card.faceDown);
          for (const t of targets) {
            const d = applyDamageToUnit(t.card, dmgVal, cardDef.name);
            checkPostDamageTriggers(state, seatId, oppId, rk, t.card, t.idx, d.powerLost);
            hitCount += 1;
          }
        }
      }
      let allyCount = 0;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        for (const u of state.board[seatId][rk]) {
          if (!u.faceDown) {
            u.tempPower = (u.tempPower ?? 0) + tpVal;
            u.bonusHistory.push({ label: `${cardDef.name} (+${tpVal} TP)`, delta: 0 });
            allyCount += 1;
          }
        }
      }
      effectSubtitle = `Nova Kosmik! -${dmgVal} ke ${hitCount} unit lawan & +${tpVal} TP ke ${allyCount} sekutu!`;
    } else if (cardDef.effect === 'cosmic_ascend') {
      const tpVal = val > 0 ? val : cosmic ? 95 : 3;
      const gain = boardCard.permanentBonus > 0 ? boardCard.permanentBonus : tpVal;
      boardCard.permanentBonus += gain;
      boardCard.shield = true;
      boardCard.overloadImmune = true;
      boardCard.tempPower = (boardCard.tempPower ?? 0) + tpVal;
      boardCard.bonusHistory.push({ label: `Ascend Kosmik`, delta: gain });
      effectSubtitle = `Ascend Kosmik! +${gain} permanen, +${tpVal} TP, Shield 1x & Kebal Overload!`;
    } else if (cardDef.effect === 'destroy_enemy_row') {
      if (
        payload.targetGoblin &&
        state.conquest?.goblinRaid?.active &&
        !state.conquest.goblinRaid.defeated
      ) {
        const gobDmg = cosmic ? Math.max(250, val || 250) : Math.max(8, val || 8);
        const resGob = damageGoblinBoss(
          state,
          seatId,
          gobDmg,
          cardDef.name,
          Math.random,
          (evt) => pushEvent(state, evt)
        );
        effectSubtitle = resGob.rewardText;
      } else {
        const preferredSeat =
          payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
            ? payload.targetUnitSeatId
            : undefined;
        const chosenProbe = payload.targetCardUid
          ? findEnemyUnitByUidAcrossOpponents(
              state,
              seatId,
              payload.targetCardUid,
              preferredSeat,
              true
            )
          : null;
        const isApocalypse = isThereIsNoGodCard(cardDef);
        let oppSeat: string | undefined = chosenProbe?.seatId ?? preferredSeat;
        let targetRowKey: BoardRowKey | undefined =
          chosenProbe?.row ?? payload.targetUnitRow;

        if (!oppSeat || !targetRowKey || !state.board[oppSeat]) {
          let bestCount = 0;
          let bestScore = -1;
          for (const sId of opponents) {
            if (isSeatEliminated(state, sId)) continue;
            for (const rk of ['front', 'back'] as BoardRowKey[]) {
              const rowUnits = state.board[sId]?.[rk] ?? [];
              const unitCount = isApocalypse
                ? rowUnits.length
                : rowUnits.filter((c) => !c.faceDown).length;
              if (unitCount === 0) continue;
              const rowSum = rowUnits.reduce(
                (acc, c) => acc + (c.faceDown ? 0 : c.power + c.permanentBonus),
                0
              );
              if (
                unitCount > bestCount ||
                (unitCount === bestCount && rowSum > bestScore)
              ) {
                bestCount = unitCount;
                bestScore = rowSum;
                oppSeat = sId;
                targetRowKey = rk;
              }
            }
          }
        }

        if (oppSeat && targetRowKey && state.board[oppSeat]) {
          const oppRow = state.board[oppSeat][targetRowKey];
          const surviving: BoardCard[] = [];
          const destroyed: Array<{ card: BoardCard; index: number }> = [];
          let protectedShield = 0;
          let protectedImmune = 0;

          oppRow.forEach((c, idx) => {
            if (isCosmicIndestructible(c)) {
              protectedImmune++;
              c.bonusHistory.push({
                label: 'Kebal Mutlak (Entitas Kosmik)',
                delta: 0,
              });
              surviving.push(c);
              return;
            }
            if (isApocalypse) {
              if (c.faceDown) c.faceDown = false;
              destroyed.push({ card: c, index: idx });
              return;
            }
            if (c.faceDown) {
              surviving.push(c);
            } else if (c.immune) {
              protectedImmune++;
              c.bonusHistory.push({
                label: `Kebal Pemusnahan Baris`,
                delta: 0,
              });
              surviving.push(c);
            } else if (c.shield) {
              protectedShield++;
              c.shield = false;
              c.bonusHistory.push({
                label: `Perisai Pecah (Pemusnahan Baris)`,
                delta: 0,
              });
              surviving.push(c);
            } else {
              destroyed.push({ card: c, index: idx });
            }
          });
          const survivingSet = new Set(surviving.map((s) => s.uid));
          state.board[oppSeat][targetRowKey] = surviving;

          for (const entry of destroyed) {
            recordDiscard(state.players[oppSeat], entry.card);
            const mappedIdx = oppRow
              .slice(0, entry.index)
              .filter((c) => survivingSet.has(c.uid)).length;
            triggerDeathwish(
              state,
              oppSeat,
              targetRowKey,
              entry.card,
              mappedIdx,
              true
            );
            claimBountyIfMarked(state, seatId, oppSeat, entry.card);
          }
          if (destroyed.length > 0) {
            applyBloodEclipseTide(state, seatId);
          }

          const rowLabel = targetRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
          const oppName = state.players[oppSeat]?.name ?? 'lawan';
          const defenseNotes: string[] = [];
          if (protectedShield > 0) defenseNotes.push(`${protectedShield} Perisai Shield`);
          if (protectedImmune > 0) defenseNotes.push(`${protectedImmune} Kebal`);
          const defStr = defenseNotes.length > 0 ? ` (${defenseNotes.join(', ')} bertahan)` : '';

          effectSubtitle =
            destroyed.length > 0
              ? `Pemusnahan Baris (${oppName} • ${rowLabel})! ${destroyed.length} unit hancur${defStr}!`
              : `${rowLabel} ${oppName}: tidak ada unit yang dapat dihancurkan${defStr}.`;
        } else {
          effectSubtitle = 'Tidak ada baris lawan berpenghuni untuk dihancurkan.';
        }
      }
    } else if (cardDef.effect === 'chronobreak') {
      const roundTimeline = (state.chronoTimeline ?? []).filter(
        (snap) => snap.round === state.round
      );
      const isUnitChronoImmune = (c: BoardCard): boolean =>
        c.uid === boardCard.uid ||
        c.factionId === 'faction_rondina' ||
        Boolean(c.chronoImmune) ||
        isCosmicIndestructible(c);

      const stepsBack = Math.min(5, roundTimeline.length);
      const targetSnap =
        stepsBack > 0 ? roundTimeline[roundTimeline.length - stepsBack] : null;

      let erasedNonRondina = 0;
      let resetNonRondina = 0;
      let restoredCount = 0;
      let rondinaKept = 0;

      for (const sId of Object.keys(state.board)) {
        const curBoard = state.board[sId];
        if (!curBoard) continue;
        const snapBoard = targetSnap?.board[sId] ?? null;

        const curImmuneUids = new Set<string>();
        const curImmuneByRow: Record<BoardRowKey, BoardCard[]> = {
          front: [],
          back: [],
        };
        const curNonImmuneAll: BoardCard[] = [];
        const curAllUids = new Set<string>();

        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          for (const c of curBoard[rk]) {
            curAllUids.add(c.uid);
            if (isUnitChronoImmune(c)) {
              curImmuneUids.add(c.uid);
              curImmuneByRow[rk].push(c);
              if (c.uid !== boardCard.uid) {
                rondinaKept += 1;
              }
            } else {
              curNonImmuneAll.push(c);
            }
          }
        }

        const nextBoard: typeof curBoard = snapBoard
          ? {
              ...structuredClone(snapBoard),
              front: [],
              back: [],
            }
          : {
              ...structuredClone(curBoard),
              front: [],
              back: [],
            };

        // Keep Rondina caster's weather intact; wipe enemy positive weather (rally/bloodmoon) on time reset
        if (sId === seatId) {
          nextBoard.weather = structuredClone(curBoard.weather);
        } else {
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const w = nextBoard.weather[rk];
            if (w && (w.type === 'rally' || w.type === 'bloodmoon')) {
              nextBoard.weather[rk] = null;
            }
          }
        }

        const nextUids = new Set<string>();
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const baseRowSource = snapBoard ? snapBoard[rk] : curBoard[rk];
          const snapRestored = baseRowSource
            .filter((c) => !curImmuneUids.has(c.uid))
            .map((c) => {
              const cloned = structuredClone(c);
              // FULL TIME RESET on every surviving non-Rondina unit!
              if (!cloned.faceDown && !isUnitChronoImmune(cloned)) {
                cloned.permanentBonus = 0;
                cloned.tempPower = 0;
                cloned.armor = 0;
                cloned.shield = false;
                cloned.taunt = false;
                cloned.locked = false;
                cloned.orderReady = false;
                cloned.bonusHistory = [
                  { label: 'Chronobreak: Reset Waktu', delta: 0 },
                ];
                resetNonRondina += 1;
              }
              return cloned;
            });
          const immuneRowCards = curImmuneByRow[rk];
          const maxSnapFit = Math.max(0, rowLimit - immuneRowCards.length);
          const trimmedSnap = snapRestored.slice(0, maxSnapFit);
          nextBoard[rk] = [...trimmedSnap, ...immuneRowCards];
          for (const c of nextBoard[rk]) {
            nextUids.add(c.uid);
          }
        }

        // Non-Rondina units played in the last <=5 turns vanish from timeline (no Deathwish)
        for (const c of curNonImmuneAll) {
          if (!nextUids.has(c.uid)) {
            if (state.players[sId]) {
              recordDiscard(state.players[sId], c);
            }
            erasedNonRondina += 1;
          }
        }

        // Units restored from the past snapshot are removed from discardPile to prevent duplicates
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          for (const c of nextBoard[rk]) {
            if (!curAllUids.has(c.uid)) {
              restoredCount += 1;
              const p = state.players[sId];
              if (p?.discardPile) {
                p.discardPile = p.discardPile.filter((d) => d.uid !== c.uid);
              }
            }
          }
        }

        state.board[sId] = nextBoard;
      }

      state.chronoTimeline = [];
      state.lastPlayedUnitUidBySeat = {};

      // 1. Echo Power & Armor: absorb +50 Power & +50 Armor (+2 Classic) per erased/reset non-Rondina unit
      const echoPerUnit = cosmic ? 50 : 2;
      const affectedNonRondina = erasedNonRondina + resetNonRondina;
      const echoTotal = affectedNonRondina * echoPerUnit;
      if (echoTotal > 0) {
        boardCard.permanentBonus += echoTotal;
        boardCard.armor = (boardCard.armor ?? 0) + echoTotal;
        boardCard.bonusHistory.push({
          label: `Echo Chronobreak (${affectedNonRondina} unit)`,
          delta: echoTotal,
        });
      }

      // 2. Steal Tempo: free +1 extra action this turn (no round-draw debt)
      player.actionsRemainingThisTurn += 1;

      effectSubtitle = `CHRONOBREAK! Memutar balik ${stepsBack} giliran & MERESET seluruh unit non-Rondina (${erasedNonRondina} terhapus, ${resetNonRondina} di-reset ke status dasar${restoredCount > 0 ? `, ${restoredCount} pulih` : ''}${rondinaKept > 0 ? `, ${rondinaKept} unit Rondina kebal` : ''})${echoTotal > 0 ? ` • Echo +${echoTotal} Power & Armor` : ''} • +1 Aksi Tambahan GRATIS!`;
    } else if (cardDef.effect === 'clockwork_overdrive') {
      const baseBuff = val > 0 ? val : cosmic ? 90 : 3;
      const bonusArmor = cosmic ? 50 : 2;
      let totalUnits = 0;
      let totalConverted = 0;
      for (const ally of ownRow) {
        if (ally.faceDown) continue;
        const curArmor = ally.armor ?? 0;
        const armorGain = Math.floor(curArmor * 0.5);
        const totalGain = baseBuff + armorGain;
        ally.permanentBonus += totalGain;
        ally.armor = curArmor + bonusArmor;
        ally.bonusHistory.push({
          label: `Overdrive Uap (${cardDef.name})`,
          delta: totalGain,
        });
        totalUnits += 1;
        totalConverted += armorGain;
      }
      effectSubtitle = `Overdrive Uap! ${totalUnits} unit sebaris +${baseBuff} permanen${totalConverted > 0 ? ` (+${totalConverted} konversi Armor)` : ''} & +${bonusArmor} Armor!`;
    } else if (cardDef.effect === 'alchemical_transmute') {
      const drainVal = val > 0 ? val : cosmic ? 150 : 4;
      const armorGrant = Math.max(1, Math.round(drainVal / 2));
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        findStrongestOpponentUnit(state, seatId, preferredSeat, false, true),
        preferredSeat
      );
      let drainedText = '';
      if (targetEnemy && !isCosmicIndestructible(targetEnemy.card)) {
        const dmg = applyDamageToUnit(targetEnemy.card, drainVal, cardDef.name);
        const enemyRes = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        drainedText = `Menguras ${dmg.summary} dari ${enemyRes?.card.name ?? 'unit lawan'} → `;
        checkPostDamageTriggers(
          state,
          seatId,
          targetEnemy.seatId,
          targetEnemy.row,
          targetEnemy.card,
          targetEnemy.index,
          dmg.powerLost
        );
      }
      let blessed = 0;
      for (const ally of ownRow) {
        if (ally.faceDown) continue;
        ally.tempPower = (ally.tempPower ?? 0) + drainVal;
        ally.armor = (ally.armor ?? 0) + armorGrant;
        blessed += 1;
      }
      effectSubtitle = `Transmutasi Alkimia! ${drainedText}+${drainVal} TP & +${armorGrant} Armor ke ${blessed} unit sebaris!`;
    } else if (cardDef.effect === 'lock_row_all') {
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : undefined;
      const chosenProbe = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(state, seatId, payload.targetCardUid, preferredSeat, true)
        : null;
      let oppSeat: string | undefined = chosenProbe?.seatId ?? preferredSeat;
      let targetRowKey: BoardRowKey | undefined = chosenProbe?.row ?? payload.targetUnitRow;
      if (!oppSeat || !targetRowKey || !state.board[oppSeat]) {
        let bestCount = -1;
        for (const sId of opponents) {
          if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const cnt = state.board[sId][rk].filter(
              (c) => !c.faceDown && !c.immune && !isCosmicIndestructible(c)
            ).length;
            if (cnt > bestCount) {
              bestCount = cnt;
              oppSeat = sId;
              targetRowKey = rk;
            }
          }
        }
      }
      if (oppSeat && targetRowKey && state.board[oppSeat]) {
        const oppRow = state.board[oppSeat][targetRowKey];
        let lockedCount = 0;
        const hitList: Array<{ c: BoardCard; lost: number }> = [];
        for (const c of oppRow) {
          if (c.faceDown || c.immune || isCosmicIndestructible(c)) continue;
          c.locked = true;
          c.taunt = false;
          c.overloadImmune = false;
          c.orderReady = false;
          lockedCount += 1;
          if (val > 0) {
            const d = applyDamageToUnit(c, val, `${cardDef.name} (Lock Area)`);
            hitList.push({ c, lost: d.powerLost });
          } else {
            c.bonusHistory.push({ label: `Lock Area (${cardDef.name})`, delta: 0 });
          }
        }
        for (const h of hitList) {
          const idx = state.board[oppSeat][targetRowKey].indexOf(h.c);
          if (idx !== -1) {
            checkPostDamageTriggers(state, seatId, oppSeat, targetRowKey, h.c, idx, h.lost);
          }
        }
        const rowLabel = targetRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
        effectSubtitle = `Lock Area! Mengunci ${lockedCount} unit di ${rowLabel} lawan${val > 0 ? ` (-${val})` : ''}!`;
      } else {
        effectSubtitle = 'Tidak ada baris lawan untuk di-Lock Area.';
      }
    } else if (cardDef.effect === 'swap_ally_row') {
      const otherRowKey: BoardRowKey = targetRow === 'front' ? 'back' : 'front';
      const otherRow = state.board[seatId][otherRowKey];
      let movedName = '';
      // Try explicit ally chosen by UID first, else pick matching element ally from other row or rearrange in own row
      let movedFromOtherIdx = payload.targetCardUid
        ? otherRow.findIndex((c) => c.uid === payload.targetCardUid && !c.faceDown)
        : -1;
      if (movedFromOtherIdx === -1 && ownRow.length < rowLimit) {
        movedFromOtherIdx = otherRow.findIndex(
          (c) => !c.faceDown && c.element === boardCard.element
        );
        if (movedFromOtherIdx === -1 && otherRow.length > 0) {
          movedFromOtherIdx = otherRow.findIndex((c) => !c.faceDown);
        }
      }
      if (movedFromOtherIdx !== -1 && ownRow.length < rowLimit) {
        const [ally] = otherRow.splice(movedFromOtherIdx, 1);
        ownRow.push(ally);
        if (val > 0) ally.armor = (ally.armor ?? 0) + val;
        const allyRes = findCardInFactions(state.factionsSnapshot, ally.cardId, ally.factionId);
        movedName = allyRes?.card.name ?? 'Sekutu';
      } else {
        // Rearrange same-element ally inside ownRow right next to boardCard for Spatial Link
        const selfIdx = ownRow.indexOf(boardCard);
        const matchIdx = ownRow.findIndex(
          (c, idx) => idx !== selfIdx && !c.faceDown && c.element === boardCard.element
        );
        if (matchIdx !== -1 && Math.abs(matchIdx - selfIdx) > 1) {
          const [ally] = ownRow.splice(matchIdx, 1);
          const newSelfIdx = ownRow.indexOf(boardCard);
          ownRow.splice(newSelfIdx, 0, ally);
          if (val > 0) ally.armor = (ally.armor ?? 0) + val;
          const allyRes = findCardInFactions(state.factionsSnapshot, ally.cardId, ally.factionId);
          movedName = allyRes?.card.name ?? 'Sekutu';
        }
      }
      if (val > 0) boardCard.armor = (boardCard.armor ?? 0) + val;
      effectSubtitle = movedName
        ? `Swap Formasi! ${movedName} berpindah mendampingi ${cardDef.name} untuk Spatial Link (+${val} Armor)!`
        : `Formasi Ksatria siap (+${val} Armor).`;
    } else if (cardDef.effect === 'push_enemy_row') {
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : undefined;
      const chosenProbe = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(state, seatId, payload.targetCardUid, preferredSeat, true)
        : null;
      let oppSeat: string | undefined = chosenProbe?.seatId ?? preferredSeat;
      let srcRowKey: BoardRowKey | undefined = chosenProbe?.row ?? payload.targetUnitRow;
      if (!oppSeat || !srcRowKey || !state.board[oppSeat]) {
        let bestCount = -1;
        for (const sId of opponents) {
          if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const cnt = state.board[sId][rk].filter(
              (c) => !c.faceDown && !c.immune && !isCosmicIndestructible(c)
            ).length;
            if (cnt > bestCount) {
              bestCount = cnt;
              oppSeat = sId;
              srcRowKey = rk;
            }
          }
        }
      }
      if (oppSeat && srcRowKey && state.board[oppSeat]) {
        const destRowKey: BoardRowKey = srcRowKey === 'front' ? 'back' : 'front';
        const srcRow = state.board[oppSeat][srcRowKey];
        const destRow = state.board[oppSeat][destRowKey];
        const stay: BoardCard[] = [];
        const pushed: BoardCard[] = [];
        for (const c of srcRow) {
          if (
            !c.faceDown &&
            !c.immune &&
            !isCosmicIndestructible(c) &&
            destRow.length + pushed.length < rowLimit
          ) {
            pushed.push(c);
          } else {
            stay.push(c);
          }
        }
        state.board[oppSeat][srcRowKey] = stay;
        for (const c of pushed) {
          destRow.push(c);
          if (val > 0) {
            const d = applyDamageToUnit(c, val, `${cardDef.name} (Dorong Baris)`);
            const idx = destRow.indexOf(c);
            if (idx !== -1) {
              checkPostDamageTriggers(state, seatId, oppSeat, destRowKey, c, idx, d.powerLost);
            }
          }
        }
        const destLabel = destRowKey === 'back' ? 'Baris Belakang' : 'Baris Depan';
        effectSubtitle =
          pushed.length > 0
            ? `Dorong Baris! Memundurkan ${pushed.length} unit lawan ke ${destLabel}${val > 0 ? ` (-${val} dmg)` : ''}!`
            : 'Tidak ada unit lawan yang dapat didorong.';
      } else {
        effectSubtitle = 'Tidak ada baris lawan untuk didorong.';
      }
    } else if (cardDef.effect === 'piercing_row_scorch') {
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : undefined;
      const chosenProbe = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(state, seatId, payload.targetCardUid, preferredSeat, true)
        : null;
      let oppSeat: string | undefined = chosenProbe?.seatId ?? preferredSeat;
      let targetRowKey: BoardRowKey | undefined = chosenProbe?.row ?? payload.targetUnitRow;
      if (!oppSeat || !targetRowKey || !state.board[oppSeat]) {
        let bestSum = -1;
        for (const sId of opponents) {
          if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const units = state.board[sId][rk].filter(
              (c) => !c.faceDown && !isCosmicIndestructible(c)
            );
            if (units.length === 0) continue;
            const sum = units.reduce((acc, c) => acc + c.power + c.permanentBonus, 0);
            if (sum > bestSum) {
              bestSum = sum;
              oppSeat = sId;
              targetRowKey = rk;
            }
          }
        }
      }
      if (oppSeat && targetRowKey && state.board[oppSeat]) {
        const trueDmgCap = Math.min(5000, val > 0 ? val : 5000);
        const oppRow = state.board[oppSeat][targetRowKey];
        const surviving: BoardCard[] = [];
        const burned: Array<{ card: BoardCard; index: number }> = [];
        let piercedImmortalCount = 0;
        let damagedSurvivors = 0;

        oppRow.forEach((c, idx) => {
          if (
            c.faceDown ||
            isThereIsNoGodCard(c.cardId) ||
            c.cardId === THE_NULL_CARD_ID
          ) {
            surviving.push(c);
            return;
          }

          // True Damage: completely bypasses Shield, TP, and Armor (capped at 5000)!
          const effPwr = Math.max(0, c.power + c.permanentBonus + c.revealBonus);
          c.shield = false;
          c.tempPower = 0;
          c.armor = 0;

          if (c.immortal) {
            const actualLoss = Math.min(trueDmgCap, Math.max(0, effPwr - 1));
            c.permanentBonus -= actualLoss;
            c.bonusHistory.push({
              label: `${cardDef.name} (True Damage -${actualLoss}, Tembus Shield/Armor!)`,
              delta: -actualLoss,
            });
            piercedImmortalCount += 1;
            surviving.push(c);
          } else if (effPwr <= trueDmgCap) {
            if (trySurviveOneHit(c, trueDmgCap, cardDef.name)) {
              damagedSurvivors += 1;
              surviving.push(c);
            } else {
              burned.push({ card: c, index: idx });
            }
          } else {
            c.permanentBonus -= trueDmgCap;
            c.absorbedHitsValue = (c.absorbedHitsValue ?? 0) + trueDmgCap;
            c.bonusHistory.push({
              label: `${cardDef.name} (True Damage -${trueDmgCap})`,
              delta: -trueDmgCap,
            });
            damagedSurvivors += 1;
            surviving.push(c);
          }
        });

        const survivingSet = new Set(surviving.map((s) => s.uid));
        state.board[oppSeat][targetRowKey] = surviving;
        for (const entry of burned) {
          recordDiscard(state.players[oppSeat], entry.card);
          const mappedIdx = oppRow
            .slice(0, entry.index)
            .filter((c) => survivingSet.has(c.uid)).length;
          triggerDeathwish(state, oppSeat, targetRowKey, entry.card, mappedIdx, true);
          claimBountyIfMarked(state, seatId, oppSeat, entry.card);
        }
        if (burned.length > 0) applyBloodEclipseTide(state, seatId);
        const rowLabel = targetRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
        const extraNotes: string[] = [];
        if (piercedImmortalCount > 0) {
          extraNotes.push(`menembus Shield/Armor ${piercedImmortalCount} unit Immortal`);
        }
        if (damagedSurvivors > 0) {
          extraNotes.push(`${damagedSurvivors} unit bertahan`);
        }
        effectSubtitle = `TRUE DAMAGE SCORCH (Maks ${trueDmgCap})! ${cardDef.name} menghanguskan ${burned.length} unit di ${rowLabel} lawan${extraNotes.length > 0 ? ` (${extraNotes.join(', ')})` : ''}!`;
      } else {
        effectSubtitle = 'Tidak ada baris lawan untuk di-Scorch Penembus.';
      }
    } else if (cardDef.effect === 'cleaner_row_execute') {
      const threshold = val > 0 ? val : 700;
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : undefined;
      let oppSeat: string | undefined = preferredSeat;
      let targetRowKey: BoardRowKey | undefined =
        preferredSeat && payload.targetUnitRow ? payload.targetUnitRow : undefined;

      if (!oppSeat || !targetRowKey || !state.board[oppSeat]) {
        let bestCount = -1;
        let bestSum = -1;
        for (const sId of opponents) {
          if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const rCards = state.board[sId][rk];
            if (rCards.length === 0) continue;
            const bd = computeRowBreakdown(
              rCards,
              rk,
              state.board[sId].weather[rk],
              state.arena,
              state.config.mechanics
            );
            let cnt = 0;
            let sum = 0;
            for (const c of rCards) {
              if (c.faceDown || isCosmicIndestructible(c)) continue;
              const sc = bd.units[c.uid]?.total ?? c.power + c.permanentBonus;
              if (sc < threshold) {
                cnt += 1;
                sum += sc;
              }
            }
            if (cnt > bestCount || (cnt === bestCount && sum > bestSum)) {
              bestCount = cnt;
              bestSum = sum;
              oppSeat = sId;
              targetRowKey = rk;
            }
          }
        }
      }

      if (oppSeat && targetRowKey && state.board[oppSeat]) {
        const oppRow = state.board[oppSeat][targetRowKey];
        const bd = computeRowBreakdown(
          oppRow,
          targetRowKey,
          state.board[oppSeat].weather[targetRowKey],
          state.arena,
          state.config.mechanics
        );
        const surviving: BoardCard[] = [];
        const executed: Array<{ card: BoardCard; index: number }> = [];
        oppRow.forEach((c, idx) => {
          if (c.faceDown || isCosmicIndestructible(c)) {
            surviving.push(c);
          } else {
            const sc = bd.units[c.uid]?.total ?? c.power + c.permanentBonus;
            if (sc < threshold) {
              executed.push({ card: c, index: idx });
            } else {
              surviving.push(c);
            }
          }
        });
        const survivingSet = new Set(surviving.map((s) => s.uid));
        state.board[oppSeat][targetRowKey] = surviving;
        for (const entry of executed) {
          recordDiscard(state.players[oppSeat], entry.card);
          const mappedIdx = oppRow
            .slice(0, entry.index)
            .filter((c) => survivingSet.has(c.uid)).length;
          triggerDeathwish(state, oppSeat, targetRowKey, entry.card, mappedIdx, true);
          claimBountyIfMarked(state, seatId, oppSeat, entry.card);
        }
        if (executed.length > 0) applyBloodEclipseTide(state, seatId);
        const rowLabel = targetRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
        effectSubtitle =
          executed.length > 0
            ? `CLEANER! ${cardDef.name} mengeksekusi ${executed.length} unit (< ${threshold} poin) di ${rowLabel} lawan!`
            : `Cleaner aktif di ${rowLabel} lawan, namun tidak ada unit lawan dengan poin < ${threshold}.`;
      } else {
        effectSubtitle = 'Tidak ada baris lawan untuk dibersihkan oleh Cleaner.';
      }
    } else if (cardDef.effect === 'siphon_ally_to_one') {
      // Drain all power from 1 ally down to 1 (without consuming/killing them) and absorb it into self!
      // Prioritizes explicit targetCardUid, then allies with last_stand_scorch (e.g. Sir Aldric!), else strongest ally.
      let chosenAlly: { card: BoardCard; row: BoardRowKey } | null = null;
      if (payload.targetCardUid) {
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const hit = state.board[seatId][rk].find(
            (c) =>
              c.uid === payload.targetCardUid &&
              c.uid !== boardCard.uid &&
              !c.faceDown &&
              !isCosmicIndestructible(c)
          );
          if (hit) {
            chosenAlly = { card: hit, row: rk };
            break;
          }
        }
      }
      if (!chosenAlly) {
        let bestCandidate: { card: BoardCard; row: BoardRowKey; priority: number } | null = null;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          for (const c of state.board[seatId][rk]) {
            if (c.uid === boardCard.uid || c.faceDown || isCosmicIndestructible(c)) continue;
            const eff = Math.max(1, c.power + c.permanentBonus);
            if (eff <= 1) continue;
            const res = findCardInFactions(state.factionsSnapshot, c.cardId, c.factionId);
            const hasLastStand = res?.card.orderEffect === 'last_stand_scorch';
            const priority = eff + (hasLastStand ? 10000 : 0);
            if (!bestCandidate || priority > bestCandidate.priority) {
              bestCandidate = { card: c, row: rk, priority };
            }
          }
        }
        if (bestCandidate) {
          chosenAlly = { card: bestCandidate.card, row: bestCandidate.row };
        }
      }

      if (chosenAlly) {
        const ally = chosenAlly.card;
        const allyEff = Math.max(1, ally.power + ally.permanentBonus);
        const drained = Math.max(0, allyEff - 1);
        if (drained > 0) {
          ally.permanentBonus -= drained;
          ally.absorbedHitsValue = (ally.absorbedHitsValue ?? 0) + drained;
          ally.bonusHistory.push({
            label: `Dikuras ke 1 (${cardDef.name})`,
            delta: -drained,
          });
          boardCard.permanentBonus += drained;
          boardCard.bonusHistory.push({
            label: `Kuras Poin Sekutu (+${drained})`,
            delta: drained,
          });
          const allyRes = findCardInFactions(
            state.factionsSnapshot,
            ally.cardId,
            ally.factionId
          );
          effectSubtitle = `KURAS SEKUTU! Menguras ${drained} Power dari ${allyRes?.card.name ?? 'sekutu'} (tersisa 1 Power, tidak gugur) dan diserap oleh ${cardDef.name}!`;
        } else {
          effectSubtitle = 'Sekutu sudah berada di 1 Power — tidak ada poin yang bisa dikuras.';
        }
      } else {
        effectSubtitle = 'Tidak ada sekutu lain di papan untuk dikuras poinnya.';
      }
    } else if (cardDef.effect === 'zugo_boneeater') {
      // Steal strongest buff (permanentBonus) from any unit across all factions on the board
      let bestUnit: BoardCard | null = null;
      let bestVal = 0;
      for (const sId of state.turnOrder) {
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          for (const u of state.board[sId]?.[rk] ?? []) {
            if (u.faceDown || u.uid === boardCard.uid) continue;
            if (u.permanentBonus > bestVal) {
              bestVal = u.permanentBonus;
              bestUnit = u;
            }
          }
        }
      }
      if (bestUnit && bestVal > 0) {
        bestUnit.permanentBonus -= bestVal;
        bestUnit.bonusHistory.push({ label: `Buff Dicuri (${cardDef.name})`, delta: -bestVal });
        boardCard.permanentBonus += bestVal;
        boardCard.bonusHistory.push({ label: `Curi Buff Terkuat (+${bestVal})`, delta: bestVal });
        effectSubtitle = `ZUGO BONEEATER! Mencuri +${bestVal} buff terkuat di papan ke ${cardDef.name}!`;
      } else {
        boardCard.permanentBonus += val;
        boardCard.bonusHistory.push({ label: `Lapar Tulang (+${val})`, delta: val });
        effectSubtitle = `${cardDef.name} menyerap +${val} Power (belum ada buff lawan untuk dicuri).`;
      }
    } else if (cardDef.effect === 'summon_kraken') {
      // Captain Ruebeu summons The Abyssal Kraken token onto Front Row (Taunt, Shield, 3x Execute Resist)
      const krakenUid = `kraken_${seatId}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
      const krakenCard: BoardCard = {
        uid: krakenUid,
        cardId: 'pir_kraken_token',
        factionId: 'faction_pirates',
        ownerSeatId: seatId,
        faceDown: false,
        claim: null,
        power: Math.max(320, val || 460),
        element: 'water',
        armor: 220,
        shield: true,
        resilient: false,
        immune: false,
        overloadImmune: true,
        chronoImmune: false,
        immortal: false,
        taunt: true,
        tempPower: 100,
        executeResistLeft: 3,
        locked: false,
        orderReady: false,
        orderUsed: false,
        bounty: false,
        deathwishTriggered: false,
        permanentBonus: 0,
        revealBonus: 0,
        bonusHistory: [{ label: 'Dipanggil Captain Ruebeu', delta: 0 }],
      };
      state.board[seatId].front.push(krakenCard);
      effectSubtitle = `PANGGIL KRAKEN! The Abyssal Kraken (${krakenCard.power} Power, Taunt, Shield, Tahan 3x Eksekusi) muncul di Baris Depan!`;
    } else if (cardDef.effect === 'plunder_weak_to_deck') {
      // Steal enemy cards that are Locked, Bountied, or low/red Power into owner's Deck
      const maxSteals = Math.max(1, Math.min(3, val || 2));
      const owner = state.players[seatId];
      const stolenNames: string[] = [];
      for (const oppId of state.turnOrder) {
        if (oppId === seatId || stolenNames.length >= maxSteals) continue;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const rowArr = state.board[oppId]?.[rk] ?? [];
          for (let i = rowArr.length - 1; i >= 0 && stolenNames.length < maxSteals; i--) {
            const u = rowArr[i];
            if (u.faceDown || isCosmicIndestructible(u)) continue;
            const effScore = Math.max(1, u.power + u.permanentBonus);
            const isRedOrLow = u.permanentBonus < 0 || effScore <= 140;
            if (u.locked || u.bounty || isRedOrLow) {
              rowArr.splice(i, 1);
              owner.deck.push({
                uid: `plunder_${u.cardId}_${Date.now()}_${i}`,
                cardId: u.cardId,
              });
              const uRes = findCardInFactions(state.factionsSnapshot, u.cardId, u.factionId);
              stolenNames.push(uRes?.card.name ?? u.cardId);
            }
          }
        }
      }
      effectSubtitle =
        stolenNames.length > 0
          ? `JARAH BAJAK LAUT! Mencuri ${stolenNames.join(', ')} langsung ke Deck Anda!`
          : 'Tidak ada kartu musuh yang terkena Lock, Bounty, atau berpoin merah untuk dijarah.';
    } else if (cardDef.effect === 'hunter_mark_shot') {
      // Marks enemy target with Hunter Mark + deals damage; if Front Row, splashes up to 4 Back Row units!
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(state, seatId, payload.targetCardUid, preferredSeat, false)
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ?? findStrongestOpponentUnit(state, seatId, preferredSeat, false, true)
      );
      if (targetEnemy) {
        const tCard = targetEnemy.card;
        tCard.hunterMarked = true;
        const dmg = Math.max(80, val || 160);
        tCard.permanentBonus -= dmg;
        tCard.bonusHistory.push({ label: `Hunter Mark (${cardDef.name})`, delta: -dmg });
        let splashHits = 0;
        if (targetEnemy.row === 'front') {
          const backRow = state.board[targetEnemy.seatId]?.back ?? [];
          const splashDmg = Math.max(60, Math.round(dmg * 0.65));
          for (const bCard of backRow) {
            if (bCard.faceDown || isCosmicIndestructible(bCard)) continue;
            if (splashHits >= 4) break;
            bCard.permanentBonus -= splashDmg;
            bCard.bonusHistory.push({ label: `Tembakan Tembus (${cardDef.name})`, delta: -splashDmg });
            splashHits += 1;
          }
        }
        const tRes = findCardInFactions(state.factionsSnapshot, tCard.cardId, tCard.factionId);
        effectSubtitle = `HUNTER MARK! Menandai ${tRes?.card.name ?? 'target'} (-${dmg})${splashHits > 0 ? ` & menembus ${splashHits} kartu Baris Belakang!` : '!'}`;
      } else {
        effectSubtitle = 'Hunter Mark aktif, namun tidak ada target lawan di papan.';
      }
    } else if (cardDef.effect === 'judgement_banish') {
      // Vrey's Judgement: Banishes ALL enemy Undead or Shadow units (bypassing Undead 1x revival!) & reduces Void units!
      let banishedCount = 0;
      let voidWeakened = 0;
      const voidReduction = Math.max(180, val || 260);
      for (const oppId of state.turnOrder) {
        if (oppId === seatId) continue;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const rowArr = state.board[oppId]?.[rk] ?? [];
          for (let i = rowArr.length - 1; i >= 0; i--) {
            const u = rowArr[i];
            if (u.faceDown || isCosmicIndestructible(u)) continue;
            const uRes = findCardInFactions(state.factionsSnapshot, u.cardId, u.factionId);
            const isUndead =
              u.factionId === 'faction_undead' ||
              Boolean(u.undyingOnce) ||
              Boolean(uRes?.card.tags?.some((tg) => tg.toLowerCase() === 'undead'));
            const isShadow = u.element === 'shadow';
            const isVoid = u.element === 'void';
            if (isUndead || isShadow) {
              // Judgement bypasses 1x Undead revival (Zugo's endless undying still revives if zugoUndying)
              u.undyingUsed = true;
              rowArr.splice(i, 1);
              if (u.zugoUndying) {
                handleIssue1UnitElimination(state, oppId, rk, u);
              }
              banishedCount += 1;
            } else if (isVoid) {
              u.permanentBonus -= voidReduction;
              u.bonusHistory.push({ label: `Judgement vs Void (${cardDef.name})`, delta: -voidReduction });
              voidWeakened += 1;
            }
          }
        }
      }
      effectSubtitle = `JUDGEMENT! Mem-Banish ${banishedCount} unit Undead/Shadow & melemahkan ${voidWeakened} unit Void (-${voidReduction} Power)!`;
    } else if (cardDef.effect === 'sunclair') {
      // Amaterasu Sunclair: straight beam across enemy Front + Back rows (max 6 cards total).
      // Non-Fire units without >100 Armor/TP shield drop to 1 Power (Common/Rare/Epic) or 50 (Legendary/Mythic)!
      const maxHits = val > 0 ? Math.min(6, val) : 6;
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : defaultOpponent;
      const oppSeat =
        preferredSeat && !isSeatEliminated(state, preferredSeat)
          ? preferredSeat
          : opponents.find((sId) => !isSeatEliminated(state, sId));

      if (oppSeat && state.board[oppSeat]) {
        const frontTargets = state.board[oppSeat].front.filter(
          (c) => !c.faceDown && !isCosmicIndestructible(c)
        );
        const backTargets = state.board[oppSeat].back.filter(
          (c) => !c.faceDown && !isCosmicIndestructible(c)
        );
        // Take balanced straight line across Front & Back up to maxHits (6)
        const half = Math.ceil(maxHits / 2);
        const selected: BoardCard[] = [
          ...frontTargets.slice(0, half),
          ...backTargets.slice(0, half),
        ];
        if (selected.length < maxHits) {
          const seen = new Set(selected.map((c) => c.uid));
          for (const extra of [...frontTargets, ...backTargets]) {
            if (selected.length >= maxHits) break;
            if (!seen.has(extra.uid)) {
              selected.push(extra);
              seen.add(extra.uid);
            }
          }
        }

        let burnedToOne = 0;
        let burnedToTens = 0;
        let resisted = 0;
        for (const target of selected) {
          const isFire = target.element === 'fire';
          const hasHighShield =
            (target.armor ?? 0) > 100 || (target.tempPower ?? 0) > 100;
          if (isFire || hasHighShield) {
            resisted += 1;
            if (target.shield) {
              target.shield = false;
              target.bonusHistory.push({ label: 'Sunclair (Ditahan Api/Perisai >100)', delta: 0 });
            }
            continue;
          }
          const tRes = findCardInFactions(
            state.factionsSnapshot,
            target.cardId,
            target.factionId
          );
          const rarity = tRes?.card.rarity ?? 'common';
          const isHighRarity = rarity === 'legendary' || rarity === 'mythic';
          const targetPower = isHighRarity ? 50 : 1;
          const curEff = target.power + target.permanentBonus;
          target.shield = false;
          target.tempPower = 0;
          if (curEff > targetPower) {
            const drop = curEff - targetPower;
            target.permanentBonus -= drop;
            target.absorbedHitsValue = (target.absorbedHitsValue ?? 0) + drop;
            target.bonusHistory.push({
              label: `Sunclair (${cardDef.name})`,
              delta: -drop,
            });
          }
          if (isHighRarity) {
            burnedToTens += 1;
          } else {
            burnedToOne += 1;
          }
        }
        effectSubtitle = `SUNCLAIR! Sinar matahari lurus depan-belakang menghanguskan ${selected.length} kartu (${burnedToOne} turun ke 1, ${burnedToTens} Legend/Mitik turun ke 50${resisted > 0 ? `, ${resisted} bertahan karena Api/Shield >100` : ''})!`;
      } else {
        effectSubtitle = 'Sunclair aktif, namun tidak ada lawan di medan perang.';
      }
    } else if (cardDef.effect === 'shuten_mass_execute') {
      // Shuten-dōji: executes up to 4 units in targeted/best enemy row, then marks ALL remaining units in that row with Bounty!
      const execLimit = val > 0 ? val : 4;
      const preferredSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : undefined;
      let oppSeat: string | undefined = preferredSeat;
      let targetRowKey: BoardRowKey | undefined =
        preferredSeat && payload.targetUnitRow ? payload.targetUnitRow : undefined;

      if (!oppSeat || !targetRowKey || !state.board[oppSeat]) {
        let bestCount = -1;
        let bestSum = -1;
        for (const sId of opponents) {
          if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const units = state.board[sId][rk].filter(
              (c) => !c.faceDown && !isCosmicIndestructible(c)
            );
            const sum = units.reduce((acc, c) => acc + c.power + c.permanentBonus, 0);
            if (units.length > bestCount || (units.length === bestCount && sum > bestSum)) {
              bestCount = units.length;
              bestSum = sum;
              oppSeat = sId;
              targetRowKey = rk;
            }
          }
        }
      }

      if (oppSeat && targetRowKey && state.board[oppSeat]) {
        const oppRow = state.board[oppSeat][targetRowKey];
        // Pick up to execLimit strongest face-up non-immortal units to execute
        const candidates = oppRow
          .map((c, idx) => ({ c, idx, score: c.power + c.permanentBonus }))
          .filter(({ c }) => !c.faceDown && !isCosmicIndestructible(c))
          .sort((a, b) => b.score - a.score)
          .slice(0, execLimit);
        const execUids = new Set(candidates.map((x) => x.c.uid));

        const surviving: BoardCard[] = [];
        const executed: Array<{ card: BoardCard; index: number }> = [];
        let shielded = 0;

        oppRow.forEach((c, idx) => {
          if (execUids.has(c.uid)) {
            if (c.shield) {
              c.shield = false;
              c.bonusHistory.push({ label: `Perisai Pecah (${cardDef.name})`, delta: 0 });
              shielded += 1;
              surviving.push(c);
            } else {
              executed.push({ card: c, index: idx });
            }
          } else {
            surviving.push(c);
          }
        });

        // Mark ALL remaining face-up units in that row with Bounty!
        let bountied = 0;
        for (const rem of surviving) {
          if (!rem.faceDown && !isCosmicIndestructible(rem)) {
            rem.bounty = true;
            rem.bonusHistory.push({ label: `Bounty (${cardDef.name})`, delta: 0 });
            bountied += 1;
          }
        }

        const survivingSet = new Set(surviving.map((s) => s.uid));
        state.board[oppSeat][targetRowKey] = surviving;
        for (const entry of executed) {
          recordDiscard(state.players[oppSeat], entry.card);
          const mappedIdx = oppRow
            .slice(0, entry.index)
            .filter((c) => survivingSet.has(c.uid)).length;
          triggerDeathwish(state, oppSeat, targetRowKey, entry.card, mappedIdx, true);
          claimBountyIfMarked(state, seatId, oppSeat, entry.card);
        }
        if (executed.length > 0) applyBloodEclipseTide(state, seatId);
        const rowLabel = targetRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
        effectSubtitle = `PEMBANTAIAN SHUTEN! Mengeksekusi ${executed.length} unit di ${rowLabel} lawan${shielded > 0 ? ` (${shielded} pecah Shield)` : ''}${bountied > 0 ? ` & memasang Bounty ke ${bountied} unit tersisa` : ''}!`;
      } else {
        effectSubtitle = 'Tidak ada baris lawan untuk dieksekusi oleh Shuten-dōji.';
      }
    } else if (cardDef.effect.startsWith('weather_')) {
      const oppSeat =
        payload.targetUnitSeatId &&
        payload.targetUnitSeatId !== seatId &&
        state.board[payload.targetUnitSeatId]
          ? payload.targetUnitSeatId
          : defaultOpponent;
      const weatherRow = payload.targetUnitRow ?? targetRow;
      if (cardDef.effect === 'weather_frost' && oppSeat) {
        state.board[oppSeat].weather[weatherRow] = { type: 'frost', turnsLeft: null };
        effectSubtitle = `Memanggil Frost (-${cosmic ? 55 : 2}) ke Baris ${weatherRow === 'front' ? 'Depan' : 'Belakang'} lawan!`;
      } else if (cardDef.effect === 'weather_corrosion' && oppSeat) {
        state.board[oppSeat].weather[weatherRow] = { type: 'corrosion', turnsLeft: null };
        effectSubtitle = `Memanggil Korosi (-${cosmic ? 45 : 1}/giliran) ke Baris ${weatherRow === 'front' ? 'Depan' : 'Belakang'} lawan!`;
      } else if (cardDef.effect === 'weather_storm' && oppSeat) {
        state.board[oppSeat].weather[weatherRow] = { type: 'storm', turnsLeft: 2 };
        effectSubtitle = `Memanggil Badai (-${cosmic ? 65 : 2}, 2 giliran) ke Baris ${weatherRow === 'front' ? 'Depan' : 'Belakang'} lawan!`;
      } else if (cardDef.effect === 'weather_eclipse') {
        const eSeat = oppSeat ?? seatId;
        state.board[eSeat].weather[weatherRow] = { type: 'eclipse', turnsLeft: null };
        effectSubtitle = `Memanggil Gerhana di Baris ${weatherRow === 'front' ? 'Depan' : 'Belakang'}!`;
      } else if (cardDef.effect === 'weather_rally') {
        state.board[seatId].weather[targetRow] = { type: 'rally', turnsLeft: null };
        effectSubtitle = `Memanggil Rally (+${cosmic ? 55 : 2}) ke baris sendiri!`;
      } else if (cardDef.effect === 'weather_bloodmoon') {
        state.board[seatId].weather[targetRow] = { type: 'bloodmoon', turnsLeft: null };
        effectSubtitle = `Memanggil Bulan Darah (+${cosmic ? 85 : 3}, Overload > ${cosmic ? 350 : 14}) ke baris sendiri!`;
      } else if (cardDef.effect === 'weather_clear') {
        for (const s of state.turnOrder) {
          state.board[s].weather.front = null;
          state.board[s].weather.back = null;
        }
        effectSubtitle = 'Membersihkan seluruh efek cuaca aktif di papan!';
      }
    }

      if (effectSubtitle) {
        effectSubtitles.push(effectSubtitle);
      }
    }
    effectSubtitle = effectSubtitles.join(' • ');

    if (cosmic) {
      const preferredSurgeOpp =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : defaultOpponent;
      const chaosSummary = triggerElementalChaosSurge(
        state,
        seatId,
        boardCard,
        cardDef,
        targetRow,
        ownRow,
        preferredSurgeOpp
      );
      if (chaosSummary) {
        effectSubtitle = `${effectSubtitle} • ${chaosSummary}`;
      }
    }

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'play_card',
      title: `${player.name} memainkan ${cardDef.name}`,
      subtitle: effectSubtitle,
      cardId: cardDef.id,
      highlightCardUid: boardCard.uid,
      targetRow: { seatId, row: targetRow },
    });

    if (isThereIsNoGodCard(cardDef)) {
      activateEternalLoop(state, seatId);
    } else if (state.eternalLoop?.active) {
      scanBoardForApexSeals(state, seatId, true);
    }
  }

  if (state.eternalLoop?.active && player.hand.length === 0) {
    refillHandInEternalLoop(state, seatId, 4);
  }

  if (prePlayBoardSnap) {
    state.chronoTimeline ??= [];
    state.chronoTimeline.push({
      turn: state.actionLog.length,
      round: state.round,
      board: prePlayBoardSnap,
    });
    if (state.chronoTimeline.length > 5) {
      state.chronoTimeline.splice(0, state.chronoTimeline.length - 5);
    }
  }

  player.actionsRemainingThisTurn -= 1;
  if (player.actionsRemainingThisTurn > 0 && player.hand.length > 0) {
    return { ok: true };
  }

  triggerTurnEndEngines(state, seatId);
  if (state.config.mode === 'conquest') {
    tickGoblinAfterFullCycle(state, Math.random, (evt) => pushEvent(state, evt));
  }
  player.overclockActiveThisTurn = false;
  player.actionsRemainingThisTurn = 1;
  advanceTurn(state);
  return { ok: true };
}

export function useLeaderSkill(
  state: ServerGameState,
  seatId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'playing' || state.activeSeatId !== seatId) {
    return { ok: false, error: 'Skill hanya bisa dipakai saat giliran Anda.' };
  }
  const player = state.players[seatId];
  if (!player || player.passed) {
    return { ok: false, error: 'Pemain sudah Pass.' };
  }

  const faction = state.factionsSnapshot[player.factionId];
  if (!faction) {
    return { ok: false, error: 'Faksi pemain tidak ditemukan.' };
  }
  const leader = faction.leader;

  if (leader.scope === 'match' && player.leaderUsedInMatch) {
    return { ok: false, error: `Skill ${leader.skillName} sudah dipakai duel ini.` };
  }
  if (leader.scope === 'round' && player.leaderUsedThisRound) {
    return {
      ok: false,
      error: `Skill ${leader.skillName} sudah dipakai ronde ini.`,
    };
  }

  const val = Math.max(1, leader.effectValue || 1);
  const markLeaderUsed = () => {
    if (leader.scope === 'match') player.leaderUsedInMatch = true;
    else player.leaderUsedThisRound = true;
  };
  const activeOppIds = getOpponentSeatIds(state, seatId);

  if (leader.effect === 'buff_front_all' || leader.effect === 'buff_back_all') {
    const row: BoardRowKey =
      leader.effect === 'buff_front_all' ? 'front' : 'back';
    let count = 0;
    for (const unit of state.board[seatId][row]) {
      if (!unit.faceDown) {
        unit.permanentBonus += val;
        unit.bonusHistory.push({ label: leader.skillName, delta: val });
        count += 1;
      }
    }
    markLeaderUsed();

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle:
        count > 0
          ? `+${val} permanen ke ${count} unit di Baris ${row === 'front' ? 'Depan' : 'Belakang'}.`
          : `Baris ${row === 'front' ? 'Depan' : 'Belakang'} kosong (skill terpakai).`,
      targetRow: { seatId, row },
    });
    return { ok: true };
  }

  if (leader.effect === 'lightning_aoe_storm') {
    let bestOpp = activeOppIds[0];
    let bestRow: BoardRowKey = 'front';
    let bestCount = -1;
    for (const oId of activeOppIds) {
      for (const r of ['front', 'back'] as BoardRowKey[]) {
        const cnt = state.board[oId][r].filter((c) => !c.faceDown).length;
        if (cnt > bestCount) {
          bestCount = cnt;
          bestOpp = oId;
          bestRow = r;
        }
      }
    }
    let hitCount = 0;
    if (bestOpp) {
      state.board[bestOpp].weather[bestRow] = { type: 'storm', turnsLeft: 2 };
      const targets = state.board[bestOpp][bestRow]
        .map((c, idx) => ({ card: c, idx }))
        .filter((x) => !x.card.faceDown);
      for (const t of targets) {
        const dmg = applyDamageToUnit(t.card, val, leader.skillName);
        checkPostDamageTriggers(
          state,
          seatId,
          bestOpp,
          bestRow,
          t.card,
          t.idx,
          dmg.powerLost
        );
        hitCount += 1;
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle:
        bestOpp
          ? `Petir -${val} menyambar ${hitCount} unit di baris ${bestRow === 'front' ? 'Depan' : 'Belakang'} lawan & memanggil Badai (2t)!`
          : 'Tidak ada target lawan; Badai kosmik mereda.',
      targetRow: bestOpp ? { seatId: bestOpp, row: bestRow } : undefined,
    });
    return { ok: true };
  }

  if (leader.effect === 'bloodmoon_berserk') {
    state.board[seatId].weather.front = { type: 'bloodmoon', turnsLeft: null };
    let stabilized = 0;
    for (const unit of state.board[seatId].front) {
      if (!unit.faceDown) {
        unit.overloadImmune = true;
        stabilized += 1;
      }
    }
    const strongest = findStrongestFaceUpUnit(state, seatId);
    if (strongest) {
      strongest.card.permanentBonus += val;
      strongest.card.bonusHistory.push({ label: leader.skillName, delta: val });
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `Bulan Darah di Baris Depan (${stabilized} unit Kebal Overload)${strongest ? ` & +${val} permanen ke terkuat!` : '.'}`,
      highlightCardUid: strongest?.card.uid,
      targetRow: { seatId, row: 'front' },
    });
    return { ok: true };
  }

  if (leader.effect === 'revive_graveyard_buff') {
    let bestSrcSeat: string | null = null;
    let bestIdx = -1;
    let bestDef: CardDefinition | null = null;
    let bestFactionId = player.factionId;

    const searchSeats = [seatId, ...activeOppIds];
    for (const sId of searchSeats) {
      const srcPlayer = state.players[sId];
      if (!srcPlayer?.discardPile?.length) continue;
      for (let i = 0; i < srcPlayer.discardPile.length; i += 1) {
        const inst = srcPlayer.discardPile[i];
        const res = findCardInFactions(
          state.factionsSnapshot,
          inst.cardId,
          srcPlayer.factionId
        );
        if (
          res &&
          res.card.type === 'unit' &&
          !isRitualOnlyCard(res.card) &&
          !isThereIsNoGodCard(res.card) &&
          !res.card.oncePerMatch &&
          (!bestDef || res.card.power > bestDef.power)
        ) {
          bestSrcSeat = sId;
          bestIdx = i;
          bestDef = res.card;
          bestFactionId = res.faction.id;
        }
      }
      if (sId === seatId && bestIdx !== -1) break;
    }

    let subtitle = '';
    let highlightUid: string | undefined;
    let chosenRow: BoardRowKey =
      bestDef?.row === 'back' ? 'back' : 'front';
    const leaderRowLimit = getEffectiveRowLimit(state);
    if (
      bestSrcSeat &&
      bestIdx !== -1 &&
      bestDef &&
      state.board[seatId][chosenRow].length >= leaderRowLimit
    ) {
      const altRow: BoardRowKey = chosenRow === 'front' ? 'back' : 'front';
      if (state.board[seatId][altRow].length < leaderRowLimit) {
        chosenRow = altRow;
      }
    }

    if (
      bestSrcSeat &&
      bestIdx !== -1 &&
      bestDef &&
      state.board[seatId][chosenRow].length < leaderRowLimit
    ) {
      const srcPlayer = state.players[bestSrcSeat];
      const [picked] = srcPlayer.discardPile.splice(bestIdx, 1);
      srcPlayer.discardCount = srcPlayer.discardPile.length;
      const revived = createBoardCard(
        {
          uid: `${picked.uid}_ldr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          cardId: picked.cardId,
        },
        bestDef,
        bestFactionId,
        seatId,
        false,
        null
      );
      revived.shield = true;
      revived.permanentBonus += val;
      revived.bonusHistory.push({ label: leader.skillName, delta: val });
      state.board[seatId][chosenRow].push(revived);
      absorbRowScarIfPresent(state, revived, seatId, chosenRow);
      highlightUid = revived.uid;
      subtitle = `Membangkitkan ${bestDef.name} (${bestDef.power} + ${val}) ber-Shield dari kuburan!`;
    } else {
      const strongest = findStrongestFaceUpUnit(state, seatId);
      if (strongest) {
        strongest.card.shield = true;
        strongest.card.permanentBonus += val;
        strongest.card.tempPower = (strongest.card.tempPower ?? 0) + val;
        strongest.card.bonusHistory.push({ label: leader.skillName, delta: val });
        highlightUid = strongest.card.uid;
        subtitle = `Kuburan kosong/penuh — unit terkuat mendapat Shield, +${val} permanen & +${val} TP.`;
      } else {
        subtitle = 'Tidak ada unit di kuburan maupun di papan.';
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle,
      highlightCardUid: highlightUid,
    });
    return { ok: true };
  }

  if (leader.effect === 'eclipse_drain_all') {
    const enemy = resolveEnemyTargetWithTaunt(
      state,
      seatId,
      findStrongestOpponentUnit(state, seatId)
    );
    const eclipseSeat = enemy?.seatId ?? activeOppIds[0];
    const eclipseRow: BoardRowKey = enemy?.row ?? 'front';
    if (eclipseSeat) {
      state.board[eclipseSeat].weather[eclipseRow] = {
        type: 'eclipse',
        turnsLeft: null,
      };
    }
    let enemyMsg = '';
    if (enemy) {
      const dmg = applyDamageToUnit(enemy.card, val, leader.skillName);
      checkPostDamageTriggers(
        state,
        seatId,
        enemy.seatId,
        enemy.row,
        enemy.card,
        enemy.index,
        dmg.powerLost
      );
      enemyMsg = `Serap -${val} dari lawan`;
    }
    const ally = findStrongestFaceUpUnit(state, seatId);
    let allyMsg = '';
    if (ally) {
      const sideBuff = Math.max(1, Math.round(val / 2));
      for (const u of state.board[seatId][ally.row]) {
        if (u.faceDown) continue;
        const delta = u.uid === ally.card.uid ? val : sideBuff;
        u.permanentBonus += delta;
        u.bonusHistory.push({ label: leader.skillName, delta });
      }
      allyMsg = `+${val} terkuat & +${sideBuff} sebaris`;
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `Gerhana aktif! ${[enemyMsg, allyMsg].filter(Boolean).join(' • ') || 'Energi gerhana tersebar.'}`,
      highlightCardUid: ally?.card.uid ?? enemy?.card.uid,
    });
    return { ok: true };
  }

  if (leader.effect === 'shield_tp_bastion') {
    let shielded = 0;
    let cleared = 0;
    for (const r of ['front', 'back'] as BoardRowKey[]) {
      const w = state.board[seatId].weather[r];
      if (w && (w.type === 'frost' || w.type === 'corrosion' || w.type === 'storm')) {
        state.board[seatId].weather[r] = null;
        cleared += 1;
      }
      for (const u of state.board[seatId][r]) {
        if (!u.faceDown) {
          u.shield = true;
          u.tempPower = (u.tempPower ?? 0) + val;
          u.armor = (u.armor ?? 0) + val;
          u.bonusHistory.push({
            label: `${leader.skillName} (Shield/+${val} TP & Armor)`,
            delta: 0,
          });
          shielded += 1;
        }
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `${shielded} unit mendapat Shield 1x, +${val} TP & +${val} Armor${cleared > 0 ? ` (${cleared} cuaca negatif bersih)` : ''}.`,
    });
    return { ok: true };
  }

  if (leader.effect === 'imperial_decree_draw') {
    let drawn = 0;
    for (let i = 0; i < 2; i += 1) {
      if (player.deck.length > 0) {
        player.hand.push(player.deck.shift()!);
        drawn += 1;
      }
    }
    const strongest = findStrongestFaceUpUnit(state, seatId);
    if (strongest) {
      strongest.card.permanentBonus += val;
      strongest.card.bonusHistory.push({ label: leader.skillName, delta: val });
    }
    let refreshedOrders = 0;
    for (const r of ['front', 'back'] as BoardRowKey[]) {
      for (const u of state.board[seatId][r]) {
        if (u.faceDown || u.locked) continue;
        const resolved = findCardInFactions(
          state.factionsSnapshot,
          u.cardId,
          u.factionId
        );
        if (resolved?.card.orderEffect && resolved.card.orderEffect !== 'none') {
          if (
            resolved.card.orderEffect === 'clone_self' &&
            (u.isClone || u.cloneOrderUsed)
          ) {
            u.orderReady = false;
            u.orderUsed = true;
            continue;
          }
          u.orderReady = true;
          u.orderUsed = false;
          refreshedOrders += 1;
        }
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `Tarik +${drawn} kartu${strongest ? `, +${val} ke terkuat` : ''}${refreshedOrders > 0 ? `, & segarkan ${refreshedOrders} Order` : ''}.`,
      highlightCardUid: strongest?.card.uid,
    });
    return { ok: true };
  }

  if (leader.effect === 'void_scorch_oblivion') {
    const enemy = findStrongestOpponentUnit(state, seatId, undefined, false, true);
    const eclipseSeat = enemy?.seatId ?? activeOppIds[0];
    const eclipseRow: BoardRowKey = enemy?.row ?? 'front';
    if (eclipseSeat) {
      state.board[eclipseSeat].weather[eclipseRow] = {
        type: 'eclipse',
        turnsLeft: null,
      };
    }
    let subtitle = 'Gerhana menyelimuti lawan (tidak ada unit terkuat).';
    let highlightUid: string | undefined;
    if (enemy) {
      const oppSeat = enemy.seatId;
      const enemyResolved = findCardInFactions(
        state.factionsSnapshot,
        enemy.card.cardId,
        enemy.card.factionId
      );
      if (isCosmicIndestructible(enemy.card)) {
        subtitle = `Gerhana menyelimuti lawan, namun ${enemyResolved?.card.name ?? 'Entitas Kosmik'} kebal mutlak!`;
      } else if (val <= 1 || enemy.effectiveScore >= val) {
        state.board[oppSeat][enemy.row].splice(enemy.index, 1);
        recordDiscard(state.players[oppSeat], enemy.card);
        subtitle = `Oblivion! ${enemyResolved?.card.name ?? 'Unit lawan'} (${enemy.effectiveScore} poin) lenyap dari realitas!`;
        triggerDeathwish(
          state,
          oppSeat,
          enemy.row,
          enemy.card,
          enemy.index,
          true
        );
        claimBountyIfMarked(state, seatId, oppSeat, enemy.card);
      } else {
        const dmg = applyDamageToUnit(enemy.card, val, leader.skillName);
        highlightUid = enemy.card.uid;
        subtitle = `Gerhana + hantaman -${val} ke ${enemyResolved?.card.name ?? 'unit lawan'} (${dmg.summary}).`;
        checkPostDamageTriggers(
          state,
          seatId,
          oppSeat,
          enemy.row,
          enemy.card,
          enemy.index,
          dmg.powerLost
        );
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle,
      highlightCardUid: highlightUid,
    });
    return { ok: true };
  }

  if (leader.effect === 'abomination_clone_plague') {
    let targetOpp = activeOppIds[0];
    let maxFront = -1;
    for (const oId of activeOppIds) {
      const cnt = state.board[oId].front.filter((c) => !c.faceDown).length;
      if (cnt > maxFront) {
        maxFront = cnt;
        targetOpp = oId;
      }
    }
    if (targetOpp) {
      state.board[targetOpp].weather.front = {
        type: 'corrosion',
        turnsLeft: null,
      };
    }

    const ally = findStrongestFaceUpUnit(state, seatId);
    let subtitle = '';
    let highlightUid: string | undefined;
    const cloneLimit = getEffectiveRowLimit(state);
    if (
      ally &&
      !isThereIsNoGodCard(ally.card.cardId) &&
      ally.card.cardId !== THE_NULL_CARD_ID &&
      state.board[seatId][ally.row].length < cloneLimit
    ) {
      const resolved = findCardInFactions(
        state.factionsSnapshot,
        ally.card.cardId,
        ally.card.factionId
      );
      if (
        resolved &&
        !isRitualOnlyCard(resolved.card) &&
        !isThereIsNoGodCard(resolved.card) &&
        !resolved.card.oncePerMatch
      ) {
        const clone = createBoardCard(
          {
            uid: `ldr_clone_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
            cardId: resolved.card.id,
          },
          resolved.card,
          resolved.faction.id,
          seatId,
          false,
          null
        );
        clone.tempPower = (clone.tempPower ?? 0) + val;
        clone.bonusHistory.push({
          label: `${leader.skillName} (+${val} TP)`,
          delta: 0,
        });
        state.board[seatId][ally.row].push(clone);
        absorbRowScarIfPresent(state, clone, seatId, ally.row);
        highlightUid = clone.uid;
        subtitle = `Korosi di Depan lawan & menggandakan ${resolved.card.name} (+${val} TP)!`;
      }
    }
    if (!subtitle) {
      let dmgCount = 0;
      if (targetOpp) {
        const frontTargets = state.board[targetOpp].front
          .map((c, idx) => ({ card: c, idx }))
          .filter((x) => !x.card.faceDown);
        for (const t of frontTargets) {
          const dmg = applyDamageToUnit(t.card, val, leader.skillName);
          checkPostDamageTriggers(
            state,
            seatId,
            targetOpp,
            'front',
            t.card,
            t.idx,
            dmg.powerLost
          );
          dmgCount += 1;
        }
      }
      subtitle = `Korosi aktif & wabah -${val} menghantam ${dmgCount} unit Baris Depan lawan.`;
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle,
      highlightCardUid: highlightUid,
    });
    return { ok: true };
  }

  if (leader.effect === 'astra_lock_bounty') {
    const enemy = resolveEnemyTargetWithTaunt(
      state,
      seatId,
      findStrongestOpponentUnit(state, seatId, undefined, false, true)
    );
    let purified = 0;
    for (const r of ['front', 'back'] as BoardRowKey[]) {
      for (const u of state.board[seatId][r]) {
        if (u.faceDown) continue;
        let touched = false;
        if (u.locked) {
          u.locked = false;
          touched = true;
        }
        if (u.bounty) {
          u.bounty = false;
          touched = true;
        }
        if (u.permanentBonus < 0) {
          u.permanentBonus = 0;
          touched = true;
        }
        if (touched) purified += 1;
      }
    }

    let enemyMsg = 'Tidak ada target lawan';
    if (enemy) {
      const enemyResolved = findCardInFactions(
        state.factionsSnapshot,
        enemy.card.cardId,
        enemy.card.factionId
      );
      if (isCosmicIndestructible(enemy.card)) {
        enemyMsg = `${enemyResolved?.card.name ?? 'Entitas Kosmik'} kebal mutlak`;
      } else {
        const debuffCost = isCosmicMatch(state) ? 50 : 2;
        const tpRes = tryConsumeTpForDebuff(
          enemy.card,
          debuffCost,
          leader.skillName
        );
        if (!tpRes.blocked) {
          enemy.card.locked = true;
          enemy.card.shield = false;
          enemy.card.resilient = false;
          enemy.card.taunt = false;
          enemy.card.bounty = true;
        }
        const dmg = applyDamageToUnit(enemy.card, val, leader.skillName);
        enemyMsg = `${enemyResolved?.card.name ?? 'unit lawan'} ${tpRes.blocked ? 'terkikis TP' : 'Terkunci & Buruan'} + ${dmg.summary}`;
        checkPostDamageTriggers(
          state,
          seatId,
          enemy.seatId,
          enemy.row,
          enemy.card,
          enemy.index,
          dmg.powerLost
        );
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `${enemyMsg}${purified > 0 ? ` • ${purified} unit sendiri terpurifikasi` : ''}.`,
      highlightCardUid: enemy?.card.uid,
    });
    return { ok: true };
  }

  if (leader.effect === 'nusantara_garuda_rally') {
    const tpGain = Math.max(1, Math.round(val / 2));
    let count = 0;
    for (const r of ['front', 'back'] as BoardRowKey[]) {
      state.board[seatId].weather[r] = { type: 'rally', turnsLeft: null };
      for (const u of state.board[seatId][r]) {
        if (!u.faceDown) {
          u.permanentBonus += val;
          u.tempPower = (u.tempPower ?? 0) + tpGain;
          u.bonusHistory.push({ label: leader.skillName, delta: val });
          count += 1;
        }
      }
    }
    markLeaderUsed();
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'leader_skill',
      title: `${leader.name} — ${leader.skillName}`,
      subtitle: `Rally aktif di 2 baris! ${count} unit mendapat +${val} permanen & +${tpGain} TP.`,
    });
    return { ok: true };
  }

  const enemy = resolveEnemyTargetWithTaunt(
    state,
    seatId,
    findStrongestOpponentUnit(state, seatId)
  );
  let msg = '';
  if (enemy) {
    const dmg = applyDamageToUnit(enemy.card, val, leader.skillName);
    const enemyResolved = findCardInFactions(
      state.factionsSnapshot,
      enemy.card.cardId,
      enemy.card.factionId
    );
    msg = `${enemyResolved?.card.name ?? 'unit lawan'} terkena ${dmg.summary}`;
    checkPostDamageTriggers(
      state,
      seatId,
      enemy.seatId,
      enemy.row,
      enemy.card,
      enemy.index,
      dmg.powerLost
    );
  } else {
    msg = 'Tidak ada target lawan';
  }

  let clearedCount = 0;
  for (const r of ['front', 'back'] as BoardRowKey[]) {
    const w = state.board[seatId].weather[r];
    if (w && (w.type === 'frost' || w.type === 'corrosion' || w.type === 'storm')) {
      state.board[seatId].weather[r] = null;
      clearedCount += 1;
    }
  }
  if (clearedCount > 0) {
    msg += ` & hapus cuaca negatif (${clearedCount} baris)`;
  }

  markLeaderUsed();

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'leader_skill',
    title: `${leader.name} — ${leader.skillName}`,
    subtitle: msg,
    highlightCardUid: enemy?.card.uid,
  });
  return { ok: true };
}

export function activateOverclock(
  state: ServerGameState,
  seatId: string
): { ok: boolean; error?: string } {
  if (!state.config.mechanics.overclock) {
    return { ok: false, error: 'Chrono Overclock tidak aktif.' };
  }
  if (state.phase !== 'playing' || state.activeSeatId !== seatId) {
    return { ok: false, error: 'Hanya bisa diaktifkan saat giliran Anda.' };
  }
  const player = state.players[seatId];
  if (!player || player.passed) {
    return { ok: false, error: 'Anda sudah Pass.' };
  }
  if (player.overclockUsedInMatch || player.overclockActiveThisTurn) {
    return { ok: false, error: 'Overclock hanya 1x per duel.' };
  }
  if (player.hand.length < 2) {
    return {
      ok: false,
      error: 'Butuh minimal 2 kartu di tangan untuk Overclock.',
    };
  }

  player.overclockUsedInMatch = true;
  player.overclockActiveThisTurn = true;
  player.actionsRemainingThisTurn = 2;
  player.chronoDebt += 1;

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'overclock',
    title: `${player.name} mengaktifkan Chrono Overclock`,
    subtitle: 'Bisa memainkan 2 kartu berturut-turut! (Hutang ronde -1 kartu).',
  });
  return { ok: true };
}

export function activateUnitOrder(
  state: ServerGameState,
  seatId: string,
  payload: ActivateOrderPayload
): { ok: boolean; error?: string } {
  if (state.phase !== 'playing' || state.activeSeatId !== seatId) {
    return { ok: false, error: 'Order hanya bisa diaktifkan saat giliran Anda.' };
  }
  const player = state.players[seatId];
  if (!player || player.passed) {
    return { ok: false, error: 'Anda sudah Pass.' };
  }

  const found = findFaceUpUnitByUid(state, seatId, payload.cardUid, true);
  if (!found) {
    return { ok: false, error: 'Unit di papan tidak ditemukan.' };
  }
  const unit = found.card;
  if (unit.locked) {
    return { ok: false, error: 'Unit terkunci dan tidak dapat mengaktifkan Order.' };
  }
  if (!unit.orderReady || unit.orderUsed) {
    return { ok: false, error: 'Order unit ini belum siap atau sudah digunakan.' };
  }

  const resolved = findCardInFactions(
    state.factionsSnapshot,
    unit.cardId,
    unit.factionId
  );
  const orderEffect = resolved?.card.orderEffect;
  if (!resolved || !orderEffect || orderEffect === 'none') {
    return { ok: false, error: 'Unit ini tidak memiliki kemampuan Order.' };
  }
  if (orderEffect === 'clone_self') {
    if (unit.cloneOrderUsed) {
      return {
        ok: false,
        error: 'Order Clone Self unit ini sudah digunakan dalam permainan ini.',
      };
    }
    if (
      unit.isClone ||
      isThereIsNoGodCard(resolved.card) ||
      isRitualOnlyCard(resolved.card) ||
      resolved.card.oncePerMatch
    ) {
      return {
        ok: false,
        error: 'Klon atau entitas unik (1x per permainan) tidak dapat menggandakan diri!',
      };
    }
  }

  if (unit.repeatOrder) {
    // Repeat Order: can be used once per turn continuously (refreshed on turn end!)
    unit.orderUsed = false;
    unit.orderReady = false;
  } else {
    unit.orderUsed = true;
    unit.orderReady = false;
  }
  const rawOrderVal = resolved.card.orderValue ?? 0;
  const val = Math.max(1, rawOrderVal || 2);
  let subtitle = '';
  let highlightUid = unit.uid;

  if (orderEffect === 'damage_enemy') {
    if (
      payload.targetGoblin &&
      state.conquest?.goblinRaid?.active &&
      !state.conquest.goblinRaid.defeated
    ) {
      const resGob = damageGoblinBoss(
        state,
        seatId,
        val,
        resolved.card.name,
        Math.random,
        (evt) => pushEvent(state, evt)
      );
      subtitle = resGob.rewardText;
    } else {
      const preferredSeat =
        payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
          ? payload.targetUnitSeatId
          : undefined;
      const chosen = payload.targetCardUid
        ? findEnemyUnitByUidAcrossOpponents(
            state,
            seatId,
            payload.targetCardUid,
            preferredSeat,
            false
          )
        : null;
      const targetEnemy = resolveEnemyTargetWithTaunt(
        state,
        seatId,
        chosen ??
          findStrongestOpponentUnit(
            state,
            seatId,
            preferredSeat,
            Boolean(payload.targetCardUid),
            true
          ),
        preferredSeat
      );
      if (targetEnemy) {
        const enemyResolved = findCardInFactions(
          state.factionsSnapshot,
          targetEnemy.card.cardId,
          targetEnemy.card.factionId
        );
        if (isCosmicIndestructible(targetEnemy.card)) {
          subtitle = `Kebal Mutlak! ${enemyResolved?.card.name ?? 'Entitas Kosmik'} tidak mempan Order.`;
        } else {
          const dmg = applyDamageToUnit(targetEnemy.card, val, `Order: ${resolved.card.name}`);
          highlightUid = targetEnemy.card.uid;
          subtitle = `Order menyerang ${enemyResolved?.card.name ?? 'unit lawan'} (${dmg.summary}).`;
          checkPostDamageTriggers(
            state,
            seatId,
            targetEnemy.seatId,
            targetEnemy.row,
            targetEnemy.card,
            targetEnemy.index,
            dmg.powerLost
          );
        }
      } else {
        subtitle = 'Order aktif tanpa target lawan.';
      }
    }
  } else if (orderEffect === 'buff_ally') {
    const targetAlly =
      findStrongestFaceUpUnit(state, seatId, found.row, unit.uid) ??
      findStrongestFaceUpUnit(state, seatId, undefined, unit.uid);
    if (targetAlly) {
      targetAlly.card.permanentBonus += val;
      targetAlly.card.bonusHistory.push({ label: `Order: ${resolved.card.name}`, delta: val });
      const allyResolved = findCardInFactions(
        state.factionsSnapshot,
        targetAlly.card.cardId,
        targetAlly.card.factionId
      );
      highlightUid = targetAlly.card.uid;
      subtitle = `Order memperkuat ${allyResolved?.card.name ?? 'sekutu'} (+${val} permanen).`;
    } else {
      unit.permanentBonus += val;
      unit.bonusHistory.push({ label: `Order: ${resolved.card.name}`, delta: val });
      subtitle = `Order memperkuat diri sendiri (+${val} permanen).`;
    }
  } else if (orderEffect === 'armor_self') {
    unit.armor = (unit.armor ?? 0) + val;
    unit.shield = true;
    unit.bonusHistory.push({ label: `Order: +${val} Armor & Shield`, delta: 0 });
    subtitle = `Order mengaktifkan Shield 1x & +${val} Armor pada ${resolved.card.name}.`;
  } else if (orderEffect === 'grant_tp_ally') {
    const targetAlly =
      findStrongestFaceUpUnit(state, seatId, found.row, unit.uid) ??
      findStrongestFaceUpUnit(state, seatId, undefined, unit.uid);
    if (targetAlly) {
      targetAlly.card.tempPower = (targetAlly.card.tempPower ?? 0) + val;
      targetAlly.card.bonusHistory.push({ label: `Order: +${val} TP`, delta: 0 });
      const allyResolved = findCardInFactions(
        state.factionsSnapshot,
        targetAlly.card.cardId,
        targetAlly.card.factionId
      );
      highlightUid = targetAlly.card.uid;
      subtitle = `Order memberi +${val} TP ke ${allyResolved?.card.name ?? 'sekutu'}.`;
    } else {
      unit.tempPower = (unit.tempPower ?? 0) + val;
      unit.taunt = true;
      unit.bonusHistory.push({ label: `Order: +${val} TP & Taunt`, delta: 0 });
      subtitle = `Order memberi +${val} TP & Taunt pada ${resolved.card.name}.`;
    }
  } else if (orderEffect === 'clone_self') {
    unit.cloneOrderUsed = true;
    const rowArr = state.board[seatId][found.row];
    const alreadyHasClone = rowArr.some((c) => c.isClone);
    if (!alreadyHasClone && rowArr.length < getEffectiveRowLimit(state)) {
      const cloneRatio = 0.75;
      const clonePower =
        rawOrderVal > 0
          ? Math.min(rawOrderVal, Math.max(1, Math.round(resolved.card.power * cloneRatio)))
          : Math.max(1, Math.round(resolved.card.power * cloneRatio));
      const cloneCard = createBoardCard(
        {
          uid: `${unit.uid}_oclone_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          cardId: resolved.card.id,
        },
        { ...resolved.card, power: clonePower },
        unit.factionId,
        seatId,
        false,
        null
      );
      cloneCard.isClone = true;
      cloneCard.orderReady = false;
      cloneCard.orderUsed = true;
      cloneCard.bonusHistory.push({ label: `Order: Klon 75%`, delta: 0 });
      rowArr.push(cloneCard);
      absorbRowScarIfPresent(state, cloneCard, seatId, found.row);
      highlightUid = cloneCard.uid;
      subtitle = `Order menggandakan diri (${clonePower} poin, 75%)!`;
    } else {
      subtitle = `${resolved.card.name} tidak membuat klon karena baris sudah memiliki klon atau penuh.`;
    }
  } else if (orderEffect === 'last_stand_scorch') {
    const ownRowArr = state.board[seatId][found.row];
    const ownBd = computeRowBreakdown(
      ownRowArr,
      found.row,
      state.board[seatId].weather[found.row],
      state.arena,
      state.config.mechanics
    );
    const curScore = ownBd.units[unit.uid]?.total ?? Math.max(1, unit.power + unit.permanentBonus);
    const maxBase = Math.max(1, resolved.card.power);
    const absorbed = Math.max(0, unit.absorbedHitsValue ?? 0);
    const isCriticalOne = curScore <= 1;
    const missingRatio = Math.max(0, Math.min(1, (maxBase - curScore) / maxBase));
    const scorchThreshold = isCriticalOne
      ? maxBase * 4 + absorbed
      : Math.round(missingRatio * maxBase * 4) + absorbed + val;

    const opponents = getOpponentSeatIds(state, seatId);
    const preferredSeat =
      payload.targetUnitSeatId &&
      payload.targetUnitSeatId !== seatId &&
      state.board[payload.targetUnitSeatId]
        ? payload.targetUnitSeatId
        : undefined;
    let oppSeat: string | undefined = preferredSeat;
    let bestRowKey: BoardRowKey = 'front';
    let bestEligibleCount = -1;
    let bestEligibleSum = -1;

    const candidateSeats = preferredSeat ? [preferredSeat] : opponents;
    for (const sId of candidateSeats) {
      if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        const rCards = state.board[sId][rk];
        if (rCards.length === 0) continue;
        const bd = computeRowBreakdown(
          rCards,
          rk,
          state.board[sId].weather[rk],
          state.arena,
          state.config.mechanics
        );
        let cnt = 0;
        let sum = 0;
        for (const c of rCards) {
          if (c.faceDown || isCosmicIndestructible(c)) continue;
          const sc = bd.units[c.uid]?.total ?? c.power + c.permanentBonus;
          if (sc <= scorchThreshold) {
            cnt += 1;
            sum += sc;
          }
        }
        if (cnt > bestEligibleCount || (cnt === bestEligibleCount && sum > bestEligibleSum)) {
          bestEligibleCount = cnt;
          bestEligibleSum = sum;
          oppSeat = sId;
          bestRowKey = rk;
        }
      }
    }

    let burnedCount = 0;
    const isDualRowExplosion = scorchThreshold > 2000;
    const targetRows: BoardRowKey[] = isDualRowExplosion
      ? ['front', 'back']
      : [bestRowKey];

    if (oppSeat && state.board[oppSeat]) {
      for (const rk of targetRows) {
        const oppRow = state.board[oppSeat][rk];
        if (oppRow.length === 0) continue;
        const bd = computeRowBreakdown(
          oppRow,
          rk,
          state.board[oppSeat].weather[rk],
          state.arena,
          state.config.mechanics
        );
        const surviving: BoardCard[] = [];
        const burned: Array<{ card: BoardCard; index: number }> = [];
        oppRow.forEach((c, idx) => {
          if (c.faceDown || isCosmicIndestructible(c)) {
            surviving.push(c);
            return;
          }
          const sc = bd.units[c.uid]?.total ?? c.power + c.permanentBonus;
          if (sc <= scorchThreshold) {
            if (c.shield && !isCriticalOne) {
              c.shield = false;
              c.bonusHistory.push({ label: 'Perisai Pecah (Pengorbanan Terakhir)', delta: 0 });
              surviving.push(c);
            } else {
              burned.push({ card: c, index: idx });
            }
          } else {
            surviving.push(c);
          }
        });
        const survivingSet = new Set(surviving.map((s) => s.uid));
        state.board[oppSeat][rk] = surviving;
        for (const entry of burned) {
          recordDiscard(state.players[oppSeat], entry.card);
          const mappedIdx = oppRow
            .slice(0, entry.index)
            .filter((c) => survivingSet.has(c.uid)).length;
          triggerDeathwish(state, oppSeat, rk, entry.card, mappedIdx, true);
          claimBountyIfMarked(state, seatId, oppSeat, entry.card);
        }
        burnedCount += burned.length;
      }
      if (burnedCount > 0) applyBloodEclipseTide(state, seatId);
    }

    // Sacrifice the Knight after unleashing Last Stand Scorch
    const selfIdx = ownRowArr.findIndex((c) => c.uid === unit.uid);
    if (selfIdx !== -1) {
      ownRowArr.splice(selfIdx, 1);
      recordDiscard(state.players[seatId], unit);
      triggerDeathwish(state, seatId, found.row, unit, selfIdx, true);
    }

    const rowLabel = isDualRowExplosion
      ? 'BARIS DEPAN & BELAKANG'
      : bestRowKey === 'front'
        ? 'Baris Depan'
        : 'Baris Belakang';
    subtitle = `PENGORBANAN TERAKHIR! ${resolved.card.name} meledakkan Scorch Area (batas ≤ ${scorchThreshold} poin${isCriticalOne ? ' • KRITIS 1 POIN!' : ''}${isDualRowExplosion ? ' • LEDAKAN > 2000 DUAL-BARIS!' : ''}), menghanguskan ${burnedCount} unit di ${rowLabel} lawan, lalu gugur!`;
  } else if (orderEffect === 'temporal_stasis') {
    const opponents = getOpponentSeatIds(state, seatId);
    const preferredSeat =
      payload.targetUnitSeatId &&
      payload.targetUnitSeatId !== seatId &&
      state.board[payload.targetUnitSeatId]
        ? payload.targetUnitSeatId
        : undefined;
    let oppSeat: string | undefined = preferredSeat;
    let bestRowKey: BoardRowKey = 'front';
    let bestCount = -1;
    let bestSum = -1;
    const candidateSeats = preferredSeat ? [preferredSeat] : opponents;
    for (const sId of candidateSeats) {
      if (isSeatEliminated(state, sId) || !state.board[sId]) continue;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        const rCards = state.board[sId][rk].filter(
          (c) => !c.faceDown && !c.immune && !isCosmicIndestructible(c)
        );
        if (rCards.length === 0) continue;
        const sum = rCards.reduce((acc, c) => acc + c.power + c.permanentBonus + (c.tempPower ?? 0), 0);
        if (rCards.length > bestCount || (rCards.length === bestCount && sum > bestSum)) {
          bestCount = rCards.length;
          bestSum = sum;
          oppSeat = sId;
          bestRowKey = rk;
        }
      }
    }

    if (oppSeat && state.board[oppSeat]) {
      const oppRow = state.board[oppSeat][bestRowKey];
      let frozenCount = 0;
      let strippedTp = 0;
      const hitList: Array<{ c: BoardCard; lost: number }> = [];
      for (const c of oppRow) {
        if (c.faceDown || c.immune || isCosmicIndestructible(c)) continue;
        c.locked = true;
        c.taunt = false;
        c.orderReady = false;
        if ((c.tempPower ?? 0) > 0) {
          strippedTp += c.tempPower ?? 0;
          c.tempPower = 0;
        }
        frozenCount += 1;
        if (val > 0) {
          const d = applyDamageToUnit(c, val, `Temporal Stasis (${resolved.card.name})`);
          hitList.push({ c, lost: d.powerLost });
        } else {
          c.bonusHistory.push({ label: `Temporal Stasis (${resolved.card.name})`, delta: 0 });
        }
      }
      for (const h of hitList) {
        const idx = state.board[oppSeat][bestRowKey].indexOf(h.c);
        if (idx !== -1) {
          checkPostDamageTriggers(state, seatId, oppSeat, bestRowKey, h.c, idx, h.lost);
        }
      }
      const rowLabel = bestRowKey === 'front' ? 'Baris Depan' : 'Baris Belakang';
      subtitle = `TEMPORAL STASIS! Membekukan & mengunci ${frozenCount} unit di ${rowLabel} lawan${strippedTp > 0 ? ` (-${strippedTp} TP lenyap)` : ''}${val > 0 ? ` & -${val} kerusakan` : ''}!`;
    } else {
      subtitle = 'Temporal Stasis aktif, namun tidak ada unit lawan untuk dibekukan.';
    }
  } else if (orderEffect === 'execute_aether_all') {
    // Zugo's Revived Order: Executes ALL enemy units with element === 'aether'
    let killed = 0;
    for (const oppId of state.turnOrder) {
      if (oppId === seatId) continue;
      for (const rk of ['front', 'back'] as BoardRowKey[]) {
        const rowArr = state.board[oppId]?.[rk] ?? [];
        for (let i = rowArr.length - 1; i >= 0; i--) {
          const u = rowArr[i];
          if (u.faceDown || u.element !== 'aether' || isCosmicIndestructible(u)) continue;
          if (u.shield) {
            u.shield = false;
            u.bonusHistory.push({ label: `Order Zugo: Perisai Pecah`, delta: 0 });
            continue;
          }
          rowArr.splice(i, 1);
          recordDiscard(state.players[oppId], u);
          triggerDeathwish(state, oppId, rk, u, i, true);
          claimBountyIfMarked(state, seatId, oppId, u);
          killed += 1;
        }
      }
    }
    subtitle =
      killed > 0
        ? `ORDER EKSEKUSI AETHER! ${resolved.card.name} mengeksekusi ${killed} kartu berelemen Aether di papan lawan!`
        : 'Order Eksekusi Aether aktif, namun tidak ada kartu Aether lawan yang rentan.';
  } else if (orderEffect === 'execute_enemy') {
    const preferredSeat =
      payload.targetUnitSeatId && payload.targetUnitSeatId !== seatId
        ? payload.targetUnitSeatId
        : undefined;
    const chosen = payload.targetCardUid
      ? findEnemyUnitByUidAcrossOpponents(
          state,
          seatId,
          payload.targetCardUid,
          preferredSeat,
          false
        )
      : null;
    const targetEnemy = resolveEnemyTargetWithTaunt(
      state,
      seatId,
      chosen ??
        findStrongestOpponentUnit(state, seatId, preferredSeat, false, true)
    );
    if (targetEnemy) {
      const targetRes = findCardInFactions(
        state.factionsSnapshot,
        targetEnemy.card.cardId,
        targetEnemy.card.factionId
      );
      if (isCosmicIndestructible(targetEnemy.card)) {
        subtitle = `Order Eksekusi gagal! ${targetRes?.card.name ?? 'Target'} kebal mutlak (Immortal/Kosmik).`;
      } else if (targetEnemy.card.shield) {
        targetEnemy.card.shield = false;
        targetEnemy.card.bonusHistory.push({
          label: `Order: Perisai Pecah (${resolved.card.name})`,
          delta: 0,
        });
        highlightUid = targetEnemy.card.uid;
        subtitle = `Order Eksekusi memecahkan Shield milik ${targetRes?.card.name ?? 'lawan'}!`;
      } else if (trySurviveOneHit(targetEnemy.card, targetEnemy.effectiveScore, resolved.card.name)) {
        highlightUid = targetEnemy.card.uid;
        subtitle = `ANTI ONE-HIT! ${targetRes?.card.name ?? 'Sir Aldric'} menahan Order Eksekusi dan bertahan di 1 Power!`;
      } else {
        const oppRow = state.board[targetEnemy.seatId][targetEnemy.row];
        const idx = oppRow.findIndex((c) => c.uid === targetEnemy.card.uid);
        if (idx !== -1) {
          oppRow.splice(idx, 1);
          recordDiscard(state.players[targetEnemy.seatId], targetEnemy.card);
          triggerDeathwish(state, targetEnemy.seatId, targetEnemy.row, targetEnemy.card, idx, true);
          claimBountyIfMarked(state, seatId, targetEnemy.seatId, targetEnemy.card);
          applyBloodEclipseTide(state, seatId);
        }
        subtitle = `ORDER EKSEKUSI! ${resolved.card.name} mengeksekusi langsung ${targetRes?.card.name ?? 'unit lawan'}!`;
      }
    } else {
      subtitle = 'Order Eksekusi aktif, namun tidak ada target lawan di papan.';
    }
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'order_skill',
    title: `Order: ${resolved.card.name}`,
    subtitle,
    cardId: resolved.card.id,
    highlightCardUid: highlightUid,
    targetRow: { seatId, row: found.row },
  });
  return { ok: true };
}

export function challengePhantom(
  state: ServerGameState,
  seatId: string,
  payload: ChallengePhantomPayload
): { ok: boolean; error?: string } {
  if (!state.config.mechanics.phantom) {
    return { ok: false, error: 'Mekanik Phantom tidak aktif.' };
  }
  if (state.phase !== 'playing' || state.activeSeatId !== seatId) {
    return { ok: false, error: 'Tantang hanya bisa dilakukan saat giliran Anda.' };
  }
  const challenger = state.players[seatId];
  if (!challenger || challenger.passed) {
    return { ok: false, error: 'Anda sudah Pass.' };
  }
  if (payload.targetSeatId === seatId || !state.board[payload.targetSeatId]) {
    return { ok: false, error: 'Target tidak valid.' };
  }

  const targetBoard = state.board[payload.targetSeatId];
  let foundRow: BoardRowKey | null = null;
  let foundIdx = -1;
  for (const row of ['front', 'back'] as BoardRowKey[]) {
    const idx = targetBoard[row].findIndex(
      (c) => c.uid === payload.cardUid && c.faceDown
    );
    if (idx !== -1) {
      foundRow = row;
      foundIdx = idx;
      break;
    }
  }

  if (!foundRow || foundIdx === -1) {
    return { ok: false, error: 'Kartu tertutup tidak ditemukan.' };
  }

  const card = targetBoard[foundRow][foundIdx];
  const resolved = findCardInFactions(
    state.factionsSnapshot,
    card.cardId,
    card.factionId
  );
  const cosmic = isCosmicMatch(state);
  const strongMin = cosmic ? 200 : 6;
  const revealGain = cosmic ? 100 : 4;
  const isHonest =
    card.claim === 'strong' ? card.power >= strongMin : card.power < strongMin;

  if (!isHonest) {
    targetBoard[foundRow].splice(foundIdx, 1);
    const owner = state.players[card.ownerSeatId];
    recordDiscard(owner, card);

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: seatId,
      kind: 'challenge_win',
      title: 'Tantangan Berhasil! Bluff Terbongkar',
      subtitle: `${resolved?.card.name ?? 'Unit'} (${card.power} poin) ketahuan berbohong dan hangus!`,
      cardId: card.cardId,
      targetRow: { seatId: payload.targetSeatId, row: foundRow },
    });
    return { ok: true };
  }

  card.faceDown = false;
  card.revealBonus += revealGain;
  card.bonusHistory.push({ label: 'Bluff Jujur', delta: revealGain });
  absorbRowScarIfPresent(state, card, payload.targetSeatId, foundRow);
  if (state.eternalLoop?.active) {
    scanBoardForApexSeals(state, seatId, true);
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'challenge_fail',
    title: 'Tantangan Gagal! Kartu Jujur',
    subtitle: `${resolved?.card.name ?? 'Unit'} (${card.power} poin) jujur dan mendapat +${revealGain} bonus permanen!`,
    cardId: card.cardId,
    highlightCardUid: card.uid,
    targetRow: { seatId: payload.targetSeatId, row: foundRow },
  });
  return { ok: true };
}

function hasPlayableCardInHand(state: ServerGameState, seatId: string): boolean {
  const player = state.players[seatId];
  const myBoard = state.board[seatId];
  if (!player || !myBoard || player.hand.length === 0) return false;

  const frontOpen = myBoard.front.length < MAX_ROW_CARDS;
  const backOpen = myBoard.back.length < MAX_ROW_CARDS;
  const oppFrontOpen = state.turnOrder.some(
    (otherId) =>
      otherId !== seatId && (state.board[otherId]?.front.length ?? MAX_ROW_CARDS) < MAX_ROW_CARDS
  );

  for (const cardInst of player.hand) {
    const resolved = findCardInFactions(
      state.factionsSnapshot,
      cardInst.cardId,
      player.factionId
    );
    if (!resolved) continue;
    const cardDef = resolved.card;
    if (cardDef.type !== 'unit') return true;
    if (cardDef.effect === 'spy_draw') {
      if (oppFrontOpen) return true;
      continue;
    }
    if (cardDef.row === 'front' && frontOpen) return true;
    if (cardDef.row === 'back' && backOpen) return true;
    if (cardDef.row === 'any' && (frontOpen || backOpen)) return true;
  }
  return false;
}

export function passTurn(
  state: ServerGameState,
  seatId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'playing' || state.activeSeatId !== seatId) {
    return { ok: false, error: 'Bukan giliran Anda.' };
  }
  if (state.eternalLoop?.active) {
    return {
      ok: false,
      error: 'Pass terkunci selama Loop Abadi! Panggil The Null untuk memutus Loop.',
    };
  }
  const player = state.players[seatId];
  if (!player || player.passed) {
    return { ok: false, error: 'Anda sudah Pass.' };
  }
  if (state.round === 1 && hasPlayableCardInHand(state, seatId)) {
    return {
      ok: false,
      error: 'Tidak dapat Pass di Ronde 1! Mainkan kartu di tangan Anda.',
    };
  }

  player.passed = true;
  player.overclockActiveThisTurn = false;
  player.actionsRemainingThisTurn = 1;

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'pass',
    title: `${player.name} memilih Pass`,
    subtitle: 'Menunggu lawan menyelesaikan ronde ini.',
  });

  advanceTurn(state);
  return { ok: true };
}

export function advanceTurn(state: ServerGameState): void {
  const len = state.turnOrder.length;
  if (len === 0) return;

  const currentIdx = state.activeSeatId
    ? state.turnOrder.indexOf(state.activeSeatId)
    : -1;

  for (let offset = 1; offset <= len; offset++) {
    const candidateId = state.turnOrder[(currentIdx + offset) % len];
    const candidate = state.players[candidateId];
    if (!candidate || candidate.passed || isSeatEliminated(state, candidateId)) continue;

    if (candidate.hand.length === 0) {
      if (state.eternalLoop?.active) {
        refillHandInEternalLoop(state, candidateId, 4);
      } else {
        candidate.passed = true;
        candidate.overclockActiveThisTurn = false;
        candidate.actionsRemainingThisTurn = 1;
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: candidateId,
          kind: 'auto_pass',
          title: `${candidate.name} Otomatis Pass`,
          subtitle: 'Kartu di tangan habis.',
        });
        continue;
      }
    }

    state.activeSeatId = candidateId;
    candidate.actionsRemainingThisTurn = 1;
    candidate.overclockActiveThisTurn = false;
    refreshTurnDeadline(state);
    refreshReadyOrders(state, candidateId);
    triggerTurnStartWeather(state, candidateId);
    return;
  }

  if (state.eternalLoop?.active) {
    state.eternalLoop.loopCycleCount += 1;
    let firstActiveId: string | null = null;
    for (const sId of state.turnOrder) {
      const p = state.players[sId];
      if (!p || isSeatEliminated(state, sId)) continue;
      p.passed = false;
      p.overclockActiveThisTurn = false;
      p.actionsRemainingThisTurn = 1;
      refillHandInEternalLoop(state, sId, 3);
      if (!firstActiveId) firstActiveId = sId;
    }
    state.activeSeatId = firstActiveId ?? state.firstTurnSeatId ?? state.turnOrder[0] ?? null;
    refreshTurnDeadline(state);
    if (state.activeSeatId) {
      refreshReadyOrders(state, state.activeSeatId);
      triggerTurnStartWeather(state, state.activeSeatId);
    }
    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: state.activeSeatId ?? '',
      kind: 'eternal_loop',
      title: `∞ Siklus Loop Abadi #${state.eternalLoop.loopCycleCount}`,
      subtitle: `Tak ada pemenang! Semua pemain menerima kartu baru. Segel Pantheon: ${state.eternalLoop.collectedApexCardIds.length}/${state.eternalLoop.requiredApexCount}.`,
      cardId: THERE_IS_NO_GOD_CARD_ID,
    });
    return;
  }

  resolveRound(state);
}

function resolveNullifiedRound(
  state: ServerGameState,
  nullSeatId: string
): void {
  const revealedPhantoms: RevealedPhantomInfo[] = [];
  for (const seatId of state.turnOrder) {
    const seatBoard = state.board[seatId];
    if (!seatBoard) continue;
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

  const scores: Record<string, number> = {};
  for (const seatId of state.turnOrder) {
    if (isSeatEliminated(state, seatId)) {
      scores[seatId] = 0;
      continue;
    }
    scores[seatId] =
      state.config.mode === 'conquest'
        ? computeConquestSeatScore(state, seatId)
        : computeSeatTotal(state.board[seatId], state.arena, state.config.mechanics).total;
  }

  const maxRounds =
    state.config.mode === 'conquest'
      ? state.config.maxRounds ?? state.conquest?.settings.defaultMaxRounds ?? 6
      : 3;

  const nextScars: Record<string, Record<BoardRowKey, ElementType | null>> = {};
  for (const seatId of state.turnOrder) {
    nextScars[seatId] = { front: null, back: null };
    if (state.config.mechanics.scars && state.round < maxRounds && !isSeatEliminated(state, seatId)) {
      for (const row of ['front', 'back'] as BoardRowKey[]) {
        const strongest = findStrongestFaceUpUnit(state, seatId, row);
        nextScars[seatId][row] = strongest ? strongest.card.element : null;
      }
    }
  }

  state.roundHistory.push({
    round: state.round,
    arena: state.arena,
    scores,
    winnerSeatId: 'draw',
    nullifiedBySeatId: nullSeatId,
    revealedPhantoms,
    nextScars,
  });

  if (state.config.mode === 'conquest' && state.conquest) {
    const cq = state.conquest;
    cq.gold ??= {};
    cq.techPoints ??= {};
    for (const seatId of state.turnOrder) {
      if (isSeatEliminated(state, seatId)) continue;
      const ownedCnt = cq.territories.filter((t) => t.ownerSeatId === seatId).length;
      state.players[seatId].gems = ownedCnt;
      // Summoner of The Null cannot win the round (no territory capture, no win gold, no win bonus)
      const baseGold = Math.max(2, ownedCnt * 2);
      cq.gold[seatId] = state.config.isPractice
        ? 99999
        : (cq.gold[seatId] ?? 0) + baseGold;
      if (cq.settings.techTreeEnabled !== false) {
        cq.techPoints[seatId] = (cq.techPoints[seatId] ?? 0) + 1;
      }
    }
  }

  state.activeSeatId = null;

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: nullSeatId,
    kind: 'round_end',
    title: '∞ Medan Tempur Melebur — Seri Kehampaan',
    subtitle: 'The Null memutus Loop Abadi setelah semua pemain Pass. Pemanggil tidak dihitung menang.',
    cardId: THE_NULL_CARD_ID,
  });

  if (state.config.mode === 'conquest' && state.conquest) {
    const remaining = getActiveConquestSeats(state);
    if (remaining.length <= 1 || state.round >= maxRounds) {
      let topTerr = -1;
      let topFinalScore = -1;
      let champCandidates: string[] = [];
      const activePool = remaining.length > 0 ? remaining : state.turnOrder;
      for (const sId of activePool) {
        if (sId === nullSeatId && activePool.length > 1) {
          // On final-round Null tiebreak, allow existing territories to settle match without extra win bonus
        }
        const terrCount = state.conquest.territories.filter(
          (t) => t.ownerSeatId === sId
        ).length;
        const sc = sId === nullSeatId ? -1 : scores[sId] ?? 0;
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
      recordMatchCompletionTelemetry(state);
      return;
    }
  } else if (state.round >= 3) {
    state.winnerSeatId = 'draw';
    state.phase = 'match_over';
    state.phaseDeadline = null;
    recordMatchCompletionTelemetry(state);
    return;
  }

  state.phase = 'round_summary';
  state.phaseDeadline = null;
  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    if (p) {
      p.roundContinueReady = p.isBot || isSeatEliminated(state, seatId);
    }
  }
}

export function summonTheNull(
  state: ServerGameState,
  seatId: string,
  targetRow: BoardRowKey = 'front'
): { ok: boolean; error?: string } {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Bukan fase bermain.' };
  }
  if (state.activeSeatId !== seatId) {
    return { ok: false, error: 'Bukan giliran Anda.' };
  }
  const player = state.players[seatId];
  if (!player || player.passed) {
    return { ok: false, error: 'Anda tidak dapat memanggil The Null sekarang.' };
  }
  const loop = state.eternalLoop;
  if (!loop || !loop.active) {
    return {
      ok: false,
      error: 'The Null hanya dapat dipanggil saat Loop Abadi There is No God aktif!',
    };
  }
  if (!loop.nullReady) {
    return {
      ok: false,
      error: `Segel Pantheon belum lengkap (${loop.collectedApexCardIds.length}/${loop.requiredApexCount}). Kumpulkan kartu tertinggi tiap faksi terlebih dahulu!`,
    };
  }

  const nullResolved = findCardInFactions(
    state.factionsSnapshot,
    THE_NULL_CARD_ID,
    OUTER_PANTHEON_FACTION_ID
  );
  const nullDef = nullResolved?.card ?? THE_NULL_FALLBACK_CARD;
  const nullFactionId = nullResolved?.faction.id ?? OUTER_PANTHEON_FACTION_ID;

  const rowKey: BoardRowKey = targetRow === 'back' ? 'back' : 'front';
  const nullBoardCard = createBoardCard(
    {
      uid: `${seatId}_the_null_${Date.now()}`,
      cardId: nullDef.id,
    },
    { ...nullDef, infinitePower: true, power: 999999 },
    nullFactionId,
    seatId,
    false,
    null
  );
  nullBoardCard.infinitePower = true;
  nullBoardCard.bonusHistory.push({
    label: 'Ritual Outer Void Pantheon (∞)',
    delta: 0,
  });
  state.board[seatId][rowKey].push(nullBoardCard);

  const banishedCount = banishAllThereIsNoGod(state);
  loop.active = false;
  loop.nullReady = false;
  loop.resolvedByNullSeatId = seatId;

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: seatId,
    kind: 'null_summon',
    title: `∞ THE NULL TURUN — ${player.name.toUpperCase()} MEMUTUS LOOP ABADI!`,
    subtitle: `Poin ∞ menghancurkan There is No God (${banishedCount} salinan dibanish). Selesaikan giliran atau Pass semua pemain untuk melebur medan tempur — pemanggil tidak menang!`,
    cardId: nullDef.id,
    highlightCardUid: nullBoardCard.uid,
    targetRow: { seatId, row: rowKey },
  });

  player.actionsRemainingThisTurn = Math.max(0, player.actionsRemainingThisTurn - 1);
  if (player.actionsRemainingThisTurn <= 0) {
    advanceTurn(state);
  }
  return { ok: true };
}

export function resolveRound(state: ServerGameState): void {
  if (state.eternalLoop?.resolvedByNullSeatId) {
    resolveNullifiedRound(state, state.eternalLoop.resolvedByNullSeatId);
    return;
  }
  if (state.config.mode === 'conquest') {
    resolveConquestRound(state, (evt) => pushEvent(state, evt));
    return;
  }
  const revealedPhantoms: RevealedPhantomInfo[] = [];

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

  const scores: Record<string, number> = {};
  let bestScore = -1;
  let winners: string[] = [];

  for (const seatId of state.turnOrder) {
    const result = computeSeatTotal(
      state.board[seatId],
      state.arena,
      state.config.mechanics
    );
    scores[seatId] = result.total;
    if (result.total > bestScore) {
      bestScore = result.total;
      winners = [seatId];
    } else if (result.total === bestScore) {
      winners.push(seatId);
    }
  }

  const roundWinner: string | 'draw' =
    winners.length === 1 ? winners[0] : 'draw';

  if (roundWinner === 'draw') {
    for (const seatId of winners) {
      state.players[seatId].gems += 1;
    }
  } else {
    state.players[roundWinner].gems += 1;
  }

  const nextScars: Record<string, Record<BoardRowKey, ElementType | null>> = {};
  for (const seatId of state.turnOrder) {
    nextScars[seatId] = { front: null, back: null };
    if (state.config.mechanics.scars && state.round < 3) {
      for (const row of ['front', 'back'] as BoardRowKey[]) {
        const strongest = findStrongestFaceUpUnit(state, seatId, row);
        nextScars[seatId][row] = strongest ? strongest.card.element : null;
      }
    }
  }

  const historyEntry: RoundHistoryEntry = {
    round: state.round,
    arena: state.arena,
    scores,
    winnerSeatId: roundWinner,
    revealedPhantoms,
    nextScars,
  };
  state.roundHistory.push(historyEntry);

  const someoneWonMatch = state.turnOrder.some(
    (id) => state.players[id].gems >= 2
  );
  const maxRoundsReached = state.round >= 3;

  state.activeSeatId = null;

  const roundDur = state.roundStartTime ? Math.max(1000, Date.now() - state.roundStartTime) : 30_000;
  const roundScores = state.turnOrder.map((sId) => ({
    seatId: sId,
    factionId: state.players[sId]?.factionId ?? '',
    score: state.board[sId]
      ? computeSeatTotal(state.board[sId], state.arena, state.config.mechanics).total
      : 0,
    round: state.round,
  }));
  telemetryStore.recordRoundEnd(roundDur, roundScores);
  state.roundStartTime = Date.now();

  if (someoneWonMatch || maxRoundsReached) {
    let topGems = -1;
    let matchWinners: string[] = [];
    for (const seatId of state.turnOrder) {
      const g = state.players[seatId].gems;
      if (g > topGems) {
        topGems = g;
        matchWinners = [seatId];
      } else if (g === topGems) {
        matchWinners.push(seatId);
      }
    }
    state.winnerSeatId =
      matchWinners.length === 1 ? matchWinners[0] : 'draw';
    state.phase = 'match_over';
    state.phaseDeadline = null;
    recordMatchCompletionTelemetry(state);

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: state.winnerSeatId === 'draw' ? '' : state.winnerSeatId,
      kind: 'round_end',
      title:
        state.winnerSeatId === 'draw'
          ? 'Duel Berakhir Seri!'
          : `${state.players[state.winnerSeatId].name} Memenangkan Duel!`,
      subtitle: `Ronde ${state.round} selesai.`,
    });
    return;
  }

  state.phase = 'round_summary';
  state.phaseDeadline = null;
  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    p.roundContinueReady = p.isBot;
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: roundWinner === 'draw' ? '' : roundWinner,
    kind: 'round_end',
    title:
      roundWinner === 'draw'
        ? `Ronde ${state.round} Seri!`
        : `${state.players[roundWinner].name} Memenangkan Ronde ${state.round}`,
    subtitle: 'Waktu istirahat (Break) — klik Lanjut Ronde saat siap.',
  });
}

export function markRoundContinue(
  state: ServerGameState,
  seatId: string,
  rng: () => number = Math.random
): boolean {
  if (state.phase !== 'round_summary') return false;
  const player = state.players[seatId];
  if (!player) return false;
  player.roundContinueReady = true;

  const allReady = state.turnOrder.every(
    (id) => state.players[id]?.roundContinueReady
  );
  if (allReady) {
    continueNextRound(state, rng);
  }
  return true;
}

export function continueNextRound(
  state: ServerGameState,
  rng: () => number = Math.random
): void {
  if (state.phase !== 'round_summary') return;
  if (state.config.mode === 'conquest') {
    startTechDraftPhase(
      state,
      rng,
      (evt) => pushEvent(state, evt),
      (p, c) => recordDiscard(p, c)
    );
    return;
  }

  const lastRound = state.roundHistory[state.roundHistory.length - 1];
  state.round += 1;
  state.arena = pickRandomArena(rng);
  state.cosmicAnomaly =
    state.config.isPractice && state.config.forcedCosmicAnomaly
      ? state.config.forcedCosmicAnomaly
      : isCosmicMatch(state)
        ? pickRandomCosmicAnomaly(rng)
        : null;
  state.eternalLoop = null;
  state.chronoTimeline = [];
  state.phaseDeadline = null;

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
      const activeSeats = state.turnOrder.filter((s) => !state.players[s]?.passed);
      const targetSeat =
        activeSeats.length > 0
          ? activeSeats[Math.floor(rng() * activeSeats.length)]
          : state.turnOrder[0];
      const targetPlayer = targetSeat ? state.players[targetSeat] : null;
      if (targetSeat && targetPlayer) {
        const tngInst = {
          uid: `${targetSeat}_r5_tng_${Date.now()}`,
          cardId: THERE_IS_NO_GOD_CARD_ID,
        };
        targetPlayer.hand.push(tngInst);
        pushEvent(state, {
          id: nextEventId(),
          timestamp: Date.now(),
          actorSeatId: targetSeat,
          kind: 'system',
          title: '✦ KEBANGKITAN TERLARANG: THERE IS NO GOD (RONDE 5)! ✦',
          subtitle: `Sesuai takdir ronde 5, kegelapan mutlak terbangun dan kartu 'There is No God' mendarat di tangan ${targetPlayer.name}!`,
        });
      }
    }
  }

  for (const seatId of state.turnOrder) {
    const player = state.players[seatId];
    player.passed = false;
    player.phantomUsedThisRound = false;
    player.leaderUsedThisRound = false;
    player.overclockActiveThisTurn = false;
    player.actionsRemainingThisTurn = 1;
    player.roundContinueReady = false;

    const baseDraw = state.config.allOfOne ? ALL_OF_ONE_ROUND_DRAW : 2;
    const drawCount = Math.max(0, baseDraw - player.chronoDebt);
    player.chronoDebt = 0;

    // Anti-Keep Mechanic: Dimitri & Helena cannot be hoarded in hand across rounds
    const antiKeepIds = new Set(['ron_dimitri', 'ron_helena']);
    const hoardedIndices: number[] = [];
    player.hand.forEach((inst, idx) => {
      if (antiKeepIds.has(inst.cardId)) hoardedIndices.push(idx);
    });
    if (hoardedIndices.length > 0 && player.deck.length > 0) {
      const returnedNames: string[] = [];
      for (let i = hoardedIndices.length - 1; i >= 0; i--) {
        const [removed] = player.hand.splice(hoardedIndices[i], 1);
        player.deck.push(removed);
        returnedNames.push(removed.cardId === 'ron_dimitri' ? 'Dimitri' : 'Helena');
      }
      player.deck = shuffleArray(player.deck, rng);
      for (let i = 0; i < hoardedIndices.length && player.deck.length > 0; i++) {
        player.hand.push(player.deck.shift()!);
      }
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'system',
        title: `🌀 Anti-Keep Rondina (${player.name})`,
        subtitle: `${returnedNames.join(' & ')} tidak bisa ditahan di tangan antar ronde — dikembalikan ke Deck dan diganti kartu baru.`,
      });
    }

    // If Chaos-Mode Helena left after a round, return her to Deck once Dimitri is back in Deck!
    if (
      player.helenaAwaitingDimitri &&
      player.deck.some((c) => c.cardId === 'ron_dimitri')
    ) {
      player.helenaAwaitingDimitri = false;
      player.deck.push({
        uid: `${seatId}_helena_return_${Date.now()}`,
        cardId: 'ron_helena',
      });
      player.deck = shuffleArray(player.deck, rng);
      pushEvent(state, {
        id: nextEventId(),
        timestamp: Date.now(),
        actorSeatId: seatId,
        kind: 'system',
        title: `✦ Helena Finch Kembali ke Deck (${player.name})!`,
        subtitle: 'Dimitri telah kembali berada di Deck — Helena Finch kini dapat ditarik kembali!',
        cardId: 'ron_helena',
      });
    }

    if (state.config.allOfOne) {
      drawCardsWithRecycle(player, drawCount, rng);
    } else {
      for (let i = 0; i < drawCount && player.deck.length > 0; i++) {
        player.hand.push(player.deck.shift()!);
      }
    }

    const scarsForSeat = state.config.mechanics.scars
      ? lastRound?.nextScars[seatId] ?? { front: null, back: null }
      : { front: null, back: null };

    const carryRow = (rowKey: BoardRowKey): BoardCard[] => {
      const prev = state.board[seatId]?.[rowKey] ?? [];
      const eligible = prev.filter((c) => {
        if (c.faceDown) return false;
        // Chaos-Mode Helena vanishes at end of round and awaits Dimitri back in Deck!
        if (c.immortal && c.chaosMode) return false;
        if (c.immortal) return true;
        return (
          Boolean(c.resilient) &&
          !c.locked &&
          !isThereIsNoGodCard(c.cardId) &&
          c.cardId !== THE_NULL_CARD_ID
        );
      });
      const carriedSet = new Set(eligible.slice(0, MAX_ROW_CARDS).map((c) => c.uid));
      for (const c of prev) {
        if (!carriedSet.has(c.uid)) {
          if (c.cardId === 'ron_helena' && c.chaosMode) {
            player.helenaAwaitingDimitri = true;
            pushEvent(state, {
              id: nextEventId(),
              timestamp: Date.now(),
              actorSeatId: seatId,
              kind: 'system',
              title: 'Helena Finch Menghilang Setelah Chaos Mode',
              subtitle: `Helena lenyap dari papan setelah ronde berakhir — ia akan kembali ke Deck saat Dimitri sudah berada di Deck lagi.`,
              cardId: 'ron_helena',
            });
          } else {
            recordDiscard(player, c);
          }
        }
      }
      return eligible
        .slice(0, MAX_ROW_CARDS)
        .map((c) => {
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
          const remainingResilient =
            typeof c.resilientRoundsLeft === 'number'
              ? Math.max(0, c.resilientRoundsLeft - 1)
              : 0;
          return {
            ...c,
            permanentBonus: 0,
            revealBonus: 0,
            resilient: remainingResilient > 0,
            resilientRoundsLeft: remainingResilient > 0 ? remainingResilient : undefined,
            locked: false,
            orderReady:
              remainingResilient > 0
                ? Boolean(defRes?.card.orderEffect && defRes.card.orderEffect !== 'none')
                : false,
            orderUsed: false,
            bounty: false,
            deathwishTriggered: false,
            armor: Math.max(0, Math.floor(defRes?.card.armor ?? 0)),
            shield: Boolean(defRes?.card.shield),
            overloadImmune: Boolean(defRes?.card.overloadImmune),
            chronoImmune: Boolean(defRes?.card.chronoImmune),
            taunt: Boolean(defRes?.card.taunt),
            tempPower: Math.max(0, Math.floor(defRes?.card.tempPower ?? 0)),
            bonusHistory:
              remainingResilient > 0
                ? [
                    ...c.bonusHistory,
                    { label: `Keteguhan Aldric (Sisa ${remainingResilient} Ronde)`, delta: 0 },
                  ]
                : [{ label: 'Bertahan (Resilient)', delta: 0 }],
          };
        });
    };

    state.board[seatId] = {
      front: carryRow('front'),
      back: carryRow('back'),
      weather: { front: null, back: null },
      scars: { ...scarsForSeat },
    };
  }

  if (lastRound && lastRound.winnerSeatId !== 'draw') {
    state.firstTurnSeatId = lastRound.winnerSeatId;
  } else if (state.firstTurnSeatId && state.turnOrder.length > 0) {
    const prevIdx = state.turnOrder.indexOf(state.firstTurnSeatId);
    state.firstTurnSeatId = state.turnOrder[(prevIdx + 1) % state.turnOrder.length];
  } else {
    state.firstTurnSeatId = state.turnOrder[0] ?? null;
  }

  state.phase = 'playing';
  state.activeSeatId = state.firstTurnSeatId;
  offerRelicChoicesForAll(state);
  refreshTurnDeadline(state);
  if (state.activeSeatId) {
    refreshReadyOrders(state, state.activeSeatId);
  }

  if (state.activeSeatId && state.players[state.activeSeatId].hand.length === 0) {
    state.players[state.activeSeatId].passed = true;
    advanceTurn(state);
    return;
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: state.activeSeatId ?? '',
    kind: 'system',
    title: `Ronde ${state.round} — ${ARENAS[state.arena].name}`,
    subtitle: `${state.players[state.activeSeatId ?? '']?.name ?? 'Pemain'} berjalan lebih dulu.`,
  });
}

export function forfeitPlayer(
  state: ServerGameState,
  forfeitedSeatId: string
): boolean {
  if (state.phase === 'lobby' || state.phase === 'match_over') return false;
  const opponents = getOpponentSeatIds(state, forfeitedSeatId);
  if (opponents.length === 0) return false;

  const forfeitedPlayer = state.players[forfeitedSeatId];
  const loserName = forfeitedPlayer?.name ?? 'Lawan';

  if (state.turnOrder.length <= 2) {
    const opp = opponents[0];
    state.phase = 'match_over';
    state.activeSeatId = null;
    state.phaseDeadline = null;
    state.winnerSeatId = opp;
    recordMatchCompletionTelemetry(state);

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: opp,
      kind: 'round_end',
      title: `${state.players[opp]?.name ?? 'Pemenang'} Menang (Walkover)`,
      subtitle: `${loserName} terputus melewati batas waktu 60 detik.`,
    });
    return true;
  }

  if (forfeitedPlayer) {
    forfeitedPlayer.forfeited = true;
    forfeitedPlayer.passed = true;
    forfeitedPlayer.connected = false;
    forfeitedPlayer.mulliganDone = true;
    forfeitedPlayer.roundContinueReady = true;
    if (state.config.mode === 'conquest' && state.conquest) {
      if (!state.conquest.eliminatedSeats.includes(forfeitedSeatId)) {
        state.conquest.eliminatedSeats.push(forfeitedSeatId);
      }
      for (const terr of state.conquest.territories) {
        if (terr.ownerSeatId === forfeitedSeatId) {
          terr.ownerSeatId = null;
        }
      }
      forfeitedPlayer.gems = 0;
    }
  }

  const remainingActive = state.turnOrder.filter((id) => {
    if (id === forfeitedSeatId || isSeatEliminated(state, id)) return false;
    const p = state.players[id];
    return Boolean(p && !p.forfeited);
  });

  if (remainingActive.length === 1) {
    const survivor = remainingActive[0];
    state.phase = 'match_over';
    state.activeSeatId = null;
    state.phaseDeadline = null;
    state.winnerSeatId = survivor;
    recordMatchCompletionTelemetry(state);

    pushEvent(state, {
      id: nextEventId(),
      timestamp: Date.now(),
      actorSeatId: survivor,
      kind: 'round_end',
      title: `${state.players[survivor]?.name ?? 'Pemenang'} Menang (Walkover)`,
      subtitle: `${loserName} meninggalkan arena; tersisa 1 pemain aktif.`,
    });
    return true;
  }

  pushEvent(state, {
    id: nextEventId(),
    timestamp: Date.now(),
    actorSeatId: forfeitedSeatId,
    kind: 'system',
    title: `${loserName} Meninggalkan Meja`,
    subtitle:
      state.config.mode === 'conquest'
        ? 'Lord tereliminasi dan wilayahnya kembali netral.'
        : 'Pemain dianggap Pass pada ronde berjalan.',
  });

  if (state.phase === 'mulligan') {
    if (state.turnOrder.every((id) => state.players[id]?.mulliganDone)) {
      beginPlayingPhase(state);
    }
  } else if (state.phase === 'council_vote' && state.conquest) {
    const activeCq = getActiveConquestSeats(state);
    if (activeCq.length > 0 && activeCq.every((id) => Boolean(state.conquest?.votes[id]))) {
      conquestFinalizeVote(state);
    }
  } else if (state.phase === 'tech_draft' && state.conquest) {
    const activeCq = getActiveConquestSeats(state);
    if (activeCq.length > 0 && activeCq.every((id) => Boolean(state.conquest?.techPicked[id]))) {
      startCouncilVotePhase(state, (evt) => pushEvent(state, evt));
    }
  } else if (state.phase === 'round_summary') {
    if (state.turnOrder.every((id) => state.players[id]?.roundContinueReady)) {
      continueNextRound(state);
    }
  } else if (state.activeSeatId === forfeitedSeatId && state.phase === 'playing') {
    advanceTurn(state);
  }
  return true;
}

export function rematch(
  state: ServerGameState,
  rng: () => number = Math.random,
  latestFactions?: FactionDefinition[],
  conquestSettings?: ConquestSettings
): boolean {
  if (state.phase !== 'match_over') return false;
  startMatch(state, rng, latestFactions, conquestSettings);
  return true;
}

export function returnToLobby(state: ServerGameState): boolean {
  if (state.phase !== 'match_over') return false;
  state.phase = 'lobby';
  state.round = 0;
  state.arena = 'neutral';
  state.activeSeatId = null;
  state.firstTurnSeatId = null;
  state.roundHistory = [];
  state.actionLog = [];
  state.winnerSeatId = null;
  state.phaseDeadline = null;
  state.lastEvent = null;
  state.thereIsNoGodUsedInMatch = false;
  state.eternalLoop = null;
  state.banDraft = null;
  state.conquest = undefined;

  for (const seatId of state.turnOrder) {
    const p = state.players[seatId];
    p.ready = p.isBot;
    p.gems = 0;
    p.hand = [];
    p.deck = [];
    p.discardPile = [];
    p.discardCount = 0;
    p.banishedPile = [];
    p.banishedCount = 0;
    p.passed = false;
    p.leaderUsedInMatch = false;
    p.leaderUsedThisRound = false;
    p.mulliganSwapsLeft = 2;
    p.mulliganDone = false;
    p.phantomUsedThisRound = false;
    p.overclockUsedInMatch = false;
    p.overclockActiveThisTurn = false;
    p.actionsRemainingThisTurn = 1;
    p.chronoDebt = 0;
    p.roundContinueReady = false;
    state.board[seatId] = createEmptySeatBoard();
  }
  return true;
}
