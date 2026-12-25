import crypto from 'node:crypto';
import colyseusPkg, { type Client, type Delayed } from 'colyseus';
import {
  ARCHETYPE_REWARD_CARDS,
  CHAMPION_EQUIPMENT_CATALOG,
  CHAMPION_EXPEDITION_ITEMS,
  CHAMPION_ROLE_META,
  CHAMPION_RUNES,
  CHAMPION_RUN_PASSIVES,
  DEFAULT_EXPEDITION_CONFIG,
  EXPEDITION_EVENTS,
  MAX_EQUIPPED_GEAR_SLOTS,
  NODE_DISPLAY_META,
  buildChampionsRoster,
  buildEncountersFromFactions,
  buildEnemyTemplateFromVaultCard,
  clampVaultPower,
  computePlayerGearTotals,
  evaluateFormula,
  findRuneCombineRecipe,
  getBaseRuneId,
  getCardRuneSlotTier,
  getCardUpgradeMultiplier,
  getCraftedRuneMeta,
  getEffectiveCardCost,
  getEquipmentItem,
  getEquipmentSellPrice,
  getExpeditionItemMeta,
  getRuneTier,
  getUpgradedRuneId,
  inferCardComboColor,
  isBossOnlyVaultCard,
  resolveBattleArenaForEncounter,
  resolveRuneMeta,
  sanitizeExpeditionConfig,
  setCustomEquipmentCatalog,
  type AppliedGearStatsSnapshot,
  type CampfireActionKind,
  type CampfireFloorAction,
  type ChampionBattlePingEvent,
  type ChampionBattlePingKind,
  type ChampionBossPhaseEvent,
  type ChampionComboColor,
  type ChampionCombatLogEntry,
  type ChampionCombatVfxEvent,
  type ChampionCostType,
  type ChampionDamageType,
  type ChampionEmoteBroadcast,
  type ChampionEncounter,
  type ChampionEnemyInstance,
  type ChampionEnemyIntent,
  type ChampionEquipmentCategory,
  type ChampionEquipmentTier,
  type ChampionItemId,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRow,
  type ChampionRuneId,
  type ChampionSkillCard,
  type ChampionStatusInstance,
  type ChampionStatusKind,
  type ChampionUltimateCinematicEvent,
  type ChampionVfxKind,
  type ChampionsSoloSaveSnapshot,
  type DungeonEncounterPull,
  type DungeonEnemyPackState,
  type DungeonPoiKind,
  type ExpeditionBossPreview,
  type ExpeditionMerchantOffer,
  type ExpeditionNodeType,
  type ExpeditionPathChoice,
  type ExpeditionStageStats,
  type RandomIntFn,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { factionStore } from '../data/FactionStore.js';
import {
  hashRoomPassword,
  verifyRoomPassword,
  type RoomPasswordHash,
} from '../rooms/roomPassword.js';
import { championsConfigStore } from './ChampionsConfigStore.js';
import { DungeonManager } from './DungeonManager.js';

const { Room, ServerError } = colyseusPkg;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_CHANNEL = '$champions_room_codes';
const MAX_SEATS = 6;
const RECONNECT_GRACE_SECONDS = 180;

const serverRng: RandomIntFn = (min: number, max: number): number => {
  if (max <= min) return min;
  return crypto.randomInt(min, max + 1);
};

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET.charAt(crypto.randomInt(0, ROOM_CODE_ALPHABET.length));
  }
  return code;
}

