import type {
  ChampionEquipmentCategory,
  ChampionEquipmentItem,
  ChampionEquipmentPassive,
  ChampionEquipmentPassiveType,
  ChampionEquipmentStats,
  ChampionEquipmentTier,
} from './types.js';

export const MAX_EQUIPPED_GEAR_SLOTS = 6;

const TIER_COLORS: Record<ChampionEquipmentTier, string> = {
  common: '#D6D3D1',
  rare: '#60A5FA',
  epic: '#C084FC',
  legendary: '#FACC15',
};

const mkPassive = (
  id: string,
  type: ChampionEquipmentPassiveType,
  name: string,
  value: number,
  description: string
): ChampionEquipmentPassive => ({
  id,
  type,
  name,
  value,
  description,
});

const TIER_PRICE_MULT: Record<ChampionEquipmentTier, number> = {
  common: 3.5,
  rare: 4.8,
  epic: 6.8,
  legendary: 9.5,
};

const scaleEquipmentPrice = (tier: ChampionEquipmentTier, basePrice: number): number =>
  Math.round((basePrice * TIER_PRICE_MULT[tier]) / 10) * 10;

const mkItem = (
  id: string,
  name: string,
  category: ChampionEquipmentCategory,
  tier: ChampionEquipmentTier,
  price: number,
  shortTag: string,
  stats: ChampionEquipmentStats,
  uniquePassive?: ChampionEquipmentPassive
): ChampionEquipmentItem => ({
  id,
  name,
  category,
  tier,
  price: scaleEquipmentPrice(tier, price),
  color: TIER_COLORS[tier],
  shortTag,
  stats,
  uniquePassive,
});

