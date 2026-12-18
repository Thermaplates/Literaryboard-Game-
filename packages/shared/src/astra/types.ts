export type AstraAttributeKey = 'STR' | 'AGI' | 'VIT' | 'INT' | 'WIS' | 'CHA' | 'LCK';

export type AstraAttributes = Record<AstraAttributeKey, number>;

export type AstraDieSides = 4 | 6 | 8 | 10 | 12 | 20 | 100;

export type AstraSkillRank = 'untrained' | 'novice' | 'adept' | 'expert' | 'master';

export type AstraSkillCategory = 'physical' | 'combat' | 'knowledge' | 'social' | 'survival';

export type AstraSuccessDegree =
  | 'critical_failure'
  | 'failure'
  | 'partial_failure'
  | 'success'
  | 'great_success'
  | 'critical_success';  

export type AstraCampaignRole = 'owner' | 'gm' | 'co_gm' | 'player' | 'spectator';

export type AstraCampaignMode = 'solo' | 'multiplayer' | 'traditional' | 'hybrid' | 'sandbox';

export type AstraRulesetPresetId =
  | 'astra_core'
  | 'tactical_fantasy'
  | 'narrative_adventure'
  | 'high_magic'
  | 'low_fantasy'
  | 'fully_custom';

export type AstraStatusEffectId =
  | 'poisoned'
  | 'burning'
  | 'frozen'
  | 'stunned'
  | 'bleeding'
  | 'weakened'
  | 'silenced'
  | 'blessed'
  | 'cursed';

export type AstraDamageType =
  | 'physical'
  | 'slashing'
  | 'piercing'
  | 'bludgeoning'
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'poison'
  | 'holy'
  | 'shadow'
  | 'arcane';

export type AstraMagicSchool =
  | 'elemental'
  | 'arcane'
  | 'divine'
  | 'necromancy'
  | 'illusion'
  | 'summoning'
  | 'enchantment'
  | 'transmutation';

export type AstraItemCategory =
  | 'weapon'
  | 'armor'
  | 'shield'
  | 'accessory'
  | 'consumable'
  | 'material'
  | 'quest_item'
  | 'magical_item'
  | 'miscellaneous';

export type AstraItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type AstraRollMode = 'normal' | 'advantage' | 'disadvantage';

export type AstraRollVisibility = 'public' | 'gm_only';

export type AstraMovementMode = 'grid' | 'free';

export type AstraGridType = 'square' | 'hex';

export type AstraTokenVisibility = 'public' | 'hidden' | 'gm_only';

export type AstraQuestType =
  | 'main'
  | 'side'
  | 'investigation'
  | 'bounty'
  | 'exploration'
  | 'escort'
  | 'diplomacy'
  | 'survival';

export type AstraQuestStatus = 'active' | 'completed' | 'failed';

export type AstraCombatPhase =
  | 'IDLE'
  | 'PREPARING'
  | 'INITIATIVE'
  | 'ACTIVE'
  | 'RESOLVING'
  | 'COMPLETED'
  | 'CANCELLED';

export type AstraCombatActionType =
  | 'attack'
  | 'skill'
  | 'spell'
  | 'use_item'
  | 'dodge'
  | 'defend'
  | 'heal'
  | 'apply_status'
  | 'interact';

export type AstraBattleCardCategory = 'attack' | 'defend' | 'skill' | 'spell';

export type AstraBattleCardTarget =
  | 'single_enemy'
  | 'all_enemies'
  | 'self'
  | 'single_ally'
  | 'all_allies';

export interface AstraBattleCard {
  id: string;
  name: string;
  category: AstraBattleCardCategory;
  rarity: AstraItemRarity;
  energyCost: number;
  target: AstraBattleCardTarget;
  classId?: string;
  damageFormula?: string;
  blockFormula?: string;
  healFormula?: string;
  drawCards?: number;
  gainEnergy?: number;
  applyStatus?: string;
  damageType?: AstraDamageType;
  description: string;
  artUrl?: string;
}

export interface AstraBattleCardInstance {
  uid: string;
  cardId: string;
}

