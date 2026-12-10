import { cloneFaction } from './cards.js';
import type {
  BoardCard,
  ClientBoardCard,
  ClientGameState,
  ClientPlayerState,
  FactionDefinition,
  GameEvent,
  SeatBoardState,
  ServerGameState,
} from './types.js';

function projectBoardCard(
  card: BoardCard,
  viewerSeatId: string
): ClientBoardCard {
  if (card.faceDown && card.ownerSeatId !== viewerSeatId) {
    return {
      uid: card.uid,
      ownerSeatId: card.ownerSeatId,
      faceDown: true,
      hidden: true,
      claim: card.claim ?? 'light',
    };
  }
  return {
    ...card,
    bonusHistory: card.bonusHistory.map((b) => ({ ...b })),
    hidden: false,
  };
}

function projectEvent(
  event: GameEvent | null,
  viewerSeatId: string
): GameEvent | null {
  if (!event) return null;
  if (event.kind === 'play_phantom' && event.actorSeatId !== viewerSeatId) {
    return {
      id: event.id,
      timestamp: event.timestamp,
      actorSeatId: event.actorSeatId,
      kind: event.kind,
      title: event.title,
      subtitle: event.subtitle,
      highlightCardUid: event.highlightCardUid,
      targetRow: event.targetRow ? { ...event.targetRow } : undefined,
    };
  }
  if (event.kind === 'card_share') {
    const isParticipant =
      viewerSeatId === event.actorSeatId ||
      viewerSeatId === event.targetSeatId;
    return {
      id: event.id,
      timestamp: event.timestamp,
      actorSeatId: event.actorSeatId,
      targetSeatId: event.targetSeatId,
      kind: event.kind,
      title: event.title,
      subtitle: isParticipant
        ? event.secretSubtitle ?? event.subtitle
        : event.subtitle,
      cardId: isParticipant ? event.cardId : undefined,
      highlightCardUid: event.highlightCardUid,
      targetRow: event.targetRow ? { ...event.targetRow } : undefined,
    };
  }
  const { secretSubtitle: _ignored, ...rest } = event;
  return {
    ...rest,
    targetRow: event.targetRow ? { ...event.targetRow } : undefined,
  };
}

export const HIDDEN_FACTION_ID = '__blind_pick__';

/**
 * Strips opponent hands, all decks, opponent face-down Phantom card details,
 * and opponent faction choices during 2P online Blind Pick lobbies.
 */