// ======================================================
// 70 ATTACK ITEMS (15 Common, 20 Rare, 20 Epic, 15 Legendary)
// ======================================================
const ATTACK_ITEMS: ChampionEquipmentItem[] = [
  // Common (15)
  mkItem('eq_atk_01', 'Iron Shortblade', 'attack', 'common', 55, 'ATK', { attackPct: 8 }),
  mkItem('eq_atk_02', 'Apprentice Dagger', 'attack', 'common', 55, 'CRIT', { attackPct: 5, critChancePct: 5 }),
  mkItem('eq_atk_03', 'Recruit Gauntlets', 'attack', 'common', 60, 'BRUISER', { attackPct: 6, maxHpFlat: 450 }),
  mkItem('eq_atk_04', 'Hunter Bow', 'attack', 'common', 60, 'PEN', { attackPct: 6, armorPenPct: 5 }),
  mkItem('eq_atk_05', 'Serrated Dirk', 'attack', 'common', 65, 'LETHAL', { attackPct: 7, armorPenPct: 6 }),
  mkItem('eq_atk_06', 'Raider Hatchet', 'attack', 'common', 65, 'LIFESTEAL', { attackPct: 6, lifestealPct: 4 }),
  mkItem('eq_atk_07', 'Bronze Pike', 'attack', 'common', 65, 'CRIT DMG', { attackPct: 6, critDamagePct: 10 }),
  mkItem('eq_atk_08', 'Swift Saber', 'attack', 'common', 70, 'TEMPO', { attackPct: 7, critChancePct: 4 }),
  mkItem('eq_atk_09', 'Sharpening Stone', 'attack', 'common', 70, 'ATK+', { attackPct: 10 }),
  mkItem('eq_atk_10', 'Bloodied Wristguard', 'attack', 'common', 70, 'VAMP', { attackPct: 5, lifestealPct: 5 }),
  mkItem('eq_atk_11', 'Scout Crossbow', 'attack', 'common', 75, 'PIERCE', { attackPct: 7, armorPenPct: 7 }),
  mkItem('eq_atk_12', 'Brass Knuckles', 'attack', 'common', 75, 'BRAWL', { attackPct: 8, maxHpFlat: 550 }),
  mkItem('eq_atk_13', 'Mercenary Claws', 'attack', 'common', 75, 'BLEED', { attackPct: 7, critChancePct: 5 }),
  mkItem('eq_atk_14', 'Oak Greatclub', 'attack', 'common', 80, 'HEAVY', { attackPct: 9, maxHpFlat: 600 }),
  mkItem('eq_atk_15', 'Rusty Halberd', 'attack', 'common', 80, 'REACH', { attackPct: 8, armorPenPct: 8 }),

  // Rare (20)
  mkItem('eq_atk_16', 'Steel Broadsword', 'attack', 'rare', 95, 'ATK+', { attackPct: 14, maxHpFlat: 600 }),
  mkItem('eq_atk_17', 'Keen Stiletto', 'attack', 'rare', 95, 'CRIT', { attackPct: 10, critChancePct: 10 }),
  mkItem('eq_atk_18', 'Vampiric Blade', 'attack', 'rare', 100, 'LIFESTEAL', { attackPct: 11, lifestealPct: 8 }),
  mkItem('eq_atk_19', 'Armor Piercer', 'attack', 'rare', 100, 'PEN', { attackPct: 11, armorPenPct: 14 }),
  mkItem('eq_atk_20', 'Crimson Greataxe', 'attack', 'rare', 105, 'EXECUTE', { attackPct: 13 }, mkPassive('pa_atk_20', 'execute_low_hp', 'Reaper Edge', 15, '+15% damage vs enemies below 35% HP.')),
  mkItem('eq_atk_21', 'Falcon Longbow', 'attack', 'rare', 105, 'PIERCE', { attackPct: 12, critChancePct: 7 }, mkPassive('pa_atk_21', 'pierce_frontline', 'Eagle Sight', 10, 'Attacks pierce frontline guards (+10% Armor Pen).')),
  mkItem('eq_atk_22', 'Duelist Rapier', 'attack', 'rare', 110, 'FIRST HIT', { attackPct: 12, critDamagePct: 18 }, mkPassive('pa_atk_22', 'first_hit_burst', 'Opening Lunge', 22, 'First attack each round deals +22% damage.')),
  mkItem('eq_atk_23', 'Plunderer Cutlass', 'attack', 'rare', 110, 'GOLD', { attackPct: 11, critChancePct: 6 }, mkPassive('pa_atk_23', 'gold_hunter', 'Bounty Blade', 15, '+15% Gold gained after battle.')),
  mkItem('eq_atk_24', 'Rending Talons', 'attack', 'rare', 115, 'BLEED', { attackPct: 12, critChancePct: 8 }, mkPassive('pa_atk_24', 'bleed_on_crit', 'Jagged Wound', 2, 'Critical hits apply Bleeding (2t).')),
  mkItem('eq_atk_25', 'Warlord Cleaver', 'attack', 'rare', 115, 'CLEAVE', { attackPct: 13, maxHpFlat: 850 }, mkPassive('pa_atk_25', 'crit_cleave', 'Shockwave', 25, 'Crits splash 25% damage to other enemies.')),
  mkItem('eq_atk_26', 'Titan Slayer Dirk', 'attack', 'rare', 115, 'GIANT', { attackPct: 12, armorPenPct: 12 }, mkPassive('pa_atk_26', 'giant_slayer', 'Giant Killer', 14, '+14% damage vs enemies with higher Max HP.')),
  mkItem('eq_atk_27', 'Venomous Katar', 'attack', 'rare', 120, 'POISON', { attackPct: 12, lifestealPct: 5 }, mkPassive('pa_atk_27', 'poison_on_hit', 'Toxin Coat', 2, 'Attacks apply Poisoned (2t).')),
  mkItem('eq_atk_28', 'Ember Claymore', 'attack', 'rare', 120, 'BURN', { attackPct: 14, maxHpFlat: 650 }, mkPassive('pa_atk_28', 'burn_on_hit', 'Searing Steel', 2, 'Attacks apply Burning (2t).')),
  mkItem('eq_atk_29', 'Tracker Harpoon', 'attack', 'rare', 120, 'MARK', { attackPct: 12, armorPenPct: 10 }, mkPassive('pa_atk_29', 'mark_on_hit', 'Blood Trail', 2, 'First attack per round applies Marked (2t).')),
  mkItem('eq_atk_30', 'Breaker Hammer', 'attack', 'rare', 125, 'VULN', { attackPct: 14, maxHpFlat: 900 }, mkPassive('pa_atk_30', 'vulnerable_on_hit', 'Concuss', 2, 'Attacks apply Vulnerable (2t).')),
  mkItem('eq_atk_31', 'Frenzied Hatchets', 'attack', 'rare', 125, 'BERSERK', { attackPct: 12, lifestealPct: 7 }, mkPassive('pa_atk_31', 'berserk_low_hp', 'Wild Blood', 20, '+20% damage when HP is below 55%.')),
  mkItem('eq_atk_32', 'Spirit Katana', 'attack', 'rare', 125, 'TRUE DMG', { attackPct: 13, critChancePct: 6 }, mkPassive('pa_atk_32', 'true_damage_proc', 'Ki Slash', 25, 'Hits deal +25% Attack as bonus True Damage.')),
  mkItem('eq_atk_33', 'Bloodthirst Mace', 'attack', 'rare', 125, 'HEAL KILL', { attackPct: 13, lifestealPct: 9 }, mkPassive('pa_atk_33', 'heal_on_kill', 'Feast', 10, 'Killing an enemy restores 10% Max HP.')),
  mkItem('eq_atk_34', 'Sunsteel Spear', 'attack', 'rare', 130, 'TEMPO', { attackPct: 14, armorPenPct: 12, bonusDrawFirstTurn: 1 }),
  mkItem('eq_atk_35', 'Obsidian Twinblades', 'attack', 'rare', 130, 'CRIT+', { attackPct: 15, critChancePct: 9, critDamagePct: 18 }),

  // Epic (20)
  mkItem('eq_atk_36', 'Phantom Dancer Blade', 'attack', 'epic', 145, 'CRIT+', { attackPct: 18, critChancePct: 14, critDamagePct: 22 }),
  mkItem('eq_atk_37', 'Last Whisper Bow', 'attack', 'epic', 150, 'PEN+', { attackPct: 18, armorPenPct: 26 }, mkPassive('pa_atk_37', 'giant_slayer', 'Armor Shred', 22, '+22% damage vs enemies with higher Max HP.')),
  mkItem('eq_atk_38', 'Blooddrinker Scythe', 'attack', 'epic', 150, 'VAMP+', { attackPct: 20, lifestealPct: 14, maxHpFlat: 1000 }),
  mkItem('eq_atk_39', 'Executioner Greatsword', 'attack', 'epic', 155, 'ANTI-LS', { attackPct: 21, armorPenPct: 16, grievousWoundsPct: 35 }, mkPassive('pa_atk_39', 'execute_low_hp', 'Guillotine', 24, '+24% damage <35% HP, -35% enemy lifesteal & executes weak foes.')),
  mkItem('eq_atk_40', 'Duskblade of Shadows', 'attack', 'epic', 155, 'BURST', { attackPct: 22, armorPenPct: 18 }, mkPassive('pa_atk_40', 'first_hit_burst', 'Nightstalker', 32, 'First attack each round deals +32% damage.')),
  mkItem('eq_atk_41', 'Stormrazor Pike', 'attack', 'epic', 160, 'CLEAVE', { attackPct: 20, critChancePct: 12 }, mkPassive('pa_atk_41', 'crit_cleave', 'Tempest Arc', 38, 'Crits splash 38% damage to other enemies.')),
  mkItem('eq_atk_42', 'Kraken Slayer Crossbow', 'attack', 'epic', 160, 'TRUE DMG', { attackPct: 20, critChancePct: 11 }, mkPassive('pa_atk_42', 'true_damage_proc', 'Bring It Down', 40, 'Hits deal +40% Attack as bonus True Damage.')),
  mkItem('eq_atk_43', 'Sanguine Reaper', 'attack', 'epic', 160, 'BLEED+', { attackPct: 21, critDamagePct: 28 }, mkPassive('pa_atk_43', 'bleed_on_crit', 'Arterial Rupture', 3, 'Critical hits apply Bleeding (3t).')),
  mkItem('eq_atk_44', 'Hellfire Waraxe', 'attack', 'epic', 165, 'BURN+', { attackPct: 22, maxHpFlat: 1200 }, mkPassive('pa_atk_44', 'burn_on_hit', 'Infernal Edge', 3, 'Attacks apply Burning (3t).')),
  mkItem('eq_atk_45', 'Viperfang Twinblade', 'attack', 'epic', 165, 'POISON+', { attackPct: 20, lifestealPct: 10 }, mkPassive('pa_atk_45', 'poison_on_hit', 'Lethal Venom', 3, 'Attacks apply Poisoned (3t).')),
  mkItem('eq_atk_46', 'Hawkseye Ballista', 'attack', 'epic', 165, 'PIERCE+', { attackPct: 19, armorPenPct: 20 }, mkPassive('pa_atk_46', 'pierce_frontline', 'Sky Piercer', 18, 'Attacks pierce frontline guards (+18% Armor Pen).')),
  mkItem('eq_atk_47', 'Sundered Maul', 'attack', 'epic', 170, 'VULN+', { attackPct: 23, maxHpFlat: 1400 }, mkPassive('pa_atk_47', 'vulnerable_on_hit', 'Bone Crush', 3, 'Attacks apply Vulnerable (3t).')),
  mkItem('eq_atk_48', 'Deadman Repeater', 'attack', 'epic', 170, 'MARK+', { attackPct: 20, critChancePct: 12 }, mkPassive('pa_atk_48', 'mark_on_hit', 'Hunter Mark', 3, 'First attack per round applies Marked (3t).')),
  mkItem('eq_atk_49', 'Ravenous Hydra Blade', 'attack', 'epic', 175, 'BRUISER+', { attackPct: 22, lifestealPct: 12, maxHpFlat: 1250 }, mkPassive('pa_atk_49', 'crit_cleave', 'Hydra Sweep', 42, 'Crits splash 42% damage to other enemies.')),
  mkItem('eq_atk_50', 'Berserker Rageblade', 'attack', 'epic', 175, 'BERSERK+', { attackPct: 20, critChancePct: 10, lifestealPct: 8 }, mkPassive('pa_atk_50', 'berserk_low_hp', 'Blood Frenzy', 32, '+32% damage when HP is below 55%.')),
  mkItem('eq_atk_51', 'Gilded Corsair Cutlass', 'attack', 'epic', 175, 'GOLD+', { attackPct: 21, critChancePct: 11 }, mkPassive('pa_atk_51', 'gold_hunter', 'Jackpot Plunder', 28, '+28% Gold gained after battle.')),
  mkItem('eq_atk_52', 'Soulreaver Halberd', 'attack', 'epic', 180, 'MANA KILL', { attackPct: 22, armorPenPct: 18 }, mkPassive('pa_atk_52', 'mana_on_kill', 'Soul Harvest', 1, 'Killing an enemy grants +1 Energy & +1 card draw.')),
  mkItem('eq_atk_53', 'Crimson Warbanner', 'attack', 'epic', 180, 'AURA', { attackPct: 18, maxHpFlat: 1100 }, mkPassive('pa_atk_53', 'party_aura', 'Conqueror Aura', 10, 'Party gains +10% ATK/DEF & starting Block.')),
  mkItem('eq_atk_54', 'Chrono Striker Blade', 'attack', 'epic', 185, 'ENERGY', { attackPct: 20, bonusEnergy: 1, bonusDrawFirstTurn: 1 }),
  mkItem('eq_atk_55', 'Eclipse Greatsword', 'attack', 'epic', 185, 'LETHAL+', { attackPct: 24, armorPenPct: 24, lifestealPct: 9 }),

  // Legendary (15)
  mkItem('eq_atk_56', 'Infinity Edge', 'attack', 'legendary', 225, 'CRIT LORD', { attackPct: 28, critChancePct: 22, critDamagePct: 48 }),
  mkItem('eq_atk_57', 'Godslayer Greatblade', 'attack', 'legendary', 230, 'GIANT+', { attackPct: 30, armorPenPct: 32 }, mkPassive('pa_atk_57', 'giant_slayer', 'Deicide', 30, '+30% damage vs enemies with higher Max HP.')),
  mkItem('eq_atk_58', 'Bloodthirster Sovereign', 'attack', 'legendary', 220, 'VAMP LORD', { attackPct: 28, lifestealPct: 22, maxHpFlat: 1800 }, mkPassive('pa_atk_58', 'heal_on_kill', 'Immortal Drain', 18, 'Killing an enemy restores 18% Max HP.')),
  mkItem('eq_atk_59', 'Blade of Ruin', 'attack', 'legendary', 235, 'EXECUTE+', { attackPct: 29, armorPenPct: 24, lifestealPct: 10 }, mkPassive('pa_atk_59', 'execute_low_hp', 'Sever Soul', 34, '+34% damage <35% HP & executes weak non-boss foes.')),
  mkItem('eq_atk_60', 'Whisper of Oblivion', 'attack', 'legendary', 240, 'PIERCE++', { attackPct: 27, armorPenPct: 34, critChancePct: 14 }, mkPassive('pa_atk_60', 'pierce_frontline', 'Zero Horizon', 25, 'Attacks pierce frontline guards (+25% Armor Pen).')),
  mkItem('eq_atk_61', 'Ragnarok Cleaver', 'attack', 'legendary', 240, 'CLEAVE++', { attackPct: 32, critChancePct: 16, maxHpFlat: 1600 }, mkPassive('pa_atk_61', 'crit_cleave', 'World Splitter', 55, 'Crits splash 55% damage to other enemies.')),
  mkItem('eq_atk_62', 'Dawnbreaker Spear', 'attack', 'legendary', 245, 'TRUE++', { attackPct: 29, critDamagePct: 35, armorPenPct: 20 }, mkPassive('pa_atk_62', 'true_damage_proc', 'Solar Thrust', 60, 'Hits deal +60% Attack as bonus True Damage.')),
  mkItem('eq_atk_63', 'Voidfang Assassin Edge', 'attack', 'legendary', 250, 'BURST++', { attackPct: 31, armorPenPct: 28, critChancePct: 15 }, mkPassive('pa_atk_63', 'first_hit_burst', 'First Blood', 48, 'First attack each round deals +48% damage.')),
  mkItem('eq_atk_64', 'Despair Harvester', 'attack', 'legendary', 235, 'BERSERK++', { attackPct: 28, lifestealPct: 15, maxHpFlat: 1700 }, mkPassive('pa_atk_64', 'berserk_low_hp', 'Undying Wrath', 45, '+45% damage when HP is below 55%.')),
  mkItem('eq_atk_65', 'Crimson Emperor Halberd', 'attack', 'legendary', 245, 'BLEED++', { attackPct: 30, critChancePct: 18, critDamagePct: 32 }, mkPassive('pa_atk_65', 'bleed_on_crit', 'Imperial Hemorrhage', 4, 'Critical hits apply Bleeding (4t).')),
  mkItem('eq_atk_66', 'Ashbringer Warblade', 'attack', 'legendary', 250, 'BURN++', { attackPct: 31, maxHpFlat: 1800, armorPenPct: 18 }, mkPassive('pa_atk_66', 'burn_on_hit', 'Sovereign Flame', 4, 'Attacks apply Burning (4t).')),
  mkItem('eq_atk_67', 'Executioner Decree', 'attack', 'legendary', 255, 'ANTI-LS+', { attackPct: 30, critChancePct: 16, armorPenPct: 22, grievousWoundsPct: 50 }, mkPassive('pa_atk_67', 'anti_lifesteal', 'Mortal Wounds', 50, 'Applies -50% Lifesteal & healing reduction (Grievous Wounds).')),
  mkItem('eq_atk_68', 'Golden Sovereign Rapier', 'attack', 'legendary', 215, 'GOLD++', { attackPct: 26, critChancePct: 16, bonusEnergy: 1 }, mkPassive('pa_atk_68', 'gold_hunter', 'Emperor Fortune', 40, '+40% Gold gained after battle.')),
  mkItem('eq_atk_69', 'Stormlord Repeating Bow', 'attack', 'legendary', 260, 'TEMPO++', { attackPct: 29, critChancePct: 18, bonusEnergy: 1, bonusDrawFirstTurn: 1 }),
  mkItem('eq_atk_70', 'Excalibur Ascendant', 'attack', 'legendary', 270, 'MYTHIC ATK', { attackPct: 36, critChancePct: 20, critDamagePct: 40, armorPenPct: 25 }, mkPassive('pa_atk_70', 'true_damage_proc', 'King Decree', 70, 'Hits deal +70% Attack as bonus True Damage.')),
];

