import type {
  ChampionComboColor,
  ChampionCostType,
  ChampionExpeditionConfig,
  ChampionItemId,
  ChampionRole,
  ChampionRuneId,
  ChampionSkillCard,
  ChampionStatusKind,
  ExpeditionNodeType,
} from './types.js';

export const DEFAULT_EXPEDITION_CONFIG: ChampionExpeditionConfig = {
  totalStages: 22,
  midBossStage: 11,
  lateBossStage: 17,
  startingGold: 180,
  drawPerTurn: 2,
  initialHandSize: 5,
  maxHandSize: 10,
  safeZoneChancePct: 24,
  eliteChancePct: 22,
  eventChancePct: 20,
  campfireHealPct: 40,
};

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeExpeditionConfig(
  raw?: Partial<ChampionExpeditionConfig>
): ChampionExpeditionConfig {
  const totalStages = clampInt(
    raw?.totalStages,
    5,
    30,
    DEFAULT_EXPEDITION_CONFIG.totalStages
  );
  const rawMid = raw?.midBossStage;
  const midBossStage =
    rawMid === 0
      ? undefined
      : clampInt(rawMid, 3, Math.max(3, totalStages - 2), Math.max(3, Math.round(totalStages / 2)));

  const rawLate = raw?.lateBossStage;
  let lateBossStage: number | undefined;
  if (rawLate === 0 || totalStages <= 7) {
    lateBossStage = undefined;
  } else {
    const minLate = Math.min(totalStages - 2, (midBossStage ?? 3) + 2);
    const maxLate = Math.max(minLate, totalStages - 2);
    const defaultLate = Math.max(
      minLate,
      Math.min(maxLate, Math.round(totalStages * 0.77))
    );
    const candidate = clampInt(rawLate, minLate, maxLate, defaultLate);
    lateBossStage =
      midBossStage !== undefined && candidate <= midBossStage
        ? undefined
        : candidate >= totalStages
          ? undefined
          : candidate;
  }

  return {
    totalStages,
    midBossStage,
    lateBossStage,
    startingGold: clampInt(raw?.startingGold, 0, 1000, DEFAULT_EXPEDITION_CONFIG.startingGold),
    drawPerTurn: clampInt(raw?.drawPerTurn, 1, 5, DEFAULT_EXPEDITION_CONFIG.drawPerTurn),
    initialHandSize: clampInt(raw?.initialHandSize, 3, 8, DEFAULT_EXPEDITION_CONFIG.initialHandSize),
    maxHandSize: clampInt(raw?.maxHandSize, 5, 12, DEFAULT_EXPEDITION_CONFIG.maxHandSize),
    safeZoneChancePct: clampInt(raw?.safeZoneChancePct, 5, 50, DEFAULT_EXPEDITION_CONFIG.safeZoneChancePct),
    eliteChancePct: clampInt(raw?.eliteChancePct, 0, 50, DEFAULT_EXPEDITION_CONFIG.eliteChancePct),
    eventChancePct: clampInt(raw?.eventChancePct, 0, 45, DEFAULT_EXPEDITION_CONFIG.eventChancePct),
    campfireHealPct: clampInt(raw?.campfireHealPct, 15, 100, DEFAULT_EXPEDITION_CONFIG.campfireHealPct),
  };
}

export const CHAMPION_COST_META: Record<
  ChampionCostType,
  {
    id: ChampionCostType;
    label: string;
    shortUnit: string;
    color: string;
    bgCls: string;
    desc: string;
  }
> = {
  mana: {
    id: 'mana',
    label: 'Mana (EN)',
    shortUnit: 'EN',
    color: '#F4D98B',
    bgCls: 'bg-[#2B2010] border-[#F4D98B] text-[#F4D98B]',
    desc: 'Menggunakan Energy / Mana standar setiap giliran.',
  },
  health: {
    id: 'health',
    label: 'Health Cost (5% HP)',
    shortUnit: 'HP',
    color: '#FB7185',
    bgCls: 'bg-[#451119] border-[#FB7185] text-[#FECDD3]',
    desc: 'Mengorbankan 5% Max HP per satuan biaya (Berserker).',
  },
  essence: {
    id: 'essence',
    label: 'Earth Essence',
    shortUnit: 'ES',
    color: '#34D399',
    bgCls: 'bg-[#0F2E22] border-[#34D399] text-[#A7F3D0]',
    desc: 'Menggunakan Earth Essence (bertambah +1 tiap awal ronde).',
  },
  poison: {
    id: 'poison',
    label: 'Poison Cost (5x)',
    shortUnit: 'PSN',
    color: '#A3E635',
    bgCls: 'bg-[#1D2D0E] border-[#A3E635] text-[#D9F99D]',
    desc: 'Mengonsumsi 5 tumpukan Poison pada diri sendiri per satuan biaya.',
  },
};

export const CHAMPION_COMBO_META: Record<
  ChampionComboColor,
  {
    id: ChampionComboColor;
    label: string;
    attrTag: string;
    color: string;
    badgeCls: string;
    thresholdEffect: string;
  }
> = {
  green: {
    id: 'green',
    label: 'Green Flame · AGI',
    attrTag: 'AGI',
    color: '#4ADE80',
    badgeCls: 'bg-[#0F2D1C] border-[#4ADE80] text-[#86EFAC]',
    thresholdEffect: 'Kelipatan 3: Tarik +1 Kartu ekstra ke tangan!',
  },
  blue: {
    id: 'blue',
    label: 'Blue Flame · INT',
    attrTag: 'INT',
    color: '#38BDF8',
    badgeCls: 'bg-[#0F2438] border-[#38BDF8] text-[#BAE6FD]',
    thresholdEffect: 'Kelipatan 3: Pulihkan +1 Mana & +1 Earth Essence!',
  },
  red: {
    id: 'red',
    label: 'Red Flame · STR',
    attrTag: 'STR',
    color: '#F87171',
    badgeCls: 'bg-[#3B1114] border-[#F87171] text-[#FECACA]',
    thresholdEffect: 'Kelipatan 3: Ledakan ATK +25%/+50% & +450 Block!',
  },
  purple: {
    id: 'purple',
    label: 'Purple Flame · PURE',
    attrTag: 'PURE',
    color: '#C084FC',
    badgeCls: 'bg-[#28133B] border-[#C084FC] text-[#E9D5FF]',
    thresholdEffect: 'Wildcard: Menyambung rantai warna apapun tanpa memutus kombo!',
  },
};

export function inferCardComboColor(card: ChampionSkillCard): ChampionComboColor {
  if (card.comboColor) return card.comboColor;
  if (card.isPowerCard) return 'purple';
  if (card.category === 'spell') return 'blue';
  if (card.category === 'skill') {
    return (card.drawCards ?? 0) > 0 || (card.gainEnergy ?? 0) > 0 ? 'green' : 'blue';
  }
  if (card.category === 'defend') return 'red';
  return 'red';
}

export function getEffectiveCardCost(card: ChampionSkillCard): number {
  const base = Math.max(0, Math.round(card.energyCost ?? 0));
  if (card.isXCost) return base;
  const upg = Math.max(0, Math.round(card.upgradeLevel ?? 0));
  if (upg >= 2 && base >= 2) {
    return base - 1;
  }
  return base;
}