function shuffleIds(list: string[]): string[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function addOrExtendStatus(
  statuses: ChampionStatusInstance[],
  kind: ChampionStatusKind,
  duration: number
): void {
  const dur = Math.max(1, Math.min(8, Math.round(duration || 2)));
  const existing = statuses.find((s) => s.kind === kind);
  if (existing) {
    existing.duration = Math.max(existing.duration, dur);
  } else {
    statuses.push({ kind, duration: dur });
  }
}

function hasStatus(statuses: ChampionStatusInstance[], kind: ChampionStatusKind): boolean {
  return statuses.some((s) => s.kind === kind && s.duration > 0);
}

function expandDeckFromSkillCards(cards: ChampionSkillCard[]): string[] {
  const deck: string[] = [];
  for (const card of cards) {
    const copies = Math.max(1, Math.min(5, Math.round(card.copiesInDeck ?? 1)));
    for (let i = 0; i < copies; i++) {
      deck.push(card.id);
    }
  }
  return deck;
}

export class ChampionsRoom extends Room {
  private roomState!: ChampionRoomState;
  private sessionToSeat = new Map<string, string>();
  private seatToSession = new Map<string, string>();
  private seatPlayerKeys = new Map<string, string>();
  private kickedPlayerKeys = new Set<string>();
  private pendingReconnections = new Map<
    string,
    ReturnType<ChampionsRoom['allowReconnection']>
  >();
  private disconnectTimers = new Map<string, Delayed>();
  private replacedSessions = new Set<string>();
  private spectatorSessions = new Set<string>();
  private turnTimer: Delayed | null = null;
  private dungeonManager = new DungeonManager();
  private dungeonTickTimer: Delayed | null = null;
  private dungeonPullTimer: Delayed | null = null;
  private pendingSoloSave: ChampionsSoloSaveSnapshot | null = null;
  private roomPasswordHash: RoomPasswordHash | null = null;
  private lastEmoteAt = new Map<string, number>();
  private lastActionAt = new Map<string, number>();
  private roundAttacksBySeat: Record<string, number> = {};
  private roundSpellsBySeat: Record<string, number> = {};
  private totalAttacksBySeat: Record<string, number> = {};
  private lifelineUsedSeats = new Set<string>();
  private guardianUsedSeats = new Set<string>();
  private roundFlameMilestones: Record<ChampionComboColor, Set<string>> = {
    green: new Set(),
    blue: new Set(),
    red: new Set(),
    purple: new Set(),
  };
  private roundResonanceFired = new Set<ChampionComboColor>();
  private seatCounter = 0;
  private ultimateSeq = 0;
  private staticCatalogSyncedSessions = new Set<string>();
  private dungeonTilesSentKeyBySession = new Map<string, string>();
  private lastMetadataSig = '';

  private clearTurnTimer(): void {
    if (this.turnTimer) {
      this.turnTimer.clear();
      this.turnTimer = null;
    }
    this.roomState.turnDeadlineAt = undefined;
  }

  private clearDungeonTimers(): void {
    if (this.dungeonTickTimer) {
      this.dungeonTickTimer.clear();
      this.dungeonTickTimer = null;
    }
    if (this.dungeonPullTimer) {
      this.dungeonPullTimer.clear();
      this.dungeonPullTimer = null;
    }
  }

  private isPlayerAtDungeonPoi(seatId: string | undefined, kind: DungeonPoiKind): boolean {
    if (!seatId || this.roomState.phase !== 'dungeon_explore') return false;
    return this.dungeonManager.isPlayerAtPoi(seatId, kind);
  }

  private startDungeonTickLoop(): void {
    this.clearDungeonTimers();
    if (this.roomState.phase !== 'dungeon_explore') return;
    const TICK_MS = 100;
    this.dungeonTickTimer = this.clock.setInterval(() => {
      if (this.roomState.phase !== 'dungeon_explore') {
        this.clearDungeonTimers();
        return;
      }
      const tick = this.dungeonManager.step(
        TICK_MS / 1000,
        this.roomState.players,
        (pull, pack) => {
          this.handleDungeonEncounterPull(pull, pack);
        },
        (trap, seatId, disarmed) => {
          const p = this.roomState.players[seatId];
          if (!p) return;
          if (disarmed) {
            p.gold += 25;
            const foundKey = crypto.randomInt(0, 100) < 55;
            if (foundKey) p.vaultKeys = (p.vaultKeys ?? 0) + 1;
            this.pushLog(
              `STEALTH · ${p.championName} berhasil menjinakkan jebakan ${trap.kind.toUpperCase()} (+25 Gold${foundKey ? ' & +1 Kunci Vault!' : ''})!`,
              'action'
            );
          } else if (trap.kind === 'spike') {
            const dmg = Math.max(120, Math.round(p.maxHp * 0.06));
            p.hp = Math.max(1, p.hp - dmg);
            this.pushLog(
              `JEBAKAN DURI! ${p.championName} terkena tusukan (-${dmg.toLocaleString('id-ID')} HP) & SLOW 5,5 detik!`,
              'enemy'
            );
          } else if (trap.kind === 'poison_vent') {
            const dmg = Math.max(90, Math.round(p.maxHp * 0.04));
            p.hp = Math.max(1, p.hp - dmg);
            addOrExtendStatus(p.statuses, 'poisoned', 2);
            this.pushLog(
              `JEBAKAN GAS RACUN! ${p.championName} terkena racun (-${dmg.toLocaleString('id-ID')} HP, Poisoned) & SLOW 5,5 detik!`,
              'enemy'
            );
          } else if (trap.kind === 'alarm') {
            this.pushLog(
              `JEBAKAN ALARM! ${p.championName} terkena SLOW 5,5 detik & musuh terdekat bergegas datang!`,
              'enemy'
            );
          }
          this.broadcastState();
        }
      );
      if (tick) {
        this.broadcast('DUNGEON_TICK', tick);
      }
    }, TICK_MS);
  }

  private enterDungeonFloor(
    encounter: ChampionEncounter,
    stageNum: number,
    nodeType: ExpeditionNodeType
  ): void {
    this.clearTurnTimer();
    this.clearDungeonTimers();
    const exp = this.roomState.expedition;
    if (!exp) return;

    exp.currentStage = stageNum;
    exp.currentNodeType = nodeType;
    exp.reward = undefined;
    exp.pathChoices = [];
    exp.readyToProceedSeats = {};
    exp.pendingAmbushElite = false;
    exp.forgeUsedBySeats = {};

    // Pre-populate floor POI contents so players can interact independently (Albion-style)
    exp.merchantOffers = this.populateMerchantOffers();
    exp.forgeRunes = this.pickRandomFrom(CHAMPION_RUNES, 3).map((r) => r.id);
    const safePool = CHAMPION_EXPEDITION_ITEMS.filter((it) => it.id !== 'phoenix_feather');
    exp.campfireConsumableId =
      safePool.length > 0
        ? safePool[crypto.randomInt(0, safePool.length)].id
        : 'potion_crimson';
    const evt = EXPEDITION_EVENTS[crypto.randomInt(0, EXPEDITION_EVENTS.length)];
    exp.activeEvent = {
      id: evt.id,
      title: evt.title,
      description: evt.description,
      choices: evt.choices.map((c) => ({ id: c.id, label: c.label, hint: c.hint })),
      resolvedBySeats: {},
    };

    for (const t of exp.timeline) {
      if (t.stage < stageNum) t.status = 'cleared';
      else if (t.stage === stageNum) {
        t.status = 'current';
        t.nodeType = nodeType;
        t.label = NODE_DISPLAY_META[nodeType].title;
      }
    }

    for (const sid of this.roomState.playerOrder) {
      const p = this.roomState.players[sid];
      if (p) {
        p.campfireActionDone = false;
        p.campfireUsedActions = [];
        p.endTurnReady = false;
      }
    }

    const cfg = championsConfigStore.getConfig();
    setCustomEquipmentCatalog(cfg.customEquipment);
    this.roomState.pixelSprites = cfg.pixelSprites ?? [];
    this.roomState.customEquipment = cfg.customEquipment ?? [];
    this.staticCatalogSyncedSessions.clear();
    this.dungeonTilesSentKeyBySession.clear();
    this.pruneCardCatalog();
    this.roomState.enemies = [];
    this.roomState.dungeon = this.dungeonManager.generateFloor({
      floorNumber: stageNum,
      totalFloors: exp.totalStages,
      nodeType,
      encounter,
      players: this.roomState.players,
      playerOrder: this.roomState.playerOrder,
      poiSprites: cfg.dungeonPoiSprites,
    });
    this.roomState.phase = 'dungeon_explore';
    this.pushLog(
      `Lantai ${stageNum}/${exp.totalStages} (${NODE_DISPLAY_META[nodeType].title}) terbuka — jelajahi dungeon, menyelinap, atau temukan Portal!`,
      'wave'
    );
    this.startDungeonTickLoop();
  }

  private handleDungeonEncounterPull(
    pull: DungeonEncounterPull,
    pack: DungeonEnemyPackState
  ): void {
    this.clearDungeonTimers();
    this.broadcast('DUNGEON_ENCOUNTER_PULL', pull);
    this.broadcastState();

    this.dungeonPullTimer = this.clock.setTimeout(() => {
      this.dungeonPullTimer = null;
      const exp = this.roomState.expedition;
      if (!exp || this.roomState.phase !== 'dungeon_explore') return;
      const { encounters } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
      if (!enc) return;

      this.setupStageBattle(enc, exp.currentStage, pack.nodeType);

      if (pull.mode === 'ambush') {
        for (const sid of this.roomState.playerOrder) {
          const p = this.roomState.players[sid];
          if (p && !p.downed) {
            p.energy = Math.min(10, p.energy + 1);
          }
        }
        for (const en of this.roomState.enemies) {
          if (!en.defeated) {
            addOrExtendStatus(en.statuses, 'vulnerable', pull.dualBackstab ? 2 : 1);
            if (pull.dualBackstab) {
              addOrExtendStatus(en.statuses, 'marked', 2);
              if ((en.breakShield ?? 0) > 1) {
                en.breakShield = Math.max(1, (en.breakShield ?? 0) - 2);
              }
            }
          }
        }
        this.pushLog(
          pull.dualBackstab
            ? `✦ DUAL BACKSTAB! ${pull.caughtPlayerName} & rekan stealth menyergap ${pull.enemyName} (+1 Energy, -2 Break Shield, Vulnerable & Marked)!`
            : `AMBUSH! ${pull.caughtPlayerName} menyergap ${pull.enemyName} dari belakang — Party mendapat +1 Energy & musuh terkena Vulnerable!`,
          'wave'
        );
      } else if (pull.mode === 'caught') {
        const reasonLabel =
          pull.caughtReason === 'behind'
            ? 'dari belakang'
            : pull.caughtReason === 'lunge'
              ? 'dengan terjangan mendadak'
              : 'dari arah tak terlihat';
        this.pushLog(
          `DISERGAP! ${pull.enemyName} menyergap ${pull.caughtPlayerName} ${reasonLabel} — ${pull.caughtPlayerName} terkena STUN & BLEEDING, musuh langsung menyerang!`,
          'enemy'
        );
        // Mark caught player as stunned + bleeding and auto-end their stunned turn
        const caughtPlayer = this.roomState.players[pull.caughtSeatId];
        if (caughtPlayer && !caughtPlayer.downed) {
          addOrExtendStatus(caughtPlayer.statuses, 'stunned', 1);
          addOrExtendStatus(caughtPlayer.statuses, 'bleeding', 2);
          caughtPlayer.endTurnReady = true;
          caughtPlayer.lastActionText = 'DISERGAP! STUN + BLEED';
        }
        // Broadcast battle state FIRST so client mounts BattleStage cleanly,
        // then fire the enemy ambush attack after 600ms so animations play visibly and auto-end the stunned turn!
        this.broadcastState();
        this.clock.setTimeout(() => {
          if (this.roomState.phase !== 'battle') return;
          this.runEnemyTurn();
          this.broadcastState();
        }, 600);
        return;
      } else if (pull.mode === 'normal') {
        this.pushLog(
          `PERTEMPURAN! ${pull.caughtPlayerName} berhadapan langsung dengan ${pull.enemyName} — giliran Party dimulai!`,
          'wave'
        );
      } else {
        this.pushLog(
          `BOSS ENCOUNTER! ${pull.caughtPlayerName} memicu pertarungan melawan ${pull.enemyName}!`,
          'wave'
        );
      }

      this.broadcastState();
    }, 850);
  }

  private scheduleTurnTimer(): void {
    this.clearTurnTimer();
    const secs = this.roomState.turnTimerSeconds ?? 0;
    if (secs <= 0) return;
    const connectedCount = this.roomState.playerOrder.filter(
      (id) => this.roomState.players[id]?.connected
    ).length;
    const inActivePhase =
      this.roomState.phase === 'battle' || this.isNodePhase();
    if (!inActivePhase || connectedCount < 2) return;

    this.roomState.turnDeadlineAt = Date.now() + secs * 1000;
    this.turnTimer = this.clock.setTimeout(() => {
      this.turnTimer = null;
      this.roomState.turnDeadlineAt = undefined;
      this.handleTurnTimeout();
    }, secs * 1000);
  }

  private handleTurnTimeout(): void {
    if (this.roomState.phase === 'battle') {
      const livingConnected = this.roomState.playerOrder
        .map((id) => this.roomState.players[id])
        .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed && p.connected));
      if (livingConnected.length > 0 && !livingConnected.every((p) => p.endTurnReady)) {
        this.pushLog('Waktu giliran habis — sistem melanjutkan giliran musuh!', 'system');
        for (const p of livingConnected) {
          p.endTurnReady = true;
        }
        this.runEnemyTurn();
        this.scheduleTurnTimer();
        this.broadcastState();
      }
      return;
    }
    if (this.isNodePhase() && this.roomState.expedition) {
      const exp = this.roomState.expedition;
      if (!exp.readyToProceedSeats) exp.readyToProceedSeats = {};
      for (const sid of this.roomState.playerOrder) {
        const p = this.roomState.players[sid];
        if (!p || !p.connected) continue;
        if (this.roomState.phase === 'event' && exp.activeEvent) {
          if (!exp.activeEvent.resolvedBySeats) exp.activeEvent.resolvedBySeats = {};
          if (!exp.activeEvent.resolvedBySeats[sid]) {
            exp.activeEvent.resolvedBySeats[sid] = 'Otomatis dilewati (waktu habis).';
          }
        }
        exp.readyToProceedSeats[sid] = true;
      }
      this.pushLog('Waktu tunggu tahap habis — seluruh pemain ditandai siap!', 'system');
      this.broadcastState();
    }
  }

  private tryInterruptBossCharge(
    enemy: ChampionEnemyInstance,
    actorSeatId: string,
    reason: string
  ): void {
    if (!enemy.chargingSkill || enemy.defeated) return;
    enemy.chargingSkill = undefined;
    const staggerDmg = Math.max(500, Math.round(enemy.maxHp * 0.1));
    enemy.hp = Math.max(0, enemy.hp - staggerDmg);
    addOrExtendStatus(enemy.statuses, 'vulnerable', 2);
    addOrExtendStatus(enemy.statuses, 'stunned', 1);
    enemy.lastActionText = `INTERRUPT! -${staggerDmg.toLocaleString('id-ID')}`;
    this.currentStageStats.totalDamageDealt += staggerDmg;
    this.recordSeatStat(this.currentStageStats.damageBySeats, actorSeatId, staggerDmg);
    if (enemy.hp <= 0) {
      enemy.defeated = true;
      enemy.lastActionText = 'INTERRUPT! TUMBANG!';
    }
    this.pushVfx({
      actorSide: 'hero',
      actorId: actorSeatId,
      targetSide: 'enemy',
      targetIds: [enemy.instanceId],
      kind: 'ultimate',
      label: 'INTERRUPT!',
      damageType: 'true',
      value: staggerDmg,
      statusApplied: 'stunned',
    });
    this.pushLog(
      `INTERRUPT! Jurus Charge ${enemy.name} gagal (${reason}) — terkena ${staggerDmg.toLocaleString('id-ID')} True Damage, Vulnerable & Stun!`,
      'action'
    );
  }

  private resetRoundFlameTracking(): void {
    this.roundAttacksBySeat = {};
    this.roundSpellsBySeat = {};
    this.roundResonanceFired.clear();
    this.roundFlameMilestones = {
      green: new Set(),
      blue: new Set(),
      red: new Set(),
      purple: new Set(),
    };
  }

  private emptyAppliedGearSnapshot(): AppliedGearStatsSnapshot {
    return {
      maxHpFlat: 0,
      armorFlat: 0,
      magicResistFlat: 0,
      critChancePct: 0,
      critDamagePct: 0,
      lifestealPct: 0,
      bonusEnergy: 0,
    };
  }

  private syncPlayerGearStats(player: ChampionPlayerState): void {
    const { stats } = computePlayerGearTotals(player.equippedGearIds);
    const prev = player.appliedGearStats ?? this.emptyAppliedGearSnapshot();

    const dHp = stats.maxHpFlat - prev.maxHpFlat;
    player.maxHp = Math.max(500, player.maxHp + dHp);
    if (!player.downed) {
      if (dHp > 0) {
        player.hp = Math.min(player.maxHp, player.hp + dHp);
      } else {
        player.hp = Math.max(1, Math.min(player.hp, player.maxHp));
      }
    }

    player.armor = Math.max(0, player.armor + (stats.armorFlat - prev.armorFlat));
    player.magicResist = Math.max(
      0,
      (player.magicResist ?? 0) + (stats.magicResistFlat - prev.magicResistFlat)
    );
    player.critChancePct = Math.max(
      0,
      (player.critChancePct ?? 0) + (stats.critChancePct - prev.critChancePct)
    );
    player.critMultiplier = Math.max(
      1.2,
      Number(
        ((player.critMultiplier ?? 1.5) + (stats.critDamagePct - prev.critDamagePct) / 100).toFixed(
          2
        )
      )
    );
    player.lifestealPct = Math.max(
      0,
      (player.lifestealPct ?? 0) + (stats.lifestealPct - prev.lifestealPct)
    );
    const dEn = stats.bonusEnergy - prev.bonusEnergy;
    player.maxEnergy = Math.max(2, Math.min(10, player.maxEnergy + dEn));
    player.energy = Math.min(player.maxEnergy + 4, Math.max(0, player.energy));

    player.appliedGearStats = {
      maxHpFlat: stats.maxHpFlat,
      armorFlat: stats.armorFlat,
      magicResistFlat: stats.magicResistFlat,
      critChancePct: stats.critChancePct,
      critDamagePct: stats.critDamagePct,
      lifestealPct: stats.lifestealPct,
      bonusEnergy: stats.bonusEnergy,
    };
  }

  private getPartyAuraBonus(): { pct: number; startBlock: number } {
    let bestPct = 0;
    for (const sid of this.roomState.playerOrder) {
      const p = this.roomState.players[sid];
      if (!p || p.downed) continue;
      const val = computePlayerGearTotals(p.equippedGearIds).passives.party_aura?.value ?? 0;
      if (val > bestPct) bestPct = val;
    }
    return { pct: bestPct, startBlock: bestPct * 40 };
  }

  private pickEquipmentIdsForStage(
    stage: number,
    totalStages: number,
    count: number,
    categories?: ChampionEquipmentCategory[]
  ): string[] {
    const progress = stage / Math.max(1, totalStages);
    const allowedTiers: ChampionEquipmentTier[] =
      progress < 0.34
        ? ['common', 'rare']
        : progress < 0.68
          ? ['rare', 'epic']
          : ['epic', 'legendary'];
    const pool = categories
      ? categories.map((cat) => {
          const matches = CHAMPION_EQUIPMENT_CATALOG.filter(
            (it) => it.category === cat && allowedTiers.includes(it.tier)
          );
          return matches[crypto.randomInt(0, matches.length)]?.id;
        })
      : [];
    if (categories) {
      return pool.filter((id): id is string => Boolean(id));
    }
    const candidates = CHAMPION_EQUIPMENT_CATALOG.filter((it) =>
      allowedTiers.includes(it.tier)
    );
    return this.pickRandomFrom(candidates, count).map((it) => it.id);
  }

  private getAscensionLevel(): number {
    return Math.max(0, Math.min(10, Math.round(this.roomState.ascensionLevel ?? 0)));
  }

  private logRoom(event: string, details?: Record<string, unknown>): void {
    const code = this.roomState?.roomCode ?? this.roomId ?? '?';
    const extra = details
      ? ' ' +
        Object.entries(details)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(' ')
      : '';
    console.log(`[Champions][${code}] ${event}${extra}`);
  }

  private resolveUniquePlayerName(rawName: string): string {
    const base = rawName.trim().slice(0, 24) || 'Pemain';
    const existing = new Set(
      Object.values(this.roomState.players).map((p) =>
        p.playerName.trim().toLowerCase()
      )
    );
    if (!existing.has(base.toLowerCase())) return base;
    for (let idx = 2; idx <= 20; idx++) {
      const candidate = `${base.slice(0, 20)} (${idx})`;
      if (!existing.has(candidate.toLowerCase())) return candidate;
    }
    return `${base.slice(0, 18)} (${crypto.randomInt(10, 99)})`;
  }

  private checkActionRateLimit(seatId: string, minGapMs = 100): boolean {
    const now = Date.now();
    const prev = this.lastActionAt.get(seatId) ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastActionAt.set(seatId, now);
    return true;
  }

  private socketRuneOnCard(
    card: ChampionSkillCard,
    runeId: ChampionRuneId
  ): { ok: true } | { ok: false; error: string } {
    const cur = Array.isArray(card.runes) ? card.runes : [];
    const tierInfo = getCardRuneSlotTier(card);
    if (cur.length >= tierInfo.maxSlots) {
      return {
        ok: false,
        error: `Kartu ${tierInfo.label} ini maksimal ${tierInfo.maxSlots} Rune (penuh). Pilih kartu lain atau simpan ke Tas.`,
      };
    }
    const newBase = getBaseRuneId(runeId);
    if (cur.some((existing) => getBaseRuneId(existing) === newBase)) {
      return {
        ok: false,
        error: 'Rune dengan jenis yang sama sudah terpasang di kartu ini.',
      };
    }
    card.runes = [...cur, runeId];
    return { ok: true };
  }
  private logCounter = 0;
  private vfxSeq = 0;
  private recentEnemyCardIds: string[] = [];
  private phoenixUsedSeats = new Set<string>();
  private roundCardsPlayedBySeat: Record<string, number> = {};
  private firstAttackDoneBySeat = new Set<string>();

  private getPlayerBlockCap(player: ChampionPlayerState): number {
    return Math.max(1500, Math.round(player.maxHp * 0.45));
  }

  private addPlayerBlock(player: ChampionPlayerState, rawAmt: number): number {
    if (rawAmt <= 0) return 0;
    const cap = this.getPlayerBlockCap(player);
    const prev = player.block;
    player.block = Math.min(cap, prev + Math.round(rawAmt));
    return Math.max(0, player.block - prev);
  }

  private pickVariedFactionTemplates(
    encounter: ChampionEncounter,
    stage: number,
    totalStages: number,
    nodeType: ExpeditionNodeType,
    midThreshold: number,
    lateThreshold: number
  ): { templates: ChampionEncounter['waves'][number]['enemies']; label: string } | null {
    if (!encounter.factionId) return null;
    const faction = factionStore.getFactions().find((f) => f.id === encounter.factionId);
    if (!faction) return null;

    const allUnits = faction.cards.filter(
      (c) => c.type === 'unit' && !isBossOnlyVaultCard(c)
    );
    if (allUnits.length < 3) return null;

    const finalBossCardId = encounter.finalBossTemplate?.cardId;
    const recentSet = new Set(this.recentEnemyCardIds);

    const pickFromPool = (
      primaryPool: typeof allUnits,
      count: number,
      excludeIds: Set<string>
    ) => {
      const eligible = primaryPool.filter((c) => !excludeIds.has(c.id));
      const fresh = eligible.filter((c) => !recentSet.has(c.id));
      const src = fresh.length >= count ? fresh : eligible;
      return this.pickRandomFrom(src, count);
    };

    if (nodeType === 'boss' || stage >= totalStages) {
      const bossTpl = encounter.finalBossTemplate;
      const escortPool = allUnits.filter((c) => c.id !== bossTpl?.cardId);
      const escorts = pickFromPool(escortPool, 2, new Set(bossTpl?.cardId ? [bossTpl.cardId] : []));
      const escortTpls = escorts.map((c) =>
        buildEnemyTemplateFromVaultCard(c, 'escort', c.row === 'back' ? 'back' : 'front')
      );
      return {
        templates: bossTpl ? [bossTpl, ...escortTpls] : escortTpls,
        label: `Final Boss · ${bossTpl?.name ?? faction.authorName}`,
      };
    }

    if (nodeType === 'late_boss') {
      const bossTpl = encounter.lateBossTemplate;
      const exclude = new Set<string>();
      if (finalBossCardId) exclude.add(finalBossCardId);
      if (bossTpl?.cardId) exclude.add(bossTpl.cardId);
      const highEscorts = allUnits.filter(
        (c) => c.rarity === 'epic' || c.rarity === 'legendary' || c.rarity === 'rare'
      );
      const escorts = pickFromPool(
        highEscorts.length >= 2 ? highEscorts : allUnits,
        2,
        exclude
      );
      const escortTpls = escorts.map((c) =>
        buildEnemyTemplateFromVaultCard(c, 'escort', c.row === 'back' ? 'back' : 'front')
      );
      return {
        templates: bossTpl ? [bossTpl, ...escortTpls] : escortTpls,
        label: `Late-Boss Wilayah · ${bossTpl?.name ?? 'Legendary'}`,
      };
    }

    if (nodeType === 'mid_boss') {
      const bossTpl = encounter.midBossTemplate;
      const exclude = new Set<string>();
      if (finalBossCardId) exclude.add(finalBossCardId);
      if (bossTpl?.cardId) exclude.add(bossTpl.cardId);
      const midEscorts = allUnits.filter(
        (c) => c.rarity === 'common' || c.rarity === 'rare' || c.rarity === 'epic'
      );
      const escorts = pickFromPool(
        midEscorts.length >= 2 ? midEscorts : allUnits,
        2,
        exclude
      );
      const escortTpls = escorts.map((c) =>
        buildEnemyTemplateFromVaultCard(c, 'wave2', c.row === 'back' ? 'back' : 'front')
      );
      return {
        templates: bossTpl ? [bossTpl, ...escortTpls] : escortTpls,
        label: `Mid-Boss Wilayah · ${bossTpl?.name ?? 'Epic'}`,
      };
    }

    if (nodeType === 'elite') {
      const eliteLeads = allUnits.filter(
        (c) => c.id !== finalBossCardId && (c.rarity === 'epic' || c.rarity === 'legendary')
      );
      const lead = pickFromPool(
        eliteLeads.length > 0 ? eliteLeads : allUnits.filter((c) => c.id !== finalBossCardId),
        1,
        new Set()
      )[0];
      const exclude = new Set<string>();
      if (finalBossCardId) exclude.add(finalBossCardId);
      if (lead) exclude.add(lead.id);
      const escorts = pickFromPool(allUnits, 2, exclude);
      const templates = [
        ...(lead ? [buildEnemyTemplateFromVaultCard(lead, 'wave2', 'front')] : []),
        ...escorts.map((c) =>
          buildEnemyTemplateFromVaultCard(c, 'wave2', c.row === 'back' ? 'back' : 'front')
        ),
      ];
      return { templates, label: `Barisan Elite ${faction.authorName}` };
    }

    // Standard varied stage battles from the faction's full unit roster
    const excludeFinal = new Set<string>(finalBossCardId ? [finalBossCardId] : []);
    let tier: 'wave1' | 'wave2' | 'escort' = 'wave1';
    let pool = allUnits.filter((c) => c.rarity === 'common' || c.rarity === 'rare' || c.rarity === 'epic');
    let count = stage <= 2 ? 2 : 3;
    let label = `Patroli ${faction.authorName}`;

    if (stage > lateThreshold) {
      tier = 'escort';
      pool = allUnits.filter((c) => c.rarity === 'epic' || c.rarity === 'legendary' || c.rarity === 'mythic');
      count = 3;
      label = `Garda Puncak ${faction.authorName}`;
    } else if (stage > midThreshold) {
      tier = 'wave2';
      pool = allUnits.filter((c) => c.rarity === 'rare' || c.rarity === 'epic' || c.rarity === 'legendary');
      count = 3;
      label = `Pasukan Inti ${faction.authorName}`;
    }

    const picked = pickFromPool(pool.length >= count ? pool : allUnits, count, excludeFinal);
    if (picked.length === 0) return null;

    const templates = picked.map((c, idx) =>
      buildEnemyTemplateFromVaultCard(
        c,
        tier,
        idx === 0 ? 'front' : c.row === 'back' ? 'back' : 'front'
      )
    );
    return { templates, label };
  }
  private currentStageStats: ExpeditionStageStats = {
    stage: 1,
    nodeType: 'battle',
    roundsTaken: 1,
    enemiesDefeated: 0,
    cardsPlayed: 0,
    totalDamageDealt: 0,
    highestHit: 0,
    totalBlockGained: 0,
    totalHealingDone: 0,
    damageBySeats: {},
    blockBySeats: {},
    healBySeats: {},
  };

  private resetStageStats(stage: number, nodeType: ExpeditionNodeType): void {
    this.currentStageStats = {
      stage,
      nodeType,
      roundsTaken: 1,
      enemiesDefeated: 0,
      cardsPlayed: 0,
      totalDamageDealt: 0,
      highestHit: 0,
      totalBlockGained: 0,
      totalHealingDone: 0,
      damageBySeats: {},
      blockBySeats: {},
      healBySeats: {},
    };
  }

  private recordSeatStat(
    map: Record<string, number>,
    seatId: string,
    delta: number
  ): void {
    if (delta <= 0) return;
    map[seatId] = (map[seatId] ?? 0) + delta;
  }

  private isNodePhase(): boolean {
    return (
      this.roomState.phase === 'reward' ||
      this.roomState.phase === 'campfire' ||
      this.roomState.phase === 'merchant' ||
      this.roomState.phase === 'rune_forge' ||
      this.roomState.phase === 'event'
    );
  }

  private markSeatNodeReady(seatId: string): void {
    const exp = this.roomState.expedition;
    if (!exp) return;
    if (!exp.readyToProceedSeats) exp.readyToProceedSeats = {};
    exp.readyToProceedSeats[seatId] = true;
  }

  private addItemToPlayer(
    player: ChampionPlayerState,
    itemId: ChampionItemId,
    qty = 1
  ): void {
    if (!player.items) player.items = [];
    const existing = player.items.find((it) => it.itemId === itemId);
    if (existing) {
      existing.quantity += qty;
    } else {
      player.items.push({ itemId, quantity: qty });
    }
  }

  private addRuneToPlayerBag(
    player: ChampionPlayerState,
    runeId: ChampionRuneId
  ): void {
    if (!player.runeInventory) player.runeInventory = [];
    player.runeInventory.push(runeId);
  }

  private syncRewardSeatReady(seatId: string): void {
    const reward = this.roomState.expedition?.reward;
    if (!reward) return;
    const cardDone =
      reward.cardChoices.length === 0 || Boolean(reward.claimedCardBySeats[seatId]);
    const runeDone =
      reward.runeChoices.length === 0 || Boolean(reward.claimedRuneBySeats[seatId]);
    const passiveDone =
      reward.passiveChoices.length === 0 || Boolean(reward.claimedPassiveBySeats[seatId]);
    if (cardDone && runeDone && passiveDone) {
      this.markSeatNodeReady(seatId);
    }
  }

  private dungeonInteractCooldowns = new Map<string, number>();

  private isDungeonInteractThrottled(seatId: string, cooldownMs = 450): boolean {
    const now = Date.now();
    const prev = this.dungeonInteractCooldowns.get(seatId) ?? 0;
    if (now - prev < cooldownMs) return true;
    this.dungeonInteractCooldowns.set(seatId, now);
    return false;
  }

  private getRosterAndEncounters(): {
    roster: ResolvedChampion[];
    encounters: ChampionEncounter[];
    defaultBattleBgUrl: string;
  } {
    const factions = factionStore.getFactions();
    const config = championsConfigStore.getConfig();
    const roster = buildChampionsRoster(factions, config).filter((c) => c.enabled);
    const encounters = buildEncountersFromFactions(factions, config);
    return {
      roster,
      encounters,
      defaultBattleBgUrl: config.defaultBattleBgUrl ?? '',
    };
  }

  private pushLog(
    text: string,
    kind: ChampionCombatLogEntry['kind'] = 'system'
  ): void {
    this.logCounter += 1;
    this.roomState.combatLog.push({
      id: `clog_${this.logCounter}`,
      round: this.roomState.round,
      wave: this.roomState.waveIndex + 1,
      text,
      kind,
    });
    if (this.roomState.combatLog.length > 60) {
      this.roomState.combatLog = this.roomState.combatLog.slice(-60);
    }
  }

  private pushVfx(
    ev: Omit<ChampionCombatVfxEvent, 'id' | 'seq' | 'createdAt'>
  ): void {
    this.vfxSeq += 1;
    if (!this.roomState.vfxEvents) {
      this.roomState.vfxEvents = [];
    }
    this.roomState.vfxEvents.push({
      ...ev,
      id: `cvfx_${this.vfxSeq}`,
      seq: this.vfxSeq,
      createdAt: Date.now(),
    });
    if (this.roomState.vfxEvents.length > 24) {
      this.roomState.vfxEvents = this.roomState.vfxEvents.slice(-24);
    }
  }

  private pruneCardCatalog(): void {
    const keepIds = new Set<string>();
    for (const p of Object.values(this.roomState.players)) {
      for (const id of p.deckCardIds) keepIds.add(id);
      for (const id of p.hand) keepIds.add(id);
      for (const id of p.drawPile) keepIds.add(id);
      for (const id of p.discardPile) keepIds.add(id);
      for (const id of p.burnedPile ?? []) keepIds.add(id);
    }
    const exp = this.roomState.expedition;
    if (exp) {
      for (const offer of exp.merchantOffers ?? []) {
        if (offer.cardId) keepIds.add(offer.cardId);
      }
      for (const cid of exp.reward?.cardChoices ?? []) {
        keepIds.add(cid);
      }
    }
    for (const key of Object.keys(this.roomState.cardCatalog)) {
      if (!keepIds.has(key)) {
        delete this.roomState.cardCatalog[key];
      }
    }
  }

  private async syncMetadata(): Promise<void> {
    const host = this.roomState.players[this.roomState.hostSeatId];
    const hostName = host?.playerName ?? 'Pemain';
    const playerCount = this.roomState.playerOrder.length;
    const hasPassword = Boolean(this.roomPasswordHash);
    const asc = this.getAscensionLevel();
    const sig = `${this.roomState.roomCode}|${hostName}|${this.roomState.encounterName}|${this.roomState.phase}|${playerCount}|${hasPassword}|${asc}`;
    if (sig === this.lastMetadataSig) return;
    this.lastMetadataSig = sig;
    await this.setMetadata({
      roomCode: this.roomState.roomCode,
      hostName,
      encounterName: this.roomState.encounterName,
      phase: this.roomState.phase,
      playerCount,
      maxClients: MAX_SEATS,
      hasPassword,
      ascensionLevel: asc,
    });
  }

  private broadcastState(): void {
    this.roomState.updatedAt = Date.now();
    this.roomState.spectatorCount = this.spectatorSessions.size;
    const activeSessions = new Set(this.clients.map((c) => c.sessionId));
    for (const sid of this.staticCatalogSyncedSessions) {
      if (!activeSessions.has(sid)) this.staticCatalogSyncedSessions.delete(sid);
    }
    for (const sid of this.dungeonTilesSentKeyBySession.keys()) {
      if (!activeSessions.has(sid)) this.dungeonTilesSentKeyBySession.delete(sid);
    }

    const d = this.roomState.dungeon;
    const dungeonKey = d ? `${d.floorNumber}_${d.seed}` : '';

    for (const client of this.clients) {
      const viewerId = this.spectatorSessions.has(client.sessionId)
        ? 'spectator'
        : this.sessionToSeat.get(client.sessionId) ?? '';

      const alreadyHasStatic = this.staticCatalogSyncedSessions.has(client.sessionId);
      if (!alreadyHasStatic) {
        this.staticCatalogSyncedSessions.add(client.sessionId);
      }

      let dungeonPayload = d;
      if (d) {
        const sentKey = this.dungeonTilesSentKeyBySession.get(client.sessionId);
        if (sentKey === dungeonKey) {
          // Omit heavy static tilemap string after first send on this floor; client preserves cached tiles
          dungeonPayload = { ...d, tiles: '' };
        } else {
          this.dungeonTilesSentKeyBySession.set(client.sessionId, dungeonKey);
        }
      }

      client.send('champions:state', {
        ...this.roomState,
        pixelSprites: alreadyHasStatic ? undefined : this.roomState.pixelSprites,
        customEquipment: alreadyHasStatic ? undefined : this.roomState.customEquipment,
        dungeon: dungeonPayload,
        viewerSeatId: viewerId,
      });
    }
    void this.syncMetadata();
  }

  private sendError(client: Client, error: string): void {
    client.send('champions:error', { error });
  }

  private hasRunPassive(player: ChampionPlayerState, passiveId: string): boolean {
    return Array.isArray(player.runPassiveIds) && player.runPassiveIds.includes(passiveId);
  }

  private cloneCardIntoRunCatalog(
    seatId: string,
    card: ChampionSkillCard
  ): string {
    const uid = `run_${seatId}_${card.id}_${Date.now().toString(36)}_${crypto.randomInt(100, 999)}`;
    this.roomState.cardCatalog[uid] = {
      ...structuredClone(card),
      id: uid,
      upgradeLevel: card.upgradeLevel ?? 0,
      runes: [...(card.runes ?? [])],
    };
    return uid;
  }

  private registerChampionCards(champ: ResolvedChampion): void {
    for (const sc of champ.skillCards) {
      this.roomState.cardCatalog[sc.id] = sc;
    }
  }

  private applyChampionToPlayer(
    player: ChampionPlayerState,
    champ: ResolvedChampion
  ): void {
    this.registerChampionCards(champ);
    player.championCardId = champ.cardId;
    player.championName = champ.name;
    player.factionName = champ.factionName;
    player.rarity = champ.rarity;
    player.role = champ.role;
    player.subRole = champ.subRole;
    player.element = champ.element;
    player.artUrl = champ.artUrl;
    player.pixelSpriteId = champ.pixelSpriteId;
    player.attackRange = champ.attackRange;
    player.row = champ.preferredRow;
    player.allowRowSwap = champ.allowRowSwap;
    player.maxHp = champ.maxHp;
    player.hp = champ.maxHp;
    player.armor = champ.armor;
    player.magicResist = champ.magicResist;
    player.physicalAttack = champ.physicalAttack;
    player.magicPower = champ.magicPower;
    player.block = 0;
    player.maxEnergy = champ.maxEnergy;
    player.energy = champ.maxEnergy;
    player.attackBonusPct = champ.attackBonusPct;
    player.defenseBonusPct = champ.defenseBonusPct;
    player.critChancePct = champ.critChancePct;
    player.critMultiplier = champ.critMultiplier;
    player.lifestealPct = champ.lifestealPct;
    player.deckCardIds = expandDeckFromSkillCards(champ.skillCards);
    player.gold = DEFAULT_EXPEDITION_CONFIG.startingGold;
    player.essence = 1;
    player.poisonStacks = 0;
    const cfgNow = championsConfigStore.getConfig();
    const ultAllowed =
      cfgNow.enableRageUltimate !== false && champ.rageUltimate?.enabled !== false;
    player.rage = 0;
    player.maxRage = ultAllowed ? (champ.rageUltimate?.rageCost ?? 100) : 100;
    player.ultimateCooldown = 0;
    player.rageUltimate = ultAllowed ? champ.rageUltimate : undefined;
    player.comboColor = null;
    player.comboPoints = 0;
    player.runPassiveIds = [];
    player.passiveName = champ.passiveName;
    player.passiveDesc = champ.passiveDesc;
    player.burnedPile = [];
    player.campfireActionDone = false;
    player.campfireUsedActions = [];
  }

  private drawPlayerCards(
    player: ChampionPlayerState,
    count: number,
    maxHandOverride?: number
  ): void {
    const baseMax = maxHandOverride ?? this.roomState.expedition?.config.maxHandSize ?? 10;
    const handLimit = baseMax + (this.hasRunPassive(player, 'infinite_hand') ? 2 : 0);
    for (let i = 0; i < count; i++) {
      if (player.hand.length >= handLimit) break;
      if (player.drawPile.length === 0) {
        if (player.discardPile.length === 0) break;
        player.drawPile = shuffleIds(player.discardPile);
        player.discardPile = [];
      }
      const next = player.drawPile.pop();
      if (next) player.hand.push(next);
    }
  }

  private setupStageBattle(
    encounter: ChampionEncounter,
    stage: number,
    nodeType: ExpeditionNodeType
  ): void {
    const cfg = sanitizeExpeditionConfig(encounter.expeditionConfig);
    const totalStages = this.roomState.expedition?.totalStages ?? cfg.totalStages;
    const waves = encounter.waves;
    const midThreshold = cfg.midBossStage ?? Math.round(totalStages * 0.5);
    const lateThreshold = cfg.lateBossStage ?? Math.round(totalStages * 0.77);

    let chosenTemplates: ChampionEncounter['waves'][number]['enemies'] = [];
    let waveLabel = 'Pertempuran';

    const varied = this.pickVariedFactionTemplates(
      encounter,
      stage,
      totalStages,
      nodeType,
      midThreshold,
      lateThreshold
    );

    if (varied && varied.templates.length > 0) {
      chosenTemplates = varied.templates;
      waveLabel = varied.label;
    } else if (nodeType === 'boss' || stage >= totalStages) {
      const finalWave = waves[Math.max(0, waves.length - 1)];
      if (encounter.finalBossTemplate) {
        const escorts = (finalWave?.enemies ?? [])
          .filter((e) => e.id !== encounter.finalBossTemplate?.id)
          .slice(0, 2);
        chosenTemplates = [encounter.finalBossTemplate, ...escorts];
      } else {
        chosenTemplates = finalWave?.enemies ?? [];
      }
      waveLabel = finalWave?.name ?? 'Pertempuran Boss Final';
    } else if (nodeType === 'late_boss') {
      const w2 = waves[Math.min(waves.length - 1, 1)] ?? waves[0];
      const w1 = waves[0];
      const escorts = (w2?.enemies ?? w1?.enemies ?? [])
        .filter((e) => e.id !== encounter.lateBossTemplate?.id && !e.isBoss)
        .slice(0, 2);
      const bossTpl = encounter.lateBossTemplate ?? w2?.enemies[0] ?? w1?.enemies[0];
      chosenTemplates = bossTpl ? [bossTpl, ...escorts] : escorts;
      waveLabel = `Late-Boss Wilayah · ${bossTpl?.name ?? 'Legendary'}`;
    } else if (nodeType === 'mid_boss') {
      const w1 = waves[0];
      const w2 = waves[Math.min(waves.length - 1, 1)] ?? w1;
      const escorts = (w1?.enemies ?? [])
        .filter((e) => e.id !== encounter.midBossTemplate?.id && !e.isBoss)
        .slice(0, 2);
      const bossTpl = encounter.midBossTemplate ?? w2?.enemies[0] ?? w1?.enemies[0];
      chosenTemplates = bossTpl ? [bossTpl, ...escorts] : escorts;
      waveLabel = `Mid-Boss Wilayah · ${bossTpl?.name ?? 'Epic'}`;
    } else if (nodeType === 'elite') {
      const waveIdx = stage > midThreshold && waves.length > 1 ? 1 : Math.min(waves.length - 1, 1);
      chosenTemplates = waves[waveIdx]?.enemies ?? waves[0]?.enemies ?? [];
      waveLabel = `Barisan Elite · ${waves[waveIdx]?.name ?? 'Elit'}`;
    } else if (stage > lateThreshold && waves.length > 1) {
      const nonBoss = [
        ...(waves[1]?.enemies ?? []),
        ...(waves[2]?.enemies ?? []).filter((e) => !e.isBoss),
      ];
      chosenTemplates = (nonBoss.length > 0 ? nonBoss : waves[1]?.enemies ?? waves[0]?.enemies ?? []).slice(0, 3);
      waveLabel = 'Garda Puncak Wilayah';
    } else if (stage > midThreshold && waves.length > 1) {
      chosenTemplates = waves[1]?.enemies ?? waves[0]?.enemies ?? [];
      waveLabel = waves[1]?.name ?? 'Barisan Tengah Wilayah';
    } else {
      chosenTemplates = waves[0]?.enemies ?? [];
      waveLabel = waves[0]?.name ?? 'Garda Awal';
    }

    this.roomState.waveIndex = stage - 1;
    this.roomState.totalWaves = totalStages;
    this.roomState.phase = 'battle';
    this.roomState.round = 1;
    this.phoenixUsedSeats.clear();
    this.lifelineUsedSeats.clear();
    this.guardianUsedSeats.clear();
    this.roundCardsPlayedBySeat = {};
    this.roundSpellsBySeat = {};
    this.firstAttackDoneBySeat.clear();
    this.resetStageStats(stage, nodeType);

    const ascLvl = this.getAscensionLevel();
    const partyCount = Math.max(1, this.roomState.playerOrder.length);
    const totalGearEquipped = this.roomState.playerOrder.reduce((sum, sid) => {
      return sum + (this.roomState.players[sid]?.equippedGearIds?.length ?? 0);
    }, 0);
    const avgEquipped = totalGearEquipped / partyCount;
    const progress = stage / Math.max(1, totalStages);

    const partyScale = 1 + (partyCount - 1) * 0.68;
    const depthScale = 1.25 + progress * 2.15 + Math.pow(progress, 2) * 1.15;
    const gearHpAdapt = 1 + avgEquipped * 0.06;
    const ascHpMult = 1 + ascLvl * 0.1;
    const ascAtkMult = 1 + ascLvl * 0.08;
    const nodeHpMult =
      (nodeType === 'boss'
        ? 1.4
        : nodeType === 'late_boss'
          ? 1.32
          : nodeType === 'mid_boss'
            ? 1.24
            : nodeType === 'elite'
              ? 1.48
              : 1.0) * ascHpMult;

    const atkScale =
      (1.08 + progress * 1.1 + Math.pow(progress, 2) * 0.42) *
      (1 + (partyCount - 1) * 0.24) *
      (nodeType === 'boss'
        ? 1.32
        : nodeType === 'late_boss'
          ? 1.24
          : nodeType === 'mid_boss'
            ? 1.18
            : nodeType === 'elite'
              ? 1.22
              : 1.0) *
      ascAtkMult *
      (1 + avgEquipped * 0.04);

    this.roomState.enemies = chosenTemplates.map((tpl, idx) => {
      const scaledHp = Math.max(
        2200,
        Math.round(tpl.maxHp * partyScale * depthScale * nodeHpMult * gearHpAdapt)
      );
      const rawPattern =
        tpl.intentPattern && tpl.intentPattern.length > 0
          ? tpl.intentPattern
          : [{ kind: 'attack' as const, label: 'Serangan', value: 1400, formula: '1050 + 1d8 * 70' }];
      const pattern: ChampionEnemyIntent[] = rawPattern.map((it) => {
        const scaledVal = Math.max(150, Math.round(it.value * atkScale));
        if (it.kind === 'defend') {
          return { ...it, value: scaledVal };
        }
        return {
          ...it,
          value: scaledVal,
          formula: `${Math.round(scaledVal * 0.85)} + 1d8 * ${Math.max(25, Math.round(scaledVal * 0.04))}`,
        };
      });
      const isBossUnit =
        tpl.isBoss ||
        nodeType === 'mid_boss' ||
        nodeType === 'late_boss' ||
        nodeType === 'boss';
      const displayName =
        nodeType === 'elite' && !tpl.isBoss && idx === 0
          ? `${tpl.name} [ELITE]`
          : nodeType === 'mid_boss' && idx === 0
            ? `${tpl.name} [MID-BOSS]`
            : nodeType === 'late_boss' && idx === 0
              ? `${tpl.name} [LATE-BOSS]`
              : tpl.name;
      const initIdx = pattern.length > 1 ? idx % pattern.length : 0;
      const pickedCardId = tpl.cardId;
      if (pickedCardId) {
        this.recentEnemyCardIds.push(pickedCardId);
      }

      // Equip MOBA gear on enemies based on stage progression & tier
      const isEliteFlag = nodeType === 'elite' && idx === 0;
      const isBossFlag = isBossUnit && idx === 0;
      const targetGearCount = isBossFlag
        ? Math.min(6, 2 + Math.floor(stage / 5))
        : isEliteFlag
          ? Math.min(4, 1 + Math.floor(stage / 6))
          : stage >= 4
            ? Math.min(3, Math.floor(stage / 6))
            : 0;
      const enemyGearIds: string[] = [];
      if (targetGearCount > 0) {
        const pool: string[] = isBossFlag
          ? ['eq_def_36', 'eq_atk_39', 'eq_mag_43', 'eq_atk_67', 'eq_def_59', 'eq_atk_56']
          : isEliteFlag
            ? ['eq_atk_39', 'eq_def_36', 'eq_mag_43', 'eq_atk_20', 'eq_def_34']
            : stage >= 12
              ? ['eq_atk_39', 'eq_mag_43', 'eq_def_36', 'eq_atk_19']
              : ['eq_atk_01', 'eq_atk_04', 'eq_atk_16', 'eq_def_34'];
        for (let gi = 0; gi < targetGearCount; gi++) {
          const picked = pool[(stage + idx + gi) % pool.length];
          if (picked && !enemyGearIds.includes(picked)) {
            enemyGearIds.push(picked);
          }
        }
      }
      const enemyGearTotals = computePlayerGearTotals(enemyGearIds);
      const gearHp = scaledHp + enemyGearTotals.stats.maxHpFlat;
      const baseEnemyArmor = Math.round(
        tpl.armor * (nodeType === 'elite' || isBossUnit ? 1.22 : 1.08) * (1 + progress * 0.95)
      );
      const baseEnemyMres = Math.round(
        (tpl.magicResist ?? tpl.armor * 0.7) *
          (nodeType === 'elite' || isBossUnit ? 1.22 : 1.08) *
          (1 + progress * 0.95)
      );

      const computedMaxBossPhases = isBossFlag
        ? encounter.difficulty === 'nightmare'
          ? 4
          : nodeType === 'late_boss' || nodeType === 'boss'
            ? 3
            : 2
        : undefined;

      const computedMaxBreak = isBossFlag
        ? nodeType === 'boss'
          ? 8
          : nodeType === 'late_boss'
            ? 6
            : 5
        : undefined;
      const breakWeakPool: ChampionDamageType[][] = [
        ['physical', 'magic'],
        ['magic', 'true'],
        ['physical', 'true'],
      ];
      const computedWeaknesses = isBossFlag
        ? breakWeakPool[stage % breakWeakPool.length]
        : undefined;

      return {
        instanceId: `en_s${stage}_${idx}_${tpl.id}`,
        templateId: tpl.id,
        name: displayName,
        title: tpl.title,
        rarity: tpl.rarity,
        row: tpl.row,
        hp: gearHp,
        maxHp: gearHp,
        armor: baseEnemyArmor + enemyGearTotals.stats.armorFlat,
        magicResist: baseEnemyMres + enemyGearTotals.stats.magicResistFlat,
        block: enemyGearTotals.stats.startBlockFlat,
        artUrl: tpl.artUrl,
        pixelSpriteId: tpl.pixelSpriteId,
        attackRange: tpl.attackRange ?? (tpl.row === 'front' ? 'melee' : 'ranged'),
        isBoss: isBossFlag ? true : tpl.isBoss,
        ...(isBossFlag
          ? {
              bossPhase: 1,
              maxBossPhases: computedMaxBossPhases,
              breakShield: computedMaxBreak,
              maxBreakShield: computedMaxBreak,
              breakWeaknesses: computedWeaknesses,
              brokenRounds: 0,
            }
          : {}),
        defeated: false,
        intentIndex: initIdx,
        intent: pattern[initIdx],
        intentPattern: pattern,
        statuses: [],
        damageBuffPct: Math.round(
          Math.max(enemyGearTotals.stats.attackPct, enemyGearTotals.stats.magicPct) * 0.35
        ),
        equippedGearIds: enemyGearIds,
      };
    });

    if (this.recentEnemyCardIds.length > 6) {
      this.recentEnemyCardIds = this.recentEnemyCardIds.slice(-6);
    }

    const { defaultBattleBgUrl } = this.getRosterAndEncounters();
    this.roomState.battleBgUrl = encounter.battleBgUrl || defaultBattleBgUrl || '';
    this.roomState.battleArena = resolveBattleArenaForEncounter(
      championsConfigStore.getConfig(),
      encounter,
      this.roomState.dungeon?.biome
    );

    for (const seatId of this.roomState.playerOrder) {
      const player = this.roomState.players[seatId];
      if (!player) continue;

      if (player.downed) {
        player.endTurnReady = true;
        continue;
      }

      const gearTotals = computePlayerGearTotals(player.equippedGearIds);
      const auraBonus = this.getPartyAuraBonus();
      player.block = 0;
      if (partyCount >= 2) {
        this.addPlayerBlock(player, (partyCount - 1) * 300);
      }
      if (gearTotals.stats.startBlockFlat + auraBonus.startBlock > 0) {
        this.addPlayerBlock(player, gearTotals.stats.startBlockFlat + auraBonus.startBlock);
      }
      player.statuses = [];
      player.burnedPile = [];
      player.drawPile = shuffleIds(player.deckCardIds);
      player.hand = [];
      player.discardPile = [];
      player.energy = player.maxEnergy;
      player.essence =
        1 +
        (partyCount >= 2 ? 1 : 0) +
        (this.hasRunPassive(player, 'terramancer_core') ? 2 : 0) +
        gearTotals.stats.bonusEssencePerTurn;
      player.poisonStacks = this.hasRunPassive(player, 'venom_blood') ? 5 : 0;
      player.comboColor = null;
      player.comboPoints = 0;
      player.endTurnReady = false;
      player.lastActionText = undefined;
      this.drawPlayerCards(
        player,
        cfg.initialHandSize + gearTotals.stats.bonusDrawFirstTurn,
        cfg.maxHandSize
      );

      const startMult =
        (CHAMPION_ROLE_META[player.role]?.startRoundBlockMult ?? 0) +
        (player.subRole === 'tank' && player.role !== 'tank' ? 0.5 : 0);
      if (startMult > 0) {
        this.addPlayerBlock(player, Math.round(player.armor * startMult));
      }
      if (this.hasRunPassive(player, 'thorned_bulwark')) {
        addOrExtendStatus(player.statuses, 'thorns', 3);
      }
      if (this.hasRunPassive(player, 'shadow_cloak')) {
        addOrExtendStatus(player.statuses, 'stealth', 1);
      }
      if (player.role === 'tank') {
        addOrExtendStatus(player.statuses, 'taunt', 2);
      }
    }

    this.totalAttacksBySeat = {};
    this.resetRoundFlameTracking();
    this.scheduleTurnTimer();

    const partyHasFrostAura = this.roomState.playerOrder.some((sid) => {
      const p = this.roomState.players[sid];
      return p && !p.downed && this.hasRunPassive(p, 'frostbite_aura');
    });
    if (partyHasFrostAura) {
      for (const en of this.roomState.enemies) {
        if (!en.defeated) addOrExtendStatus(en.statuses, 'frozen', 2);
      }
      this.pushLog('Aura Beku membekukan seluruh musuh di awal pertempuran!', 'status');
    }

    const nodeLabel = NODE_DISPLAY_META[nodeType]?.title ?? 'Pertempuran';
    this.pushLog(
      `Stage ${stage}/${totalStages} (${nodeLabel}): ${waveLabel}!`,
      'wave'
    );
    this.logRoom('stage_started', {
      stage,
      totalStages,
      nodeType,
      enemies: this.roomState.enemies.length,
    });
  }

  private startExpeditionRun(encounter: ChampionEncounter): void {
    const cfg = sanitizeExpeditionConfig(encounter.expeditionConfig);
    const { roster } = this.getRosterAndEncounters();
    this.recentEnemyCardIds = [];

    const timeline = Array.from({ length: cfg.totalStages }, (_, idx) => {
      const stageNum = idx + 1;
      let nodeType: ExpeditionNodeType = 'battle';
      let label = `Stage ${stageNum}`;
      if (stageNum === cfg.totalStages) {
        nodeType = 'boss';
        label = 'Final Boss (Mythic)';
      } else if (cfg.lateBossStage && stageNum === cfg.lateBossStage) {
        nodeType = 'late_boss';
        label = 'Late-Boss (Legendary)';
      } else if (cfg.midBossStage && stageNum === cfg.midBossStage) {
        nodeType = 'mid_boss';
        label = 'Mid-Boss (Epic)';
      }
      return {
        stage: stageNum,
        nodeType,
        label,
        status: stageNum === 1 ? ('current' as const) : ('upcoming' as const),
      };
    });

    const fallbackFinal =
      encounter.finalBossTemplate ??
      encounter.waves[encounter.waves.length - 1]?.enemies[0];
    const toPreview = (
      stage: number | undefined,
      tpl: ChampionEncounter['midBossTemplate']
    ): ExpeditionBossPreview | undefined => {
      if (!stage || !tpl) return undefined;
      return {
        stage,
        name: tpl.name,
        rarity: tpl.rarity,
        artUrl: tpl.artUrl,
        title: tpl.title,
        maxHp: tpl.maxHp,
      };
    };

    this.roomState.expedition = {
      totalStages: cfg.totalStages,
      currentStage: 1,
      currentNodeType: 'battle',
      config: cfg,
      timeline,
      pathChoices: [],
      merchantOffers: [],
      forgeRunes: [],
      forgeUsedBySeats: {},
      readyToProceedSeats: {},
      pendingAmbushElite: false,
      bossPreviews: {
        midBoss: toPreview(cfg.midBossStage, encounter.midBossTemplate),
        lateBoss: toPreview(cfg.lateBossStage, encounter.lateBossTemplate),
        finalBoss: toPreview(cfg.totalStages, fallbackFinal),
      },
    };

    const partyCount = Math.max(1, this.roomState.playerOrder.length);
    for (const seatId of this.roomState.playerOrder) {
      const player = this.roomState.players[seatId];
      if (!player) continue;
      const champ = roster.find((c) => c.cardId === player.championCardId);
      if (champ) {
        this.applyChampionToPlayer(player, champ);
        // Convert starting deck into per-player editable run cards so upgrades/runes never collide
        player.deckCardIds = player.deckCardIds.map((cid) => {
          const baseCard = this.roomState.cardCatalog[cid] ?? champ.skillCards[0];
          return this.cloneCardIntoRunCatalog(seatId, baseCard);
        });
      }
      if (partyCount >= 2) {
        player.maxHp = Math.round(
          player.maxHp * (1 + Math.min(0.3, (partyCount - 1) * 0.1))
        );
        player.attackBonusPct += Math.min(24, (partyCount - 1) * 8);
      } else {
        player.maxHp = Math.round(player.maxHp * 1.12);
      }
      const ascLvl = this.getAscensionLevel();
      if (ascLvl >= 3) {
        const hpMult = Math.max(0.7, 1 - (ascLvl - 2) * 0.03);
        player.maxHp = Math.max(1000, Math.round(player.maxHp * hpMult));
      }
      player.hp = player.maxHp;
      player.downed = false;
      player.gold = cfg.startingGold;
      player.rage = 25;
      player.maxRage = player.rageUltimate?.rageCost ?? 100;
      player.ultimateCooldown = 0;
      player.runPassiveIds = [];
      player.runeInventory = [];
      player.items = [{ itemId: 'potion_crimson', quantity: 1 }];
      player.equippedGearIds = [];
      player.gearInventoryIds = [];
      player.appliedGearStats = this.emptyAppliedGearSnapshot();
      player.campfireActionDone = false;
      player.campfireUsedActions = [];
    }

    this.enterDungeonFloor(encounter, 1, 'battle');
  }

  private getPoolOfCrossChampionCards(excludeOwnedIds: Set<string>): ChampionSkillCard[] {
    const { roster } = this.getRosterAndEncounters();
    const defaultArtForCategory = (cat: ChampionSkillCard['category']): string => {
      if (cat === 'defend') return '/uploads/art/1797411102466_shield.webp';
      if (cat === 'attack') return '/uploads/art/1797410775024_slash.webp';
      return '/uploads/art/1797411408615_Ascend.webp';
    };
    const pool: ChampionSkillCard[] = ARCHETYPE_REWARD_CARDS.map((c) => ({
      ...c,
      artUrl: c.artUrl || defaultArtForCategory(c.category),
    }));
    for (const ch of roster) {
      for (const sc of ch.skillCards) {
        if (!sc.isPowerCard) {
          pool.push({
            ...sc,
            artUrl: sc.artUrl || ch.artUrl || defaultArtForCategory(sc.category),
            sourceChampionName: ch.name,
          });
        }
      }
    }
    const filtered = pool.filter((c) => !excludeOwnedIds.has(c.id));
    return filtered.length >= 3 ? filtered : pool;
  }

  private pickRandomFrom<T>(arr: T[], count: number): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy.slice(0, count);
  }

  private buildThreeRandomPaths(
    nextStage: number,
    prevNodeType: ExpeditionNodeType
  ): ExpeditionPathChoice[] {
    const exp = this.roomState.expedition;
    const cfg = exp?.config ?? DEFAULT_EXPEDITION_CONFIG;
    const totalStages = exp?.totalStages ?? cfg.totalStages;

    const makeChoice = (
      lane: 'left' | 'center' | 'right',
      nodeType: ExpeditionNodeType
    ): ExpeditionPathChoice => {
      const meta = NODE_DISPLAY_META[nodeType];
      return {
        id: `path_${nextStage}_${lane}_${nodeType}`,
        lane,
        nodeType,
        title: meta.title,
        subtitle: meta.subtitle,
        dangerLevel: meta.dangerLevel,
        rewardHint: meta.rewardHint,
      };
    };

    if (nextStage >= totalStages) {
      return [
        makeChoice('left', 'boss'),
        makeChoice('center', 'boss'),
        makeChoice('right', 'boss'),
      ];
    }

    if (cfg.lateBossStage && nextStage === cfg.lateBossStage) {
      return [
        makeChoice('left', 'late_boss'),
        makeChoice('center', 'late_boss'),
        makeChoice('right', 'late_boss'),
      ];
    }

    if (cfg.midBossStage && nextStage === cfg.midBossStage) {
      return [
        makeChoice('left', 'mid_boss'),
        makeChoice('center', 'mid_boss'),
        makeChoice('right', 'mid_boss'),
      ];
    }

    // Guarantee breathing room right before Mid-Boss / Late-Boss / Final Boss
    if (
      nextStage === totalStages - 1 ||
      (cfg.lateBossStage && nextStage === cfg.lateBossStage - 1) ||
      (cfg.midBossStage && nextStage === cfg.midBossStage - 1)
    ) {
      return [
        makeChoice('left', 'campfire'),
        makeChoice('center', 'merchant'),
        makeChoice('right', 'rune_forge'),
      ];
    }

    const wasSafe =
      prevNodeType === 'campfire' ||
      prevNodeType === 'merchant' ||
      prevNodeType === 'rune_forge';

    const rollNode = (allowSafe: boolean, allowEvent: boolean): ExpeditionNodeType => {
      const roll = crypto.randomInt(0, 100);
      if (allowSafe && roll < cfg.safeZoneChancePct) {
        const safeOpts: ExpeditionNodeType[] = ['campfire', 'merchant', 'rune_forge'];
        return safeOpts[crypto.randomInt(0, safeOpts.length)];
      }
      if (allowEvent && roll < cfg.safeZoneChancePct + cfg.eventChancePct) {
        return 'event';
      }
      if (roll >= 100 - cfg.eliteChancePct && nextStage >= 3) {
        return 'elite';
      }
      return 'battle';
    };

    const used = new Set<ExpeditionNodeType>();
    const pickDistinct = (preferCombat = false): ExpeditionNodeType => {
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = preferCombat
          ? crypto.randomInt(0, 100) < cfg.eliteChancePct && nextStage >= 3
            ? 'elite'
            : 'battle'
          : rollNode(!wasSafe, true);
        if (!used.has(candidate)) {
          used.add(candidate);
          return candidate;
        }
      }
      const fallbackPool: ExpeditionNodeType[] = ['battle', 'event', 'elite', 'campfire', 'merchant'];
      for (const fb of fallbackPool) {
        if (!used.has(fb)) {
          used.add(fb);
          return fb;
        }
      }
      return 'battle';
    };

    // Always ensure at least 1 combat/event route and varied options
    const left = pickDistinct(true);
    const center = pickDistinct(false);
    const right = pickDistinct(false);

    return [
      makeChoice('left', left),
      makeChoice('center', center),
      makeChoice('right', right),
    ];
  }

  private populateMerchantOffers(): ExpeditionMerchantOffer[] {
    const pool = this.getPoolOfCrossChampionCards(new Set());
    const chosenCards = this.pickRandomFrom(pool, 2);
    const chosenRune = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
    const nonPhoenixItems = CHAMPION_EXPEDITION_ITEMS.filter(
      (it) => it.id !== 'phoenix_feather'
    );
    const chosenItem = this.pickRandomFrom(nonPhoenixItems, 1)[0];
    const chosenPassive = this.pickRandomFrom(CHAMPION_RUN_PASSIVES, 1)[0];
    const priceScale = 1 + this.getAscensionLevel() * 0.05;
    const scalePrice = (base: number) => Math.round(base * priceScale);

    const offers: ExpeditionMerchantOffer[] = [];
    chosenCards.forEach((sc, idx) => {
      const catKey = `shop_card_${Date.now().toString(36)}_${idx}`;
      this.roomState.cardCatalog[catKey] = { ...structuredClone(sc), id: catKey };
      offers.push({
        id: `m_card_${idx}`,
        kind: 'card',
        title: sc.name,
        description: `${sc.sourceChampionName ? `[${sc.sourceChampionName}] ` : ''}${sc.description}`,
        price: scalePrice(sc.costType && sc.costType !== 'mana' ? 190 : 160),
        cardId: catKey,
        soldToSeats: [],
      });
    });

    if (chosenRune) {
      offers.push({
        id: 'm_rune_0',
        kind: 'rune',
        title: `Rune: ${chosenRune.name}`,
        description: chosenRune.description,
        price: scalePrice(Math.round((chosenRune.price * 2.6) / 10) * 10),
        runeId: chosenRune.id,
        soldToSeats: [],
      });
    }

    if (chosenItem) {
      offers.push({
        id: 'm_item_0',
        kind: 'item',
        title: chosenItem.name,
        description: chosenItem.description,
        price: scalePrice(Math.round((chosenItem.price * 2.6) / 10) * 10),
        itemId: chosenItem.id,
        soldToSeats: [],
      });
    }

    if (chosenPassive) {
      offers.push({
        id: 'm_passive_0',
        kind: 'passive',
        title: `Passive: ${chosenPassive.name}`,
        description: chosenPassive.description,
        price: scalePrice(350),
        passiveId: chosenPassive.id,
        soldToSeats: [],
      });
    }

    offers.push({
      id: 'm_purge_0',
      kind: 'remove_card',
      title: 'Remove 1 Card from Deck',
      description: 'Rampingkan dek agar kombo kartu andalan makin cepat muncul.',
      price: scalePrice(150),
      soldToSeats: [],
    });

    const phoenixMeta = getExpeditionItemMeta('phoenix_feather');
    offers.push({
      id: 'm_phoenix_feather',
      kind: 'item',
      title: phoenixMeta?.name ?? 'Phoenix Feather',
      description:
        phoenixMeta?.description ??
        'Bangkitkan 1 Champion yang tumbang (50% HP + Blessed & Shielded).',
      price: 1500,
      itemId: 'phoenix_feather',
      unlimited: true,
      soldToSeats: [],
    });

    return offers;
  }

  private getFormulaVars(
    player: ChampionPlayerState,
    champ?: ResolvedChampion,
    xVal = 1
  ): Record<string, number> {
    const pwr = clampVaultPower(champ?.power);
    return {
      PWR: pwr,
      ARM: player.armor,
      ARMOR: player.armor,
      MRES: player.magicResist,
      ATK: player.physicalAttack,
      MAG: player.magicPower,
      HP: player.hp,
      MAX_HP: player.maxHp,
      BLK: player.block,
      WAVE: (this.roomState.expedition?.currentStage ?? this.roomState.waveIndex + 1),
      X: xVal,
      STR: pwr,
      AGI: pwr,
      VIT: pwr,
      INT: pwr,
      WIS: pwr,
      CHA: pwr,
      LCK: pwr,
      LEVEL: 1,
      WEAPON_BONUS: 0,
      MODIFIER: 0,
      BONUS: pwr,
    };
  }

  private applyDamageToEnemy(
    enemy: ChampionEnemyInstance,
    rawDamage: number,
    isCrit = false,
    damageType: ChampionDamageType = 'physical',
    ignoreArmorBlockPct = 0
  ): number {
    if (enemy.defeated) return 0;
    let dmg = Math.max(0, Math.round(rawDamage));
    if (hasStatus(enemy.statuses, 'vulnerable')) {
      dmg = Math.round(dmg * 1.25);
    }
    if (hasStatus(enemy.statuses, 'marked')) {
      dmg = Math.round(dmg * 1.35);
    }
    if (hasStatus(enemy.statuses, 'enraged')) {
      dmg = Math.round(dmg * 1.2);
    }
    // Octopath Break Bonus: BROKEN enemies take +50% amplified damage!
    if ((enemy.brokenRounds ?? 0) > 0) {
      dmg = Math.round(dmg * 1.5);
    }

    const ignoreClamped = Math.max(0, Math.min(1, ignoreArmorBlockPct));
    const pierceBlockPart = ignoreClamped > 0 ? Math.round(dmg * ignoreClamped) : 0;
    const blockablePart = Math.max(0, dmg - pierceBlockPart);

    const blockAbsorbed = Math.min(enemy.block, blockablePart);
    enemy.block -= blockAbsorbed;
    dmg = Math.max(0, blockablePart - blockAbsorbed) + pierceBlockPart;

    if (dmg > 0) {
      if (damageType === 'physical') {
        const effArmor = Math.floor(enemy.armor * (1 - ignoreClamped));
        dmg = Math.max(1, dmg - Math.floor(effArmor * 0.45));
      } else if (damageType === 'magic') {
        const rawMres = enemy.magicResist ?? Math.round(enemy.armor * 0.7);
        const effMres = Math.floor(rawMres * (1 - ignoreClamped));
        dmg = Math.max(1, dmg - Math.floor(effMres * 0.45));
      }
      enemy.hp = Math.max(0, enemy.hp - dmg);
    }

    if (enemy.chargingSkill && blockAbsorbed > 0 && enemy.block <= 0 && enemy.hp > 0) {
      this.tryInterruptBossCharge(
        enemy,
        this.roomState.playerOrder[0] ?? '',
        'Perisai Charge Hancur'
      );
    }

    // Octopath Break Shield Point decrement on matching weakness or True damage
    if (
      enemy.hp > 0 &&
      (enemy.maxBreakShield ?? 0) > 0 &&
      (enemy.brokenRounds ?? 0) <= 0 &&
      (enemy.breakShield ?? 0) > 0 &&
      dmg > 0 &&
      (damageType === 'true' || enemy.breakWeaknesses?.includes(damageType))
    ) {
      enemy.breakShield = Math.max(0, (enemy.breakShield ?? 0) - 1);
      if (enemy.breakShield === 0) {
        enemy.brokenRounds = 1;
        addOrExtendStatus(enemy.statuses, 'stunned', 1);
        addOrExtendStatus(enemy.statuses, 'vulnerable', 2);
        if (enemy.chargingSkill) {
          this.tryInterruptBossCharge(
            enemy,
            this.roomState.playerOrder[0] ?? '',
            'BREAK! Perisai Hancur'
          );
        }
        this.pushLog(
          `✦ BREAK! Perisai ${enemy.name} hancur — Stun 1 giliran & +50% Damage masuk!`,
          'wave'
        );
      }
    }

    const typeTag =
      damageType === 'true' ? ' [TRUE]' : damageType === 'magic' ? ' [MAG]' : ' [PHY]';
    if (enemy.hp <= 0) {
      enemy.defeated = true;
      enemy.lastActionText = `${isCrit ? 'CRIT! TUMBANG!' : 'TUMBANG!'}${typeTag}`;
    } else {
      enemy.lastActionText =
        dmg > 0
          ? `${isCrit ? 'CRIT! ' : ''}-${dmg.toLocaleString('id-ID')}${typeTag}`
          : `TERTAHAN (${blockAbsorbed.toLocaleString('id-ID')})`;
    }
    return dmg;
  }

  private tryTriggerPhoenixEmber(player: ChampionPlayerState): boolean {
    if (
      player.hp <= 0 &&
      this.hasRunPassive(player, 'phoenix_ember') &&
      !this.phoenixUsedSeats.has(player.seatId)
    ) {
      this.phoenixUsedSeats.add(player.seatId);
      const reviveHp = Math.max(1, Math.round(player.maxHp * 0.35));
      player.hp = reviveHp;
      player.downed = false;
      player.endTurnReady = false;
      addOrExtendStatus(player.statuses, 'enraged', 2);
      player.lastActionText = 'REVIVED (PHOENIX)!';
      this.pushVfx({
        actorSide: 'hero',
        actorId: player.seatId,
        targetSide: 'hero',
        targetIds: [player.seatId],
        kind: 'heal',
        label: 'Phoenix Ember',
        element: player.element,
        value: reviveHp,
        statusApplied: 'enraged',
      });
      this.pushLog(
        `BARA PHOENIX! ${player.championName} bangkit kembali dengan ${reviveHp.toLocaleString('id-ID')} HP & Enraged!`,
        'action'
      );
      return true;
    }
    const guardian = computePlayerGearTotals(player.equippedGearIds).passives.guardian_revive;
    if (player.hp <= 0 && guardian && !this.guardianUsedSeats.has(player.seatId)) {
      this.guardianUsedSeats.add(player.seatId);
      const reviveHp = Math.max(1, Math.round((player.maxHp * guardian.value) / 100));
      player.hp = reviveHp;
      player.downed = false;
      player.endTurnReady = false;
      addOrExtendStatus(player.statuses, 'shielded', 2);
      player.lastActionText = 'GUARDIAN REVIVE!';
      this.pushVfx({
        actorSide: 'hero',
        actorId: player.seatId,
        targetSide: 'hero',
        targetIds: [player.seatId],
        kind: 'heal',
        label: guardian.name,
        element: player.element,
        value: reviveHp,
        statusApplied: 'shielded',
      });
      this.pushLog(
        `${guardian.name}! ${player.championName} revived at ${reviveHp.toLocaleString('id-ID')} HP & Shielded!`,
        'action'
      );
      return true;
    }
    return false;
  }

  private applyDamageToPlayer(
    player: ChampionPlayerState,
    rawDamage: number,
    pierceShieldPct = 0,
    damageType?: ChampionDamageType
  ): number {
    if (player.downed) return 0;
    if (rawDamage > 0 && hasStatus(player.statuses, 'stealth')) {
      player.statuses = player.statuses.filter((s) => s.kind !== 'stealth');
      player.lastActionText = 'DODGED (STEALTH)!';
      this.pushLog(`${player.championName} dodged the attack with Stealth!`, 'status');
      return 0;
    }
    const gear = computePlayerGearTotals(player.equippedGearIds);
    let dmg = Math.max(0, Math.round(rawDamage));
    if (hasStatus(player.statuses, 'vulnerable')) {
      dmg = Math.round(dmg * 1.25);
    }
    if (hasStatus(player.statuses, 'marked')) {
      dmg = Math.round(dmg * 1.35);
    }
    if (hasStatus(player.statuses, 'enraged')) {
      dmg = Math.round(dmg * 1.2);
    }

    const clampedPierce = Math.max(0, Math.min(1, pierceShieldPct));
    const piercePart = clampedPierce > 0 ? Math.round(dmg * clampedPierce) : 0;
    const normalPart = Math.max(0, dmg - piercePart);

    if (rawDamage > 0 && !player.downed) {
      const maxR = player.maxRage ?? player.rageUltimate?.rageCost ?? 100;
      player.rage = Math.min(maxR, (player.rage ?? 0) + 18);
    }
    const blockAbsorbed = Math.min(player.block, normalPart);
    player.block -= blockAbsorbed;
    const hpPool = Math.max(0, normalPart - blockAbsorbed) + piercePart;

    let hpDamage = 0;
    if (hpPool > 0) {
      const reducedPool = Math.round(
        hpPool * (1 - gear.stats.damageReductionPct / 100)
      );
      const armorMitMult = player.role === 'tank' ? 0.52 : 0.45;
      hpDamage = Math.max(1, reducedPool - Math.floor(player.armor * armorMitMult));
      player.hp = Math.max(0, player.hp - hpDamage);
    }

    if (player.hp <= 0) {
      if (!this.tryTriggerPhoenixEmber(player)) {
        player.downed = true;
        player.endTurnReady = true;
        player.lastActionText = 'DOWNED!';
      }
    } else {
      const lifeline = gear.passives.lifeline_shield;
      if (
        lifeline &&
        player.hp <= player.maxHp * 0.35 &&
        !this.lifelineUsedSeats.has(player.seatId)
      ) {
        this.lifelineUsedSeats.add(player.seatId);
        const shieldAmt = Math.max(1000, Math.round((player.maxHp * lifeline.value) / 100));
        this.addPlayerBlock(player, shieldAmt);
        addOrExtendStatus(player.statuses, 'shielded', 2);
        this.pushLog(
          `LIFELINE SHIELD! ${player.championName}'s ${lifeline.name} granted +${shieldAmt.toLocaleString('id-ID')} Block!`,
          'status'
        );
      }
      const resolvedType: ChampionDamageType =
        damageType ?? (clampedPierce >= 0.99 ? 'true' : 'physical');
      const typeTag =
        resolvedType === 'true'
          ? ' [TRUE]'
          : resolvedType === 'magic'
            ? ' [MAG]'
            : ' [PHY]';
      if (piercePart > 0 && blockAbsorbed > 0) {
        player.lastActionText = `-${hpDamage.toLocaleString('id-ID')} (PIERCE!)${typeTag}`;
      } else {
        player.lastActionText =
          hpDamage > 0 ? `-${hpDamage.toLocaleString('id-ID')}${typeTag}` : 'BLOCKED!';
      }
    }
    return hpDamage;
  }

  private checkWaveOrVictory(encounter: ChampionEncounter): void {
    const anyEnemyAlive = this.roomState.enemies.some((e) => !e.defeated);
    if (anyEnemyAlive) return;

    const exp = this.roomState.expedition;
    if (!exp) {
      this.roomState.phase = 'victory';
      return;
    }

    const tlEntry = exp.timeline.find((t) => t.stage === exp.currentStage);
    if (tlEntry) {
      tlEntry.status = 'cleared';
      tlEntry.nodeType = exp.currentNodeType;
    }

    this.currentStageStats.roundsTaken = this.roomState.round;
    this.currentStageStats.enemiesDefeated = this.roomState.enemies.length;
    const finalizedStats: ExpeditionStageStats = structuredClone(this.currentStageStats);
    exp.lastStageStats = finalizedStats;

    if (exp.currentStage >= exp.totalStages) {
      this.clearTurnTimer();
      this.roomState.phase = 'victory';
      this.pushLog(
        `KEMENANGAN PENUH! Seluruh ${exp.totalStages} stage di "${encounter.name}" berhasil ditaklukkan!`,
        'wave'
      );
      return;
    }

    const ascGoldMult = 1 + this.getAscensionLevel() * 0.1;
    const baseGold = Math.round(
      (exp.currentNodeType === 'late_boss'
        ? 265
        : exp.currentNodeType === 'mid_boss'
          ? 210
          : exp.currentNodeType === 'elite'
            ? 155
            : 85 + Math.min(60, exp.currentStage * 4)) * ascGoldMult
    );

    for (const seatId of this.roomState.playerOrder) {
      const p = this.roomState.players[seatId];
      if (!p) continue;
      const goldGearPct =
        computePlayerGearTotals(p.equippedGearIds).passives.gold_hunter?.value ?? 0;
      const bonus = (this.hasRunPassive(p, 'merchant_greed') ? 1.35 : 1.0) + goldGearPct / 100;
      p.gold += Math.round(baseGold * bonus);
      p.endTurnReady = false;
    }

    const rewardCards = this.pickRandomFrom(this.getPoolOfCrossChampionCards(new Set()), 3).map(
      (c, i) => {
        const key = `rew_c_${exp.currentStage}_${i}_${Date.now().toString(36)}`;
        this.roomState.cardCatalog[key] = { ...structuredClone(c), id: key };
        return key;
      }
    );

    const isHighTier =
      exp.currentNodeType === 'elite' ||
      exp.currentNodeType === 'mid_boss' ||
      exp.currentNodeType === 'late_boss';
    const runeChoices = isHighTier
      ? this.pickRandomFrom(CHAMPION_RUNES, 3).map((r) => r.id)
      : [];
    const passiveChoices =
      exp.currentNodeType === 'mid_boss' ||
      exp.currentNodeType === 'late_boss' ||
      (exp.currentNodeType === 'elite' && exp.currentStage % 2 === 0)
        ? this.pickRandomFrom(CHAMPION_RUN_PASSIVES, 3).map((p) => p.id)
        : [];

    const hasAlchemist = this.roomState.playerOrder.some((sid) => {
      const p = this.roomState.players[sid];
      return p && this.hasRunPassive(p, 'alchemist_satchel');
    });
    const dropChance = hasAlchemist ? 75 : 40;
    const droppedItemIds: ChampionItemId[] = [];
    if (isHighTier || crypto.randomInt(0, 100) < dropChance) {
      const dropped = this.pickRandomFrom(CHAMPION_EXPEDITION_ITEMS, 1)[0];
      if (dropped) {
        droppedItemIds.push(dropped.id);
        for (const seatId of this.roomState.playerOrder) {
          const p = this.roomState.players[seatId];
          if (p) this.addItemToPlayer(p, dropped.id, 1);
        }
        this.pushLog(`Party menemukan item [${dropped.name}] (+1 ke Tas)!`, 'action');
      }
    }

    const gearChoices = isHighTier
      ? this.pickEquipmentIdsForStage(exp.currentStage, exp.totalStages, 3, [
          'attack',
          'magic',
          'defense',
        ])
      : [];
    const droppedGearIds: string[] = [];
    if (!isHighTier && crypto.randomInt(0, 100) < 45) {
      const gDrop = this.pickEquipmentIdsForStage(exp.currentStage, exp.totalStages, 1)[0];
      if (gDrop) {
        droppedGearIds.push(gDrop);
        for (const seatId of this.roomState.playerOrder) {
          const p = this.roomState.players[seatId];
          if (p) {
            if (!p.gearInventoryIds) p.gearInventoryIds = [];
            p.gearInventoryIds.push(gDrop);
          }
        }
        const meta = getEquipmentItem(gDrop);
        this.pushLog(`Party looted gear [${meta?.name ?? gDrop}] (+1 to Gear Bag)!`, 'action');
      }
    }

    // In 2D Dungeon Explore, normal roaming patrol victories return directly to the dungeon with auto-loot
    // (only Elite / Mid-Boss / Late-Boss battles open the full War Spoils card/rune/gear picker!)
    if (this.roomState.dungeon && !isHighTier) {
      this.dungeonManager.markActivePackCleared();
      exp.reward = undefined;
      exp.readyToProceedSeats = {};
      exp.pendingAmbushElite = false;
      this.roomState.enemies = [];
      this.roomState.phase = 'dungeon_explore';
      this.startDungeonTickLoop();
      const lootParts: string[] = [`+${baseGold} Gold`];
      if (droppedItemIds.length > 0) {
        const itMeta = getExpeditionItemMeta(droppedItemIds[0]);
        lootParts.push(`Item [${itMeta?.name ?? droppedItemIds[0]}]`);
      }
      if (droppedGearIds.length > 0) {
        const gMeta = getEquipmentItem(droppedGearIds[0]);
        lootParts.push(`Gear [${gMeta?.name ?? droppedGearIds[0]}]`);
      }
      this.pushLog(
        `LOOT PATROLI · Menang! Meraih ${lootParts.join(', ')} — lanjut jelajahi Lantai ${this.roomState.dungeon.floorNumber}.`,
        'wave'
      );
      this.logRoom('stage_cleared', {
        stage: exp.currentStage,
        nodeType: exp.currentNodeType,
        gold: baseGold,
        runes: 0,
        passives: 0,
        items: droppedItemIds.length,
      });
      return;
    }

    if (exp.currentNodeType === 'elite') {
      for (const seatId of this.roomState.playerOrder) {
        const p = this.roomState.players[seatId];
        if (p) p.vaultKeys = (p.vaultKeys ?? 0) + 1;
      }
      this.pushLog('ELITE DROP · Seluruh party memperoleh +1 Kunci Vault Rahasia!', 'action');
    }

    exp.reward = {
      goldGained: baseGold,
      cardChoices: rewardCards,
      runeChoices,
      passiveChoices,
      droppedItemIds,
      gearChoices,
      droppedGearIds,
      claimedCardBySeats: {},
      claimedRuneBySeats: {},
      claimedPassiveBySeats: {},
      claimedGearBySeats: {},
      stageStats: finalizedStats,
    };
    exp.readyToProceedSeats = {};
    exp.pendingAmbushElite = false;
    this.roomState.phase = 'reward';
    this.scheduleTurnTimer();
    this.pushLog(
      `Stage ${exp.currentStage}/${exp.totalStages} Selesai! Meraih +${baseGold} Gold & pilihan kartu hadiah.`,
      'wave'
    );
    this.logRoom('stage_cleared', {
      stage: exp.currentStage,
      nodeType: exp.currentNodeType,
      gold: baseGold,
      runes: runeChoices.length,
      passives: passiveChoices.length,
      items: droppedItemIds.length,
    });
  }

  private tickStatuses<T extends { hp: number; maxHp: number; armor: number; block: number; statuses: ChampionStatusInstance[]; lastActionText?: string }>(
    unit: T,
    unitName: string,
    onDamage: (amt: number) => void,
    onHeal?: (amt: number) => void
  ): void {
    let dotDamage = 0;
    let regenHeal = 0;
    for (const st of unit.statuses) {
      if (st.kind === 'burning') dotDamage += Math.max(150, Math.round(unit.maxHp * 0.05));
      else if (st.kind === 'poisoned') dotDamage += Math.max(120, Math.round(unit.maxHp * 0.04));
      else if (st.kind === 'bleeding') dotDamage += Math.max(120, Math.round(unit.maxHp * 0.04));
      else if (st.kind === 'regen') regenHeal += Math.max(150, Math.round(unit.maxHp * 0.06));
      st.duration -= 1;
    }
    unit.statuses = unit.statuses.filter((s) => s.duration > 0);

    if (regenHeal > 0 && unit.hp > 0 && unit.hp < unit.maxHp) {
      const actualHeal = Math.min(unit.maxHp - unit.hp, regenHeal);
      unit.hp += actualHeal;
      if (onHeal) onHeal(actualHeal);
      this.pushLog(
        `${unitName} memulihkan +${actualHeal.toLocaleString('id-ID')} HP dari status Regen.`,
        'status'
      );
    }

    if (dotDamage > 0 && unit.hp > 0) {
      onDamage(dotDamage);
      this.pushLog(
        `${unitName} menerima ${dotDamage.toLocaleString('id-ID')} damage efek status berkelanjutan.`,
        'status'
      );
    }
  }

  private runEnemyTurn(): void {
    const { encounters } = this.getRosterAndEncounters();
    const encounter =
      encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];

    // 1. Tick DoT on enemies first
    for (const enemy of this.roomState.enemies) {
      if (enemy.defeated) continue;
      enemy.block = hasStatus(enemy.statuses, 'shielded') ? Math.floor(enemy.block / 2) : 0;
      this.tickStatuses(enemy, enemy.name, (amt) => {
        enemy.hp = Math.max(0, enemy.hp - amt);
        this.currentStageStats.totalDamageDealt += amt;
        if (amt > this.currentStageStats.highestHit) {
          this.currentStageStats.highestHit = amt;
        }
        if (enemy.hp <= 0) {
          enemy.defeated = true;
          enemy.lastActionText = 'TUMBANG (DOT)!';
        } else {
          enemy.lastActionText = `-${amt} DOT`;
        }
      });
    }

    if (encounter) {
      this.checkWaveOrVictory(encounter);
      if (this.roomState.phase !== 'battle') return;
    }

    const getLivingHeroes = () =>
      this.roomState.playerOrder
        .map((id) => this.roomState.players[id])
        .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));

    // Continuous In-Battle Enemy Escalation (every round from Round 2 onward)
    if (this.roomState.round >= 2) {
      const isRoundDefScale = this.roomState.round % 2 === 0;
      const isRoundBlockBurst = this.roomState.round % 3 === 0;
      const livingEnemiesEsc = this.roomState.enemies.filter((e) => !e.defeated);
      if (livingEnemiesEsc.length > 0) {
        for (const en of livingEnemiesEsc) {
          const isEliteUnit = en.name.includes('[ELITE]');
          const atkStep = en.isBoss ? 14 : isEliteUnit ? 11 : 8;
          en.damageBuffPct = Math.min(240, (en.damageBuffPct ?? 0) + atkStep);
          if (isRoundDefScale) {
            en.armor = Math.round(en.armor * 1.1);
            en.magicResist = Math.round((en.magicResist ?? en.armor * 0.7) * 1.1);
          }
          if (isRoundBlockBurst) {
            const bonusBlk = Math.round(en.maxHp * (en.isBoss ? 0.1 : isEliteUnit ? 0.07 : 0.05));
            en.block += bonusBlk;
            if (en.isBoss && this.roomState.round >= 5) {
              addOrExtendStatus(en.statuses, 'blessed', 2);
            }
          }
        }
        this.pushLog(
          isRoundBlockBurst
            ? `Enemy Escalation (Round ${this.roomState.round}): Enemies surge (+ATK%, +ARM/MR & bonus Block)!`
            : isRoundDefScale
              ? `Enemy Escalation (Round ${this.roomState.round}): Enemies harden (+ATK% & +10% ARM/MR)!`
              : `Enemy Escalation (Round ${this.roomState.round}): Enemies grow stronger (+ATK%)!`,
          'enemy'
        );
      }
    }

    // 2. Execute each living enemy's visible Intent
    for (const enemy of this.roomState.enemies) {
      if (enemy.defeated) continue;

      if (hasStatus(enemy.statuses, 'stunned')) {
        if (enemy.chargingSkill) {
          this.tryInterruptBossCharge(enemy, this.roomState.playerOrder[0] ?? '', 'Stunned');
        } else {
          enemy.lastActionText = 'TERKEJUT (STUN)';
          this.pushLog(`${enemy.name} terkena Stun dan tidak dapat bertindak!`, 'enemy');
        }
        continue;
      }

      const intent: ChampionEnemyIntent = enemy.intent;
      if (hasStatus(enemy.statuses, 'silenced') && enemy.chargingSkill) {
        this.tryInterruptBossCharge(enemy, this.roomState.playerOrder[0] ?? '', 'Silenced');
        continue;
      }
      if (
        hasStatus(enemy.statuses, 'silenced') &&
        (intent.kind === 'buff' || intent.kind === 'debuff')
      ) {
        enemy.lastActionText = 'SILENCED!';
        this.pushLog(`${enemy.name} terkena Silenced dan gagal memakai "${intent.label}"!`, 'enemy');
        const pat = enemy.intentPattern;
        if (pat.length > 0) {
          enemy.intentIndex = (enemy.intentIndex + 1) % pat.length;
          enemy.intent = pat[enemy.intentIndex];
        }
        continue;
      }

      let powerValue = intent.value;
      if (intent.formula) {
        try {
          powerValue = Math.max(
            1,
            evaluateFormula(intent.formula, { WAVE: this.roomState.waveIndex + 1 }, serverRng).total
          );
        } catch {
          powerValue = intent.value;
        }
      }
      if (hasStatus(enemy.statuses, 'weakened') || hasStatus(enemy.statuses, 'frozen')) {
        powerValue = Math.max(1, Math.round(powerValue * 0.75));
      }
      if (hasStatus(enemy.statuses, 'blessed')) {
        powerValue = Math.round(powerValue * 1.35);
      }
      if (hasStatus(enemy.statuses, 'enraged')) {
        powerValue = Math.round(powerValue * 1.35);
      }
      if ((enemy.damageBuffPct ?? 0) > 0) {
        powerValue = Math.round(powerValue * (1 + (enemy.damageBuffPct ?? 0) / 100));
      }

      // Boss Multi-Phase (Normal: 2 phases, Late/Final: 3 phases, Nightmare: 4 phases)
      if (enemy.isBoss) {
        const maxPhases =
          enemy.maxBossPhases ??
          (encounter?.difficulty === 'nightmare'
            ? 4
            : this.roomState.expedition?.currentNodeType === 'late_boss' ||
                this.roomState.expedition?.currentNodeType === 'boss'
              ? 3
              : 2);
        enemy.maxBossPhases = maxPhases;
        const curPhase = enemy.bossPhase ?? 1;
        const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
        let targetPhase = curPhase;
        if (maxPhases >= 4) {
          if (hpRatio <= 0.25) targetPhase = 4;
          else if (hpRatio <= 0.5) targetPhase = 3;
          else if (hpRatio <= 0.75) targetPhase = 2;
        } else if (maxPhases === 3) {
          if (hpRatio <= 0.33) targetPhase = 3;
          else if (hpRatio <= 0.66) targetPhase = 2;
        } else if (hpRatio <= 0.5) {
          targetPhase = 2;
        }

        if (targetPhase > curPhase) {
          enemy.bossPhase = targetPhase;
          const phaseAtkFloor = 30 * (targetPhase - 1);
          enemy.damageBuffPct = Math.max(enemy.damageBuffPct ?? 0, phaseAtkFloor);
          enemy.armor = Math.round(enemy.armor * 1.12);
          enemy.magicResist = Math.round((enemy.magicResist ?? enemy.armor * 0.7) * 1.12);
          enemy.block += Math.round(enemy.maxHp * 0.12);
          addOrExtendStatus(enemy.statuses, 'blessed', 2);
          if (targetPhase >= 3) {
            addOrExtendStatus(enemy.statuses, 'enraged', 2);
          }
          this.pushLog(
            `BOSS PHASE ${targetPhase}/${maxPhases}! ${enemy.name} unleashed its fury (+${phaseAtkFloor}% ATK, +12% ARM/MR, bonus Block${targetPhase >= 3 ? ' & Enraged' : ''})!`,
            'enemy'
          );
          this.ultimateSeq += 1;
          const phaseEv: ChampionBossPhaseEvent = {
            seq: this.ultimateSeq,
            bossName: enemy.name,
            phase: targetPhase,
            maxPhases,
            createdAt: Date.now(),
          };
          this.broadcast('BOSS_PHASE_CHANGE', phaseEv);

          // Summon sturdy scaled faction minion so summons are threatening and not one-shot
          const livingEnemiesNow = this.roomState.enemies.filter((e) => !e.defeated);
          if (livingEnemiesNow.length < 4 && encounter?.factionId) {
            const fac = factionStore.getFactions().find((f) => f.id === encounter.factionId);
            const minions = fac?.cards.filter(
              (c) =>
                c.type === 'unit' &&
                !isBossOnlyVaultCard(c) &&
                (c.rarity === 'common' || c.rarity === 'rare' || c.rarity === 'epic')
            );
            if (minions && minions.length > 0) {
              const pick = minions[crypto.randomInt(0, minions.length)];
              const stageNow =
                this.roomState.expedition?.currentStage ?? this.roomState.waveIndex + 1;
              const tpl = buildEnemyTemplateFromVaultCard(pick, 'wave1', 'front');
              const stageMult = 1 + stageNow * 0.08 + this.getAscensionLevel() * 0.08;
              const mHp = Math.max(
                7500,
                Math.round(enemy.maxHp * 0.28),
                Math.round(tpl.maxHp * stageMult)
              );
              const mArmor = Math.max(
                Math.round(enemy.armor * 0.65),
                Math.round(tpl.armor * stageMult)
              );
              const mMres = Math.max(
                Math.round((enemy.magicResist ?? enemy.armor * 0.7) * 0.65),
                Math.round((tpl.magicResist ?? tpl.armor * 0.7) * stageMult)
              );
              const scaledPattern = tpl.intentPattern.map((it) => {
                const v = Math.max(1200, Math.round(it.value * stageMult));
                return {
                  ...it,
                  value: v,
                  formula: `${Math.round(v * 0.85)} + 1d8 * ${Math.max(40, Math.round(v * 0.05))}`,
                };
              });
              const mInst: ChampionEnemyInstance = {
                instanceId: `en_summon_${Date.now().toString(36)}_${crypto.randomInt(10, 99)}`,
                templateId: tpl.id,
                name: `${tpl.name} [Summon]`,
                title: tpl.title,
                rarity: tpl.rarity,
                row: 'front',
                hp: mHp,
                maxHp: mHp,
                armor: mArmor,
                magicResist: mMres,
                block: Math.round(mHp * 0.15),
                artUrl: tpl.artUrl,
                isBoss: false,
                defeated: false,
                intentIndex: 0,
                intent: scaledPattern[0],
                intentPattern: scaledPattern,
                statuses: [],
                damageBuffPct: Math.round((targetPhase - 1) * 15),
              };
              this.roomState.enemies.push(mInst);
              this.pushLog(
                `${enemy.name} summoned reinforced [${mInst.name}] (${mHp.toLocaleString('id-ID')} HP, ${mArmor} ARM)!`,
                'enemy'
              );
            }
          }
        }
      }

      const livingHeroes = getLivingHeroes();
      if (livingHeroes.length === 0) break;

      // Boss Charging Skill Execution (Phase 2)
      if (enemy.chargingSkill) {
        const ch = enemy.chargingSkill;
        enemy.chargingSkill = undefined;
        let totalChargeDmg = 0;
        for (const h of livingHeroes) {
          totalChargeDmg += this.applyDamageToPlayer(h, ch.damage, ch.pierceShieldPct);
        }
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'hero',
          targetIds: livingHeroes.map((h) => h.seatId),
          kind: 'enemy_aoe',
          label: ch.name,
          value: totalChargeDmg,
          isUltimate: true,
        });
        this.pushLog(
          `${enemy.name} MELEPASKAN [${ch.name}] (total ${totalChargeDmg.toLocaleString('id-ID')} HP tembus ${Math.round(ch.pierceShieldPct * 100)}% perisai)!`,
          'enemy'
        );
        continue;
      }

      // Boss Phase 2 begins Charge Skill every even round
      if (
        enemy.isBoss &&
        (enemy.bossPhase ?? 1) >= 2 &&
        this.roomState.round % 2 === 0
      ) {
        const chargeShield = Math.max(2500, Math.round(enemy.maxHp * 0.14));
        enemy.block += chargeShield;
        enemy.chargingSkill = {
          name: 'Cataclysmic Surge',
          damage: Math.round(powerValue * 1.45),
          pierceShieldPct: 0.5,
        };
        enemy.lastActionText = '⚡ CHARGING!';
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'enemy',
          targetIds: [enemy.instanceId],
          kind: 'enemy_buff',
          label: 'CHARGING!',
          value: chargeShield,
        });
        this.pushLog(
          `${enemy.name} mulai mengumpulkan energi [Bencana Puncak] (+${chargeShield.toLocaleString('id-ID')} Shield)! Beri Stun/Silence atau pecahkan perisai untuk INTERRUPT!`,
          'enemy'
        );
        continue;
      }

      const piercePct = intent.pierceShieldPct ?? 0;
      const applyThornsReflect = (target: ChampionPlayerState, incomingDmg: number) => {
        const gearThornsPct = computePlayerGearTotals(target.equippedGearIds).stats.thornsPct;
        const totalReflectPct = Math.min(
          60,
          (hasStatus(target.statuses, 'thorns') ? 30 : 0) + gearThornsPct
        );
        if (!enemy.defeated && incomingDmg > 0 && totalReflectPct > 0) {
          const reflectAmt = Math.max(1, Math.round((incomingDmg * totalReflectPct) / 100));
          const reflDealt = this.applyDamageToEnemy(enemy, reflectAmt, false, 'true');
          this.currentStageStats.totalDamageDealt += reflDealt;
          if (reflDealt > this.currentStageStats.highestHit) {
            this.currentStageStats.highestHit = reflDealt;
          }
          this.recordSeatStat(this.currentStageStats.damageBySeats, target.seatId, reflDealt);
          this.pushLog(
            `Thorns ${target.championName} reflected ${reflDealt.toLocaleString('id-ID')} True Damage to ${enemy.name}!`,
            'status'
          );
        }
      };

      if (intent.kind === 'attack' || intent.kind === 'debuff') {
        const taunters = livingHeroes.filter((h) => hasStatus(h.statuses, 'taunt'));
        const frontHeroes = livingHeroes.filter((h) => h.row === 'front');
        const pool =
          taunters.length > 0
            ? taunters
            : !intent.pierceFrontRow && frontHeroes.length > 0
              ? frontHeroes
              : livingHeroes;
        const target = pool[crypto.randomInt(0, pool.length)];
        const dealt = this.applyDamageToPlayer(target, powerValue, piercePct);
        if (intent.kind === 'debuff' && intent.statusKind && !target.downed) {
          addOrExtendStatus(target.statuses, intent.statusKind, intent.statusDuration ?? 2);
        }
        applyThornsReflect(target, powerValue);
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'hero',
          targetIds: [target.seatId],
          kind: 'enemy_attack',
          label: intent.label,
          value: dealt,
          statusApplied: intent.kind === 'debuff' ? intent.statusKind : undefined,
        });
        const pierceNote = piercePct > 0 ? ` [Tembus ${Math.round(piercePct * 100)}% Perisai]` : '';
        this.pushLog(
          `${enemy.name} memakai "${intent.label}"${pierceNote} ke ${target.championName} (${target.row === 'front' ? 'Depan' : 'Belakang'}) -> -${dealt.toLocaleString('id-ID')} HP!`,
          'enemy'
        );
      } else if (intent.kind === 'aoe_attack') {
        let totalDealt = 0;
        for (const h of livingHeroes) {
          totalDealt += this.applyDamageToPlayer(h, powerValue, piercePct);
          applyThornsReflect(h, powerValue);
        }
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'hero',
          targetIds: livingHeroes.map((h) => h.seatId),
          kind: 'enemy_aoe',
          label: intent.label,
          value: totalDealt,
        });
        const pierceNote = piercePct > 0 ? ` [Tembus ${Math.round(piercePct * 100)}% Perisai]` : '';
        this.pushLog(
          `${enemy.name} melepaskan serangan area "${intent.label}"${pierceNote} (total ${totalDealt.toLocaleString('id-ID')} HP)!`,
          'enemy'
        );
      } else if (intent.kind === 'defend') {
        enemy.block += powerValue;
        const blkText = powerValue.toLocaleString('id-ID');
        enemy.lastActionText = `+${blkText} BLOCK`;
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'enemy',
          targetIds: [enemy.instanceId],
          kind: 'enemy_buff',
          label: intent.label,
          value: powerValue,
        });
        this.pushLog(`${enemy.name} bersiaga "${intent.label}" (+${blkText} Block).`, 'enemy');
      } else if (intent.kind === 'buff') {
        const buffPct = Math.max(15, Math.min(60, Math.round(intent.buffDamagePct ?? 35)));
        const buffTargets: string[] = [];
        for (const ally of this.roomState.enemies) {
          if (ally.defeated) continue;
          addOrExtendStatus(ally.statuses, 'blessed', 2);
          ally.damageBuffPct = Math.min(180, (ally.damageBuffPct ?? 0) + buffPct);
          ally.block += Math.max(200, Math.floor(powerValue / 2));
          buffTargets.push(ally.instanceId);
        }
        enemy.lastActionText = `+${buffPct}% ATK!`;
        this.pushVfx({
          actorSide: 'enemy',
          actorId: enemy.instanceId,
          targetSide: 'enemy',
          targetIds: buffTargets,
          kind: 'enemy_buff',
          label: intent.label,
          value: powerValue,
          statusApplied: 'blessed',
        });
        this.pushLog(
          `${enemy.name} memakai "${intent.label}" (+${buffPct}% ATK, Blessed & Block ke seluruh musuh)!`,
          'enemy'
        );
      }

      // Advance enemy intent pattern
      const pat = enemy.intentPattern;
      if (pat.length > 0) {
        enemy.intentIndex = (enemy.intentIndex + 1) % pat.length;
        enemy.intent = pat[enemy.intentIndex];
      }
    }

    // Check victory (e.g. enemy died from Thorns reflection)
    if (encounter) {
      this.checkWaveOrVictory(encounter);
      if (this.roomState.phase !== 'battle') return;
    }

    // Check defeat (Reincarnation Stone checkpoint saves party once!)
    if (getLivingHeroes().length === 0) {
      if (this.tryTriggerReincarnationCheckpoint()) return;
      this.clearTurnTimer();
      this.roomState.phase = 'defeat';
      this.pushLog('KEKALAHAN! Seluruh Champion dalam party telah tumbang.', 'system');
      return;
    }

    // 3. Start next round for players
    this.roomState.round += 1;
    // Recover broken Boss shield after its stunned break round finishes
    for (const en of this.roomState.enemies) {
      if (en.defeated) continue;
      if ((en.brokenRounds ?? 0) > 0) {
        en.brokenRounds = Math.max(0, (en.brokenRounds ?? 0) - 1);
        if (en.brokenRounds === 0 && (en.maxBreakShield ?? 0) > 0) {
          en.breakShield = en.maxBreakShield;
        }
      }
    }
    this.roundCardsPlayedBySeat = {};
    this.resetRoundFlameTracking();
    for (const seatId of this.roomState.playerOrder) {
      const p = this.roomState.players[seatId];
      if (!p || p.downed) continue;

      this.tickStatuses(
        p,
        p.championName,
        (amt) => {
          p.hp = Math.max(0, p.hp - amt);
          if (p.hp <= 0 && !this.tryTriggerPhoenixEmber(p)) {
            p.downed = true;
            p.endTurnReady = true;
            p.lastActionText = 'TUMBANG (DOT)!';
          }
        },
        (healAmt) => {
          this.currentStageStats.totalHealingDone += healAmt;
          this.recordSeatStat(this.currentStageStats.healBySeats, p.seatId, healAmt);
          p.lastActionText = `+${healAmt.toLocaleString('id-ID')} HP (REGEN)`;
        }
      );

      if (p.downed) continue;

      if ((p.ultimateCooldown ?? 0) > 0) {
        p.ultimateCooldown = Math.max(0, (p.ultimateCooldown ?? 0) - 1);
      }

      const pGear = computePlayerGearTotals(p.equippedGearIds);
      const pAura = this.getPartyAuraBonus();
      p.block = hasStatus(p.statuses, 'shielded') ? Math.floor(p.block * 0.25) : 0;
      const startMult = CHAMPION_ROLE_META[p.role]?.startRoundBlockMult ?? 0;
      if (startMult > 0) {
        this.addPlayerBlock(p, Math.round(p.armor * startMult));
      }
      if (pGear.stats.startBlockFlat + pAura.startBlock > 0) {
        this.addPlayerBlock(p, pGear.stats.startBlockFlat + pAura.startBlock);
      }
      if (pGear.stats.hpRegenPctPerTurn > 0 && !p.downed && p.hp < p.maxHp) {
        const regAmt = Math.min(
          p.maxHp - p.hp,
          Math.max(150, Math.round((p.maxHp * pGear.stats.hpRegenPctPerTurn) / 100))
        );
        p.hp += regAmt;
        this.currentStageStats.totalHealingDone += regAmt;
        this.recordSeatStat(this.currentStageStats.healBySeats, p.seatId, regAmt);
      }
      // Ancient Gods style: KEEP remaining hand cards across turns & draw +drawPerTurn!
      const drawCfg = this.roomState.expedition?.config ?? DEFAULT_EXPEDITION_CONFIG;
      const extraDraw = this.hasRunPassive(p, 'infinite_hand') ? 1 : 0;
      this.drawPlayerCards(p, drawCfg.drawPerTurn + extraDraw, drawCfg.maxHandSize);
      p.energy = p.maxEnergy;
      p.essence = Math.min(
        10,
        (p.essence ?? 0) +
          (this.hasRunPassive(p, 'terramancer_core') ? 2 : 1) +
          pGear.stats.bonusEssencePerTurn
      );
      if (this.hasRunPassive(p, 'venom_blood')) {
        p.poisonStacks = Math.min(30, (p.poisonStacks ?? 0) + 5);
      }
      p.endTurnReady = false;
    }

    if (getLivingHeroes().length === 0) {
      if (this.tryTriggerReincarnationCheckpoint()) return;
      this.clearTurnTimer();
      this.roomState.phase = 'defeat';
      this.pushLog('KEKALAHAN! Seluruh Champion tumbang oleh efek status.', 'system');
      return;
    }

    this.scheduleTurnTimer();
    this.pushLog(`Ronde ${this.roomState.round} dimulai!`, 'system');
  }

  private tryTriggerReincarnationCheckpoint(): boolean {
    const exp = this.roomState.expedition;
    if (!exp || !exp.checkpointStage || exp.checkpointUsed) return false;
    const { encounters } = this.getRosterAndEncounters();
    const encounter = encounters.find((e) => e.id === this.roomState.encounterId);
    if (!encounter) return false;

    exp.checkpointUsed = true;
    const cpStage = exp.checkpointStage;
    exp.currentStage = cpStage;
    exp.currentNodeType = 'campfire';
    exp.pathChoices = this.buildThreeRandomPaths(cpStage, 'campfire');
    exp.reincarnationNotice = {
      stage: cpStage,
      remaining: 0,
      triggeredAt: Date.now(),
    };

    for (const seatId of this.roomState.playerOrder) {
      const p = this.roomState.players[seatId];
      if (!p) continue;
      p.downed = false;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.85));
      p.block = 0;
      p.statuses = [];
      p.endTurnReady = false;
      p.campfireActionDone = true;
      p.lastActionText = 'REINCARNATED!';
    }

    this.clearTurnTimer();
    this.enterDungeonFloor(encounter, cpStage, 'campfire');
    exp.reincarnationNotice = {
      stage: cpStage,
      remaining: 0,
      triggeredAt: Date.now(),
    };
    this.pushLog(
      `REINCARNATION STONE! Party hidup kembali di Dungeon Stage ${cpStage} (85% HP, 1/1 kesempatan terpakai)!`,
      'wave'
    );
    this.broadcastState();
    return true;
  }

  private maybeAllowAutoDispose(): void {
    if (this.disconnectTimers.size === 0 && this.pendingReconnections.size === 0) {
      this.autoDispose = true;
      if (this.clients.length === 0) {
        void this.disconnect();
      }
    }
  }

  private transferHostIfNeeded(leavingSeatId: string): void {
    if (this.roomState.hostSeatId !== leavingSeatId) return;
    const leavingPlayer = this.roomState.players[leavingSeatId];
    const nextHostId = this.roomState.playerOrder.find(
      (id) => id !== leavingSeatId && this.roomState.players[id]?.connected
    );
    if (nextHostId) {
      if (leavingPlayer) leavingPlayer.isHost = false;
      this.roomState.hostSeatId = nextHostId;
      this.roomState.players[nextHostId].isHost = true;
    }
  }

  private checkAdvanceAfterDisconnect(): void {
    if (this.roomState.phase !== 'battle') return;
    const allPlayers = this.roomState.playerOrder
      .map((id) => this.roomState.players[id])
      .filter((p): p is ChampionPlayerState => Boolean(p));
    if (allPlayers.length > 0 && allPlayers.every((p) => p.downed)) {
      if (this.tryTriggerReincarnationCheckpoint()) return;
      this.roomState.phase = 'defeat';
      this.pushLog('KEKALAHAN! Seluruh Champion dalam party telah tumbang.', 'system');
      return;
    }
    const livingConnected = allPlayers.filter((p) => !p.downed && p.connected);
    if (livingConnected.length > 0 && livingConnected.every((p) => p.endTurnReady)) {
      this.runEnemyTurn();
    }
  }

  private removePlayerFromLobby(seatId: string): void {
    const oldSessionId = this.seatToSession.get(seatId);
    if (oldSessionId) {
      this.sessionToSeat.delete(oldSessionId);
    }
    this.seatToSession.delete(seatId);
    this.seatPlayerKeys.delete(seatId);
    delete this.roomState.players[seatId];
    this.roomState.playerOrder = this.roomState.playerOrder.filter((id) => id !== seatId);
    if (this.roomState.hostSeatId === seatId && this.roomState.playerOrder.length > 0) {
      const nextHostId = this.roomState.playerOrder[0];
      this.roomState.hostSeatId = nextHostId;
      const nextHost = this.roomState.players[nextHostId];
      if (nextHost) {
        nextHost.isHost = true;
        nextHost.ready = true;
      }
    }
  }

  private handleSeatDisconnectExpired(seatId: string): void {
    const player = this.roomState.players[seatId];
    if (!player) {
      this.maybeAllowAutoDispose();
      return;
    }
    if (this.roomState.phase === 'lobby') {
      this.removePlayerFromLobby(seatId);
      this.pushLog(`${player.playerName} keluar dari lobi.`, 'system');
    } else if (this.roomState.phase !== 'victory' && this.roomState.phase !== 'defeat') {
      this.seatPlayerKeys.delete(seatId);
      this.seatToSession.delete(seatId);
      player.connected = false;
      player.downed = true;
      player.endTurnReady = true;
      this.pushLog(
        `${player.playerName} gagal menyambung ulang (${RECONNECT_GRACE_SECONDS} detik) dan mundur dari ekspedisi.`,
        'system'
      );
      this.logRoom('player_expired', { seatId, player: player.playerName });
      this.transferHostIfNeeded(seatId);
      this.checkAdvanceAfterDisconnect();
    } else {
      player.connected = false;
    }
    this.broadcastState();
    this.maybeAllowAutoDispose();
  }

  override async onCreate(options: {
    encounterId?: string;
    roomPassword?: string;
    soloSave?: ChampionsSoloSaveSnapshot;
  }): Promise<void> {
    if (
      options?.roomPassword !== undefined &&
      typeof options.roomPassword !== 'string'
    ) {
      throw new ServerError(400, 'Password room tidak valid.');
    }
    const roomPassword =
      typeof options?.roomPassword === 'string'
        ? options.roomPassword.trim()
        : '';
    if (roomPassword && (roomPassword.length < 4 || roomPassword.length > 64)) {
      throw new ServerError(
        400,
        'Password room harus terdiri dari 4–64 karakter.'
      );
    }
    this.roomPasswordHash = roomPassword ? hashRoomPassword(roomPassword) : null;

    if (
      options?.soloSave &&
      options.soloSave.version === 1 &&
      options.soloSave.expedition &&
      options.soloSave.player &&
      options.soloSave.cardCatalog
    ) {
      this.pendingSoloSave = structuredClone(options.soloSave);
    }

    // Extra headroom prevents half-open mobile ghost sockets from blocking seat reclaim
    this.maxClients = MAX_SEATS * 2;
    this.autoDispose = true;

    let chosenCode = generateRoomCode();
    for (let i = 0; i < 8; i++) {
      const candidate = generateRoomCode();
      const taken = await this.presence.sismember(CODE_CHANNEL, candidate);
      if (!taken) {
        chosenCode = candidate;
        break;
      }
    }
    this.roomId = chosenCode;
    await this.presence.sadd(CODE_CHANNEL, chosenCode);

    const { encounters, defaultBattleBgUrl } = this.getRosterAndEncounters();
    const initialEnc =
      encounters.find((e) => e.id === options?.encounterId) ?? encounters[0];

    this.roomState = {
      roomCode: chosenCode,
      phase: 'lobby',
      hostSeatId: '',
      encounterId: initialEnc?.id ?? 'enc_vilia_gate',
      encounterName: initialEnc?.name ?? 'Ekspedisi Vilia',
      battleBgUrl: initialEnc?.battleBgUrl || defaultBattleBgUrl || '',
      battleArena: resolveBattleArenaForEncounter(
        championsConfigStore.getConfig(),
        initialEnc
      ),
      waveIndex: 0,
      totalWaves: initialEnc?.waves.length ?? 1,
      round: 1,
      players: {},
      playerOrder: [],
      enemies: [],
      cardCatalog: {},
      combatLog: [],
      vfxEvents: [],
      ascensionLevel: this.pendingSoloSave?.ascensionLevel ?? 0,
      turnTimerSeconds: 0,
      spectatorCount: 0,
      viewerSeatId: '',
      updatedAt: Date.now(),
    };

    this.registerMessageHandlers();
    await this.syncMetadata();
    this.logRoom('room_created', {
      encounter: this.roomState.encounterId,
      protected: Boolean(this.roomPasswordHash),
    });
  }

  override onJoin(
    client: Client,
    options: {
      playerName?: string;
      preferredCardId?: string;
      playerKey?: string;
      roomPassword?: string;
      spectate?: boolean;
    }
  ): void {
    const playerKey =
      typeof options?.playerKey === 'string'
        ? options.playerKey.trim().slice(0, 64)
        : '';
    const normalizedName = String(options?.playerName ?? '').trim().toLowerCase();

    if (playerKey && this.kickedPlayerKeys.has(playerKey)) {
      this.logRoom('join_rejected_kicked', { sessionId: client.sessionId });
      throw new ServerError(403, 'Anda telah dikeluarkan dari room ini oleh Host.');
    }

    // Spectator Mode (password verified if protected)
    if (options?.spectate) {
      if (!verifyRoomPassword(options?.roomPassword, this.roomPasswordHash)) {
        this.logRoom('spectate_rejected_password', { sessionId: client.sessionId });
        throw new ServerError(403, 'Password room salah.');
      }
      this.spectatorSessions.add(client.sessionId);
      this.logRoom('spectator_joined', {
        sessionId: client.sessionId,
        count: this.spectatorSessions.size,
      });
      this.broadcastState();
      return;
    }

    // 1. Check persistent playerKey reclaim (trusted auto-reconnect)
    let reclaimSeatId: string | null = null;
    if (playerKey) {
      for (const [sId, storedKey] of this.seatPlayerKeys.entries()) {
        if (storedKey === playerKey && this.roomState.players[sId]) {
          reclaimSeatId = sId;
          break;
        }
      }
    }

    // 2. Always verify room password for new joiners, explicit password attempts, or non-keyed joins
    if (!reclaimSeatId || options?.roomPassword !== undefined) {
      if (!verifyRoomPassword(options?.roomPassword, this.roomPasswordHash)) {
        this.logRoom('join_rejected_password', { sessionId: client.sessionId });
        throw new ServerError(403, 'Password room salah.');
      }
    }

    // 3. Fallback name-based reclaim for disconnected seats mid-expedition (after password check)
    if (!reclaimSeatId && this.roomState.phase !== 'lobby' && normalizedName) {
      for (const sId of this.roomState.playerOrder) {
        const p = this.roomState.players[sId];
        if (
          p &&
          !p.connected &&
          p.playerName.trim().toLowerCase() === normalizedName
        ) {
          reclaimSeatId = sId;
          break;
        }
      }
    }

    if (reclaimSeatId) {
      const existingPlayer = this.roomState.players[reclaimSeatId];
      if (existingPlayer) {
        const dcTimer = this.disconnectTimers.get(reclaimSeatId);
        if (dcTimer) {
          dcTimer.clear();
          this.disconnectTimers.delete(reclaimSeatId);
        }

        const oldSessionId = this.seatToSession.get(reclaimSeatId);
        if (oldSessionId && oldSessionId !== client.sessionId) {
          this.replacedSessions.add(oldSessionId);
          this.sessionToSeat.delete(oldSessionId);
          const pending = this.pendingReconnections.get(reclaimSeatId);
          if (pending) {
            this.pendingReconnections.delete(reclaimSeatId);
            pending.reject();
          }
          const oldClient = this.clients.find((c) => c.sessionId === oldSessionId);
          if (oldClient) {
            oldClient.leave(4002);
          }
        }

        if (playerKey) {
          this.seatPlayerKeys.set(reclaimSeatId, playerKey);
        }
        this.sessionToSeat.set(client.sessionId, reclaimSeatId);
        this.seatToSession.set(reclaimSeatId, client.sessionId);
        existingPlayer.connected = true;
        if (!existingPlayer.downed) {
          existingPlayer.endTurnReady = false;
        }

        const currentHost = this.roomState.players[this.roomState.hostSeatId];
        if (!currentHost || !currentHost.connected) {
          if (currentHost && currentHost.seatId !== reclaimSeatId) {
            currentHost.isHost = false;
          }
          this.roomState.hostSeatId = reclaimSeatId;
          existingPlayer.isHost = true;
        }

        this.autoDispose = this.disconnectTimers.size === 0;
        this.pushLog(`${existingPlayer.playerName} kembali bergabung ke arena!`, 'system');
        this.logRoom('player_reclaimed', {
          seatId: reclaimSeatId,
          player: existingPlayer.playerName,
          phase: this.roomState.phase,
        });
        this.broadcastState();
        return;
      }
    }

    if (this.roomState.phase !== 'lobby') {
      throw new ServerError(409, 'Pertempuran sudah berjalan di room ini.');
    }
    if (this.roomState.playerOrder.length >= MAX_SEATS) {
      throw new ServerError(409, `Room sudah penuh (maksimal ${MAX_SEATS} pemain).`);
    }

    const { roster } = this.getRosterAndEncounters();
    if (roster.length === 0) {
      throw new ServerError(500, 'Tidak ada kartu Vault Mythic/Legendary/Epic yang aktif.');
    }

    this.seatCounter += 1;
    const seatId = `champ_p${this.seatCounter}`;
    const rawName = this.resolveUniquePlayerName(
      String(options?.playerName ?? '') || `Pemain ${this.seatCounter}`
    );
    const isHost = this.roomState.playerOrder.length === 0;
    if (isHost) {
      this.roomState.hostSeatId = seatId;
    }

    const takenIds = new Set(
      Object.values(this.roomState.players).map((p) => p.championCardId)
    );
    const defaultChamp =
      roster.find((c) => c.cardId === options?.preferredCardId) ??
      roster.find((c) => !takenIds.has(c.cardId)) ??
      roster[0];

    const playerState: ChampionPlayerState = {
      seatId,
      playerName: rawName,
      isHost,
      connected: true,
      championCardId: defaultChamp.cardId,
      championName: defaultChamp.name,
      factionName: defaultChamp.factionName,
      rarity: defaultChamp.rarity,
      role: defaultChamp.role,
      element: defaultChamp.element,
      artUrl: defaultChamp.artUrl,
      row: defaultChamp.preferredRow,
      allowRowSwap: defaultChamp.allowRowSwap,
      hp: defaultChamp.maxHp,
      maxHp: defaultChamp.maxHp,
      armor: defaultChamp.armor,
      magicResist: defaultChamp.magicResist,
      physicalAttack: defaultChamp.physicalAttack,
      magicPower: defaultChamp.magicPower,
      block: 0,
      energy: defaultChamp.maxEnergy,
      maxEnergy: defaultChamp.maxEnergy,
      attackBonusPct: defaultChamp.attackBonusPct,
      defenseBonusPct: defaultChamp.defenseBonusPct,
      critChancePct: defaultChamp.critChancePct,
      critMultiplier: defaultChamp.critMultiplier,
      lifestealPct: defaultChamp.lifestealPct,
      ready: isHost,
      endTurnReady: false,
      downed: false,
      deckCardIds: [],
      drawPile: [],
      hand: [],
      discardPile: [],
      burnedPile: [],
      statuses: [],
      gold: DEFAULT_EXPEDITION_CONFIG.startingGold,
      essence: 1,
      poisonStacks: 0,
      rage: 0,
      maxRage: 100,
      ultimateCooldown: 0,
      comboColor: null,
      comboPoints: 0,
      runPassiveIds: [],
      runeInventory: [],
      items: [],
      equippedGearIds: [],
      gearInventoryIds: [],
      appliedGearStats: this.emptyAppliedGearSnapshot(),
      campfireActionDone: false,
      campfireUsedActions: [],
    };
    this.applyChampionToPlayer(playerState, defaultChamp);

    this.sessionToSeat.set(client.sessionId, seatId);
    this.seatToSession.set(seatId, client.sessionId);
    if (playerKey) {
      this.seatPlayerKeys.set(seatId, playerKey);
    }

    // Restore saved Solo Expedition snapshot if present
    if (this.pendingSoloSave && this.roomState.playerOrder.length === 0) {
      const save = this.pendingSoloSave;
      this.pendingSoloSave = null;
      const { encounters } = this.getRosterAndEncounters();
      const enc =
        encounters.find((e) => e.id === save.encounterId) ?? encounters[0];
      const restoredPlayer: ChampionPlayerState = {
        ...save.player,
        seatId,
        isHost: true,
        connected: true,
        endTurnReady: false,
      };
      this.roomState.players[seatId] = restoredPlayer;
      this.roomState.playerOrder.push(seatId);
      this.roomState.hostSeatId = seatId;
      this.roomState.cardCatalog = structuredClone(save.cardCatalog);
      this.roomState.expedition = structuredClone(save.expedition);
      this.roomState.encounterId = save.encounterId;
      this.roomState.encounterName = save.encounterName || enc?.name || this.roomState.encounterName;
      this.roomState.ascensionLevel = Math.max(0, Math.min(10, Math.round(save.ascensionLevel ?? 0)));
      this.roomState.totalWaves = save.expedition.totalStages;
      this.roomState.waveIndex = Math.max(0, save.expedition.currentStage - 1);
      if (save.phase === 'battle' && enc) {
        this.setupStageBattle(
          enc,
          save.expedition.currentStage,
          save.expedition.currentNodeType
        );
      } else if (enc && (save.phase === 'dungeon_explore' || !save.phase || save.phase === 'lobby')) {
        this.enterDungeonFloor(
          enc,
          save.expedition.currentStage,
          save.expedition.currentNodeType
        );
      } else {
        this.roomState.phase =
          save.phase && save.phase !== 'lobby' ? save.phase : 'path_select';
      }
      this.pushLog(
        `Solo Run dilanjutkan di Tahap ${save.expedition.currentStage}/${save.expedition.totalStages} (Ascension Lv.${this.getAscensionLevel()})!`,
        'wave'
      );
      this.logRoom('solo_save_restored', {
        seatId,
        stage: save.expedition.currentStage,
        phase: this.roomState.phase,
      });
      this.broadcastState();
      return;
    }

    this.roomState.players[seatId] = playerState;
    this.roomState.playerOrder.push(seatId);

    this.pushLog(`${rawName} bergabung ke raid dengan ${defaultChamp.name}.`, 'system');
    this.logRoom('player_joined', {
      seatId,
      player: rawName,
      champ: defaultChamp.name,
      count: this.roomState.playerOrder.length,
    });
    this.broadcastState();
  }

  override async onLeave(client: Client, consented?: boolean): Promise<void> {
    if (this.spectatorSessions.has(client.sessionId)) {
      this.spectatorSessions.delete(client.sessionId);
      this.broadcastState();
      return;
    }

    if (this.replacedSessions.has(client.sessionId)) {
      this.replacedSessions.delete(client.sessionId);
      this.sessionToSeat.delete(client.sessionId);
      return;
    }

    const seatId = this.sessionToSeat.get(client.sessionId);
    if (!seatId) return;
    const player = this.roomState.players[seatId];
    if (!player || this.seatToSession.get(seatId) !== client.sessionId) {
      this.sessionToSeat.delete(client.sessionId);
      return;
    }

    if (consented) {
      this.sessionToSeat.delete(client.sessionId);
      if (this.roomState.phase === 'lobby') {
        this.removePlayerFromLobby(seatId);
        this.pushLog(`${player.playerName} keluar dari lobi.`, 'system');
        this.broadcastState();
        this.maybeAllowAutoDispose();
        return;
      }
      if (this.roomState.phase === 'victory' || this.roomState.phase === 'defeat') {
        player.connected = false;
        this.broadcastState();
        this.maybeAllowAutoDispose();
        return;
      }

      // Mid-expedition temporary leave: keep seat reclaimable for 180s even if last player left
      player.connected = false;
      this.transferHostIfNeeded(seatId);
      this.checkAdvanceAfterDisconnect();
      this.autoDispose = false;
      const prevTimer = this.disconnectTimers.get(seatId);
      if (prevTimer) prevTimer.clear();
      const timer = this.clock.setTimeout(() => {
        this.disconnectTimers.delete(seatId);
        const cur = this.roomState.players[seatId];
        if (cur && !cur.connected) {
          this.handleSeatDisconnectExpired(seatId);
        } else {
          this.maybeAllowAutoDispose();
        }
      }, RECONNECT_GRACE_SECONDS * 1000);
      this.disconnectTimers.set(seatId, timer);
      this.pushLog(
        `${player.playerName} keluar sementara (dapat masuk lagi selama ${RECONNECT_GRACE_SECONDS} detik).`,
        'system'
      );
      this.logRoom('player_temp_left', { seatId, player: player.playerName });
      this.broadcastState();
      return;
    }

    // Unconsented disconnect: hold slot for RECONNECT_GRACE_SECONDS with Colyseus allowReconnection
    player.connected = false;
    this.transferHostIfNeeded(seatId);
    this.checkAdvanceAfterDisconnect();
    this.pushLog(
      `${player.playerName} terputus — menunggu sambung ulang (${RECONNECT_GRACE_SECONDS} detik)...`,
      'system'
    );
    this.logRoom('player_disconnected', { seatId, player: player.playerName });
    this.broadcastState();

    const deferred = this.allowReconnection(client, RECONNECT_GRACE_SECONDS);
    this.pendingReconnections.set(seatId, deferred);

    try {
      const reconnectedClient = await deferred;
      this.pendingReconnections.delete(seatId);
      if (
        this.replacedSessions.has(client.sessionId) ||
        !this.roomState.players[seatId]
      ) {
        this.replacedSessions.delete(client.sessionId);
        return;
      }
      this.sessionToSeat.delete(client.sessionId);
      this.sessionToSeat.set(reconnectedClient.sessionId, seatId);
      this.seatToSession.set(seatId, reconnectedClient.sessionId);
      player.connected = true;
      if (!player.downed) {
        player.endTurnReady = false;
      }
      const currentHost = this.roomState.players[this.roomState.hostSeatId];
      if (!currentHost || !currentHost.connected) {
        if (currentHost && currentHost.seatId !== seatId) {
          currentHost.isHost = false;
        }
        this.roomState.hostSeatId = seatId;
        player.isHost = true;
      }
      this.pushLog(`${player.playerName} tersambung ulang ke arena!`, 'system');
      this.logRoom('player_reconnected', { seatId, player: player.playerName });
      this.broadcastState();
    } catch {
      this.pendingReconnections.delete(seatId);
      if (this.replacedSessions.has(client.sessionId)) {
        this.replacedSessions.delete(client.sessionId);
        return;
      }
      const cur = this.roomState.players[seatId];
      if (!cur || cur.connected || this.seatToSession.get(seatId) !== client.sessionId) {
        this.sessionToSeat.delete(client.sessionId);
        return;
      }
      this.sessionToSeat.delete(client.sessionId);
      this.handleSeatDisconnectExpired(seatId);
    }
  }

  override async onDispose(): Promise<void> {
    this.clearTurnTimer();
    this.clearDungeonTimers();
    this.dungeonManager.clear();
    for (const timer of this.disconnectTimers.values()) {
      timer.clear();
    }
    this.disconnectTimers.clear();
    for (const pending of this.pendingReconnections.values()) {
      pending.reject();
    }
    this.pendingReconnections.clear();
    this.logRoom('room_disposed');
    await this.presence.srem(CODE_CHANNEL, this.roomId);
  }

  private grantPassiveToPlayer(player: ChampionPlayerState, passiveId: string): void {
    if (!player.runPassiveIds.includes(passiveId)) {
      player.runPassiveIds.push(passiveId);
      if (passiveId === 'blue_mana_fountain') {
        player.maxEnergy = Math.min(8, player.maxEnergy + 1);
        player.energy = Math.min(10, player.energy + 1);
      } else if (passiveId === 'terramancer_core') {
        player.essence = Math.min(10, (player.essence ?? 0) + 2);
      } else if (passiveId === 'venom_blood') {
        player.poisonStacks = Math.min(30, (player.poisonStacks ?? 0) + 5);
      }
      const meta = CHAMPION_RUN_PASSIVES.find((rp) => rp.id === passiveId);
      this.pushLog(`${player.championName} memperoleh Passive [${meta?.name ?? passiveId}]!`, 'action');
    }
  }

  private registerMessageHandlers(): void {
    this.onMessage('SELECT_CHAMPION', (client, payload: { cardId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || this.roomState.phase !== 'lobby') return;

      const { roster } = this.getRosterAndEncounters();
      const champ = roster.find((c) => c.cardId === payload?.cardId);
      if (!champ) {
        this.sendError(client, 'Champion tidak ditemukan atau sedang dinonaktifkan.');
        return;
      }
      this.applyChampionToPlayer(player, champ);
      this.broadcastState();
    });

    this.onMessage('SET_ROW', (client, payload: { row?: ChampionRow }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || this.roomState.phase !== 'lobby') return;
      if (!player.allowRowSwap) {
        this.sendError(
          client,
          'Baris Champion ini dikunci sesuai tipe kartu Vault-nya (Front/Back).'
        );
        return;
      }
      if (payload?.row !== 'front' && payload?.row !== 'back') return;
      player.row = payload.row;
      this.broadcastState();
    });

    this.onMessage('SET_ENCOUNTER', (client, payload: { encounterId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId || this.roomState.phase !== 'lobby') {
        return;
      }
      const { encounters, defaultBattleBgUrl } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === payload?.encounterId);
      if (!enc) return;
      this.roomState.encounterId = enc.id;
      this.roomState.encounterName = enc.name;
      this.roomState.totalWaves = enc.expeditionConfig?.totalStages ?? enc.waves.length;
      this.roomState.battleBgUrl = enc.battleBgUrl || defaultBattleBgUrl || '';
      this.roomState.battleArena = resolveBattleArenaForEncounter(
        championsConfigStore.getConfig(),
        enc
      );
      this.broadcastState();
    });

    this.onMessage('TOGGLE_READY', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || this.roomState.phase !== 'lobby') return;
      player.ready = !player.ready;
      this.broadcastState();
    });

    this.onMessage('START_BATTLE', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId || this.roomState.phase !== 'lobby') {
        return;
      }
      const unready = this.roomState.playerOrder.some((id) => {
        const p = this.roomState.players[id];
        return p && !p.isHost && !p.ready;
      });
      if (unready) {
        this.sendError(client, 'Tunggu seluruh pemain menekan Siap sebelum memulai raid.');
        return;
      }
      const { encounters } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
      if (!enc) {
        this.sendError(client, 'Encounter tidak ditemukan.');
        return;
      }
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      this.startExpeditionRun(enc);
      this.broadcastState();
    });

    this.onMessage(
      'PLAY_CARD',
      (client, payload: { handIndex?: number; targetId?: string; targetRow?: ChampionRow }) => {
        if (this.roomState.phase !== 'battle') return;
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || player.downed) return;
        if (hasStatus(player.statuses, 'stunned')) {
          this.sendError(
            client,
            'Anda sedang terkena Stun dan tidak dapat menyerang giliran ini! Tekan Akhiri Giliran.'
          );
          return;
        }
        if (!this.checkActionRateLimit(seatId!)) return;
        if (player.endTurnReady) {
          this.sendError(client, 'Anda sudah mengakhiri giliran pada ronde ini.');
          return;
        }

        const handIdx = Number(payload?.handIndex);
        if (!Number.isInteger(handIdx) || handIdx < 0 || handIdx >= player.hand.length) {
          this.sendError(client, 'Kartu tidak valid di tangan.');
          return;
        }

        const cardId = player.hand[handIdx];
        const card = this.roomState.cardCatalog[cardId];
        if (!card) {
          this.sendError(client, 'Definisi kartu tidak ditemukan.');
          return;
        }

        if (
          hasStatus(player.statuses, 'silenced') &&
          (card.category === 'spell' || card.isPowerCard)
        ) {
          this.sendError(
            client,
            'Terkena Silenced! Tidak dapat memainkan kartu Spell/Ultimate.'
          );
          return;
        }

        const runes = new Set<ChampionRuneId>();
        const runeTiers = new Map<ChampionRuneId, number>();
        for (const rawRid of card.runes ?? []) {
          const crafted = getCraftedRuneMeta(rawRid);
          if (crafted?.recipeIngredients?.length) {
            const cTier = crafted.craftTier ?? 2;
            for (const ingId of crafted.recipeIngredients) {
              runes.add(ingId);
              runeTiers.set(ingId, Math.max(runeTiers.get(ingId) ?? 0, cTier));
            }
          } else {
            const baseRid = getBaseRuneId(rawRid);
            const rTier = getRuneTier(rawRid);
            runes.add(baseRid);
            runeTiers.set(baseRid, Math.max(runeTiers.get(baseRid) ?? 0, rTier));
          }
        }
        const runeScale = (rid: ChampionRuneId, baseBonus: number): number => {
          const t = runeTiers.get(rid) ?? 0;
          if (t === 0) return 0;
          return baseBonus * (t === 3 ? 2 : t === 2 ? 1.5 : 1);
        };
        const costType: ChampionCostType = card.costType ?? 'mana';
        const effectiveCost = getEffectiveCardCost(card);
        let xAmount = 1;

        if (card.isXCost) {
          if (costType === 'mana') {
            if (player.energy < 1) {
              this.sendError(client, 'Mana tidak mencukupi untuk kartu X-Cost (min 1 Mana).');
              return;
            }
            xAmount = player.energy;
          } else if (costType === 'essence') {
            if ((player.essence ?? 0) < 1) {
              this.sendError(client, 'Earth Essence tidak mencukupi (min 1 Essence).');
              return;
            }
            xAmount = player.essence;
          } else if (costType === 'poison') {
            if ((player.poisonStacks ?? 0) < 5) {
              this.sendError(client, 'Poison Stack kurang dari 5 untuk kartu X-Cost Poison.');
              return;
            }
            xAmount = Math.floor(player.poisonStacks / 5);
          }
        } else {
          if (costType === 'mana' && player.energy < effectiveCost) {
            this.sendError(client, 'Mana tidak mencukupi.');
            return;
          }
          if (costType === 'health') {
            const hpCost = Math.max(1, Math.round(player.maxHp * 0.05 * Math.max(1, effectiveCost)));
            if (player.hp <= hpCost) {
              this.sendError(client, `HP terlalu rendah (butuh > ${hpCost.toLocaleString('id-ID')} HP).`);
              return;
            }
          }
          if (costType === 'essence' && (player.essence ?? 0) < effectiveCost) {
            this.sendError(client, `Butuh ${effectiveCost} Earth Essence!`);
            return;
          }
          if (costType === 'poison' && (player.poisonStacks ?? 0) < effectiveCost * 5) {
            this.sendError(client, `Butuh ${effectiveCost * 5} Poison Stack diri sendiri!`);
            return;
          }
        }

        const { roster, encounters } = this.getRosterAndEncounters();
        const champ = roster.find((c) => c.cardId === player.championCardId);
        const vars = this.getFormulaVars(player, champ, xAmount);
        const livingEnemies = this.roomState.enemies.filter((e) => !e.defeated);
        const livingFrontEnemies = livingEnemies.filter((e) => e.row === 'front');
        const livingBackEnemies = livingEnemies.filter((e) => e.row === 'back');
        const livingHeroes = this.roomState.playerOrder
          .map((id) => this.roomState.players[id])
          .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));

        // Target validation (with Front Row Guard + Row-only targeting)
        let targetEnemy: ChampionEnemyInstance | undefined;
        let targetRowEnemies: ChampionEnemyInstance[] = [];
        let chosenRowLabel = '';
        let targetAlly: ChampionPlayerState | undefined;

        const roleMeta = CHAMPION_ROLE_META[player.role];
        const playerGear = computePlayerGearTotals(player.equippedGearIds);
        const partyAura = this.getPartyAuraBonus();
        const canPierce = Boolean(
          card.pierceFrontRow ||
            roleMeta?.pierceAllAttacks ||
            runes.has('pierce_rune') ||
            playerGear.passives.pierce_frontline
        );

        if (card.target === 'single_enemy' || card.target === 'front_enemy') {
          const requested = livingEnemies.find((e) => e.instanceId === payload?.targetId);
          if (card.target === 'front_enemy' && livingFrontEnemies.length > 0) {
            targetEnemy =
              (requested && requested.row === 'front' ? requested : undefined) ??
              livingFrontEnemies[0];
          } else if (!canPierce && livingFrontEnemies.length > 0) {
            if (requested && requested.row === 'back') {
              this.sendError(
                client,
                'Musuh Baris Belakang masih dilindungi Garda Depan! Gunakan kartu/role Tembus Baris atau serang Baris Depan dulu.'
              );
              return;
            }
            targetEnemy = requested ?? livingFrontEnemies[0];
          } else {
            targetEnemy = requested ?? livingEnemies[0];
          }
          if (!targetEnemy) {
            this.sendError(client, 'Tidak ada musuh yang dapat ditarget.');
            return;
          }
        } else if (card.target === 'enemy_front_row') {
          if (livingFrontEnemies.length === 0) {
            this.sendError(client, 'Baris Depan musuh sudah kosong.');
            return;
          }
          targetRowEnemies = livingFrontEnemies;
          chosenRowLabel = 'Baris Depan';
        } else if (card.target === 'enemy_back_row') {
          if (livingBackEnemies.length === 0) {
            this.sendError(client, 'Baris Belakang musuh sudah kosong.');
            return;
          }
          targetRowEnemies = livingBackEnemies;
          chosenRowLabel = 'Baris Belakang';
        } else if (card.target === 'enemy_chosen_row') {
          const requestedEnemy = livingEnemies.find((e) => e.instanceId === payload?.targetId);
          const chosenRow: ChampionRow =
            payload?.targetRow === 'front' || payload?.targetRow === 'back'
              ? payload.targetRow
              : requestedEnemy
                ? requestedEnemy.row
                : livingFrontEnemies.length > 0
                  ? 'front'
                  : 'back';
          targetRowEnemies = chosenRow === 'front' ? livingFrontEnemies : livingBackEnemies;
          chosenRowLabel = chosenRow === 'front' ? 'Baris Depan' : 'Baris Belakang';
          if (targetRowEnemies.length === 0) {
            this.sendError(client, `Tidak ada musuh yang hidup di ${chosenRowLabel}.`);
            return;
          }
        } else if (card.target === 'all_enemies') {
          targetRowEnemies = livingEnemies;
        } else if (card.target === 'single_ally') {
          targetAlly =
            livingHeroes.find((h) => h.seatId === payload?.targetId) ?? player;
        }

        // Pay Resource Cost
        const hasEternal = runes.has('eternal_rune');
        if (card.isXCost) {
          if (costType === 'mana') player.energy = 0;
          else if (costType === 'essence') player.essence = 0;
          else if (costType === 'poison') player.poisonStacks = player.poisonStacks % 5;
        } else {
          if (costType === 'mana') player.energy = Math.max(0, player.energy - effectiveCost);
          else if (costType === 'health') {
            const hpCost = Math.max(1, Math.round(player.maxHp * 0.05 * Math.max(1, effectiveCost)));
            player.hp = Math.max(1, player.hp - hpCost);
          } else if (costType === 'essence') {
            player.essence = Math.max(0, (player.essence ?? 0) - effectiveCost);
          } else if (costType === 'poison') {
            player.poisonStacks = Math.max(0, (player.poisonStacks ?? 0) - effectiveCost * 5);
          }
        }

        // Remove from hand -> Burn or Discard
        player.hand.splice(handIdx, 1);
        const shouldBurn = Boolean(
          (card.burnAfterPlay || runes.has('overcharge_rune')) && !hasEternal
        );
        if (shouldBurn) {
          if (!player.burnedPile) player.burnedPile = [];
          player.burnedPile.push(cardId);
        } else {
          player.discardPile.push(cardId);
        }

        // Ancient Gods 4-Color Flame Combo Resolution
        const effectsSummary: string[] = [];
        const rawComboColor: ChampionComboColor = runes.has('pure_rune')
          ? 'purple'
          : inferCardComboColor(card);
        const comboGain =
          (card.comboValue ?? (effectiveCost >= 2 || card.isPowerCard ? 2 : 1)) +
          (runes.has('surge_rune') ? 1 : 0) +
          (this.hasRunPassive(player, 'combo_master') ? 1 : 0) +
          (player.role === 'mage' && card.category === 'spell' ? 1 : 0);

        // Mage Innate Passive: Spell grants +1 Earth Essence (primary or sub-role)
        if (
          (player.role === 'mage' || player.subRole === 'mage') &&
          card.category === 'spell'
        ) {
          player.essence = Math.min(10, (player.essence ?? 0) + 1);
          effectsSummary.push(
            player.role === 'mage' ? 'Resonansi Arkana +1 ES' : 'Sub-Mage +1 ES'
          );
        }

        // Support Sub-Role Passive: small heal on buff/defend card
        if (
          player.subRole === 'support' &&
          player.role !== 'support' &&
          (card.category === 'skill' || card.category === 'defend') &&
          player.hp < player.maxHp
        ) {
          const subHeal = Math.max(100, Math.round(player.maxHp * 0.03));
          player.hp = Math.min(player.maxHp, player.hp + subHeal);
          effectsSummary.push(`Sub-Support +${subHeal.toLocaleString('id-ID')} HP`);
        }

        const prevPts = player.comboPoints ?? 0;
        const prevColor = player.comboColor;
        const continuesChain =
          rawComboColor === 'purple' || !prevColor || prevColor === rawComboColor;
        if (rawComboColor === 'purple') {
          if (!player.comboColor) player.comboColor = 'red';
          player.comboPoints = prevPts + comboGain;
        } else if (continuesChain) {
          player.comboColor = rawComboColor;
          player.comboPoints = prevPts + comboGain;
        } else {
          player.comboColor = rawComboColor;
          player.comboPoints = comboGain;
        }

        const activeColor = player.comboColor;
        const newPts = player.comboPoints;
        const oldMilestone = Math.floor((continuesChain ? prevPts : 0) / 3);
        const newMilestone = Math.floor(newPts / 3);
        let redComboMult = 1.0;
        if (activeColor === 'red' && newPts >= 3) {
          redComboMult = newPts >= 9 ? 1.65 : newPts >= 6 ? 1.4 : 1.25;
        }
        if (newMilestone > oldMilestone) {
          const steps = newMilestone - oldMilestone;
          if (activeColor === 'green') {
            this.drawPlayerCards(player, steps);
            effectsSummary.push(`Kombo Hijau +${steps} Kartu`);
          } else if (activeColor === 'blue') {
            player.energy = Math.min(12, player.energy + steps);
            player.essence = Math.min(10, (player.essence ?? 0) + steps);
            effectsSummary.push(`Kombo Biru +${steps} EN & +${steps} Essence`);
          } else if (activeColor === 'red') {
            const comboBlk = 450 * steps;
            player.block += comboBlk;
            effectsSummary.push(`Kombo Merah +${comboBlk} Block & ATK Surge`);
          }

          // Cross-Player Party Flame Resonance
          if (
            (activeColor === 'red' || activeColor === 'blue' || activeColor === 'green') &&
            !this.roundResonanceFired.has(activeColor)
          ) {
            this.roundFlameMilestones[activeColor].add(player.seatId);
            if (this.roundFlameMilestones[activeColor].size >= 2) {
              this.roundResonanceFired.add(activeColor);
              const partyAlive = this.roomState.playerOrder
                .map((id) => this.roomState.players[id])
                .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));
              if (activeColor === 'red') {
                for (const h of partyAlive) addOrExtendStatus(h.statuses, 'blessed', 1);
                for (const en of this.roomState.enemies) {
                  if (!en.defeated) {
                    const rDmg = this.applyDamageToEnemy(en, 2000, false, 'true');
                    this.currentStageStats.totalDamageDealt += rDmg;
                  }
                }
                this.pushLog(
                  'RESONANSI API MERAH PARTY! Seluruh tim Blessed & 2.000 True Damage AoE!',
                  'wave'
                );
              } else if (activeColor === 'blue') {
                for (const h of partyAlive) {
                  h.energy = Math.min(12, h.energy + 1);
                  h.essence = Math.min(10, (h.essence ?? 0) + 1);
                }
                this.pushLog(
                  'RESONANSI API BIRU PARTY! Seluruh tim +1 Mana & +1 Earth Essence!',
                  'wave'
                );
              } else if (activeColor === 'green') {
                for (const h of partyAlive) {
                  this.drawPlayerCards(h, 1);
                  addOrExtendStatus(h.statuses, 'stealth', 1);
                }
                this.pushLog(
                  'RESONANSI API HIJAU PARTY! Seluruh tim +1 Kartu & Stealth!',
                  'wave'
                );
              }
            }
          }
        }

        const isWeak = hasStatus(player.statuses, 'weakened');
        const isBlessed = hasStatus(player.statuses, 'blessed');
        const isCursed = hasStatus(player.statuses, 'cursed');
        const isEnraged = hasStatus(player.statuses, 'enraged');
        const upgMult = getCardUpgradeMultiplier(card);
        const runeDmgMult =
          (1 + runeScale('crimson_rune', 0.35)) *
          (1 + runeScale('inferno_rune', 0.2)) *
          (1 + runeScale('overcharge_rune', 0.5));
        const runeBlkMult = 1 + runeScale('aegis_rune', 0.35);
        const echoMult = 1 + runeScale('echo_rune', 0.5);

        const evalVal = (formula?: string): number => {
          if (!formula || !formula.trim()) return 0;
          try {
            let v = Math.max(0, evaluateFormula(formula, vars, serverRng).total);
            if (card.isXCost && !/\bX\b/.test(formula)) {
              v *= xAmount;
            }
            return v;
          } catch {
            return 0;
          }
        };

        const rawBaseDmg = evalVal(card.damageFormula);
        const rawMagicDmg = evalVal(card.magicDamageFormula);
        const autoConvertMag =
          card.convertMagicToPhysical && rawMagicDmg === 0 && player.magicPower > 0
            ? Math.round(player.magicPower * 1.5)
            : 0;

        let physPart = 0;
        let magPart = 0;
        let primaryType: ChampionDamageType =
          card.damageType ?? (card.category === 'spell' ? 'magic' : 'physical');

        if (card.convertMagicToPhysical) {
          physPart = rawBaseDmg + rawMagicDmg + autoConvertMag;
          primaryType = 'physical';
        } else if (primaryType === 'magic') {
          magPart = rawBaseDmg + rawMagicDmg;
        } else {
          physPart = rawBaseDmg;
          magPart = rawMagicDmg;
        }

        const berserkActive =
          this.hasRunPassive(player, 'berserker_rage') && player.hp < player.maxHp * 0.6;
        const redPassiveBonus =
          (this.hasRunPassive(player, 'red_flame_blessing') ? 20 : 0) +
          (this.hasRunPassive(player, 'blood_pact') ? 25 : 0);
        const isFirstAttackBonus =
          this.hasRunPassive(player, 'assassin_mark') &&
          !this.firstAttackDoneBySeat.has(player.seatId);
        const isAttackCard = rawBaseDmg + rawMagicDmg + autoConvertMag > 0;
        const isFirstAttackOfRound =
          isAttackCard && (this.roundAttacksBySeat[player.seatId] ?? 0) === 0;
        const isFighterFirstHit = isFirstAttackOfRound && player.role === 'fighter';
        const isFirstHitGearBurst =
          isFirstAttackOfRound && Boolean(playerGear.passives.first_hit_burst);
        const berserkGearPct =
          player.hp < player.maxHp * 0.55
            ? playerGear.passives.berserk_low_hp?.value ?? 0
            : 0;
        const nextTotalAttack = isAttackCard
          ? (this.totalAttacksBySeat[player.seatId] ?? 0) + 1
          : this.totalAttacksBySeat[player.seatId] ?? 0;
        const isMarksmanEverySecond =
          isAttackCard && player.role === 'marksman' && nextTotalAttack % 2 === 0;

        const isSpellCast = card.category === 'spell' || primaryType === 'magic';
        const spellEchoVal = playerGear.passives.spell_echo?.value ?? 0;
        const triggeredSpellEcho =
          isSpellCast &&
          spellEchoVal > 0 &&
          crypto.randomInt(0, 100) < spellEchoVal;
        const isFirstSpellOfRound =
          isSpellCast && (this.roundSpellsBySeat[player.seatId] ?? 0) === 0;
        if (isSpellCast) {
          this.roundSpellsBySeat[player.seatId] =
            (this.roundSpellsBySeat[player.seatId] ?? 0) + 1;
        }

        const scaleDmg = (val: number, isMagicPart = false): number => {
          if (val <= 0) return 0;
          const catGearPct = isMagicPart
            ? playerGear.stats.magicPct
            : playerGear.stats.attackPct;
          const burstPct = isFirstHitGearBurst
            ? playerGear.passives.first_hit_burst?.value ?? 0
            : 0;
          let scaled = Math.round(
            val *
              (1 +
                ((player.attackBonusPct || 0) +
                  redPassiveBonus +
                  catGearPct +
                  partyAura.pct +
                  berserkGearPct +
                  burstPct) /
                  100) *
              upgMult *
              runeDmgMult *
              redComboMult *
              echoMult
          );
          if (isWeak) scaled = Math.max(1, Math.round(scaled * 0.75));
          if (isBlessed) scaled = Math.round(scaled * 1.25);
          if (isEnraged) scaled = Math.round(scaled * 1.35);
          if (isFighterFirstHit) scaled = Math.round(scaled * 1.15);
          if (isMagicPart && triggeredSpellEcho) scaled = Math.round(scaled * 1.4);
          return scaled;
        };

        physPart = scaleDmg(physPart, false);
        magPart = scaleDmg(magPart, true);

        let isCrit = false;
        const effCritChance =
          (player.critChancePct || 0) +
          (berserkActive ? 15 : 0) +
          (runes.has('precision_rune') ? 35 : 0) +
          (isFirstAttackBonus && physPart + magPart > 0 ? 25 : 0) +
          (isMarksmanEverySecond ? 15 : 0);
        const effCritMult = (player.critMultiplier || 1.5) + (berserkActive ? 0.3 : 0);
        if (
          physPart + magPart > 0 &&
          effCritChance > 0 &&
          crypto.randomInt(1, 101) <= effCritChance
        ) {
          isCrit = true;
          physPart = Math.round(physPart * effCritMult);
          magPart = Math.round(magPart * effCritMult);
        }

        let blkAmt = evalVal(card.blockFormula);
        if (blkAmt === 0 && runes.has('aegis_rune')) {
          blkAmt = 350;
        }
        if (blkAmt > 0) {
          blkAmt = Math.round(
            blkAmt *
              0.72 *
              (1 +
                ((player.defenseBonusPct || 0) +
                  playerGear.stats.defensePct +
                  partyAura.pct) /
                  100) *
              upgMult *
              runeBlkMult *
              (activeColor === 'red' ? redComboMult : 1) *
              echoMult
          );
          if (isCursed) blkAmt = Math.max(1, Math.round(blkAmt * 0.75));
          if (isBlessed) blkAmt = Math.round(blkAmt * 1.25);
        }

        let healAmt = evalVal(card.healFormula);
        if (healAmt > 0) {
          healAmt = Math.round(
            healAmt *
              (1 +
                ((player.defenseBonusPct || 0) +
                  playerGear.stats.defensePct +
                  partyAura.pct) /
                  100) *
              upgMult *
              echoMult
          );
        }

        const basePenPct =
          (runes.has('pierce_rune') ? 0.4 : 0) + (isMarksmanEverySecond ? 0.25 : 0);
        const piercePassivePct = (playerGear.passives.pierce_frontline?.value ?? 0) / 100;
        const physPenPct = Math.min(
          0.9,
          basePenPct + playerGear.stats.armorPenPct / 100 + piercePassivePct
        );
        const magPenPct = Math.min(
          0.9,
          basePenPct + playerGear.stats.magicPenPct / 100 + piercePassivePct
        );
        let totalMagicDealt = 0;
        const hitEnemy = (en: ChampionEnemyInstance): number => {
          const wasAlive = !en.defeated;
          const assassinBonus =
            player.role === 'assassin' &&
            (en.hp >= en.maxHp * 0.8 || hasStatus(en.statuses, 'marked'));
          const giantMult =
            playerGear.passives.giant_slayer && en.maxHp > player.maxHp
              ? 1 + playerGear.passives.giant_slayer.value / 100
              : 1;
          const execVal = playerGear.passives.execute_low_hp?.value ?? 0;
          const execMult = execVal > 0 && en.hp < en.maxHp * 0.35 ? 1 + execVal / 100 : 1;
          const hitMult = (assassinBonus ? 1.25 : 1) * giantMult * execMult;
          const hitPhys = Math.round(physPart * hitMult);
          const hitMag = Math.round(magPart * hitMult);
          let dealt = 0;
          if (hitPhys > 0) {
            dealt += this.applyDamageToEnemy(
              en,
              hitPhys,
              isCrit,
              primaryType,
              primaryType === 'magic' ? magPenPct : physPenPct
            );
          }
          if (hitMag > 0) {
            const mDealt = this.applyDamageToEnemy(en, hitMag, isCrit, 'magic', magPenPct);
            dealt += mDealt;
            totalMagicDealt += mDealt;
          }
          if (playerGear.passives.true_damage_proc && !en.defeated && hitPhys + hitMag > 0) {
            const tdRaw = Math.round(
              Math.max(player.physicalAttack, player.magicPower) *
                (playerGear.passives.true_damage_proc.value / 100)
            );
            if (tdRaw > 0) {
              dealt += this.applyDamageToEnemy(en, tdRaw, false, 'true', 1);
            }
          }
          if (execVal > 0 && !en.defeated && !en.isBoss && en.hp <= en.maxHp * Math.min(0.18, execVal / 200)) {
            dealt += en.hp;
            en.hp = 0;
            en.defeated = true;
            en.lastActionText = 'EXECUTED!';
          }
          if (isCrit && playerGear.passives.crit_cleave && dealt > 0) {
            const splash = Math.max(
              1,
              Math.round((dealt * playerGear.passives.crit_cleave.value) / 100)
            );
            for (const other of this.roomState.enemies) {
              if (other.defeated || other.instanceId === en.instanceId) continue;
              this.applyDamageToEnemy(other, splash, false, 'physical', physPenPct * 0.5);
            }
          }
          if (assassinBonus && !en.defeated) {
            addOrExtendStatus(en.statuses, 'bleeding', 1);
          }
          if (card.applyStatus && !en.defeated) {
            addOrExtendStatus(en.statuses, card.applyStatus, card.statusDuration ?? 2);
            if (
              en.chargingSkill &&
              (card.applyStatus === 'stunned' || card.applyStatus === 'silenced')
            ) {
              this.tryInterruptBossCharge(en, player.seatId, card.applyStatus);
            }
          }
          if (runes.has('crimson_rune') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'bleeding', 2);
          }
          if (runes.has('frost_rune') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'frozen', 2);
          }
          if (runes.has('inferno_rune') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'burning', 3);
          }
          if (runes.has('venom_rune') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'poisoned', 3);
          }
          if (runes.has('precision_rune') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'marked', 2);
          }
          if (playerGear.passives.burn_on_hit && !en.defeated) {
            addOrExtendStatus(en.statuses, 'burning', playerGear.passives.burn_on_hit.value);
          }
          if (playerGear.passives.frost_on_spell && isSpellCast && !en.defeated) {
            addOrExtendStatus(en.statuses, 'frozen', playerGear.passives.frost_on_spell.value);
          }
          if (playerGear.passives.poison_on_hit && !en.defeated) {
            addOrExtendStatus(en.statuses, 'poisoned', playerGear.passives.poison_on_hit.value);
          }
          if (playerGear.passives.bleed_on_crit && isCrit && !en.defeated) {
            addOrExtendStatus(en.statuses, 'bleeding', playerGear.passives.bleed_on_crit.value);
          }
          if (playerGear.passives.vulnerable_on_hit && !en.defeated) {
            addOrExtendStatus(
              en.statuses,
              'vulnerable',
              playerGear.passives.vulnerable_on_hit.value
            );
          }
          if (playerGear.passives.mark_on_hit && isFirstAttackOfRound && !en.defeated) {
            addOrExtendStatus(en.statuses, 'marked', playerGear.passives.mark_on_hit.value);
          }
          if (playerGear.passives.silence_on_spell && isFirstSpellOfRound && !en.defeated) {
            addOrExtendStatus(en.statuses, 'silenced', playerGear.passives.silence_on_spell.value);
            if (en.chargingSkill) {
              this.tryInterruptBossCharge(en, player.seatId, 'Silenced');
            }
          }
          if (isFirstAttackBonus && !en.defeated) {
            addOrExtendStatus(en.statuses, 'marked', 3);
          }
          if (this.hasRunPassive(player, 'venom_blood') && !en.defeated) {
            addOrExtendStatus(en.statuses, 'poisoned', 2);
          }
          if (wasAlive && en.defeated) {
            if (playerGear.passives.mana_on_kill) {
              player.energy = Math.min(12, player.energy + playerGear.passives.mana_on_kill.value);
              this.drawPlayerCards(player, 1);
            }
            if (playerGear.passives.heal_on_kill && !player.downed) {
              const killHeal = Math.round(
                (player.maxHp * playerGear.passives.heal_on_kill.value) / 100
              );
              player.hp = Math.min(player.maxHp, player.hp + killHeal);
            }
          }
          return dealt;
        };

        // Apply Damage
        let totalDealtDamage = 0;
        const convTag = card.convertMagicToPhysical ? ' [Magic→Phys]' : '';
        if (physPart + magPart > 0) {
          this.roundAttacksBySeat[player.seatId] =
            (this.roundAttacksBySeat[player.seatId] ?? 0) + 1;
          this.totalAttacksBySeat[player.seatId] = nextTotalAttack;
          if (isFighterFirstHit) {
            this.addPlayerBlock(player, 250);
            effectsSummary.push('Semangat Pendekar +250 BLK');
          }
          if (isMarksmanEverySecond) {
            effectsSummary.push('Bidik Presisi (Tembus 25% ARM)');
          }
          if (isFirstAttackBonus) {
            this.firstAttackDoneBySeat.add(player.seatId);
          }
          if (targetRowEnemies.length > 0) {
            for (const en of targetRowEnemies) {
              totalDealtDamage += hitEnemy(en);
            }
            const scopeLabel = chosenRowLabel || 'Area';
            effectsSummary.push(
              `${isCrit ? 'KRITIKAL! ' : ''}${scopeLabel}${convTag} ${totalDealtDamage.toLocaleString('id-ID')} dmg`
            );
          } else if (targetEnemy) {
            const dealt = hitEnemy(targetEnemy);
            totalDealtDamage += dealt;
            effectsSummary.push(
              `${isCrit ? 'KRITIKAL! ' : ''}-${dealt.toLocaleString('id-ID')} HP${convTag} ke ${targetEnemy.name}`
            );
          }
          const totalLifestealPct =
            (player.lifestealPct || 0) +
            runeScale('vampiric_rune', 20) +
            (berserkActive ? 15 : 0) +
            (this.hasRunPassive(player, 'blood_pact') ? 10 : 0);
          if (totalDealtDamage > 0) {
            this.currentStageStats.totalDamageDealt += totalDealtDamage;
            if (totalDealtDamage > this.currentStageStats.highestHit) {
              this.currentStageStats.highestHit = totalDealtDamage;
            }
            this.recordSeatStat(
              this.currentStageStats.damageBySeats,
              player.seatId,
              totalDealtDamage
            );
          }
          // Enemy Anti-Lifesteal (Grievous Wounds) from equipped gear reduces player sustain
          let maxEnemyAntiHealPct = 0;
          for (const en of this.roomState.enemies) {
            if (en.defeated || !en.equippedGearIds?.length) continue;
            const enGear = computePlayerGearTotals(en.equippedGearIds);
            if (enGear.stats.grievousWoundsPct > maxEnemyAntiHealPct) {
              maxEnemyAntiHealPct = enGear.stats.grievousWoundsPct;
            }
          }
          const healFactor = Math.max(0.35, 1 - Math.min(65, maxEnemyAntiHealPct) / 100);

          if (totalDealtDamage > 0 && totalLifestealPct > 0) {
            const stealAmt = Math.max(
              1,
              Math.round(((totalDealtDamage * totalLifestealPct) / 100) * healFactor)
            );
            player.hp = Math.min(player.maxHp, player.hp + stealAmt);
            this.currentStageStats.totalHealingDone += stealAmt;
            this.recordSeatStat(
              this.currentStageStats.healBySeats,
              player.seatId,
              stealAmt
            );
            player.lastActionText = `+${stealAmt.toLocaleString('id-ID')} HP`;
            effectsSummary.push(
              maxEnemyAntiHealPct > 0
                ? `Lifesteal +${stealAmt.toLocaleString('id-ID')} HP (-${maxEnemyAntiHealPct}% Anti-LS)`
                : `Lifesteal +${stealAmt.toLocaleString('id-ID')} HP`
            );
          }
          if (totalMagicDealt > 0 && playerGear.stats.spellVampPct > 0 && !player.downed) {
            const svAmt = Math.max(
              1,
              Math.round(((totalMagicDealt * playerGear.stats.spellVampPct) / 100) * healFactor)
            );
            player.hp = Math.min(player.maxHp, player.hp + svAmt);
            this.currentStageStats.totalHealingDone += svAmt;
            this.recordSeatStat(this.currentStageStats.healBySeats, player.seatId, svAmt);
            effectsSummary.push(
              maxEnemyAntiHealPct > 0
                ? `Spell Vamp +${svAmt.toLocaleString('id-ID')} HP (-${maxEnemyAntiHealPct}% Anti-LS)`
                : `Spell Vamp +${svAmt.toLocaleString('id-ID')} HP`
            );
          }
          if (triggeredSpellEcho) {
            effectsSummary.push('Spell Echo!');
          }
        } else if (card.applyStatus) {
          if (targetRowEnemies.length > 0) {
            for (const en of targetRowEnemies) {
              addOrExtendStatus(en.statuses, card.applyStatus, card.statusDuration ?? 2);
            }
          } else if (targetEnemy) {
            addOrExtendStatus(targetEnemy.statuses, card.applyStatus, card.statusDuration ?? 2);
          } else if (card.target === 'all_allies') {
            for (const h of livingHeroes) {
              addOrExtendStatus(h.statuses, card.applyStatus, card.statusDuration ?? 2);
            }
          } else if (targetAlly) {
            addOrExtendStatus(targetAlly.statuses, card.applyStatus, card.statusDuration ?? 2);
          } else if (card.target === 'self') {
            addOrExtendStatus(player.statuses, card.applyStatus, card.statusDuration ?? 2);
          }
        }

        // Tank Innate Passive: Defend cards apply Taunt (1t)
        if (player.role === 'tank' && card.category === 'defend') {
          addOrExtendStatus(player.statuses, 'taunt', 1);
        }
        // Vanguard Provoke card also grants Thorns (2t)
        if (card.id.includes('ag_guardian_taunt')) {
          addOrExtendStatus(player.statuses, 'thorns', 2);
        }
        // Phoenix Revival card revives 1 downed ally (45% HP + Blessed)
        if (card.id.includes('ag_phoenix_revival')) {
          const downedAllies = this.roomState.playerOrder
            .map((id) => this.roomState.players[id])
            .filter((p): p is ChampionPlayerState => Boolean(p && p.downed));
          if (downedAllies.length > 0) {
            const reviveTarget = downedAllies[0];
            reviveTarget.downed = false;
            reviveTarget.endTurnReady = false;
            reviveTarget.hp = Math.max(1, Math.round(reviveTarget.maxHp * 0.45));
            addOrExtendStatus(reviveTarget.statuses, 'blessed', 2);
            reviveTarget.lastActionText = 'REVIVED!';
            effectsSummary.push(`Membangkitkan ${reviveTarget.championName}!`);
          }
        }
        // Support Innate Passive: Heal / All Allies grants +350 Block & cleanses 1 debuff
        if (
          player.role === 'support' &&
          (healAmt > 0 || card.target === 'all_allies')
        ) {
          const debuffSet = new Set<ChampionStatusKind>([
            'burning',
            'poisoned',
            'bleeding',
            'weakened',
            'cursed',
            'vulnerable',
            'frozen',
            'stunned',
            'silenced',
            'marked',
          ]);
          for (const h of livingHeroes) {
            this.addPlayerBlock(h, 350);
            const badIdx = h.statuses.findIndex((s) => debuffSet.has(s.kind));
            if (badIdx >= 0) h.statuses.splice(badIdx, 1);
          }
          effectsSummary.push('Beacon of Hope (+350 BLK & Cleanse)');
        }

        // Apply Block (capped at 45% Max HP so turtle-shielding cannot break balance)
        if (blkAmt > 0) {
          if (card.target === 'all_allies') {
            let totalAdded = 0;
            for (const h of livingHeroes) {
              const added = this.addPlayerBlock(h, blkAmt);
              totalAdded += added;
              h.lastActionText =
                added > 0 ? `+${added.toLocaleString('id-ID')} BLOCK` : 'CAP BLOCK';
            }
            this.currentStageStats.totalBlockGained += totalAdded;
            this.recordSeatStat(
              this.currentStageStats.blockBySeats,
              player.seatId,
              totalAdded
            );
            effectsSummary.push(`+${blkAmt.toLocaleString('id-ID')} Block tim (maks 45% HP)`);
          } else if (targetAlly) {
            const added = this.addPlayerBlock(targetAlly, blkAmt);
            targetAlly.lastActionText =
              added > 0 ? `+${added.toLocaleString('id-ID')} BLOCK` : 'CAP BLOCK';
            this.currentStageStats.totalBlockGained += added;
            this.recordSeatStat(this.currentStageStats.blockBySeats, player.seatId, added);
            effectsSummary.push(
              `+${added.toLocaleString('id-ID')} Block ke ${targetAlly.championName}`
            );
          } else {
            const added = this.addPlayerBlock(player, blkAmt);
            player.lastActionText =
              added > 0 ? `+${added.toLocaleString('id-ID')} BLOCK` : 'CAP BLOCK';
            this.currentStageStats.totalBlockGained += added;
            this.recordSeatStat(this.currentStageStats.blockBySeats, player.seatId, added);
            effectsSummary.push(`+${added.toLocaleString('id-ID')} Block`);
          }
        }

        // Apply Heal
        if (healAmt > 0) {
          const healText = healAmt.toLocaleString('id-ID');
          if (card.target === 'all_allies') {
            for (const h of livingHeroes) {
              h.hp = Math.min(h.maxHp, h.hp + healAmt);
              h.lastActionText = `+${healText} HP`;
            }
            this.currentStageStats.totalHealingDone += healAmt * livingHeroes.length;
            this.recordSeatStat(
              this.currentStageStats.healBySeats,
              player.seatId,
              healAmt * livingHeroes.length
            );
            effectsSummary.push(`+${healText} HP tim`);
          } else if (targetAlly) {
            targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + healAmt);
            targetAlly.lastActionText = `+${healText} HP`;
            this.currentStageStats.totalHealingDone += healAmt;
            this.recordSeatStat(this.currentStageStats.healBySeats, player.seatId, healAmt);
            effectsSummary.push(`+${healText} HP`);
          } else {
            player.hp = Math.min(player.maxHp, player.hp + healAmt);
            player.lastActionText = `+${healText} HP`;
            this.currentStageStats.totalHealingDone += healAmt;
            this.recordSeatStat(this.currentStageStats.healBySeats, player.seatId, healAmt);
            effectsSummary.push(`+${healText} HP`);
          }
        }

        this.currentStageStats.cardsPlayed += 1;

        const totalDraw = (card.drawCards ?? 0) + (runes.has('swift_rune') ? 1 : 0);
        if (totalDraw > 0) {
          this.drawPlayerCards(player, totalDraw);
          effectsSummary.push(`+${totalDraw} Kartu`);
        }

        const totalGainEnergy = (card.gainEnergy ?? 0) + (runes.has('surge_rune') ? 1 : 0);
        if (totalGainEnergy > 0) {
          player.energy = Math.min(12, player.energy + totalGainEnergy);
          effectsSummary.push(`+${totalGainEnergy} EN`);
        }

        if (card.gainEssence && card.gainEssence > 0) {
          player.essence = Math.min(10, (player.essence ?? 0) + card.gainEssence);
          effectsSummary.push(`+${card.gainEssence} Essence`);
        }

        if (card.gainSelfPoison && card.gainSelfPoison > 0) {
          player.poisonStacks = Math.min(30, (player.poisonStacks ?? 0) + card.gainSelfPoison);
          effectsSummary.push(`+${card.gainSelfPoison} Poison Diri`);
        }

        if (runes.has('venom_rune')) {
          player.poisonStacks = Math.min(30, (player.poisonStacks ?? 0) + 2);
          effectsSummary.push('+2 Poison Diri (Rune)');
        }
        if (runes.has('thorns_rune')) {
          addOrExtendStatus(player.statuses, 'thorns', 2);
          effectsSummary.push('Thorns 2t (Rune)');
        }
        if (runes.has('sanctuary_rune')) {
          const sancHeal = Math.max(200, Math.round(player.maxHp * 0.08));
          player.hp = Math.min(player.maxHp, player.hp + sancHeal);
          addOrExtendStatus(player.statuses, 'regen', 2);
          this.currentStageStats.totalHealingDone += sancHeal;
          this.recordSeatStat(this.currentStageStats.healBySeats, player.seatId, sancHeal);
          effectsSummary.push(`+${sancHeal.toLocaleString('id-ID')} HP & Regen (Rune)`);
        }

        this.roundCardsPlayedBySeat[player.seatId] =
          (this.roundCardsPlayedBySeat[player.seatId] ?? 0) + 1;
        if (
          this.hasRunPassive(player, 'arcane_surge') &&
          this.roundCardsPlayedBySeat[player.seatId] % 3 === 0
        ) {
          player.energy = Math.min(12, player.energy + 1);
          effectsSummary.push('Arcane Surge +1 EN');
        }

        if (
          playerGear.passives.shield_on_spell &&
          (card.category === 'spell' || card.category === 'skill')
        ) {
          const spBlk = this.addPlayerBlock(player, playerGear.passives.shield_on_spell.value);
          if (spBlk > 0) {
            effectsSummary.push(`Arcane Ward +${spBlk.toLocaleString('id-ID')} BLK`);
          }
        }

        const hitEnemyIds =
          targetRowEnemies.length > 0
            ? targetRowEnemies.map((e) => e.instanceId)
            : targetEnemy
              ? [targetEnemy.instanceId]
              : [];

        // Build Rage Gauge when playing cards (+16 Rage per card played)
        const maxR = player.maxRage ?? player.rageUltimate?.rageCost ?? 100;
        player.rage = Math.min(maxR, (player.rage ?? 0) + 16);

        let pushedVfx = false;

        if (hitEnemyIds.length > 0 && (physPart + magPart > 0 || card.applyStatus)) {
          const atkKind: ChampionVfxKind = card.isPowerCard
            ? 'ultimate'
            : primaryType === 'magic' || card.category === 'spell'
              ? 'spell'
              : 'slash';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'enemy',
            targetIds: hitEnemyIds,
            kind: atkKind,
            vfxPresetId: card.vfxPresetId,
            label: card.name,
            isUltimate: card.isPowerCard,
            isCrit,
            damageType: primaryType,
            element: player.element,
            value: totalDealtDamage,
            statusApplied: card.applyStatus,
          });
          pushedVfx = true;
        }

        if (
          blkAmt > 0 ||
          healAmt > 0 ||
          (card.applyStatus && ['self', 'single_ally', 'all_allies'].includes(card.target))
        ) {
          const allyTargetIds =
            card.target === 'all_allies'
              ? livingHeroes.map((h) => h.seatId)
              : targetAlly
                ? [targetAlly.seatId]
                : [player.seatId];
          const buffKind: ChampionVfxKind =
            healAmt > 0 && blkAmt === 0 ? 'heal' : blkAmt > 0 ? 'shield' : 'buff';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: allyTargetIds,
            kind: buffKind,
            // Only reuse custom offensive vfxPresetId on ally side if this card did not target enemies
            vfxPresetId: hitEnemyIds.length === 0 ? card.vfxPresetId : undefined,
            label: card.name,
            isUltimate: card.isPowerCard && hitEnemyIds.length === 0,
            element: player.element,
            value: healAmt > 0 ? healAmt : blkAmt,
            statusApplied: card.applyStatus,
          });
          pushedVfx = true;
        }

        if (!pushedVfx) {
          const fallbackTargetIds =
            card.target === 'all_allies'
              ? livingHeroes.map((h) => h.seatId)
              : targetAlly
                ? [targetAlly.seatId]
                : [player.seatId];
          const fallbackKind: ChampionVfxKind = card.isPowerCard
            ? 'ultimate'
            : card.category === 'spell'
              ? 'spell'
              : card.category === 'defend'
                ? 'shield'
                : 'buff';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: fallbackTargetIds,
            kind: fallbackKind,
            vfxPresetId: card.vfxPresetId,
            label: card.name,
            isUltimate: card.isPowerCard,
            element: player.element,
            statusApplied: card.applyStatus,
          });
        }

        this.pushLog(
          `${player.championName} memainkan [${card.name}] (${effectsSummary.join(', ') || 'aktif'}).`,
          'action'
        );

        const encounter =
          encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        if (encounter) {
          this.checkWaveOrVictory(encounter);
        }

        this.broadcastState();
      }
    );

    this.onMessage('CAST_RAGE_ULTIMATE', (client, payload?: { targetId?: string }) => {
      if (this.roomState.phase !== 'battle') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || player.downed) return;
      if (!this.checkActionRateLimit(seatId!)) return;

      if (hasStatus(player.statuses, 'stunned')) {
        this.sendError(client, 'Terkena Stun! Tidak dapat mengeluarkan Ultimate.');
        return;
      }
      if (hasStatus(player.statuses, 'silenced')) {
        this.sendError(client, 'Terkena Silenced! Tidak dapat mengeluarkan Ultimate.');
        return;
      }

      const ult = player.rageUltimate;
      const cfgNow = championsConfigStore.getConfig();
      if (cfgNow.enableRageUltimate === false || !ult || ult.enabled === false) {
        this.sendError(client, 'Rage Ultimate sedang dinonaktifkan untuk Champion ini.');
        return;
      }
      if ((player.ultimateCooldown ?? 0) > 0) {
        this.sendError(
          client,
          `Ultimate masih Cooldown (${player.ultimateCooldown} ronde tersisa).`
        );
        return;
      }
      const curRage = player.rage ?? 0;
      if (curRage < ult.rageCost) {
        this.sendError(
          client,
          `Poin Rage belum penuh (${curRage}/${ult.rageCost}).`
        );
        return;
      }

      const livingEnemies = this.roomState.enemies.filter((e) => !e.defeated);
      if (livingEnemies.length === 0) return;

      // Consume Rage & start Cooldown immediately
      player.rage = 0;
      player.ultimateCooldown = Math.max(1, ult.cooldownRounds);
      player.lastActionText = `ULTIMATE: ${ult.name}`;

      // 1. Broadcast Cinematic Cut-in FIRST to all teammates
      this.ultimateSeq += 1;
      const cinEvent: ChampionUltimateCinematicEvent = {
        seq: this.ultimateSeq,
        seatId: player.seatId,
        championName: player.championName,
        artUrl: ult.cutinArtUrl || player.artUrl,
        element: player.element,
        ultimateName: ult.name,
        tagline: ult.tagline || 'RAGE UNLEASHED!',
        damageType: ult.damageType,
        createdAt: Date.now(),
      };
      this.broadcast('ULTIMATE_CINEMATIC', cinEvent);
      this.broadcastState();

      // 2. Execute the actual Ultimate impact & VFX AFTER the cinematic cut-in peaks (~1150ms)
      this.clock.setTimeout(() => {
        if (this.roomState.phase !== 'battle') return;
        const freshPlayer = this.roomState.players[seatId!];
        if (!freshPlayer || freshPlayer.downed) return;

        const targetsNow = this.roomState.enemies.filter((e) => !e.defeated);
        const livingHeroes = this.roomState.playerOrder
          .map((id) => this.roomState.players[id])
          .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));

        const chosenEnemies =
          ult.target === 'single_enemy'
            ? [
                targetsNow.find((e) => e.instanceId === payload?.targetId) ??
                  targetsNow[0],
              ].filter((e): e is ChampionEnemyInstance => Boolean(e))
            : targetsNow;

        const baseStat =
          ult.damageType === 'magic'
            ? Math.max(freshPlayer.magicPower, freshPlayer.physicalAttack)
            : Math.max(freshPlayer.physicalAttack, freshPlayer.magicPower);
        const pGear = computePlayerGearTotals(freshPlayer.equippedGearIds);
        const partyAura = this.getPartyAuraBonus();
        const rawUltDmg = Math.round(
          baseStat *
            ult.powerMultiplier *
            (1 +
              ((freshPlayer.attackBonusPct || 0) +
                (ult.damageType === 'magic'
                  ? pGear.stats.magicPct
                  : pGear.stats.attackPct) +
                partyAura.pct) /
                100)
        );

        let totalDealt = 0;
        const hitEnemyIds: string[] = [];
        for (const en of chosenEnemies) {
          if (en.defeated) continue;
          const dealt = this.applyDamageToEnemy(
            en,
            rawUltDmg,
            true,
            ult.damageType,
            ult.damageType === 'true' ? 1 : 0.45
          );
          totalDealt += dealt;
          hitEnemyIds.push(en.instanceId);
          if (!en.defeated && ult.applyStatus && ult.applyStatus !== 'blessed') {
            addOrExtendStatus(en.statuses, ult.applyStatus, ult.statusDuration ?? 2);
          }
        }

        if (totalDealt > 0) {
          this.currentStageStats.totalDamageDealt += totalDealt;
          if (totalDealt > this.currentStageStats.highestHit) {
            this.currentStageStats.highestHit = totalDealt;
          }
          this.recordSeatStat(
            this.currentStageStats.damageBySeats,
            freshPlayer.seatId,
            totalDealt
          );
        }

        // Optional party heal / shield / bless
        const summaryParts: string[] = [];
        if (totalDealt > 0) {
          summaryParts.push(`${totalDealt.toLocaleString('id-ID')} DMG`);
        }
        if (ult.healPct && ult.healPct > 0) {
          let totalHeal = 0;
          for (const h of livingHeroes) {
            const healAmt = Math.round((h.maxHp * ult.healPct) / 100);
            h.hp = Math.min(h.maxHp, h.hp + healAmt);
            totalHeal += healAmt;
          }
          this.currentStageStats.totalHealingDone += totalHeal;
          this.recordSeatStat(
            this.currentStageStats.healBySeats,
            freshPlayer.seatId,
            totalHeal
          );
          summaryParts.push(`+${ult.healPct}% Party HP`);
        }
        if (ult.shieldPct && ult.shieldPct > 0) {
          for (const h of livingHeroes) {
            this.addPlayerBlock(h, Math.round((h.maxHp * ult.shieldPct) / 100));
          }
          summaryParts.push(`+${ult.shieldPct}% Party Shield`);
        }
        if (ult.applyStatus === 'blessed') {
          for (const h of livingHeroes) {
            addOrExtendStatus(h.statuses, 'blessed', ult.statusDuration ?? 2);
          }
          summaryParts.push('Party Blessed');
        }
        if (freshPlayer.role === 'tank') {
          addOrExtendStatus(freshPlayer.statuses, 'taunt', 2);
        }

        if (hitEnemyIds.length > 0) {
          this.pushVfx({
            actorSide: 'hero',
            actorId: freshPlayer.seatId,
            targetSide: 'enemy',
            targetIds: hitEnemyIds,
            kind: 'ultimate',
            vfxPresetId: ult.vfxPresetId,
            label: ult.name,
            isUltimate: true,
            isCrit: true,
            damageType: ult.damageType,
            element: freshPlayer.element,
            value: totalDealt,
            statusApplied: ult.applyStatus,
          });
        }

        this.pushLog(
          `RAGE ULTIMATE! ${freshPlayer.championName} melepaskan [${ult.name}] (${summaryParts.join(', ')})!`,
          'wave'
        );

        const { encounters } = this.getRosterAndEncounters();
        const encounter =
          encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        if (encounter) {
          this.checkWaveOrVictory(encounter);
        }
        this.broadcastState();
      }, 1150);
    });

    this.onMessage('CAST_TEAM_SYNTHESIS', (client) => {
      if (this.roomState.phase !== 'battle') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || player.downed) return;
      if (!this.checkActionRateLimit(seatId!)) return;

      const cfgNow = championsConfigStore.getConfig();
      const ultA = player.rageUltimate;
      if (cfgNow.enableRageUltimate === false || !ultA || ultA.enabled === false) {
        this.sendError(client, 'Rage Ultimate sedang dinonaktifkan.');
        return;
      }
      if ((player.rage ?? 0) < ultA.rageCost || (player.ultimateCooldown ?? 0) > 0) {
        this.sendError(client, 'Rage Anda belum siap untuk Team Synthesis.');
        return;
      }

      const partner = this.roomState.playerOrder
        .map((id) => this.roomState.players[id])
        .find(
          (p): p is ChampionPlayerState =>
            Boolean(
              p &&
                p.seatId !== player.seatId &&
                !p.downed &&
                p.rageUltimate &&
                p.rageUltimate.enabled !== false &&
                (p.rage ?? 0) >= p.rageUltimate.rageCost &&
                (p.ultimateCooldown ?? 0) <= 0
            )
        );
      if (!partner || !partner.rageUltimate) {
        this.sendError(client, 'Butuh minimal 1 rekan tim lain dengan Rage 100% siap!');
        return;
      }

      const ultB = partner.rageUltimate;
      player.rage = 0;
      player.ultimateCooldown = Math.max(1, ultA.cooldownRounds);
      partner.rage = 0;
      partner.ultimateCooldown = Math.max(1, ultB.cooldownRounds);

      const synName = `SYNTHESIS: ${player.championName.split(',')[0]} × ${partner.championName.split(',')[0]}`;
      this.ultimateSeq += 1;
      const cinEvent: ChampionUltimateCinematicEvent = {
        seq: this.ultimateSeq,
        seatId: player.seatId,
        championName: player.championName,
        artUrl: ultA.cutinArtUrl || player.artUrl,
        element: player.element,
        ultimateName: synName,
        tagline: 'DUET RESONANSI RAGE · SERANGAN GABUNGAN!',
        damageType: 'true',
        isSynthesis: true,
        partnerName: partner.championName,
        partnerArtUrl: ultB.cutinArtUrl || partner.artUrl,
        createdAt: Date.now(),
      };
      this.broadcast('ULTIMATE_CINEMATIC', cinEvent);
      this.broadcastState();

      this.clock.setTimeout(() => {
        if (this.roomState.phase !== 'battle') return;
        const targetsNow = this.roomState.enemies.filter((e) => !e.defeated);
        const livingHeroes = this.roomState.playerOrder
          .map((id) => this.roomState.players[id])
          .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));

        const statA = Math.max(player.physicalAttack, player.magicPower);
        const statB = Math.max(partner.physicalAttack, partner.magicPower);
        const combinedDmg = Math.round((statA * ultA.powerMultiplier + statB * ultB.powerMultiplier) * 0.92);

        let totalDealt = 0;
        const hitIds: string[] = [];
        for (const en of targetsNow) {
          if (en.defeated) continue;
          if ((en.breakShield ?? 0) > 1 && (en.brokenRounds ?? 0) <= 0) {
            en.breakShield = Math.max(1, (en.breakShield ?? 0) - 2);
          }
          totalDealt += this.applyDamageToEnemy(en, combinedDmg, true, 'true', 1);
          hitIds.push(en.instanceId);
          if (!en.defeated) {
            addOrExtendStatus(en.statuses, 'vulnerable', 2);
          }
        }
        for (const h of livingHeroes) {
          h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.25));
          this.addPlayerBlock(h, Math.round(h.maxHp * 0.2));
          addOrExtendStatus(h.statuses, 'blessed', 2);
        }
        if (hitIds.length > 0) {
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'enemy',
            targetIds: hitIds,
            kind: 'ultimate',
            vfxPresetId: ultA.vfxPresetId,
            label: synName,
            isUltimate: true,
            isCrit: true,
            damageType: 'true',
            element: player.element,
            value: totalDealt,
          });
        }
        this.pushLog(
          `✦ TEAM SYNTHESIS! ${player.championName} × ${partner.championName} menghantam ${totalDealt.toLocaleString('id-ID')} True DMG & memulihkan seluruh party!`,
          'wave'
        );
        const { encounters } = this.getRosterAndEncounters();
        const encounter =
          encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        if (encounter) {
          this.checkWaveOrVictory(encounter);
        }
        this.broadcastState();
      }, 1150);
    });

    this.onMessage('BATTLE_PING', (client, payload?: { kind?: ChampionBattlePingKind }) => {
      if (this.roomState.phase !== 'battle') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player) return;
      const now = Date.now();
      if (now - (this.lastEmoteAt.get(seatId!) ?? 0) < 1200) return;
      this.lastEmoteAt.set(seatId!, now);

      const kind: ChampionBattlePingKind =
        payload?.kind === 'need_heal' || payload?.kind === 'hold_ult'
          ? payload.kind
          : 'focus_boss';
      const label =
        kind === 'need_heal'
          ? 'Butuh Heal!'
          : kind === 'hold_ult'
            ? 'Tahan Ult / Synthesis!'
            : 'Fokus Boss!';
      this.ultimateSeq += 1;
      const pingEv: ChampionBattlePingEvent = {
        seq: this.ultimateSeq,
        seatId: player.seatId,
        playerName: player.playerName,
        championName: player.championName.split(',')[0],
        kind,
        label,
        createdAt: now,
      };
      this.broadcast('BATTLE_PING', pingEv);
    });

    this.onMessage('END_TURN', (client) => {
      if (this.roomState.phase !== 'battle') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || player.downed) return;

      player.endTurnReady = !player.endTurnReady;
      const livingConnected = this.roomState.playerOrder
        .map((id) => this.roomState.players[id])
        .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed && p.connected));

      if (livingConnected.length > 0 && livingConnected.every((p) => p.endTurnReady)) {
        this.runEnemyTurn();
      }

      this.broadcastState();
    });

    this.onMessage('CLAIM_REWARD_CARD', (client, payload: { cardId?: string }) => {
      if (this.roomState.phase !== 'reward' || !this.roomState.expedition?.reward) return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      const reward = this.roomState.expedition.reward;
      if (!player || reward.claimedCardBySeats[seatId!]) return;
      const chosenId = payload?.cardId;
      if (!chosenId || !reward.cardChoices.includes(chosenId)) return;
      const baseCard = this.roomState.cardCatalog[chosenId];
      if (!baseCard) return;

      const runId = this.cloneCardIntoRunCatalog(seatId!, baseCard);
      player.deckCardIds.push(runId);
      reward.claimedCardBySeats[seatId!] = chosenId;
      this.syncRewardSeatReady(seatId!);
      this.pushLog(`${player.championName} mengambil kartu [${baseCard.name}] ke dalam deck.`, 'action');
      this.broadcastState();
    });

    this.onMessage(
      'CLAIM_REWARD_RUNE',
      (client, payload: { runeId?: ChampionRuneId; targetCardId?: string }) => {
        if (this.roomState.phase !== 'reward' || !this.roomState.expedition?.reward) return;
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        const reward = this.roomState.expedition.reward;
        if (!player || reward.claimedRuneBySeats[seatId!]) return;
        if (!payload?.runeId || !reward.runeChoices.includes(payload.runeId)) return;
        const rn = CHAMPION_RUNES.find((r) => r.id === payload.runeId);
        const targetId = payload?.targetCardId;
        if (targetId === '__bag__') {
          this.addRuneToPlayerBag(player, payload.runeId);
          reward.claimedRuneBySeats[seatId!] = payload.runeId;
          this.syncRewardSeatReady(seatId!);
          this.pushLog(
            `${player.championName} menyimpan [${rn?.name ?? payload.runeId}] ke Tas Ekspedisi.`,
            'action'
          );
          this.broadcastState();
          return;
        }
        if (!targetId || !player.deckCardIds.includes(targetId)) return;
        const targetCard = this.roomState.cardCatalog[targetId];
        if (!targetCard) return;

        const sockRes = this.socketRuneOnCard(targetCard, payload.runeId);
        if (!sockRes.ok) {
          this.sendError(client, sockRes.error);
          return;
        }
        reward.claimedRuneBySeats[seatId!] = payload.runeId;
        this.syncRewardSeatReady(seatId!);
        this.pushLog(
          `${player.championName} memasang [${rn?.name ?? payload.runeId}] pada [${targetCard.name}].`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage('CLAIM_REWARD_PASSIVE', (client, payload: { passiveId?: string }) => {
      if (this.roomState.phase !== 'reward' || !this.roomState.expedition?.reward) return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      const reward = this.roomState.expedition.reward;
      if (!player || reward.claimedPassiveBySeats[seatId!]) return;
      if (!payload?.passiveId || !reward.passiveChoices.includes(payload.passiveId)) return;

      this.grantPassiveToPlayer(player, payload.passiveId);
      reward.claimedPassiveBySeats[seatId!] = payload.passiveId;
      this.syncRewardSeatReady(seatId!);
      this.broadcastState();
    });

    this.onMessage('NODE_READY', (client) => {
      const exp = this.roomState.expedition;
      if (!exp || !this.isNodePhase()) return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player) return;

      if (
        this.roomState.phase === 'event' &&
        !exp.activeEvent?.resolvedBySeats?.[seatId!]
      ) {
        this.sendError(client, 'Pilih opsi Event terlebih dahulu.');
        return;
      }

      if (!exp.readyToProceedSeats) exp.readyToProceedSeats = {};
      if (exp.readyToProceedSeats[seatId!]) {
        delete exp.readyToProceedSeats[seatId!];
      } else {
        exp.readyToProceedSeats[seatId!] = true;
      }
      this.broadcastState();
    });

    this.onMessage('PROCEED_TO_PATHS', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const exp = this.roomState.expedition;
      if (!seatId || seatId !== this.roomState.hostSeatId || !exp) return;
      if (!this.isNodePhase()) return;

      const connectedPlayers = this.roomState.playerOrder
        .map((id) => this.roomState.players[id])
        .filter((p): p is ChampionPlayerState => Boolean(p && p.connected));

      if (this.roomState.phase === 'event') {
        const unresolved = connectedPlayers.filter(
          (p) => !exp.activeEvent?.resolvedBySeats?.[p.seatId]
        );
        if (unresolved.length > 0) {
          this.sendError(
            client,
            `Menunggu pemain memilih Event: ${unresolved.map((p) => p.playerName).join(', ')}`
          );
          return;
        }
      }

      const waiting = connectedPlayers.filter(
        (p) => p.seatId !== seatId && !exp.readyToProceedSeats?.[p.seatId]
      );
      if (waiting.length > 0) {
        this.sendError(
          client,
          `Menunggu pemain lain selesai: ${waiting.map((p) => p.playerName).join(', ')}`
        );
        return;
      }

      if (exp.pendingAmbushElite) {
        const { encounters } = this.getRosterAndEncounters();
        const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        exp.pendingAmbushElite = false;
        exp.readyToProceedSeats = {};
        exp.activeEvent = undefined;
        exp.currentNodeType = 'elite';
        if (enc) {
          this.setupStageBattle(enc, exp.currentStage, 'elite');
        }
        this.broadcastState();
        return;
      }

      const nextStage = exp.currentStage + 1;
      const dungeonFloor = this.roomState.dungeon;

      // If we entered battle from 2D Dungeon Explore, return to the same floor (or advance if floor boss fell)
      if (dungeonFloor && this.roomState.phase === 'reward') {
        const defeatedPack = dungeonFloor.enemyPacks.find(
          (p) => p.id === dungeonFloor.activeBattlePackId
        );
        const wasFloorBoss = Boolean(defeatedPack?.isBoss);
        this.dungeonManager.markActivePackCleared();
        exp.reward = undefined;
        exp.readyToProceedSeats = {};

        if (wasFloorBoss) {
          if (nextStage > exp.totalStages) {
            this.roomState.phase = 'victory';
            this.broadcastState();
            return;
          }
          const { encounters } = this.getRosterAndEncounters();
          const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
          const nextTimeline = exp.timeline.find((t) => t.stage === nextStage);
          if (enc) {
            this.enterDungeonFloor(enc, nextStage, nextTimeline?.nodeType ?? 'battle');
          }
        } else {
          this.roomState.enemies = [];
          this.roomState.phase = 'dungeon_explore';
          this.startDungeonTickLoop();
          this.pushLog(
            `Patroli dikalahkan! Party kembali ke Lantai ${dungeonFloor.floorNumber} untuk melanjutkan eksplorasi.`,
            'wave'
          );
        }
        this.broadcastState();
        return;
      }

      if (nextStage > exp.totalStages) {
        exp.readyToProceedSeats = {};
        this.roomState.phase = 'victory';
        this.broadcastState();
        return;
      }

      exp.reward = undefined;
      exp.merchantOffers = [];
      exp.forgeRunes = [];
      exp.activeEvent = undefined;
      exp.readyToProceedSeats = {};
      exp.pendingAmbushElite = false;
      exp.pathChoices = this.buildThreeRandomPaths(nextStage, exp.currentNodeType);
      this.roomState.phase = 'path_select';
      this.broadcastState();
    });

    this.onMessage('CHOOSE_PATH', (client, payload: { choiceId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const exp = this.roomState.expedition;
      if (
        !seatId ||
        seatId !== this.roomState.hostSeatId ||
        this.roomState.phase !== 'path_select' ||
        !exp
      ) {
        return;
      }
      const chosen =
        exp.pathChoices.find((c) => c.id === payload?.choiceId) ?? exp.pathChoices[0];
      if (!chosen) return;

      const nextStage = exp.currentStage + 1;
      exp.currentStage = nextStage;
      exp.currentNodeType = chosen.nodeType;
      exp.pathChoices = [];

      for (const t of exp.timeline) {
        if (t.stage < nextStage) t.status = 'cleared';
        else if (t.stage === nextStage) {
          t.status = 'current';
          t.nodeType = chosen.nodeType;
          t.label = NODE_DISPLAY_META[chosen.nodeType].title;
        }
      }

      for (const id of this.roomState.playerOrder) {
        const p = this.roomState.players[id];
        if (p) {
          p.campfireActionDone = false;
          p.campfireUsedActions = [];
          p.endTurnReady = false;
        }
      }

      const { encounters } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];

      if (
        chosen.nodeType === 'battle' ||
        chosen.nodeType === 'elite' ||
        chosen.nodeType === 'mid_boss' ||
        chosen.nodeType === 'late_boss' ||
        chosen.nodeType === 'boss'
      ) {
        if (enc) {
          this.setupStageBattle(enc, nextStage, chosen.nodeType);
        }
      } else if (chosen.nodeType === 'campfire') {
        exp.forgeRunes = this.pickRandomFrom(CHAMPION_RUNES, 3).map((r) => r.id);
        const safePool = CHAMPION_EXPEDITION_ITEMS.filter((it) => it.id !== 'phoenix_feather');
        exp.campfireConsumableId =
          safePool.length > 0
            ? safePool[crypto.randomInt(0, safePool.length)].id
            : 'potion_crimson';
        exp.readyToProceedSeats = {};
        exp.pendingAmbushElite = false;
        this.roomState.enemies = [];
        this.roomState.phase = 'campfire';
        this.scheduleTurnTimer();
        this.pushLog(`Stage ${nextStage}/${exp.totalStages}: Tiba di Safe Zone Api Unggun.`, 'wave');
      } else if (chosen.nodeType === 'merchant') {
        exp.merchantOffers = this.populateMerchantOffers();
        exp.readyToProceedSeats = {};
        exp.pendingAmbushElite = false;
        this.roomState.enemies = [];
        this.roomState.phase = 'merchant';
        this.scheduleTurnTimer();
        this.pushLog(`Stage ${nextStage}/${exp.totalStages}: Bertemu Pasar Pengembara!`, 'wave');
      } else if (chosen.nodeType === 'rune_forge') {
        exp.forgeRunes = this.pickRandomFrom(CHAMPION_RUNES, 3).map((r) => r.id);
        exp.forgeUsedBySeats = {};
        exp.readyToProceedSeats = {};
        exp.pendingAmbushElite = false;
        this.roomState.enemies = [];
        this.roomState.phase = 'rune_forge';
        this.scheduleTurnTimer();
        this.pushLog(`Stage ${nextStage}/${exp.totalStages}: Menemukan Altar Rune Kuno.`, 'wave');
      } else if (chosen.nodeType === 'event') {
        const evt = EXPEDITION_EVENTS[crypto.randomInt(0, EXPEDITION_EVENTS.length)];
        exp.activeEvent = {
          id: evt.id,
          title: evt.title,
          description: evt.description,
          choices: evt.choices.map((c) => ({ id: c.id, label: c.label, hint: c.hint })),
          resolvedBySeats: {},
        };
        exp.readyToProceedSeats = {};
        exp.pendingAmbushElite = false;
        this.roomState.enemies = [];
        this.roomState.phase = 'event';
        this.scheduleTurnTimer();
        this.pushLog(`Stage ${nextStage}/${exp.totalStages}: Event "${evt.title}".`, 'wave');
      }

      this.broadcastState();
    });

    this.onMessage(
      'CAMPFIRE_ACTION',
      (
        client,
        payload: {
          action?: CampfireActionKind;
          targetCardId?: string;
          runeId?: ChampionRuneId;
        }
      ) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (
          (this.roomState.phase !== 'campfire' && !this.isPlayerAtDungeonPoi(seatId, 'campfire')) ||
          !this.roomState.expedition
        ) {
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player) return;

        if (payload?.action === 'swap_row') {
          player.row = player.row === 'front' ? 'back' : 'front';
          this.pushLog(
            `${player.championName} bertukar formasi ke Baris ${player.row === 'front' ? 'Depan' : 'Belakang'}.`,
            'action'
          );
          this.broadcastState();
          return;
        }

        if (payload?.action === 'reincarnation_stone') {
          const exp = this.roomState.expedition;
          if (exp.checkpointStage && !exp.checkpointUsed) {
            this.sendError(client, `Reincarnation Stone is already active at Stage ${exp.checkpointStage}.`);
            return;
          }
          if (exp.checkpointUsed) {
            this.sendError(client, 'Reincarnation Stone can only be used once per expedition.');
            return;
          }
          exp.checkpointStage = exp.currentStage;
          exp.checkpointNodeType = exp.currentNodeType;
          exp.checkpointUsed = false;
          this.pushLog(
            `${player.championName} activated the REINCARNATION STONE! Checkpoint saved at Stage ${exp.currentStage}.`,
            'wave'
          );
          this.broadcastState();
          return;
        }

        if (!player.campfireUsedActions) player.campfireUsedActions = [];
        const usedActions = player.campfireUsedActions;
        const markUsed = (act: CampfireFloorAction) => {
          if (!usedActions.includes(act)) {
            usedActions.push(act);
          }
          const allFloorActions: CampfireFloorAction[] = [
            'rest',
            'upgrade',
            'socket_rune',
            'take_consumable',
          ];
          player.campfireActionDone = allFloorActions.every((a) => usedActions.includes(a));
        };

        const cfg = this.roomState.expedition.config;
        if (payload?.action === 'rest') {
          if (usedActions.includes('rest')) {
            this.sendError(client, 'Heal di Safe Zone lantai ini sudah digunakan.');
            return;
          }
          if (player.downed) {
            this.sendError(
              client,
              'Champion sedang tumbang! Gunakan Phoenix Feather terlebih dahulu untuk bangkit.'
            );
            return;
          }
          const healAmt = Math.max(500, Math.round((player.maxHp * cfg.campfireHealPct) / 100));
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          markUsed('rest');
          this.pushLog(`${player.championName} beristirahat di Api Unggun (+${cfg.campfireHealPct}% HP).`, 'action');
        } else if (payload?.action === 'upgrade') {
          if (usedActions.includes('upgrade')) {
            this.sendError(client, 'Upgrade kartu di Safe Zone lantai ini sudah digunakan.');
            return;
          }
          const cid = payload?.targetCardId;
          const card = cid && player.deckCardIds.includes(cid) ? this.roomState.cardCatalog[cid] : undefined;
          if (!card) {
            this.sendError(client, 'Pilih kartu di deck untuk di-upgrade.');
            return;
          }
          const curLvl = card.upgradeLevel ?? 0;
          if (curLvl >= 3) {
            this.sendError(client, 'Kartu ini sudah mencapai batas Upgrade +3.');
            return;
          }
          card.upgradeLevel = curLvl + 1;
          markUsed('upgrade');
          this.pushLog(
            `${player.championName} meng-upgrade [${card.name}] ke +${card.upgradeLevel}!`,
            'action'
          );
        } else if (payload?.action === 'socket_rune') {
          if (usedActions.includes('socket_rune')) {
            this.sendError(client, 'Ambil/Pasang Rune di Safe Zone lantai ini sudah digunakan.');
            return;
          }
          const cid = payload?.targetCardId;
          const rid = payload?.runeId;
          if (!rid || !this.roomState.expedition.forgeRunes.includes(rid)) {
            this.sendError(client, 'Pilih Rune yang valid.');
            return;
          }
          const rn = CHAMPION_RUNES.find((r) => r.id === rid);
          if (cid === '__bag__') {
            this.addRuneToPlayerBag(player, rid);
            markUsed('socket_rune');
            this.pushLog(
              `${player.championName} menyimpan [${rn?.name ?? rid}] ke Tas dari Api Unggun.`,
              'action'
            );
          } else {
            const card = cid && player.deckCardIds.includes(cid) ? this.roomState.cardCatalog[cid] : undefined;
            if (!card) {
              this.sendError(client, 'Pilih kartu target di deck atau simpan ke Tas.');
              return;
            }
            const sockRes = this.socketRuneOnCard(card, rid);
            if (!sockRes.ok) {
              this.sendError(client, sockRes.error);
              return;
            }
            markUsed('socket_rune');
            this.pushLog(
              `${player.championName} menempa [${rn?.name ?? rid}] pada [${card.name}].`,
              'action'
            );
          }
        } else if (payload?.action === 'take_consumable') {
          if (usedActions.includes('take_consumable')) {
            this.sendError(client, 'Item consumable Safe Zone lantai ini sudah diambil.');
            return;
          }
          const itemId = this.roomState.expedition.campfireConsumableId ?? 'potion_crimson';
          this.addItemToPlayer(player, itemId, 1);
          markUsed('take_consumable');
          const meta = getExpeditionItemMeta(itemId);
          this.pushLog(
            `${player.championName} mengambil item [${meta?.name ?? itemId}] dari Safe Zone.`,
            'action'
          );
        }
        if (player.campfireActionDone) {
          this.markSeatNodeReady(seatId!);
        }
        this.broadcastState();
      }
    );

    this.onMessage(
      'MERCHANT_BUY',
      (client, payload: { offerId?: string; targetCardId?: string }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (
          (this.roomState.phase !== 'merchant' && !this.isPlayerAtDungeonPoi(seatId, 'merchant')) ||
          !this.roomState.expedition
        ) {
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player) return;
        if (!this.checkActionRateLimit(seatId!)) return;

        const offer = this.roomState.expedition.merchantOffers.find(
          (o) => o.id === payload?.offerId
        );
        if (!offer) return;
        if (!offer.unlimited && offer.soldToSeats?.includes(seatId!)) {
          this.sendError(client, 'Anda sudah membeli penawaran ini.');
          return;
        }

        const price = this.hasRunPassive(player, 'merchant_greed')
          ? Math.round(offer.price * 0.8)
          : offer.price;
        if (player.gold < price) {
          this.sendError(client, `Gold tidak cukup (butuh ${price} Gold).`);
          return;
        }

        if (offer.kind === 'card' && offer.cardId) {
          const tpl = this.roomState.cardCatalog[offer.cardId];
          if (!tpl) return;
          const runId = this.cloneCardIntoRunCatalog(seatId!, tpl);
          player.deckCardIds.push(runId);
          player.gold -= price;
        } else if (offer.kind === 'rune' && offer.runeId) {
          const cid = payload?.targetCardId;
          if (!cid || cid === '__bag__') {
            this.addRuneToPlayerBag(player, offer.runeId);
            player.gold -= price;
          } else {
            const card = player.deckCardIds.includes(cid) ? this.roomState.cardCatalog[cid] : undefined;
            if (!card) {
              this.sendError(client, 'Pilih kartu di dek untuk memasang Rune atau simpan ke Tas.');
              return;
            }
            const sockRes = this.socketRuneOnCard(card, offer.runeId);
            if (!sockRes.ok) {
              this.sendError(client, sockRes.error);
              return;
            }
            player.gold -= price;
          }
        } else if (offer.kind === 'item' && offer.itemId) {
          this.addItemToPlayer(player, offer.itemId, 1);
          player.gold -= price;
        } else if (offer.kind === 'passive' && offer.passiveId) {
          player.gold -= price;
          this.grantPassiveToPlayer(player, offer.passiveId);
        } else if (offer.kind === 'heal') {
          if (player.downed) {
            this.sendError(
              client,
              'Champion sedang tumbang! Gunakan Phoenix Feather untuk bangkit kembali.'
            );
            return;
          }
          const pct = offer.healPct ?? 45;
          player.hp = Math.min(player.maxHp, player.hp + Math.round((player.maxHp * pct) / 100));
          player.gold -= price;
        } else if (offer.kind === 'remove_card') {
          const cid = payload?.targetCardId;
          if (!cid || !player.deckCardIds.includes(cid) || player.deckCardIds.length <= 4) {
            this.sendError(client, 'Pilih kartu yang valid (minimal sisa 4 kartu di dek).');
            return;
          }
          player.deckCardIds = player.deckCardIds.filter((id) => id !== cid);
          player.gold -= price;
        } else {
          return;
        }

        if (!offer.unlimited) {
          if (!offer.soldToSeats) offer.soldToSeats = [];
          offer.soldToSeats.push(seatId!);
        }
        if (this.roomState.expedition.readyToProceedSeats?.[seatId!]) {
          delete this.roomState.expedition.readyToProceedSeats[seatId!];
        }
        this.pushLog(`${player.championName} membeli [${offer.title}] (${price} Gold).`, 'action');
        this.broadcastState();
      }
    );

    this.onMessage(
      'RUNE_FORGE_APPLY',
      (client, payload: { runeId?: ChampionRuneId; targetCardId?: string }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (
          (this.roomState.phase !== 'rune_forge' && !this.isPlayerAtDungeonPoi(seatId, 'rune_forge')) ||
          !this.roomState.expedition
        ) {
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        const exp = this.roomState.expedition;
        if (!player || exp.forgeUsedBySeats?.[seatId!]) return;
        if (!payload?.runeId || !exp.forgeRunes.includes(payload.runeId)) return;
        const rn = CHAMPION_RUNES.find((r) => r.id === payload.runeId);
        const cid = payload?.targetCardId;
        if (cid === '__bag__') {
          this.addRuneToPlayerBag(player, payload.runeId);
          if (!exp.forgeUsedBySeats) exp.forgeUsedBySeats = {};
          exp.forgeUsedBySeats[seatId!] = true;
          this.markSeatNodeReady(seatId!);
          this.pushLog(
            `${player.championName} menyimpan [${rn?.name ?? payload.runeId}] ke Tas dari Altar Rune!`,
            'action'
          );
          this.broadcastState();
          return;
        }
        const card = cid && player.deckCardIds.includes(cid) ? this.roomState.cardCatalog[cid] : undefined;
        if (!card) {
          this.sendError(client, 'Pilih kartu target di deck terlebih dahulu.');
          return;
        }

        const sockRes = this.socketRuneOnCard(card, payload.runeId);
        if (!sockRes.ok) {
          this.sendError(client, sockRes.error);
          return;
        }
        if (!exp.forgeUsedBySeats) exp.forgeUsedBySeats = {};
        exp.forgeUsedBySeats[seatId!] = true;
        this.markSeatNodeReady(seatId!);
        this.pushLog(
          `${player.championName} menempa [${rn?.name ?? payload.runeId}] pada [${card.name}] di Altar Rune!`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'RUNE_FORGE_UNSOCKET',
      (client, payload: { targetCardId?: string; runeIndex?: number }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (
          this.roomState.phase !== 'rune_forge' &&
          !this.isPlayerAtDungeonPoi(seatId, 'rune_forge')
        ) {
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.targetCardId) return;
        const card = player.deckCardIds.includes(payload.targetCardId)
          ? this.roomState.cardCatalog[payload.targetCardId]
          : undefined;
        if (!card || !Array.isArray(card.runes) || card.runes.length === 0) {
          this.sendError(client, 'Kartu tidak memiliki Rune untuk dicabut.');
          return;
        }
        const idx =
          typeof payload.runeIndex === 'number' &&
          payload.runeIndex >= 0 &&
          payload.runeIndex < card.runes.length
            ? payload.runeIndex
            : card.runes.length - 1;
        const [removed] = card.runes.splice(idx, 1);
        if (!removed) return;
        this.addRuneToPlayerBag(player, removed);
        const rn = resolveRuneMeta(removed);
        this.pushLog(
          `ALTAR RUNE · ${player.championName} mencabut [${rn.name}] dari [${card.name}] ke Tas Rune.`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'RUNE_FORGE_FUSE_CARD',
      (client, payload: { targetCardId?: string; runeId?: ChampionRuneId }) => {
        if (this.roomState.phase === 'lobby') return;
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.targetCardId || !payload?.runeId) return;
        const card = player.deckCardIds.includes(payload.targetCardId)
          ? this.roomState.cardCatalog[payload.targetCardId]
          : undefined;
        if (!card || !Array.isArray(card.runes)) return;

        const upgradedId = getUpgradedRuneId(payload.runeId);
        if (!upgradedId) {
          this.sendError(client, 'Rune ini sudah mencapai level maksimal (+2 Awakened).');
          return;
        }

        const firstOnCard = card.runes.indexOf(payload.runeId);
        if (firstOnCard < 0) {
          this.sendError(client, 'Rune tersebut tidak terpasang pada kartu ini.');
          return;
        }

        // Case A: 2 identical runes already socketed on the same card
        const secondOnCard = card.runes.indexOf(payload.runeId, firstOnCard + 1);
        if (secondOnCard >= 0) {
          card.runes.splice(secondOnCard, 1);
          card.runes[firstOnCard] = upgradedId;
          const upgMeta = resolveRuneMeta(upgradedId);
          this.pushLog(
            `ALTAR RUNE · ${player.championName} menggabungkan 2 Rune di [${card.name}] menjadi [${upgMeta.name}]!`,
            'action'
          );
          this.broadcastState();
          return;
        }

        // Case B: 1 on card + 1 identical rune in player's Rune Bag
        if (!player.runeInventory) player.runeInventory = [];
        const bagIdx = player.runeInventory.indexOf(payload.runeId);
        if (bagIdx >= 0) {
          player.runeInventory.splice(bagIdx, 1);
          card.runes[firstOnCard] = upgradedId;
          const upgMeta = resolveRuneMeta(upgradedId);
          this.pushLog(
            `ALTAR RUNE · ${player.championName} menggabungkan Rune di [${card.name}] dengan Tas menjadi [${upgMeta.name}]!`,
            'action'
          );
          this.broadcastState();
          return;
        }

        this.sendError(
          client,
          'Butuh 1 Rune identik lagi (di kartu yang sama atau di Tas Rune) untuk menggabungkan.'
        );
      }
    );

    this.onMessage(
      'USE_INVENTORY_ITEM',
      (client, payload: { itemId?: ChampionItemId }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.itemId) return;
        if (!this.checkActionRateLimit(seatId!)) return;
        const meta = getExpeditionItemMeta(payload.itemId);
        if (!meta) return;

        if (!player.items) player.items = [];
        const entry = player.items.find((it) => it.itemId === payload.itemId);
        if (!entry || entry.quantity <= 0) {
          this.sendError(client, 'Item tidak tersedia di Tas Ekspedisi.');
          return;
        }

        const inBattle = this.roomState.phase === 'battle';
        if (meta.battleOnly && !inBattle) {
          this.sendError(client, 'Item ini hanya dapat digunakan saat pertempuran.');
          return;
        }
        if (player.downed && meta.id !== 'phoenix_feather') {
          this.sendError(
            client,
            'Champion sedang tumbang! Hanya Phoenix Feather yang dapat membangkitkan kembali.'
          );
          return;
        }
        if (inBattle && player.endTurnReady && !(player.downed && meta.id === 'phoenix_feather')) {
          this.sendError(client, 'Tidak dapat memakai item setelah mengakhiri giliran.');
          return;
        }

        entry.quantity -= 1;
        player.items = player.items.filter((it) => it.quantity > 0);
        const itemMult = this.hasRunPassive(player, 'alchemist_satchel') ? 1.35 : 1.0;

        if (meta.id === 'potion_crimson') {
          const healAmt = Math.max(500, Math.round(player.maxHp * 0.35 * itemMult));
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          player.lastActionText = `+${healAmt.toLocaleString('id-ID')} HP`;
          if (inBattle) {
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'hero',
              targetIds: [player.seatId],
              kind: 'heal',
              label: meta.name,
              element: player.element,
              value: healAmt,
            });
          }
        } else if (meta.id === 'elixir_mana') {
          player.energy = Math.min(12, player.energy + 2);
          player.essence = Math.min(10, (player.essence ?? 0) + 2);
          player.lastActionText = '+2 EN · +2 ES';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'buff',
            label: meta.name,
            element: player.element,
          });
        } else if (meta.id === 'scroll_haste') {
          this.drawPlayerCards(player, 3);
          player.lastActionText = '+3 KARTU';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'buff',
            label: meta.name,
            element: player.element,
          });
        } else if (meta.id === 'talisman_aegis') {
          const added = this.addPlayerBlock(player, Math.round(2500 * itemMult));
          addOrExtendStatus(player.statuses, 'shielded', 2);
          player.lastActionText =
            added > 0 ? `+${added.toLocaleString('id-ID')} BLK` : 'CAP BLOCK';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'shield',
            label: meta.name,
            element: player.element,
            value: added,
            statusApplied: 'shielded',
          });
        } else if (meta.id === 'vial_venom') {
          player.poisonStacks = Math.min(30, (player.poisonStacks ?? 0) + 10);
          const livingEnemies = this.roomState.enemies.filter((e) => !e.defeated);
          for (const en of livingEnemies) {
            addOrExtendStatus(en.statuses, 'poisoned', 3);
          }
          player.lastActionText = '+10 POISON';
          if (livingEnemies.length > 0) {
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'enemy',
              targetIds: livingEnemies.map((e) => e.instanceId),
              kind: 'spell',
              label: meta.name,
              element: player.element,
              statusApplied: 'poisoned',
            });
          }
        } else if (meta.id === 'orb_cleanse') {
          const debuffs = new Set<ChampionStatusKind>([
            'burning',
            'poisoned',
            'bleeding',
            'weakened',
            'cursed',
            'vulnerable',
            'frozen',
            'stunned',
            'silenced',
            'marked',
          ]);
          player.statuses = player.statuses.filter((s) => !debuffs.has(s.kind));
          addOrExtendStatus(player.statuses, 'blessed', 2);
          player.lastActionText = 'CLEANSED!';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'buff',
            label: meta.name,
            element: player.element,
            statusApplied: 'blessed',
          });
        } else if (meta.id === 'bomb_inferno') {
          const bombDmg = Math.round(3500 * itemMult);
          const livingEnemies = this.roomState.enemies.filter((e) => !e.defeated);
          let totalBombDealt = 0;
          for (const en of livingEnemies) {
            totalBombDealt += this.applyDamageToEnemy(en, bombDmg, false, 'true');
            if (!en.defeated) {
              addOrExtendStatus(en.statuses, 'burning', 3);
            }
          }
          if (totalBombDealt > 0) {
            this.currentStageStats.totalDamageDealt += totalBombDealt;
            if (totalBombDealt > this.currentStageStats.highestHit) {
              this.currentStageStats.highestHit = totalBombDealt;
            }
            this.recordSeatStat(
              this.currentStageStats.damageBySeats,
              player.seatId,
              totalBombDealt
            );
          }
          player.lastActionText = `BOMB ${totalBombDealt.toLocaleString('id-ID')}`;
          if (livingEnemies.length > 0) {
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'enemy',
              targetIds: livingEnemies.map((e) => e.instanceId),
              kind: 'spell',
              label: meta.name,
              damageType: 'true',
              element: player.element,
              value: totalBombDealt,
              statusApplied: 'burning',
            });
          }
          this.pushLog(
            `${player.championName} melempar [${meta.name}] (total ${totalBombDealt.toLocaleString('id-ID')} True Damage + Burning)!`,
            'action'
          );
          const { encounters } = this.getRosterAndEncounters();
          const encounter =
            encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
          if (encounter) {
            this.checkWaveOrVictory(encounter);
          }
          this.broadcastState();
          return;
        } else if (meta.id === 'draught_fury') {
          addOrExtendStatus(player.statuses, 'enraged', 3);
          player.energy = Math.min(12, player.energy + 1);
          player.lastActionText = 'ENRAGED +1 EN';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'buff',
            label: meta.name,
            element: player.element,
            statusApplied: 'enraged',
          });
        } else if (meta.id === 'scroll_frostnova') {
          const livingEnemies = this.roomState.enemies.filter((e) => !e.defeated);
          for (const en of livingEnemies) {
            addOrExtendStatus(en.statuses, 'frozen', 2);
            addOrExtendStatus(en.statuses, 'vulnerable', 1);
          }
          player.lastActionText = 'FROST NOVA!';
          if (livingEnemies.length > 0) {
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'enemy',
              targetIds: livingEnemies.map((e) => e.instanceId),
              kind: 'spell',
              label: meta.name,
              element: player.element,
              statusApplied: 'frozen',
            });
          }
        } else if (meta.id === 'elixir_regen') {
          const healAmt = Math.max(400, Math.round(player.maxHp * 0.2 * itemMult));
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          addOrExtendStatus(player.statuses, 'regen', 4);
          player.lastActionText = `+${healAmt.toLocaleString('id-ID')} HP + REGEN`;
          if (inBattle) {
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'hero',
              targetIds: [player.seatId],
              kind: 'heal',
              label: meta.name,
              element: player.element,
              value: healAmt,
              statusApplied: 'regen',
            });
          }
        } else if (meta.id === 'smoke_veil') {
          addOrExtendStatus(player.statuses, 'stealth', 1);
          this.drawPlayerCards(player, 1);
          player.lastActionText = 'STEALTH +1 KARTU';
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: [player.seatId],
            kind: 'buff',
            label: meta.name,
            element: player.element,
            statusApplied: 'stealth',
          });
        } else if (meta.id === 'horn_rally') {
          const livingHeroes = this.roomState.playerOrder
            .map((id) => this.roomState.players[id])
            .filter((p): p is ChampionPlayerState => Boolean(p && !p.downed));
          const rallyBlk = Math.round(1200 * itemMult);
          for (const h of livingHeroes) {
            addOrExtendStatus(h.statuses, 'blessed', 2);
            h.energy = Math.min(12, h.energy + 1);
            this.addPlayerBlock(h, rallyBlk);
            h.lastActionText = `RALLY +${rallyBlk.toLocaleString('id-ID')} BLK`;
          }
          this.pushVfx({
            actorSide: 'hero',
            actorId: player.seatId,
            targetSide: 'hero',
            targetIds: livingHeroes.map((h) => h.seatId),
            kind: 'buff',
            label: meta.name,
            element: player.element,
            value: rallyBlk,
            statusApplied: 'blessed',
          });
        } else if (meta.id === 'phoenix_feather') {
          const downedAllies = this.roomState.playerOrder
            .map((id) => this.roomState.players[id])
            .filter((p): p is ChampionPlayerState => Boolean(p && p.downed));
          const revived = player.downed ? player : downedAllies[0];
          if (revived) {
            revived.downed = false;
            revived.endTurnReady = false;
            revived.hp = Math.max(1, Math.round(revived.maxHp * 0.5));
            addOrExtendStatus(revived.statuses, 'blessed', 2);
            addOrExtendStatus(revived.statuses, 'shielded', 2);
            revived.lastActionText = 'REVIVED!';
            this.pushVfx({
              actorSide: 'hero',
              actorId: player.seatId,
              targetSide: 'hero',
              targetIds: [revived.seatId],
              kind: 'heal',
              label: meta.name,
              element: player.element,
              value: revived.hp,
              statusApplied: 'blessed',
            });
          } else {
            const healAmt = Math.max(500, Math.round(player.maxHp * 0.3 * itemMult));
            player.hp = Math.min(player.maxHp, player.hp + healAmt);
            player.energy = Math.min(12, player.energy + 1);
            player.lastActionText = `+${healAmt.toLocaleString('id-ID')} HP +1 EN`;
          }
        }

        this.pushLog(`${player.championName} menggunakan item [${meta.name}]!`, 'action');
        this.broadcastState();
      }
    );

    this.onMessage(
      'SOCKET_INVENTORY_RUNE',
      (
        client,
        payload: { runeIndex?: number; runeId?: ChampionRuneId; targetCardId?: string }
      ) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.runeId || !payload?.targetCardId) return;
        if (this.roomState.phase === 'lobby') return;

        if (!player.runeInventory) player.runeInventory = [];
        let removeIdx = -1;
        if (
          typeof payload.runeIndex === 'number' &&
          player.runeInventory[payload.runeIndex] === payload.runeId
        ) {
          removeIdx = payload.runeIndex;
        } else {
          removeIdx = player.runeInventory.indexOf(payload.runeId);
        }
        if (removeIdx < 0) {
          this.sendError(client, 'Rune tersebut tidak ada di Tas Ekspedisi.');
          return;
        }

        const card = player.deckCardIds.includes(payload.targetCardId)
          ? this.roomState.cardCatalog[payload.targetCardId]
          : undefined;
        if (!card) {
          this.sendError(client, 'Kartu target tidak ditemukan di dek.');
          return;
        }

        const sockRes = this.socketRuneOnCard(card, payload.runeId);
        if (!sockRes.ok) {
          this.sendError(client, sockRes.error);
          return;
        }
        player.runeInventory.splice(removeIdx, 1);
        const rn = resolveRuneMeta(payload.runeId);
        this.pushLog(
          `${player.championName} memasang [${rn.name}] dari Tas ke [${card.name}]!`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage('FUSE_RUNES', (client, payload: { runeId?: ChampionRuneId }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || !payload?.runeId) return;
      if (!player.runeInventory) player.runeInventory = [];

      const upgradedId = getUpgradedRuneId(payload.runeId);
      if (!upgradedId) {
        this.sendError(client, 'Rune ini sudah mencapai level maksimal (+2 Awakened).');
        return;
      }

      const indices: number[] = [];
      for (let i = 0; i < player.runeInventory.length; i++) {
        if (player.runeInventory[i] === payload.runeId) {
          indices.push(i);
          if (indices.length === 2) break;
        }
      }
      if (indices.length < 2) {
        this.sendError(client, 'Butuh 2 Rune identik di Tas untuk melakukan upgrade.');
        return;
      }

      player.runeInventory.splice(indices[1], 1);
      player.runeInventory.splice(indices[0], 1);
      player.runeInventory.push(upgradedId);
      const upgMeta = resolveRuneMeta(upgradedId);
      this.pushLog(
        `${player.championName} menggabungkan 2 Rune menjadi [${upgMeta.name}]!`,
        'action'
      );
      this.broadcastState();
    });

    this.onMessage('COMBINE_RUNES', (client, payload: { runeIndices?: number[] }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || !Array.isArray(payload?.runeIndices)) return;
      if (!player.runeInventory) player.runeInventory = [];

      const uniqueIndices = Array.from(
        new Set(
          payload.runeIndices.filter(
            (idx) =>
              typeof idx === 'number' &&
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < player.runeInventory!.length
          )
        )
      );

      if (uniqueIndices.length < 2 || uniqueIndices.length > 3) {
        this.sendError(client, 'Pilih 2 atau 3 Rune dari Tas untuk digabungkan (Combine).');
        return;
      }

      const selectedIds = uniqueIndices.map((idx) => player.runeInventory![idx]);
      if (selectedIds.some((id) => Boolean(getCraftedRuneMeta(id)))) {
        this.sendError(client, 'Rune Craft-Only tidak dapat digabungkan kembali.');
        return;
      }

      const recipe = findRuneCombineRecipe(selectedIds);
      if (!recipe) {
        this.sendError(
          client,
          'Kombinasi Rune tidak cocok dengan resep Craft-Only manapun. Cek Buku Resep!'
        );
        return;
      }

      const descIndices = [...uniqueIndices].sort((a, b) => b - a);
      for (const idx of descIndices) {
        player.runeInventory.splice(idx, 1);
      }
      player.runeInventory.push(recipe.resultRuneId);
      const craftedMeta = resolveRuneMeta(recipe.resultRuneId);
      this.pushLog(
        `${player.championName} menempa Craft-Only Rune [${craftedMeta.name}] dari ${recipe.ingredients.length} Rune!`,
        'wave'
      );
      this.broadcastState();
    });

    this.onMessage('EVENT_CHOICE', (client, payload: { choiceId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (
        (this.roomState.phase !== 'event' && !this.isPlayerAtDungeonPoi(seatId, 'event')) ||
        !this.roomState.expedition?.activeEvent
      ) {
        return;
      }
      const player = seatId ? this.roomState.players[seatId] : undefined;
      const exp = this.roomState.expedition;
      const activeEvt = exp.activeEvent;
      if (!activeEvt) return;
      const def = EXPEDITION_EVENTS.find((e) => e.id === activeEvt.id);
      const choiceDef = def?.choices.find((c) => c.id === payload?.choiceId);
      if (!player || !choiceDef || activeEvt.resolvedBySeats?.[seatId!]) return;

      if (!activeEvt.resolvedBySeats) activeEvt.resolvedBySeats = {};
      let outcomeText = '';

      if (choiceDef.kind === 'heal_gold') {
        player.gold += 80;
        if (player.downed) {
          outcomeText = '+80 Gold (tumbang: butuh Phoenix Feather untuk pulih).';
        } else {
          const healAmt = Math.round(player.maxHp * 0.28);
          player.hp = Math.min(player.maxHp, player.hp + healAmt);
          outcomeText = `Pulih +${healAmt.toLocaleString('id-ID')} HP & +80 Gold!`;
        }
      } else if (choiceDef.kind === 'free_card') {
        const picked = this.pickRandomFrom(this.getPoolOfCrossChampionCards(new Set()), 1)[0];
        if (picked) {
          const runId = this.cloneCardIntoRunCatalog(seatId!, picked);
          player.deckCardIds.push(runId);
          outcomeText = `Memperoleh kartu baru: [${picked.name}]!`;
        }
      } else if (choiceDef.kind === 'free_rune') {
        const rn = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
        if (rn) {
          this.addRuneToPlayerBag(player, rn.id);
          outcomeText = `Rune [${rn.name}] disimpan ke Tas Ekspedisi!`;
        }
      } else if (choiceDef.kind === 'free_passive') {
        const available = CHAMPION_RUN_PASSIVES.filter((rp) => !player.runPassiveIds.includes(rp.id));
        const picked = this.pickRandomFrom(available.length > 0 ? available : CHAMPION_RUN_PASSIVES, 1)[0];
        if (picked) {
          this.grantPassiveToPlayer(player, picked.id);
          outcomeText = `Memperoleh Passive [${picked.name}]!`;
        }
      } else if (choiceDef.kind === 'gamble_gold') {
        const roll = crypto.randomInt(0, 100);
        if (roll < 65) {
          player.gold += 140;
          outcomeText = 'Jackpot! Meraih +140 Gold!';
        } else {
          const rn = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
          if (rn) {
            this.addRuneToPlayerBag(player, rn.id);
            outcomeText = `Hadiah Rahasia: Rune [${rn.name}] disimpan ke Tas Ekspedisi!`;
          }
        }
      } else if (choiceDef.kind === 'sacrifice_hp_passive_rune') {
        const hpCost = Math.round(player.maxHp * 0.2);
        player.hp = Math.max(1, player.hp - hpCost);
        const available = CHAMPION_RUN_PASSIVES.filter((rp) => !player.runPassiveIds.includes(rp.id));
        const passive = this.pickRandomFrom(
          available.length > 0 ? available : CHAMPION_RUN_PASSIVES,
          1
        )[0];
        if (passive) this.grantPassiveToPlayer(player, passive.id);
        const rn = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
        if (rn) this.addRuneToPlayerBag(player, rn.id);
        outcomeText = `Mengorbankan ${hpCost.toLocaleString('id-ID')} HP -> Passive [${passive?.name ?? '-'}] & Rune [${rn?.name ?? '-'}] ke Tas!`;
      } else if (choiceDef.kind === 'free_items') {
        const pickedItems = this.pickRandomFrom(CHAMPION_EXPEDITION_ITEMS, 2);
        const names: string[] = [];
        for (const it of pickedItems) {
          this.addItemToPlayer(player, it.id, 1);
          names.push(it.name);
        }
        outcomeText = `Menerima 2 Item ke Tas: ${names.join(', ')}!`;
      } else if (choiceDef.kind === 'upgrade_random_card') {
        const upgradable = player.deckCardIds
          .map((cid) => this.roomState.cardCatalog[cid])
          .filter((c): c is ChampionSkillCard => Boolean(c && (c.upgradeLevel ?? 0) < 3));
        if (upgradable.length > 0) {
          const picked = upgradable[crypto.randomInt(0, upgradable.length)];
          picked.upgradeLevel = (picked.upgradeLevel ?? 0) + 1;
          outcomeText = `Kartu [${picked.name}] berhasil ditempa ke +${picked.upgradeLevel}!`;
        } else {
          player.gold += 90;
          outcomeText = 'Seluruh kartu sudah +3! Mendapat kompensasi +90 Gold.';
        }
      } else if (choiceDef.kind === 'boost_max_hp') {
        const bonus = Math.max(500, Math.round(player.maxHp * 0.12));
        player.maxHp += bonus;
        if (!player.downed) {
          player.hp = Math.min(player.maxHp, player.hp + bonus);
        }
        outcomeText = `Raga diperkuat! +${bonus.toLocaleString('id-ID')} Max HP permanen.`;
      } else if (choiceDef.kind === 'full_heal') {
        if (player.downed) {
          this.sendError(
            client,
            'Champion sedang tumbang! Hanya Phoenix Feather yang dapat membangkitkan kembali.'
          );
          return;
        }
        const debuffs = new Set<ChampionStatusKind>([
          'burning',
          'poisoned',
          'bleeding',
          'weakened',
          'cursed',
          'vulnerable',
          'frozen',
          'stunned',
          'silenced',
          'marked',
        ]);
        player.hp = player.maxHp;
        player.statuses = player.statuses.filter((s) => !debuffs.has(s.kind));
        outcomeText = 'HP pulih 100% penuh & seluruh debuff dibersihkan!';
      } else if (choiceDef.kind === 'chest_risk') {
        const roll = crypto.randomInt(0, 100);
        if (roll < 60) {
          player.gold += 180;
          const rn = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
          if (rn) this.addRuneToPlayerBag(player, rn.id);
          outcomeText = `Harta Terbuka! +180 Gold & Rune [${rn?.name ?? '-'}] ke Tas!`;
        } else {
          const hpLoss = Math.round(player.maxHp * 0.15);
          player.hp = Math.max(1, player.hp - hpLoss);
          addOrExtendStatus(player.statuses, 'cursed', 3);
          outcomeText = `Jebakan Kutukan! -${hpLoss.toLocaleString('id-ID')} HP & terkena Cursed (3 giliran).`;
        }
      } else if (choiceDef.kind === 'buy_passive_discount') {
        if (player.gold < 60) {
          this.sendError(client, 'Gold tidak cukup (butuh 60 Gold).');
          return;
        }
        player.gold -= 60;
        const available = CHAMPION_RUN_PASSIVES.filter((rp) => !player.runPassiveIds.includes(rp.id));
        const picked = this.pickRandomFrom(
          available.length > 0 ? available : CHAMPION_RUN_PASSIVES,
          1
        )[0];
        if (picked) {
          this.grantPassiveToPlayer(player, picked.id);
          outcomeText = `Membeli Passive [${picked.name}] seharga 60 Gold!`;
        }
      } else if (choiceDef.kind === 'ambush_elite') {
        const connectedOthersUnresolved = this.roomState.playerOrder
          .map((id) => this.roomState.players[id])
          .some(
            (p) =>
              p &&
              p.connected &&
              p.seatId !== seatId &&
              !activeEvt.resolvedBySeats?.[p.seatId]
          );
        if (connectedOthersUnresolved) {
          exp.pendingAmbushElite = true;
          activeEvt.resolvedBySeats[seatId!] =
            'Menantang Pengawal Elite (menunggu party selesai memilih)...';
          this.markSeatNodeReady(seatId!);
          this.pushLog(
            `${player.championName} memilih menantang Pengawal Elite — menunggu pemain lain selesai memilih.`,
            'action'
          );
          this.broadcastState();
          return;
        }
        const { encounters } = this.getRosterAndEncounters();
        const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        exp.pendingAmbushElite = false;
        exp.readyToProceedSeats = {};
        exp.currentNodeType = 'elite';
        exp.activeEvent = undefined;
        if (enc) {
          this.setupStageBattle(enc, exp.currentStage, 'elite');
        }
        this.broadcastState();
        return;
      }

      activeEvt.resolvedBySeats[seatId!] = outcomeText || 'Selesai.';
      this.markSeatNodeReady(seatId!);
      this.pushLog(`${player.championName} (${activeEvt.title}): ${activeEvt.resolvedBySeats[seatId!]}`, 'action');
      this.broadcastState();
    });

    this.onMessage('RESTART_BATTLE', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      const { encounters } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
      if (!enc) return;
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      this.startExpeditionRun(enc);
      this.broadcastState();
    });

    this.onMessage('RETURN_TO_LOBBY', (client) => {
      this.clearDungeonTimers();
      this.dungeonManager.clear();
      this.roomState.dungeon = undefined;
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      this.clearTurnTimer();
      const { roster } = this.getRosterAndEncounters();
      this.roomState.phase = 'lobby';
      this.roomState.round = 1;
      this.roomState.waveIndex = 0;
      this.roomState.enemies = [];
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      this.roomState.expedition = undefined;
      for (const sId of [...this.roomState.playerOrder]) {
        const p = this.roomState.players[sId];
        if (p && !p.connected) {
          const dcTimer = this.disconnectTimers.get(sId);
          if (dcTimer) {
            dcTimer.clear();
            this.disconnectTimers.delete(sId);
          }
          const pending = this.pendingReconnections.get(sId);
          if (pending) {
            this.pendingReconnections.delete(sId);
            pending.reject();
          }
          this.removePlayerFromLobby(sId);
        }
      }
      this.autoDispose = true;
      for (const id of this.roomState.playerOrder) {
        const p = this.roomState.players[id];
        if (!p) continue;
        const champ = roster.find((c) => c.cardId === p.championCardId);
        if (champ) this.applyChampionToPlayer(p, champ);
        p.downed = false;
        p.endTurnReady = false;
        p.equippedGearIds = [];
        p.gearInventoryIds = [];
        p.appliedGearStats = this.emptyAppliedGearSnapshot();
        p.ready = p.isHost;
        p.hand = [];
        p.drawPile = [];
        p.discardPile = [];
        p.burnedPile = [];
        p.statuses = [];
        p.lastActionText = undefined;
      }
      this.broadcastState();
    });

    this.onMessage(
      'DUNGEON_MOVE',
      (
        client,
        payload: { vx?: number; vy?: number; sneaking?: boolean; targetX?: number; targetY?: number }
      ) => {
        if (this.roomState.phase !== 'dungeon_explore') return;
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (!seatId) return;
        this.dungeonManager.setMoveInput(seatId, {
          vx: Number(payload?.vx ?? 0),
          vy: Number(payload?.vy ?? 0),
          sneaking: typeof payload?.sneaking === 'boolean' ? payload.sneaking : undefined,
          targetX: typeof payload?.targetX === 'number' ? payload.targetX : undefined,
          targetY: typeof payload?.targetY === 'number' ? payload.targetY : undefined,
        });
      }
    );

    this.onMessage('DUNGEON_TOGGLE_SNEAK', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId) return;
      this.dungeonManager.toggleSneak(seatId);
    });

    this.onMessage('DUNGEON_DASH', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId) return;
      this.dungeonManager.triggerDash(seatId);
    });

    this.onMessage('DUNGEON_DISTRACT', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!seatId || !player || player.downed) return;
      const res = this.dungeonManager.triggerDistract(seatId);
      if (res.ok) {
        this.pushLog(
          res.luredEnemyName
            ? `DISTRACT · ${player.championName} melempar batu — ${res.luredEnemyName} teralihkan dan datang memeriksa!`
            : `DISTRACT · ${player.championName} melempar batu ke koridor.`,
          'action'
        );
        this.broadcastState();
      }
    });

    this.onMessage('DUNGEON_CLOSE_POI', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId) return;
      if (!this.roomState.dungeon?.players[seatId]?.activePoiId) return;
      if (this.isDungeonInteractThrottled(seatId, 280)) return;
      this.dungeonManager.closePoiForPlayer(seatId);
      this.broadcastState();
    });

    this.onMessage('DUNGEON_INTERACT', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!seatId || !player || player.downed) return;
      if (this.isDungeonInteractThrottled(seatId, 450)) return;

      const wasPortalReady = Boolean(this.roomState.dungeon?.portalReadySeats?.[seatId]);
      const prevActivePoiId = this.roomState.dungeon?.players[seatId]?.activePoiId;

      const livingConnected = this.roomState.playerOrder.filter((id) => {
        const p = this.roomState.players[id];
        return Boolean(p && p.connected && !p.downed);
      });

      const res = this.dungeonManager.interact(seatId, livingConnected, player.vaultKeys ?? 0);
      if (res.kind === 'none') {
        if (res.message) this.sendError(client, res.message);
        return;
      }

      if (res.kind === 'secret_vault_open' && res.chestGold) {
        player.vaultKeys = Math.max(0, (player.vaultKeys ?? 0) - 1);
        player.gold += res.chestGold;
        const vaultGearId = this.pickEquipmentIdsForStage(
          Math.min(this.roomState.expedition?.totalStages ?? 22, (this.roomState.expedition?.currentStage ?? 1) + 4),
          this.roomState.expedition?.totalStages ?? 22,
          1,
          ['attack', 'magic', 'defense']
        )[0];
        if (vaultGearId) {
          if (!player.gearInventoryIds) player.gearInventoryIds = [];
          player.gearInventoryIds.push(vaultGearId);
        }
        const gMeta = vaultGearId ? getEquipmentItem(vaultGearId) : undefined;
        this.pushLog(
          `BRANKAS RAHASIA · ${player.championName} membuka Brankas Terkunci (+${res.chestGold} Gold${gMeta ? ` & Gear [${gMeta.name}]` : ''})!`,
          'wave'
        );
        this.broadcastState();
        return;
      }

      if (res.kind === 'chest_looted' && res.chestGold) {
        player.gold += res.chestGold;
        const rn = this.pickRandomFrom(CHAMPION_RUNES, 1)[0];
        if (rn) {
          this.addRuneToPlayerBag(player, rn.id);
        }
        const foundKey = crypto.randomInt(0, 100) < 45;
        if (foundKey) player.vaultKeys = (player.vaultKeys ?? 0) + 1;
        const dropPool: ChampionItemId[] = [
          'potion_crimson',
          'elixir_mana',
          'smoke_veil',
          'talisman_aegis',
          'scroll_haste',
        ];
        const droppedItemId = dropPool[crypto.randomInt(0, dropPool.length)];
        const itemMeta = getExpeditionItemMeta(droppedItemId);
        if (!player.items) player.items = [];
        const existingIt = player.items.find((i) => i.itemId === droppedItemId);
        if (existingIt) existingIt.quantity += 1;
        else player.items.push({ itemId: droppedItemId, quantity: 1 });
        this.pushLog(
          `LOOT PETI · ${player.championName} mendapat +${res.chestGold} Gold, Item [${itemMeta?.name ?? droppedItemId}]${rn ? `, Rune [${rn.name}]` : ''}${foundKey ? ', & +1 Kunci Vault!' : '!'}`,
          'action'
        );
        this.broadcastState();
        return;
      }

      if (res.kind === 'fountain_healed') {
        const healAmt = Math.max(300, Math.round(player.maxHp * 0.22));
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
        player.statuses = player.statuses.filter(
          (s) => s.kind !== 'poisoned' && s.kind !== 'burning' && s.kind !== 'bleeding' && s.kind !== 'cursed'
        );
        this.pushLog(
          `MATA AIR SUCI · ${player.championName} pulih +${healAmt.toLocaleString('id-ID')} HP & status negatif dibersihkan!`,
          'action'
        );
        this.broadcastState();
        return;
      }

      if (res.kind === 'cursed_shrine_blessed') {
        const hpCost = Math.round(player.maxHp * 0.18);
        player.hp = Math.max(1, player.hp - hpCost);
        const roll = crypto.randomInt(0, 3);
        let blessText = '';
        if (roll === 0) {
          player.attackBonusPct = (player.attackBonusPct || 0) + 22;
          blessText = '+22% Attack/Magic permanen';
        } else if (roll === 1) {
          player.critChancePct = (player.critChancePct || 0) + 25;
          blessText = '+25% Crit Chance permanen';
        } else {
          player.maxEnergy = Math.min(10, player.maxEnergy + 1);
          player.energy = Math.min(player.maxEnergy, player.energy + 1);
          blessText = '+1 Max Mana permanen';
        }
        this.pushLog(
          `KUIL TERKUTUK · ${player.championName} mengorbankan -${hpCost.toLocaleString('id-ID')} HP demi berkah ${blessText}!`,
          'wave'
        );
        this.broadcastState();
        return;
      }

      if (res.kind === 'anvil_reforged') {
        const cost = 90;
        if (player.gold < cost) {
          this.sendError(client, `Butuh ${cost} Gold untuk menempa di Paron Pengembara.`);
          return;
        }
        player.gold -= cost;
        const bag = player.gearInventoryIds ?? [];
        const tierOrder: ChampionEquipmentTier[] = ['common', 'rare', 'epic', 'legendary'];
        const upgradeableIdx = bag.findIndex((gid) => {
          const item = getEquipmentItem(gid);
          return item && item.tier !== 'legendary';
        });
        if (upgradeableIdx >= 0) {
          const oldItem = getEquipmentItem(bag[upgradeableIdx])!;
          const nextTier = tierOrder[Math.min(3, tierOrder.indexOf(oldItem.tier) + 1)];
          const candidates = CHAMPION_EQUIPMENT_CATALOG.filter(
            (it) => it.tier === nextTier && it.category === oldItem.category
          );
          const upgraded =
            candidates[crypto.randomInt(0, candidates.length)] ??
            CHAMPION_EQUIPMENT_CATALOG.find((it) => it.tier === nextTier);
          if (upgraded) {
            bag[upgradeableIdx] = upgraded.id;
            player.gearInventoryIds = bag;
            this.pushLog(
              `PARON PENGEMBARA · ${player.championName} menempa [${oldItem.name}] → [${upgraded.name}] (${nextTier.toUpperCase()}) seharga ${cost}G!`,
              'wave'
            );
          }
        } else {
          const rares = CHAMPION_EQUIPMENT_CATALOG.filter((it) => it.tier === 'rare');
          const forged = rares[crypto.randomInt(0, rares.length)];
          if (forged) {
            if (!player.gearInventoryIds) player.gearInventoryIds = [];
            player.gearInventoryIds.push(forged.id);
            this.pushLog(
              `PARON PENGEMBARA · ${player.championName} menempa Equipment baru [${forged.name}] (RARE) ke Tas seharga ${cost}G!`,
              'wave'
            );
          }
        }
        this.broadcastState();
        return;
      }

      if (res.kind === 'poi_opened') {
        const curPoiId = this.roomState.dungeon?.players[seatId]?.activePoiId;
        if (prevActivePoiId && curPoiId === prevActivePoiId) return;
        this.broadcastState();
        return;
      }

      if ((res.kind === 'ambush' || res.kind === 'boss_pull') && res.pack) {
        const pull = this.roomState.dungeon?.encounterPull;
        if (pull) {
          this.handleDungeonEncounterPull(pull, res.pack);
        }
        return;
      }

      if (res.kind === 'portal_ready') {
        if (wasPortalReady) return;
        this.pushLog(
          `${player.championName} siap masuk Portal Lantai Berikutnya (menunggu anggota party lain).`,
          'system'
        );
        this.broadcastState();
        return;
      }

      if (res.kind === 'portal_advance') {
        const exp = this.roomState.expedition;
        if (!exp) return;
        const nextStage = exp.currentStage + 1;
        if (nextStage > exp.totalStages) {
          this.clearDungeonTimers();
          this.roomState.phase = 'victory';
          this.broadcastState();
          return;
        }
        const { encounters } = this.getRosterAndEncounters();
        const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        const nextTimeline = exp.timeline.find((t) => t.stage === nextStage);
        if (enc) {
          this.enterDungeonFloor(enc, nextStage, nextTimeline?.nodeType ?? 'battle');
          this.broadcastState();
        }
      }
    });

    this.onMessage('DUNGEON_ENTER_PORTAL', (client) => {
      if (this.roomState.phase !== 'dungeon_explore') return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!seatId || !player || player.downed) return;
      const livingConnected = this.roomState.playerOrder.filter((id) => {
        const p = this.roomState.players[id];
        return Boolean(p && p.connected && !p.downed);
      });
      const res = this.dungeonManager.markPortalReady(seatId, livingConnected);
      if (res.kind === 'portal_advance') {
        const exp = this.roomState.expedition;
        if (!exp) return;
        const nextStage = exp.currentStage + 1;
        if (nextStage > exp.totalStages) {
          this.clearDungeonTimers();
          this.roomState.phase = 'victory';
          this.broadcastState();
          return;
        }
        const { encounters } = this.getRosterAndEncounters();
        const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
        const nextTimeline = exp.timeline.find((t) => t.stage === nextStage);
        if (enc) {
          this.enterDungeonFloor(enc, nextStage, nextTimeline?.nodeType ?? 'battle');
        }
      }
      this.broadcastState();
    });

    this.onMessage('PING', (client, payload?: { c?: number; lastPingMs?: number }) => {
      client.send('champions:pong', { t: Date.now(), c: payload?.c });
      if (typeof payload?.lastPingMs === 'number' && Number.isFinite(payload.lastPingMs)) {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (player) {
          const cleanPing = Math.max(1, Math.min(9999, Math.round(payload.lastPingMs)));
          const prevPing = player.pingMs;
          player.pingMs = cleanPing;
          // In lobby (low activity), broadcast ping updates gently so teammates see latency
          if (
            this.roomState.phase === 'lobby' &&
            (prevPing === undefined || Math.abs(cleanPing - prevPing) >= 20)
          ) {
            this.broadcastState();
          }
        }
      }
    });

    this.onMessage('SET_ASCENSION', (client, payload: { level?: number }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId || this.roomState.phase !== 'lobby') {
        return;
      }
      const lvl = Math.max(0, Math.min(10, Math.round(Number(payload?.level) || 0)));
      this.roomState.ascensionLevel = lvl;
      this.pushLog(`Host mengatur tingkat Ascension ke Lv.${lvl}.`, 'system');
      this.broadcastState();
    });

    this.onMessage('SET_TURN_TIMER', (client, payload: { seconds?: number }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId || this.roomState.phase !== 'lobby') {
        return;
      }
      const raw = Number(payload?.seconds) || 0;
      const allowed = raw >= 90 ? 90 : raw >= 60 ? 60 : 0;
      this.roomState.turnTimerSeconds = allowed;
      this.pushLog(
        allowed > 0
          ? `Timer Anti-AFK diaktifkan (${allowed} detik).`
          : 'Timer Anti-AFK dinonaktifkan.',
        'system'
      );
      this.broadcastState();
    });

    this.onMessage(
      'SHARE_GOLD',
      (client, payload: { targetSeatId?: string; amount?: number }) => {
        if (this.roomState.phase !== 'campfire' && this.roomState.phase !== 'merchant') {
          this.sendError(client, 'Berbagi Gold hanya dapat dilakukan di Safe Zone / Pasar.');
          return;
        }
        const seatId = this.sessionToSeat.get(client.sessionId);
        const sender = seatId ? this.roomState.players[seatId] : undefined;
        const target = payload?.targetSeatId
          ? this.roomState.players[payload.targetSeatId]
          : undefined;
        if (!sender || !target || sender.seatId === target.seatId) return;
        const amt = Math.max(10, Math.min(200, Math.round(Number(payload?.amount) || 50)));
        if (sender.gold < amt) {
          this.sendError(client, `Gold tidak cukup untuk berbagi ${amt} Gold.`);
          return;
        }
        sender.gold -= amt;
        target.gold += amt;
        this.pushLog(
          `${sender.championName} mengirim ${amt} Gold kepada ${target.championName}!`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'SHARE_ITEM',
      (client, payload: { targetSeatId?: string; itemId?: ChampionItemId }) => {
        if (this.roomState.phase !== 'campfire' && this.roomState.phase !== 'merchant') {
          this.sendError(client, 'Berbagi Item hanya dapat dilakukan di Safe Zone / Pasar.');
          return;
        }
        const seatId = this.sessionToSeat.get(client.sessionId);
        const sender = seatId ? this.roomState.players[seatId] : undefined;
        const target = payload?.targetSeatId
          ? this.roomState.players[payload.targetSeatId]
          : undefined;
        if (!sender || !target || sender.seatId === target.seatId || !payload?.itemId) return;
        if (!sender.items) sender.items = [];
        const entry = sender.items.find((it) => it.itemId === payload.itemId);
        if (!entry || entry.quantity <= 0) {
          this.sendError(client, 'Item tidak tersedia di Tas Anda.');
          return;
        }
        entry.quantity -= 1;
        sender.items = sender.items.filter((it) => it.quantity > 0);
        this.addItemToPlayer(target, payload.itemId, 1);
        const im = getExpeditionItemMeta(payload.itemId);
        this.pushLog(
          `${sender.championName} menyerahkan [${im?.name ?? payload.itemId}] kepada ${target.championName}!`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'BUY_EQUIPMENT',
      (client, payload: { equipmentId?: string; autoEquip?: boolean }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        if (
          (this.roomState.phase !== 'merchant' && !this.isPlayerAtDungeonPoi(seatId, 'merchant')) ||
          !this.roomState.expedition
        ) {
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.equipmentId) return;
        if (!this.checkActionRateLimit(seatId!)) return;

        const item = getEquipmentItem(payload.equipmentId);
        if (!item) {
          this.sendError(client, 'Equipment item not found.');
          return;
        }
        if (!player.equippedGearIds) player.equippedGearIds = [];
        if (!player.gearInventoryIds) player.gearInventoryIds = [];

        const hasDiscount = this.hasRunPassive(player, 'merchant_greed');
        const isCraftOnly =
          item.tier === 'legendary' && (item.recipeIds?.length ?? 0) > 0;

        if (isCraftOnly && item.recipeIds) {
          const allOwned = [...player.gearInventoryIds, ...player.equippedGearIds];
          const missingNames: string[] = [];
          const tempPool = [...allOwned];
          for (const reqId of item.recipeIds) {
            const idx = tempPool.indexOf(reqId);
            if (idx >= 0) {
              tempPool.splice(idx, 1);
            } else {
              missingNames.push(getEquipmentItem(reqId)?.name ?? reqId);
            }
          }
          if (missingNames.length > 0) {
            this.sendError(
              client,
              `Legendary [${item.name}] must be crafted from: ${missingNames.join(' + ')}.`
            );
            return;
          }

          const rawCombine = item.combineCost ?? 50;
          const combinePrice = hasDiscount ? Math.round(rawCombine * 0.8) : rawCombine;
          if (player.gold < combinePrice) {
            this.sendError(client, `Not enough Gold to craft (need ${combinePrice}G).`);
            return;
          }

          // Consume component items (bag first, then equipped slots)
          let consumedEquipped = false;
          for (const reqId of item.recipeIds) {
            const bagIdx = player.gearInventoryIds.indexOf(reqId);
            if (bagIdx >= 0) {
              player.gearInventoryIds.splice(bagIdx, 1);
            } else {
              const eqIdx = player.equippedGearIds.indexOf(reqId);
              if (eqIdx >= 0) {
                player.equippedGearIds.splice(eqIdx, 1);
                consumedEquipped = true;
              }
            }
          }

          player.gold -= combinePrice;
          const shouldEquip =
            payload.autoEquip !== false &&
            player.equippedGearIds.length < MAX_EQUIPPED_GEAR_SLOTS;
          if (shouldEquip) {
            player.equippedGearIds.push(item.id);
            this.syncPlayerGearStats(player);
            this.pushLog(
              `${player.championName} crafted & equipped Legendary [${item.name}] (${combinePrice}G)!`,
              'action'
            );
          } else {
            player.gearInventoryIds.push(item.id);
            if (consumedEquipped) {
              this.syncPlayerGearStats(player);
            }
            this.pushLog(
              `${player.championName} crafted Legendary [${item.name}] to Gear Bag (${combinePrice}G)!`,
              'action'
            );
          }
          if (this.roomState.expedition.readyToProceedSeats?.[seatId!]) {
            delete this.roomState.expedition.readyToProceedSeats[seatId!];
          }
          this.broadcastState();
          return;
        }

        const price = hasDiscount ? Math.round(item.price * 0.8) : item.price;
        if (player.gold < price) {
          this.sendError(client, `Not enough Gold (need ${price}G).`);
          return;
        }

        player.gold -= price;

        const shouldEquip =
          payload.autoEquip !== false &&
          player.equippedGearIds.length < MAX_EQUIPPED_GEAR_SLOTS;
        if (shouldEquip) {
          player.equippedGearIds.push(item.id);
          this.syncPlayerGearStats(player);
          this.pushLog(
            `${player.championName} bought & equipped [${item.name}] (${price}G)!`,
            'action'
          );
        } else {
          player.gearInventoryIds.push(item.id);
          this.pushLog(
            `${player.championName} bought [${item.name}] to Gear Bag (${price}G)!`,
            'action'
          );
        }
        if (this.roomState.expedition.readyToProceedSeats?.[seatId!]) {
          delete this.roomState.expedition.readyToProceedSeats[seatId!];
        }
        this.broadcastState();
      }
    );

    this.onMessage(
      'EQUIP_GEAR',
      (client, payload: { equipmentId?: string; bagIndex?: number }) => {
        if (this.roomState.phase === 'battle') {
          this.sendError(client, 'Cannot change equipment during battle.');
          return;
        }
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player) return;
        if (!player.equippedGearIds) player.equippedGearIds = [];
        if (!player.gearInventoryIds) player.gearInventoryIds = [];
        if (player.equippedGearIds.length >= MAX_EQUIPPED_GEAR_SLOTS) {
          this.sendError(client, `All ${MAX_EQUIPPED_GEAR_SLOTS} equipment slots are full.`);
          return;
        }

        let idx = -1;
        if (
          typeof payload?.bagIndex === 'number' &&
          payload.bagIndex >= 0 &&
          payload.bagIndex < player.gearInventoryIds.length &&
          (!payload.equipmentId || player.gearInventoryIds[payload.bagIndex] === payload.equipmentId)
        ) {
          idx = payload.bagIndex;
        } else if (payload?.equipmentId) {
          idx = player.gearInventoryIds.indexOf(payload.equipmentId);
        }
        if (idx < 0) return;

        const [id] = player.gearInventoryIds.splice(idx, 1);
        player.equippedGearIds.push(id);
        this.syncPlayerGearStats(player);
        const meta = getEquipmentItem(id);
        this.pushLog(`${player.championName} equipped [${meta?.name ?? id}].`, 'action');
        this.broadcastState();
      }
    );

    this.onMessage('UNEQUIP_GEAR', (client, payload: { slotIndex?: number }) => {
      if (this.roomState.phase === 'battle') {
        this.sendError(client, 'Cannot change equipment during battle.');
        return;
      }
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      if (!player || !player.equippedGearIds) return;
      const idx = typeof payload?.slotIndex === 'number' ? payload.slotIndex : -1;
      if (idx < 0 || idx >= player.equippedGearIds.length) return;
      if (!player.gearInventoryIds) player.gearInventoryIds = [];

      const [id] = player.equippedGearIds.splice(idx, 1);
      player.gearInventoryIds.push(id);
      this.syncPlayerGearStats(player);
      const meta = getEquipmentItem(id);
      this.pushLog(`${player.championName} unequipped [${meta?.name ?? id}].`, 'action');
      this.broadcastState();
    });

    this.onMessage(
      'SELL_GEAR',
      (client, payload: { source?: 'equipped' | 'bag'; index?: number }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const atMerchant =
          this.roomState.phase === 'merchant' ||
          this.isPlayerAtDungeonPoi(seatId, 'merchant');
        if (!atMerchant) {
          this.sendError(client, 'Penjualan item hanya bisa dilakukan di Merchant.');
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player) return;
        const idx = typeof payload?.index === 'number' ? payload.index : -1;
        const list =
          payload?.source === 'equipped' ? player.equippedGearIds : player.gearInventoryIds;
        if (!list || idx < 0 || idx >= list.length) return;

        const [id] = list.splice(idx, 1);
        const meta = getEquipmentItem(id);
        const refund = meta ? getEquipmentSellPrice(meta) : 30;
        player.gold += refund;
        if (payload?.source === 'equipped') {
          this.syncPlayerGearStats(player);
        }
        this.pushLog(
          `${player.championName} menjual [${meta?.name ?? id}] (+${refund} Gold).`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'SELL_ITEM',
      (client, payload: { itemId?: ChampionItemId }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const atMerchant =
          this.roomState.phase === 'merchant' ||
          this.isPlayerAtDungeonPoi(seatId, 'merchant');
        if (!atMerchant) {
          this.sendError(client, 'Penjualan item hanya bisa dilakukan di Merchant.');
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.itemId) return;
        if (!player.items) player.items = [];
        const entry = player.items.find((it) => it.itemId === payload.itemId);
        if (!entry || entry.quantity <= 0) return;

        const meta = getExpeditionItemMeta(payload.itemId);
        const basePrice =
          payload.itemId === 'phoenix_feather'
            ? 1500
            : Math.round(((meta?.price ?? 60) * 2.6) / 10) * 10;
        const refund = Math.max(25, Math.round(basePrice * 0.6));
        entry.quantity -= 1;
        player.items = player.items.filter((it) => it.quantity > 0);
        player.gold += refund;
        this.pushLog(
          `${player.championName} menjual Item [${meta?.name ?? payload.itemId}] (+${refund} Gold).`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'SELL_RUNE',
      (client, payload: { runeIndex?: number; runeId?: ChampionRuneId }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const atMerchant =
          this.roomState.phase === 'merchant' ||
          this.isPlayerAtDungeonPoi(seatId, 'merchant');
        if (!atMerchant) {
          this.sendError(client, 'Penjualan Rune hanya bisa dilakukan di Merchant.');
          return;
        }
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.runeId) return;
        if (!player.runeInventory) player.runeInventory = [];
        let removeIdx = -1;
        if (
          typeof payload.runeIndex === 'number' &&
          player.runeInventory[payload.runeIndex] === payload.runeId
        ) {
          removeIdx = payload.runeIndex;
        } else {
          removeIdx = player.runeInventory.indexOf(payload.runeId);
        }
        if (removeIdx < 0) return;

        const [removedId] = player.runeInventory.splice(removeIdx, 1);
        const rn = resolveRuneMeta(removedId);
        const tierMult = getRuneTier(removedId) === 2 ? 2.4 : getRuneTier(removedId) === 1 ? 1.6 : 1;
        const refund = Math.max(45, Math.round((rn.price * 2.6 * tierMult * 0.6) / 5) * 5);
        player.gold += refund;
        this.pushLog(
          `${player.championName} menjual Rune [${rn.name}] (+${refund} Gold).`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage(
      'SHARE_GEAR',
      (client, payload: { targetSeatId?: string; bagIndex?: number }) => {
        if (this.roomState.phase === 'battle' || this.roomState.phase === 'lobby') {
          this.sendError(client, 'Berbagi equipment hanya bisa dilakukan di luar pertempuran.');
          return;
        }
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        const target =
          payload?.targetSeatId && payload.targetSeatId !== seatId
            ? this.roomState.players[payload.targetSeatId]
            : undefined;
        if (!player || !target || !player.gearInventoryIds) return;
        const idx = typeof payload?.bagIndex === 'number' ? payload.bagIndex : -1;
        if (idx < 0 || idx >= player.gearInventoryIds.length) return;

        const [gearId] = player.gearInventoryIds.splice(idx, 1);
        if (!target.gearInventoryIds) target.gearInventoryIds = [];
        target.gearInventoryIds.push(gearId);
        const meta = getEquipmentItem(gearId);
        this.pushLog(
          `SHARE GEAR · ${player.championName} memberikan [${meta?.name ?? gearId}] kepada ${target.championName}!`,
          'action'
        );
        this.broadcastState();
      }
    );

    this.onMessage('CLAIM_REWARD_GEAR', (client, payload: { equipmentId?: string }) => {
      if (this.roomState.phase !== 'reward' || !this.roomState.expedition?.reward) return;
      const seatId = this.sessionToSeat.get(client.sessionId);
      const player = seatId ? this.roomState.players[seatId] : undefined;
      const reward = this.roomState.expedition.reward;
      if (!player || !payload?.equipmentId) return;
      if (!reward.claimedGearBySeats) reward.claimedGearBySeats = {};
      if (reward.claimedGearBySeats[seatId!]) return;
      if (!reward.gearChoices?.includes(payload.equipmentId)) return;

      const meta = getEquipmentItem(payload.equipmentId);
      if (!meta) return;
      if (!player.equippedGearIds) player.equippedGearIds = [];
      if (!player.gearInventoryIds) player.gearInventoryIds = [];
      reward.claimedGearBySeats[seatId!] = meta.id;

      if (player.equippedGearIds.length < MAX_EQUIPPED_GEAR_SLOTS) {
        player.equippedGearIds.push(meta.id);
        this.syncPlayerGearStats(player);
        this.pushLog(
          `${player.championName} claimed & equipped [${meta.name}]!`,
          'action'
        );
      } else {
        player.gearInventoryIds.push(meta.id);
        this.pushLog(
          `${player.championName} claimed [${meta.name}] into Gear Bag!`,
          'action'
        );
      }
      this.broadcastState();
    });

    this.onMessage(
      'SEND_EMOTE',
      (client, payload: { emoteId?: string; text?: string }) => {
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || !payload?.text) return;
        const now = Date.now();
        const prev = this.lastEmoteAt.get(seatId!) ?? 0;
        if (now - prev < 1200) return;
        this.lastEmoteAt.set(seatId!, now);

        const cleanText = String(payload.text).trim().slice(0, 60);
        if (!cleanText) return;
        const broadcast: ChampionEmoteBroadcast = {
          id: `cemo_${now}_${seatId}`,
          seatId: seatId!,
          senderName: player.playerName,
          championName: player.championName,
          emoteId: String(payload.emoteId ?? 'msg').slice(0, 24),
          text: cleanText,
          timestamp: now,
        };
        for (const c of this.clients) {
          c.send('champions:emote', broadcast);
        }
      }
    );

    this.onMessage('FORFEIT_LEAVE', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId) {
        void client.leave(4000);
        return;
      }
      const player = this.roomState.players[seatId];
      const existingTimer = this.disconnectTimers.get(seatId);
      if (existingTimer) {
        existingTimer.clear();
        this.disconnectTimers.delete(seatId);
      }
      const pending = this.pendingReconnections.get(seatId);
      if (pending) {
        this.pendingReconnections.delete(seatId);
        pending.reject();
      }
      this.replacedSessions.add(client.sessionId);
      this.sessionToSeat.delete(client.sessionId);
      this.seatToSession.delete(seatId);
      this.seatPlayerKeys.delete(seatId);

      if (this.roomState.phase === 'lobby') {
        this.removePlayerFromLobby(seatId);
        if (player) {
          this.pushLog(`${player.playerName} keluar dari lobi.`, 'system');
        }
      } else if (
        player &&
        this.roomState.phase !== 'victory' &&
        this.roomState.phase !== 'defeat'
      ) {
        player.connected = false;
        player.downed = true;
        player.endTurnReady = true;
        this.transferHostIfNeeded(seatId);
        this.pushLog(`${player.playerName} keluar permanen dari ekspedisi.`, 'system');
        this.logRoom('player_forfeit', { seatId, player: player.playerName });
        this.checkAdvanceAfterDisconnect();
      } else if (player) {
        player.connected = false;
      }
      this.broadcastState();
      void client.leave(4000);
      this.maybeAllowAutoDispose();
    });

    this.onMessage('KICK_PLAYER', (client, payload: { targetSeatId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      const targetSeatId = payload?.targetSeatId;
      if (!targetSeatId || targetSeatId === seatId) return;
      const target = this.roomState.players[targetSeatId];
      if (!target) return;

      const targetKey = this.seatPlayerKeys.get(targetSeatId);
      if (targetKey) {
        this.kickedPlayerKeys.add(targetKey);
        this.seatPlayerKeys.delete(targetSeatId);
      }

      const existingTimer = this.disconnectTimers.get(targetSeatId);
      if (existingTimer) {
        existingTimer.clear();
        this.disconnectTimers.delete(targetSeatId);
      }

      const targetSessionId = this.seatToSession.get(targetSeatId);
      const pending = this.pendingReconnections.get(targetSeatId);
      if (pending) {
        this.pendingReconnections.delete(targetSeatId);
        if (targetSessionId) this.replacedSessions.add(targetSessionId);
        pending.reject();
      }

      if (targetSessionId) {
        this.replacedSessions.add(targetSessionId);
        this.sessionToSeat.delete(targetSessionId);
        this.seatToSession.delete(targetSeatId);
        const targetClient = this.clients.find((c) => c.sessionId === targetSessionId);
        if (targetClient) {
          targetClient.send('champions:kicked', {
            reason: 'Anda dikeluarkan dari room oleh Host.',
          });
          targetClient.leave(4001);
        }
      }

      if (this.roomState.phase === 'lobby') {
        this.removePlayerFromLobby(targetSeatId);
      } else {
        target.connected = false;
        target.downed = true;
        target.endTurnReady = true;
        this.checkAdvanceAfterDisconnect();
      }
      this.pushLog(`${target.playerName} dikeluarkan dari room oleh Host.`, 'system');
      this.logRoom('player_kicked', {
        by: seatId,
        targetSeatId,
        target: target.playerName,
      });
      this.broadcastState();
      this.maybeAllowAutoDispose();
    });
  }
}