// ======================================================
// 70 MAGIC ITEMS (15 Common, 20 Rare, 20 Epic, 15 Legendary)
// ======================================================
const MAGIC_ITEMS: ChampionEquipmentItem[] = [
  // Common (15)
  mkItem('eq_mag_01', 'Apprentice Wand', 'magic', 'common', 55, 'MAG', { magicPct: 8 }),
  mkItem('eq_mag_02', 'Sapphire Charm', 'magic', 'common', 55, 'ESSENCE', { magicPct: 5, bonusEssencePerTurn: 1 }),
  mkItem('eq_mag_03', 'Mystic Tome', 'magic', 'common', 60, 'MPEN', { magicPct: 6, magicPenPct: 6 }),
  mkItem('eq_mag_04', 'Silk Cloak', 'magic', 'common', 60, 'VAMP', { magicPct: 6, spellVampPct: 4 }),
  mkItem('eq_mag_05', 'Spark Rod', 'magic', 'common', 65, 'BURST', { magicPct: 9 }),
  mkItem('eq_mag_06', 'Frost Shard', 'magic', 'common', 65, 'CHILL', { magicPct: 6, maxHpFlat: 400 }),
  mkItem('eq_mag_07', 'Aether Ring', 'magic', 'common', 65, 'DRAW', { magicPct: 5, bonusDrawFirstTurn: 1 }),
  mkItem('eq_mag_08', 'Runic Quill', 'magic', 'common', 70, 'MPEN', { magicPct: 7, magicPenPct: 8 }),
  mkItem('eq_mag_09', 'Ember Orb', 'magic', 'common', 70, 'BURN', { magicPct: 8, maxHpFlat: 450 }),
  mkItem('eq_mag_10', 'Mana Pendant', 'magic', 'common', 70, 'MANA', { magicPct: 7, spellVampPct: 5 }),
  mkItem('eq_mag_11', 'Quartz Scepter', 'magic', 'common', 75, 'MAG+', { magicPct: 10 }),
  mkItem('eq_mag_12', 'Tidewater Vial', 'magic', 'common', 75, 'SUSTAIN', { magicPct: 7, hpRegenPctPerTurn: 2 }),
  mkItem('eq_mag_13', 'Obsidian Prism', 'magic', 'common', 75, 'PEN+', { magicPct: 8, magicPenPct: 9 }),
  mkItem('eq_mag_14', 'Silver Astrolabe', 'magic', 'common', 80, 'ASTRAL', { magicPct: 9, magicResistFlat: 60 }),
  mkItem('eq_mag_15', 'Bramble Staff', 'magic', 'common', 80, 'BATTLE', { magicPct: 8, maxHpFlat: 550 }),

  // Rare (20)
  mkItem('eq_mag_16', 'Archmage Staff', 'magic', 'rare', 95, 'MAG+', { magicPct: 14, maxHpFlat: 500 }),
  mkItem('eq_mag_17', 'Blasting Grimoire', 'magic', 'rare', 95, 'BURST', { magicPct: 16 }),
  mkItem('eq_mag_18', 'Void Crystal', 'magic', 'rare', 100, 'MPEN', { magicPct: 11, magicPenPct: 16 }),
  mkItem('eq_mag_19', 'Crimson Spellbook', 'magic', 'rare', 100, 'SVAMP', { magicPct: 12, spellVampPct: 10 }),
  mkItem('eq_mag_20', 'Frostfire Wand', 'magic', 'rare', 105, 'FROST', { magicPct: 12, maxHpFlat: 650 }, mkPassive('pm_mag_20', 'frost_on_spell', 'Chilling Touch', 2, 'Spells apply Frozen (2t).')),
  mkItem('eq_mag_21', 'Pyromancer Torch', 'magic', 'rare', 105, 'BURN', { magicPct: 13, magicPenPct: 10 }, mkPassive('pm_mag_21', 'burn_on_hit', 'Cinder Brand', 2, 'Hits apply Burning (2t).')),
  mkItem('eq_mag_22', 'Plague Scepter', 'magic', 'rare', 110, 'POISON', { magicPct: 12, spellVampPct: 6 }, mkPassive('pm_mag_22', 'poison_on_hit', 'Miasma Spell', 2, 'Hits apply Poisoned (2t).')),
  mkItem('eq_mag_23', 'Runic Barrier Orb', 'magic', 'rare', 110, 'SHIELD', { magicPct: 11, maxHpFlat: 800 }, mkPassive('pm_mag_23', 'shield_on_spell', 'Arcane Ward', 650, 'Playing a Spell/Skill grants +650 Block.')),
  mkItem('eq_mag_24', 'Mute Seal Tome', 'magic', 'rare', 115, 'SILENCE', { magicPct: 12, magicPenPct: 10 }, mkPassive('pm_mag_24', 'silence_on_spell', 'Binding Seal', 1, 'First spell per round Silences (1t) & interrupts Boss.')),
  mkItem('eq_mag_25', 'EchoingBell Staff', 'magic', 'rare', 115, 'ECHO', { magicPct: 13, bonusEssencePerTurn: 1 }, mkPassive('pm_mag_25', 'spell_echo', 'Arcane Echo', 25, 'Spells have 25% chance to echo +40% Magic DMG.')),
  mkItem('eq_mag_26', 'Starfall Codex', 'magic', 'rare', 115, 'TRUE', { magicPct: 12, magicPenPct: 12 }, mkPassive('pm_mag_26', 'true_damage_proc', 'Star Bolt', 28, 'Hits deal +28% Magic as bonus True Damage.')),
  mkItem('eq_mag_27', 'Soul Conduit Rod', 'magic', 'rare', 120, 'MANA KILL', { magicPct: 12, spellVampPct: 8 }, mkPassive('pm_mag_27', 'mana_on_kill', 'Siphon Spark', 1, 'Killing an enemy grants +1 Energy & +1 card draw.')),
  mkItem('eq_mag_28', 'Shatterglass Lens', 'magic', 'rare', 120, 'PIERCE', { magicPct: 13, magicPenPct: 14 }, mkPassive('pm_mag_28', 'pierce_frontline', 'Refract Beam', 10, 'Spells pierce frontline guards (+10% Pen).')),
  mkItem('eq_mag_29', 'Hexbreaker Idol', 'magic', 'rare', 120, 'VULN', { magicPct: 12, magicResistFlat: 90 }, mkPassive('pm_mag_29', 'vulnerable_on_hit', 'Hex Expose', 2, 'Attacks apply Vulnerable (2t).')),
  mkItem('eq_mag_30', 'Seer Crystal', 'magic', 'rare', 125, 'MARK', { magicPct: 13, bonusDrawFirstTurn: 1 }, mkPassive('pm_mag_30', 'mark_on_hit', 'Astral Target', 2, 'First hit per round applies Marked (2t).')),
  mkItem('eq_mag_31', 'Verdant Druid Staff', 'magic', 'rare', 125, 'ESSENCE+', { magicPct: 12, bonusEssencePerTurn: 1, hpRegenPctPerTurn: 3 }),
  mkItem('eq_mag_32', 'Alchemist Catalyst', 'magic', 'rare', 125, 'GOLD', { magicPct: 13, spellVampPct: 7 }, mkPassive('pm_mag_32', 'gold_hunter', 'Transmute Gold', 16, '+16% Gold gained after battle.')),
  mkItem('eq_mag_33', 'Giantburn Scepter', 'magic', 'rare', 125, 'GIANT', { magicPct: 14, magicPenPct: 12 }, mkPassive('pm_mag_33', 'giant_slayer', 'Titan Melt', 15, '+15% damage vs enemies with higher Max HP.')),
  mkItem('eq_mag_34', 'Moonlight Lantern', 'magic', 'rare', 130, 'AURA', { magicPct: 12, defensePct: 8 }, mkPassive('pm_mag_34', 'party_aura', 'Lunar Grace', 6, 'Party gains +6% ATK/DEF & starting Block.')),
  mkItem('eq_mag_35', 'Sunfire Grimoire', 'magic', 'rare', 130, 'MAG++', { magicPct: 16, magicPenPct: 14, maxHpFlat: 600 }),

  // Epic (20)
  mkItem('eq_mag_36', 'Rylai Frost Scepter', 'magic', 'epic', 145, 'FROST+', { magicPct: 20, maxHpFlat: 1150 }, mkPassive('pm_mag_36', 'frost_on_spell', 'Permafrost', 3, 'Spells apply Frozen (3t).')),
  mkItem('eq_mag_37', 'Liandry Anguish Mask', 'magic', 'epic', 150, 'BURN+', { magicPct: 21, magicPenPct: 18 }, mkPassive('pm_mag_37', 'burn_on_hit', 'Torment Flame', 3, 'Hits apply Burning (3t).')),
  mkItem('eq_mag_38', 'Void Staff Supreme', 'magic', 'epic', 155, 'MPEN++', { magicPct: 20, magicPenPct: 30 }),
  mkItem('eq_mag_39', 'Riftmaker Chalice', 'magic', 'epic', 155, 'SVAMP+', { magicPct: 21, spellVampPct: 16, maxHpFlat: 1000 }),
  mkItem('eq_mag_40', 'Luden Echo Cannon', 'magic', 'epic', 160, 'ECHO+', { magicPct: 23, magicPenPct: 16 }, mkPassive('pm_mag_40', 'spell_echo', 'Tempest Echo', 40, 'Spells have 40% chance to echo +40% Magic DMG.')),
  mkItem('eq_mag_41', 'Seraph Embrace Staff', 'magic', 'epic', 160, 'SHIELD+', { magicPct: 20, maxHpFlat: 1200 }, mkPassive('pm_mag_41', 'shield_on_spell', 'Mana Shield', 1100, 'Playing a Spell/Skill grants +1,100 Block.')),
  mkItem('eq_mag_42', 'Abyssal Silence Rod', 'magic', 'epic', 160, 'SILENCE+', { magicPct: 20, magicPenPct: 18 }, mkPassive('pm_mag_42', 'silence_on_spell', 'Hush Hex', 2, 'First spell per round Silences (2t) & interrupts Boss.')),
  mkItem('eq_mag_43', 'Morello Plague Book', 'magic', 'epic', 165, 'ANTI-LS', { magicPct: 21, magicPenPct: 20, maxHpFlat: 900, grievousWoundsPct: 45 }, mkPassive('pm_mag_43', 'anti_lifesteal', 'Cursed Blight', 45, 'Spells reduce target Lifesteal & healing by 45%.')),
  mkItem('eq_mag_44', 'Shadowflame Orb', 'magic', 'epic', 165, 'EXECUTE', { magicPct: 23, magicPenPct: 22 }, mkPassive('pm_mag_44', 'execute_low_hp', 'Cinderbloom', 24, '+24% damage <35% HP & executes weak non-boss foes.')),
  mkItem('eq_mag_45', 'Horizon Focus Lens', 'magic', 'epic', 170, 'PIERCE+', { magicPct: 22, magicPenPct: 20 }, mkPassive('pm_mag_45', 'pierce_frontline', 'Hypershot', 16, 'Spells pierce frontline guards (+16% Pen).')),
  mkItem('eq_mag_46', 'Astral Comet Staff', 'magic', 'epic', 170, 'TRUE+', { magicPct: 21, bonusEssencePerTurn: 1 }, mkPassive('pm_mag_46', 'true_damage_proc', 'Arcane Comet', 45, 'Hits deal +45% Magic as bonus True Damage.')),
  mkItem('eq_mag_47', 'Bloodmage Goblet', 'magic', 'epic', 170, 'HEAL KILL', { magicPct: 22, spellVampPct: 14 }, mkPassive('pm_mag_47', 'heal_on_kill', 'Crimson Rite', 14, 'Killing an enemy restores 14% Max HP.')),
  mkItem('eq_mag_48', 'Stormsurge Wand', 'magic', 'epic', 175, 'BURST+', { magicPct: 24, magicPenPct: 20 }, mkPassive('pm_mag_48', 'first_hit_burst', 'Squall Strike', 34, 'First attack/spell each round deals +34% damage.')),
  mkItem('eq_mag_49', 'Chrono Hourglass', 'magic', 'epic', 175, 'ENERGY', { magicPct: 19, bonusEnergy: 1, armorFlat: 120 }),
  mkItem('eq_mag_50', 'Elderwood Totem', 'magic', 'epic', 175, 'ESSENCE++', { magicPct: 20, bonusEssencePerTurn: 2, hpRegenPctPerTurn: 4 }),
  mkItem('eq_mag_51', 'Lich Bane Blade', 'magic', 'epic', 180, 'CRIT MAG', { magicPct: 23, critChancePct: 12, critDamagePct: 24 }),
  mkItem('eq_mag_52', 'Cosmic Drive Halo', 'magic', 'epic', 180, 'DRAW+', { magicPct: 22, bonusDrawFirstTurn: 2, maxHpFlat: 950 }),
  mkItem('eq_mag_53', 'Celestial Choir Bell', 'magic', 'epic', 180, 'AURA+', { magicPct: 20, defensePct: 12 }, mkPassive('pm_mag_53', 'party_aura', 'Astral Hymn', 10, 'Party gains +10% ATK/DEF & starting Block.')),
  mkItem('eq_mag_54', 'Void Oracle Eye', 'magic', 'epic', 185, 'MARK+', { magicPct: 23, magicPenPct: 22 }, mkPassive('pm_mag_54', 'mark_on_hit', 'All-Seeing Gaze', 3, 'First hit per round applies Marked (3t).')),
  mkItem('eq_mag_55', 'Netherworld Codex', 'magic', 'epic', 185, 'BERSERK', { magicPct: 22, spellVampPct: 12 }, mkPassive('pm_mag_55', 'berserk_low_hp', 'Dark Pact', 34, '+34% damage when HP is below 55%.')),

  // Legendary (15)
  mkItem('eq_mag_56', 'Rabadon Deathcrown', 'magic', 'legendary', 240, 'MAG LORD', { magicPct: 40, magicPenPct: 18 }),
  mkItem('eq_mag_57', 'Void Sovereign Staff', 'magic', 'legendary', 235, 'MPEN LORD', { magicPct: 29, magicPenPct: 40 }, mkPassive('pm_mag_57', 'pierce_frontline', 'Dimensional Tear', 26, 'Spells pierce frontline guards (+26% Pen).')),
  mkItem('eq_mag_58', 'Archangel Sovereign', 'magic', 'legendary', 235, 'SHIELD++', { magicPct: 28, bonusEnergy: 1, maxHpFlat: 1600 }, mkPassive('pm_mag_58', 'shield_on_spell', 'Seraph Aegis', 1800, 'Playing a Spell/Skill grants +1,800 Block.')),
  mkItem('eq_mag_59', 'Eternal Echo Grimoire', 'magic', 'legendary', 245, 'ECHO++', { magicPct: 32, magicPenPct: 20 }, mkPassive('pm_mag_59', 'spell_echo', 'Infinite Resonance', 60, 'Spells have 60% chance to echo +40% Magic DMG.')),
  mkItem('eq_mag_60', 'Absolute Zero Scepter', 'magic', 'legendary', 230, 'FROST++', { magicPct: 28, maxHpFlat: 1700, magicPenPct: 20 }, mkPassive('pm_mag_60', 'frost_on_spell', 'Glacial Prison', 4, 'Spells apply Frozen (4t).')),
  mkItem('eq_mag_61', 'Phoenix Pyre Crown', 'magic', 'legendary', 245, 'BURN++', { magicPct: 32, magicPenPct: 24 }, mkPassive('pm_mag_61', 'burn_on_hit', 'Solar Cremation', 4, 'Hits apply Burning (4t).')),
  mkItem('eq_mag_62', 'Chronomancer Singularity', 'magic', 'legendary', 255, 'ENERGY++', { magicPct: 28, bonusEnergy: 2, bonusDrawFirstTurn: 1 }),
  mkItem('eq_mag_63', 'Blood Sovereign Chalice', 'magic', 'legendary', 235, 'SVAMP++', { magicPct: 29, spellVampPct: 24, maxHpFlat: 1500 }, mkPassive('pm_mag_63', 'heal_on_kill', 'Crimson Harvest', 20, 'Killing an enemy restores 20% Max HP.')),
  mkItem('eq_mag_64', 'Starbreaker Codex', 'magic', 'legendary', 250, 'TRUE++', { magicPct: 31, magicPenPct: 26 }, mkPassive('pm_mag_64', 'true_damage_proc', 'Supernova', 65, 'Hits deal +65% Magic as bonus True Damage.')),
  mkItem('eq_mag_65', 'Soul Devourer Tome', 'magic', 'legendary', 240, 'EXECUTE++', { magicPct: 30, magicPenPct: 25 }, mkPassive('pm_mag_65', 'execute_low_hp', 'Oblivion Toll', 35, '+35% damage <35% HP & executes weak non-boss foes.')),
  mkItem('eq_mag_66', 'Mute Empress Rod', 'magic', 'legendary', 230, 'SILENCE++', { magicPct: 27, magicPenPct: 22, maxHpFlat: 1200 }, mkPassive('pm_mag_66', 'silence_on_spell', 'Eternal Hush', 3, 'First spell per round Silences (3t) & interrupts Boss.')),
  mkItem('eq_mag_67', 'Worldtree Essence Orb', 'magic', 'legendary', 240, 'ESSENCE++', { magicPct: 29, bonusEssencePerTurn: 3, hpRegenPctPerTurn: 6 }),
  mkItem('eq_mag_68', 'Golden Alchemist Mirror', 'magic', 'legendary', 220, 'GOLD++', { magicPct: 27, bonusDrawFirstTurn: 1, spellVampPct: 12 }, mkPassive('pm_mag_68', 'gold_hunter', 'Midas Arcana', 42, '+42% Gold gained after battle.')),
  mkItem('eq_mag_69', 'Pantheon Archon Halo', 'magic', 'legendary', 255, 'AURA++', { magicPct: 28, defensePct: 18, maxHpFlat: 1500 }, mkPassive('pm_mag_69', 'party_aura', 'Divine Chorus', 16, 'Party gains +16% ATK/DEF & starting Block.')),
  mkItem('eq_mag_70', 'Astral Genesis Staff', 'magic', 'legendary', 270, 'MYTHIC MAG', { magicPct: 38, magicPenPct: 30, bonusEnergy: 1 }, mkPassive('pm_mag_70', 'spell_echo', 'Genesis Echo', 70, 'Spells have 70% chance to echo +40% Magic DMG.')),
];