export function getCardUpgradeMultiplier(card: ChampionSkillCard): number {
  const upg = Math.max(0, Math.min(3, Math.round(card.upgradeLevel ?? 0)));
  return 1 + upg * 0.25;
}

export interface ChampionRuneMeta {
  id: ChampionRuneId;
  name: string;
  shortTag: string;
  color: string;
  price: number;
  description: string;
  /** True for exclusive high-tier runes obtainable ONLY via Combine Craft (never sold or dropped). */
  craftOnly?: boolean;
  /** Tier of crafted rune: 2 = 2-Rune Synergy, 3 = 3-Rune Mythic Craft */
  craftTier?: 2 | 3;
  /** Ingredient base rune IDs required to craft this rune */
  recipeIngredients?: ChampionRuneId[];
}

export interface ChampionRuneRecipe {
  id: string;
  resultRuneId: ChampionRuneId;
  ingredients: ChampionRuneId[];
  tier: 2 | 3;
}

export const CHAMPION_RUNES: ChampionRuneMeta[] = [
  {
    id: 'eternal_rune',
    name: 'Eternal Rune',
    shortTag: 'ETERNAL',
    color: '#FACC15',
    price: 85,
    description: 'Kartu tidak terbakar (Burn) setelah dimainkan — selalu kembali ke deck.',
  },
  {
    id: 'surge_rune',
    name: 'Surge Rune',
    shortTag: 'SURGE',
    color: '#38BDF8',
    price: 90,
    description: '+1 Mana saat dimainkan & +1 poin Kombo Api ekstra.',
  },
  {
    id: 'crimson_rune',
    name: 'Crimson Rune',
    shortTag: 'DMG+35%',
    color: '#F43F5E',
    price: 75,
    description: 'Menambah +35% damage kartu dan menerapkan 1 stack Bleeding ke target.',
  },
  {
    id: 'aegis_rune',
    name: 'Aegis Rune',
    shortTag: 'BLK+35%',
    color: '#60A5FA',
    price: 70,
    description: 'Menambah +35% Block dari kartu atau memberi +350 Block dasar.',
  },
  {
    id: 'echo_rune',
    name: 'Echo Rune',
    shortTag: 'ECHO',
    color: '#C084FC',
    price: 110,
    description: 'Memicu gema kedua bernilai 50% damage/block/heal secara otomatis.',
  },
  {
    id: 'vampiric_rune',
    name: 'Bloodfang Rune',
    shortTag: 'LIFESTEAL',
    color: '#FB7185',
    price: 80,
    description: 'Menyerap 20% damage serangan kartu ini menjadi HP pemakai.',
  },
  {
    id: 'pure_rune',
    name: 'Pure Flame Rune',
    shortTag: 'PURE',
    color: '#E879F9',
    price: 95,
    description: 'Mengubah warna api kartu menjadi Ungu (Pure) agar tidak memutus kombo.',
  },
  {
    id: 'swift_rune',
    name: 'Gale Swift Rune',
    shortTag: 'DRAW+1',
    color: '#4ADE80',
    price: 85,
    description: 'Otomatis menarik +1 kartu baru ke tangan saat kartu ini dimainkan.',
  },
  {
    id: 'frost_rune',
    name: 'Glacier Frost Rune',
    shortTag: 'FROZEN',
    color: '#7DD3FC',
    price: 90,
    description: 'Menerapkan status Frozen (2 giliran) ke target serangan untuk memotong damage musuh.',
  },
  {
    id: 'inferno_rune',
    name: 'Inferno Ember Rune',
    shortTag: 'BURN+3',
    color: '#FB923C',
    price: 85,
    description: 'Menambah +20% damage kartu dan menerapkan 3 stack Burning ke target.',
  },
  {
    id: 'venom_rune',
    name: 'Viper Venom Rune',
    shortTag: 'PSN+3',
    color: '#A3E635',
    price: 80,
    description: 'Menerapkan 3 stack Poisoned ke target serta memberi +2 Poison stack pada diri.',
  },
  {
    id: 'precision_rune',
    name: 'Hawk Precision Rune',
    shortTag: 'CRIT+35%',
    color: '#FBBF24',
    price: 95,
    description: '+35% Crit Chance untuk serangan kartu ini dan menerapkan Marked (2 giliran).',
  },
  {
    id: 'pierce_rune',
    name: 'Sunder Pierce Rune',
    shortTag: 'PIERCE',
    color: '#E11D48',
    price: 100,
    description: 'Menembus barisan Garda Depan dan mengabaikan 40% Armor serta Block musuh.',
  },
  {
    id: 'thorns_rune',
    name: 'Bramble Thorns Rune',
    shortTag: 'THORNS',
    color: '#10B981',
    price: 80,
    description: 'Memberi status Thorns (2 giliran) yang memantulkan 30% serangan musuh kembali.',
  },
  {
    id: 'overcharge_rune',
    name: 'Overcharge Rune',
    shortTag: 'OVR+50%',
    color: '#A855F7',
    price: 110,
    description: '+50% damage kartu, namun kartu terbakar (Burn) kecuali memiliki Eternal Rune.',
  },
  {
    id: 'sanctuary_rune',
    name: 'Sanctuary Rune',
    shortTag: 'HEAL+REG',
    color: '#FDE68A',
    price: 90,
    description: 'Memulihkan +8% Max HP pemakai dan memberi status Regen (2 giliran).',
  },
];

/**
 * Exclusive Craft-Only Runes — NEVER sold in Merchant and NEVER dropped as rewards.
 * Obtainable ONLY by combining 2 or 3 base runes via Rune Combine.
 */
