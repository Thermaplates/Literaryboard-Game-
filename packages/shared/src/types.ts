export type ElementType =
  | 'fire'
  | 'steel'
  | 'shadow'
  | 'void'
  | 'flesh'
  | 'arcane'
  | 'frost'
  | 'storm'
  | 'blood'
  | 'aether'
  | 'nature'
  | 'venom'
  | 'clockwork'
  | 'psychic'
  | 'earth'
  | 'water'
  | 'wind'
  | 'sound'
  | 'gravity'
  | 'chaos';

export const ELEMENT_TYPES: readonly ElementType[] = [
  'fire',
  'steel',
  'shadow',
  'void',
  'flesh',
  'arcane',
  'frost',
  'storm',
  'blood',
  'aether',
  'nature',
  'venom',
  'clockwork',
  'psychic',
  'earth',
  'water',
  'wind',
  'sound',
  'gravity',
  'chaos',
];

export const PLAYER_RANK_TIERS = [
  { id: 'novice', label: 'novice', minWins: 0, color: '#D9D9D9' },
  { id: 'scribe', label: 'scribe', minWins: 5, color: '#86EFAC' },
  { id: 'warden', label: 'warden', minWins: 15, color: '#67E8F9' },
  { id: 'vanguard', label: 'vanguard', minWins: 30, color: '#FACC15' },
  { id: 'ascendant', label: 'ascendant', minWins: 60, color: '#FB923C' },
  { id: 'archon', label: 'archon', minWins: 120, color: '#C4B5FD' },
  { id: 'eternal', label: 'eternal', minWins: 250, color: '#FDE68A' },
] as const;

export type PlayerRankId = (typeof PLAYER_RANK_TIERS)[number]['id'];

export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type RowSlot = 'front' | 'back' | 'any';
export type BoardRowKey = 'front' | 'back';
export type CardType = 'unit' | 'weather';

export type LeaderEffectType =
  | 'buff_front_all'
  | 'buff_back_all'
  | 'damage_top_clear'
  | 'lightning_aoe_storm'
  | 'bloodmoon_berserk'
  | 'revive_graveyard_buff'
  | 'eclipse_drain_all'
  | 'shield_tp_bastion'
  | 'imperial_decree_draw'
  | 'void_scorch_oblivion'
  | 'abomination_clone_plague'
  | 'astra_lock_bounty'
  | 'nusantara_garuda_rally';

export type CardEffectType =
  | 'none'
  | 'buff_row_all'
  | 'buff_row_top'
  | 'damage_enemy_top'
  | 'damage_choose'
  | 'move_enemy_row'
  | 'engine_neighbor'
  | 'spy_draw'
  | 'lock_unit'
  | 'purify_row'
  | 'scorch_highest'
  | 'execute_choose'
  | 'shield_row_all'
  | 'boost_per_element'
  | 'boost_per_tag'
  | 'damage_row_all'
  | 'drain_choose'
  | 'engine_damage'
  | 'stabilize_row'
  | 'mark_bounty'
  | 'summon_graveyard'
  | 'summon_any_graveyard'
  | 'summon_deck'
  | 'summon_faction_card'
  | 'clone_self'
  | 'grant_tp_row'
  | 'swap_power_choose'
  | 'steal_buff_choose'
  | 'berserk_self'
  | 'banish_choose'
  | 'steal_hand_card'
  | 'seize_unit_choose'
  | 'curse_transform'
  | 'consume_ally_choose'
  | 'devour_hand_choose'
  | 'cosmic_nova'
  | 'cosmic_ascend'
  | 'destroy_enemy_row'
  | 'cleaner_row_execute'
  | 'chronobreak'
  | 'clockwork_overdrive'
  | 'alchemical_transmute'
  | 'lock_row_all'
  | 'swap_ally_row'
  | 'push_enemy_row'
  | 'piercing_row_scorch'
  | 'siphon_ally_to_one'
  | 'sunclair'
  | 'shuten_mass_execute'
  | 'zugo_boneeater'
  | 'summon_kraken'
  | 'plunder_weak_to_deck'
  | 'hunter_mark_shot'
  | 'judgement_banish'
  | 'nullify_eternal_loop'
  | 'weather_frost'
  | 'weather_rally'
  | 'weather_corrosion'
  | 'weather_eclipse'
  | 'weather_bloodmoon'
  | 'weather_storm'
  | 'weather_clear';

export type OrderEffectType =
  | 'none'
  | 'damage_enemy'
  | 'buff_ally'
  | 'armor_self'
  | 'grant_tp_ally'
  | 'clone_self'
  | 'last_stand_scorch'
  | 'temporal_stasis'
  | 'execute_enemy'
  | 'execute_aether_all';

