import type { CardRarity, ElementType, RowSlot } from '../types.js';

export type ChampionRow = 'front' | 'back';
export type ChampionRarity = 'epic' | 'legendary' | 'mythic';
export type ChampionRole =
  | 'tank'
  | 'fighter'
  | 'marksman'
  | 'assassin'
  | 'mage'
  | 'support';

export interface ChampionRoleMeta {
  id: ChampionRole;
  label: string;
  title: string;
  color: string;
  hpMult: number;
  armorMult: number;
  attackBonusPct: number;
  defenseBonusPct: number;
  critChancePct: number;
  critMultiplier: number;
  lifestealPct: number;
  pierceAllAttacks: boolean;
  startRoundBlockMult: number;
  bonusSummary: string;
}

export interface ChampionSubRoleMeta {
  id: ChampionRole;
  label: string;
  color: string;
  hpBonusMult: number;
  armorBonusMult: number;
  attackBonusPct: number;
  defenseBonusPct: number;
  critChancePct: number;
  critMultBonus: number;
  lifestealPct: number;
  startRoundBlockMult: number;
  abilityHint: string;
}

export type ChampionCardCategory = 'attack' | 'defend' | 'skill' | 'spell';
export type ChampionDamageType = 'physical' | 'magic' | 'true';
export type ChampionCostType = 'mana' | 'health' | 'essence' | 'poison';
export type ChampionComboColor = 'green' | 'blue' | 'red' | 'purple';
export type ChampionRuneId =
  | 'eternal_rune'
  | 'surge_rune'
  | 'crimson_rune'
  | 'aegis_rune'
  | 'echo_rune'
  | 'vampiric_rune'
  | 'pure_rune'
  | 'swift_rune'
  | 'frost_rune'
  | 'inferno_rune'
  | 'venom_rune'
  | 'precision_rune'
  | 'pierce_rune'
  | 'thorns_rune'
  | 'overcharge_rune'
  | 'sanctuary_rune'
  // Exclusive Craft-Only Runes (obtainable ONLY by combining 2 or 3 runes)
  | 'blood_inferno_rune'
  | 'glacial_aegis_rune'
  | 'phantom_pierce_rune'
  | 'eternal_overcharge_rune'
  | 'cataclysm_rune'
  | 'immortal_bastion_rune'
  | 'arcane_tempest_rune'
  | 'abyssal_reaper_rune';

export type CampfireFloorAction =
  | 'rest'
  | 'upgrade'
  | 'socket_rune'
  | 'take_consumable';

export type CampfireActionKind =
  | CampfireFloorAction
  | 'swap_row'
  | 'reincarnation_stone';

export type ExpeditionNodeType =
  | 'battle'
  | 'elite'
  | 'campfire'
  | 'merchant'
  | 'rune_forge'
  | 'event'
  | 'mid_boss'
  | 'late_boss'
  | 'boss';

export interface ChampionExpeditionConfig {
  totalStages: number;
  midBossStage?: number;
  lateBossStage?: number;
  startingGold: number;
  drawPerTurn: number;
  initialHandSize: number;
  maxHandSize: number;
  safeZoneChancePct: number;
  eliteChancePct: number;
  eventChancePct: number;
  campfireHealPct: number;
}

export interface ExpeditionTimelineEntry {
  stage: number;
  nodeType: ExpeditionNodeType;
  label: string;
  status: 'cleared' | 'current' | 'upcoming';
}

export interface ExpeditionPathChoice {
  id: string;
  lane: 'left' | 'center' | 'right';
  nodeType: ExpeditionNodeType;
  title: string;
  subtitle: string;
  dangerLevel: 'safe' | 'normal' | 'high' | 'boss';
  rewardHint: string;
}

export type ChampionItemId =
  | 'potion_crimson'
  | 'elixir_mana'
  | 'scroll_haste'
  | 'talisman_aegis'
  | 'vial_venom'
  | 'orb_cleanse'
  | 'bomb_inferno'
  | 'draught_fury'
  | 'scroll_frostnova'
  | 'elixir_regen'
  | 'smoke_veil'
  | 'horn_rally'
  | 'phoenix_feather';

export interface ChampionInventoryItem {
  itemId: ChampionItemId;
  quantity: number;
}

