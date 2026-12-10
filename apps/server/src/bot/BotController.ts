import {
  BASE_FACTION_TECH_NODES,
  computeRowBreakdown,
  computeSeatTotal,
  findCardInFactions,
  getElementChain,
  getFactionApexCards,
  isCosmicFactionSet,
  isRitualOnlyCard,
  isThereIsNoGodCard,
  MAX_ROW_CARDS,
  type BoardRowKey,
  type ServerGameState,
} from '@aetherboard/shared';
import {
  activateOverclock,
  activateUnitOrder,
  challengePhantom,
  conquestCastVote,
  conquestMarkCoalition,
  conquestPickTech,
  conquestUnlockTechNode,
  getOpponentSeatIds,
  isThereIsNoGodEventEnabled,
  mulliganConfirm,
  mulliganSwap,
  passTurn,
  pickRelic,
  playCard,
  summonTheNull,
  useLeaderSkill,
} from '../engine/GameEngine.js';
import { computeConquestSeatScore, isSeatEliminated } from '../engine/ConquestEngine.js';

function findBestEnemyTarget(
  state: ServerGameState,
  oppSeatId: string
): { uid: string; row: BoardRowKey } | null {
  // Active Taunt units must be targeted first
  let tauntBest: { uid: string; row: BoardRowKey; score: number } | null = null;
  let best: { uid: string; row: BoardRowKey; score: number } | null = null;
  for (const row of ['front', 'back'] as BoardRowKey[]) {
    for (const c of state.board[oppSeatId]?.[row] ?? []) {
      if (c.faceDown) continue;
      const score = c.power + c.permanentBonus + c.revealBonus;
      if (!c.locked && c.taunt) {
        if (!tauntBest || score > tauntBest.score) {
          tauntBest = { uid: c.uid, row, score };
        }
      }
      if (!c.immune && (!best || score > best.score)) {
        best = { uid: c.uid, row, score };
      }
    }
  }
  if (tauntBest) return { uid: tauntBest.uid, row: tauntBest.row };
  return best ? { uid: best.uid, row: best.row } : null;
}

function findBestCurseTarget(
  state: ServerGameState,
  oppSeatId: string
): { uid: string; row: BoardRowKey; score: number } | null {
  const board = state.board[oppSeatId];
  if (!board) return null;
  const hasActiveTaunt = (['front', 'back'] as BoardRowKey[]).some((row) =>
    board[row].some((card) => !card.faceDown && !card.locked && card.taunt)
  );
  let best: { uid: string; row: BoardRowKey; score: number } | null = null;

  for (const row of ['front', 'back'] as BoardRowKey[]) {
    const breakdown = computeRowBreakdown(
      board[row],
      row,
      board.weather[row],
      state.arena,
      state.config.mechanics
    );
    const strongestScore = Math.max(
      ...board[row]
        .filter((card) => !card.faceDown)
        .map((card) => breakdown.units[card.uid]?.total ?? card.power)
    );
    for (const card of board[row]) {
      if (
        card.faceDown ||
        card.immune ||
        (hasActiveTaunt && (card.locked || !card.taunt))
      ) {
        continue;
      }
      const score = breakdown.units[card.uid]?.total ?? card.power;
      if (score < strongestScore) continue;
      if (!best || score > best.score) best = { uid: card.uid, row, score };
    }
  }
  return best;
}

function findBestEnemyTargetUid(
  state: ServerGameState,
  oppSeatId: string
): string | undefined {
  return findBestEnemyTarget(state, oppSeatId)?.uid;
}

export function runBotMulligan(state: ServerGameState, botSeatId: string): void {
  const bot = state.players[botSeatId];
  if (!bot || !bot.isBot || bot.mulliganDone) return;

  const swapCandidates = [...bot.hand].filter((c) => {
    const res = findCardInFactions(
      state.factionsSnapshot,
      c.cardId,
      bot.factionId
    );
    const def = res?.card;
    return def && (def.effect === 'weather_clear' || def.power === 3);
  });

  for (const candidate of swapCandidates.slice(0, 2)) {
    if (bot.mulliganSwapsLeft <= 0) break;
    mulliganSwap(state, botSeatId, candidate.uid);
  }

  mulliganConfirm(state, botSeatId);
}

function tryBotUnlockTech(state: ServerGameState, botSeatId: string): void {
  const cq = state.conquest;
  if (!cq || cq.settings.techTreeEnabled === false) return;
  const tp = cq.techPoints?.[botSeatId] ?? 0;
  if (tp <= 0) return;
  const unlocked = cq.unlockedTechNodes?.[botSeatId] ?? [];
  const candidate = BASE_FACTION_TECH_NODES.find(
    (n) =>
      !unlocked.includes(n.id) &&
      (!n.requires || unlocked.includes(n.requires)) &&
      tp >= n.cost
  );
  if (candidate) {
    conquestUnlockTechNode(state, botSeatId, candidate.id);
  }
}