export type DeathwishEffectType =
  | 'none'
  | 'buff_neighbors'
  | 'damage_enemy_top'
  | 'draw_card'
  | 'summon_graveyard'
  | 'grant_tp_neighbors';

export interface LeaderDefinition {
  id: string;
  name: string;
  skillName: string;
  scope: 'match' | 'round';
  effect: LeaderEffectType;
  effectValue: number;
  artImageUrl?: string;
  skillSfxUrl?: string;
  description: string;
}

export interface ExtraCardSkill {
  effect: CardEffectType;
  effectValue: number;
}

export interface CardDefinition {
  id: string;
  name: string;
  type: CardType;
  row: RowSlot;
  power: number;
  element: ElementType;
  effect: CardEffectType;
  effectValue: number;
  extraSkills?: ExtraCardSkill[];
  orderEffect?: OrderEffectType;
  orderValue?: number;
  deathwishEffect?: DeathwishEffectType;
  deathwishValue?: number;
  rarity?: CardRarity;
  armor?: number;
  shield?: boolean;
  resilient?: boolean;
  immune?: boolean;
  overloadImmune?: boolean;
  chronoImmune?: boolean;
  immortal?: boolean;
  repeatOrder?: boolean;
  adaptive?: boolean;
  chaosMode?: boolean;
  resilientRoundsLeft?: number;
  undyingOnce?: boolean;
  zugoUndying?: boolean;
  evadeToDeckOnce?: boolean;
  executeResist?: number;
  taunt?: boolean;
  tempPower?: number;
  ritualOnly?: boolean;
  infinitePower?: boolean;
  conquestOnly?: boolean;
  rareDropChance?: number;
  oncePerMatch?: boolean;
  maxUsesPerMatch?: number;
  tags?: string[];
  artImageUrl?: string;
  borderImageUrl?: string;
  vfxPresetId?: string;
  playSfxUrl?: string;
  orderSfxUrl?: string;
  deathwishSfxUrl?: string;
  description: string;
  lore?: string;
}

export type FactionEditionId = 'classic' | 'issue_1';

export interface FactionEditionMeta {
  id: FactionEditionId;
  badge: string;
  label: string;
  subtitle: string;
  accentColor: string;
}

export const FACTION_EDITIONS: Record<FactionEditionId, FactionEditionMeta> = {
  classic: {
    id: 'classic',
    badge: 'CLASSIC',
    label: 'Classic Edition',
    subtitle: 'Faksi Literatur & Mitologi Klasik',
    accentColor: '#D4A351',
  },
  issue_1: {
    id: 'issue_1',
    badge: 'ISSUE #1',
    label: 'Issue #1 — The Another Continent Where Nightmares Come Alive',
    subtitle: 'Edisi Ekspansi: Rondina & Legion of Knights',
    accentColor: '#F43F5E',
  },
};

export function getFactionEdition(
  faction?: Pick<FactionDefinition, 'id' | 'edition'> | null
): FactionEditionId {
  if (!faction) return 'classic';
  if (faction.edition === 'issue_1' || faction.edition === 'classic') {
    return faction.edition;
  }
  if (
    faction.id === 'faction_rondina' ||
    faction.id === 'faction_legion_knights'
  ) {
    return 'issue_1';
  }
  return 'classic';
}

export type RelicId =
  | 'eternal_ink'
  | 'chrono_bell'
  | 'blood_seal'
  | 'aether_mirror'
  | 'quill_of_fate'
  | 'abyss_grimoire';

export interface RelicDefinition {
  id: RelicId;
  name: string;
  badge: string;
  color: string;
  description: string;
}

export interface FactionDefinition {
  id: string;
  authorName: string;
  universeTitle: string;
  edition?: FactionEditionId;
  description: string;
  themeColor: string;
  accentColor: string;
  defaultBorderImageUrl?: string;
  cardBackImageUrl?: string;
  bannerImageUrl?: string;
  emblemImageUrl?: string;
  bgmUrl?: string;
  leader: LeaderDefinition;
  cards: CardDefinition[];
}

export type ArenaId =
  | 'neutral'
  | 'front_boost'
  | 'back_boost'
  | 'underdog'
  | 'abyssal_library'
  | 'blood_eclipse'
  | 'clockwork_citadel'
  | 'celestial_shrine';

export interface ArenaDefinition {
  id: ArenaId;
  name: string;
  description: string;
}

export type WeatherType =
  | 'frost'
  | 'rally'
  | 'corrosion'
  | 'eclipse'
  | 'bloodmoon'
  | 'storm';