export const CHAMPION_CRAFTED_RUNES: ChampionRuneMeta[] = [
  {
    id: 'blood_inferno_rune',
    name: 'Blood Inferno Rune',
    shortTag: 'BLD+BRN',
    color: '#FB7185',
    price: 260,
    craftOnly: true,
    craftTier: 2,
    recipeIngredients: ['crimson_rune', 'inferno_rune'],
    description:
      '[CRAFT ONLY · 2 RUNE] +52% DMG & +30% Fire DMG, menerapkan Bleeding + Burning secara bersamaan.',
  },
  {
    id: 'glacial_aegis_rune',
    name: 'Glacial Aegis Rune',
    shortTag: 'ICE+BLK',
    color: '#38BDF8',
    price: 250,
    craftOnly: true,
    craftTier: 2,
    recipeIngredients: ['aegis_rune', 'frost_rune'],
    description:
      '[CRAFT ONLY · 2 RUNE] +52% Block (atau +350 Block dasar) & membekukan target dengan Frozen.',
  },
  {
    id: 'phantom_pierce_rune',
    name: 'Phantom Pierce Rune',
    shortTag: 'CRT+PRC',
    color: '#F59E0B',
    price: 280,
    craftOnly: true,
    craftTier: 2,
    recipeIngredients: ['precision_rune', 'pierce_rune'],
    description:
      '[CRAFT ONLY · 2 RUNE] +35% Crit Chance, menembus Garda Depan, mengabaikan 40% Armor & menerapkan Marked.',
  },
  {
    id: 'eternal_overcharge_rune',
    name: 'Eternal Overcharge Rune',
    shortTag: 'ETR+OVR',
    color: '#D946EF',
    price: 290,
    craftOnly: true,
    craftTier: 2,
    recipeIngredients: ['eternal_rune', 'overcharge_rune'],
    description:
      '[CRAFT ONLY · 2 RUNE] +75% Damage kartu tanpa pernah terbakar (Burn) — selalu kembali ke deck!',
  },
  {
    id: 'cataclysm_rune',
    name: 'Cataclysm Apex Rune',
    shortTag: 'CATACLYSM',
    color: '#F43F5E',
    price: 450,
    craftOnly: true,
    craftTier: 3,
    recipeIngredients: ['crimson_rune', 'inferno_rune', 'echo_rune'],
    description:
      '[CRAFT ONLY · 3 RUNE] Sinergi Awakened 2x: +70% Crimson, +40% Inferno, Bleeding + Burning & 100% Echo!',
  },
  {
    id: 'immortal_bastion_rune',
    name: 'Immortal Bastion Rune',
    shortTag: 'BASTION',
    color: '#34D399',
    price: 440,
    craftOnly: true,
    craftTier: 3,
    recipeIngredients: ['aegis_rune', 'sanctuary_rune', 'thorns_rune'],
    description:
      '[CRAFT ONLY · 3 RUNE] Sinergi Awakened 2x: +70% Block, pulih +16% Max HP, Regen & Thorns sekaligus!',
  },
  {
    id: 'arcane_tempest_rune',
    name: 'Arcane Tempest Rune',
    shortTag: 'TEMPEST',
    color: '#60A5FA',
    price: 460,
    craftOnly: true,
    craftTier: 3,
    recipeIngredients: ['surge_rune', 'swift_rune', 'echo_rune'],
    description:
      '[CRAFT ONLY · 3 RUNE] Sinergi Awakened 2x: +2 Mana, +1 Kombo, Draw +2 kartu & 100% Echo otomatis!',
  },
  {
    id: 'abyssal_reaper_rune',
    name: 'Abyssal Reaper Rune',
    shortTag: 'REAPER',
    color: '#A3E635',
    price: 450,
    craftOnly: true,
    craftTier: 3,
    recipeIngredients: ['vampiric_rune', 'venom_rune', 'pierce_rune'],
    description:
      '[CRAFT ONLY · 3 RUNE] Sinergi Awakened 2x: 40% Lifesteal, Poisoned +3, menembus Garda Depan & 40% Armor!',
  },
];

export const CHAMPION_RUNE_RECIPES: ChampionRuneRecipe[] = CHAMPION_CRAFTED_RUNES.map((r) => ({
  id: `recipe_${r.id}`,
  resultRuneId: r.id,
  ingredients: r.recipeIngredients ?? [],
  tier: r.craftTier ?? 2,
}));

export function findRuneCombineRecipe(runeIds: string[]): ChampionRuneRecipe | null {
  if (runeIds.length < 2 || runeIds.length > 3) return null;
  const normalized = runeIds.map((id) => getBaseRuneId(id)).sort();
  for (const recipe of CHAMPION_RUNE_RECIPES) {
    if (recipe.ingredients.length !== normalized.length) continue;
    const req = [...recipe.ingredients].sort();
    let match = true;
    for (let i = 0; i < req.length; i++) {
      if (req[i] !== normalized[i]) {
        match = false;
        break;
      }
    }
    if (match) return recipe;
  }
  return null;
}

export function getCraftedRuneMeta(id: string): ChampionRuneMeta | undefined {
  const baseId = getBaseRuneId(id);
  return CHAMPION_CRAFTED_RUNES.find((r) => r.id === baseId);
}

export interface ChampionRunPassiveMeta {
  id: string;
  name: string;
  color: string;
  description: string;
}

export const CHAMPION_RUN_PASSIVES: ChampionRunPassiveMeta[] = [
  {
    id: 'red_flame_blessing',
    name: 'Red Flame Blessing',
    color: '#F87171',
    description: 'Semua serangan mendapat +20% Attack dan bonus kombo STR makin mematikan.',
  },
  {
    id: 'blue_mana_fountain',
    name: 'Arcane Mana Fountain',
    color: '#38BDF8',
    description: '+1 Max Mana permanen selama ekspedisi berlangsung.',
  },
  {
    id: 'infinite_hand',
    name: 'Infinite Grasp',
    color: '#4ADE80',
    description: '+1 Card Draw ekstra setiap giliran baru & batas tangan +2.',
  },
  {
    id: 'berserker_rage',
    name: 'Berserker Rage',
    color: '#FB7185',
    description: '+15% Crit Chance, +30% Critical Damage & +15% Lifesteal saat HP < 60%.',
  },
  {
    id: 'terramancer_core',
    name: 'Terramancer Core',
    color: '#34D399',
    description: 'Mulai pertempuran dengan 3 Earth Essence & +2 Essence tiap giliran.',
  },
  {
    id: 'venom_blood',
    name: 'Venomancer Blood',
    color: '#A3E635',
    description: 'Dapatkan +5 Poison stack diri tiap giliran & serangan menerapkan Poison.',
  },
  {
    id: 'combo_master',
    name: 'Flame Chain Master',
    color: '#C084FC',
    description: 'Setiap kartu memberi +1 poin Kombo Api ekstra di rantai mana pun.',
  },
  {
    id: 'merchant_greed',
    name: 'Merchant Pact',
    color: '#FACC15',
    description: 'Perolehan Gold +35% setelah battle & diskon 20% di semua Merchant.',
  },
  {
    id: 'thorned_bulwark',
    name: 'Thorned Bulwark',
    color: '#10B981',
    description: 'Mulai pertempuran dengan status Thorns (3 giliran) dan memantulkan serangan musuh.',
  },
  {
    id: 'phoenix_ember',
    name: 'Phoenix Ember',
    color: '#FB923C',
    description: 'Sekali per pertempuran, saat HP habis langsung bangkit dengan 35% HP & Enraged!',
  },
  {
    id: 'assassin_mark',
    name: 'Assassin Mark',
    color: '#E11D48',
    description: 'Serangan pertama tiap pertempuran menerapkan Marked (3 giliran) & +25% Crit Chance.',
  },
  {
    id: 'arcane_surge',
    name: 'Arcane Surge',
    color: '#38BDF8',
    description: 'Setiap kartu ke-3 yang dimainkan dalam 1 ronde memulihkan +1 Mana instan.',
  },
  {
    id: 'blood_pact',
    name: 'Blood Pact',
    color: '#F43F5E',
    description: '+25% Attack & +10% Lifesteal permanen untuk seluruh kartu serangan.',
  },
  {
    id: 'frostbite_aura',
    name: 'Frostbite Aura',
    color: '#7DD3FC',
    description: 'Setiap awal pertempuran, seluruh musuh langsung terkena Frozen (2 giliran).',
  },
  {
    id: 'shadow_cloak',
    name: 'Shadow Cloak',
    color: '#A78BFA',
    description: 'Mulai pertempuran dengan status Stealth (1 giliran) untuk menghindari serangan pertama.',
  },
  {
    id: 'alchemist_satchel',
    name: 'Alchemist Satchel',
    color: '#FBBF24',
    description: 'Efek seluruh Item +35% lebih kuat & peluang drop Item setelah battle meningkat ke 75%.',
  },
];

