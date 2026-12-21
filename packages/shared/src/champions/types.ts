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
  | 'sanctuary_rune';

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
  skillCardArtOverrides?: Record<string, string>;
  skillCardArtFrames?: Record<string, ChampionArtFrame>;
  skillCardVfxOverrides?: Record<string, string>;
  skillCards?: ChampionSkillCard[];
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
  description: string;
  lore?: string;
  passiveName: string;
  passiveDesc: string;
  skillCards: ChampionSkillCard[];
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
  waves: ChampionEncounterWave[];
  expeditionConfig?: ChampionExpeditionConfig;
  midBossTemplate?: ChampionEnemyTemplate;
  lateBossTemplate?: ChampionEnemyTemplate;
  finalBossTemplate?: ChampionEnemyTemplate;
}

export interface ChampionsConfig {
  version: string;
  updatedAt: number;
  defaultBattleBgUrl?: string;
  defaultCategoryArtUrls?: Partial<Record<ChampionCardCategory, string>>;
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
  championCardId: string;
  championName: string;
  factionName: string;
  rarity: ChampionRarity;
  role: ChampionRole;
  subRole?: ChampionRole;
  element: ElementType;
  artUrl?: string;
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
  comboColor: ChampionComboColor | null;
  comboPoints: number;
  runPassiveIds: string[];
  passiveName?: string;
  passiveDesc?: string;
  runeInventory?: ChampionRuneId[];
  items?: ChampionInventoryItem[];
  equippedGearIds?: string[];
  gearInventoryIds?: string[];
  appliedGearStats?: AppliedGearStatsSnapshot;
  campfireActionDone?: boolean;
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
  isBoss?: boolean;
  defeated: boolean;
  intentIndex: number;
  intent: ChampionEnemyIntent;
  intentPattern: ChampionEnemyIntent[];
  statuses: ChampionStatusInstance[];
  damageBuffPct?: number;
  bossPhase?: number;
  maxBossPhases?: number;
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

export type ChampionRoomPhase =
  | 'lobby'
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