export interface RowWeatherState {
  type: WeatherType;
  turnsLeft: number | null;
}

export type PhantomClaim = 'strong' | 'light';
export type PresetId = 'classic' | 'tactical' | 'custom';
export type BotDifficulty = 'casual' | 'tactical';
export type GameMode = 'duel' | 'conquest';
export type ConquestLayoutMode = 'compact_ring' | 'dual_ring' | 'hybrid_ring';

export type TerritoryPassiveType =
  | 'armor_first'
  | 'extra_draw'
  | 'starting_bonus'
  | 'link_boost'
  | 'weather_shield'
  | 'spy_bounty';

export type EnvironmentEventType =
  | 'clear_skies'
  | 'blizzard'
  | 'tempest'
  | 'rally_season'
  | 'plague_mist'
  | 'grand_eclipse'
  | 'goblin_raid';

export type TechCardId =
  | 'steal_enemy_card'
  | 'wildcard_recruit'
  | 'royal_armor'
  | 'extra_supply'
  | 'resonance_amp'
  | 'capital_shield'
  | 'sabotage_strike'
  | 'goblin_hunter';

export type TechBranchId = 'military' | 'defense' | 'arcana';

export interface TechStatDelta {
  flatRoundBonus?: number;
  firstUnitPower?: number;
  firstFrontPower?: number;
  firstBackPower?: number;
  firstUnitArmor?: number;
  firstUnitShield?: boolean;
  firstBackOverloadImmune?: boolean;
  defenderExtra?: number;
  linkExtra?: number;
  extraRoundDraw?: number;
  goblinBonusDmg?: number;
  weatherImmunity?: boolean;
  bonusTechPoints?: number;
}

export interface AggregatedTechStats {
  flatRoundBonus: number;
  firstUnitPower: number;
  firstFrontPower: number;
  firstBackPower: number;
  firstUnitArmor: number;
  firstUnitShield: boolean;
  firstBackOverloadImmune: boolean;
  defenderExtra: number;
  linkExtra: number;
  extraRoundDraw: number;
  goblinBonusDmg: number;
  weatherImmunity: boolean;
}

export interface FactionTechNode {
  id: string;
  branch: TechBranchId;
  tier: 1 | 2 | 3;
  cost: number;
  requires?: string;
  name: string;
  description: string;
  stats: TechStatDelta;
}

export interface EventTechStatEntry {
  id: string;
  round: number;
  eventType: EnvironmentEventType | string;
  eventName: string;
  title: string;
  summary: string;
  enhanced: boolean;
  stats: TechStatDelta;
}

export type BossAttackAbility =
  | 'damage_strongest'
  | 'infiltrate_npc'
  | 'corrosion_front'
  | 'drain_all';

export type CustomEventEffectKind =
  | 'none'
  | 'weather_front_frost'
  | 'weather_back_storm'
  | 'weather_front_rally'
  | 'weather_front_corrosion'
  | 'weather_back_eclipse'
  | 'weather_front_bloodmoon'
  | 'boss_raid'
  | 'global_buff'
  | 'global_damage'
  | 'extra_draw_all'
  | 'spawn_npc_all';

export interface BossDefinition {
  id: string;
  name: string;
  title: string;
  element: ElementType;
  artImageUrl?: string;
  sfxUrl?: string;
  baseHp: number;
  threatBase: number;
  threatPerCycle: number;
  raidDamage: number;
  attackAbility: BossAttackAbility;
  spoilsBuff: number;
  spawnNpcId?: string;
  description: string;
  enabled: boolean;
}

export interface CustomEventReward {
  title: string;
  summary: string;
  stats: TechStatDelta;
}

export interface CustomEventDefinition {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  weight: number;
  effectKind: CustomEventEffectKind;
  effectValue?: number;
  bossId?: string;
  npcId?: string;
  sfxUrl?: string;
  baseReward: CustomEventReward;
  enhancedReward: CustomEventReward;
}

export type ConquestEndingKenBurns =
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'static';

export interface ConquestEndingSlide {
  id: string;
  artUrl?: string;
  captionTitle?: string;
  speaker?: string;
  text: string;
  voiceUrl?: string;
  kenBurns?: ConquestEndingKenBurns;
}

export interface ConquestFactionEnding {
  factionId: string;
  title: string;
  subtitle?: string;
  bgmUrl?: string;
  bgmVolume?: number;
  voiceVolume?: number;
  slides: ConquestEndingSlide[];
}