// ======================================================
// 70 DEFENSE ITEMS (15 Common, 20 Rare, 20 Epic, 15 Legendary)
// ======================================================
const DEFENSE_ITEMS: ChampionEquipmentItem[] = [
  // Common (15)
  mkItem('eq_def_01', 'Cloth Armor', 'defense', 'common', 55, 'ARM', { armorFlat: 95 }),
  mkItem('eq_def_02', 'Null-Magic Mantle', 'defense', 'common', 55, 'MRES', { magicResistFlat: 95 }),
  mkItem('eq_def_03', 'Ruby Crystal', 'defense', 'common', 60, 'HP', { maxHpFlat: 1100 }),
  mkItem('eq_def_04', 'Wooden Buckler', 'defense', 'common', 60, 'BLOCK', { startBlockFlat: 500, armorFlat: 55 }),
  mkItem('eq_def_05', 'Chainmail Vest', 'defense', 'common', 65, 'ARM+', { armorFlat: 125, maxHpFlat: 450 }),
  mkItem('eq_def_06', 'Vitality Bead', 'defense', 'common', 65, 'REGEN', { maxHpFlat: 650, hpRegenPctPerTurn: 2 }),
  mkItem('eq_def_07', 'Bramble Band', 'defense', 'common', 65, 'THORNS', { armorFlat: 70, thornsPct: 6 }),
  mkItem('eq_def_08', 'Iron Greaves', 'defense', 'common', 70, 'TANK', { armorFlat: 90, magicResistFlat: 60, maxHpFlat: 400 }),
  mkItem('eq_def_09', 'Aegis Charm', 'defense', 'common', 70, 'DEF%', { defensePct: 10, startBlockFlat: 450 }),
  mkItem('eq_def_10', 'Spirit Hood', 'defense', 'common', 70, 'MRES+', { magicResistFlat: 120, hpRegenPctPerTurn: 2 }),
  mkItem('eq_def_11', 'Steel Pauldron', 'defense', 'common', 75, 'MITIG', { armorFlat: 100, damageReductionPct: 4 }),
  mkItem('eq_def_12', 'Oak Kite Shield', 'defense', 'common', 75, 'BLOCK+', { startBlockFlat: 750, defensePct: 8 }),
  mkItem('eq_def_13', 'Emerald Brooch', 'defense', 'common', 75, 'HP+', { maxHpFlat: 1500 }),
  mkItem('eq_def_14', 'Warden Bracers', 'defense', 'common', 80, 'GUARD', { armorFlat: 95, magicResistFlat: 80, startBlockFlat: 400 }),
  mkItem('eq_def_15', 'Spiked Leather', 'defense', 'common', 80, 'SPIKE', { maxHpFlat: 750, thornsPct: 8 }),

  // Rare (20)
  mkItem('eq_def_16', 'Bramble Vest', 'defense', 'rare', 95, 'THORNS', { armorFlat: 165, thornsPct: 14 }),
  mkItem('eq_def_17', 'Giant Belt', 'defense', 'rare', 95, 'HP+', { maxHpFlat: 2600 }),
  mkItem('eq_def_18', 'Spectre Cowl', 'defense', 'rare', 100, 'MRES+', { magicResistFlat: 185, maxHpFlat: 1200, hpRegenPctPerTurn: 3 }),
  mkItem('eq_def_19', 'Glacial Buckler', 'defense', 'rare', 100, 'BLOCK', { armorFlat: 140, startBlockFlat: 1100, defensePct: 10 }),
  mkItem('eq_def_20', 'Warden Mail', 'defense', 'rare', 105, 'MITIG', { armorFlat: 180, damageReductionPct: 8, maxHpFlat: 900 }),
  mkItem('eq_def_21', 'Iron Locket', 'defense', 'rare', 105, 'AURA', { armorFlat: 120, magicResistFlat: 120 }, mkPassive('pd_def_21', 'party_aura', 'Aegis Aura', 7, 'Party gains +7% ATK/DEF & starting Block.')),
  mkItem('eq_def_22', 'Sterak Wristguard', 'defense', 'rare', 110, 'LIFELINE', { maxHpFlat: 1600, attackPct: 8 }, mkPassive('pd_def_22', 'lifeline_shield', 'Emergency Guard', 22, 'At <=35% HP once/battle: +22% Max HP Block.')),
  mkItem('eq_def_23', 'Negatron Cloak', 'defense', 'rare', 110, 'MRES++', { magicResistFlat: 230, damageReductionPct: 6 }),
  mkItem('eq_def_24', 'Tower Shield', 'defense', 'rare', 115, 'FORT', { armorFlat: 160, startBlockFlat: 1400, defensePct: 14 }),
  mkItem('eq_def_25', 'Sunplate Cuirass', 'defense', 'rare', 115, 'BURN', { maxHpFlat: 1800, armorFlat: 130 }, mkPassive('pd_def_25', 'burn_on_hit', 'Heat Mantle', 2, 'Hits apply Burning (2t).')),
  mkItem('eq_def_26', 'Knight Oath Ring', 'defense', 'rare', 115, 'SUPPORT', { maxHpFlat: 1500, defensePct: 16, hpRegenPctPerTurn: 3 }),
  mkItem('eq_def_27', 'Juggernaut Boots', 'defense', 'rare', 120, 'BRUISER', { maxHpFlat: 1900, armorFlat: 110, attackPct: 7 }),
  mkItem('eq_def_28', 'Frostplate Mail', 'defense', 'rare', 120, 'CHILL', { armorFlat: 170, maxHpFlat: 1300 }, mkPassive('pd_def_28', 'frost_on_spell', 'Ice Guard', 2, 'Spells apply Frozen (2t).')),
  mkItem('eq_def_29', 'Bloodwell Armor', 'defense', 'rare', 120, 'REGEN+', { maxHpFlat: 2000, hpRegenPctPerTurn: 5 }),
  mkItem('eq_def_30', 'Sentinel Greaves', 'defense', 'rare', 125, 'MITIG+', { armorFlat: 150, magicResistFlat: 130, damageReductionPct: 9 }),
  mkItem('eq_def_31', 'Gilded Pavise', 'defense', 'rare', 125, 'GOLD', { maxHpFlat: 1500, startBlockFlat: 1000 }, mkPassive('pd_def_31', 'gold_hunter', 'Tax Collector', 15, '+15% Gold gained after battle.')),
  mkItem('eq_def_32', 'Runed Greathelm', 'defense', 'rare', 125, 'WARD', { magicResistFlat: 160, defensePct: 15, bonusEssencePerTurn: 1 }),
  mkItem('eq_def_33', 'Spike Carapace', 'defense', 'rare', 125, 'THORNS+', { maxHpFlat: 1400, armorFlat: 140, thornsPct: 16 }),
  mkItem('eq_def_34', 'Sanctuary Cloak', 'defense', 'rare', 130, 'HEAL KILL', { maxHpFlat: 1700, defensePct: 12 }, mkPassive('pd_def_34', 'heal_on_kill', 'Lasting Faith', 10, 'Killing an enemy restores 10% Max HP.')),
  mkItem('eq_def_35', 'Titan Plate', 'defense', 'rare', 130, 'HYBRID', { maxHpFlat: 2200, armorFlat: 150, magicResistFlat: 120 }),

  // Epic (20)
  mkItem('eq_def_36', 'Thornmail Bastion', 'defense', 'epic', 150, 'ANTI-LS', { armorFlat: 260, maxHpFlat: 2100, thornsPct: 24, grievousWoundsPct: 40 }, mkPassive('pd_def_36', 'anti_lifesteal', 'Bramble Curse', 40, 'Attackers suffer -40% Lifesteal & healing reduction.')),
  mkItem('eq_def_37', 'Force of Nature', 'defense', 'epic', 150, 'MRES++', { magicResistFlat: 320, maxHpFlat: 2200, damageReductionPct: 10 }),
  mkItem('eq_def_38', 'Randuin Omen', 'defense', 'epic', 155, 'MITIG+', { armorFlat: 280, maxHpFlat: 2400, damageReductionPct: 12 }),
  mkItem('eq_def_39', 'Spirit Visage', 'defense', 'epic', 155, 'REGEN++', { maxHpFlat: 2800, magicResistFlat: 220, defensePct: 20, hpRegenPctPerTurn: 6 }),
  mkItem('eq_def_40', 'Sunfire Aegis', 'defense', 'epic', 160, 'IMMO', { maxHpFlat: 2700, armorFlat: 210, magicResistFlat: 160 }, mkPassive('pd_def_40', 'burn_on_hit', 'Immolate', 3, 'Hits apply Burning (3t).')),
  mkItem('eq_def_41', 'Sterak Gage', 'defense', 'epic', 160, 'LIFELINE+', { maxHpFlat: 2800, attackPct: 12 }, mkPassive('pd_def_41', 'lifeline_shield', 'Titan Lifeline', 34, 'At <=35% HP once/battle: +34% Max HP Block.')),
  mkItem('eq_def_42', 'Frozen Heart', 'defense', 'epic', 160, 'ARM++', { armorFlat: 340, bonusEnergy: 1, startBlockFlat: 1600 }),
  mkItem('eq_def_43', 'Locket of Solari', 'defense', 'epic', 165, 'AURA+', { armorFlat: 200, magicResistFlat: 200, startBlockFlat: 1400 }, mkPassive('pd_def_43', 'party_aura', 'Solari Shield', 12, 'Party gains +12% ATK/DEF & starting Block.')),
  mkItem('eq_def_44', 'Abyssal Mask', 'defense', 'epic', 165, 'MAGIC TANK', { maxHpFlat: 2300, magicResistFlat: 260, magicPct: 12 }, mkPassive('pd_def_44', 'vulnerable_on_hit', 'Unmake', 3, 'Attacks apply Vulnerable (3t).')),
  mkItem('eq_def_45', 'Gargoyle Stoneplate', 'defense', 'epic', 170, 'FORTRESS', { armorFlat: 250, magicResistFlat: 250, startBlockFlat: 2200, damageReductionPct: 10 }),
  mkItem('eq_def_46', 'Heartsteel Core', 'defense', 'epic', 170, 'HP++', { maxHpFlat: 4200, hpRegenPctPerTurn: 5 }),
  mkItem('eq_def_47', 'Titanic Armor', 'defense', 'epic', 170, 'BRUISER+', { maxHpFlat: 3200, attackPct: 14, armorFlat: 160 }),
  mkItem('eq_def_48', 'Redemption Mantle', 'defense', 'epic', 175, 'SUPPORT+', { maxHpFlat: 2400, defensePct: 26, hpRegenPctPerTurn: 6 }),
  mkItem('eq_def_49', 'Adaptive Helm', 'defense', 'epic', 175, 'DR+', { maxHpFlat: 2200, magicResistFlat: 240, damageReductionPct: 14 }),
  mkItem('eq_def_50', 'Obsidian Bulwark', 'defense', 'epic', 175, 'BLOCK+', { armorFlat: 240, startBlockFlat: 2600, defensePct: 22 }),
  mkItem('eq_def_51', 'Venomhide Plate', 'defense', 'epic', 180, 'POISON', { maxHpFlat: 2500, armorFlat: 200, thornsPct: 18 }, mkPassive('pd_def_51', 'poison_on_hit', 'Toxic Spines', 3, 'Hits apply Poisoned (3t).')),
  mkItem('eq_def_52', 'Iceborn Gauntlet', 'defense', 'epic', 180, 'ICE TANK', { maxHpFlat: 2600, armorFlat: 240 }, mkPassive('pd_def_52', 'frost_on_spell', 'Frostfield', 3, 'Spells apply Frozen (3t).')),
  mkItem('eq_def_53', 'Maw of Malmortius', 'defense', 'epic', 180, 'MR SHIELD', { magicResistFlat: 250, attackPct: 12 }, mkPassive('pd_def_53', 'lifeline_shield', 'Arcane Lifeline', 32, 'At <=35% HP once/battle: +32% Max HP Block.')),
  mkItem('eq_def_54', 'Berserker Mail', 'defense', 'epic', 185, 'WRATH', { maxHpFlat: 2900, armorFlat: 190 }, mkPassive('pd_def_54', 'berserk_low_hp', 'Cornered Beast', 28, '+28% damage when HP is below 55%.')),
  mkItem('eq_def_55', 'Vanguard Greatplate', 'defense', 'epic', 185, 'DEF LORD', { maxHpFlat: 3000, armorFlat: 230, magicResistFlat: 180, startBlockFlat: 1800 }),

  // Legendary (15)
  mkItem('eq_def_56', 'Guardian Angel', 'defense', 'legendary', 240, 'REVIVE', { armorFlat: 280, attackPct: 14, maxHpFlat: 1800 }, mkPassive('pd_def_56', 'guardian_revive', 'Rebirth', 40, 'Once/battle on lethal hit: revive at 40% HP & Shielded.')),
  mkItem('eq_def_57', 'Warmog Eternal Armor', 'defense', 'legendary', 235, 'HP LORD', { maxHpFlat: 5800, hpRegenPctPerTurn: 10 }),
  mkItem('eq_def_58', 'Aegis of the Legion', 'defense', 'legendary', 245, 'AURA++', { armorFlat: 300, magicResistFlat: 300, startBlockFlat: 2400 }, mkPassive('pd_def_58', 'party_aura', 'Legion Command', 18, 'Party gains +18% ATK/DEF & starting Block.')),
  mkItem('eq_def_59', 'Thornlord Carapace', 'defense', 'legendary', 230, 'THORNS++', { armorFlat: 380, maxHpFlat: 3200, thornsPct: 36 }),
  mkItem('eq_def_60', 'JakSho Protean Plate', 'defense', 'legendary', 250, 'MITIG++', { maxHpFlat: 3600, armorFlat: 320, magicResistFlat: 320, damageReductionPct: 18 }),
  mkItem('eq_def_61', 'Immortal Shieldbow', 'defense', 'legendary', 240, 'LIFE++', { maxHpFlat: 3000, lifestealPct: 12, attackPct: 15 }, mkPassive('pd_def_61', 'lifeline_shield', 'Immortal Ward', 45, 'At <=35% HP once/battle: +45% Max HP Block.')),
  mkItem('eq_def_62', 'Celestial Dawnplate', 'defense', 'legendary', 245, 'REGEN++', { maxHpFlat: 3800, defensePct: 32, hpRegenPctPerTurn: 9 }),
  mkItem('eq_def_63', 'Voidproof Mantle', 'defense', 'legendary', 235, 'MRES LORD', { magicResistFlat: 440, maxHpFlat: 3400, damageReductionPct: 15 }),
  mkItem('eq_def_64', 'Ironwall Colossus', 'defense', 'legendary', 240, 'BLOCK LORD', { armorFlat: 350, startBlockFlat: 4200, defensePct: 28 }),
  mkItem('eq_def_65', 'Phoenix Rebirth Mail', 'defense', 'legendary', 255, 'REVIVE+', { maxHpFlat: 3500, magicResistFlat: 240, armorFlat: 220 }, mkPassive('pd_def_65', 'guardian_revive', 'Ashen Rise', 50, 'Once/battle on lethal hit: revive at 50% HP & Shielded.')),
  mkItem('eq_def_66', 'Dominion Warplate', 'defense', 'legendary', 245, 'BRUISER++', { maxHpFlat: 4000, attackPct: 18, armorFlat: 240, lifestealPct: 8 }),
  mkItem('eq_def_67', 'Archon Sanctuary Shield', 'defense', 'legendary', 245, 'SHIELD++', { maxHpFlat: 3200, defensePct: 34 }, mkPassive('pd_def_67', 'shield_on_spell', 'Holy Barrier', 1600, 'Playing a Spell/Skill grants +1,600 Block.')),
  mkItem('eq_def_68', 'Golden Citadel Armor', 'defense', 'legendary', 225, 'GOLD++', { maxHpFlat: 3200, armorFlat: 260, magicResistFlat: 220 }, mkPassive('pd_def_68', 'gold_hunter', 'Vault Treasury', 35, '+35% Gold gained after battle.')),
  mkItem('eq_def_69', 'Timeless Bastion', 'defense', 'legendary', 255, 'ENERGY TANK', { maxHpFlat: 3600, armorFlat: 280, bonusEnergy: 1, damageReductionPct: 12 }),
  mkItem('eq_def_70', 'Monolith of Eternity', 'defense', 'legendary', 270, 'MYTHIC DEF', { maxHpFlat: 5000, armorFlat: 340, magicResistFlat: 340, damageReductionPct: 20, startBlockFlat: 3000 }),
];