export interface ExpeditionMerchantOffer {
  id: string;
  kind: 'card' | 'rune' | 'item' | 'passive' | 'heal' | 'remove_card';
  title: string;
  description: string;
  price: number;
  cardId?: string;
  runeId?: ChampionRuneId;
  itemId?: ChampionItemId;
  passiveId?: string;
  healPct?: number;
  unlimited?: boolean;
  soldToSeats?: string[];
}

export interface ExpeditionEventChoice {
  id: string;
  label: string;
  hint: string;
}

export interface ExpeditionActiveEvent {
  id: string;
  title: string;
  description: string;
  choices: ExpeditionEventChoice[];
  resolvedBySeats?: Record<string, string>;
}

export interface ExpeditionStageStats {
  stage: number;
  nodeType: ExpeditionNodeType;
  roundsTaken: number;
  enemiesDefeated: number;
  cardsPlayed: number;
  totalDamageDealt: number;
  highestHit: number;
  totalBlockGained: number;
  totalHealingDone: number;
  damageBySeats: Record<string, number>;
  blockBySeats: Record<string, number>;
  healBySeats: Record<string, number>;
}

export interface ExpeditionBossPreview {
  stage: number;
  name: string;
  rarity?: CardRarity;
  artUrl?: string;
  title?: string;
  maxHp?: number;
}

export type ChampionEquipmentCategory = 'attack' | 'magic' | 'defense';

export type ChampionEquipmentTier = 'common' | 'rare' | 'epic' | 'legendary';

export type ChampionEquipmentPassiveType =
  | 'execute_low_hp'
  | 'giant_slayer'
  | 'first_hit_burst'
  | 'crit_cleave'
  | 'true_damage_proc'
  | 'pierce_frontline'
  | 'burn_on_hit'
  | 'frost_on_spell'
  | 'poison_on_hit'
  | 'bleed_on_crit'
  | 'mark_on_hit'
  | 'vulnerable_on_hit'
  | 'silence_on_spell'
  | 'spell_echo'
  | 'shield_on_spell'
  | 'mana_on_kill'
  | 'heal_on_kill'
  | 'lifeline_shield'
  | 'guardian_revive'
  | 'party_aura'
  | 'gold_hunter'
  | 'berserk_low_hp'
  | 'anti_lifesteal';

export interface ChampionEquipmentStats {
  attackPct?: number;
  magicPct?: number;
  defensePct?: number;
  maxHpFlat?: number;
  armorFlat?: number;
  magicResistFlat?: number;
  critChancePct?: number;
  critDamagePct?: number;
  lifestealPct?: number;
  spellVampPct?: number;
  armorPenPct?: number;
  magicPenPct?: number;
  damageReductionPct?: number;
  startBlockFlat?: number;
  thornsPct?: number;
  bonusEnergy?: number;
  bonusEssencePerTurn?: number;
  bonusDrawFirstTurn?: number;
  hpRegenPctPerTurn?: number;
  grievousWoundsPct?: number;
}

export interface ChampionEquipmentPassive {
  id: string;
  type: ChampionEquipmentPassiveType;
  name: string;
  value: number;
  description: string;
}

export interface ChampionEquipmentItem {
  id: string;
  name: string;
  category: ChampionEquipmentCategory;
  tier: ChampionEquipmentTier;
  price: number;
  color: string;
  shortTag: string;
  iconUrl?: string;
  stats: ChampionEquipmentStats;
  uniquePassive?: ChampionEquipmentPassive;
  recipeIds?: string[];
  combineCost?: number;
}

export interface AppliedGearStatsSnapshot {
  maxHpFlat: number;
  armorFlat: number;
  magicResistFlat: number;
  critChancePct: number;
  critDamagePct: number;
  lifestealPct: number;
  bonusEnergy: number;
}

export interface ExpeditionRewardState {
  goldGained: number;
  cardChoices: string[];
  runeChoices: ChampionRuneId[];
  passiveChoices: string[];
  droppedItemIds?: ChampionItemId[];
  gearChoices?: string[];
  droppedGearIds?: string[];
  claimedCardBySeats: Record<string, string>;
  claimedRuneBySeats: Record<string, ChampionRuneId>;
  claimedPassiveBySeats: Record<string, string>;
  claimedGearBySeats?: Record<string, string>;
  stageStats?: ExpeditionStageStats;
}