export interface ConquestSettings {
  defaultMaxRounds: number;
  neutralTerritoriesCount: number;
  voteSeconds: number;
  techDraftSeconds: number;
  defenderBonus: number;
  goblinEnabled: boolean;
  goblinBaseHp: number;
  goblinThreatBase: number;
  goblinRaidDamage: number;
  techTreeEnabled?: boolean;
  enabledEvents: EnvironmentEventType[];
  enabledTechs: TechCardId[];
  enabledLayouts: ConquestLayoutMode[];
  defaultLayout: ConquestLayoutMode;
  customBosses?: BossDefinition[];
  customNpcs?: CardDefinition[];
  customEvents?: CustomEventDefinition[];
  customMap?: CustomConquestMap;
  factionEndings?: Record<string, ConquestFactionEnding>;
}

export interface CustomConquestTerritory {
  id: string;
  kind?: CustomConquestTerritoryKind;
  factionId?: string;
  name: string;
  regionLabel: string;
  x: number;
  y: number;
  arena: ArenaId;
  passive: TerritoryPassiveType;
  passiveLabel: string;
  passiveDesc: string;
  colorHint: string;
  bgmUrl?: string;
}

export type CustomConquestTerritoryKind = 'capital' | 'neutral' | 'auto';

export interface CustomConquestMap {
  enabled: boolean;
  backgroundImageUrl: string;
  showTerritoryLabels?: boolean;
  territories: CustomConquestTerritory[];
}

export interface TerritoryNode {
  id: string;
  kind?: CustomConquestTerritoryKind;
  factionId?: string;
  name: string;
  regionLabel: string;
  x: number;
  y: number;
  arena: ArenaId;
  passive: TerritoryPassiveType;
  passiveLabel: string;
  passiveDesc: string;
  colorHint: string;
  bgmUrl?: string;
  ownerSeatId: string | null;
  isCapitalOf: string | null;
}

export interface DiplomacyMessage {
  id: string;
  seatId: string;
  senderName: string;
  text: string;
  targetTerritoryId?: string;
  timestamp: number;
}

export interface GoblinRaidState {
  active: boolean;
  bossHp: number;
  maxHp: number;
  threatScore: number;
  raidDamage: number;
  damageBySeat: Record<string, number>;
  lastVictimSeatId: string | null;
  defeated: boolean;
  spoilsWinnerSeatId: string | null;
  bossId?: string;
  bossName?: string;
  bossTitle?: string;
  bossElement?: ElementType;
  bossArtUrl?: string;
  bossSfxUrl?: string;
  attackAbility?: BossAttackAbility;
  threatPerCycle?: number;
  spoilsBuff?: number;
  spawnNpcId?: string;
}

export interface TechChoiceOption {
  id: TechCardId;
  name: string;
  description: string;
  badge: string;
}

export interface ConquestState {
  settings: ConquestSettings;
  territories: TerritoryNode[];
  votes: Record<string, string>;
  coalitionVotes: Record<string, string>;
  coalitionTargetSeatId: string | null;
  coalitionClaimedBy: string[];
  diplomacyLog: DiplomacyMessage[];
  contestedTerritoryId: string | null;
  defenderSeatId: string | null;
  defenderBonusApplied: boolean;
  environmentEvent: {
    id?: string;
    type: EnvironmentEventType | string;
    name: string;
    description: string;
    effectKind?: CustomEventEffectKind;
    effectValue?: number;
    sfxUrl?: string;
    baseReward?: CustomEventReward;
    enhancedReward?: CustomEventReward;
  } | null;
  goblinRaid: GoblinRaidState | null;
  techOffers: Record<string, TechChoiceOption[]>;
  techPicked: Record<string, TechCardId | null>;
  activeTechBuffs: Record<string, TechCardId[]>;
  eliminatedSeats: string[];
  turnCycleCount: number;
  firstUnitPlayedThisRound: Record<string, boolean>;
  techPoints?: Record<string, number>;
  unlockedTechNodes?: Record<string, string[]>;
  eventTechStats?: Record<string, EventTechStatEntry[]>;
  firstFrontPlayedThisRound?: Record<string, boolean>;
  firstBackPlayedThisRound?: Record<string, boolean>;
  cardSharesUsedThisRound?: Record<string, number>;
  cardShareHistory?: CardShareRecord[];
  gold?: Record<string, number>;
  shopRoundBonus?: Record<string, number>;
  shopPendingFortress?: Record<string, number>;
  shopTomeBoughtThisRound?: Record<string, boolean>;
}

export type ShopItemId =
  | 'supply_draw'
  | 'mercenary_recruit'
  | 'war_banner'
  | 'iron_fortress'
  | 'tech_tome'
  | 'refresh_share'
  | 'goblin_bomb'
  | 'weather_ward';

export interface ShopItemDefinition {
  id: ShopItemId;
  name: string;
  cost: number;
  badge: string;
  description: string;
  battleOnly?: boolean;
  oncePerRound?: boolean;
}