export interface AstraEnemyIntent {
  type: 'attack' | 'defend' | 'aoe_attack' | 'buff' | 'debuff';
  label: string;
  formula?: string;
  blockAmount?: number;
  applyStatus?: string;
  previewValue: number;
}

export interface AstraAttributeDef {
  key: AstraAttributeKey;
  abbr: string;
  name: string;
  description: string;
}

export interface AstraSkillDef {
  id: string;
  name: string;
  category: AstraSkillCategory;
  primaryAttribute: AstraAttributeKey;
  description: string;
  artUrl?: string;
}

export interface AstraRaceDef {
  id: string;
  name: string;
  summary: string;
  attributeModifiers: Partial<AstraAttributes>;
  baseSpeed: number;
  traits: string[];
  resistances: AstraDamageType[];
  artUrl?: string;
}

export interface AstraClassDef {
  id: string;
  name: string;
  summary: string;
  primaryAttributes: AstraAttributeKey[];
  startingSkills: string[];
  startingEquipmentIds: string[];
  startingSpellIds: string[];
  passiveAbility: string;
  artUrl?: string;
  activeAbility: {
    name: string;
    description: string;
    apCost: number;
    mpCost: number;
    formula: string;
    damageType?: AstraDamageType;
    artUrl?: string;
  };
}

export interface AstraOriginDef {
  id: string;
  name: string;
  region: string;
  factionId?: string;
  summary: string;
  bonusSkillId: string;
  startingRelicName: string;
  startingRelicDesc: string;
  artUrl?: string;
}

export interface AstraStatusEffectDef {
  id: string;
  name: string;
  description: string;
  defaultDuration: number;
  tickDamage: number;
  armorPenalty: number;
  attackModifier: number;
  blocksActions: boolean;
  blocksSpells: boolean;
  artUrl?: string;
}

export interface AstraActiveCondition {
  id: string;
  remainingRounds: number;
  source?: string;
}

export interface AstraItem {
  id: string;
  name: string;
  category: AstraItemCategory;
  rarity: AstraItemRarity;
  weight: number;
  durability: number;
  damageFormula?: string;
  damageType?: AstraDamageType;
  armorBonus?: number;
  healFormula?: string;
  manaRestore?: number;
  specialEffect?: string;
  artUrl?: string;
  quantity: number;
  equipped?: boolean;
}

export interface AstraSpell {
  id: string;
  name: string;
  description: string;
  school: AstraMagicSchool;
  manaCost: number;
  apCost: number;
  range: number;
  duration: string;
  targetType: 'single' | 'self' | 'area' | 'ally';
  damageFormula?: string;
  healFormula?: string;
  damageType?: AstraDamageType;
  applyStatus?: string;
  artUrl?: string;
}

export interface AstraDerivedStats {
  maxHp: number;
  maxMp: number;
  maxSp: number;
  armorRating: number;
  movementSpeed: number;
}

export interface AstraCharacter {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  portraitUrl: string;
  portraitColor: string;
  raceId: string;
  classId: string;
  subclass?: string;
  originId: string;
  background: string;
  biography: string;
  personality: string;
  level: number;
  experience: number;
  attributes: AstraAttributes;
  skills: Record<string, AstraSkillRank>;
  hp: number;
  mp: number;
  sp: number;
  derived: AstraDerivedStats;
  inventory: AstraItem[];
  spells: AstraSpell[];
  battleDeckIds?: string[];
  conditions: AstraActiveCondition[];
  createdAt: number;
  updatedAt: number;
}

export interface AstraCharacterDraft {
  name: string;
  portraitUrl?: string;
  portraitColor?: string;
  raceId: string;
  classId: string;
  originId: string;
  background: string;
  biography: string;
  personality: string;
  attributes: AstraAttributes;
  chosenSkills: string[];
  chosenEquipmentIds: string[];
}

export interface AstraCreatureTemplate {
  id: string;
  name: string;
  title: string;
  species: string;
  color: string;
  maxHp: number;
  armorRating: number;
  movementSpeed: number;
  agiModifier: number;
  attackFormula: string;
  damageType: AstraDamageType;
  abilities: string[];
  artUrl?: string;
}