export interface ChampionExpeditionRunState {
  totalStages: number;
  currentStage: number;
  currentNodeType: ExpeditionNodeType;
  config: ChampionExpeditionConfig;
  timeline: ExpeditionTimelineEntry[];
  pathChoices: ExpeditionPathChoice[];
  reward?: ExpeditionRewardState;
  merchantOffers: ExpeditionMerchantOffer[];
  forgeRunes: ChampionRuneId[];
  campfireConsumableId?: ChampionItemId;
  forgeUsedBySeats?: Record<string, true>;
  activeEvent?: ExpeditionActiveEvent;
  readyToProceedSeats?: Record<string, true>;
  pendingAmbushElite?: boolean;
  checkpointStage?: number;
  checkpointNodeType?: ExpeditionNodeType;
  checkpointUsed?: boolean;
  reincarnationNotice?: {
    stage: number;
    remaining: number;
    triggeredAt: number;
  };
  lastStageStats?: ExpeditionStageStats;
  bossPreviews?: {
    midBoss?: ExpeditionBossPreview;
    lateBoss?: ExpeditionBossPreview;
    finalBoss?: ExpeditionBossPreview;
  };
}
export type ChampionCardTarget =
  | 'single_enemy'
  | 'front_enemy'
  | 'enemy_front_row'
  | 'enemy_back_row'
  | 'enemy_chosen_row'
  | 'all_enemies'
  | 'self'
  | 'single_ally'
  | 'all_allies';

export type ChampionStatusKind =
  | 'poisoned'
  | 'burning'
  | 'frozen'
  | 'stunned'
  | 'bleeding'
  | 'weakened'
  | 'blessed'
  | 'cursed'
  | 'vulnerable'
  | 'shielded'
  | 'thorns'
  | 'regen'
  | 'enraged'
  | 'silenced'
  | 'marked'
  | 'stealth'
  | 'taunt';

export interface ChampionSkillCard {
  id: string;
  name: string;
  category: ChampionCardCategory;
  energyCost: number;
  target: ChampionCardTarget;
  damageType?: ChampionDamageType;
  damageFormula?: string;
  magicDamageFormula?: string;
  convertMagicToPhysical?: boolean;
  isPowerCard?: boolean;
  blockFormula?: string;
  healFormula?: string;
  drawCards?: number;
  gainEnergy?: number;
  applyStatus?: ChampionStatusKind;
  statusDuration?: number;
  pierceFrontRow?: boolean;
  copiesInDeck?: number;
  description: string;
  artUrl?: string;
  artPositionX?: number;
  artPositionY?: number;
  artScale?: number;
  vfxPresetId?: string;
  costType?: ChampionCostType;
  isXCost?: boolean;
  comboColor?: ChampionComboColor;
  comboValue?: number;
  burnAfterPlay?: boolean;
  gainEssence?: number;
  gainSelfPoison?: number;
  upgradeLevel?: number;
  runes?: ChampionRuneId[];
  sourceChampionName?: string;
}

export interface ChampionArtFrame {
  x?: number;
  y?: number;
  scale?: number;
}

export interface ChampionRageUltimate {
  /** Toggle whether this champion can use Rage Ultimate in battle (default true) */
  enabled?: boolean;
  name: string;
  tagline?: string;
  description: string;
  rageCost: number;
  cooldownRounds: number;
  damageType: ChampionDamageType;
  powerMultiplier: number;
  target: 'all_enemies' | 'single_enemy' | 'all_allies';
  applyStatus?: ChampionStatusKind;
  statusDuration?: number;
  healPct?: number;
  shieldPct?: number;
  vfxPresetId?: string;
  cutinArtUrl?: string;
}

export interface ChampionUltimateCinematicEvent {
  seq: number;
  seatId: string;
  championName: string;
  artUrl?: string;
  element?: ElementType;
  ultimateName: string;
  tagline: string;
  damageType: ChampionDamageType;
  /** True when 2 heroes combine full Rage into a Team Synthesis Duet Ultimate */
  isSynthesis?: boolean;
  partnerName?: string;
  partnerArtUrl?: string;
  createdAt: number;
}

export interface ChampionBossPhaseEvent {
  seq: number;
  bossName: string;
  phase: number;
  maxPhases: number;
  createdAt: number;
}

export type ChampionBattlePingKind = 'focus_boss' | 'need_heal' | 'hold_ult';