// Assign deterministic 2-item crafting recipes to all 45 Legendary items
const LEGENDARY_RECIPES: Record<string, [string, string]> = {
  // Attack Legendaries (eq_atk_56..70)
  eq_atk_56: ['eq_atk_36', 'eq_atk_17'], // Infinity Edge <- Phantom Dancer + Keen Stiletto
  eq_atk_57: ['eq_atk_37', 'eq_atk_26'], // Godslayer <- Last Whisper + Titan Slayer
  eq_atk_58: ['eq_atk_38', 'eq_atk_18'], // Bloodthirster <- Blooddrinker + Vampiric Blade
  eq_atk_59: ['eq_atk_39', 'eq_atk_20'], // Blade of Ruin <- Executioner Greatsword + Crimson Greataxe
  eq_atk_60: ['eq_atk_46', 'eq_atk_21'], // Whisper of Oblivion <- Hawkseye + Falcon Longbow
  eq_atk_61: ['eq_atk_41', 'eq_atk_25'], // Ragnarok Cleaver <- Stormrazor + Warlord Cleaver
  eq_atk_62: ['eq_atk_42', 'eq_atk_32'], // Dawnbreaker Spear <- Kraken Slayer + Spirit Katana
  eq_atk_63: ['eq_atk_40', 'eq_atk_22'], // Voidfang <- Duskblade + Duelist Rapier
  eq_atk_64: ['eq_atk_50', 'eq_atk_31'], // Despair Harvester <- Rageblade + Frenzied Hatchets
  eq_atk_65: ['eq_atk_43', 'eq_atk_24'], // Crimson Emperor <- Sanguine Reaper + Rending Talons
  eq_atk_66: ['eq_atk_44', 'eq_atk_28'], // Ashbringer <- Hellfire Waraxe + Ember Claymore
  eq_atk_67: ['eq_atk_39', 'eq_atk_19'], // Executioner Decree <- Executioner Greatsword + Armor Piercer
  eq_atk_68: ['eq_atk_51', 'eq_atk_23'], // Golden Sovereign <- Corsair Cutlass + Plunderer Cutlass
  eq_atk_69: ['eq_atk_54', 'eq_atk_34'], // Stormlord Bow <- Chrono Striker + Sunsteel Spear
  eq_atk_70: ['eq_atk_55', 'eq_atk_35'], // Excalibur Ascendant <- Eclipse Greatsword + Obsidian Twinblades

  // Magic Legendaries (eq_mag_56..70)
  eq_mag_56: ['eq_mag_36', 'eq_mag_16'], // Rabadon Deathcrown
  eq_mag_57: ['eq_mag_37', 'eq_mag_19'], // Void Sovereign Staff
  eq_mag_58: ['eq_mag_38', 'eq_mag_25'], // Archangel Sovereign
  eq_mag_59: ['eq_mag_39', 'eq_mag_24'], // Eternal Echo Grimoire
  eq_mag_60: ['eq_mag_40', 'eq_mag_21'], // Absolute Zero Scepter
  eq_mag_61: ['eq_mag_41', 'eq_mag_22'], // Phoenix Pyre Crown
  eq_mag_62: ['eq_mag_54', 'eq_mag_34'], // Chronomancer Singularity
  eq_mag_63: ['eq_mag_47', 'eq_mag_20'], // Blood Sovereign Chalice
  eq_mag_64: ['eq_mag_49', 'eq_mag_32'], // Starbreaker Codex
  eq_mag_65: ['eq_mag_48', 'eq_mag_27'], // Soul Devourer Tome
  eq_mag_66: ['eq_mag_44', 'eq_mag_29'], // Mute Empress Rod
  eq_mag_67: ['eq_mag_43', 'eq_mag_31'], // Worldtree Essence Orb
  eq_mag_68: ['eq_mag_51', 'eq_mag_26'], // Golden Alchemist Mirror
  eq_mag_69: ['eq_mag_53', 'eq_mag_30'], // Pantheon Archon Halo
  eq_mag_70: ['eq_mag_55', 'eq_mag_35'], // Astral Genesis Staff

  // Defense Legendaries (eq_def_56..70)
  eq_def_56: ['eq_def_50', 'eq_def_34'], // Guardian Angel
  eq_def_57: ['eq_def_37', 'eq_def_18'], // Warmog Eternal Armor
  eq_def_58: ['eq_def_53', 'eq_def_30'], // Aegis of the Legion
  eq_def_59: ['eq_def_36', 'eq_def_22'], // Thornlord Carapace
  eq_def_60: ['eq_def_38', 'eq_def_19'], // JakSho Protean Plate
  eq_def_61: ['eq_def_49', 'eq_def_24'], // Immortal Shieldbow
  eq_def_62: ['eq_def_41', 'eq_def_25'], // Celestial Dawnplate
  eq_def_63: ['eq_def_40', 'eq_def_17'], // Voidproof Mantle
  eq_def_64: ['eq_def_42', 'eq_def_21'], // Ironwall Colossus
  eq_def_65: ['eq_def_51', 'eq_def_31'], // Phoenix Rebirth Mail
  eq_def_66: ['eq_def_44', 'eq_def_28'], // Dominion Warplate
  eq_def_67: ['eq_def_45', 'eq_def_29'], // Archon Sanctuary Shield
  eq_def_68: ['eq_def_52', 'eq_def_26'], // Golden Citadel Armor
  eq_def_69: ['eq_def_54', 'eq_def_33'], // Timeless Bastion
  eq_def_70: ['eq_def_55', 'eq_def_35'], // Monolith of Eternity
};

