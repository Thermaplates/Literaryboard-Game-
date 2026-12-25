import {
  buildEmptyDungeonFloor,
  castDungeonRay,
  generateDungeonLayout,
  hasDungeonLineOfSight,
  isPointInVisionCone,
  isWalkableWorldPos,
  normalizeAngleDiff,
  revealDungeonFogAround,
  type ChampionEncounter,
  type ChampionPlayerState,
  type DungeonBiome,
  type DungeonDirection,
  type DungeonDistractionPing,
  type DungeonEncounterPull,
  type DungeonEnemyArchetype,
  type DungeonEnemyPackState,
  type DungeonFloorState,
  type DungeonPlayerAvatar,
  type DungeonPoiKind,
  type DungeonTickPayload,
  type DungeonTrapState,
  type ExpeditionNodeType,
} from '@aetherboard/shared';

export interface DungeonMoveInput {
  vx: number;
  vy: number;
  sneaking?: boolean;
  targetX?: number;
  targetY?: number;
}

export interface DungeonInteractResult {
  kind:
    | 'none'
    | 'poi_opened'
    | 'chest_looted'
    | 'secret_vault_open'
    | 'fountain_healed'
    | 'cursed_shrine_blessed'
    | 'anvil_reforged'
    | 'portal_ready'
    | 'portal_advance'
    | 'ambush'
    | 'boss_pull';
  poiId?: string;
  poiKind?: DungeonPoiKind;
  pack?: DungeonEnemyPackState;
  chestGold?: number;
  message?: string;
}

const PLAYER_WALK_SPEED = 4.2; // tiles/sec
const PLAYER_SNEAK_SPEED = 2.35; // tiles/sec
const PLAYER_DASH_SPEED = 10.6; // tiles/sec
const DASH_DURATION_MS = 260;
const DASH_COOLDOWN_MS = 5000;
const DISTRACT_COOLDOWN_MS = 12000;
const ENEMY_PATROL_SPEED = 1.65; // tiles/sec
const ENEMY_CHASE_SPEED = 4.95; // tiles/sec
const ENEMY_LUNGE_SPEED = 8.4; // tiles/sec burst charge/lunge!
const PLAYER_VISION_RADIUS = 6.4; // tiles
const POI_INTERACT_RADIUS = 1.75; // tiles
const AMBUSH_RADIUS = 1.55; // tiles
const CATCH_RADIUS = 0.78; // tiles

interface EnemyAiBrain {
  archetype: DungeonEnemyArchetype;
  /** Seconds remaining before picking a new unpredictable maneuver */
  decisionTimer: number;
  /** Seconds remaining in current pause / look-around */
  pauseTimer: number;
  /** Target gaze angle during pause/sweep */
  lookTargetAngle: number;
  /** Dynamic speed multiplier (0.7x..1.65x) */
  speedMult: number;
  /** Current dynamic destination point (may deviate from fixed waypoints) */
  goalX: number;
  goalY: number;
  /** Patrol direction (+1 forward, -1 reverse) */
  patrolDir: 1 | -1;
  /** Last known player position if player ducked out of sight after raising alert */
  investigateX?: number;
  investigateY?: number;
  investigateTimer: number;
  /** Cached BFS path waypoints for navigating around walls & corridors */
  path: Array<{ x: number; y: number }>;
  pathRecomputeTimer: number;
  /** Seconds since losing sight of chased target */
  lostSightTimer: number;
  /** Total chase duration before leashing */
  chaseTimer: number;
  /** Active burst-lunge remaining seconds (if catching player during lunge => enemy ambush!) */
  lungeTimer: number;
  /** Cooldown before next lunge attempt */
  lungeCooldown: number;
}

const ENEMY_ARCHETYPE_POOL: DungeonEnemyArchetype[] = [
  'erratic_prowler',
  'sentry_sweeper',
  'ambush_lurker',
  'flanker_scout',
];

export class DungeonManager {
  private floor: DungeonFloorState | null = null;
  private revealedChars: string[] = [];
  private inputs = new Map<string, DungeonMoveInput>();
  private enemyBrains = new Map<string, EnemyAiBrain>();
  private slowUntilBySeat = new Map<string, number>();
  private dashActiveUntilBySeat = new Map<string, number>();
  private dashCooldownUntilBySeat = new Map<string, number>();
  private dashDirBySeat = new Map<string, { dx: number; dy: number }>();
  private distractCooldownUntilBySeat = new Map<string, number>();
  private distractions: DungeonDistractionPing[] = [];
  private lastFogTileBySeat = new Map<string, string>();
  private pullTriggered = false;

  public getFloor(): DungeonFloorState | null {
    return this.floor;
  }

  public clear(): void {
    this.floor = null;
    this.revealedChars = [];
    this.inputs.clear();
    this.enemyBrains.clear();
    this.slowUntilBySeat.clear();
    this.dashActiveUntilBySeat.clear();
    this.dashCooldownUntilBySeat.clear();
    this.dashDirBySeat.clear();
    this.distractCooldownUntilBySeat.clear();
    this.distractions = [];
    this.lastFogTileBySeat.clear();
    this.pullTriggered = false;
  }

  public isPullActive(): boolean {
    return this.pullTriggered;
  }

  private inferBiome(encounter: ChampionEncounter): DungeonBiome {
    const key = `${encounter.factionId ?? ''} ${encounter.name}`.toLowerCase();
    if (key.includes('lovecraft') || key.includes('cthulhu') || key.includes('lyeh')) return 'lovecraft';
    if (key.includes('norse') || key.includes('odin') || key.includes('frost') || key.includes('ice')) return 'frost';
    if (key.includes('cosmic') || key.includes('astra') || key.includes('qu') || key.includes('void')) return 'cosmic';
    if (key.includes('japan') || key.includes('amaterasu') || key.includes('crimson') || key.includes('shinto') || key.includes('eastern')) return 'crimson';
    return 'gothic';
  }