export interface BuyShopItemPayload {
  itemId: ShopItemId;
}

export interface CardShareRecord {
  id: string;
  round: number;
  fromSeatId: string;
  toSeatId: string;
  cardId: string;
  timestamp: number;
}

export interface MechanicsConfig {
  overload: boolean;
  scars: boolean;
  phantom: boolean;
  overclock: boolean;
  link: boolean;
}

export type CosmicAnomalyId =
  | 'supernova_flux'
  | 'abyssal_singularity'
  | 'blood_eclipse_tide'
  | 'chrono_dilation'
  | 'chaos_rift'
  | 'titanic_gravity';

export interface CosmicAnomalyDefinition {
  id: CosmicAnomalyId;
  name: string;
  badge: string;
  color: string;
  description: string;
}

export interface RoomConfig {
  maxSeats: number;
  preset: PresetId;
  mechanics: MechanicsConfig;
  vsBot: boolean;
  botDifficulty?: BotDifficulty;
  mode?: GameMode;
  maxRounds?: number;
  allOfOne?: boolean;
  enableThereIsNoGod?: boolean;
  bannedCardIds?: string[];
  isPractice?: boolean;
  practiceCustomDeck?: string[];
  forcedWeather?: WeatherType | null;
  forcedCosmicAnomaly?: CosmicAnomalyId | null;
  forcedEnvironmentEvent?: string | null;
}

export type GamePhase =
  | 'lobby'
  | 'ban_draft'
  | 'mulligan'
  | 'council_vote'
  | 'playing'
  | 'round_summary'
  | 'tech_draft'
  | 'match_over';

export interface BanDraftState {
  picks: Record<string, string | null>;
  confirmedSeats: string[];
  maxBansPerPlayer: number;
}

export interface CardInstance {
  uid: string;
  cardId: string;
}

export interface BonusEntry {
  label: string;
  delta: number;
}

export interface BoardCard {
  uid: string;
  cardId: string;
  factionId: string;
  ownerSeatId: string;
  faceDown: boolean;
  claim: PhantomClaim | null;
  power: number;
  element: ElementType;
  armor?: number;
  shield?: boolean;
  resilient?: boolean;
  immune?: boolean;
  overloadImmune?: boolean;
  chronoImmune?: boolean;
  immortal?: boolean;
  repeatOrder?: boolean;
  adaptive?: boolean;
  chaosMode?: boolean;
  resilientRoundsLeft?: number;
  undyingOnce?: boolean;
  undyingUsed?: boolean;
  zugoUndying?: boolean;
  reviveCount?: number;
  evadeToDeckOnce?: boolean;
  evadedOnce?: boolean;
  executeResistLeft?: number;
  hunterMarked?: boolean;
  taunt?: boolean;
  tempPower?: number;
  absorbedHitsValue?: number;
  infinitePower?: boolean;
  locked?: boolean;
  orderReady?: boolean;
  orderUsed?: boolean;
  cloneOrderUsed?: boolean;
  bounty?: boolean;
  deathwishTriggered?: boolean;
  isClone?: boolean;
  permanentBonus: number;
  revealBonus: number;
  bonusHistory: BonusEntry[];
}

export interface HiddenBoardCard {
  uid: string;
  ownerSeatId: string;
  faceDown: true;
  hidden: true;
  claim: PhantomClaim;
}

export type VisibleBoardCard = BoardCard & { hidden?: false };
export type ClientBoardCard = VisibleBoardCard | HiddenBoardCard;

export interface SeatBoardState<TCard = BoardCard> {
  front: TCard[];
  back: TCard[];
  weather: Record<BoardRowKey, RowWeatherState | null>;
  scars: Record<BoardRowKey, ElementType | null>;
}

export interface ServerPlayerState {
  seatId: string;
  sessionId: string | null;
  name: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
  factionId: string;
  leaderUsedInMatch: boolean;
  leaderUsedThisRound: boolean;
  gems: number;
  passed: boolean;
  hand: CardInstance[];
  deck: CardInstance[];
  discardPile: CardInstance[];
  discardCount: number;
  banishedPile?: CardInstance[];
  banishedCount?: number;
  mulliganSwapsLeft: number;
  mulliganDone: boolean;
  mulliganBlacklistedCardIds?: string[];
  phantomUsedThisRound: boolean;
  overclockUsedInMatch: boolean;
  overclockActiveThisTurn: boolean;
  actionsRemainingThisTurn: number;
  chronoDebt: number;
  roundContinueReady: boolean;
  forfeited?: boolean;
  helenaAwaitingDimitri?: boolean;
  activeRelic?: RelicId | null;
  relicChoices?: RelicId[];
  relicUsedThisRound?: boolean;
  evadedCardIds?: string[];
}