export const ARCHETYPE_REWARD_CARDS: ChampionSkillCard[] = [
  {
    id: 'ag_berserk_cleave',
    name: 'Bloodshed Cleave',
    category: 'attack',
    energyCost: 1,
    costType: 'health',
    comboColor: 'red',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'physical',
    damageFormula: 'ATK * 4 + 2d10 * 75',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Berserker Pantheon',
    description: 'Health Cost (5% HP): Mengorbankan sedikit darah untuk tebasan fisik buas menembus Garda.',
  },
  {
    id: 'ag_blood_offering',
    name: 'Crimson Offering',
    category: 'skill',
    energyCost: 1,
    costType: 'health',
    comboColor: 'purple',
    comboValue: 1,
    target: 'self',
    gainEnergy: 2,
    drawCards: 2,
    gainEssence: 1,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Berserker Ritual',
    description: 'Health Cost (5% HP): Tarik +2 kartu, pulihkan +2 Mana & +1 Essence tanpa memutus kombo.',
  },
  {
    id: 'ag_terra_bastion',
    name: 'Earthen Monolith',
    category: 'defend',
    energyCost: 1,
    costType: 'essence',
    comboColor: 'red',
    comboValue: 2,
    target: 'all_allies',
    blockFormula: 'ARM * 3 + PWR * 2 + 1200',
    applyStatus: 'shielded',
    statusDuration: 3,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Terramancer Order',
    description: 'Earth Essence: Membangun benteng batu raksasa untuk seluruh party.',
  },
  {
    id: 'ag_terra_quake',
    name: 'Tectonic Cataclysm',
    category: 'spell',
    energyCost: 2,
    costType: 'essence',
    comboColor: 'red',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'physical',
    damageFormula: 'PWR * 4 + ARM * 2 + 2d10 * 80',
    applyStatus: 'vulnerable',
    statusDuration: 2,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Terramancer Order',
    description: '2 Earth Essence: Mengguncang seluruh musuh dan menerapkan Vulnerable.',
  },
  {
    id: 'ag_venom_infusion',
    name: 'Venom Brew',
    category: 'skill',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 1,
    target: 'self',
    gainSelfPoison: 10,
    drawCards: 1,
    blockFormula: 'PWR * 2 + 400',
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Venomancer Alchemy',
    description: 'Mengisi +10 tumpukan Poison diri sendiri untuk bahan bakar skill Venom & tarik +1 kartu.',
  },
  {
    id: 'ag_venom_burst',
    name: 'Toxic Detonation',
    category: 'spell',
    energyCost: 1,
    costType: 'poison',
    comboColor: 'green',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: 'MAG * 3 + PWR * 2 + 2d8 * 70',
    applyStatus: 'poisoned',
    statusDuration: 3,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Venomancer Alchemy',
    description: 'Poison Cost (5x stack): Meledakkan racun ke semua musuh + Poisoned 3 giliran.',
  },
  {
    id: 'ag_chrono_x_surge',
    name: 'X-Astral Nova',
    category: 'spell',
    energyCost: 1,
    costType: 'mana',
    isXCost: true,
    comboColor: 'blue',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: '(MAG * 2 + PWR * 2) * X + 600',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Archmage Pantheon',
    description: 'X-Cost (Mana): Menghabiskan seluruh Mana tersisa; ledakan kosmik dikalikan X!',
  },
  {
    id: 'ag_terra_x_fortress',
    name: 'X-Titan Aegis',
    category: 'defend',
    energyCost: 1,
    costType: 'essence',
    isXCost: true,
    comboColor: 'purple',
    comboValue: 2,
    target: 'self',
    blockFormula: '(ARM * 2 + PWR * 2) * X + 500',
    healFormula: 'PWR * X + 300',
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Titan Guardian',
    description: 'X-Cost (Essence): Menghabiskan seluruh Earth Essence menjadi Block & Heal raksasa!',
  },
  {
    id: 'ag_gale_chain',
    name: 'Tempest Flow',
    category: 'skill',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 2,
    target: 'self',
    drawCards: 2,
    gainEnergy: 1,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Windrunner Guild',
    description: 'Rantai AGI Hijau (+2 Flame): Menarik +2 kartu baru & memulihkan +1 Mana.',
  },
  {
    id: 'ag_mana_catalyst',
    name: 'Astral Catalyst',
    category: 'spell',
    energyCost: 0,
    costType: 'mana',
    comboColor: 'blue',
    comboValue: 2,
    target: 'self',
    gainEnergy: 2,
    gainEssence: 1,
    burnAfterPlay: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Arcane Vault',
    description: '0 Mana · Burn: Langsung menambah +2 Mana, +1 Earth Essence & +2 Flame Biru.',
  },
  {
    id: 'ag_pure_harmony',
    name: 'Celestial Wildcard',
    category: 'attack',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'true',
    damageFormula: 'PWR * 3 + 2d8 * 55',
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Celestial Crossroads',
    description: 'Pure Purple (+2 Flame): True Damage menembus Armor tanpa pernah memutus rantai kombo!',
  },
  {
    id: 'ag_immortal_remedy',
    name: 'Divine Elixir',
    category: 'spell',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 1,
    target: 'all_allies',
    healFormula: 'MAX_HP / 5 + PWR * 2',
    applyStatus: 'blessed',
    statusDuration: 2,
    burnAfterPlay: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Sanctuary Cleric',
    description: 'Burn: Memulihkan >20% Max HP seluruh party dan memberi Blessed.',
  },
  {
    id: 'ag_thorn_barricade',
    name: 'Thorn Barricade',
    category: 'defend',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 2,
    target: 'self',
    blockFormula: 'ARM * 3 + PWR * 2 + 1000',
    applyStatus: 'thorns',
    statusDuration: 3,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Warden of Thorns',
    description: 'Membangun Block kokoh dan memasang Thorns (3 giliran) untuk memantulkan damage musuh.',
  },
  {
    id: 'ag_shadow_step',
    name: 'Shadow Step',
    category: 'skill',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'green',
    comboValue: 2,
    target: 'self',
    drawCards: 2,
    applyStatus: 'stealth',
    statusDuration: 1,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Nightblade Guild',
    description: 'Masuk mode Stealth (menghindari 1 serangan musuh) dan menarik +2 kartu baru.',
  },
  {
    id: 'ag_silence_seal',
    name: 'Silence Seal',
    category: 'spell',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'blue',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'magic',
    damageFormula: 'MAG * 2 + PWR * 2 + 1d10 * 55',
    applyStatus: 'silenced',
    statusDuration: 2,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Inquisitor Order',
    description: 'Serangan sihir penembus Garda yang menerapkan Silenced (2 giliran) ke musuh.',
  },
  {
    id: 'ag_berserk_frenzy',
    name: 'Berserk Frenzy',
    category: 'skill',
    energyCost: 1,
    costType: 'health',
    comboColor: 'red',
    comboValue: 2,
    target: 'self',
    gainEnergy: 1,
    drawCards: 1,
    applyStatus: 'enraged',
    statusDuration: 3,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Crimson Warband',
    description: 'Health Cost (5% HP): Masuk status Enraged (+35% ATK, +20% DMG diterima) & +1 Mana.',
  },
  {
    id: 'ag_frost_shatter',
    name: 'Frost Shatter',
    category: 'spell',
    energyCost: 2,
    costType: 'mana',
    comboColor: 'blue',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: 'MAG * 3 + PWR * 2 + 2d8 * 65',
    applyStatus: 'frozen',
    statusDuration: 2,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Cryomancer Sanctum',
    description: 'Menghantam seluruh musuh dengan badai es dan membekukan (Frozen 2 giliran).',
  },
  {
    id: 'ag_venom_x_plague',
    name: 'X-Plague Burst',
    category: 'spell',
    energyCost: 1,
    costType: 'poison',
    isXCost: true,
    comboColor: 'green',
    comboValue: 2,
    target: 'all_enemies',
    damageType: 'magic',
    damageFormula: '(MAG * 2 + PWR * 3) * X + 500',
    applyStatus: 'poisoned',
    statusDuration: 3,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Plague Alchemist',
    description: 'X-Cost (Poison 5x): Meledakkan seluruh tumpukan racun diri ke semua musuh!',
  },
  {
    id: 'ag_holy_sanctuary',
    name: 'Holy Sanctuary',
    category: 'defend',
    energyCost: 2,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 2,
    target: 'all_allies',
    blockFormula: 'PWR * 2 + ARM * 2 + 900',
    healFormula: 'MAX_HP / 8 + PWR',
    applyStatus: 'regen',
    statusDuration: 3,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Dawn Cathedral',
    description: 'Memberi Block, Heal, dan Regen (3 giliran) kepada seluruh anggota party.',
  },
  {
    id: 'ag_executioner_mark',
    name: 'Executioner Mark',
    category: 'attack',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'red',
    comboValue: 2,
    target: 'single_enemy',
    damageType: 'physical',
    damageFormula: 'ATK * 3 + 2d10 * 60',
    applyStatus: 'marked',
    statusDuration: 3,
    pierceFrontRow: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797410775024_slash.webp',
    sourceChampionName: 'Bounty Syndicate',
    description: 'Tebasan presisi penembus Garda yang menandai musuh (Marked +35% damage diterima).',
  },
  {
    id: 'ag_guardian_taunt',
    name: 'Vanguard Provoke',
    category: 'defend',
    energyCost: 1,
    costType: 'mana',
    comboColor: 'red',
    comboValue: 2,
    target: 'self',
    blockFormula: 'ARM * 3 + PWR * 2 + 1100',
    applyStatus: 'taunt',
    statusDuration: 2,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411102466_shield.webp',
    sourceChampionName: 'Iron Vanguard',
    description: 'Membangun Block kokoh, menarik semua serangan tunggal musuh (Taunt 2t) & Thorns (2t).',
  },
  {
    id: 'ag_phoenix_revival',
    name: 'Phoenix Revival',
    category: 'spell',
    energyCost: 2,
    costType: 'mana',
    comboColor: 'purple',
    comboValue: 2,
    target: 'all_allies',
    healFormula: 'MAX_HP / 5 + PWR * 2',
    applyStatus: 'blessed',
    statusDuration: 2,
    burnAfterPlay: true,
    copiesInDeck: 1,
    artUrl: '/uploads/art/1797411408615_Ascend.webp',
    sourceChampionName: 'Dawn Sanctuary',
    description: 'Burn: Bangkitkan 1 sekutu tumbang (45% HP + Blessed) atau sembuhkan seluruh party.',
  },
];