  public generateFloor(params: {
    floorNumber: number;
    totalFloors: number;
    nodeType: ExpeditionNodeType;
    encounter: ChampionEncounter;
    players: Record<string, ChampionPlayerState>;
    playerOrder: string[];
    poiSprites?: Partial<Record<DungeonPoiKind, string>>;
    seed?: number;
  }): DungeonFloorState {
    const seed = params.seed ?? ((Date.now() ^ (params.floorNumber * 9973)) >>> 0);
    this.lastFogTileBySeat.clear();
    const layout = generateDungeonLayout(seed, params.floorNumber, params.nodeType);
    const floor = buildEmptyDungeonFloor(
      params.floorNumber,
      params.totalFloors,
      params.nodeType,
      layout
    );
    floor.biome = this.inferBiome(params.encounter);
    if (params.poiSprites) {
      for (const poi of floor.pois) {
        const sid = params.poiSprites[poi.kind];
        if (sid) poi.pixelSpriteId = sid;
      }
    }

    const waveIdx = Math.min(
      Math.max(0, params.encounter.waves.length - 1),
      Math.floor((params.floorNumber - 1) / Math.max(1, Math.ceil(params.totalFloors / Math.max(1, params.encounter.waves.length))))
    );
    const sampleEnemies = params.encounter.waves[waveIdx]?.enemies ?? [];
    const bossTpl =
      params.nodeType === 'boss'
        ? params.encounter.finalBossTemplate ?? sampleEnemies[0]
        : params.nodeType === 'late_boss'
          ? params.encounter.lateBossTemplate ?? sampleEnemies[0]
          : params.nodeType === 'mid_boss'
            ? params.encounter.midBossTemplate ?? sampleEnemies[0]
            : undefined;

    const packs: DungeonEnemyPackState[] = layout.patrolZones.map((zone, idx) => {
      const tpl = sampleEnemies[idx % Math.max(1, sampleEnemies.length)];
      const isElite = Boolean(zone.preferElite);
      const archetype =
        ENEMY_ARCHETYPE_POOL[
          Math.floor(Math.random() * ENEMY_ARCHETYPE_POOL.length)
        ] ?? 'erratic_prowler';
      return {
        id: `pack_${params.floorNumber}_${idx}`,
        name: tpl?.name ?? (isElite ? 'Penjaga Elit' : 'Patroli Faksi'),
        title: tpl?.title,
        artUrl: tpl?.artUrl,
        pixelSpriteId: tpl?.pixelSpriteId,
        isElite,
        isBoss: false,
        patrolArchetype: archetype,
        nodeType: isElite ? 'elite' : 'battle',
        x: zone.spawnX,
        y: zone.spawnY,
        spawnX: zone.spawnX,
        spawnY: zone.spawnY,
        facingAngle: Math.random() * Math.PI * 2,
        visionRange:
          archetype === 'sentry_sweeper'
            ? isElite ? 6.1 : 5.4
            : isElite ? 5.6 : 4.9,
        visionHalfAngle:
          archetype === 'ambush_lurker'
            ? 0.42
            : isElite ? 0.56 : 0.48,
        state: 'patrol',
        alertPct: 0,
        waypoints: zone.waypoints,
        waypointIndex: 0,
      };
    });

    // If this is a Boss floor, place the Boss Pack guarding the Exit Altar
    if (
      params.nodeType === 'mid_boss' ||
      params.nodeType === 'late_boss' ||
      params.nodeType === 'boss'
    ) {
      packs.push({
        id: `pack_boss_${params.floorNumber}`,
        name: bossTpl?.name ?? 'Penjaga Boss',
        title: bossTpl?.title ?? 'BOSS',
        artUrl: bossTpl?.artUrl,
        pixelSpriteId: bossTpl?.pixelSpriteId,
        isElite: false,
        isBoss: true,
        patrolArchetype: 'boss_warden',
        nodeType: params.nodeType,
        x: layout.exitPos.x,
        y: layout.exitPos.y,
        spawnX: layout.exitPos.x,
        spawnY: layout.exitPos.y,
        facingAngle: Math.PI / 2,
        visionRange: 5.4,
        visionHalfAngle: 0.65,
        state: 'patrol',
        alertPct: 0,
        waypoints: [
          { x: layout.exitPos.x - 1.3, y: layout.exitPos.y - 0.8 },
          { x: layout.exitPos.x + 1.3, y: layout.exitPos.y - 0.8 },
          { x: layout.exitPos.x + 1.3, y: layout.exitPos.y + 0.9 },
          { x: layout.exitPos.x - 1.3, y: layout.exitPos.y + 0.9 },
        ],
        waypointIndex: 0,
      });
    }

    floor.enemyPacks = packs;
    this.enemyBrains.clear();
    for (const pack of packs) {
      this.enemyBrains.set(pack.id, {
        archetype: pack.patrolArchetype ?? 'erratic_prowler',
        decisionTimer: 0.8 + Math.random() * 2.2,
        pauseTimer: Math.random() < 0.35 ? 0.5 + Math.random() * 0.8 : 0,
        lookTargetAngle: pack.facingAngle,
        speedMult: 0.9 + Math.random() * 0.45,
        goalX: pack.spawnX,
        goalY: pack.spawnY,
        patrolDir: Math.random() < 0.5 ? 1 : -1,
        investigateTimer: 0,
        path: [],
        pathRecomputeTimer: 0,
        lostSightTimer: 0,
        chaseTimer: 0,
        lungeTimer: 0,
        lungeCooldown: 1.2,
      });
    }

    // Spawn all party players neatly around start room center
    const offsets = [
      { dx: 0, dy: 0 },
      { dx: -0.9, dy: 0.5 },
      { dx: 0.9, dy: 0.5 },
      { dx: -0.9, dy: -0.6 },
      { dx: 0.9, dy: -0.6 },
      { dx: 0, dy: 1.0 },
    ];
    const avatars: Record<string, DungeonPlayerAvatar> = {};
    params.playerOrder.forEach((seatId, idx) => {
      const p = params.players[seatId];
      if (!p) return;
      const off = offsets[idx % offsets.length];
      const sx = layout.spawnPos.x + off.dx;
      const sy = layout.spawnPos.y + off.dy;
      const valid = isWalkableWorldPos(floor.tiles, floor.width, floor.height, sx, sy);
      avatars[seatId] = {
        seatId,
        playerName: p.playerName,
        championName: p.championName,
        role: p.role,
        artUrl: p.artUrl,
        pixelSpriteId: p.pixelSpriteId,
        x: valid ? sx : layout.spawnPos.x,
        y: valid ? sy : layout.spawnPos.y,
        dir: 'down',
        moving: false,
        sneaking: false,
        atPortal: false,
      };
    });

    floor.players = avatars;
    this.floor = floor;
    this.revealedChars = floor.revealed.split('');
    this.inputs.clear();
    this.pullTriggered = false;
    return floor;
  }

  public setMoveInput(seatId: string, input: DungeonMoveInput): void {
    if (!this.floor || this.pullTriggered) return;
    const avatar = this.floor.players[seatId];
    if (!avatar) return;
    // Close active POI drawer automatically if player starts moving
    const isMovingCmd =
      Math.hypot(input.vx, input.vy) > 0.1 ||
      (typeof input.targetX === 'number' && typeof input.targetY === 'number');
    if (isMovingCmd && avatar.activePoiId) {
      avatar.activePoiId = undefined;
      avatar.activePoiKind = undefined;
    }
    const prev = this.inputs.get(seatId);
    this.inputs.set(seatId, {
      vx: Math.max(-1, Math.min(1, Number(input.vx) || 0)),
      vy: Math.max(-1, Math.min(1, Number(input.vy) || 0)),
      sneaking: typeof input.sneaking === 'boolean' ? input.sneaking : prev?.sneaking ?? avatar.sneaking,
      targetX: typeof input.targetX === 'number' ? input.targetX : undefined,
      targetY: typeof input.targetY === 'number' ? input.targetY : undefined,
    });
    if (typeof input.sneaking === 'boolean') {
      avatar.sneaking = input.sneaking;
    }
  }

  public toggleSneak(seatId: string): boolean {
    if (!this.floor || this.pullTriggered) return false;
    const avatar = this.floor.players[seatId];
    if (!avatar) return false;
    avatar.sneaking = !avatar.sneaking;
    const prev = this.inputs.get(seatId) ?? { vx: 0, vy: 0 };
    prev.sneaking = avatar.sneaking;
    this.inputs.set(seatId, prev);
    return avatar.sneaking;
  }

  public closePoiForPlayer(seatId: string): void {
    const avatar = this.floor?.players[seatId];
    if (!avatar) return;
    avatar.activePoiId = undefined;
    avatar.activePoiKind = undefined;
  }