const RAW_EQUIPMENT_CATALOG: ChampionEquipmentItem[] = [
  ...ATTACK_ITEMS,
  ...MAGIC_ITEMS,
  ...DEFENSE_ITEMS,
];

const RAW_BY_ID: Record<string, ChampionEquipmentItem> = Object.fromEntries(
  RAW_EQUIPMENT_CATALOG.map((item) => [item.id, item])
);

export const CHAMPION_EQUIPMENT_CATALOG: ChampionEquipmentItem[] =
  RAW_EQUIPMENT_CATALOG.map((item) => {
    const recipe = LEGENDARY_RECIPES[item.id];
    if (!recipe || item.tier !== 'legendary') return item;
    const compSum = recipe.reduce((sum, cid) => sum + (RAW_BY_ID[cid]?.price ?? 0), 0);
    const combineCost = Math.max(250, Math.round((item.price - compSum) / 10) * 10);
    return {
      ...item,
      recipeIds: recipe,
      combineCost,
    };
  });

export const CHAMPION_EQUIPMENT_BY_ID: Record<string, ChampionEquipmentItem> =
  Object.fromEntries(CHAMPION_EQUIPMENT_CATALOG.map((item) => [item.id, item]));

let runtimeCustomEquipment: Record<string, ChampionEquipmentItem> = {};