export interface AstraRuleset {
  id: string;
  name: string;
  version: string;
  description: string;
  attributeMin: number;
  attributeMax: number;
  startingPointBudget: number;
  maxLevel: number;
  maxSkillRank: AstraSkillRank;
  actionPointsPerTurn: number;
  allowFreeInteractions: boolean;
  permadeath: boolean;
  deathSaveFailureLimit: number;
  hpFormula: string;
  mpFormula: string;
  spFormula: string;
  initiativeFormula: string;
  defaultDifficultyClasses: number[];
}

export interface AstraDiceTermResult {
  notation: string;
  sides: number;
  rolls: number[];
}

export interface AstraDiceRollRecord {
  id: string;
  campaignId: string;
  characterId?: string;
  actorId: string;
  actorName: string;
  formula: string;
  rolls: AstraDiceTermResult[];
  modifiers: number;
  total: number;
  naturalResult?: 'nat1' | 'nat20' | null;
  classification?: AstraSuccessDegree | null;
  dc?: number | null;
  label?: string;
  visibility: AstraRollVisibility;
  rulesetVersion: string;
  timestamp: number;
}

export interface AstraSkillCheckInput {
  campaignId: string;
  characterId?: string;
  actorId: string;
  actorName: string;
  attribute: AstraAttributeKey;
  attributeRank: number;
  skillId: string;
  skillName: string;
  skillRank: AstraSkillRank;
  dc: number;
  modifier: number;
  rollMode: AstraRollMode;
  visibility: AstraRollVisibility;
  rulesetVersion: string;
}

export interface AstraSkillCheckResult {
  success: boolean;
  total: number;
  dc: number;
  outcome: AstraSuccessDegree;
  details: {
    attributeDie: string;
    attributeRoll: number;
    attributeRollSecondary?: number;
    attributeBonus: number;
    skillDie: string;
    skillRoll: number;
    modifier: number;
    rollMode: AstraRollMode;
  };
  record: AstraDiceRollRecord;
}

export interface AstraToken {
  id: string;
  kind: 'character' | 'npc' | 'creature';
  characterId?: string;
  templateId?: string;
  ownerId: string;
  name: string;
  color: string;
  portraitUrl?: string;
  title?: string;
  species?: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  armorRating: number;
  movementSpeed: number;
  agiModifier: number;
  attackFormula: string;
  visibility: AstraTokenVisibility;
  conditions: AstraActiveCondition[];
}

export interface AstraMap {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  movementMode: AstraMovementMode;
  gridType: AstraGridType;
  gridCols: number;
  gridRows: number;
  fogCells: string[];
  tokens: AstraToken[];
}

export interface AstraCombatParticipant {
  tokenId: string;
  name: string;
  kind: 'character' | 'npc' | 'creature';
  side?: 'hero' | 'enemy';
  characterId?: string;
  ownerId: string;
  portraitUrl?: string;
  color?: string;
  hp?: number;
  maxHp?: number;
  armorRating?: number;
  block?: number;
  energy?: number;
  maxEnergy?: number;
  drawPile?: AstraBattleCardInstance[];
  hand?: AstraBattleCardInstance[];
  discardPile?: AstraBattleCardInstance[];
  intent?: AstraEnemyIntent | null;
  conditions?: AstraActiveCondition[];
  initiative: number;
  apRemaining: number;
  maxAp: number;
  movementUsedThisTurn: number;
  defending: boolean;
  dodging: boolean;
  downed: boolean;
  dead: boolean;
  deathSaveSuccesses: number;
  deathSaveFailures: number;
}

export interface AstraBattleEffectPopup {
  id: string;
  targetTokenId: string;
  text: string;
  kind: 'damage' | 'block' | 'heal' | 'status';
  timestamp: number;
}