  public closeAllPois(): void {
    if (!this.floor) return;
    for (const av of Object.values(this.floor.players)) {
      av.activePoiId = undefined;
      av.activePoiKind = undefined;
    }
  }

  public isPlayerAtPoi(seatId: string, kind: DungeonPoiKind): boolean {
    const av = this.floor?.players[seatId];
    return Boolean(av && av.activePoiId && av.activePoiKind === kind);
  }

  public markActivePackCleared(): void {
    if (!this.floor) return;
    const packId = this.floor.activeBattlePackId;
    if (packId) {
      const pack = this.floor.enemyPacks.find((e) => e.id === packId);
      if (pack) {
        pack.state = 'cleared';
        pack.alertPct = 0;
        pack.targetSeatId = undefined;
      }
    }
    this.floor.activeBattlePackId = undefined;
    this.floor.activeAmbushMode = undefined;
    this.floor.encounterPull = undefined;
    this.pullTriggered = false;
    // Clear all stale movement inputs so characters never keep auto-walking after battle
    this.inputs.clear();
    this.slowUntilBySeat.clear();
    this.dashActiveUntilBySeat.clear();
    this.dashDirBySeat.clear();
    this.distractions = [];
    for (const av of Object.values(this.floor.players)) {
      av.moving = false;
      av.slowed = false;
      av.dashing = false;
    }
    // Reset other chasing enemies back to patrol so party isn't spawn-camped
    for (const pack of this.floor.enemyPacks) {
      if (pack.state !== 'cleared') {
        pack.state = 'patrol';
        pack.alertPct = 0;
        pack.targetSeatId = undefined;
      }
    }
  }

