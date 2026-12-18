import crypto from 'node:crypto';
import colyseusPkg, { type Client } from 'colyseus';
import {
  CHAMPION_ROLE_META,
  buildChampionsRoster,
  buildEncountersFromFactions,
  clampVaultPower,
  evaluateFormula,
  type ChampionCombatLogEntry,
  type ChampionCombatVfxEvent,
  type ChampionDamageType,
  type ChampionEncounter,
  type ChampionEnemyInstance,
  type ChampionEnemyIntent,
  type ChampionPlayerState,
  type ChampionRoomState,
  type ChampionRow,
  type ChampionSkillCard,
  type ChampionStatusInstance,
  type ChampionStatusKind,
  type ChampionVfxKind,
  type RandomIntFn,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { factionStore } from '../data/FactionStore.js';
import { championsConfigStore } from './ChampionsConfigStore.js';

const { Room, ServerError } = colyseusPkg;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_CHANNEL = '$champions_room_codes';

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
  private seatCounter = 0;
  private logCounter = 0;
  private vfxSeq = 0;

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

  private async syncMetadata(): Promise<void> {
    const host = this.roomState.players[this.roomState.hostSeatId];
    await this.setMetadata({
      roomCode: this.roomState.roomCode,
      hostName: host?.playerName ?? 'Pemain',
      encounterName: this.roomState.encounterName,
      phase: this.roomState.phase,
      playerCount: this.roomState.playerOrder.length,
      maxClients: this.maxClients,
    });
  }

  private broadcastState(): void {
    this.roomState.updatedAt = Date.now();
    for (const client of this.clients) {
      const seatId = this.sessionToSeat.get(client.sessionId) ?? '';
      client.send('champions:state', {
        ...this.roomState,
        viewerSeatId: seatId,
      });
    }
    void this.syncMetadata();
  }

  private sendError(client: Client, error: string): void {
    client.send('champions:error', { error });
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
    player.element = champ.element;
    player.artUrl = champ.artUrl;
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
  }

  private buildEnemyInstancesForWave(
    encounter: ChampionEncounter,
    waveIdx: number
  ): ChampionEnemyInstance[] {
    const wave = encounter.waves[waveIdx];
    if (!wave) return [];
    const partyCount = Math.max(1, this.roomState.playerOrder.length);
    const hpScale = 1 + (partyCount - 1) * 0.45;

    return wave.enemies.map((tpl, idx) => {
      const scaledHp = Math.max(500, Math.round(tpl.maxHp * hpScale));
      const pattern =
        tpl.intentPattern && tpl.intentPattern.length > 0
          ? tpl.intentPattern
          : [{ kind: 'attack' as const, label: 'Serangan', value: 1200, formula: '900 + 1d8 * 60' }];
      return {
        instanceId: `en_${waveIdx + 1}_${idx}_${tpl.id}`,
        templateId: tpl.id,
        name: tpl.name,
        title: tpl.title,
        rarity: tpl.rarity,
        row: tpl.row,
        hp: scaledHp,
        maxHp: scaledHp,
        armor: tpl.armor,
        magicResist: tpl.magicResist ?? Math.round(tpl.armor * 0.7),
        block: 0,
        artUrl: tpl.artUrl,
        isBoss: tpl.isBoss,
        defeated: false,
        intentIndex: 0,
        intent: pattern[0],
        intentPattern: pattern,
        statuses: [],
      };
    });
  }

  private drawPlayerCards(player: ChampionPlayerState, count: number): void {
    for (let i = 0; i < count; i++) {
      if (player.hand.length >= 10) break;
      if (player.drawPile.length === 0) {
        if (player.discardPile.length === 0) break;
        player.drawPile = shuffleIds(player.discardPile);
        player.discardPile = [];
      }
      const next = player.drawPile.pop();
      if (next) player.hand.push(next);
    }
  }

  private setupEncounterWave(encounter: ChampionEncounter, waveIdx: number): void {
    const wave = encounter.waves[waveIdx];
    this.roomState.waveIndex = waveIdx;
    this.roomState.totalWaves = encounter.waves.length;
    this.roomState.enemies = this.buildEnemyInstancesForWave(encounter, waveIdx);

    const { roster, defaultBattleBgUrl } = this.getRosterAndEncounters();
    this.roomState.battleBgUrl = encounter.battleBgUrl || defaultBattleBgUrl || '';

    for (const seatId of this.roomState.playerOrder) {
      const player = this.roomState.players[seatId];
      if (!player) continue;
      const champ = roster.find((c) => c.cardId === player.championCardId);
      if (champ) {
        this.registerChampionCards(champ);
        player.deckCardIds = expandDeckFromSkillCards(champ.skillCards);
      }

      if (waveIdx === 0) {
        player.hp = player.maxHp;
        player.block = 0;
        player.downed = false;
        player.statuses = [];
        player.lastActionText = undefined;
      } else if (!player.downed) {
        const healAmt = Math.max(250, Math.round(player.maxHp * 0.25));
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
        player.block = 0;
        player.lastActionText = `+${healAmt.toLocaleString('id-ID')} HP`;
      }

      if (!player.downed) {
        player.drawPile = shuffleIds(player.deckCardIds);
        player.hand = [];
        player.discardPile = [];
        this.drawPlayerCards(player, 5);
        player.energy = player.maxEnergy;
        player.endTurnReady = false;
        const startMult = CHAMPION_ROLE_META[player.role]?.startRoundBlockMult ?? 0;
        if (startMult > 0) {
          const autoBlk = Math.round(player.armor * startMult);
          player.block += autoBlk;
        }
      } else {
        player.endTurnReady = true;
      }
    }

    this.pushLog(
      `Wave ${waveIdx + 1}/${encounter.waves.length}: ${wave?.name ?? 'Pertempuran Dimulai'}!`,
      'wave'
    );
  }

  private getFormulaVars(
    player: ChampionPlayerState,
    champ?: ResolvedChampion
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
      WAVE: this.roomState.waveIndex + 1,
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
    damageType: ChampionDamageType = 'physical'
  ): number {
    if (enemy.defeated) return 0;
    let dmg = Math.max(0, Math.round(rawDamage));
    if (hasStatus(enemy.statuses, 'vulnerable')) {
      dmg = Math.round(dmg * 1.25);
    }

    const blockAbsorbed = Math.min(enemy.block, dmg);
    enemy.block -= blockAbsorbed;
    dmg -= blockAbsorbed;

    if (dmg > 0) {
      if (damageType === 'physical') {
        dmg = Math.max(1, dmg - Math.floor(enemy.armor * 0.45));
      } else if (damageType === 'magic') {
        const mres = enemy.magicResist ?? Math.round(enemy.armor * 0.7);
        dmg = Math.max(1, dmg - Math.floor(mres * 0.45));
      }
      enemy.hp = Math.max(0, enemy.hp - dmg);
    }

    if (enemy.hp <= 0) {
      enemy.defeated = true;
      enemy.lastActionText = isCrit ? 'CRIT! TUMBANG!' : 'TUMBANG!';
    } else {
      enemy.lastActionText =
        dmg > 0
          ? `${isCrit ? 'CRIT! ' : ''}-${dmg.toLocaleString('id-ID')}`
          : `TERTAHAN (${blockAbsorbed.toLocaleString('id-ID')})`;
    }
    return dmg;
  }

  private applyDamageToPlayer(player: ChampionPlayerState, rawDamage: number): number {
    if (player.downed) return 0;
    let dmg = Math.max(0, Math.round(rawDamage));
    if (hasStatus(player.statuses, 'vulnerable')) {
      dmg = Math.round(dmg * 1.25);
    }

    const blockAbsorbed = Math.min(player.block, dmg);
    player.block -= blockAbsorbed;
    dmg -= blockAbsorbed;

    if (dmg > 0) {
      dmg = Math.max(1, dmg - Math.floor(player.armor * 0.45));
      player.hp = Math.max(0, player.hp - dmg);
    }

    if (player.hp <= 0) {
      player.downed = true;
      player.endTurnReady = true;
      player.lastActionText = 'TUMBANG!';
    } else {
      player.lastActionText = dmg > 0 ? `-${dmg.toLocaleString('id-ID')}` : `BLOCKED!`;
    }
    return dmg;
  }

  private checkWaveOrVictory(encounter: ChampionEncounter): void {
    const anyEnemyAlive = this.roomState.enemies.some((e) => !e.defeated);
    if (anyEnemyAlive) return;

    const nextWave = this.roomState.waveIndex + 1;
    if (nextWave < encounter.waves.length) {
      this.setupEncounterWave(encounter, nextWave);
      return;
    }

    this.roomState.phase = 'victory';
    this.pushLog(
      `KEMENANGAN! Seluruh gelombang di "${encounter.name}" berhasil ditaklukkan!`,
      'wave'
    );
  }

  private tickStatuses<T extends { hp: number; maxHp: number; armor: number; block: number; statuses: ChampionStatusInstance[]; lastActionText?: string }>(
    unit: T,
    unitName: string,
    onDamage: (amt: number) => void
  ): void {
    let dotDamage = 0;
    for (const st of unit.statuses) {
      if (st.kind === 'burning') dotDamage += Math.max(150, Math.round(unit.maxHp * 0.05));
      else if (st.kind === 'poisoned') dotDamage += Math.max(120, Math.round(unit.maxHp * 0.04));
      else if (st.kind === 'bleeding') dotDamage += Math.max(120, Math.round(unit.maxHp * 0.04));
      st.duration -= 1;
    }
    unit.statuses = unit.statuses.filter((s) => s.duration > 0);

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

    // 2. Execute each living enemy's visible Intent
    for (const enemy of this.roomState.enemies) {
      if (enemy.defeated) continue;

      if (hasStatus(enemy.statuses, 'stunned')) {
        enemy.lastActionText = 'TERKEJUT (STUN)';
        this.pushLog(`${enemy.name} terkena Stun dan tidak dapat bertindak!`, 'enemy');
        continue;
      }

      const intent: ChampionEnemyIntent = enemy.intent;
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

      const livingHeroes = getLivingHeroes();
      if (livingHeroes.length === 0) break;

      if (intent.kind === 'attack' || intent.kind === 'debuff') {
        const frontHeroes = livingHeroes.filter((h) => h.row === 'front');
        const pool =
          !intent.pierceFrontRow && frontHeroes.length > 0 ? frontHeroes : livingHeroes;
        const target = pool[crypto.randomInt(0, pool.length)];
        const dealt = this.applyDamageToPlayer(target, powerValue);
        if (intent.kind === 'debuff' && intent.statusKind && !target.downed) {
          addOrExtendStatus(target.statuses, intent.statusKind, intent.statusDuration ?? 2);
        }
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
        this.pushLog(
          `${enemy.name} memakai "${intent.label}" ke ${target.championName} (${target.row === 'front' ? 'Depan' : 'Belakang'}) -> -${dealt.toLocaleString('id-ID')} HP!`,
          'enemy'
        );
      } else if (intent.kind === 'aoe_attack') {
        let totalDealt = 0;
        for (const h of livingHeroes) {
          totalDealt += this.applyDamageToPlayer(h, powerValue);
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
        this.pushLog(
          `${enemy.name} melepaskan serangan area "${intent.label}" (total ${totalDealt.toLocaleString('id-ID')} HP)!`,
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
        const buffTargets: string[] = [];
        for (const ally of this.roomState.enemies) {
          if (ally.defeated) continue;
          addOrExtendStatus(ally.statuses, 'blessed', 2);
          ally.block += Math.max(150, Math.floor(powerValue / 2));
          buffTargets.push(ally.instanceId);
        }
        enemy.lastActionText = 'BUFF TIM';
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
        this.pushLog(`${enemy.name} memakai "${intent.label}" (+Blessed & Block ke musuh).`, 'enemy');
      }

      // Advance enemy intent pattern
      const pat = enemy.intentPattern;
      if (pat.length > 0) {
        enemy.intentIndex = (enemy.intentIndex + 1) % pat.length;
        enemy.intent = pat[enemy.intentIndex];
      }
    }

    // Check defeat
    if (getLivingHeroes().length === 0) {
      this.roomState.phase = 'defeat';
      this.pushLog('KEKALAHAN! Seluruh Champion dalam party telah tumbang.', 'system');
      return;
    }

    // 3. Start next round for players
    this.roomState.round += 1;
    for (const seatId of this.roomState.playerOrder) {
      const p = this.roomState.players[seatId];
      if (!p || p.downed) continue;

      this.tickStatuses(p, p.championName, (amt) => {
        p.hp = Math.max(0, p.hp - amt);
        if (p.hp <= 0) {
          p.downed = true;
          p.endTurnReady = true;
          p.lastActionText = 'TUMBANG (DOT)!';
        }
      });

      if (p.downed) continue;

      p.block = hasStatus(p.statuses, 'shielded') ? Math.floor(p.block / 2) : 0;
      const startMult = CHAMPION_ROLE_META[p.role]?.startRoundBlockMult ?? 0;
      if (startMult > 0) {
        p.block += Math.round(p.armor * startMult);
      }
      // Discard remaining hand, draw 5 fresh cards
      p.discardPile.push(...p.hand);
      p.hand = [];
      this.drawPlayerCards(p, 5);
      p.energy = p.maxEnergy;
      p.endTurnReady = false;
    }

    if (getLivingHeroes().length === 0) {
      this.roomState.phase = 'defeat';
      this.pushLog('KEKALAHAN! Seluruh Champion tumbang oleh efek status.', 'system');
      return;
    }

    this.pushLog(`Ronde ${this.roomState.round} dimulai!`, 'system');
  }

  override async onCreate(options: { encounterId?: string }): Promise<void> {
    this.maxClients = 6;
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
      waveIndex: 0,
      totalWaves: initialEnc?.waves.length ?? 1,
      round: 1,
      players: {},
      playerOrder: [],
      enemies: [],
      cardCatalog: {},
      combatLog: [],
      vfxEvents: [],
      viewerSeatId: '',
      updatedAt: Date.now(),
    };

    this.registerMessageHandlers();
    await this.syncMetadata();
  }

  override onJoin(
    client: Client,
    options: { playerName?: string; preferredCardId?: string }
  ): void {
    if (this.roomState.phase !== 'lobby') {
      throw new ServerError(409, 'Pertempuran sudah berjalan di room ini.');
    }
    if (this.roomState.playerOrder.length >= 6) {
      throw new ServerError(409, 'Room sudah penuh (maksimal 6 pemain).');
    }

    const { roster } = this.getRosterAndEncounters();
    if (roster.length === 0) {
      throw new ServerError(500, 'Tidak ada kartu Vault Mythic/Legendary/Epic yang aktif.');
    }

    this.seatCounter += 1;
    const seatId = `champ_p${this.seatCounter}`;
    const rawName = String(options?.playerName ?? '').trim().slice(0, 24) || `Pemain ${this.seatCounter}`;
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
      statuses: [],
    };
    this.applyChampionToPlayer(playerState, defaultChamp);

    this.sessionToSeat.set(client.sessionId, seatId);
    this.roomState.players[seatId] = playerState;
    this.roomState.playerOrder.push(seatId);

    this.pushLog(`${rawName} bergabung ke raid dengan ${defaultChamp.name}.`, 'system');
    this.broadcastState();
  }

  override onLeave(client: Client): void {
    const seatId = this.sessionToSeat.get(client.sessionId);
    this.sessionToSeat.delete(client.sessionId);
    if (!seatId) return;

    const player = this.roomState.players[seatId];
    if (!player) return;

    if (this.roomState.phase === 'lobby') {
      delete this.roomState.players[seatId];
      this.roomState.playerOrder = this.roomState.playerOrder.filter((id) => id !== seatId);
      if (this.roomState.hostSeatId === seatId && this.roomState.playerOrder.length > 0) {
        this.roomState.hostSeatId = this.roomState.playerOrder[0];
        const nextHost = this.roomState.players[this.roomState.hostSeatId];
        if (nextHost) {
          nextHost.isHost = true;
          nextHost.ready = true;
        }
      }
      this.pushLog(`${player.playerName} keluar dari lobi.`, 'system');
      this.broadcastState();
      return;
    }

    player.connected = false;
    player.endTurnReady = true;
    this.pushLog(`${player.playerName} terputus dari arena.`, 'system');

    if (this.roomState.hostSeatId === seatId) {
      const nextHostId = this.roomState.playerOrder.find(
        (id) => this.roomState.players[id]?.connected
      );
      if (nextHostId) {
        player.isHost = false;
        this.roomState.hostSeatId = nextHostId;
        this.roomState.players[nextHostId].isHost = true;
      }
    }

    // If all remaining connected living heroes are already endTurnReady, advance enemy turn
    const livingConnected = this.roomState.playerOrder
      .map((id) => this.roomState.players[id])
      .filter((p) => p && !p.downed && p.connected);
    if (
      this.roomState.phase === 'battle' &&
      livingConnected.length > 0 &&
      livingConnected.every((p) => p.endTurnReady)
    ) {
      this.runEnemyTurn();
    }

    this.broadcastState();
  }

  override async onDispose(): Promise<void> {
    await this.presence.srem(CODE_CHANNEL, this.roomId);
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
      this.roomState.totalWaves = enc.waves.length;
      this.roomState.battleBgUrl = enc.battleBgUrl || defaultBattleBgUrl || '';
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
      this.roomState.phase = 'battle';
      this.roomState.round = 1;
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      this.setupEncounterWave(enc, 0);
      this.broadcastState();
    });

    this.onMessage(
      'PLAY_CARD',
      (client, payload: { handIndex?: number; targetId?: string; targetRow?: ChampionRow }) => {
        if (this.roomState.phase !== 'battle') return;
        const seatId = this.sessionToSeat.get(client.sessionId);
        const player = seatId ? this.roomState.players[seatId] : undefined;
        if (!player || player.downed) return;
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

        if (player.energy < card.energyCost) {
          this.sendError(client, 'Energy tidak mencukupi.');
          return;
        }

        const { roster, encounters } = this.getRosterAndEncounters();
        const champ = roster.find((c) => c.cardId === player.championCardId);
        const vars = this.getFormulaVars(player, champ);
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
        const canPierce = Boolean(card.pierceFrontRow || roleMeta?.pierceAllAttacks);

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

        // Spend Energy & move card to discard
        player.energy -= card.energyCost;
        player.hand.splice(handIdx, 1);
        player.discardPile.push(cardId);

        const isWeak = hasStatus(player.statuses, 'weakened');
        const isBlessed = hasStatus(player.statuses, 'blessed');
        const isCursed = hasStatus(player.statuses, 'cursed');

        const evalVal = (formula?: string): number => {
          if (!formula || !formula.trim()) return 0;
          try {
            return Math.max(0, evaluateFormula(formula, vars, serverRng).total);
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
        } else {
          if (primaryType === 'magic') {
            magPart = rawBaseDmg + rawMagicDmg;
          } else {
            physPart = rawBaseDmg;
            magPart = rawMagicDmg;
          }
        }

        const scaleDmg = (val: number): number => {
          if (val <= 0) return 0;
          let scaled = Math.round(val * (1 + (player.attackBonusPct || 0) / 100));
          if (isWeak) scaled = Math.max(1, Math.round(scaled * 0.75));
          if (isBlessed) scaled = Math.round(scaled * 1.25);
          return scaled;
        };

        physPart = scaleDmg(physPart);
        magPart = scaleDmg(magPart);

        let isCrit = false;
        if (
          physPart + magPart > 0 &&
          (player.critChancePct || 0) > 0 &&
          crypto.randomInt(1, 101) <= player.critChancePct
        ) {
          isCrit = true;
          const cm = player.critMultiplier || 1.5;
          physPart = Math.round(physPart * cm);
          magPart = Math.round(magPart * cm);
        }

        let blkAmt = evalVal(card.blockFormula);
        if (blkAmt > 0) {
          blkAmt = Math.round(blkAmt * (1 + (player.defenseBonusPct || 0) / 100));
          if (isCursed) blkAmt = Math.max(1, Math.round(blkAmt * 0.75));
          if (isBlessed) blkAmt = Math.round(blkAmt * 1.25);
        }

        let healAmt = evalVal(card.healFormula);
        if (healAmt > 0) {
          healAmt = Math.round(healAmt * (1 + (player.defenseBonusPct || 0) / 100));
        }

        const effectsSummary: string[] = [];

        const hitEnemy = (en: ChampionEnemyInstance): number => {
          let dealt = 0;
          if (physPart > 0) {
            dealt += this.applyDamageToEnemy(en, physPart, isCrit, primaryType);
          }
          if (magPart > 0) {
            dealt += this.applyDamageToEnemy(en, magPart, isCrit, 'magic');
          }
          if (card.applyStatus && !en.defeated) {
            addOrExtendStatus(en.statuses, card.applyStatus, card.statusDuration ?? 2);
          }
          return dealt;
        };

        // Apply Damage
        let totalDealtDamage = 0;
        const convTag = card.convertMagicToPhysical ? ' [Magic→Phys]' : '';
        if (physPart + magPart > 0) {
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
          if (totalDealtDamage > 0 && (player.lifestealPct || 0) > 0) {
            const stealAmt = Math.max(
              1,
              Math.round((totalDealtDamage * player.lifestealPct) / 100)
            );
            player.hp = Math.min(player.maxHp, player.hp + stealAmt);
            player.lastActionText = `+${stealAmt.toLocaleString('id-ID')} HP`;
            effectsSummary.push(`Lifesteal +${stealAmt.toLocaleString('id-ID')} HP`);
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

        // Apply Block
        if (blkAmt > 0) {
          const blkText = blkAmt.toLocaleString('id-ID');
          if (card.target === 'all_allies') {
            for (const h of livingHeroes) {
              h.block += blkAmt;
              h.lastActionText = `+${blkText} BLOCK`;
            }
            effectsSummary.push(`+${blkText} Block tim`);
          } else if (targetAlly) {
            targetAlly.block += blkAmt;
            targetAlly.lastActionText = `+${blkText} BLOCK`;
            effectsSummary.push(`+${blkText} Block ke ${targetAlly.championName}`);
          } else {
            player.block += blkAmt;
            player.lastActionText = `+${blkText} BLOCK`;
            effectsSummary.push(`+${blkText} Block`);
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
            effectsSummary.push(`+${healText} HP tim`);
          } else if (targetAlly) {
            targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + healAmt);
            targetAlly.lastActionText = `+${healText} HP`;
            effectsSummary.push(`+${healText} HP`);
          } else {
            player.hp = Math.min(player.maxHp, player.hp + healAmt);
            player.lastActionText = `+${healText} HP`;
            effectsSummary.push(`+${healText} HP`);
          }
        }

        if (card.drawCards && card.drawCards > 0) {
          this.drawPlayerCards(player, card.drawCards);
          effectsSummary.push(`+${card.drawCards} Kartu`);
        }

        if (card.gainEnergy && card.gainEnergy > 0) {
          player.energy = Math.min(10, player.energy + card.gainEnergy);
          effectsSummary.push(`+${card.gainEnergy} EN`);
        }

        const hitEnemyIds =
          targetRowEnemies.length > 0
            ? targetRowEnemies.map((e) => e.instanceId)
            : targetEnemy
              ? [targetEnemy.instanceId]
              : [];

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

    this.onMessage('RESTART_BATTLE', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      const { encounters } = this.getRosterAndEncounters();
      const enc = encounters.find((e) => e.id === this.roomState.encounterId) ?? encounters[0];
      if (!enc) return;
      this.roomState.phase = 'battle';
      this.roomState.round = 1;
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      this.setupEncounterWave(enc, 0);
      this.broadcastState();
    });

    this.onMessage('RETURN_TO_LOBBY', (client) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      const { roster } = this.getRosterAndEncounters();
      this.roomState.phase = 'lobby';
      this.roomState.round = 1;
      this.roomState.waveIndex = 0;
      this.roomState.enemies = [];
      this.roomState.combatLog = [];
      this.roomState.vfxEvents = [];
      for (const id of this.roomState.playerOrder) {
        const p = this.roomState.players[id];
        if (!p) continue;
        const champ = roster.find((c) => c.cardId === p.championCardId);
        if (champ) this.applyChampionToPlayer(p, champ);
        p.downed = false;
        p.endTurnReady = false;
        p.ready = p.isHost;
        p.hand = [];
        p.drawPile = [];
        p.discardPile = [];
        p.statuses = [];
        p.lastActionText = undefined;
      }
      this.broadcastState();
    });

    this.onMessage('KICK_PLAYER', (client, payload: { targetSeatId?: string }) => {
      const seatId = this.sessionToSeat.get(client.sessionId);
      if (!seatId || seatId !== this.roomState.hostSeatId) return;
      const targetSeatId = payload?.targetSeatId;
      if (!targetSeatId || targetSeatId === seatId) return;

      for (const [sessId, sId] of this.sessionToSeat.entries()) {
        if (sId === targetSeatId) {
          const targetClient = this.clients.find((c) => c.sessionId === sessId);
          if (targetClient) {
            targetClient.send('champions:error', { error: 'Anda dikeluarkan oleh Host.' });
            targetClient.leave(4000);
          }
          break;
        }
      }
    });
  }
}