/** Registers custom admin-created equipment items into the runtime lookup table (server & client). */
export function setCustomEquipmentCatalog(items?: ChampionEquipmentItem[]): void {
  const map: Record<string, ChampionEquipmentItem> = {};
  if (Array.isArray(items)) {
    for (const it of items) {
      if (it && typeof it.id === 'string' && it.id.trim()) {
        map[it.id] = {
          ...it,
          color: it.color || TIER_COLORS[it.tier] || TIER_COLORS.rare,
        };
      }
    }
  }
  runtimeCustomEquipment = map;
}

export function getAllEquipmentCatalog(): ChampionEquipmentItem[] {
  const customList = Object.values(runtimeCustomEquipment);
  if (customList.length === 0) return CHAMPION_EQUIPMENT_CATALOG;
  const customIds = new Set(customList.map((c) => c.id));
  return [
    ...customList,
    ...CHAMPION_EQUIPMENT_CATALOG.filter((item) => !customIds.has(item.id)),
  ];
}

export function getEquipmentBuildsInto(equipmentId: string): ChampionEquipmentItem[] {
  return getAllEquipmentCatalog().filter(
    (item) => item.recipeIds?.includes(equipmentId)
  );
}

export function getEquipmentCraftingPlan(
  equipmentId: string,
  ownedGearIds: string[],
  hasDiscount = false
): {
  isCraftOnly: boolean;
  components: { item: ChampionEquipmentItem; owned: boolean }[];
  allComponentsOwned: boolean;
  combineCost: number;
} {
  const item = getEquipmentItem(equipmentId);
  if (!item || !item.recipeIds || item.recipeIds.length === 0) {
    return {
      isCraftOnly: false,
      components: [],
      allComponentsOwned: true,
      combineCost: item
        ? hasDiscount
          ? Math.round(item.price * 0.8)
          : item.price
        : 0,
    };
  }
  const pool = [...ownedGearIds];
  const components = item.recipeIds.map((cid) => {
    const compItem = resolveEquipmentItem(cid);
    const idx = pool.indexOf(cid);
    const owned = idx >= 0;
    if (owned) pool.splice(idx, 1);
    return { item: compItem, owned };
  });
  const rawCombine = item.combineCost ?? 250;
  const combineCost = hasDiscount ? Math.round(rawCombine * 0.8) : rawCombine;
  return {
    isCraftOnly: true,
    components,
    allComponentsOwned: components.every((c) => c.owned),
    combineCost,
  };
}