export function runBotCouncilVote(state: ServerGameState, botSeatId: string): void {
  const cq = state.conquest;
  const bot = state.players[botSeatId];
  if (!cq || !bot || !bot.isBot || state.phase !== 'council_vote') return;
  if (cq.votes[botSeatId] || isSeatEliminated(state, botSeatId)) return;

  tryBotUnlockTech(state, botSeatId);

  // Mark coalition against leading rival if ahead on territories
  if (!cq.coalitionVotes[botSeatId]) {
    const myTerrs = cq.territories.filter((t) => t.ownerSeatId === botSeatId).length;
    let leadId = '';
    let leadTerrs = myTerrs;
    for (const rId of state.turnOrder) {
      if (rId === botSeatId || isSeatEliminated(state, rId)) continue;
      const cnt = cq.territories.filter((t) => t.ownerSeatId === rId).length;
      if (cnt > leadTerrs || (cnt >= 2 && cnt >= leadTerrs)) {
        leadTerrs = cnt;
        leadId = rId;
      }
    }
    if (leadId) {
      conquestMarkCoalition(state, botSeatId, leadId);
    }
  }

  // Prefer neutral territories first, else leading rival's territory
  const neutral = cq.territories.filter((t) => t.ownerSeatId === null);
  let targetId = '';
  if (neutral.length > 0) {
    targetId = neutral[Math.floor(Math.random() * neutral.length)].id;
  } else {
    const rivalTerr = cq.territories.filter(
      (t) => t.ownerSeatId && t.ownerSeatId !== botSeatId
    );
    const pool = rivalTerr.length > 0 ? rivalTerr : cq.territories;
    targetId = pool[Math.floor(Math.random() * pool.length)]?.id ?? '';
  }
  if (targetId) {
    conquestCastVote(state, botSeatId, targetId);
  }
}

export function runBotTechPick(state: ServerGameState, botSeatId: string): void {
  const cq = state.conquest;
  const bot = state.players[botSeatId];
  if (!cq || !bot || !bot.isBot || state.phase !== 'tech_draft') return;
  if (cq.techPicked[botSeatId] || isSeatEliminated(state, botSeatId)) return;

  const offers = cq.techOffers[botSeatId] ?? [];
  if (offers.length === 0) return;
  // Prioritize stealing enemy card or extra supply when low on cards
  const preferred =
    (bot.hand.length <= 4 && offers.find((o) => o.id === 'extra_supply')) ||
    offers.find((o) => o.id === 'steal_enemy_card') ||
    offers.find((o) => o.id === 'wildcard_recruit') ||
    offers[Math.floor(Math.random() * offers.length)];
  if (preferred) {
    conquestPickTech(state, botSeatId, preferred.id);
  }
}