export interface ChampionBattlePingEvent {
  seq: number;
  seatId: string;
  playerName: string;
  championName: string;
  kind: ChampionBattlePingKind;
  label: string;
  createdAt: number;
}

export interface ChampionOverride {
  enabled?: boolean;
  role?: ChampionRole;
  subRole?: ChampionRole;
  maxHp?: number;
  armor?: number;
  magicResist?: number;
  physicalAttack?: number;
  magicPower?: number;
  maxEnergy?: number;
  attackBonusPct?: number;
  defenseBonusPct?: number;
  critChancePct?: number;
  lifestealPct?: number;
  preferredRow?: ChampionRow;
  allowRowSwap?: boolean;
  passiveName?: string;
  passiveDesc?: string;
  customArtUrl?: string;
  pixelSpriteId?: string;
  /** Combat distance style: melee (dash to enemy & strike) vs ranged (cast/shoot from formation) */
  attackRange?: 'melee' | 'ranged';
  skillCardArtOverrides?: Record<string, string>;
  skillCardArtFrames?: Record<string, ChampionArtFrame>;
  skillCardVfxOverrides?: Record<string, string>;
  skillCards?: ChampionSkillCard[];
  /** Dedicated Rage Ultimate (separate from Power Card: uses Rage points + Cooldown + Cinematic Cut-in) */
  rageUltimate?: ChampionRageUltimate;
}
  

export interface ResolvedChampion {
  cardId: string;
  factionId: string;
  factionName: string;
  factionEmblemUrl?: string;
  name: string;
  rarity: ChampionRarity;
  role: ChampionRole;
  subRole?: ChampionRole;
  element: ElementType;
  originalRow: RowSlot;
  preferredRow: ChampionRow;
  allowRowSwap: boolean;
  maxHp: number;
  armor: number;
  magicResist: number;
  physicalAttack: number;
  magicPower: number;
  maxEnergy: number;
  power: number;
  attackBonusPct: number;
  defenseBonusPct: number;
  critChancePct: number;
  critMultiplier: number;
  lifestealPct: number;
  combatPowerScore: number;
  powerCardId: string;
  artUrl?: string;
  pixelSpriteId?: string;
  attackRange?: 'melee' | 'ranged';
  description: string;
  lore?: string;
  passiveName: string;
  passiveDesc: string;
  skillCards: ChampionSkillCard[];
  rageUltimate: ChampionRageUltimate;
  isCustomized: boolean;
  enabled: boolean;
}

export interface ChampionEnemyIntent {
  kind: 'attack' | 'aoe_attack' | 'defend' | 'buff' | 'debuff';
  label: string;
  value: number;
  formula?: string;
  pierceFrontRow?: boolean;
  pierceShieldPct?: number;
  buffDamagePct?: number;
  statusKind?: ChampionStatusKind;
  statusDuration?: number;
}

export interface ChampionEnemyTemplate {
  id: string;
  cardId?: string;
  name: string;
  title?: string;
  rarity?: CardRarity;
  element?: ElementType;
  row: ChampionRow;
  maxHp: number;
  armor: number;
  magicResist?: number;
  artUrl?: string;
  pixelSpriteId?: string;
  attackRange?: 'melee' | 'ranged';
  isBoss?: boolean;
  intentPattern: ChampionEnemyIntent[];
  description?: string;
}

export interface ChampionEncounterWave {
  waveNumber: number;
  name: string;
  enemies: ChampionEnemyTemplate[];
}

export interface ChampionEncounter {
  id: string;
  name: string;
  difficulty: 'normal' | 'hard' | 'nightmare';
  description: string;
  factionId?: string;
  category?: 'faction' | 'raid_boss' | 'custom';
  emblemUrl?: string;
  isAutoGenerated?: boolean;
  battleBgUrl?: string;
  /** Optional 2.5D Battle Arena preset/custom ID */
  battleArenaId?: string;
  waves: ChampionEncounterWave[];
  expeditionConfig?: ChampionExpeditionConfig;
  midBossTemplate?: ChampionEnemyTemplate;
  lateBossTemplate?: ChampionEnemyTemplate;
  finalBossTemplate?: ChampionEnemyTemplate;
}

export type PixelSpriteKind = 'hero' | 'enemy' | 'boss' | 'prop' | 'tileset';