export interface ClientPlayerState {
  seatId: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
  factionId: string;
  leaderUsedInMatch: boolean;
  leaderUsedThisRound: boolean;
  gems: number;
  passed: boolean;
  hand?: CardInstance[];
  handCount: number;
  deckCount: number;
  deckPreview?: CardInstance[];
  discardPile?: CardInstance[];
  discardCount: number;
  banishedPile?: CardInstance[];
  banishedCount?: number;
  mulliganSwapsLeft: number;
  mulliganDone: boolean;
  phantomUsedThisRound: boolean;
  overclockUsedInMatch: boolean;
  overclockActiveThisTurn: boolean;
  actionsRemainingThisTurn: number;
  chronoDebt: number;
  roundContinueReady: boolean;
  forfeited?: boolean;
  helenaAwaitingDimitri?: boolean;
  activeRelic?: RelicId | null;
  relicChoices?: RelicId[];
  relicUsedThisRound?: boolean;
  evadedCardIds?: string[];
}

export interface RevealedPhantomInfo {
  uid: string;
  ownerSeatId: string;
  cardId: string;
  factionId: string;
  row: BoardRowKey;
  claim: PhantomClaim;
}

export interface RoundHistoryEntry {
  round: number;
  arena: ArenaId;
  scores: Record<string, number>;
  winnerSeatId: string | 'draw';
  nullifiedBySeatId?: string | null;
  revealedPhantoms: RevealedPhantomInfo[];
  nextScars: Record<string, Record<BoardRowKey, ElementType | null>>;
}

export interface EternalLoopState {
  active: boolean;
  triggeredBySeatId: string;
  triggeredRound: number;
  loopCycleCount: number;
  nullRitualMode: 'all_of_one' | 'conquest_lords';
  requiredApexCount: number;
  collectedApexCardIds: string[];
  collectedApexFactionIds: string[];
  nullReady: boolean;
  resolvedByNullSeatId?: string | null;
}

export type GameEventKind =
  | 'play_card'
  | 'play_phantom'
  | 'leader_skill'
  | 'overclock'
  | 'order_skill'
  | 'deathwish'
  | 'bounty_claim'
  | 'challenge_win'
  | 'challenge_fail'
  | 'weather_tick'
  | 'engine_tick'
  | 'pass'
  | 'auto_pass'
  | 'round_end'
  | 'council_vote'
  | 'env_event'
  | 'goblin_raid'
  | 'tech_pick'
  | 'territory_capture'
  | 'lord_eliminated'
  | 'card_share'
  | 'shop_buy'
  | 'eternal_loop'
  | 'null_summon'
  | 'system';

export interface GameEvent {
  id: string;
  timestamp: number;
  actorSeatId: string;
  targetSeatId?: string;
  kind: GameEventKind;
  title: string;
  subtitle: string;
  secretSubtitle?: string;
  cardId?: string;
  highlightCardUid?: string;
  targetRow?: {
    seatId: string;
    row: BoardRowKey;
  };
}

export interface ChronoTimelineSnapshot {
  turn: number;
  round: number;
  board: Record<string, SeatBoardState<BoardCard>>;
}

export interface ServerGameState {
  config: RoomConfig;
  roomCode: string;
  phase: GamePhase;
  round: number;
  arena: ArenaId;
  turnOrder: string[];
  activeSeatId: string | null;
  firstTurnSeatId: string | null;
  players: Record<string, ServerPlayerState>;
  board: Record<string, SeatBoardState<BoardCard>>;
  factionsSnapshot: Record<string, FactionDefinition>;
  sharedZones: BoardCard[];
  roundHistory: RoundHistoryEntry[];
  actionLog: GameEvent[];
  winnerSeatId: string | 'draw' | null;
  phaseDeadline: number | null;
  lastEvent: GameEvent | null;
  cosmicAnomaly?: CosmicAnomalyId | null;
  thereIsNoGodUsedInMatch?: boolean;
  thereIsNoGodDroppedInMatch?: boolean;
  usedOncePerMatchIds?: string[];
  cardUseCounts?: Record<string, number>;
  lastPlayedUnitUidBySeat?: Record<string, string>;
  chronoTimeline?: ChronoTimelineSnapshot[];
  eternalLoop?: EternalLoopState | null;
  banDraft?: BanDraftState | null;
  matchStartTime?: number;
  roundStartTime?: number;
  conquest?: ConquestState;
}