  public triggerDash(seatId: string): boolean {
    if (!this.floor || this.pullTriggered) return false;
    const avatar = this.floor.players[seatId];
    if (!avatar || avatar.activePoiId) return false;
    const now = Date.now();
    if ((this.dashCooldownUntilBySeat.get(seatId) ?? 0) > now) return false;

    const inp = this.inputs.get(seatId);
    let dx = inp?.vx ?? 0;
    let dy = inp?.vy ?? 0;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = avatar.dir === 'left' ? -1 : avatar.dir === 'right' ? 1 : 0;
      dy = avatar.dir === 'up' ? -1 : avatar.dir === 'down' ? 1 : 0;
    }
    const mag = Math.hypot(dx, dy) || 1;
    this.dashDirBySeat.set(seatId, { dx: dx / mag, dy: dy / mag });
    this.dashActiveUntilBySeat.set(seatId, now + DASH_DURATION_MS);
    this.dashCooldownUntilBySeat.set(seatId, now + DASH_COOLDOWN_MS);
    avatar.dashing = true;
    avatar.sneaking = false;
    return true;
  }

  public triggerDistract(seatId: string): { ok: boolean; luredEnemyName?: string } {
    if (!this.floor || this.pullTriggered) return { ok: false };
    const avatar = this.floor.players[seatId];
    if (!avatar || avatar.activePoiId) return { ok: false };
    const now = Date.now();
    if ((this.distractCooldownUntilBySeat.get(seatId) ?? 0) > now) return { ok: false };

    const angle =
      avatar.dir === 'left'
        ? Math.PI
        : avatar.dir === 'right'
          ? 0
          : avatar.dir === 'up'
            ? -Math.PI / 2
            : Math.PI / 2;
    const hit = castDungeonRay(
      this.floor.tiles,
      this.floor.width,
      this.floor.height,
      avatar.x,
      avatar.y,
      angle,
      4.6
    );
    const tx = hit.x;
    const ty = hit.y;
    this.distractCooldownUntilBySeat.set(seatId, now + DISTRACT_COOLDOWN_MS);
    this.distractions.push({
      id: `dist_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      x: tx,
      y: ty,
      createdAt: now,
    });

    // Lure nearest patrolling/alert enemy within 10.5 tiles to investigate the thrown pebble!
    let nearest: DungeonEnemyPackState | null = null;
    let bestD = 10.5;
    for (const pk of this.floor.enemyPacks) {
      if (pk.state === 'cleared' || pk.state === 'chasing') continue;
      const d = Math.hypot(pk.x - tx, pk.y - ty);
      if (d < bestD) {
        bestD = d;
        nearest = pk;
      }
    }
    if (nearest) {
      const b = this.ensureBrain(nearest);
      b.investigateX = tx;
      b.investigateY = ty;
      b.investigateTimer = 6.5;
      b.pauseTimer = 0;
      b.path = [];
      return { ok: true, luredEnemyName: nearest.name };
    }
    return { ok: true };
  }

  public interact(
    seatId: string,
    livingConnectedSeatIds: string[],
    playerVaultKeys = 0
  ): DungeonInteractResult {
    if (!this.floor || this.pullTriggered) return { kind: 'none' };
    const avatar = this.floor.players[seatId];
    if (!avatar) return { kind: 'none' };

    // 1. Check Stealth Ambush on nearby patrolling enemy pack (outside its cone or while sneaking behind it)
    let closestPack: DungeonEnemyPackState | null = null;
    let closestPackDist = AMBUSH_RADIUS;
    for (const pack of this.floor.enemyPacks) {
      if (pack.state === 'cleared') continue;
      const d = Math.hypot(pack.x - avatar.x, pack.y - avatar.y);
      if (d < closestPackDist) {
        closestPackDist = d;
        closestPack = pack;
      }
    }
    if (closestPack) {
      const mode = closestPack.isBoss ? 'boss' : avatar.sneaking ? 'ambush' : 'normal';
      // Dual Backstab Combo: check if another sneaking teammate is within 4.5 tiles!
      const hasSneakPartner =
        avatar.sneaking &&
        Object.values(this.floor.players).some(
          (other) =>
            other.seatId !== seatId &&
            other.sneaking &&
            !other.activePoiId &&
            Math.hypot(other.x - avatar.x, other.y - avatar.y) <= 4.5
        );
      const pull = this.triggerEncounterPull(
        closestPack,
        seatId,
        avatar.playerName,
        mode
      );
      if (hasSneakPartner) {
        pull.dualBackstab = true;
      }
      return {
        kind: closestPack.isBoss ? 'boss_pull' : 'ambush',
        pack: closestPack,
      };
    }

    // 2. Check nearby POI
    let closestPoi = null;
    let closestPoiDist = POI_INTERACT_RADIUS;
    for (const poi of this.floor.pois) {
      const d = Math.hypot(poi.x - avatar.x, poi.y - avatar.y);
      if (d < closestPoiDist) {
        closestPoiDist = d;
        closestPoi = poi;
      }
    }
    if (!closestPoi) return { kind: 'none' };

    if (closestPoi.kind === 'chest') {
      if (closestPoi.consumed) {
        return { kind: 'none', message: 'Peti ini sudah kosong.' };
      }
      closestPoi.consumed = true;
      if (!closestPoi.openedBySeats) closestPoi.openedBySeats = {};
      closestPoi.openedBySeats[seatId] = true;
      const chestGold = 90 + this.floor.floorNumber * 18;
      return {
        kind: 'chest_looted',
        poiId: closestPoi.id,
        poiKind: 'chest',
        chestGold,
      };
    }

    if (closestPoi.kind === 'secret_vault') {
      if (closestPoi.consumed) {
        return { kind: 'none', message: 'Brankas rahasia ini sudah dikuras.' };
      }
      if (playerVaultKeys < 1) {
        return {
          kind: 'none',
          message: 'Brankas terkunci! Butuh 1 Kunci Vault (jinakkan jebakan, buka peti, atau kalahkan Elit).',
        };
      }
      closestPoi.consumed = true;
      if (!closestPoi.openedBySeats) closestPoi.openedBySeats = {};
      closestPoi.openedBySeats[seatId] = true;
      const chestGold = 240 + this.floor.floorNumber * 35;
      return {
        kind: 'secret_vault_open',
        poiId: closestPoi.id,
        poiKind: 'secret_vault',
        chestGold,
      };
    }

    if (closestPoi.kind === 'healing_fountain') {
      if (closestPoi.openedBySeats?.[seatId]) {
        return { kind: 'none', message: 'Anda sudah minum dari Mata Air Suci ini.' };
      }
      if (!closestPoi.openedBySeats) closestPoi.openedBySeats = {};
      closestPoi.openedBySeats[seatId] = true;
      return {
        kind: 'fountain_healed',
        poiId: closestPoi.id,
        poiKind: 'healing_fountain',
      };
    }

    if (closestPoi.kind === 'cursed_shrine') {
      if (closestPoi.openedBySeats?.[seatId]) {
        return { kind: 'none', message: 'Anda sudah menerima berkah Kuil Terkutuk ini.' };
      }
      if (!closestPoi.openedBySeats) closestPoi.openedBySeats = {};
      closestPoi.openedBySeats[seatId] = true;
      return {
        kind: 'cursed_shrine_blessed',
        poiId: closestPoi.id,
        poiKind: 'cursed_shrine',
      };
    }

    if (closestPoi.kind === 'wandering_anvil') {
      if (closestPoi.openedBySeats?.[seatId]) {
        return { kind: 'none', message: 'Anda sudah menempa di Paron Pengembara lantai ini.' };
      }
      if (!closestPoi.openedBySeats) closestPoi.openedBySeats = {};
      closestPoi.openedBySeats[seatId] = true;
      return {
        kind: 'anvil_reforged',
        poiId: closestPoi.id,
        poiKind: 'wandering_anvil',
      };
    }

    if (closestPoi.kind === 'boss_altar') {
      const bossPack = this.floor.enemyPacks.find((e) => e.isBoss && e.state !== 'cleared');
      if (bossPack) {
        this.triggerEncounterPull(bossPack, seatId, avatar.playerName, 'boss');
        return { kind: 'boss_pull', pack: bossPack };
      }
      // If boss already defeated, treat altar as exit portal!
      return this.markPortalReady(seatId, livingConnectedSeatIds);
    }

    if (closestPoi.kind === 'exit_portal') {
      return this.markPortalReady(seatId, livingConnectedSeatIds);
    }

    // Albion-style independent POI drawer (campfire, merchant, rune_forge, event)
    avatar.activePoiId = closestPoi.id;
    avatar.activePoiKind = closestPoi.kind;
    this.inputs.set(seatId, { vx: 0, vy: 0, sneaking: avatar.sneaking });
    return {
      kind: 'poi_opened',
      poiId: closestPoi.id,
      poiKind: closestPoi.kind,
    };
  }

  public markPortalReady(
    seatId: string,
    livingConnectedSeatIds: string[]
  ): DungeonInteractResult {
    if (!this.floor) return { kind: 'none' };
    if (!this.floor.portalReadySeats) this.floor.portalReadySeats = {};
    this.floor.portalReadySeats[seatId] = true;
    const allReady =
      livingConnectedSeatIds.length > 0 &&
      livingConnectedSeatIds.every((id) => Boolean(this.floor?.portalReadySeats?.[id]));
    return {
      kind: allReady ? 'portal_advance' : 'portal_ready',
    };
  }

  private evaluateEnemyEncounterMode(
    floor: DungeonFloorState,
    pack: DungeonEnemyPackState,
    target: DungeonPlayerAvatar,
    brain: EnemyAiBrain
  ): { mode: 'caught' | 'normal' | 'boss'; reason?: 'behind' | 'lunge' | 'unseen' } {
    if (pack.isBoss) return { mode: 'boss' };

    // 1. Enemy lunged / charged directly into the player
    if (brain.lungeTimer > 0) {
      return { mode: 'caught', reason: 'lunge' };
    }

    // 2. Enemy came from an unrevealed tile / player never saw them
    const ex = Math.max(0, Math.min(floor.width - 1, Math.floor(pack.x)));
    const ey = Math.max(0, Math.min(floor.height - 1, Math.floor(pack.y)));
    const tileRevealed = this.revealedChars[ey * floor.width + ex] === '1';
    if (!tileRevealed) {
      return { mode: 'caught', reason: 'unseen' };
    }

    // 3. Enemy struck from behind the player (facing away from enemy)
    const dirVec =
      target.dir === 'up'
        ? { x: 0, y: -1 }
        : target.dir === 'down'
          ? { x: 0, y: 1 }
          : target.dir === 'left'
            ? { x: -1, y: 0 }
            : { x: 1, y: 0 };
    const toEnemyX = pack.x - target.x;
    const toEnemyY = pack.y - target.y;
    const dist = Math.hypot(toEnemyX, toEnemyY) || 1;
    const dot = (toEnemyX / dist) * dirVec.x + (toEnemyY / dist) * dirVec.y;
    if (dot < -0.25) {
      return { mode: 'caught', reason: 'behind' };
    }

    // Face-to-face and already spotted -> Fair normal encounter (NO stun!)
    return { mode: 'normal' };
  }

  public triggerEncounterPull(
    pack: DungeonEnemyPackState,
    caughtSeatId: string,
    caughtPlayerName: string,
    mode: 'caught' | 'ambush' | 'normal' | 'boss',
    caughtReason?: 'behind' | 'lunge' | 'unseen'
  ): DungeonEncounterPull {
    this.pullTriggered = true;
    this.closeAllPois();
    this.inputs.clear();
    if (this.floor) {
      for (const av of Object.values(this.floor.players)) {
        av.moving = false;
      }
    }
    pack.state = 'chasing';
    pack.alertPct = 100;
    pack.targetSeatId = caughtSeatId;
    const pull: DungeonEncounterPull = {
      packId: pack.id,
      enemyName: pack.name,
      caughtSeatId,
      caughtPlayerName,
      mode,
      caughtReason,
      triggeredAt: Date.now(),
    };
    if (this.floor) {
      this.floor.encounterPull = pull;
      this.floor.activeBattlePackId = pack.id;
      this.floor.activeAmbushMode = mode;
    }
    return pull;
  }

  /** Steps dungeon simulation forward by dtSec (called every 80ms). */
  public step(
    dtSec: number,
    playersState: Record<string, ChampionPlayerState>,
    onPullTriggered: (pull: DungeonEncounterPull, pack: DungeonEnemyPackState) => void,
    onTrapTriggered?: (trap: DungeonTrapState, seatId: string, disarmed: boolean) => void
  ): DungeonTickPayload | null {
    const floor = this.floor;
    if (!floor) return null;

    const newlyRevealedSet = new Set<number>();
    const newlyTriggeredTrapIds: string[] = [];
    const exitPoi = floor.pois.find(
      (p) => p.kind === 'exit_portal' || p.kind === 'boss_altar'
    );

    // 1. Update player avatars
    if (!this.pullTriggered) {
      for (const avatar of Object.values(floor.players)) {
        const pState = playersState[avatar.seatId];
        if (!pState || !pState.connected || pState.downed) {
          avatar.moving = false;
          continue;
        }
        const inp = this.inputs.get(avatar.seatId);
        let vx = inp?.vx ?? 0;
        let vy = inp?.vy ?? 0;

        // Click-to-move steering
        if (inp && typeof inp.targetX === 'number' && typeof inp.targetY === 'number') {
          const dx = inp.targetX - avatar.x;
          const dy = inp.targetY - avatar.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.22) {
            inp.targetX = undefined;
            inp.targetY = undefined;
            vx = 0;
            vy = 0;
          } else {
            vx = dx / dist;
            vy = dy / dist;
          }
        }

        const mag = Math.hypot(vx, vy);
        const nowMs = Date.now();
        const isSlowed = (this.slowUntilBySeat.get(avatar.seatId) ?? 0) > nowMs;
        const isDashing = (this.dashActiveUntilBySeat.get(avatar.seatId) ?? 0) > nowMs;
        avatar.slowed = isSlowed;
        avatar.dashing = isDashing;
        avatar.dashCooldownMs = Math.max(0, (this.dashCooldownUntilBySeat.get(avatar.seatId) ?? 0) - nowMs);
        avatar.distractCooldownMs = Math.max(0, (this.distractCooldownUntilBySeat.get(avatar.seatId) ?? 0) - nowMs);

        if (isDashing && !avatar.activePoiId) {
          const dd = this.dashDirBySeat.get(avatar.seatId) ?? { dx: 0, dy: 1 };
          const nextX = avatar.x + dd.dx * PLAYER_DASH_SPEED * dtSec;
          const nextY = avatar.y + dd.dy * PLAYER_DASH_SPEED * dtSec;
          if (isWalkableWorldPos(floor.tiles, floor.width, floor.height, nextX, avatar.y)) {
            avatar.x = nextX;
          }
          if (isWalkableWorldPos(floor.tiles, floor.width, floor.height, avatar.x, nextY)) {
            avatar.y = nextY;
          }
          avatar.moving = true;
          avatar.dir = this.vectorToDir(dd.dx, dd.dy);
          const fogKey = `${Math.floor(avatar.x)},${Math.floor(avatar.y)}`;
          if (this.lastFogTileBySeat.get(avatar.seatId) !== fogKey) {
            this.lastFogTileBySeat.set(avatar.seatId, fogKey);
            const newly = revealDungeonFogAround(
              floor.tiles,
              this.revealedChars,
              floor.width,
              floor.height,
              avatar.x,
              avatar.y,
              PLAYER_VISION_RADIUS
            );
            for (const idx of newly) newlyRevealedSet.add(idx);
          }
        } else if (mag > 0.08 && !avatar.activePoiId) {
          const nx = vx / Math.max(1, mag);
          const ny = vy / Math.max(1, mag);
          const baseSpeed = avatar.sneaking ? PLAYER_SNEAK_SPEED : PLAYER_WALK_SPEED;
          const speed = isSlowed ? baseSpeed * 0.48 : baseSpeed;
          const nextX = avatar.x + nx * speed * dtSec;
          const nextY = avatar.y + ny * speed * dtSec;

          // Slide collision (X then Y)
          if (isWalkableWorldPos(floor.tiles, floor.width, floor.height, nextX, avatar.y)) {
            avatar.x = nextX;
          }
          if (isWalkableWorldPos(floor.tiles, floor.width, floor.height, avatar.x, nextY)) {
            avatar.y = nextY;
          }

          avatar.moving = true;
          avatar.dir = this.vectorToDir(nx, ny);

          const fogKey = `${Math.floor(avatar.x)},${Math.floor(avatar.y)}`;
          if (this.lastFogTileBySeat.get(avatar.seatId) !== fogKey) {
            this.lastFogTileBySeat.set(avatar.seatId, fogKey);
            const newly = revealDungeonFogAround(
              floor.tiles,
              this.revealedChars,
              floor.width,
              floor.height,
              avatar.x,
              avatar.y,
              PLAYER_VISION_RADIUS
            );
            for (const idx of newly) newlyRevealedSet.add(idx);
          }
        } else {
          avatar.moving = false;
        }

        avatar.atPortal = Boolean(
          exitPoi && Math.hypot(exitPoi.x - avatar.x, exitPoi.y - avatar.y) <= POI_INTERACT_RADIUS
        );

        // Check dungeon traps under moving player (Dashing vaults safely over ground traps!)
        if (floor.traps && floor.traps.length > 0 && !avatar.dashing) {
          for (const trap of floor.traps) {
            if (trap.triggered) continue;
            if (Math.hypot(trap.x - avatar.x, trap.y - avatar.y) <= 0.62) {
              trap.triggered = true;
              trap.triggeredAt = Date.now();
              newlyTriggeredTrapIds.push(trap.id);
              if (avatar.sneaking) {
                trap.disarmed = true;
                onTrapTriggered?.(trap, avatar.seatId, true);
              } else {
                // Every triggered trap slows the player for 5.5s so escaping enemies is tense!
                this.slowUntilBySeat.set(avatar.seatId, Date.now() + 5500);
                avatar.slowed = true;
                if (trap.kind === 'alarm') {
                  // Alert nearest patrolling enemy to rush & investigate this spot!
                  let nearest: DungeonEnemyPackState | null = null;
                  let bestD = Infinity;
                  for (const pk of floor.enemyPacks) {
                    if (pk.state === 'cleared') continue;
                    const d = Math.hypot(pk.x - trap.x, pk.y - trap.y);
                    if (d < bestD) {
                      bestD = d;
                      nearest = pk;
                    }
                  }
                  if (nearest) {
                    const b = this.enemyBrains.get(nearest.id);
                    if (b) {
                      b.investigateX = trap.x;
                      b.investigateY = trap.y;
                      b.investigateTimer = 6.5;
                      b.pauseTimer = 0;
                    }
                  }
                }
                onTrapTriggered?.(trap, avatar.seatId, false);
              }
            }
          }
        }
      }
    }

    // 2. Update enemy patrols & vision cone detection
    if (!this.pullTriggered) {
      for (const pack of floor.enemyPacks) {
        if (pack.state === 'cleared') continue;

        // Check if any living connected player is inside this enemy's vision cone
        let spottedAvatar: DungeonPlayerAvatar | null = null;
        let spottedSneaking = false;
        for (const avatar of Object.values(floor.players)) {
          const pState = playersState[avatar.seatId];
          if (!pState || !pState.connected || pState.downed) continue;
          const effRange = avatar.sneaking ? pack.visionRange * 0.56 : pack.visionRange;
          const effHalfAngle = avatar.sneaking ? pack.visionHalfAngle * 0.85 : pack.visionHalfAngle;
          const inCone = isPointInVisionCone(
            floor.tiles,
            floor.width,
            floor.height,
            pack.x,
            pack.y,
            pack.facingAngle,
            effRange,
            effHalfAngle,
            avatar.x,
            avatar.y
          );
          if (inCone) {
            spottedAvatar = avatar;
            spottedSneaking = avatar.sneaking;
            break;
          }
        }

        if (pack.state === 'chasing' && pack.targetSeatId) {
          const target = floor.players[pack.targetSeatId];
          const brain = this.ensureBrain(pack);
          if (!target) {
            this.dropChaseAndRelocate(floor, pack, brain);
          } else {
            const dx = target.x - pack.x;
            const dy = target.y - pack.y;
            const dist = Math.hypot(dx, dy);
            const distFromSpawn = Math.hypot(pack.x - pack.spawnX, pack.y - pack.spawnY);

            brain.chaseTimer += dtSec;
            if (brain.lungeTimer > 0) {
              brain.lungeTimer = Math.max(0, brain.lungeTimer - dtSec);
            }
            if (brain.lungeCooldown > 0) {
              brain.lungeCooldown = Math.max(0, brain.lungeCooldown - dtSec);
            }
            const seesTarget =
              dist <= pack.visionRange * 1.35 &&
              hasDungeonLineOfSight(
                floor.tiles,
                floor.width,
                floor.height,
                pack.x,
                pack.y,
                target.x,
                target.y
              );
            if (seesTarget) {
              brain.lostSightTimer = 0;
              // Trigger burst lunge (menerjang!) when closing in with clear LOS
              if (
                !pack.isBoss &&
                brain.lungeTimer <= 0 &&
                brain.lungeCooldown <= 0 &&
                dist >= 1.4 &&
                dist <= 3.35
              ) {
                brain.lungeTimer = 0.5;
                brain.lungeCooldown = 4.6;
              }
            } else {
              brain.lostSightTimer += dtSec;
            }

            // Leash / Give up chase if target escaped far away or broke LOS long enough, then relocate patrol!
            const tooFar = dist > 11.5 || distFromSpawn > 14.5 || brain.lostSightTimer > 4.2 || brain.chaseTimer > 12;
            if (tooFar) {
              this.dropChaseAndRelocate(floor, pack, brain);
            } else if (dist <= CATCH_RADIUS) {
              pack.facingAngle = Math.atan2(dy, dx);
              const evalRes = this.evaluateEnemyEncounterMode(floor, pack, target, brain);
              const pull = this.triggerEncounterPull(
                pack,
                target.seatId,
                target.playerName,
                evalRes.mode,
                evalRes.reason
              );
              onPullTriggered(pull, pack);
              break;
            } else {
              const chaseSpeed = brain.lungeTimer > 0 ? ENEMY_LUNGE_SPEED : ENEMY_CHASE_SPEED;
              // Navigate around walls & corridors using BFS pathfinding!
              this.moveAlongPathToward(floor, pack, brain, target.x, target.y, chaseSpeed, dtSec);
            }
          }
        } else if (spottedAvatar) {
          const dx = spottedAvatar.x - pack.x;
          const dy = spottedAvatar.y - pack.y;
          const dist = Math.hypot(dx, dy);
          // Turn toward spotted player
          const targetAngle = Math.atan2(dy, dx);
          pack.facingAngle += normalizeAngleDiff(targetAngle, pack.facingAngle) * Math.min(1, dtSec * 8);
          // Closer = faster alert; sneaking = much slower alert
          const closenessBoost = dist < 2.1 ? 1.8 : 1.0;
          const buildRate = (spottedSneaking ? 65 : 155) * closenessBoost;
          pack.alertPct = Math.min(100, pack.alertPct + buildRate * dtSec);
          pack.state = 'alert';
          pack.targetSeatId = spottedAvatar.seatId;
          // Remember last spotted location so enemy investigates even if player ducks behind a wall
          const brain = this.enemyBrains.get(pack.id);
          if (brain && pack.alertPct >= 28) {
            brain.investigateX = spottedAvatar.x;
            brain.investigateY = spottedAvatar.y;
            brain.investigateTimer = 4.2;
          }

          if (pack.alertPct >= 100) {
            pack.state = 'chasing';
            if (dist <= CATCH_RADIUS * 1.15) {
              const brainNow = this.ensureBrain(pack);
              const evalRes = this.evaluateEnemyEncounterMode(floor, pack, spottedAvatar, brainNow);
              const pull = this.triggerEncounterPull(
                pack,
                spottedAvatar.seatId,
                spottedAvatar.playerName,
                evalRes.mode,
                evalRes.reason
              );
              onPullTriggered(pull, pack);
              break;
            }
          }
        } else {
          // Decay alert & execute varied unpredictable AI patrol / investigation
          pack.alertPct = Math.max(0, pack.alertPct - 42 * dtSec);
          if (pack.alertPct <= 0) {
            pack.state = 'patrol';
            pack.targetSeatId = undefined;
          }
          if (pack.state === 'patrol') {
            this.stepUnpredictablePatrol(floor, pack, dtSec);
          }
        }
      }
    }

    if (newlyRevealedSet.size > 0) {
      floor.revealed = this.revealedChars.join('');
    }

    // Prune expired distraction pings (keep 2.6s for client ripple animation)
    const nowClean = Date.now();
    this.distractions = this.distractions.filter((d) => nowClean - d.createdAt < 2600);
    floor.distractions = this.distractions;

    // Build compact delta payload
    const playerDeltas: DungeonTickPayload['players'] = {};
    for (const av of Object.values(floor.players)) {
      playerDeltas[av.seatId] = {
        x: Number(av.x.toFixed(2)),
        y: Number(av.y.toFixed(2)),
        dir: av.dir,
        moving: av.moving,
        sneaking: av.sneaking,
        slowed: Boolean(av.slowed),
        dashing: Boolean(av.dashing),
        dashCooldownMs: av.dashCooldownMs ?? 0,
        distractCooldownMs: av.distractCooldownMs ?? 0,
        activePoiId: av.activePoiId,
        activePoiKind: av.activePoiKind,
        atPortal: av.atPortal,
      };
    }

    return {
      floorNumber: floor.floorNumber,
      serverTime: nowClean,
      players: playerDeltas,
      enemies: floor.enemyPacks.map((e) => ({
        id: e.id,
        x: Number(e.x.toFixed(2)),
        y: Number(e.y.toFixed(2)),
        facingAngle: Number(e.facingAngle.toFixed(2)),
        state: e.state,
        alertPct: Math.round(e.alertPct),
        targetSeatId: e.targetSeatId,
      })),
      newlyRevealed: newlyRevealedSet.size > 0 ? Array.from(newlyRevealedSet) : undefined,
      triggeredTrapIds: newlyTriggeredTrapIds.length > 0 ? newlyTriggeredTrapIds : undefined,
      distractions: this.distractions.length > 0 ? this.distractions : undefined,
      portalReadySeats: floor.portalReadySeats,
      encounterPull: floor.encounterPull,
    };
  }

  /** Picks a random walkable tile within radius around (cx, cy) for unpredictable roaming. */
  private pickRandomWalkableNear(
    floor: DungeonFloorState,
    cx: number,
    cy: number,
    minDist: number,
    maxDist: number
  ): { x: number; y: number } | null {
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * Math.max(0.5, maxDist - minDist);
      const tx = cx + Math.cos(ang) * dist;
      const ty = cy + Math.sin(ang) * dist;
      if (isWalkableWorldPos(floor.tiles, floor.width, floor.height, tx, ty, 0.3)) {
        return { x: tx, y: ty };
      }
    }
    return null;
  }

  /** Varied, non-robotic NPC patrol behaviors: erratic prowling, radar sweeping, ambush dashes, flanking & last-known investigation. */
  private stepUnpredictablePatrol(
    floor: DungeonFloorState,
    pack: DungeonEnemyPackState,
    dtSec: number
  ): void {
    const brain = this.ensureBrain(pack);

    // Priority 1: Investigate last spotted position if player ducked behind a wall!
    if (
      brain.investigateTimer > 0 &&
      typeof brain.investigateX === 'number' &&
      typeof brain.investigateY === 'number'
    ) {
      brain.investigateTimer -= dtSec;
      const dist = Math.hypot(brain.investigateX - pack.x, brain.investigateY - pack.y);
      if (dist > 0.45) {
        this.moveAlongPathToward(
          floor,
          pack,
          brain,
          brain.investigateX,
          brain.investigateY,
          ENEMY_PATROL_SPEED * 1.45,
          dtSec
        );
      } else {
        // Reached last-known spot: nervously scan left and right
        brain.lookTargetAngle += Math.sin(Date.now() / 260) * dtSec * 3.8;
        pack.facingAngle += normalizeAngleDiff(brain.lookTargetAngle, pack.facingAngle) * Math.min(1, dtSec * 6);
      }
      if (brain.investigateTimer <= 0) {
        brain.investigateX = undefined;
        brain.investigateY = undefined;
        brain.path = [];
      }
      return;
    }

    // Priority 2: Active Pause / Sudden Look-Back / Radar Sweep
    if (brain.pauseTimer > 0) {
      brain.pauseTimer -= dtSec;
      const turnRate =
        brain.archetype === 'sentry_sweeper'
          ? 4.2
          : brain.archetype === 'ambush_lurker'
            ? 9.5
            : 6.2;
      pack.facingAngle += normalizeAngleDiff(brain.lookTargetAngle, pack.facingAngle) * Math.min(1, dtSec * turnRate);
      // Mid-pause sudden secondary glance (harder to predict!)
      if (brain.archetype === 'sentry_sweeper' && Math.random() < dtSec * 1.4) {
        brain.lookTargetAngle += (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.3);
      }
      return;
    }

    // Priority 3: Unpredictable maneuver timer
    brain.decisionTimer -= dtSec;
    if (brain.decisionTimer <= 0) {
      const r = Math.random();
      if (brain.archetype === 'sentry_sweeper') {
        if (r < 0.52) {
          // Stop and sweep wide unpredictable cone
          brain.pauseTimer = 1.2 + Math.random() * 1.6;
          brain.lookTargetAngle = pack.facingAngle + (Math.random() < 0.5 ? 1 : -1) * (1.5 + Math.random() * 1.6);
        } else {
          const spot = this.pickRandomWalkableNear(floor, pack.spawnX, pack.spawnY, 1.0, 3.4);
          if (spot) {
            brain.goalX = spot.x;
            brain.goalY = spot.y;
          }
          brain.speedMult = 0.8 + Math.random() * 0.45;
        }
        brain.decisionTimer = 1.6 + Math.random() * 2.4;
      } else if (brain.archetype === 'ambush_lurker') {
        if (r < 0.48) {
          // Freeze in ambush and snap gaze toward a random angle (including 180° behind!)
          brain.pauseTimer = 1.0 + Math.random() * 1.8;
          brain.lookTargetAngle = pack.facingAngle + (Math.random() < 0.45 ? Math.PI : (Math.random() - 0.5) * 2.8);
        } else {
          // Sudden fast dart to another corner
          const spot = this.pickRandomWalkableNear(floor, pack.spawnX, pack.spawnY, 1.5, 4.2);
          if (spot) {
            brain.goalX = spot.x;
            brain.goalY = spot.y;
          }
          brain.speedMult = 1.45 + Math.random() * 0.45;
        }
        brain.decisionTimer = 1.4 + Math.random() * 2.1;
      } else if (brain.archetype === 'flanker_scout') {
        if (r < 0.28) {
          // Quick over-the-shoulder glance!
          brain.pauseTimer = 0.55 + Math.random() * 0.65;
          brain.lookTargetAngle = pack.facingAngle + Math.PI * (0.75 + Math.random() * 0.5);
        } else if (r < 0.65) {
          // Roam wider (can step into adjoining corridors!)
          const spot = this.pickRandomWalkableNear(floor, pack.spawnX, pack.spawnY, 2.0, 5.8);
          if (spot) {
            brain.goalX = spot.x;
            brain.goalY = spot.y;
          }
          brain.speedMult = 1.05 + Math.random() * 0.55;
        } else {
          // Reverse waypoint direction abruptly
          brain.patrolDir = brain.patrolDir === 1 ? -1 : 1;
          brain.speedMult = 1.1 + Math.random() * 0.35;
        }
        brain.decisionTimer = 1.8 + Math.random() * 2.6;
      } else if (brain.archetype === 'boss_warden') {
        if (r < 0.42) {
          brain.pauseTimer = 0.9 + Math.random() * 1.1;
          brain.lookTargetAngle = Math.random() * Math.PI * 2;
        } else {
          const spot = this.pickRandomWalkableNear(floor, pack.spawnX, pack.spawnY, 0.8, 2.4);
          if (spot) {
            brain.goalX = spot.x;
            brain.goalY = spot.y;
          }
          brain.speedMult = 0.85 + Math.random() * 0.6;
        }
        brain.decisionTimer = 1.5 + Math.random() * 2.0;
      } else {
        // erratic_prowler: random zig-zag destination + sudden pace changes + occasional 180° check
        if (r < 0.32) {
          brain.pauseTimer = 0.5 + Math.random() * 0.9;
          brain.lookTargetAngle = pack.facingAngle + (Math.random() < 0.5 ? Math.PI : (Math.random() - 0.5) * 3.14);
        } else {
          const spot = this.pickRandomWalkableNear(floor, pack.spawnX, pack.spawnY, 1.2, 4.4);
          if (spot) {
            brain.goalX = spot.x;
            brain.goalY = spot.y;
          }
          brain.speedMult = 0.75 + Math.random() * 0.85;
        }
        brain.decisionTimer = 1.2 + Math.random() * 2.2;
      }
    }

    // Move toward current dynamic goal (or pick a new one on arrival / blockage)
    const dx = brain.goalX - pack.x;
    const dy = brain.goalY - pack.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.3) {
      if (pack.waypoints.length > 0 && Math.random() < 0.45) {
        const len = pack.waypoints.length;
        pack.waypointIndex = (pack.waypointIndex + brain.patrolDir + len) % len;
        const wp = pack.waypoints[pack.waypointIndex];
        brain.goalX = wp.x;
        brain.goalY = wp.y;
      } else {
        const spot = this.pickRandomWalkableNear(
          floor,
          pack.spawnX,
          pack.spawnY,
          1.0,
          brain.archetype === 'flanker_scout' ? 5.5 : 3.8
        );
        if (spot) {
          brain.goalX = spot.x;
          brain.goalY = spot.y;
        }
      }
      // Small random pause on arrival so movement rhythm feels organic
      if (Math.random() < 0.55) {
        brain.pauseTimer = 0.35 + Math.random() * 0.75;
        brain.lookTargetAngle = pack.facingAngle + (Math.random() - 0.5) * 2.4;
      }
      return;
    }

    const spd = ENEMY_PATROL_SPEED * brain.speedMult;
    this.moveAlongPathToward(floor, pack, brain, brain.goalX, brain.goalY, spd, dtSec);
  }

  private ensureBrain(pack: DungeonEnemyPackState): EnemyAiBrain {
    let brain = this.enemyBrains.get(pack.id);
    if (!brain) {
      brain = {
        archetype: pack.patrolArchetype ?? 'erratic_prowler',
        decisionTimer: 1.5,
        pauseTimer: 0,
        lookTargetAngle: pack.facingAngle,
        speedMult: 1,
        goalX: pack.spawnX,
        goalY: pack.spawnY,
        patrolDir: 1,
        investigateTimer: 0,
        path: [],
        pathRecomputeTimer: 0,
        lostSightTimer: 0,
        chaseTimer: 0,
        lungeTimer: 0,
        lungeCooldown: 1.2,
      };
      this.enemyBrains.set(pack.id, brain);
    }
    return brain;
  }

  /** Drops chase lock and relocates this enemy's patrol territory to a different room/zone! */
  private dropChaseAndRelocate(
    floor: DungeonFloorState,
    pack: DungeonEnemyPackState,
    brain: EnemyAiBrain
  ): void {
    pack.state = 'patrol';
    pack.alertPct = 0;
    pack.targetSeatId = undefined;
    brain.chaseTimer = 0;
    brain.lostSightTimer = 0;
    brain.investigateTimer = 0;
    brain.investigateX = undefined;
    brain.investigateY = undefined;
    brain.path = [];
    brain.pauseTimer = 0.65;

    // Boss stays near its altar, but regular/elite enemies relocate patrol to a new room!
    if (!pack.isBoss && floor.rooms.length > 1) {
      const candidates = floor.rooms.filter(
        (r) =>
          r.kind !== 'start' &&
          Math.hypot(r.cx - pack.spawnX, r.cy - pack.spawnY) > 4.5
      );
      const pool = candidates.length > 0 ? candidates : floor.rooms.filter((r) => r.kind !== 'start');
      const nextRoom = pool[Math.floor(Math.random() * pool.length)];
      if (nextRoom) {
        pack.spawnX = nextRoom.cx;
        pack.spawnY = nextRoom.cy;
        const pad = 1.2;
        pack.waypoints = [
          { x: nextRoom.x + pad, y: nextRoom.y + pad },
          { x: nextRoom.x + nextRoom.w - pad, y: nextRoom.y + pad },
          { x: nextRoom.x + nextRoom.w - pad, y: nextRoom.y + nextRoom.h - pad },
          { x: nextRoom.x + pad, y: nextRoom.y + nextRoom.h - pad },
        ];
        pack.waypointIndex = 0;
        brain.goalX = nextRoom.cx;
        brain.goalY = nextRoom.cy;
      }
    } else {
      brain.goalX = pack.spawnX;
      brain.goalY = pack.spawnY;
    }
  }

  /** Computes a shortest walkable tile path via fast BFS on the 44x32 dungeon grid. */
  private computeBfsPath(
    floor: DungeonFloorState,
    sx: number,
    sy: number,
    gx: number,
    gy: number,
    maxVisited = 260
  ): Array<{ x: number; y: number }> {
    const startTx = Math.floor(sx);
    const startTy = Math.floor(sy);
    const goalTx = Math.floor(gx);
    const goalTy = Math.floor(gy);
    if (startTx === goalTx && startTy === goalTy) {
      return [{ x: gx, y: gy }];
    }
    const w = floor.width;
    const h = floor.height;
    const startIdx = startTy * w + startTx;
    const goalIdx = goalTy * w + goalTx;
    if (startIdx < 0 || startIdx >= w * h || goalIdx < 0 || goalIdx >= w * h) {
      return [];
    }

    const visited = new Uint8Array(w * h);
    const parent = new Int32Array(w * h).fill(-1);
    const queue: number[] = [startIdx];
    visited[startIdx] = 1;
    let head = 0;
    let found = false;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    while (head < queue.length && head < maxVisited) {
      const cur = queue[head++];
      if (cur === goalIdx) {
        found = true;
        break;
      }
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (visited[nIdx]) continue;
        const ch = floor.tiles[nIdx];
        if (ch !== '.' && ch !== 'C' && ch !== 'D') continue;
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue.push(nIdx);
      }
    }

    if (!found) return [];
    const rev: Array<{ x: number; y: number }> = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const tx = cur % w;
      const ty = Math.floor(cur / w);
      rev.push({ x: tx + 0.5, y: ty + 0.5 });
      cur = parent[cur];
    }
    rev.reverse();
    if (rev.length > 0) {
      rev[rev.length - 1] = { x: gx, y: gy };
    }
    return rev;
  }

  /** Moves an enemy smoothly toward (targetX, targetY) using cached BFS pathfinding around walls. */
  private moveAlongPathToward(
    floor: DungeonFloorState,
    pack: DungeonEnemyPackState,
    brain: EnemyAiBrain,
    targetX: number,
    targetY: number,
    speed: number,
    dtSec: number
  ): void {
    // Fast path: direct line-of-sight with no wall in between
    const directClear = hasDungeonLineOfSight(
      floor.tiles,
      floor.width,
      floor.height,
      pack.x,
      pack.y,
      targetX,
      targetY
    );

    let stepTargetX = targetX;
    let stepTargetY = targetY;

    if (!directClear) {
      brain.pathRecomputeTimer -= dtSec;
      if (brain.path.length === 0 || brain.pathRecomputeTimer <= 0) {
        brain.path = this.computeBfsPath(floor, pack.x, pack.y, targetX, targetY);
        brain.pathRecomputeTimer = 0.6;
      }
      while (
        brain.path.length > 1 &&
        Math.hypot(brain.path[0].x - pack.x, brain.path[0].y - pack.y) < 0.32
      ) {
        brain.path.shift();
      }
      if (brain.path.length > 0) {
        stepTargetX = brain.path[0].x;
        stepTargetY = brain.path[0].y;
      }
    } else {
      brain.path = [];
    }

    const dx = stepTargetX - pack.x;
    const dy = stepTargetY - pack.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) return;

    const nx = dx / dist;
    const ny = dy / dist;
    const nextX = pack.x + nx * speed * dtSec;
    const nextY = pack.y + ny * speed * dtSec;
    const canX = isWalkableWorldPos(floor.tiles, floor.width, floor.height, nextX, pack.y, 0.22);
    const canY = isWalkableWorldPos(floor.tiles, floor.width, floor.height, pack.x, nextY, 0.22);
    if (canX) pack.x = nextX;
    if (canY) pack.y = nextY;
    if (!canX && !canY) {
      // Force fresh path recompute if corner-clipped
      brain.path = [];
      brain.pathRecomputeTimer = 0;
    }
    const targetAngle = Math.atan2(ny, nx);
    pack.facingAngle += normalizeAngleDiff(targetAngle, pack.facingAngle) * Math.min(1, dtSec * 7);
  }

  private vectorToDir(vx: number, vy: number): DungeonDirection {
    if (Math.abs(vx) > Math.abs(vy)) {
      return vx < 0 ? 'left' : 'right';
    }
    return vy < 0 ? 'up' : 'down';
  }
}