export type PixelSpriteAnimKey =
  | 'down'
  | 'left'
  | 'right'
  | 'up'
  | 'idle_down'
  | 'idle_left'
  | 'idle_right'
  | 'idle_up'
  | 'idle'
  | 'battle_idle'
  | 'battle_run'
  | 'battle_attack'
  | 'battle_skill'
  | 'battle_buff'
  | 'battle_hit'
  | 'battle_dead'
  | 'battle_victory';

export interface PixelSpriteDirAnim {
  /** Ordered 0-based cell indices from the sprite sheet grid (row * cols + col) */
  frames: number[];
  /** Mirror horizontally for this direction (e.g. Left mirroring Right) */
  flipX?: boolean;
  /** Optional per-direction FPS override */
  fps?: number;
  /** Optional extra sprite sheet PNG specifically for this direction (e.g. 5x2 supplement sheet) */
  url?: string;
  cols?: number;
  rows?: number;
  frameWidth?: number;
  frameHeight?: number;
}

export interface PixelSpriteAsset {
  id: string;
  name: string;
  kind: PixelSpriteKind;
  /** Main Exploration / Dungeon sprite sheet */
  url: string;
  frameWidth: number;
  frameHeight: number;
  cols: number;
  rows: number;
  fps: number;
  /** Dedicated Main Battle sprite sheet (shared across Idle/Attack/Skill/Buff/Hit/Dead) */
  battleUrl?: string;
  battleFrameWidth?: number;
  battleFrameHeight?: number;
  battleCols?: number;
  battleRows?: number;
  dirRows?: { down: number; left: number; right: number; up: number };
  /** Dynamic VFX-Studio-style per-direction & battle frame sequences & horizontal flip settings */
  dirAnims?: Partial<Record<PixelSpriteAnimKey, PixelSpriteDirAnim>>;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
}

export type BattleArenaAtmosphere =
  | 'none'
  | 'embers'
  | 'snow'
  | 'void_motes'
  | 'mist'
  | 'petals';

export type BattleArenaFloorPattern =
  | 'stone_grid'
  | 'runic_circle'
  | 'hex_tiles'
  | 'clean';

export interface BattleArenaConfig {
  id: string;
  name: string;
  /** Optional sky / backdrop panoramic image URL */
  backdropUrl?: string;
  /** Optional midground parallax layer (ruins, trees, pillars) */
  midgroundUrl?: string;
  /** Optional custom tiled floor texture image URL (rendered in CSS 3D perspective) */
  floorTextureUrl?: string;
  /** Horizon height % from top (default 46, range 28..70) */
  horizonPct?: number;
  /** 3D floor tilt angle in degrees (default 58, range 35..74) */
  floorTiltDeg?: number;
  /** Parallax intensity 0..100 (default 35) */
  parallaxStrength?: number;
  /** Character 2.5D vertical tilt angle in degrees (-18..18, default 0) */
  characterTiltDeg?: number;
  /** Arena-wide character scale multiplier (0.55..1.45, default 1) */
  characterScale?: number;
  /** Vertical placement offset of formation on the 2.5D floor in px (-60..60, default 0) */
  characterOffsetY?: number;
  /** Back-row vertical depth offset in px (-45..15, default -14) */
  backRowOffsetY?: number;
  /** Back-row depth scale multiplier (0.7..1.05, default 0.9) */
  backRowScale?: number;
  /** Horizontal center gap between Ally Frontline and Enemy Frontline in px (0..120, default 20) */
  centerGapPx?: number;
  /** Sky gradient top & bottom colors */
  skyTopColor: string;
  skyBottomColor: string;
  /** Floor primary color & tile/grid accent color */
  floorPrimaryColor: string;
  floorGridColor: string;
  /** Horizon atmospheric glow color */
  horizonGlowColor: string;
  /** Atmospheric floating particle effect */
  atmosphere: BattleArenaAtmosphere;
  /** Procedural floor pattern when no floor texture is used (or overlay) */
  floorPattern?: BattleArenaFloorPattern;
  /** Vignette strength 0..1 */
  vignetteOpacity?: number;
  /** Camera angle preset: classic side 2.5D vs Over-the-Shoulder behind-player Boss camera */
  cameraMode?: 'side_25d' | 'boss_ots';
  /** Automatically switch to Boss OTS behind-player camera during Boss fights (default true) */
  bossOtsAuto?: boolean;
  /** Enable cinematic letterbox + camera pull-back intro on Boss fights (default true) */
  bossOtsCameraPullback?: boolean;
  /** Boss cutscene presentation style: Dark Souls fog gate, Octopath HD-2D spotlight, or Metaphor slash */
  bossCutsceneStyle?: 'dark_souls' | 'octopath' | 'metaphor';
  /** Boss scale multiplier in OTS Boss camera mode (1.15..2.2, default 1.65) */
  bossOtsBossScale?: number;
  /** Foreground hero scale multiplier in OTS Boss camera mode (0.9..1.7, default 1.28) */
  bossOtsHeroScale?: number;
}