export interface ClientGameState {
  config: RoomConfig;
  roomCode: string;
  phase: GamePhase;
  round: number;
  arena: ArenaId;
  turnOrder: string[];
  activeSeatId: string | null;
  firstTurnSeatId: string | null;
  players: Record<string, ClientPlayerState>;
  board: Record<string, SeatBoardState<ClientBoardCard>>;
  factionsSnapshot: Record<string, FactionDefinition>;
  sharedZones: ClientBoardCard[];
  roundHistory: RoundHistoryEntry[];
  actionLog: GameEvent[];
  winnerSeatId: string | 'draw' | null;
  phaseDeadline: number | null;
  lastEvent: GameEvent | null;
  cosmicAnomaly?: CosmicAnomalyId | null;
  thereIsNoGodUsedInMatch?: boolean;
  thereIsNoGodDroppedInMatch?: boolean;
  usedOncePerMatchIds?: string[];
  cardUseCounts?: Record<string, number>;
  lastPlayedUnitUidBySeat?: Record<string, string>;
  eternalLoop?: EternalLoopState | null;
  banDraft?: BanDraftState | null;
  matchStartTime?: number;
  roundStartTime?: number;
  viewerSeatId: string;
  conquest?: ConquestState;
}

export type ClientMessageType =
  | 'SET_FACTION'
  | 'SET_CONFIG'
  | 'TOGGLE_READY'
  | 'BAN_SUBMIT'
  | 'MULLIGAN_SWAP'
  | 'MULLIGAN_CONFIRM'
  | 'PLAY_CARD'
  | 'PASS'
  | 'USE_LEADER_SKILL'
  | 'ACTIVATE_OVERCLOCK'
  | 'ACTIVATE_ORDER'
  | 'CHALLENGE_PHANTOM'
  | 'SUMMON_NULL'
  | 'SEND_EMOTE'
  | 'CAST_VOTE'
  | 'SEND_DIPLOMACY'
  | 'MARK_COALITION'
  | 'PICK_TECH'
  | 'UNLOCK_TECH_NODE'
  | 'SHARE_CARD'
  | 'BUY_SHOP_ITEM'
  | 'KICK_PLAYER'
  | 'FORFEIT_LEAVE'
  | 'PING'
  | 'ROUND_CONTINUE'
  | 'REMATCH'
  | 'RETURN_TO_LOBBY';

export interface KickPlayerPayload {
  targetSeatId: string;
}

export interface ShareCardPayload {
  cardUid: string;
  targetSeatId: string;
}

export interface EmotePayload {
  emoteId: string;
  text: string;
}

export interface EmoteBroadcast {
  id: string;
  seatId: string;
  senderName: string;
  emoteId: string;
  text: string;
  timestamp: number;
}

export interface ActivateOrderPayload {
  cardUid: string;
  targetCardUid?: string;
  targetUnitSeatId?: string;
  targetGoblin?: boolean;
}

export interface PlayCardPayload {
  cardUid: string;
  targetSeatId?: string;
  targetRow: BoardRowKey;
  targetCardUid?: string;
  targetUnitSeatId?: string;
  targetUnitRow?: BoardRowKey;
  targetGoblin?: boolean;
  chosenCardUid?: string;
  chosenCardId?: string;
  chosenSourceSeatId?: string;
  faceDown?: boolean;
  claim?: PhantomClaim;
}

export interface ChallengePhantomPayload {
  targetSeatId: string;
  cardUid: string;
}

export interface SummonNullPayload {
  targetRow?: BoardRowKey;
}

export interface BanSubmitPayload {
  cardId: string | null;
  confirm?: boolean;
}

export interface SetConfigPayload {
  preset?: PresetId;
  mechanics?: MechanicsConfig;
  botDifficulty?: BotDifficulty;
  mode?: GameMode;
  maxSeats?: number;
  maxRounds?: number;
  allOfOne?: boolean;
  enableThereIsNoGod?: boolean;
  bannedCardIds?: string[];
  isPractice?: boolean;
  practiceCustomDeck?: string[];
  forcedWeather?: WeatherType | null;
  forcedCosmicAnomaly?: CosmicAnomalyId | null;
  forcedEnvironmentEvent?: string | null;
}

export interface UnitScoreBreakdown {
  uid: string;
  isHidden: boolean;
  basePower: number;
  bonus: number;
  arenaBonus: number;
  weatherBonus: number;
  linkBonus: number;
  overloadPenalty: number;
  floorClamped: boolean;
  subtotal: number;
  total: number;
  isLinked: boolean;
  isResonant?: boolean;
  chainLabel?: string;
  isOverloaded: boolean;
  isInfinite?: boolean;
}