export interface AstraCombatState {
  phase: AstraCombatPhase;
  round: number;
  activeIndex: number;
  battleBgUrl?: string;
  outcome?: 'ongoing' | 'victory' | 'defeat';
  lastEffects?: AstraBattleEffectPopup[];
  participants: AstraCombatParticipant[];
  startedAt: number | null;
}

export interface AstraQuestObjective {
  id: string;
  description: string;
  completed: boolean;
}

export interface AstraQuest {
  id: string;
  title: string;
  type: AstraQuestType;
  description: string;
  status: AstraQuestStatus;
  rewardSummary: string;
  objectives: AstraQuestObjective[];
  updatedAt: number;
}

export interface AstraWorldState {
  worldName: string;
  currentRegion: string;
  locationName: string;
  timeOfDay: string;
  weather: string;
  politicalState: string;
  economySummary: string;
}

export interface AstraNarrativeEntry {
  id: string;
  kind: 'narrative' | 'gm_announcement' | 'dice_roll' | 'combat' | 'system' | 'ooc';
  actorId: string;
  actorName: string;
  speaker?: string;
  content: string;
  roll?: AstraDiceRollRecord;
  skillCheck?: AstraSkillCheckResult;
  visibility: AstraRollVisibility;
  timestamp: number;
}

export interface AstraCampaignMember {
  playerId: string;
  name: string;
  role: AstraCampaignRole;
  online: boolean;
  joinedAt: number;
}

export interface AstraCheckpoint {
  id: string;
  label: string;
  createdBy: string;
  createdAt: number;
  characters: AstraCharacter[];
  world: AstraWorldState;
  quests: AstraQuest[];
  map: AstraMap;
  combat: AstraCombatState;
  ruleset: AstraRuleset;
}

export interface AstraCampaign {
  id: string;
  title: string;
  description: string;
  inviteCode: string;
  mode: AstraCampaignMode;
  ownerId: string;
  ruleset: AstraRuleset;
  members: AstraCampaignMember[];
  characters: AstraCharacter[];
  world: AstraWorldState;
  quests: AstraQuest[];
  map: AstraMap;
  combat: AstraCombatState;
  feed: AstraNarrativeEntry[];
  rollHistory: AstraDiceRollRecord[];
  gmNotes: string;
  checkpoints: AstraCheckpoint[];
  createdAt: number;
  updatedAt: number;
}

export interface AstraClientCampaignState {
  id: string;
  title: string;
  description: string;
  inviteCode: string;
  mode: AstraCampaignMode;
  ownerId: string;
  viewerId: string;
  viewerRole: AstraCampaignRole;
  ruleset: AstraRuleset;
  members: AstraCampaignMember[];
  characters: AstraCharacter[];
  world: AstraWorldState;
  quests: AstraQuest[];
  map: AstraMap;
  combat: AstraCombatState;
  feed: AstraNarrativeEntry[];
  rollHistory: AstraDiceRollRecord[];
  gmNotes?: string;
  checkpoints?: Array<{ id: string; label: string; createdBy: string; createdAt: number }>;
  createdAt: number;
  updatedAt: number;
}

export interface AstraCampaignSummary {
  id: string;
  title: string;
  description: string;
  inviteCode: string;
  mode: AstraCampaignMode;
  viewerRole: AstraCampaignRole;
  memberCount: number;
  characterCount: number;
  combatActive: boolean;
  rulesetName: string;
  updatedAt: number;
}

export interface AstraContentCatalog {
  version: string;
  updatedAt: number;
  defaultMapUrl: string;
  defaultBattleBgUrl?: string;
  defaultWorld: AstraWorldState;
  rulesets: AstraRuleset[];
  races: AstraRaceDef[];
  classes: AstraClassDef[];
  origins: AstraOriginDef[];
  skills: AstraSkillDef[];
  items: AstraItem[];
  spells: AstraSpell[];
  battleCards: AstraBattleCard[];
  creatures: AstraCreatureTemplate[];
  statusEffects: AstraStatusEffectDef[];
}

export interface AstraMapPing {
  id: string;
  x: number;
  y: number;
  actorName: string;
  color: string;
  timestamp: number;
}