export function getEquipmentItem(id: string): ChampionEquipmentItem | undefined {
  return runtimeCustomEquipment[id] ?? CHAMPION_EQUIPMENT_BY_ID[id];
}

export function resolveEquipmentItem(id: string): ChampionEquipmentItem {
  const found = getEquipmentItem(id);
  if (found) return found;
  const label = id
    .replace(/^eq_(atk|mag|def)_/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return {
    id,
    name: label ? `Relic ${label}` : 'Unknown Gear',
    category: id.startsWith('eq_mag_') ? 'magic' : id.startsWith('eq_def_') ? 'defense' : 'attack',
    tier: 'common',
    price: 190,
    color: TIER_COLORS.common,
    shortTag: 'GEAR',
    stats: { maxHpFlat: 300 },
  };
}

export function getEquipmentSellPrice(item: ChampionEquipmentItem): number {
  return Math.max(20, Math.round(item.price * 0.6));
}

export function formatEquipmentStatsSummary(stats: ChampionEquipmentStats): string[] {
  const out: string[] = [];
  if (stats.attackPct) out.push(`+${stats.attackPct}% ATK`);
  if (stats.magicPct) out.push(`+${stats.magicPct}% MAG`);
  if (stats.defensePct) out.push(`+${stats.defensePct}% DEF`);
  if (stats.maxHpFlat) {
    out.push(
      stats.maxHpFlat >= 1000
        ? `+${(stats.maxHpFlat / 1000).toFixed(stats.maxHpFlat % 1000 === 0 ? 0 : 1)}K HP`
        : `+${stats.maxHpFlat} HP`
    );
  }
  if (stats.armorFlat) out.push(`+${stats.armorFlat} ARM`);
  if (stats.magicResistFlat) out.push(`+${stats.magicResistFlat} MR`);
  if (stats.critChancePct) out.push(`+${stats.critChancePct}% CRIT`);
  if (stats.critDamagePct) out.push(`+${stats.critDamagePct}% CDMG`);
  if (stats.lifestealPct) out.push(`+${stats.lifestealPct}% LS`);
  if (stats.spellVampPct) out.push(`+${stats.spellVampPct}% SV`);
  if (stats.armorPenPct) out.push(`+${stats.armorPenPct}% APEN`);
  if (stats.magicPenPct) out.push(`+${stats.magicPenPct}% MPEN`);
  if (stats.damageReductionPct) out.push(`+${stats.damageReductionPct}% DR`);
  if (stats.startBlockFlat) {
    out.push(
      stats.startBlockFlat >= 1000
        ? `+${(stats.startBlockFlat / 1000).toFixed(stats.startBlockFlat % 1000 === 0 ? 0 : 1)}K BLK`
        : `+${stats.startBlockFlat} BLK`
    );
  }
  if (stats.thornsPct) out.push(`+${stats.thornsPct}% THRN`);
  if (stats.bonusEnergy) out.push(`+${stats.bonusEnergy} EN`);
  if (stats.bonusEssencePerTurn) out.push(`+${stats.bonusEssencePerTurn} ES/t`);
  if (stats.bonusDrawFirstTurn) out.push(`+${stats.bonusDrawFirstTurn} DRW`);
  if (stats.hpRegenPctPerTurn) out.push(`+${stats.hpRegenPctPerTurn}% REG/t`);
  if (stats.grievousWoundsPct) out.push(`-${stats.grievousWoundsPct}% LS`);
  return out;
}

export interface ComputedGearTotals {
  stats: Required<ChampionEquipmentStats>;
  passives: Partial<Record<ChampionEquipmentPassiveType, { value: number; name: string }>>;
}

export function computePlayerGearTotals(equippedGearIds?: string[]): ComputedGearTotals {
  const stats: Required<ChampionEquipmentStats> = {
    attackPct: 0,
    magicPct: 0,
    defensePct: 0,
    maxHpFlat: 0,
    armorFlat: 0,
    magicResistFlat: 0,
    critChancePct: 0,
    critDamagePct: 0,
    lifestealPct: 0,
    spellVampPct: 0,
    armorPenPct: 0,
    magicPenPct: 0,
    damageReductionPct: 0,
    startBlockFlat: 0,
    thornsPct: 0,
    bonusEnergy: 0,
    bonusEssencePerTurn: 0,
    bonusDrawFirstTurn: 0,
    hpRegenPctPerTurn: 0,
    grievousWoundsPct: 0,
  };
  const passives: Partial<
    Record<ChampionEquipmentPassiveType, { value: number; name: string }>
  > = {};

  const ids = (equippedGearIds ?? []).slice(0, MAX_EQUIPPED_GEAR_SLOTS);
  for (const id of ids) {
    const item = CHAMPION_EQUIPMENT_BY_ID[id];
    if (!item) continue;
    const s = item.stats;
    stats.attackPct += s.attackPct ?? 0;
    stats.magicPct += s.magicPct ?? 0;
    stats.defensePct += s.defensePct ?? 0;
    stats.maxHpFlat += s.maxHpFlat ?? 0;
    stats.armorFlat += s.armorFlat ?? 0;
    stats.magicResistFlat += s.magicResistFlat ?? 0;
    stats.critChancePct += s.critChancePct ?? 0;
    stats.critDamagePct += s.critDamagePct ?? 0;
    stats.lifestealPct += s.lifestealPct ?? 0;
    stats.spellVampPct += s.spellVampPct ?? 0;
    stats.armorPenPct += s.armorPenPct ?? 0;
    stats.magicPenPct += s.magicPenPct ?? 0;
    stats.damageReductionPct += s.damageReductionPct ?? 0;
    stats.startBlockFlat += s.startBlockFlat ?? 0;
    stats.thornsPct += s.thornsPct ?? 0;
    stats.bonusEnergy += s.bonusEnergy ?? 0;
    stats.bonusEssencePerTurn += s.bonusEssencePerTurn ?? 0;
    stats.bonusDrawFirstTurn += s.bonusDrawFirstTurn ?? 0;
    stats.hpRegenPctPerTurn += s.hpRegenPctPerTurn ?? 0;
    stats.grievousWoundsPct += s.grievousWoundsPct ?? 0;

    if (item.uniquePassive) {
      const existing = passives[item.uniquePassive.type];
      if (!existing || item.uniquePassive.value > existing.value) {
        passives[item.uniquePassive.type] = {
          value: item.uniquePassive.value,
          name: item.uniquePassive.name,
        };
      }
    }
  }

  // Enforce safe MOBA combat caps
  stats.armorPenPct = Math.min(75, stats.armorPenPct);
  stats.magicPenPct = Math.min(75, stats.magicPenPct);
  stats.damageReductionPct = Math.min(45, stats.damageReductionPct);
  stats.thornsPct = Math.min(60, stats.thornsPct);
  stats.bonusEnergy = Math.min(3, stats.bonusEnergy);
  stats.bonusDrawFirstTurn = Math.min(3, stats.bonusDrawFirstTurn);
  stats.hpRegenPctPerTurn = Math.min(18, stats.hpRegenPctPerTurn);
  stats.grievousWoundsPct = Math.min(65, stats.grievousWoundsPct);

  return { stats, passives };
}