export interface RowScoreBreakdown {
  units: Record<string, UnitScoreBreakdown>;
  rawTotal: number;
  total: number;
  overloadTriggered: boolean;
  overloadedUid: string | null;
  overloadThreshold: number;
  hasInfinite?: boolean;
}

export interface FactionTelemetry {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number; // percentage 0 - 100
}

export interface HighestScoreRecord {
  score: number;
  seatId: string;
  factionId: string;
  round: number;
  timestamp: number;
}

export interface ServerTelemetry {
  totalMatches: number;
  totalRounds: number;
  avgRoundDurationSec: number;
  avgMatchDurationSec: number;
  factions: Record<string, FactionTelemetry>;
  bannedCards: Record<string, number>;
  playedCards: Record<string, number>;
  modes: {
    duel: number;
    conquest: number;
    allOfOne: number;
  };
  highestRoundScore: HighestScoreRecord | null;
  lastUpdated: number;
}

export type BalanceStatus = 'buff' | 'nerf' | 'adjust';

export interface BalanceHistoryEntry {
  id: string;
  timestamp: number;
  factionId: string;
  factionName: string;
  entityType: 'faction' | 'card';
  entityId: string;
  entityName: string;
  status: BalanceStatus;
  summary: string;
  details: string[];
}

export interface FactionBalanceStatus {
  factionId: string;
  status: BalanceStatus;
  summary: string;
  timestamp: number;
}

export interface UiSettings {
  homeHeroBgUrl?: string;
  homeCreateCardBgUrl?: string;
  homeJoinCardBgUrl?: string;
  homeSandboxCardBgUrl?: string;
  homePuzzleCardBgUrl?: string;
  homeQuickStartBgUrl?: string;
  lobbyBgUrl?: string;
  elementLogoUrls?: Partial<Record<ElementType, string>>;
  rankBadgeUrls?: Partial<Record<PlayerRankId, string>>;
}

export const DEFAULT_UI_SETTINGS: UiSettings = {};

/** Fallback lucide icon name per rank tier, used when no custom badge is uploaded. */
export const RANK_FALLBACK_ICONS: Record<PlayerRankId, string> = {
  novice: 'feather',
  scribe: 'book-open',
  warden: 'book-marked',
  vanguard: 'pen-tool',
  ascendant: 'sparkles',
  archon: 'crown',
  eternal: 'infinity',
};

const UI_IMAGE_KEYS: Array<keyof UiSettings> = [
  'homeHeroBgUrl',
  'homeCreateCardBgUrl',
  'homeJoinCardBgUrl',
  'homeSandboxCardBgUrl',
  'homePuzzleCardBgUrl',
  'homeQuickStartBgUrl',
  'lobbyBgUrl',
];

function sanitizeImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return undefined;
}

export function sanitizeUiSettings(raw: unknown): UiSettings {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const cleaned: UiSettings = {};
  for (const key of UI_IMAGE_KEYS) {
    const valid = sanitizeImageUrl(obj[key]);
    if (valid) {
      cleaned[key] = valid;
    }
  }
  const rawElementLogos = obj.elementLogoUrls;
  if (rawElementLogos && typeof rawElementLogos === 'object') {
    const elementLogoUrls: NonNullable<UiSettings['elementLogoUrls']> = {};
    for (const element of ELEMENT_TYPES) {
      const valid = sanitizeImageUrl(
        (rawElementLogos as Record<string, unknown>)[element]
      );
      if (valid) elementLogoUrls[element] = valid;
    }
    if (Object.keys(elementLogoUrls).length > 0) {
      cleaned.elementLogoUrls = elementLogoUrls;
    }
  }
  const rawRankBadges = obj.rankBadgeUrls;
  if (rawRankBadges && typeof rawRankBadges === 'object') {
    const rankBadgeUrls: NonNullable<UiSettings['rankBadgeUrls']> = {};
    for (const tier of PLAYER_RANK_TIERS) {
      const valid = sanitizeImageUrl(
        (rawRankBadges as Record<string, unknown>)[tier.id]
      );
      if (valid) rankBadgeUrls[tier.id] = valid;
    }
    if (Object.keys(rankBadgeUrls).length > 0) {
      cleaned.rankBadgeUrls = rankBadgeUrls;
    }
  }
  return cleaned;
}

export type PatchNoteCategory = 'new' | 'buff' | 'nerf' | 'adjust';

export interface PatchNoteItem {
  category: PatchNoteCategory;
  target: string;
  summary: string;
}

export interface PatchNoteEntry {
  id: string;
  patchNumber: number;
  version: string;
  title: string;
  summary: string;
  publishedAt: string;
  items: PatchNoteItem[];
}