export interface ChampionsConfig {
  version: string;
  updatedAt: number;
  defaultBattleBgUrl?: string;
  /** Global toggle to enable or disable Rage Ultimate across Champions mode (default true) */
  enableRageUltimate?: boolean;
  defaultBattleArenaId?: string;
  battleArenas?: BattleArenaConfig[];
  defaultCategoryArtUrls?: Partial<Record<ChampionCardCategory, string>>;
  pixelSprites?: PixelSpriteAsset[];
  dungeonPoiSprites?: Partial<Record<DungeonPoiKind, string>>;
  customEquipment?: ChampionEquipmentItem[];
  championOverrides: Record<string, ChampionOverride>;
  customCards: ChampionSkillCard[];
  encounters: ChampionEncounter[];
}

export interface ChampionStatusInstance {
  kind: ChampionStatusKind;
  duration: number;
}

export interface ChampionPlayerState {
  seatId: string;
  playerName: string;
  isHost: boolean;
  connected: boolean;
  /** Latest measured network round-trip ping in milliseconds */
  pingMs?: number;
  championCardId: string;
  championName: string;
  factionName: string;
  rarity: ChampionRarity;
  role: ChampionRole;
  subRole?: ChampionRole;
  element: ElementType;
  artUrl?: string;
  pixelSpriteId?: string;
  attackRange?: 'melee' | 'ranged';
  row: ChampionRow;
  allowRowSwap: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  magicResist: number;
  physicalAttack: number;
  magicPower: number;
  block: number;
  energy: number;
  maxEnergy: number;
  attackBonusPct: number;
  defenseBonusPct: number;
  critChancePct: number;
  critMultiplier: number;
  lifestealPct: number;
  ready: boolean;
  endTurnReady: boolean;
  downed: boolean;
  deckCardIds: string[];
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  burnedPile?: string[];
  statuses: ChampionStatusInstance[];
  gold: number;
  essence: number;
  poisonStacks: number;
  /** Rage gauge (0..maxRage) for dedicated Rage Ultimate (separate from Power Card) */
  rage?: number;
  maxRage?: number;
  /** Remaining rounds before Rage Ultimate can be cast again */
  ultimateCooldown?: number;
  rageUltimate?: ChampionRageUltimate;
  comboColor: ChampionComboColor | null;
  comboPoints: number;
  runPassiveIds: string[];
  passiveName?: string;
  passiveDesc?: string;
  runeInventory?: ChampionRuneId[];
  items?: ChampionInventoryItem[];
  equippedGearIds?: string[];
  gearInventoryIds?: string[];
  vaultKeys?: number;
  appliedGearStats?: AppliedGearStatsSnapshot;
  campfireActionDone?: boolean;
  campfireUsedActions?: CampfireFloorAction[];
  lastActionText?: string;
}

export interface ChampionEnemyInstance {
  instanceId: string;
  templateId: string;
  name: string;
  title?: string;
  rarity?: CardRarity;
  row: ChampionRow;
  hp: number;
  maxHp: number;
  armor: number;
  magicResist?: number;
  block: number;
  artUrl?: string;
  pixelSpriteId?: string;
  attackRange?: 'melee' | 'ranged';
  isBoss?: boolean;
  defeated: boolean;
  intentIndex: number;
  intent: ChampionEnemyIntent;
  intentPattern: ChampionEnemyIntent[];
  statuses: ChampionStatusInstance[];
  damageBuffPct?: number;
  bossPhase?: number;
  maxBossPhases?: number;
  /** Octopath-style Break Shield Points (0 => BROKEN: Stunned +50% DMG taken) */
  breakShield?: number;
  maxBreakShield?: number;
  breakWeaknesses?: ChampionDamageType[];
  brokenRounds?: number;
  equippedGearIds?: string[];
  chargingSkill?: {
    name: string;
    damage: number;
    pierceShieldPct: number;
  };
  lastActionText?: string;
}