export function runBotTurnStep(state: ServerGameState, botSeatId: string): void {
  if (state.phase !== 'playing' || state.activeSeatId !== botSeatId) return;
  const bot = state.players[botSeatId];
  if (!bot || !bot.isBot || bot.passed || isSeatEliminated(state, botSeatId)) return;
  if (bot.relicChoices && bot.relicChoices.length > 0) {
    pickRelic(state, botSeatId, bot.relicChoices[0]);
  }

  tryBotUnlockTech(state, botSeatId);

  const oppIds = getOpponentSeatIds(state, botSeatId).filter(
    (id) => !isSeatEliminated(state, id)
  );
  if (oppIds.length === 0) {
    passTurn(state, botSeatId);
    return;
  }

  const getScore = (id: string) =>
    state.config.mode === 'conquest'
      ? computeConquestSeatScore(state, id)
      : computeSeatTotal(state.board[id], state.arena, state.config.mechanics).total;

  const botScore = getScore(botSeatId);

  // Pick leading opponent in 2-6 player rooms
  let oppSeatId = oppIds[0];
  let oppScore = -1;
  for (const id of oppIds) {
    const sc = getScore(id);
    if (sc > oppScore) {
      oppScore = sc;
      oppSeatId = id;
    }
  }

  const opp = state.players[oppSeatId];
  const allOpponentsPassed = oppIds.every((id) => state.players[id]?.passed);
  const isCasual = state.config.botDifficulty === 'casual';
  const goblinActive = Boolean(
    state.conquest?.goblinRaid?.active && !state.conquest.goblinRaid.defeated
  );
  const goblinThreat = goblinActive ? state.conquest?.goblinRaid?.threatScore ?? 0 : 0;

  // 1. Challenge enemy Phantom if enabled (check across all opponents)
  if (state.config.mechanics.phantom && (!isCasual || Math.random() < 0.35)) {
    for (const enemyId of oppIds) {
      for (const row of ['front', 'back'] as BoardRowKey[]) {
        const hidden = state.board[enemyId]?.[row].find((c) => c.faceDown);
        if (hidden && (oppScore >= botScore || bot.hand.length <= 3)) {
          challengePhantom(state, botSeatId, {
            targetSeatId: enemyId,
            cardUid: hidden.uid,
          });
          return;
        }
      }
    }
  }

  const loopActive = Boolean(state.eternalLoop?.active);
  if (state.eternalLoop?.resolvedByNullSeatId) {
    passTurn(state, botSeatId);
    return;
  }
  if (loopActive && state.eternalLoop?.nullReady) {
    const nullRes = summonTheNull(state, botSeatId, 'front');
    if (nullRes.ok) return;
  }

  const effectiveRowLimit = loopActive ? Number.POSITIVE_INFINITY : MAX_ROW_CARDS;
  const apexIdsNeeded = loopActive
    ? new Set(
        getFactionApexCards(state.factionsSnapshot)
          .filter((a) => !state.eternalLoop?.collectedApexFactionIds.includes(a.factionId))
          .map((a) => a.cardId)
      )
    : null;

  const canPassNow = state.round > 1 || bot.hand.length === 0;

  // 2. Pass when ahead after all opponents passed (also clear Goblin Threat if active)
  if (canPassNow && !loopActive && allOpponentsPassed && botScore > oppScore && botScore >= goblinThreat) {
    passTurn(state, botSeatId);
    return;
  }

  // 3. Tactical pass in non-final rounds if far behind with many cards
  const isFinalRound =
    state.config.mode === 'conquest'
      ? state.round >= (state.config.maxRounds ?? 6)
      : state.round >= 3;
  const cosmic = isCosmicFactionSet(state.factionsSnapshot);
  if (
    canPassNow &&
    !loopActive &&
    !isFinalRound &&
    !allOpponentsPassed &&
    opp &&
    oppScore - botScore >= (cosmic ? 450 : 18) &&
    bot.hand.length >= 4
  ) {
    passTurn(state, botSeatId);
    return;
  }

  if (bot.hand.length === 0) {
    if (!loopActive) {
      passTurn(state, botSeatId);
      return;
    }
  }

  // 4. Consider Leader Skill dynamically
  const faction = state.factionsSnapshot[bot.factionId];
  if (faction) {
    const leader = faction.leader;
    const leaderReady =
      leader.scope === 'match'
        ? !bot.leaderUsedInMatch
        : !bot.leaderUsedThisRound;
    if (leaderReady) {
      const oppHasUnits =
        state.board[oppSeatId].front.some((c) => !c.faceDown) ||
        state.board[oppSeatId].back.some((c) => !c.faceDown);
      const botFrontCount = state.board[botSeatId].front.filter((c) => !c.faceDown).length;
      const botBackCount = state.board[botSeatId].back.filter((c) => !c.faceDown).length;
      const botTotalCount = botFrontCount + botBackCount;

      if (leader.effect === 'buff_front_all') {
        if (botFrontCount >= 2) useLeaderSkill(state, botSeatId);
      } else if (leader.effect === 'buff_back_all') {
        if (botBackCount >= 2) useLeaderSkill(state, botSeatId);
      } else if (leader.effect === 'damage_top_clear') {
        const botHasHazard = (['front', 'back'] as BoardRowKey[]).some((r) => {
          const t = state.board[botSeatId].weather[r]?.type;
          return t === 'frost' || t === 'corrosion' || t === 'storm';
        });
        if (oppHasUnits || botHasHazard) {
          useLeaderSkill(state, botSeatId);
        }
      } else if (
        leader.effect === 'lightning_aoe_storm' ||
        leader.effect === 'eclipse_drain_all' ||
        leader.effect === 'void_scorch_oblivion' ||
        leader.effect === 'astra_lock_bounty'
      ) {
        if (oppHasUnits) useLeaderSkill(state, botSeatId);
      } else if (leader.effect === 'bloodmoon_berserk') {
        if (botFrontCount >= 1) useLeaderSkill(state, botSeatId);
      } else if (leader.effect === 'revive_graveyard_buff') {
        if (bot.discardPile.length > 0 || botTotalCount >= 1) {
          useLeaderSkill(state, botSeatId);
        }
      } else if (
        leader.effect === 'shield_tp_bastion' ||
        leader.effect === 'nusantara_garuda_rally' ||
        leader.effect === 'abomination_clone_plague'
      ) {
        if (botTotalCount >= 1) useLeaderSkill(state, botSeatId);
      } else if (leader.effect === 'imperial_decree_draw') {
        if (botTotalCount >= 1 || bot.deck.length >= 2) {
          useLeaderSkill(state, botSeatId);
        }
      }
    }
  }

  // 5. Consider Overclock (tactical bots only)
  if (
    !isCasual &&
    state.config.mechanics.overclock &&
    !bot.overclockUsedInMatch &&
    !bot.overclockActiveThisTurn &&
    bot.hand.length >= 3 &&
    state.round >= 2 &&
    oppScore > botScore
  ) {
    activateOverclock(state, botSeatId);
  }

  const bestEnemyTarget = findBestEnemyTarget(state, oppSeatId);
  const bestEnemyUid = bestEnemyTarget?.uid;
  const bestCurseTarget = findBestCurseTarget(state, oppSeatId);

  // 5b. Activate ready unit Order abilities (smart gating for sacrifice/stasis Orders!)
  for (const r of ['front', 'back'] as BoardRowKey[]) {
    for (const unit of [...state.board[botSeatId][r]]) {
      if (!unit.faceDown && !unit.locked && unit.orderReady && !unit.orderUsed) {
        const unitRes = findCardInFactions(
          state.factionsSnapshot,
          unit.cardId,
          unit.factionId
        );
        const orderEff = unitRes?.card.orderEffect;
        if (orderEff === 'last_stand_scorch') {
          // Sir Aldric sacrifices himself: only trigger when damaged OR when scorch wipes more value than Aldric's own score!
          const ownBd = computeRowBreakdown(
            state.board[botSeatId][r],
            r,
            state.board[botSeatId].weather[r],
            state.arena,
            state.config.mechanics
          );
          const curScore = ownBd.units[unit.uid]?.total ?? Math.max(1, unit.power + unit.permanentBonus);
          const maxBase = Math.max(1, unitRes?.card.power ?? unit.power);
          const absorbed = Math.max(0, unit.absorbedHitsValue ?? 0);
          const isCritical = curScore <= 1;
          const missingRatio = Math.max(0, Math.min(1, (maxBase - curScore) / maxBase));
          const scorchLimit = isCritical
            ? maxBase * 4 + absorbed
            : Math.round(missingRatio * maxBase * 4) + absorbed + (unitRes?.card.orderValue ?? 100);
          let bestBurnValue = 0;
          let bestBurnCount = 0;
          for (const rk of ['front', 'back'] as BoardRowKey[]) {
            const oppCards = state.board[oppSeatId][rk];
            let sum = 0;
            let cnt = 0;
            for (const c of oppCards) {
              if (c.faceDown) continue;
              const sc = c.power + c.permanentBonus + c.revealBonus;
              if (sc <= scorchLimit) {
                sum += sc;
                cnt += 1;
              }
            }
            if (sum > bestBurnValue) {
              bestBurnValue = sum;
              bestBurnCount = cnt;
            }
          }
          const worthSacrifice =
            bestBurnCount >= 1 &&
            (isCritical ||
              curScore <= maxBase * 0.45 ||
              bestBurnValue >= curScore * 1.35);
          if (!worthSacrifice) continue;
        } else if (orderEff === 'temporal_stasis') {
          const oppHasFreezable = (['front', 'back'] as BoardRowKey[]).some((rk) =>
            state.board[oppSeatId][rk].some((c) => !c.faceDown && !c.immune && !c.locked)
          );
          if (!oppHasFreezable) continue;
        }
        activateUnitOrder(state, botSeatId, {
          cardUid: unit.uid,
          targetCardUid: bestEnemyUid,
          targetUnitSeatId: oppSeatId,
          targetGoblin: goblinActive && !bestEnemyUid ? true : undefined,
        });
      }
    }
  }

  // 6. Pick best card + row
  let bestScore = -999;
  let bestAction: {
    cardUid: string;
    targetSeatId?: string;
    targetRow: BoardRowKey;
    targetCardUid?: string;
    targetUnitSeatId?: string;
    targetUnitRow?: BoardRowKey;
    chosenCardUid?: string;
    targetGoblin?: boolean;
    faceDown?: boolean;
    claim?: 'strong' | 'light';
  } | null = null;

  for (const inst of bot.hand) {
    const resolved = findCardInFactions(
      state.factionsSnapshot,
      inst.cardId,
      bot.factionId
    );
    const def = resolved?.card;
    if (!def || isRitualOnlyCard(def)) continue;
    if (
      isThereIsNoGodCard(def) &&
      (state.thereIsNoGodUsedInMatch ||
        (!isThereIsNoGodEventEnabled(state.config) && !state.thereIsNoGodDroppedInMatch))
    ) {
      continue;
    }

    if (def.type === 'weather') {
      if (
        def.effect === 'weather_frost' ||
        def.effect === 'weather_corrosion' ||
        def.effect === 'weather_storm'
      ) {
        for (const row of ['front', 'back'] as BoardRowKey[]) {
          const count = state.board[oppSeatId][row].filter(
            (c) => !c.faceDown
          ).length;
          const existing = state.board[oppSeatId].weather[row]?.type;
          const score = existing ? -10 : count * 2;
          if (score > bestScore) {
            bestScore = score;
            bestAction = {
              cardUid: inst.uid,
              targetSeatId: oppSeatId,
              targetRow: row,
            };
          }
        }
      } else if (def.effect === 'weather_eclipse') {
        for (const row of ['front', 'back'] as BoardRowKey[]) {
          const myShadows = state.board[botSeatId][row].filter(
            (c) => !c.faceDown && c.element === 'shadow'
          ).length;
          const oppFires = state.board[oppSeatId][row].filter(
            (c) => !c.faceDown && c.element === 'fire'
          ).length;
          if (myShadows * 2 >= oppFires * 2) {
            const score = myShadows * 2;
            if (score > bestScore) {
              bestScore = score;
              bestAction = {
                cardUid: inst.uid,
                targetSeatId: botSeatId,
                targetRow: row,
              };
            }
          } else {
            const score = oppFires * 2;
            if (score > bestScore) {
              bestScore = score;
              bestAction = {
                cardUid: inst.uid,
                targetSeatId: oppSeatId,
                targetRow: row,
              };
            }
          }
        }
      } else if (
        def.effect === 'weather_rally' ||
        def.effect === 'weather_bloodmoon'
      ) {
        for (const row of ['front', 'back'] as BoardRowKey[]) {
          const count = state.board[botSeatId][row].filter(
            (c) => !c.faceDown
          ).length;
          const existing = state.board[botSeatId].weather[row]?.type;
          const score = existing ? -10 : count * (def.effect === 'weather_bloodmoon' ? 2.5 : 2);
          if (score > bestScore) {
            bestScore = score;
            bestAction = {
              cardUid: inst.uid,
              targetSeatId: botSeatId,
              targetRow: row,
            };
          }
        }
      } else if (def.effect === 'weather_clear') {
        const ownHazard = (['front', 'back'] as BoardRowKey[]).reduce(
          (acc, r) => {
            const t = state.board[botSeatId].weather[r]?.type;
            return acc + (t === 'frost' || t === 'corrosion' || t === 'storm' ? 4 : 0);
          },
          0
        );
        const oppBuff = (['front', 'back'] as BoardRowKey[]).reduce(
          (acc, r) => {
            const t = state.board[oppSeatId].weather[r]?.type;
            return acc + (t === 'rally' || t === 'bloodmoon' ? 3 : 0);
          },
          0
        );
        const score = ownHazard + oppBuff - 1;
        if (score > bestScore) {
          bestScore = score;
          bestAction = { cardUid: inst.uid, targetRow: 'front' };
        }
      }
      continue;
    }

    if (def.effect === 'spy_draw') {
      if (state.board[oppSeatId].front.length >= effectiveRowLimit) {
        continue;
      }
      const score = bot.deck.length > 0 ? 5 : -5;
      if (score > bestScore) {
        bestScore = score;
        bestAction = {
          cardUid: inst.uid,
          targetSeatId: oppSeatId,
          targetRow: 'front',
        };
      }
      continue;
    }

    const legalRows: BoardRowKey[] =
      def.row === 'any' ? ['front', 'back'] : [def.row];

    for (const row of legalRows) {
      const rowArr = state.board[botSeatId][row];
      if (rowArr.length >= effectiveRowLimit) continue;

      let score = def.power;
      if (apexIdsNeeded?.has(def.id)) {
        score += 5000;
      }

      if (def.effect === 'buff_row_all' || def.effect === 'shield_row_all') {
        score += rowArr.filter((c) => !c.faceDown).length * Math.max(1, def.effectValue || 1);
      } else if (def.effect === 'buff_row_top') {
        if (rowArr.some((c) => !c.faceDown)) score += def.effectValue || 2;
      } else if (def.effect === 'purify_row') {
        score += rowArr.filter((c) => !c.faceDown && (c.locked || c.permanentBonus < 0)).length * 2;
      } else if (def.effect === 'boost_per_element') {
        score +=
          rowArr.filter((c) => !c.faceDown && c.element === def.element).length *
          (def.effectValue || 1);
      } else if (def.effect === 'boost_per_tag') {
        const myTags = new Set((def.tags ?? []).map((t) => t.toLowerCase()));
        let tagMatches = 0;
        for (const r of ['front', 'back'] as BoardRowKey[]) {
          for (const ally of state.board[botSeatId][r]) {
            if (ally.faceDown) continue;
            const res = findCardInFactions(state.factionsSnapshot, ally.cardId, ally.factionId);
            if ((res?.card.tags ?? []).some((t) => myTags.has(t.toLowerCase()))) {
              tagMatches += 1;
            }
          }
        }
        score += tagMatches * (def.effectValue || 1);
      } else if (def.effect === 'damage_row_all') {
        score +=
          state.board[oppSeatId][row].filter((c) => !c.faceDown).length *
          (def.effectValue || 2);
      } else if (def.effect === 'scorch_highest') {
        const oppHasBig = (['front', 'back'] as BoardRowKey[]).some((r) =>
          state.board[oppSeatId][r].some(
            (c) => !c.faceDown && c.power + c.permanentBonus + c.revealBonus >= (def.effectValue || 8)
          )
        );
        score += oppHasBig ? 7 : 2;
      } else if (def.effect === 'execute_choose') {
        const threshold = def.effectValue || 1;
        const target = state.board[oppSeatId].front
          .concat(state.board[oppSeatId].back)
          .find((c) => c.uid === bestEnemyUid);
        const targetScore = target
          ? target.power + target.permanentBonus + target.revealBonus
          : 0;
        score += target && (threshold <= 1 || targetScore >= threshold) ? 8 : 3;
      } else if (def.effect === 'curse_transform') {
        const target = bestCurseTarget
          ? state.board[oppSeatId][bestCurseTarget.row].find(
              (card) => card.uid === bestCurseTarget.uid
            )
          : null;
        const targetDef = target
          ? findCardInFactions(
              state.factionsSnapshot,
              target.cardId,
              state.players[oppSeatId]?.factionId
            )?.card
          : null;
        const hasReplacement = Boolean(
          targetDef &&
            state.players[oppSeatId]?.deck.some((instance) => {
              const replacementDef = findCardInFactions(
                state.factionsSnapshot,
                instance.cardId,
                state.players[oppSeatId]?.factionId
              )?.card;
              return (
                replacementDef?.type === 'unit' &&
                replacementDef.power < targetDef.power
              );
            })
        );
        score += hasReplacement ? def.effectValue || 2 : 0;
      } else if (
        def.effect === 'damage_enemy_top' ||
        def.effect === 'damage_choose' ||
        def.effect === 'move_enemy_row' ||
        def.effect === 'lock_unit' ||
        def.effect === 'drain_choose' ||
        def.effect === 'steal_buff_choose' ||
        def.effect === 'banish_choose' ||
        def.effect === 'seize_unit_choose'
      ) {
        if (bestEnemyUid) {
          score += def.effectValue || 2;
        }
      } else if (def.effect === 'steal_hand_card') {
        score += (state.players[oppSeatId]?.hand.length ?? 0) > 0 ? (cosmic ? 95 : 5) : 1;
      } else if (def.effect === 'consume_ally_choose') {
        const allyToEat = rowArr.find((c) => !c.faceDown) ??
          state.board[botSeatId][row === 'front' ? 'back' : 'front'].find((c) => !c.faceDown);
        score += allyToEat ? Math.max(10, def.effectValue || 2) : -5;
      } else if (def.effect === 'devour_hand_choose') {
        score += bot.hand.length > 1 ? Math.max(25, def.effectValue || 2) : -5;
      } else if (def.effect === 'cosmic_nova') {
        const totalOpp =
          state.board[oppSeatId].front.filter((c) => !c.faceDown).length +
          state.board[oppSeatId].back.filter((c) => !c.faceDown).length;
        score += totalOpp * Math.max(10, def.effectValue || 3);
      } else if (def.effect === 'cosmic_ascend') {
        score += Math.max(30, def.effectValue || 4);
      } else if (def.effect === 'destroy_enemy_row') {
        const frontPow = state.board[oppSeatId].front
          .filter((c) => !c.faceDown)
          .reduce((a, c) => a + c.power + c.permanentBonus, 0);
        const backPow = state.board[oppSeatId].back
          .filter((c) => !c.faceDown)
          .reduce((a, c) => a + c.power + c.permanentBonus, 0);
        score += Math.max(frontPow, backPow);
      } else if (def.effect === 'swap_power_choose') {
        const target = state.board[oppSeatId].front
          .concat(state.board[oppSeatId].back)
          .find((c) => c.uid === bestEnemyUid);
        const targetScore = target
          ? target.power + target.permanentBonus + target.revealBonus
          : 0;
        if (targetScore > def.power) {
          score += (targetScore - def.power) * 1.5;
        } else {
          score -= 2;
        }
      } else if (def.effect === 'engine_neighbor') {
        if (rowArr.some((c) => !c.faceDown)) score += 3;
      } else if (def.effect === 'engine_damage') {
        score += 3;
      } else if (def.effect === 'stabilize_row') {
        const hasBloodmoon =
          state.board[botSeatId].weather[row]?.type === 'bloodmoon';
        if (state.config.mechanics.overload || hasBloodmoon) {
          score += Math.max(2, rowArr.filter((c) => !c.faceDown).length * 2);
        } else {
          score += 1;
        }
      } else if (def.effect === 'mark_bounty') {
        score += bestEnemyUid ? (def.effectValue || 1) + 2 : 0;
      } else if (def.effect === 'summon_graveyard') {
        const maxPow = def.effectValue || 5;
        const hasCandidate = bot.discardPile.some((inst) => {
          const r = findCardInFactions(state.factionsSnapshot, inst.cardId, bot.factionId);
          return r && r.card.type === 'unit' && r.card.power <= maxPow;
        });
        score += hasCandidate ? 5 : 2;
      } else if (def.effect === 'summon_any_graveyard') {
        const maxPow = def.effectValue || 8;
        const hasCandidate = state.turnOrder.some((sId) => {
          const p = state.players[sId];
          return Boolean(
            p?.discardPile.some((inst) => {
              const r = findCardInFactions(state.factionsSnapshot, inst.cardId, p.factionId);
              return r && r.card.type === 'unit' && r.card.power <= maxPow;
            })
          );
        });
        score += hasCandidate ? 6 : 2;
      } else if (def.effect === 'summon_deck') {
        const maxPow = def.effectValue > 0 ? def.effectValue : 99;
        const hasCandidate = bot.deck.some((inst) => {
          const r = findCardInFactions(state.factionsSnapshot, inst.cardId, bot.factionId);
          return r && r.card.type === 'unit' && r.card.power <= maxPow;
        });
        score += hasCandidate ? 6 : 2;
      } else if (def.effect === 'summon_faction_card') {
        const maxPow = def.effectValue || 8;
        const ownFac = state.factionsSnapshot[bot.factionId];
        const hasCandidate = Boolean(
          ownFac?.cards.some(
            (c) => c.type === 'unit' && c.id !== def.id && c.power <= maxPow
          )
        );
        score += hasCandidate ? 5 : 2;
      } else if (def.effect === 'clone_self') {
        score += rowArr.length < effectiveRowLimit ? (def.effectValue || def.power) : 2;
      } else if (def.effect === 'grant_tp_row') {
        score += (rowArr.filter((c) => !c.faceDown).length + 1) * (def.effectValue || 2);
      } else if (def.effect === 'berserk_self') {
        const oppCount = state.board[oppSeatId][row].filter((c) => !c.faceDown).length;
        score += Math.max(1, oppCount) * (def.effectValue || 2);
      } else if (def.effect === 'chronobreak') {
        // Hold Dimitri when opponent has no non-Rondina board yet; unleash huge score when opponent has units/buffs!
        const oppNonRondina = [
          ...state.board[oppSeatId].front,
          ...state.board[oppSeatId].back,
        ].filter((c) => !c.faceDown && c.factionId !== 'faction_rondina');
        if (oppNonRondina.length === 0) {
          score -= cosmic ? 600 : 25;
        } else {
          const buffWeight = oppNonRondina.reduce(
            (acc, c) =>
              acc +
              Math.max(0, c.permanentBonus) +
              (c.tempPower ?? 0) +
              (c.armor ?? 0),
            0
          );
          const timelineDepth = (state.chronoTimeline ?? []).filter(
            (s) => s.round === state.round
          ).length;
          score +=
            oppNonRondina.length * (cosmic ? 220 : 8) +
            Math.round(buffWeight * 0.5) +
            timelineDepth * (cosmic ? 40 : 2);
        }
      } else if (def.effect === 'clockwork_overdrive') {
        const allies = rowArr.filter((c) => !c.faceDown);
        const armorConvert = allies.reduce(
          (acc, c) => acc + Math.floor((c.armor ?? 0) * 0.5),
          0
        );
        score += (allies.length + 1) * (def.effectValue || 90) + armorConvert;
      } else if (def.effect === 'alchemical_transmute') {
        const alliesCount = rowArr.filter((c) => !c.faceDown).length + 1;
        score += bestEnemyUid
          ? (def.effectValue || 140) + alliesCount * Math.round((def.effectValue || 140) * 0.4)
          : 20;
      } else if (def.effect === 'cleaner_row_execute') {
        const threshold = def.effectValue > 0 ? def.effectValue : 700;
        let bestCleanSum = 0;
        for (const rk of ['front', 'back'] as BoardRowKey[]) {
          const sum = state.board[oppSeatId][rk]
            .filter((c) => !c.faceDown && c.power + c.permanentBonus < threshold)
            .reduce((acc, c) => acc + c.power + c.permanentBonus, 0);
          if (sum > bestCleanSum) bestCleanSum = sum;
        }
        score += bestCleanSum > 0 ? bestCleanSum : -(cosmic ? 250 : 8);
      } else if (def.effect === 'piercing_row_scorch') {
        const frontSum = state.board[oppSeatId].front
          .filter((c) => !c.faceDown)
          .reduce((a, c) => a + c.power + c.permanentBonus + (c.shield ? 100 : 0), 0);
        const backSum = state.board[oppSeatId].back
          .filter((c) => !c.faceDown)
          .reduce((a, c) => a + c.power + c.permanentBonus + (c.shield ? 100 : 0), 0);
        const bestSum = Math.max(frontSum, backSum);
        score += bestSum > 0 ? bestSum : -(cosmic ? 250 : 8);
      } else if (def.effect === 'lock_row_all' || def.effect === 'push_enemy_row') {
        const frontCnt = state.board[oppSeatId].front.filter((c) => !c.faceDown && !c.immune).length;
        const backCnt = state.board[oppSeatId].back.filter((c) => !c.faceDown && !c.immune).length;
        const bestCnt = Math.max(frontCnt, backCnt);
        score += bestCnt > 0 ? bestCnt * (cosmic ? 120 : 5) : -(cosmic ? 80 : 3);
      } else if (def.effect === 'swap_ally_row') {
        const otherRow: BoardRowKey = row === 'front' ? 'back' : 'front';
        const hasMatch = state.board[botSeatId][otherRow].some(
          (c) => !c.faceDown && c.element === def.element
        );
        score += hasMatch ? (cosmic ? 150 : 6) : (cosmic ? 40 : 2);
      } else if (def.effect.startsWith('weather_')) {
        score += 3;
      }

      if (def.extraSkills && def.extraSkills.length > 0) {
        score += def.extraSkills.filter((s) => s.effect !== 'none').length * (cosmic ? 70 : 3);
      }

      if (state.config.mechanics.link) {
        const last = rowArr[rowArr.length - 1];
        if (last && !last.faceDown) {
          const chain = getElementChain(last.element, def.element);
          if (chain) score += chain.bonus;
        }
      }

      if (state.config.mechanics.scars && state.board[botSeatId].scars[row]) {
        score += state.board[botSeatId].scars[row] === def.element ? 2 : 1;
      }

      if (state.config.mechanics.overload && !def.overloadImmune) {
        const rowNow = computeSeatTotal(
          state.board[botSeatId],
          state.arena,
          state.config.mechanics
        )[row].rawTotal;
        if (rowNow + def.power > (cosmic ? 450 : 18)) {
          score -= cosmic ? 75 : 3;
        }
      }

      if (isCasual) {
        score += (Math.random() - 0.5) * 3.5;
      }

      if (score > bestScore) {
        bestScore = score;
        const needsEnemyUnit =
          def.effect === 'damage_choose' ||
          def.effect === 'move_enemy_row' ||
          def.effect === 'lock_unit' ||
          def.effect === 'drain_choose' ||
          def.effect === 'mark_bounty' ||
          def.effect === 'execute_choose' ||
          def.effect === 'swap_power_choose' ||
          def.effect === 'steal_buff_choose' ||
          def.effect === 'banish_choose' ||
          def.effect === 'seize_unit_choose' ||
          def.effect === 'curse_transform' ||
          def.effect === 'scorch_highest';
        const botAllyTarget =
          def.effect === 'consume_ally_choose'
            ? (state.board[botSeatId].front.find(
                (c) => !c.faceDown && !isThereIsNoGodCard(c.cardId)
              ) ??
                state.board[botSeatId].back.find(
                  (c) => !c.faceDown && !isThereIsNoGodCard(c.cardId)
                ))
            : undefined;
        const botHandEat =
          def.effect === 'devour_hand_choose'
            ? bot.hand.find((c) => c.uid !== inst.uid)
            : undefined;
        const hitGoblin =
          goblinActive &&
          (!bestEnemyUid || (state.conquest?.goblinRaid?.bossHp ?? 99) <= (def.effectValue || 2) + 2) &&
          (def.effect === 'damage_choose' ||
            def.effect === 'damage_enemy_top' ||
            def.effect === 'drain_choose' ||
            def.effect === 'execute_choose' ||
            def.effect === 'destroy_enemy_row');
        const bestDestroyRow: BoardRowKey = (() => {
          if (def.effect === 'cleaner_row_execute') {
            const threshold = def.effectValue > 0 ? def.effectValue : 700;
            const frontSum = state.board[oppSeatId].front
              .filter((c) => !c.faceDown && c.power + c.permanentBonus < threshold)
              .reduce((a, c) => a + c.power + c.permanentBonus, 0);
            const backSum = state.board[oppSeatId].back
              .filter((c) => !c.faceDown && c.power + c.permanentBonus < threshold)
              .reduce((a, c) => a + c.power + c.permanentBonus, 0);
            return backSum > frontSum ? 'back' : 'front';
          }
          const frontSum = state.board[oppSeatId].front
            .filter((c) => !c.faceDown)
            .reduce((a, c) => a + c.power + c.permanentBonus, 0);
          const backSum = state.board[oppSeatId].back
            .filter((c) => !c.faceDown)
            .reduce((a, c) => a + c.power + c.permanentBonus, 0);
          return backSum > frontSum ? 'back' : 'front';
        })();
        const isEnemyRowSkill =
          def.effect === 'destroy_enemy_row' ||
          def.effect === 'piercing_row_scorch' ||
          def.effect === 'cleaner_row_execute' ||
          def.effect === 'lock_row_all' ||
          def.effect === 'push_enemy_row';
        bestAction = {
          cardUid: inst.uid,
          targetSeatId: botSeatId,
          targetRow: row,
          targetCardUid:
            def.effect === 'consume_ally_choose'
              ? botAllyTarget?.uid
              : def.effect === 'curse_transform'
                ? bestCurseTarget?.uid
              : !hitGoblin && needsEnemyUnit
                ? bestEnemyUid
                : undefined,
          targetUnitSeatId:
            def.effect === 'consume_ally_choose'
              ? botSeatId
              : !hitGoblin &&
                  (needsEnemyUnit ||
                    isEnemyRowSkill ||
                    def.effect === 'curse_transform' ||
                    def.effect === 'damage_row_all' ||
                    def.effect === 'steal_hand_card' ||
                    def.effect.startsWith('weather_'))
                ? oppSeatId
                : undefined,
          targetUnitRow:
            def.effect === 'curse_transform'
              ? bestCurseTarget?.row
              : !hitGoblin && isEnemyRowSkill
                ? bestDestroyRow
                : undefined,
          chosenCardUid: botHandEat?.uid,
          targetGoblin: hitGoblin || undefined,
        };
      }

      if (
        state.config.mechanics.phantom &&
        !bot.phantomUsedThisRound &&
        def.power >= (cosmic ? 200 : 6) &&
        score + 1 > bestScore
      ) {
        bestScore = score + 1;
        bestAction = {
          cardUid: inst.uid,
          targetSeatId: botSeatId,
          targetRow: row,
          faceDown: true,
          claim: 'strong',
        };
      }
    }
  }

  if (bestAction && (loopActive || !(allOpponentsPassed && bestScore < 0))) {
    const res = playCard(state, botSeatId, bestAction);
    if (!res.ok) {
      if (loopActive) {
        const fallbackInst = bot.hand.find((inst) => {
          const d = findCardInFactions(state.factionsSnapshot, inst.cardId, bot.factionId)?.card;
          return Boolean(d && d.type === 'unit' && d.effect !== 'spy_draw' && !isRitualOnlyCard(d) && !isThereIsNoGodCard(d));
        });
        if (fallbackInst) {
          const d = findCardInFactions(state.factionsSnapshot, fallbackInst.cardId, bot.factionId)!.card;
          const row: BoardRowKey = d.row === 'back' ? 'back' : 'front';
          const fbRes = playCard(state, botSeatId, {
            cardUid: fallbackInst.uid,
            targetSeatId: botSeatId,
            targetRow: row,
          });
          if (fbRes.ok) return;
        }
      }
      passTurn(state, botSeatId);
    }
  } else {
    passTurn(state, botSeatId);
  }
}