export interface ExpeditionEventDefinition {
  id: string;
  title: string;
  description: string;
  choices: Array<{
    id: string;
    label: string;
    hint: string;
    kind:
      | 'heal_gold'
      | 'free_card'
      | 'free_rune'
      | 'free_passive'
      | 'gamble_gold'
      | 'ambush_elite'
      | 'sacrifice_hp_passive_rune'
      | 'free_items'
      | 'upgrade_random_card'
      | 'boost_max_hp'
      | 'full_heal'
      | 'chest_risk'
      | 'buy_passive_discount';
  }>;
}

export const EXPEDITION_EVENTS: ExpeditionEventDefinition[] = [
  {
    id: 'evt_celestial_crossroads',
    title: 'Celestial Crossroads',
    description:
      'Tiga altar bercahaya berdiri di tengah kabut kuno. Bisikan para dewa menawarkan kekuatan melampaui batas faksi.',
    choices: [
      {
        id: 'take_passive',
        label: 'Terima Berkah Passive Kuno',
        hint: 'Mendapat 1 Run Passive acak permanen',
        kind: 'free_passive',
      },
      {
        id: 'take_rune',
        label: 'Ambil Batu Rune Suci',
        hint: 'Dapat 1 Rune acak ke kartu terkuatmu',
        kind: 'free_rune',
      },
      {
        id: 'pray_heal',
        label: 'Beristirahat & Kumpulkan Persembahan',
        hint: '+30% HP & +75 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_wandering_smith',
    title: 'Underworld Blacksmith',
    description:
      'Seorang pandai besi bertopeng menawarkan jasa penempaan rune atau gulungan jurus langka dari benua lain.',
    choices: [
      {
        id: 'forge_card',
        label: 'Tempa Jurus Lintas Faksi',
        hint: 'Tambah 1 kartu Skill langka acak ke deck',
        kind: 'free_card',
      },
      {
        id: 'forge_rune',
        label: 'Pasang Rune Tempaan',
        hint: 'Sematkan 1 Rune ke kartu pertamamu',
        kind: 'free_rune',
      },
      {
        id: 'take_gold',
        label: 'Tukarkan Informasi (+Gold)',
        hint: 'Pulihkan +20% HP & +90 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_cursed_gambler',
    title: 'Cursed Gambler Table',
    description:
      'Sosok misterius menantangmu mempertaruhkan keberuntungan di antara pertempuran panjang.',
    choices: [
      {
        id: 'roll_fortune',
        label: 'Lempar Dadu Keberuntungan',
        hint: 'Berpeluang besar mendapat +140 Gold atau Rune!',
        kind: 'gamble_gold',
      },
      {
        id: 'challenge_guard',
        label: 'Tantang Pengawalnya (Elite)',
        hint: 'Bertarung melawan Elite berhadiah ganda',
        kind: 'ambush_elite',
      },
      {
        id: 'walk_away',
        label: 'Lewati dengan Tenang',
        hint: '+25% HP & +45 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_tree_of_souls',
    title: 'Tree of Souls',
    description:
      'Akar cahaya menyimpan ingatan ratusan Champion yang pernah gugur. Kau dapat menyerap salah satu warisan mereka.',
    choices: [
      {
        id: 'absorb_passive',
        label: 'Serap Warisan Jiwa',
        hint: 'Memperoleh 1 Run Passive acak',
        kind: 'free_passive',
      },
      {
        id: 'draw_scroll',
        label: 'Ambil Kartu Legendaris',
        hint: 'Tambah 1 kartu lintas panteon ke deck',
        kind: 'free_card',
      },
    ],
  },
  {
    id: 'evt_blood_altar',
    title: 'Ancient Blood Altar',
    description:
      'Batu obsidian berukir rune haus akan pengorbanan. Tetesan darah segar menjanjikan kekuatan besar sekaligus bahaya.',
    choices: [
      {
        id: 'blood_sacrifice',
        label: 'Kurbankan 20% HP',
        hint: 'Dapat 1 Run Passive + 1 Rune acak ke Tas!',
        kind: 'sacrifice_hp_passive_rune',
      },
      {
        id: 'claim_rune_safe',
        label: 'Ambil Serpihan Rune',
        hint: 'Dapat 1 Rune acak tanpa kehilangan HP',
        kind: 'free_rune',
      },
      {
        id: 'leave_altar',
        label: 'Tinggalkan Altar',
        hint: '+20% HP & +45 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_wandering_alchemist',
    title: 'Wandering Alchemist',
    description:
      'Gerobak penuh ramuan warna-warni berderit di sisi tebing. Alkemis tua itu menawarkan botol-botol eksperimental.',
    choices: [
      {
        id: 'take_free_potions',
        label: 'Terima Bekal Ramuan',
        hint: 'Mendapat 2 Item ekspedisi acak ke Tas',
        kind: 'free_items',
      },
      {
        id: 'trade_recipe',
        label: 'Tukar Resep Kuno',
        hint: 'Mendapat 1 kartu lintas faksi acak',
        kind: 'free_card',
      },
      {
        id: 'rest_wagon',
        label: 'Menumpang & Istirahat',
        hint: '+30% HP & +60 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_cursed_chest',
    title: 'Cursed Treasure Chest',
    description:
      'Sebuah peti emas berpendar ungu tergeletak tanpa penjaga. Kunci tuanya memancarkan aura keberuntungan sekaligus kutukan.',
    choices: [
      {
        id: 'open_chest',
        label: 'Buka Peti Berisiko',
        hint: '60%: +180 Gold & 1 Rune | 40%: Kena Cursed & -15% HP',
        kind: 'chest_risk',
      },
      {
        id: 'break_guard',
        label: 'Panggil Penjaga Peti (Elite)',
        hint: 'Lawan Elite berhadiah ganda',
        kind: 'ambush_elite',
      },
      {
        id: 'ignore_chest',
        label: 'Abaikan & Ambil Koin Jatuh',
        hint: '+15% HP & +55 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_forgotten_armory',
    title: 'Forgotten Armory',
    description:
      'Rak-rak baja berdebu masih menyimpan batu asah sihir dan gulungan tempaan para ksatria zaman dulu.',
    choices: [
      {
        id: 'sharpen_card',
        label: 'Tempa & Upgrade Kartu',
        hint: 'Upgrade 1 kartu acak di deck (+1 level)',
        kind: 'upgrade_random_card',
      },
      {
        id: 'salvage_rune',
        label: 'Ambil Batu Rune Cadangan',
        hint: 'Simpan 1 Rune acak ke Tas Rune',
        kind: 'free_rune',
      },
      {
        id: 'sell_scrap',
        label: 'Kumpulkan Besi Berharga',
        hint: '+20% HP & +85 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_ancient_shrine',
    title: 'Shrine of Vitality',
    description:
      'Cahaya keemasan mengalir dari patung dewa yang retak, memperkuat raga dan jiwa siapa pun yang bersujud di hadapannya.',
    choices: [
      {
        id: 'bless_vitality',
        label: 'Perkuat Raga (+Max HP)',
        hint: '+12% Max HP permanen & pulihkan selisihnya',
        kind: 'boost_max_hp',
      },
      {
        id: 'absorb_aura',
        label: 'Serap Aura Dewa',
        hint: 'Dapat 1 Run Passive acak',
        kind: 'free_passive',
      },
    ],
  },
  {
    id: 'evt_shadow_broker',
    title: 'Shadow Broker',
    description:
      'Sosok berjubah kelam muncul dari celah bayangan. Ia menjual rahasia terlarang dan ramuan gelap dengan harga miring.',
    choices: [
      {
        id: 'buy_secret_passive',
        label: 'Beli Rahasia Murah (60 Gold)',
        hint: 'Bayar 60 Gold untuk 1 Run Passive acak',
        kind: 'buy_passive_discount',
      },
      {
        id: 'take_supply',
        label: 'Ambil Paket Item Gelap',
        hint: 'Mendapat 2 Item ekspedisi acak ke Tas',
        kind: 'free_items',
      },
      {
        id: 'bet_coin',
        label: 'Bertaruh dengan Makelar',
        hint: 'Peluang dapat +140 Gold atau Rune!',
        kind: 'gamble_gold',
      },
    ],
  },
  {
    id: 'evt_colosseum_trial',
    title: 'Shadow Colosseum Trial',
    description:
      'Gema sorak penonton gaib mengundangmu ke arena marmer kuno untuk membuktikan ketangguhan atau mengasah jurus.',
    choices: [
      {
        id: 'accept_duel',
        label: 'Terima Tantangan Elite',
        hint: 'Hadapi musuh Elite berhadiah berlimpah',
        kind: 'ambush_elite',
      },
      {
        id: 'train_technique',
        label: 'Asah Jurus di Arena',
        hint: 'Upgrade 1 kartu acak di deck (+1 level)',
        kind: 'upgrade_random_card',
      },
      {
        id: 'take_prize',
        label: 'Terima Hadiah Pengunjung',
        hint: '+25% HP & +75 Gold',
        kind: 'heal_gold',
      },
    ],
  },
  {
    id: 'evt_crystal_fountain',
    title: 'Crystal Fountain',
    description:
      'Mata air sebening kaca memancarkan energi penyembuh murni di tengah reruntuhan ekspedisi yang melelahkan.',
    choices: [
      {
        id: 'drink_full',
        label: 'Minum Air Kristal Suci',
        hint: 'Pulihkan 100% HP & hapus semua debuff!',
        kind: 'full_heal',
      },
      {
        id: 'bottle_elixir',
        label: 'Isi Botol Ramuan',
        hint: 'Mendapat 2 Item ekspedisi acak ke Tas',
        kind: 'free_items',
      },
      {
        id: 'temper_body',
        label: 'Rendam untuk Ketahanan',
        hint: '+12% Max HP permanen',
        kind: 'boost_max_hp',
      },
    ],
  },
];

export const NODE_DISPLAY_META: Record<
  ExpeditionNodeType,
  {
    title: string;
    subtitle: string;
    dangerLevel: 'safe' | 'normal' | 'high' | 'boss';
    rewardHint: string;
  }
> = {
  battle: {
    title: 'Battle',
    subtitle: 'Hadapi pasukan penjaga wilayah di jalur ini.',
    dangerLevel: 'normal',
    rewardHint: '+Gold & Pilih 1 dari 3 Kartu Baru',
  },
  elite: {
    title: 'Elite Battle',
    subtitle: 'Lawan komandan tangguh dengan kekuatan jauh lebih besar.',
    dangerLevel: 'high',
    rewardHint: '++Gold, Kartu, Rune & Passive',
  },
  campfire: {
    title: 'Safe Zone · Campfire',
    subtitle: 'Zona aman untuk memulihkan HP, meng-upgrade kartu, atau menempakan Rune.',
    dangerLevel: 'safe',
    rewardHint: 'Heal +40% HP / Upgrade / Tempa Rune',
  },
  merchant: {
    title: 'Wandering Merchant',
    subtitle: 'Belanjakan Gold untuk kartu lintas Champion, Rune, Passive, atau hapus kartu.',
    dangerLevel: 'safe',
    rewardHint: 'Beli Kartu, Rune, Passive & Hapus Kartu',
  },
  rune_forge: {
    title: 'Ancient Rune Forge',
    subtitle: 'Pasang 1 Rune/Gem gratis (Eternal, Surge, Echo, dll) ke kartu pilihan.',
    dangerLevel: 'safe',
    rewardHint: 'Pasang 1 Rune Gratis ke Kartu',
  },
  event: {
    title: 'Mystery Event',
    subtitle: 'Pertemuan acak dengan pilihan berisiko dan hadiah tak terduga.',
    dangerLevel: 'normal',
    rewardHint: 'Passive / Rune / Gold / Tantangan',
  },
  mid_boss: {
    title: 'Mid-Boss Encounter (Epic)',
    subtitle: 'Ujian besar dari juara Epic faksi di pertengahan perjalanan!',
    dangerLevel: 'boss',
    rewardHint: 'Hadiah Besar + Rune & Passive',
  },
  late_boss: {
    title: 'Late-Boss Encounter (Legendary)',
    subtitle: 'Penguasa Legendary faksi menghadang menjelang puncak ekspedisi!',
    dangerLevel: 'boss',
    rewardHint: '++Gold, Kartu, Rune & Passive',
  },
  boss: {
    title: 'Final Expedition Boss (Mythic)',
    subtitle: 'Penguasa tertinggi wilayah menantimu di stage terakhir.',
    dangerLevel: 'boss',
    rewardHint: 'Kemenangan Penuh Ekspedisi',
  },
};

export interface ChampionExpeditionItemMeta {
  id: ChampionItemId;
  name: string;
  rarity: 'uncommon' | 'rare' | 'epic';
  color: string;
  price: number;
  battleOnly: boolean;
  shortTag: string;
  description: string;
}

export const CHAMPION_EXPEDITION_ITEMS: ChampionExpeditionItemMeta[] = [
  {
    id: 'potion_crimson',
    name: 'Crimson Elixir',
    rarity: 'rare',
    color: '#FB7185',
    price: 45,
    battleOnly: false,
    shortTag: '+35% HP',
    description: 'Pulihkan +35% Max HP instan (hanya untuk Champion hidup; tidak membangkitkan yang tumbang).',
  },
  {
    id: 'elixir_mana',
    name: 'Aether Flask',
    rarity: 'rare',
    color: '#38BDF8',
    price: 50,
    battleOnly: true,
    shortTag: '+2 EN · +2 ES',
    description: 'Tambah +2 Mana (EN) dan +2 Earth Essence pada giliran pertempuran ini.',
  },
  {
    id: 'scroll_haste',
    name: 'Gale Scroll',
    rarity: 'uncommon',
    color: '#4ADE80',
    price: 45,
    battleOnly: true,
    shortTag: 'DRAW +3',
    description: 'Tarik +3 kartu ekstra langsung ke tangan pada pertempuran ini.',
  },
  {
    id: 'talisman_aegis',
    name: 'Aegis Talisman',
    rarity: 'epic',
    color: '#60A5FA',
    price: 55,
    battleOnly: true,
    shortTag: '+2.5K BLK',
    description: 'Memberikan +2.500 Block instan dan status Shielded (2 giliran).',
  },
  {
    id: 'vial_venom',
    name: 'Alchemist Venom',
    rarity: 'rare',
    color: '#A3E635',
    price: 45,
    battleOnly: true,
    shortTag: 'POISON ALL',
    description: '+10 tumpukan Poison diri dan menerapkan Poisoned (3 giliran) ke seluruh musuh.',
  },
  {
    id: 'orb_cleanse',
    name: 'Purifying Orb',
    rarity: 'epic',
    color: '#C084FC',
    price: 50,
    battleOnly: true,
    shortTag: 'CLEANSE',
    description: 'Menghapus seluruh debuff pada diri dan memberikan status Blessed (2 giliran).',
  },
  {
    id: 'bomb_inferno',
    name: 'Inferno Bomb',
    rarity: 'rare',
    color: '#FB923C',
    price: 55,
    battleOnly: true,
    shortTag: 'AOE + BURN',
    description: 'Meledakkan seluruh musuh dengan 3.500 True Damage & Burning (3 giliran).',
  },
  {
    id: 'draught_fury',
    name: 'Fury Draught',
    rarity: 'rare',
    color: '#F43F5E',
    price: 50,
    battleOnly: true,
    shortTag: 'ENRAGED',
    description: 'Memberi status Enraged (3 giliran: +35% ATK) & +1 Mana instan.',
  },
  {
    id: 'scroll_frostnova',
    name: 'Frostnova Scroll',
    rarity: 'rare',
    color: '#7DD3FC',
    price: 50,
    battleOnly: true,
    shortTag: 'FREEZE ALL',
    description: 'Menerapkan Frozen (2 giliran) & Vulnerable (1 giliran) ke seluruh musuh.',
  },
  {
    id: 'elixir_regen',
    name: 'Regeneration Elixir',
    rarity: 'uncommon',
    color: '#34D399',
    price: 45,
    battleOnly: false,
    shortTag: 'HP + REGEN',
    description: 'Pulihkan +20% HP instan dan aktifkan Regen (4 giliran). Tidak membangkitkan Champion tumbang.',
  },
  {
    id: 'smoke_veil',
    name: 'Shadow Smoke Bomb',
    rarity: 'epic',
    color: '#A78BFA',
    price: 55,
    battleOnly: true,
    shortTag: 'STEALTH',
    description: 'Memberi status Stealth (1 giliran) untuk menghindari serangan & tarik +1 kartu.',
  },
  {
    id: 'horn_rally',
    name: 'War Horn',
    rarity: 'epic',
    color: '#FBBF24',
    price: 65,
    battleOnly: true,
    shortTag: 'PARTY BUFF',
    description: 'Seluruh sekutu mendapat Blessed (2 giliran), +1 Mana, dan +1.200 Block.',
  },
  {
    id: 'phoenix_feather',
    name: 'Phoenix Feather',
    rarity: 'epic',
    color: '#FB923C',
    price: 1500,
    battleOnly: false,
    shortTag: 'REVIVE',
    description: 'Bangkitkan 1 Champion yang tumbang (50% HP + Blessed & Shielded) atau pulihkan diri +30% HP & +1 Mana.',
  },
];

export function getExpeditionItemMeta(id: ChampionItemId): ChampionExpeditionItemMeta | undefined {
  return CHAMPION_EXPEDITION_ITEMS.find((it) => it.id === id);
}

function formatFallbackIdLabel(raw: string): string {
  return raw
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase()) || 'Unknown';
}

export function getBaseRuneId(id: string): ChampionRuneId {
  return id.replace(/__(2|3)$/, '') as ChampionRuneId;
}

export function getRuneTier(id: string): 1 | 2 | 3 {
  const crafted = CHAMPION_CRAFTED_RUNES.find((r) => r.id === id);
  if (crafted) return crafted.craftTier ?? 2;
  if (id.endsWith('__3')) return 3;
  if (id.endsWith('__2')) return 2;
  return 1;
}

export function getUpgradedRuneId(id: string): ChampionRuneId | null {
  if (CHAMPION_CRAFTED_RUNES.some((r) => r.id === id)) return null;
  const tier = getRuneTier(id);
  if (tier >= 3) return null;
  const base = getBaseRuneId(id);
  return `${base}__${tier + 1}` as ChampionRuneId;
}

export function getCardRuneSlotTier(
  card: Pick<ChampionSkillCard, 'id' | 'isPowerCard' | 'energyCost' | 'upgradeLevel'>
): {
  tier: 'common' | 'rare' | 'unique';
  label: string;
  maxSlots: 1 | 2 | 3;
  color: string;
} {
  if (card.isPowerCard) {
    return { tier: 'unique', label: 'Unik', maxSlots: 3, color: '#FACC15' };
  }
  if (
    card.id.endsWith('_sig') ||
    card.id.endsWith('_extra') ||
    card.id.endsWith('_order') ||
    card.energyCost >= 2 ||
    (card.upgradeLevel ?? 0) >= 1
  ) {
    return { tier: 'rare', label: 'Langka', maxSlots: 2, color: '#60A5FA' };
  }
  return { tier: 'common', label: 'Biasa', maxSlots: 1, color: '#D6D3D1' };
}

export function resolveRuneMeta(id: string): ChampionRuneMeta {
  const crafted = CHAMPION_CRAFTED_RUNES.find((r) => r.id === id);
  if (crafted) return crafted;
  const baseId = getBaseRuneId(id);
  const tier = getRuneTier(id);
  const found = CHAMPION_RUNES.find((r) => r.id === baseId);
  if (found) {
    if (tier === 1) return found;
    const boostLabel = tier === 3 ? '+100% Awakened' : '+50% Enhanced';
    return {
      ...found,
      id: id as ChampionRuneId,
      name: `${found.name} +${tier - 1}`,
      shortTag: `${found.shortTag}+${tier - 1}`,
      price: Math.round(found.price * (tier === 3 ? 2.4 : 1.6)),
      description: `${found.description} [${boostLabel}: skala efek & bonus rune meningkat ${tier === 3 ? '2x' : '1.5x'}!]`,
    };
  }
  const label = formatFallbackIdLabel(id);
  return {
    id: id as ChampionRuneId,
    name: label,
    shortTag: label.slice(0, 8).toUpperCase(),
    color: '#93C5FD',
    price: 85,
    description: `Efek rune aktif (${label}). Muat ulang halaman jika pembaruan baru saja dirilis.`,
  };
}

export function resolveRunPassiveMeta(id: string): ChampionRunPassiveMeta {
  const found = CHAMPION_RUN_PASSIVES.find((p) => p.id === id);
  if (found) return found;
  const label = formatFallbackIdLabel(id);
  return {
    id,
    name: label,
    color: '#C084FC',
    description: `Warisan passive aktif (${label}). Muat ulang halaman jika pembaruan baru saja dirilis.`,
  };
}

export function resolveExpeditionItemMeta(id: string): ChampionExpeditionItemMeta {
  const found = CHAMPION_EXPEDITION_ITEMS.find((it) => it.id === id);
  if (found) return found;
  const label = formatFallbackIdLabel(id);
  return {
    id: id as ChampionItemId,
    name: label,
    rarity: 'rare',
    color: '#F4D98B',
    price: 50,
    battleOnly: true,
    shortTag: label.slice(0, 8).toUpperCase(),
    description: `Item ekspedisi (${label}). Muat ulang halaman jika pembaruan baru saja dirilis.`,
  };
}

export const CHAMPION_STATUS_DESCRIPTIONS: Record<
  ChampionStatusKind,
  { label: string; desc: string }
> = {
  burning: {
    label: 'Burning',
    desc: 'Menerima damage api sebesar 5% Max HP setiap akhir giliran.',
  },
  poisoned: {
    label: 'Poisoned',
    desc: 'Menerima damage racun sebesar 4% Max HP setiap akhir giliran.',
  },
  bleeding: {
    label: 'Bleeding',
    desc: 'Menerima damage pendarahan sebesar 4% Max HP setiap akhir giliran.',
  },
  frozen: {
    label: 'Frozen',
    desc: 'Kedinginan: damage serangan berkurang 25%.',
  },
  stunned: {
    label: 'Stunned',
    desc: 'Terkunci: melewati giliran berikutnya & menggagalkan Charge Boss.',
  },
  weakened: {
    label: 'Weakened',
    desc: 'Melemah: seluruh damage serangan berkurang 25%.',
  },
  blessed: {
    label: 'Blessed',
    desc: 'Terberkati: damage & Block meningkat (+25% pemain / +35% musuh).',
  },
  cursed: {
    label: 'Cursed',
    desc: 'Terkutuk: nilai Block yang dihasilkan berkurang 25%.',
  },
  vulnerable: {
    label: 'Vulnerable',
    desc: 'Rentan: menerima +25% damage tambahan dari segala serangan.',
  },
  shielded: {
    label: 'Shielded',
    desc: 'Perisai kokoh: mempertahankan 25% sisa Block saat pergantian ronde.',
  },
  thorns: {
    label: 'Thorns',
    desc: 'Berduri: memantulkan 30% damage serangan masuk sebagai True Damage ke penyerang.',
  },
  regen: {
    label: 'Regen',
    desc: 'Regenerasi: memulihkan 6% Max HP setiap pergantian ronde.',
  },
  enraged: {
    label: 'Enraged',
    desc: 'Murka: damage serangan +35%, namun damage yang diterima juga +20%.',
  },
  silenced: {
    label: 'Silenced',
    desc: 'Terkunci sihir: tidak dapat memakai Spell/Ultimate/Buff/Debuff & menggagalkan Charge Boss.',
  },
  marked: {
    label: 'Marked',
    desc: 'Ditandai buruan: menerima +35% damage tambahan.',
  },
  stealth: {
    label: 'Stealth',
    desc: 'Menghilang: menghindari penuh 1 serangan langsung berikutnya.',
  },
  taunt: {
    label: 'Taunt',
    desc: 'Memprovokasi: memaksa seluruh serangan tunggal musuh menarget pemakai status ini.',
  },
};

export const CHAMPION_ROLE_INNATE_PASSIVE: Record<
  ChampionRole,
  { title: string; summary: string }
> = {
  tank: {
    title: 'Vanguard Bastion',
    summary: 'Mulai battle dengan Taunt (2t), kartu Defend memberi Taunt (1t), dan mitigasi Armor +15%.',
  },
  fighter: {
    title: 'Warrior Spirit',
    summary: 'Serangan pertama tiap ronde memberi +15% damage bonus & +250 Block.',
  },
  marksman: {
    title: 'Precision Aim',
    summary: 'Setiap serangan ke-2 menembus 25% Armor/Block musuh & +15% Crit Chance.',
  },
  assassin: {
    title: 'Shadow Executioner',
    summary: 'Serangan ke musuh HP ≥80% atau Marked memberi +25% damage & Bleeding (1t).',
  },
  mage: {
    title: 'Arcane Resonance',
    summary: 'Setiap kartu Spell menambah +1 Earth Essence & +1 poin Kombo Api ekstra.',
  },
  support: {
    title: 'Beacon of Hope',
    summary: 'Kartu Heal / All Allies memberi seluruh sekutu +350 Block & membersihkan 1 debuff.',
  },
};