export interface ChampionCombatLogEntry {
  id: string;
  round: number;
  wave: number;
  text: string;
  kind: 'action' | 'enemy' | 'system' | 'wave' | 'status';
}

export type ChampionVfxKind =
  | 'slash'
  | 'ultimate'
  | 'spell'
  | 'shield'
  | 'heal'
  | 'buff'
  | 'enemy_attack'
  | 'enemy_aoe'
  | 'enemy_buff';

export interface ChampionCombatVfxEvent {
  id: string;
  seq: number;
  actorSide: 'hero' | 'enemy';
  actorId: string;
  targetSide: 'hero' | 'enemy';
  targetIds: string[];
  kind: ChampionVfxKind;
  vfxPresetId?: string;
  label: string;
  isUltimate?: boolean;
  isCrit?: boolean;
  damageType?: ChampionDamageType;
  element?: ElementType;
  value?: number;
  statusApplied?: ChampionStatusKind;
  createdAt: number;
}

export type DungeonDirection = 'down' | 'left' | 'right' | 'up';

/** Single-char tile code for ultra-compact network serialization:
 *  '#' = void/solid rock, 'W' = dungeon wall, '.' = floor, 'C' = corridor, 'D' = doorway
 */
export type DungeonTileCode = '#' | 'W' | '.' | 'C' | 'D';

export type DungeonBiome = 'gothic' | 'lovecraft' | 'frost' | 'cosmic' | 'crimson';

export type DungeonPoiKind =
  | 'campfire'
  | 'merchant'
  | 'rune_forge'
  | 'event'
  | 'chest'
  | 'secret_vault'
  | 'healing_fountain'
  | 'cursed_shrine'
  | 'wandering_anvil'
  | 'exit_portal'
  | 'boss_altar';

export type DungeonTrapKind = 'spike' | 'alarm' | 'poison_vent';

export interface DungeonTrapState {
  id: string;
  kind: DungeonTrapKind;
  x: number;
  y: number;
  triggered: boolean;
  disarmed?: boolean;
  triggeredAt?: number;
}

export interface DungeonRoomRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  kind: 'start' | 'combat' | 'poi' | 'exit';
}

export interface DungeonPoiState {
  id: string;
  kind: DungeonPoiKind;
  x: number;
  y: number;
  label: string;
  pixelSpriteId?: string;
  openedBySeats?: Record<string, true>;
  consumed?: boolean;
}

export type DungeonEnemyArchetype =
  | 'erratic_prowler'
  | 'sentry_sweeper'
  | 'ambush_lurker'
  | 'flanker_scout'
  | 'boss_warden';

export interface DungeonEnemyPackState {
  id: string;
  name: string;
  title?: string;
  artUrl?: string;
  pixelSpriteId?: string;
  isElite?: boolean;
  isBoss?: boolean;
  patrolArchetype?: DungeonEnemyArchetype;
  nodeType: ExpeditionNodeType;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  facingAngle: number;
  visionRange: number;
  visionHalfAngle: number;
  state: 'patrol' | 'alert' | 'chasing' | 'cleared';
  alertPct: number;
  targetSeatId?: string;
  waypoints: Array<{ x: number; y: number }>;
  waypointIndex: number;
}

export interface DungeonPlayerAvatar {
  seatId: string;
  playerName: string;
  championName: string;
  role: ChampionRole;
  artUrl?: string;
  pixelSpriteId?: string;
  x: number;
  y: number;
  dir: DungeonDirection;
  moving: boolean;
  sneaking: boolean;
  slowed?: boolean;
  dashing?: boolean;
  dashCooldownMs?: number;
  distractCooldownMs?: number;
  activePoiId?: string;
  activePoiKind?: DungeonPoiKind;
  atPortal?: boolean;
}

export interface DungeonEncounterPull {
  packId: string;
  enemyName: string;
  caughtSeatId: string;
  caughtPlayerName: string;
  mode: 'caught' | 'ambush' | 'normal' | 'boss';
  caughtReason?: 'behind' | 'lunge' | 'unseen';
  /** True when 2+ sneaking teammates ambush together (-2 Boss Break Shield + Vulnerable & Marked!) */
  dualBackstab?: boolean;
  triggeredAt: number;
}