export function projectStateForSeat(
  state: ServerGameState,
  viewerSeatId: string
): ClientGameState {
  const players: Record<string, ClientPlayerState> = {};
  const isBlindPickLobby =
    state.phase === 'lobby' &&
    state.config.mode !== 'conquest' &&
    state.config.maxSeats === 2 &&
    !state.config.vsBot &&
    !state.config.allOfOne;

  for (const [seatId, player] of Object.entries(state.players)) {
    const isSelf = seatId === viewerSeatId;
    const projected: ClientPlayerState = {
      seatId: player.seatId,
      name: player.name,
      isHost: player.isHost,
      isBot: player.isBot,
      connected: player.connected,
      ready: player.ready,
      factionId:
        isBlindPickLobby && !isSelf && !player.isBot
          ? HIDDEN_FACTION_ID
          : player.factionId,
      leaderUsedInMatch: player.leaderUsedInMatch,
      leaderUsedThisRound: player.leaderUsedThisRound,
      gems: player.gems,
      passed: player.passed,
      handCount: player.hand.length,
      deckCount: player.deck.length,
      discardPile: player.discardPile.map((c) => ({ ...c })),
      discardCount: player.discardCount,
      banishedPile: (player.banishedPile ?? []).map((c) => ({ ...c })),
      banishedCount: player.banishedCount ?? (player.banishedPile?.length ?? 0),
      mulliganSwapsLeft: player.mulliganSwapsLeft,
      mulliganDone: player.mulliganDone,
      phantomUsedThisRound: player.phantomUsedThisRound,
      overclockUsedInMatch: player.overclockUsedInMatch,
      overclockActiveThisTurn: player.overclockActiveThisTurn,
      actionsRemainingThisTurn: player.actionsRemainingThisTurn,
      chronoDebt: player.chronoDebt,
      roundContinueReady: player.roundContinueReady,
      activeRelic: player.activeRelic ?? null,
    };
    if (isSelf) {
      projected.hand = player.hand.map((c) => ({ ...c }));
      projected.relicChoices = player.relicChoices ? [...player.relicChoices] : undefined;
      projected.deckPreview = [...player.deck]
        .sort((a, b) => a.cardId.localeCompare(b.cardId) || a.uid.localeCompare(b.uid))
        .map((c) => ({ ...c }));
    }
    players[seatId] = projected;
  }

  const board: Record<string, SeatBoardState<ClientBoardCard>> = {};
  for (const [seatId, seatBoard] of Object.entries(state.board)) {
    board[seatId] = {
      front: seatBoard.front.map((c) => projectBoardCard(c, viewerSeatId)),
      back: seatBoard.back.map((c) => projectBoardCard(c, viewerSeatId)),
      weather: {
        front: seatBoard.weather.front ? { ...seatBoard.weather.front } : null,
        back: seatBoard.weather.back ? { ...seatBoard.weather.back } : null,
      },
      scars: { ...seatBoard.scars },
    };
  }

  const factionsSnapshot: Record<string, FactionDefinition> = {};
  for (const [fId, f] of Object.entries(state.factionsSnapshot)) {
    factionsSnapshot[fId] = cloneFaction(f);
  }

  return {
    config: {
      ...state.config,
      mechanics: { ...state.config.mechanics },
      bannedCardIds: state.config.bannedCardIds
        ? [...state.config.bannedCardIds]
        : undefined,
    },
    roomCode: state.roomCode,
    phase: state.phase,
    round: state.round,
    arena: state.arena,
    turnOrder: [...state.turnOrder],
    activeSeatId: state.activeSeatId,
    firstTurnSeatId: state.firstTurnSeatId,
    players,
    board,
    factionsSnapshot,
    sharedZones: state.sharedZones.map((c) => projectBoardCard(c, viewerSeatId)),
    roundHistory: state.roundHistory.map((r) => ({
      ...r,
      scores: { ...r.scores },
      revealedPhantoms: r.revealedPhantoms.map((p) => ({ ...p })),
      nextScars: Object.fromEntries(
        Object.entries(r.nextScars).map(([k, v]) => [k, { ...v }])
      ),
    })),
    actionLog: state.actionLog
      .map((e) => projectEvent(e, viewerSeatId))
      .filter((e): e is GameEvent => e !== null),
    winnerSeatId: state.winnerSeatId,
    phaseDeadline: state.phaseDeadline,
    lastEvent: projectEvent(state.lastEvent, viewerSeatId),
    cosmicAnomaly: state.cosmicAnomaly ?? null,
    thereIsNoGodUsedInMatch: Boolean(state.thereIsNoGodUsedInMatch),
    eternalLoop: state.eternalLoop
      ? {
          ...state.eternalLoop,
          collectedApexCardIds: [...state.eternalLoop.collectedApexCardIds],
          collectedApexFactionIds: [...state.eternalLoop.collectedApexFactionIds],
        }
      : null,
    banDraft: state.banDraft
      ? {
          picks: { ...state.banDraft.picks },
          confirmedSeats: [...state.banDraft.confirmedSeats],
          maxBansPerPlayer: state.banDraft.maxBansPerPlayer,
        }
      : null,
    viewerSeatId,
    conquest: state.conquest
      ? {
          ...state.conquest,
          settings: {
            ...state.conquest.settings,
            enabledEvents: [...state.conquest.settings.enabledEvents],
            enabledTechs: [...state.conquest.settings.enabledTechs],
            enabledLayouts: [...state.conquest.settings.enabledLayouts],
            customBosses: state.conquest.settings.customBosses?.map((b) => ({ ...b })),
            customNpcs: state.conquest.settings.customNpcs?.map((c) => ({
              ...c,
              tags: c.tags ? [...c.tags] : undefined,
            })),
            customEvents: state.conquest.settings.customEvents?.map((ev) => ({
              ...ev,
              baseReward: { ...ev.baseReward, stats: { ...ev.baseReward.stats } },
              enhancedReward: { ...ev.enhancedReward, stats: { ...ev.enhancedReward.stats } },
            })),
          },
          territories: state.conquest.territories.map((t) => ({ ...t })),
          votes: { ...state.conquest.votes },
          coalitionVotes: { ...state.conquest.coalitionVotes },
          coalitionClaimedBy: [...state.conquest.coalitionClaimedBy],
          diplomacyLog: state.conquest.diplomacyLog.map((d) => ({ ...d })),
          environmentEvent: state.conquest.environmentEvent
            ? { ...state.conquest.environmentEvent }
            : null,
          goblinRaid: state.conquest.goblinRaid
            ? {
                ...state.conquest.goblinRaid,
                damageBySeat: { ...state.conquest.goblinRaid.damageBySeat },
              }
            : null,
          techOffers: {
            [viewerSeatId]: (state.conquest.techOffers[viewerSeatId] ?? []).map(
              (o) => ({ ...o })
            ),
          },
          techPicked: { ...state.conquest.techPicked },
          activeTechBuffs: Object.fromEntries(
            Object.entries(state.conquest.activeTechBuffs).map(([k, v]) => [
              k,
              [...v],
            ])
          ),
          eliminatedSeats: [...state.conquest.eliminatedSeats],
          firstUnitPlayedThisRound: {
            ...state.conquest.firstUnitPlayedThisRound,
          },
          techPoints: { ...(state.conquest.techPoints ?? {}) },
          unlockedTechNodes: Object.fromEntries(
            Object.entries(state.conquest.unlockedTechNodes ?? {}).map(
              ([k, v]) => [k, [...v]]
            )
          ),
          eventTechStats: Object.fromEntries(
            Object.entries(state.conquest.eventTechStats ?? {}).map(
              ([k, v]) => [k, v.map((e) => ({ ...e, stats: { ...e.stats } }))]
            )
          ),
          firstFrontPlayedThisRound: {
            ...(state.conquest.firstFrontPlayedThisRound ?? {}),
          },
          firstBackPlayedThisRound: {
            ...(state.conquest.firstBackPlayedThisRound ?? {}),
          },
          cardSharesUsedThisRound: {
            ...(state.conquest.cardSharesUsedThisRound ?? {}),
          },
          cardShareHistory: (state.conquest.cardShareHistory ?? []).map(
            (entry) => ({
              ...entry,
              cardId:
                viewerSeatId === entry.fromSeatId ||
                viewerSeatId === entry.toSeatId
                  ? entry.cardId
                  : '',
            })
          ),
          gold: { ...(state.conquest.gold ?? {}) },
          shopRoundBonus: { ...(state.conquest.shopRoundBonus ?? {}) },
          shopPendingFortress: { ...(state.conquest.shopPendingFortress ?? {}) },
          shopTomeBoughtThisRound: {
            ...(state.conquest.shopTomeBoughtThisRound ?? {}),
          },
        }
      : undefined,
  };
}