export interface DungeonDistractionPing {
  id: string;
  x: number;
  y: number;
  createdAt: number;
}

export interface DungeonFloorState {
  floorNumber: number;
  totalFloors: number;
  nodeType: ExpeditionNodeType;
  biome?: DungeonBiome;
  seed: number;
  width: number;
  height: number;
  /** Length = width * height, characters from DungeonTileCode */
  tiles: string;
  /** Length = width * height, '0' hidden, '1' revealed */
  revealed: string;
  rooms: DungeonRoomRect[];
  pois: DungeonPoiState[];
  traps?: DungeonTrapState[];
  torches?: Array<{ x: number; y: number }>;
  distractions?: DungeonDistractionPing[];
  enemyPacks: DungeonEnemyPackState[];
  players: Record<string, DungeonPlayerAvatar>;
  portalReadySeats?: Record<string, true>;
  encounterPull?: DungeonEncounterPull;
  activeBattlePackId?: string;
  activeAmbushMode?: 'caught' | 'ambush' | 'normal' | 'boss';
}

export interface DungeonTickPayload {
  floorNumber: number;
  serverTime: number;
  players: Record<
    string,
    {
      x: number;
      y: number;
      dir: DungeonDirection;
      moving: boolean;
      sneaking: boolean;
      slowed?: boolean;
      dashing?: boolean;
      dashCooldownMs?: number;
      distractCooldownMs?: number;
      activePoiId?: string;
      activePoiKind?: DungeonPoiKind;
      atPortal?: boolean;
    }
  >;
  enemies: Array<{
    id: string;
    x: number;
    y: number;
    facingAngle: number;
    state: DungeonEnemyPackState['state'];
    alertPct: number;
    targetSeatId?: string;
  }>;
  /** Newly revealed tile indices since last tick (incremental Fog of War) */
  newlyRevealed?: number[];
  triggeredTrapIds?: string[];
  distractions?: DungeonDistractionPing[];
  portalReadySeats?: Record<string, true>;
  encounterPull?: DungeonEncounterPull;
}

export type ChampionRoomPhase =
  | 'lobby'
  | 'dungeon_explore'
  | 'battle'
  | 'path_select'
  | 'reward'
  | 'campfire'
  | 'merchant'
  | 'rune_forge'
  | 'event'
  | 'victory'
  | 'defeat';

export interface ChampionRoomState {
  roomCode: string;
  phase: ChampionRoomPhase;
  hostSeatId: string;
  encounterId: string;
  encounterName: string;
  battleBgUrl?: string;
  battleArena?: BattleArenaConfig;
  waveIndex: number;
  totalWaves: number;
  round: number;
  players: Record<string, ChampionPlayerState>;
  playerOrder: string[];
  enemies: ChampionEnemyInstance[];
  cardCatalog: Record<string, ChampionSkillCard>;
  combatLog: ChampionCombatLogEntry[];
  vfxEvents?: ChampionCombatVfxEvent[];
  expedition?: ChampionExpeditionRunState;
  dungeon?: DungeonFloorState;
  pixelSprites?: PixelSpriteAsset[];
  customEquipment?: ChampionEquipmentItem[];
  ascensionLevel?: number;
  turnTimerSeconds?: number;
  turnDeadlineAt?: number;
  spectatorCount?: number;
  viewerSeatId: string;
  updatedAt: number;
}

export interface PublicChampionRoomListing {
  roomId: string;
  roomCode: string;
  hostName: string;
  encounterName: string;
  playerCount: number;
  maxClients: number;
  phase: ChampionRoomPhase;
  hasPassword?: boolean;
  allowSpectate?: boolean;
  ascensionLevel?: number;
}

export interface ChampionsSoloSaveSnapshot {
  version: 1;
  savedAt: number;
  encounterId: string;
  encounterName: string;
  ascensionLevel: number;
  phase: ChampionRoomPhase;
  expedition: ChampionExpeditionRunState;
  player: ChampionPlayerState;
  cardCatalog: Record<string, ChampionSkillCard>;
}

export interface ChampionEmoteBroadcast {
  id: string;
  seatId: string;
  senderName: string;
  championName: string;
  emoteId: string;
  text: string;
  timestamp: number;
}

export type VaultCardRarity = CardRarity;
